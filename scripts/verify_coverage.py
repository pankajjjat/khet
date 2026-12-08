"""Check that the corrected KML is one clean coverage.

    python3 scripts/verify_coverage.py "data/source/khet-latest.kml"

Prints overlap, gaps and the shared-boundary audit, then exits non-zero if the
fields overlap, leave a hole, or any internal side is not shared by exactly two
fields.
"""
import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from shapely.geometry import LineString, Polygon
from shapely.ops import polygonize, unary_union

ROOT = Path(__file__).resolve().parent.parent
KML = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data" / "source" / "khet-latest.kml"
FIELD_JS = ROOT / "data" / "field.js"
NS = "{http://www.opengis.net/kml/2.2}"
M_LAT = 110574.0
M_LON_EQ = 111320.0
ACRE = 4046.8564224

field = json.loads(re.search(r"export const FIELD = (\{.*\});", FIELD_JS.read_text(), re.S).group(1))
o = field["origin"]
kx = M_LON_EQ * math.cos(math.radians(o["lat"]))
ky = M_LAT


def read(path):
    out = []
    for pm in ET.parse(path).getroot().iter(NS + "Placemark"):
        name = (pm.findtext(NS + "name") or "").strip()
        coords = pm.findtext(".//" + NS + "coordinates")
        if not coords:
            continue
        pts = []
        for token in coords.split():
            lon, lat, *_ = token.split(",")
            pts.append((round((float(lon) - o["lon"]) * kx, 6), round(-(float(lat) - o["lat"]) * ky, 6)))
        if len(pts) > 1 and pts[0] == pts[-1]:
            pts.pop()
        out.append((name, pts))
    return out


placemarks = read(KML)
skip = {"Khet area", "Pond", "Agricultural landscape understanding"}
parcels = [(n, p) for n, p in placemarks if n not in skip and p]
farm = [tuple(p) for p in field["boundary"]]
farm_poly = Polygon(farm)

print(f"{KML.name}: {len(parcels)} parcels, farm {farm_poly.area / ACRE:.3f} ac")

ok = True
polys = {}
for name, ring in parcels:
    poly = Polygon(ring)
    polys[name] = poly
    if not poly.is_valid:
        ok = False
        print(f"  INVALID ring: {name}")
    if len(ring) < 3:
        ok = False
        print(f"  too few corners: {name}")

names = list(polys)
overlap = 0.0
for i, a in enumerate(names):
    for b in names[i + 1:]:
        area = polys[a].intersection(polys[b]).area
        if area > 1e-6:
            print(f"  overlap {a} / {b}: {area:.6f} m2")
        overlap += area
    area = polys[a].intersection(farm_poly).area
    if area > 1e-6:
        print(f"  overlap {a} / farm: {area:.6f} m2")
    overlap += area

# every line in the picture splits the plane; any face with no owner is a gap
rings = [polys[n].exterior.coords[:] for n in names] + [farm + [farm[0]]]
faces = [f for f in polygonize(unary_union([LineString(r) for r in rings])) if f.area > 1e-6]
gaps = []
for face in faces:
    pt = face.representative_point()
    if farm_poly.covers(pt) or any(polys[n].covers(pt) for n in names):
        continue
    gaps.append(face.area)

# every internal metre must be a boundary of exactly two polygons
all_polys = dict(polys)
all_polys["farm"] = farm_poly
union = unary_union(list(all_polys.values()))
perimeters = sum(p.boundary.length for p in all_polys.values())
internal = (perimeters - union.boundary.length) / 2
pair_shared = 0.0
for i, a in enumerate(all_polys):
    for b in list(all_polys)[i + 1:]:
        pair_shared += all_polys[a].boundary.intersection(all_polys[b].boundary).length
missing = internal - pair_shared

print(f"  total area {sum(p.area for p in polys.values()) / ACRE:.3f} ac, "
      f"union {union.area / ACRE:.3f} ac")
print(f"  overlap total {overlap:.6f} m2")
print(f"  gap faces {len(gaps)}, total {sum(gaps):.6f} m2")
print(f"  internal boundary {internal:.2f} m, shared by two {pair_shared:.2f} m, "
      f"missing {missing:.4f} m")

if overlap > 1e-4 or sum(gaps) > 1e-4 or abs(missing) > 0.01:
    ok = False

# who shares with whom
shared = []
for i, a in enumerate(all_polys):
    for b in list(all_polys)[i + 1:]:
        length = all_polys[a].boundary.intersection(all_polys[b].boundary).length
        if length > 0.5:
            shared.append((a, b, length))
print(f"  shared sides: {len(shared)}")
for a, b, length in sorted(shared, key=lambda s: -s[2]):
    print(f"    {a:>6s} | {b:<6s} {length:7.2f} m")

for name, poly in polys.items():
    print(f"  {name:14s} {poly.area / ACRE:6.3f} ac  {len(poly.exterior.coords) - 1} corners")

print("RESULT:", "PASS" if ok else "FAIL")
sys.exit(0 if ok else 1)
