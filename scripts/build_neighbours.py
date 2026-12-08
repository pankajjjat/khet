#!/usr/bin/env python3
"""
Fix the surveyed KML boundaries and build data/neighbours.js.

The survey drew every parcel as its own sketch, so a shared side came back as
two nearly parallel lines (0.1-1.2 m apart). Drawn as-is that is an overlap in
some places and a grass sliver in others.

This script makes one clean coverage:

  * the farm ring is the fixed anchor (it never moves);
  * parcel corners are welded to nearby corners and edges;
  * each parcel edge is routed through the farm corners on it, so the parcel
    follows the farm fence exactly;
  * the plane is polygonised and every face is assigned to exactly one field.

Result: no overlap, no gap, and every internal side is a single line shared by
both fields. The corrected rings are written back into the KML, then the web
data (parcels, bunds, road bands) is generated from that KML.

    python3 scripts/build_neighbours.py \
        --kml "$HOME/Downloads/khet latest (1).kml"

Requires Shapely 2.2+ (`python3 -m pip install shapely`). The old version of
this script was pure Python; the topology step is what needs GEOS.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

from shapely.geometry import LineString, Polygon
from shapely.ops import polygonize, unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parent.parent
FIELD_JS = ROOT / "data" / "field.js"
OUT = ROOT / "data" / "neighbours.js"
SOURCE_KML = ROOT / "data" / "source" / "khet-latest.kml"
DEFAULT_KML = Path.home() / "Downloads" / "khet latest (1).kml"

NS = "http://www.opengis.net/kml/2.2"
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON_AT_EQ = 111320.0
ACRE = 4046.8564224

# Two surveyed corners closer than this are the same physical corner.
SNAP_M = 1.2
# A farm corner this close to a parcel edge is inserted into that edge.
FARM_NODE_M = 0.6
# Two uncle edges this close are one shared side even if they did not weld.
BUND_NEAR_M = 0.06
# Road: the lane starts on the field boundary; 0.8 + 4.4 + 0.8 = 6.0 m.
ROAD_SHOULDER = 0.8
ROAD_WIDTH = 4.4


# --------------------------------------------------------------------------- #
#  Read the survey                                                            #
# --------------------------------------------------------------------------- #


def read_field() -> dict:
    source = FIELD_JS.read_text()
    match = re.search(r"export const FIELD = (\{.*\});", source, re.S)
    if not match:
        raise SystemExit(f"could not read FIELD from {FIELD_JS}")
    return json.loads(match.group(1))


def read_kml_blocks(path: Path) -> tuple[str, list[tuple[str, str]], str]:
    """Split the KML text into (prefix, [(name, placemark xml)], suffix).

    Editing the text instead of re-serialising the XML keeps Google Earth's
    styles, extensions and look-at blocks byte-for-byte.
    """
    text = path.read_text()
    matches = list(re.finditer(r"[ \t]*<Placemark\b.*?</Placemark>", text, re.S))
    if not matches:
        raise SystemExit(f"no Placemark in {path}")
    blocks = []
    for m in matches:
        xml = m.group(0)
        name_match = re.search(r"<name>(.*?)</name>", xml, re.S)
        name = name_match.group(1).strip() if name_match else ""
        blocks.append((name, xml))
    first = matches[0].start()
    last = matches[-1].end()
    return text[:first], blocks, text[last:]


def block_coords(xml: str) -> list[tuple[float, float]]:
    match = re.search(r"<coordinates>(.*?)</coordinates>", xml, re.S)
    if not match:
        raise SystemExit("placemark without coordinates")
    pts = []
    for token in match.group(1).split():
        lon, lat, *_ = token.split(",")
        pts.append((float(lon), float(lat)))
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts.pop()
    return pts


def write_block(xml: str, ring: list[tuple[float, float]]) -> str:
    text = " ".join(f"{lon:.12f},{lat:.12f},0" for lon, lat in ring)
    text += f" {ring[0][0]:.12f},{ring[0][1]:.12f},0"
    return re.sub(
        r"<coordinates>.*?</coordinates>",
        f"<coordinates>\n\t\t\t\t\t\t{text} \n\t\t\t\t\t</coordinates>",
        xml,
        count=1,
        flags=re.S,
    )


# --------------------------------------------------------------------------- #
#  Topology: one line per shared side                                          #
# --------------------------------------------------------------------------- #


def ring_area(ring: list[list[float]]) -> float:
    total = 0.0
    for i, (x1, z1) in enumerate(ring):
        x2, z2 = ring[(i + 1) % len(ring)]
        total += x1 * z2 - x2 * z1
    return abs(total) / 2


def cluster(rings: list[list[tuple[float, float]]], tol: float):
    items = [(ri, vi) for ri, ring in enumerate(rings) for vi in range(len(ring))]
    pts = [rings[ri][vi] for ri, vi in items]
    parent = list(range(len(pts)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(i: int, j: int) -> None:
        ri, rj = find(i), find(j)
        if ri != rj:
            parent[rj] = ri

    buckets: dict[tuple[int, int], list[int]] = {}
    for i, (x, z) in enumerate(pts):
        buckets.setdefault((math.floor(x / tol), math.floor(z / tol)), []).append(i)
    for i, (x, z) in enumerate(pts):
        bx, bz = math.floor(x / tol), math.floor(z / tol)
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for j in buckets.get((bx + dx, bz + dz), ()):
                    if j <= i:
                        continue
                    if math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) <= tol:
                        union(i, j)

    groups: dict[int, list[int]] = {}
    for i in range(len(pts)):
        groups.setdefault(find(i), []).append(i)
    centres = {
        root: (
            sum(pts[i][0] for i in members) / len(members),
            sum(pts[i][1] for i in members) / len(members),
        )
        for root, members in groups.items()
    }
    out = [[None] * len(ring) for ring in rings]
    for (ri, vi), i in zip(items, range(len(pts))):
        out[ri][vi] = centres[find(i)]
    return out, [len(members) for members in groups.values() if len(members) > 1]


def project_to_ring(p, ring):
    best = (1e9, None, 0.0)
    for i in range(len(ring)):
        ax, az = ring[i]
        bx, bz = ring[(i + 1) % len(ring)]
        dx, dz = bx - ax, bz - az
        ll = dx * dx + dz * dz
        if ll < 1e-12:
            continue
        t = max(0.0, min(1.0, ((p[0] - ax) * dx + (p[1] - az) * dz) / ll))
        qx, qz = ax + t * dx, az + t * dz
        d = math.hypot(p[0] - qx, p[1] - qz)
        if d < best[0]:
            best = (d, (qx, qz), t)
    return best


def weld(parcels, farm, tol=SNAP_M):
    """Weld parcel corners onto nearby parcel/farm corners and edges.

    The farm ring is never moved: it is the survey anchor.
    """
    parcels, merges = cluster(parcels, tol)
    for _ in range(4):
        moved = 0
        for pi, ring in enumerate(parcels):
            others = [r for qi, r in enumerate(parcels) if qi != pi] + [farm]
            for vi, p in enumerate(ring):
                edge_best = None
                for ref in others:
                    d, q, t = project_to_ring(p, ref)
                    if 0.002 < t < 0.998 and d <= tol and (edge_best is None or d < edge_best[0]):
                        edge_best = (d, q)
                vert_best = None
                for ref in others:
                    for q in ref:
                        d = math.hypot(p[0] - q[0], p[1] - q[1])
                        if d <= tol and (vert_best is None or d < vert_best[0]):
                            vert_best = (d, q)
                best = edge_best
                if vert_best and (edge_best is None or vert_best[0] <= edge_best[0] + 0.25):
                    best = vert_best
                if best and best[0] > 1e-6:
                    ring[vi] = best[1]
                    moved += 1
        if not moved:
            break

    cleaned = []
    for ring in parcels:
        out = []
        for p in ring:
            if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > 1e-9:
                out.append(p)
        if len(out) > 1 and math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) < 1e-9:
            out.pop()
        cleaned.append(out)
    return cleaned, merges


def insert_farm_nodes(parcels, farm, tol=FARM_NODE_M):
    """Route a parcel edge through the farm corners that sit on it."""
    out = []
    for ring in parcels:
        new = []
        for i in range(len(ring)):
            a = ring[i]
            b = ring[(i + 1) % len(ring)]
            new.append(a)
            dx, dz = b[0] - a[0], b[1] - a[1]
            ll = dx * dx + dz * dz
            if ll < 1e-12:
                continue
            candidates = []
            for v in farm:
                t = ((v[0] - a[0]) * dx + (v[1] - a[1]) * dz) / ll
                if not 0.001 < t < 0.999:
                    continue
                qx, qz = a[0] + t * dx, a[1] + t * dz
                if math.hypot(v[0] - qx, v[1] - qz) <= tol:
                    candidates.append((t, v))
            for _, v in sorted(candidates, key=lambda c: c[0]):
                if math.hypot(v[0] - new[-1][0], v[1] - new[-1][1]) > 1e-9:
                    new.append(v)
        out.append(new)
    return out


# The Field 1 / 2 / 3 / 4 junction as surveyed. Field 3's south side folds
# through A-B-C in a long thin spike, which pushes an extra boundary between
# Fields 2 and 4. These are the same physical corner seen from each ring.
UNCLE_JUNCTION = {
    "p0": (62.722725, 18.743091),
    "a": (77.144489, 28.840504),
    "b": (52.488, 15.03),
    "c": (66.145042, 21.128989),
    "d": (94.502733, 40.898795),
}


def _same_point(p, q, tol: float = 1e-5) -> bool:
    return abs(p[0] - q[0]) <= tol and abs(p[1] - q[1]) <= tol


def _replace_run(ring, old, new):
    """Swap the cyclic run ``old`` for ``new``; None when it is not present."""
    n = len(ring)
    for start in range(n):
        idx = [(start + j) % n for j in range(len(old))]
        if all(_same_point(ring[k], old[j]) for j, k in enumerate(idx)):
            taken = set(idx)
            out = []
            for k in range(n):
                if k in taken:
                    if k == idx[0]:
                        out.extend(list(p) for p in new)
                    continue
                out.append(list(ring[k]))
            return out
    return None


def fix_uncle_junction(rings):
    """Rebuild the Field 1/2/3/4 junction into one clean 3-way corner.

    The survey folds Field 3's south side into a long thin spike (A-B-C) that
    runs between Fields 2 and 4. That spike is the extra boundary. It is cut
    back to the A-D line, Field 1's boundary is extended to P0 and on to B, and
    Field 4's side is extended to P0 and on to A, so Fields 1, 2 and 4 meet at
    the single corner P0 with no thin strip left between them.

    The corners are read from the survey itself: every ring carries the same
    surveyed point, and reusing that exact coordinate keeps the shared edges
    identical instead of a few nanometres apart.
    """
    def actual(nominal):
        best = None
        for ring in rings:
            for p in ring:
                d = math.hypot(p[0] - nominal[0], p[1] - nominal[1])
                if best is None or d < best[0]:
                    best = (d, (float(p[0]), float(p[1])))
        return best[1]

    p0, a, b, c, d = (actual(UNCLE_JUNCTION[k]) for k in ("p0", "a", "b", "c", "d"))

    def clean(ring):
        ring = [list(p) for p in ring]
        if len(ring) > 1 and _same_point(ring[0], ring[-1]):
            ring.pop()
        return ring

    out = []
    for initial in rings:
        ring = clean(initial)
        # Field 1: drop the C spur, extend to P0 -> B.
        fixed = _replace_run(ring, [p0, c, b], [p0, b])
        if fixed is not None:
            out.append(fixed)
            continue
        # Field 2: extend its B -> A side through P0 to the line.
        fixed = _replace_run(ring, [b, a], [b, p0, a])
        if fixed is not None:
            out.append(fixed)
            continue
        # Field 3: cut the A -> B -> C -> D spike back to A -> D.
        fixed = _replace_run(ring, [a, b, c, d], [a, d])
        if fixed is not None:
            out.append(fixed)
            continue
        # Field 4: split its D -> P0 side at the shared corner A.
        fixed = _replace_run(ring, [d, p0], [d, a, p0])
        if fixed is None:
            fixed = _replace_run(ring, [p0, d], [p0, a, d])
        out.append(fixed if fixed is not None else ring)
    return out


def coverage_clean(parcels, farm, tolerance: float = 0.5) -> bool:
    """True when the rings already form a clean coverage (no weld needed)."""
    polys = [Polygon(r) for r in parcels]
    farm_poly = Polygon(farm)
    for i, a in enumerate(polys):
        if a.intersection(farm_poly).area > tolerance:
            return False
        for b in polys[i + 1:]:
            if a.intersection(b).area > tolerance:
                return False
    lines = unary_union(
        [LineString(r + [r[0]]) for r in parcels] + [LineString(farm + [farm[0]])]
    )
    for face in polygonize(lines):
        if face.area <= tolerance:
            continue
        pt = face.representative_point()
        if farm_poly.covers(pt):
            continue
        if any(p.covers(pt) for p in polys):
            continue
        return False
    return True


def canonical_ring(ring, tol: float = 1e-3):
    """Drop duplicate and collinear corners, start at a fixed corner.

    The topology step can add or reorder points on a straight side between
    runs, which would make the rewritten KML drift on every run. A straight
    side only needs its two ends, so the canonical ring is stable.
    """
    pts = [(float(x), float(z)) for x, z in ring]
    if len(pts) > 1 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < tol:
        pts.pop()
    changed = True
    while changed and len(pts) > 3:
        changed = False
        out = []
        n = len(pts)
        for i, p in enumerate(pts):
            a, b = pts[i - 1], pts[(i + 1) % n]
            dx, dz = b[0] - a[0], b[1] - a[1]
            length = math.hypot(dx, dz)
            if length < tol:
                out.append(p)
                continue
            # perpendicular distance from the line a-b
            dist = abs(dx * (p[1] - a[1]) - dz * (p[0] - a[0])) / length
            if dist <= tol:
                changed = True
                continue
            out.append(p)
        pts = out
    if len(pts) < 3:
        return pts
    area = sum(
        pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1]
        for i in range(len(pts))
    )
    if area < 0:
        pts.reverse()
    start = min(range(len(pts)), key=lambda i: (round(pts[i][0], 4), round(pts[i][1], 4)))
    return pts[start:] + pts[:start]


def clean_or_weld(parcels, farm):
    """Weld only when the survey still has overlaps; already-clean rings stay."""
    if coverage_clean(parcels, farm):
        return [list(r) for r in parcels], 0
    welded, merges = weld(parcels, farm)
    welded = insert_farm_nodes(welded, farm)
    for i, ring in enumerate(welded):
        if not Polygon(ring).is_valid:
            raise SystemExit(f"parcel {i + 1} became self-intersecting; aborting")
    return welded, sum(m - 1 for m in merges)



def assign_coverage(parcels, farm):
    """Polygonise the welded rings and give every face one owner.

    Faces inside the farm belong to the farm. Every other face belongs to the
    parcel it overlaps most; gap faces go to the parcel sharing the longest
    edge with them, so the coverage has no holes.
    """
    names = [f"p{i + 1}" for i in range(len(parcels))]
    rings = dict(zip(names, parcels))
    polys = {n: Polygon(r) for n, r in rings.items()}
    farm_poly = Polygon(farm)
    farm_prep = prep(farm_poly)

    lines = unary_union(
        [LineString(r + [r[0]]) for r in rings.values()] + [LineString(farm + [farm[0]])]
    )
    faces = [f for f in polygonize(lines) if f.area > 1e-6]

    owners: dict[int, str] = {}
    unassigned = []
    for fi, face in enumerate(faces):
        if farm_prep.covers(face.representative_point()):
            owners[fi] = "farm"
            continue
        best, best_area = None, 0.0
        for n, poly in polys.items():
            area = face.intersection(poly).area
            if area > best_area:
                best, best_area = n, area
        if best and best_area > 1e-6:
            owners[fi] = best
        else:
            unassigned.append(fi)

    for fi in unassigned:
        face = faces[fi]
        shared = {
            n: face.boundary.intersection(poly.boundary).length
            for n, poly in polys.items()
        }
        shared = {n: length for n, length in shared.items() if length > 1e-9}
        if shared:
            owners[fi] = max(shared, key=shared.get)
        else:
            owners[fi] = min(polys, key=lambda n: face.distance(polys[n]))

    result = {}
    for n in names:
        geom = unary_union([faces[fi] for fi, owner in owners.items() if owner == n])
        if geom.geom_type == "MultiPolygon":
            parts = sorted(geom.geoms, key=lambda g: -g.area)
            geom = parts[0]
        result[n] = geom
    return result, farm_poly, faces, owners


def coverage_report(parcels, farm_poly, faces, owners):
    names = list(parcels)
    overlap = 0.0
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            overlap += parcels[a].intersection(parcels[b]).area
    inside_farm = sum(parcels[a].intersection(farm_poly).area for a in names)

    shared = 0.0
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            shared += parcels[a].boundary.intersection(parcels[b].boundary).length
    shared_with_farm = sum(
        parcels[a].boundary.intersection(farm_poly.boundary).length for a in names
    )

    union = unary_union(list(parcels.values()) + [farm_poly])
    gaps = 0.0
    for face in faces:
        if any(parcels[a].covers(face.representative_point()) for a in names):
            continue
        if farm_poly.covers(face.representative_point()):
            continue
        gaps += face.area

    return {
        "parcels": len(names),
        "overlap_m2": round(overlap, 4),
        "inside_farm_m2": round(inside_farm, 4),
        "gap_m2": round(gaps, 4),
        "shared_boundary_m": round(shared + shared_with_farm, 2),
        "shared_with_farm_m": round(shared_with_farm, 2),
        "union_m2": round(union.area, 2),
    }


def shared_edges(parcels) -> list[list[float]]:
    """Straight bund segments on the sides two uncle fields share."""
    names = list(parcels)
    segs: list[list[float]] = []
    seen: set[tuple] = set()
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            inter = parcels[a].boundary.intersection(parcels[b].boundary)
            lines = []
            if inter.geom_type == "LineString":
                lines = [inter]
            elif inter.geom_type in ("MultiLineString", "GeometryCollection"):
                lines = [g for g in inter.geoms if g.geom_type == "LineString"]
            for line in lines:
                coords = list(line.coords)
                for p, q in zip(coords, coords[1:]):
                    length = math.hypot(q[0] - p[0], q[1] - p[1])
                    if length < 0.3:
                        continue
                    key = tuple(
                        sorted(
                            (
                                (round(p[0], 2), round(p[1], 2)),
                                (round(q[0], 2), round(q[1], 2)),
                            )
                        )
                    )
                    if key in seen:
                        continue
                    seen.add(key)
                    segs.append([round(p[0], 3), round(p[1], 3), round(q[0], 3), round(q[1], 3)])

    # A shared side can still arrive as two lines a few millimetres apart, so
    # the exact intersection above finds nothing and the bund goes missing.
    # Uncle Field 4's south side is 3 mm off Field 3's. Catch any edge that
    # runs along another field's boundary for most of its length, longest
    # first, and skip the ones an existing bund already covers.
    def near_fraction(edge, other) -> float:
        near = edge.intersection(other.boundary.buffer(BUND_NEAR_M))
        return near.length / edge.length

    candidates = []
    for a in names:
        ring = list(parcels[a].exterior.coords)
        for p, q in zip(ring, ring[1:]):
            edge = LineString([p, q])
            if edge.length < 2.0:
                continue
            fraction = max(
                (near_fraction(edge, parcels[b]) for b in names if b != a),
                default=0.0,
            )
            if fraction > 0.6:
                candidates.append(
                    (edge.length, [round(p[0], 3), round(p[1], 3), round(q[0], 3), round(q[1], 3)])
                )

    def covered(seg, bars) -> float:
        if not bars:
            return 0.0
        line = LineString([(seg[0], seg[1]), (seg[2], seg[3])])
        corridor = unary_union(
            [LineString([(s[0], s[1]), (s[2], s[3])]).buffer(0.15) for s in bars]
        )
        return line.intersection(corridor).length / line.length

    for _, seg in sorted(candidates, reverse=True):
        if covered(seg, segs) < 0.5:
            segs.append(seg)
    return segs


def farm_neighbours(parcels, farm_poly) -> list[str]:
    out = []
    for name, poly in parcels.items():
        if poly.boundary.intersection(farm_poly.boundary).length > 0.5:
            out.append(name)
    return out


# --------------------------------------------------------------------------- #
#  Road: three bands that join the field edge exactly                         #
# --------------------------------------------------------------------------- #


def southern_chain(rings: list[list[list[float]]]) -> list[tuple[float, float]]:
    union = unary_union([Polygon(r) for r in rings])
    ext = [(p[0], p[1]) for p in list(union.exterior.coords)[:-1]]
    iw = min(range(len(ext)), key=lambda i: (ext[i][0], -ext[i][1]))
    ie = max(range(len(ext)), key=lambda i: (ext[i][0], -ext[i][1]))

    def arc(a: int, b: int) -> list[tuple[float, float]]:
        out = [ext[a]]
        i = a
        while i != b:
            i = (i + 1) % len(ext)
            out.append(ext[i])
        return out

    arcs = [arc(iw, ie), arc(ie, iw)]
    south = max(arcs, key=lambda a: sum(p[1] for p in a) / len(a))
    if south[0][0] > south[-1][0]:
        south.reverse()

    def east_ratio(a, b):
        return (b[0] - a[0]) / (math.hypot(b[0] - a[0], b[1] - a[1]) or 1.0)

    while len(south) > 2 and east_ratio(south[0], south[1]) < 0.3:
        south.pop(0)

    # The lane serves the south side of the fields only: stop at the
    # southernmost corner of the block (uncle Field 3), so it does not climb
    # the east side.
    end = max(range(len(south)), key=lambda i: south[i][1])
    south = south[: end + 1]
    return south


def offset_chain(chain, distance: float) -> list[tuple[float, float]]:
    def unit(v):
        length = math.hypot(v[0], v[1]) or 1.0
        return (v[0] / length, v[1] / length)

    def south_normal(d):
        nx, nz = -d[1], d[0]
        if nz < 0:
            nx, nz = -nx, -nz
        return (nx, nz)

    out = []
    for i, (px, pz) in enumerate(chain):
        if i == 0:
            d1 = d2 = unit((chain[1][0] - px, chain[1][1] - pz))
        elif i == len(chain) - 1:
            d1 = d2 = unit((px - chain[i - 1][0], pz - chain[i - 1][1]))
        else:
            d1 = unit((px - chain[i - 1][0], pz - chain[i - 1][1]))
            d2 = unit((chain[i + 1][0] - px, chain[i + 1][1] - pz))
        n1, n2 = south_normal(d1), south_normal(d2)
        mx, mz = n1[0] + n2[0], n1[1] + n2[1]
        length = math.hypot(mx, mz)
        if length < 1e-9:
            mx, mz = n1
            length = 1.0
        mx, mz = mx / length, mz / length
        miter = 1.0 / max(0.55, mx * n1[0] + mz * n1[1])
        out.append((px + mx * distance * miter, pz + mz * distance * miter))
    return out


def band(inner, outer) -> list[list[float]]:
    ring = list(inner) + list(reversed(outer))
    return [[round(x, 3), round(z, 3)] for x, z in ring]


def road_bands(rings, extend_ends: float = 14.0) -> list[dict]:
    chain = southern_chain(rings)
    if len(chain) < 2:
        return []

    def advance(a, b, distance):
        dx, dz = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dz) or 1.0
        return (b[0] + dx / length * distance, b[1] + dz / length * distance)

    chain.insert(0, advance(chain[1], chain[0], extend_ends))
    # No tail extension: that would run the lane past the south corner and
    # back along the east side of the fields.

    c0 = chain
    c1 = offset_chain(c0, ROAD_SHOULDER)
    c2 = offset_chain(c0, ROAD_SHOULDER + ROAD_WIDTH)
    c3 = offset_chain(c0, ROAD_SHOULDER + ROAD_WIDTH + ROAD_SHOULDER)

    return [
        {"name": "shoulder-inner", "width_m": ROAD_SHOULDER, "ring": band(c0, c1)},
        {"name": "carriageway", "width_m": ROAD_WIDTH, "ring": band(c1, c2)},
        {"name": "shoulder-outer", "width_m": ROAD_SHOULDER, "ring": band(c2, c3)},
    ]


# --------------------------------------------------------------------------- #
#  Build                                                                      #
# --------------------------------------------------------------------------- #


def main() -> None:
    parser = argparse.ArgumentParser(description="Fix boundaries and build web data.")
    parser.add_argument("--kml", type=Path, default=DEFAULT_KML)
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--field-js", type=Path, default=FIELD_JS)
    parser.add_argument("--no-rewrite-kml", action="store_true")
    args = parser.parse_args()

    field = json.loads(re.search(r"export const FIELD = (\{.*\});", args.field_js.read_text(), re.S).group(1))
    origin = field["origin"]
    kx = M_PER_DEG_LON_AT_EQ * math.cos(math.radians(origin["lat"]))
    ky = M_PER_DEG_LAT

    def project(lon: float, lat: float) -> list[float]:
        return [round((lon - origin["lon"]) * kx, 6), round(-(lat - origin["lat"]) * ky, 6)]

    def unproject(x: float, z: float) -> tuple[float, float]:
        return (origin["lon"] + x / kx, origin["lat"] - z / ky)

    farm = [tuple(p) for p in field["boundary"]]
    skip = {"Khet area", "Pond", "Agricultural landscape understanding"}

    prefix, blocks, suffix = read_kml_blocks(args.kml)
    names = [name for name, _ in blocks]

    # The survey has nine uncle parcels but two are both called "uncel khet 5".
    # Rename the first of the pair and move it last so 1-8 keep the numbering
    # the owner already knows and the extra east parcel becomes 9.
    if names.count("uncel khet 5") == 2:
        seen = 0
        for i, (name, xml) in enumerate(blocks):
            if name != "uncel khet 5":
                continue
            seen += 1
            if seen == 1:
                blocks[i] = (
                    "uncel khet 9",
                    re.sub(r"<name>.*?</name>", "<name>uncel khet 9</name>", xml, count=1, flags=re.S),
                )
    blocks.sort(key=lambda nb: nb[0] == "uncel khet 9")

    order, raw = [], []
    for name, xml in blocks:
        if name in skip:
            continue
        order.append(name)
        raw.append([project(lon, lat) for lon, lat in block_coords(xml)])

    print(f"read {len(raw)} uncle parcels from {args.kml}")

    # The overlap as surveyed, before anything is moved.
    raw_survey = [Polygon(r) for r in raw]
    farm_poly = Polygon(farm)

    def coverage(rings):
        rings = fix_uncle_junction(rings)
        cleaned, merges = clean_or_weld(rings, farm)
        cleaned = [canonical_ring(r) for r in cleaned]
        parts = assign_coverage(cleaned, farm)[0]
        out = [
            canonical_ring(list(parts[f"p{i + 1}"].exterior.coords)[:-1])
            for i in range(len(order))
        ]
        return out, merges

    def kml_text(rings) -> str:
        out = []
        for name, xml in blocks:
            if name in order:
                i = order.index(name)
                ring = [unproject(x, z) for x, z in rings[i]]
                out.append((name, write_block(xml, ring)))
            else:
                out.append((name, xml))
        return prefix + "\n".join(xml for _, xml in out) + suffix

    rings, _ = coverage(raw)

    if not args.no_rewrite_kml:
        # Write, read back, re-derive: repeat until the file stops moving. The
        # coverage is already clean, so this settles after one or two passes.
        text = kml_text(rings)
        for _ in range(6):
            args.kml.write_text(text)
            _, blocks_r, _ = read_kml_blocks(args.kml)
            back = []
            for name, xml in blocks_r:
                if name in skip:
                    continue
                back.append([project(lon, lat) for lon, lat in block_coords(xml)])
            rings, _ = coverage(back)
            new_text = kml_text(rings)
            if new_text == text:
                break
            text = new_text
        else:
            raise SystemExit("KML geometry did not settle; aborting")
        args.kml.write_text(text)
        print(f"rewrote {args.kml}")
        if args.kml.resolve() != SOURCE_KML.resolve():
            SOURCE_KML.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(args.kml, SOURCE_KML)
            print(f"copied to {SOURCE_KML}")

    final_rings = {
        f"p{i + 1}": [[round(x, 6), round(z, 6)] for x, z in ring]
        for i, ring in enumerate(rings)
    }
    parcels = {key: Polygon(ring) for key, ring in final_rings.items()}
    labels = {f"p{i + 1}": f"Field {i + 1}" for i in range(len(order))}

    # Faces of the finished coverage, used to prove there is no hole.
    lines = unary_union(
        [LineString(ring + [ring[0]]) for ring in final_rings.values()]
        + [LineString(farm + [farm[0]])]
    )
    faces = [f for f in polygonize(lines) if f.area > 1e-6]

    before_overlap = 0.0
    for i, a in enumerate(raw_survey):
        before_overlap += a.intersection(farm_poly).area
        for b in raw_survey[i + 1:]:
            before_overlap += a.intersection(b).area

    report = coverage_report(parcels, farm_poly, faces, {})
    report["parcels"] = len(order)

    bunds = shared_edges(parcels)
    bands = road_bands([field["boundary"]] + [p.exterior.coords[:] for p in parcels.values()])

    band_polys = [Polygon([(x, z) for x, z in b["ring"]]) for b in bands]
    band_on_fields = sum(bp.intersection(p).area for bp in band_polys for p in parcels.values())
    band_overlap = 0.0
    for i, a in enumerate(band_polys):
        for b in band_polys[i + 1:]:
            band_overlap += a.intersection(b).area

    xs = [x for p in parcels.values() for x, _ in p.exterior.coords]
    zs = [z for p in parcels.values() for _, z in p.exterior.coords]
    total_ac = sum(p.area for p in parcels.values()) / ACRE

    data = {
        "source": args.kml.name,
        "count": len(parcels),
        "area_ac": round(total_ac, 3),
        "extent": {
            "min_x": round(min(xs), 3),
            "max_x": round(max(xs), 3),
            "min_z": round(min(zs), 3),
            "max_z": round(max(zs), 3),
        },
        "parcels": [
            {
                "id": key,
                "label": labels[key],
                "source": order[i],
                "area_ac": round(p.area / ACRE, 3),
                "boundary": final_rings[key],
                "ground": final_rings[key],
            }
            for i, (key, p) in enumerate(parcels.items())
        ],
        "bunds": bunds,
        "road": {
            "width_m": ROAD_SHOULDER + ROAD_WIDTH + ROAD_SHOULDER,
            "bands": bands,
        },
        "analysis": {
            **report,
            "farm_neighbours": [labels[n] for n in farm_neighbours(parcels, farm_poly)],
            "overlap_before_m2": round(before_overlap, 2),
            "band_on_fields_m2": round(band_on_fields, 4),
            "band_overlap_m2": round(band_overlap, 4),
        },
    }

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        "/** Generated by scripts/build_neighbours.py — do not edit by hand. */\n"
        "export const NEIGHBOURS = "
        + json.dumps(data, indent=2)
        + ";\n"
    )

    print(f"wrote {args.out}")
    print(f"  {len(parcels)} parcels, {total_ac:.3f} ac")
    print(f"  overlap {report['overlap_m2']:.4f} m2, gap {report['gap_m2']:.4f} m2, "
          f"inside farm {report['inside_farm_m2']:.4f} m2")
    print(f"  shared boundary {report['shared_boundary_m']:.1f} m "
          f"({report['shared_with_farm_m']:.1f} m with the farm)")
    print(f"  farm neighbours: {', '.join(labels[n] for n in farm_neighbours(parcels, farm_poly))}")
    print(f"  bunds {len(bunds)}, road bands {len(bands)}")
    print(f"  road on fields {band_on_fields:.4f} m2, band-band overlap {band_overlap:.4f} m2")
    for i, key in enumerate(parcels):
        p = parcels[key]
        print(f"  {labels[key]:9s} {p.area / ACRE:6.3f} ac  {order[i]}")


if __name__ == "__main__":
    main()
