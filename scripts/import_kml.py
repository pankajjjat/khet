#!/usr/bin/env python3
"""Import a surveyed KML and rebuild data/neighbours.js from it.

    python3 scripts/import_kml.py --kml "~/Downloads/Untitled map project.kml"

The farm ring ("Khet area") must match data/field.js exactly - it is the anchor
and is never moved. Every other polygon placemark becomes a neighbouring field:
corners are welded, the rings are polygonised into one clean coverage (no
overlap, no gap), shared sides become bunds, and the existing road bands are
kept. Requires Shapely 2.x (`python3 -m pip install shapely`).

Writes nothing unless the result passes the checks; --out and --no-write let a
run be inspected first.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from shapely.geometry import LineString, Polygon
from shapely.ops import polygonize, unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))

from build_neighbours import (  # noqa: E402
    ACRE,
    M_PER_DEG_LAT,
    M_PER_DEG_LON_AT_EQ,
    assign_coverage,
    canonical_ring,
    clean_or_weld,
    coverage_report,
    insert_farm_nodes,
    read_field,
    shared_edges,
    weld,
    write_block,
)

FIELD_JS = ROOT / "data" / "field.js"
NEIGHBOURS_JS = ROOT / "data" / "neighbours.js"
NS = "{http://www.opengis.net/kml/2.2}"
SKIP = {"Pond", "road"}


def read_kml(path: Path, origin: dict) -> list[tuple[str, list[tuple[float, float]]]]:
    """Project every placemark's first ring to local metres about the field origin."""
    kx = M_PER_DEG_LON_AT_EQ * math.cos(math.radians(origin["lat"]))
    ky = M_PER_DEG_LAT
    out = []
    for placemark in ET.parse(path).getroot().iter(NS + "Placemark"):
        name = (placemark.findtext(NS + "name") or "").strip()
        coords = placemark.findtext(".//" + NS + "coordinates")
        if not coords:
            continue
        points = []
        for token in coords.split():
            lon, lat, *_ = token.split(",")
            points.append(
                (
                    round((float(lon) - origin["lon"]) * kx, 6),
                    round(-(float(lat) - origin["lat"]) * ky, 6),
                )
            )
        if len(points) > 1 and points[0] == points[-1]:
            points.pop()
        out.append((name, points))
    return out


def resample(points, count):
    """Evenly spaced points along an open polyline."""
    lengths = [
        math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(points, points[1:])
    ]
    total = sum(lengths)
    out = []
    step = total / (count - 1)
    target = 0.0
    i = 0
    travelled = 0.0
    for k in range(count):
        target = k * step
        while i < len(lengths) - 1 and travelled + lengths[i] < target:
            travelled += lengths[i]
            i += 1
        t = (target - travelled) / lengths[i] if lengths[i] else 0
        a, b = points[i], points[i + 1]
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def project_on(points, target):
    """The point of a polyline nearest to target."""
    best = (math.inf, points[0])
    for a, b in zip(points, points[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        ll = dx * dx + dz * dz
        t = 0 if ll == 0 else max(0.0, min(1.0, ((target[0] - a[0]) * dx + (target[1] - a[1]) * dz) / ll))
        q = (a[0] + dx * t, a[1] + dz * t)
        d = math.hypot(target[0] - q[0], target[1] - q[1])
        if d < best[0]:
            best = (d, q)
    return best


def road_bands(road: list[tuple[float, float]], samples: int = 160) -> tuple[list[dict], float]:
    """Split the road polygon along its length into shoulder, lane, shoulder."""
    ring = list(road)
    if ring[0] == ring[-1]:
        ring.pop()
    # The two ends of the strip are the farthest-apart pair of the ring.
    best = (0, 0, -1.0)
    for i in range(len(ring)):
        for j in range(i + 1, len(ring)):
            distance = math.hypot(ring[i][0] - ring[j][0], ring[i][1] - ring[j][1])
            if distance > best[2]:
                best = (i, j, distance)
    i, j, _ = best
    edge_a = ring[i : j + 1]
    edge_b = ring[j:] + ring[: i + 1]

    a_pts = resample(edge_a, samples)
    pairs = []
    for a in a_pts:
        _, b = project_on(edge_b, a)
        pairs.append((a, b))
    # The first and last cross-section sit on the strip's tips, where the two
    # edges meet; dropping them keeps the band rings simple polygons.
    pairs = pairs[1:-1]
    widths = [math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in pairs]
    mean_width = sum(widths) / len(widths)

    def band(t0_fn, t1_fn):
        i0 = [t0_fn(max(w, 1.7)) for w in widths]
        i1 = [t1_fn(max(w, 1.7)) for w in widths]
        near = [(a[0] + (b[0] - a[0]) * i0[i], a[1] + (b[1] - a[1]) * i0[i]) for i, (a, b) in enumerate(pairs)]
        farp = [(a[0] + (b[0] - a[0]) * i1[i], a[1] + (b[1] - a[1]) * i1[i]) for i, (a, b) in enumerate(pairs)]
        return [[round(x, 3), round(z, 3)] for x, z in near + list(reversed(farp))]

    shoulder = 0.8
    return (
        [
            {"name": "shoulder-inner", "width_m": shoulder, "ring": band(lambda w: 0.0, lambda w: min(shoulder / w, 0.49))},
            {
                "name": "carriageway",
                "width_m": 4.4,
                "ring": band(lambda w: min(shoulder / w, 0.49), lambda w: max(1 - shoulder / w, 0.51)),
            },
            {"name": "shoulder-outer", "width_m": shoulder, "ring": band(lambda w: max(1 - shoulder / w, 0.51), lambda w: 1.0)},
        ],
        mean_width,
    )


def write_fixed_kml(path: Path, source: Path, origin: dict, rings: dict) -> None:
    """Write the corrected rings back, keeping every other byte as it was."""
    kx = M_PER_DEG_LON_AT_EQ * math.cos(math.radians(origin["lat"]))
    ky = M_PER_DEG_LAT
    text = source.read_text()
    matches = list(re.finditer(r"[ \t]*<Placemark\b.*?</Placemark>", text, re.S))
    ordered = iter(rings.values())
    out, pos = [], 0
    for match in matches:
        block = match.group(0)
        name_match = re.search(r"<name>(.*?)</name>", block, re.S)
        name = name_match.group(1).strip() if name_match else ""
        if name not in ("Khet area", "Pond", "road"):
            ring = next(ordered)
            lonlat = [(origin["lon"] + x / kx, origin["lat"] - z / ky) for x, z in ring]
            block = write_block(block, lonlat)
        out.append(text[pos : match.start()])
        out.append(block)
        pos = match.end()
    out.append(text[pos:])
    path.write_text("".join(out))


def assign_coverage_anchored(parcels: list, farm: list, road: list | None):
    """Polygonise the rings and give every face one owner.

    Like build_neighbours.assign_coverage, but the road is an anchor too, so
    fields tile exactly up to its edges instead of stopping short of it.
    """
    names = [f"p{i + 1}" for i in range(len(parcels))]
    rings = dict(zip(names, parcels))
    polys = {n: Polygon(r) for n, r in rings.items()}
    farm_poly = Polygon(farm)
    road_poly = Polygon(road) if road else None
    farm_prep = prep(farm_poly)
    road_prep = prep(road_poly) if road_poly else None

    anchors = [LineString(farm + [farm[0]])]
    if road:
        anchors.append(LineString(road + [road[0]]))
    lines = unary_union([LineString(r + [r[0]]) for r in rings.values()] + anchors)
    faces = [f for f in polygonize(lines) if f.area > 1e-6]

    owners: dict[int, str] = {}
    unassigned = []
    for fi, face in enumerate(faces):
        point = face.representative_point()
        if farm_prep.covers(point):
            owners[fi] = "farm"
            continue
        if road_prep and road_prep.covers(point):
            owners[fi] = "road"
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
            n: face.boundary.intersection(poly.boundary).length for n, poly in polys.items()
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
            geom = max(geom.geoms, key=lambda part: part.area)
        result[n] = geom
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description="Rebuild neighbours from a KML.")
    parser.add_argument("--kml", type=Path, required=True)
    parser.add_argument("--out", type=Path, default=NEIGHBOURS_JS)
    parser.add_argument("--field-js", type=Path, default=FIELD_JS)
    parser.add_argument("--no-write", action="store_true")
    parser.add_argument(
        "--write-kml",
        type=Path,
        default=None,
        help="also write a corrected KML (single shared sides, no gaps or overlaps) here",
    )
    parser.add_argument("--max-overlap", type=float, default=1.0, help="m2")
    parser.add_argument("--max-gap", type=float, default=1.0, help="m2")
    args = parser.parse_args()

    field = read_field(args.field_js)
    origin = field["origin"]
    farm = [tuple(p) for p in field["boundary"]]
    farm_poly = Polygon(farm)

    placemarks = read_kml(args.kml.expanduser(), origin)
    farm_ring = None
    road_ring = None
    parcels, sources = [], []
    for name, points in placemarks:
        if name == "Khet area":
            farm_ring = points
            continue
        if name == "Pond":
            continue
        if name == "road":
            road_ring = points
            continue
        parcels.append(points)
        sources.append(name)

    if farm_ring is None:
        raise SystemExit("no 'Khet area' placemark in the KML")
    kml_farm = Polygon(farm_ring)
    drift = kml_farm.exterior.hausdorff_distance(farm_poly.exterior)
    if drift > 0.05:
        raise SystemExit(f"the KML's farm ring is {drift:.2f} m from data/field.js; refusing to move the anchor")

    print(f"read {len(parcels)} parcels from {args.kml.name}; farm ring matches within {drift:.3f} m")

    welded, merges = weld(parcels, farm)
    road_poly = Polygon(road_ring) if road_ring else None
    if road_ring:
        # The road is the second anchor: field corners snap onto its edges.
        welded, road_merges = weld(welded, road_ring)
        merges = merges + road_merges
        welded = insert_farm_nodes(welded, road_ring)
    welded = insert_farm_nodes(welded, farm)
    for i, ring in enumerate(welded):
        if not Polygon(ring).is_valid:
            raise SystemExit(f"parcel {i + 1} ({sources[i]}) became self-intersecting; aborting")
    cleaned = [canonical_ring(ring) for ring in welded]
    parts = assign_coverage_anchored(cleaned, farm, road_ring)
    holes = sum(len(p.interiors) for p in parts.values())
    if holes:
        print(f"  note: {holes} field hole(s) inside the road are not drawn")

    final_rings = {
        f"p{i + 1}": canonical_ring(list(parts[f"p{i + 1}"].exterior.coords)[:-1])
        for i in range(len(parcels))
    }
    polys = {key: Polygon(ring) for key, ring in final_rings.items()}

    lines = [
        Polygon(ring).exterior for ring in final_rings.values()
    ] + [farm_poly.exterior]
    if road_poly is not None:
        lines.append(road_poly.exterior)
    from shapely.ops import polygonize, unary_union

    faces = [f for f in polygonize(unary_union(lines)) if f.area > 1e-6]
    check = dict(polys)
    if road_poly is not None:
        check["road"] = road_poly
    report = coverage_report(check, farm_poly, faces)
    print(
        f"  overlap {report['overlap_m2']:.4f} m2, gap {report['gap_m2']:.4f} m2, "
        f"inside farm {report['inside_farm_m2']:.4f} m2"
    )
    if report["overlap_m2"] > args.max_overlap or report["gap_m2"] > args.max_gap:
        raise SystemExit("coverage is not clean enough; nothing written")

    bands, road_width = road_bands(road_ring) if road_ring else ([], 0)
    road = {"width_m": round(road_width, 1), "bands": bands}
    bunds = shared_edges(polys)

    xs = [x for p in polys.values() for x, _ in p.exterior.coords]
    zs = [z for p in polys.values() for _, z in p.exterior.coords]
    data = {
        "source": args.kml.name,
        "count": len(polys),
        "area_ac": round(sum(p.area for p in polys.values()) / ACRE, 3),
        "extent": {
            "min_x": round(min(xs), 3),
            "max_x": round(max(xs), 3),
            "min_z": round(min(zs), 3),
            "max_z": round(max(zs), 3),
        },
        "parcels": [
            {
                "id": key,
                "label": f"Field {i + 1}",
                "source": sources[i],
                "area_ac": round(polys[key].area / ACRE, 3),
                "boundary": final_rings[key],
                "ground": final_rings[key],
            }
            for i, key in enumerate(polys)
        ],
        "bunds": bunds,
        "road": road,
        "analysis": {
            **report,
            "parcels": len(polys),
            "welded_merges": sum(m - 1 for m in merges),
        },
    }

    if args.no_write:
        print(json.dumps(data["analysis"], indent=2))
        print("--no-write: nothing written")
        return 0

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        "/** Generated by scripts/import_kml.py - do not edit by hand. */\n"
        "export const NEIGHBOURS = "
        + json.dumps(data, ensure_ascii=False, indent=2)
        + ";\n"
    )
    print(f"wrote {args.out} - {data['count']} parcels, {data['area_ac']:.3f} ac, {len(bunds)} bunds")

    if args.write_kml:
        args.write_kml.parent.mkdir(parents=True, exist_ok=True)
        write_fixed_kml(args.write_kml, args.kml.expanduser(), origin, final_rings)
        # Read it back and confirm the written rings still form a clean coverage.
        check = []
        for name, points in read_kml(args.write_kml, origin):
            if name in ("Khet area", "Pond", "road"):
                continue
            check.append(Polygon(points))
        overlap = 0.0
        for i, a in enumerate(check):
            for b in check[i + 1:]:
                overlap += a.intersection(b).area
        inside = sum(p.intersection(farm_poly).area for p in check)
        print(
            f"wrote {args.write_kml} - read back: {len(check)} parcels, "
            f"overlap {overlap:.4f} m2, inside farm {inside:.4f} m2"
        )
        if overlap > args.max_overlap or inside > args.max_overlap:
            raise SystemExit("the written KML does not read back clean")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
