# Farm-House

A single-screen, white page with a slow orbiting drone view of a 1.945 acre
farm-house site. The boundary shape, pond, gate, fence line and village road are
all derived from the surveyed KML — nothing is drawn by hand. Inside the field,
a tree line and a 3 ft running track ring the boundary, the pond has a stone
edge and a small gate, and a car and motorcycle wait on the pad in front of the
house. The farm house is a 12 × 36 ft two-storey building with an external
stair, an upper room and an open gym terrace.

**Live:** <https://pankajjjat.github.io/khet/>

## Run locally

```bash
cd ~/khet
python3 -m http.server 8765
```

Open <http://127.0.0.1:8765/>. No build step. three.js and the font are
vendored, so the scene itself needs no network; the only request at runtime is
the live weather call described below.

`?still` freezes the orbit (handy for screenshots). `?debug` exposes
`window.__khet` for inspection.

Click the farm house to circle it closely; click the field (or press **Farm**)
to fly back out to the whole plot. A faint circle sits at the centre of every
field; click one to open that field's Khasra jamabandi papers.

## Live weather

A small card centred on the top edge shows the weather at the field. It calls
[Open-Meteo](https://open-meteo.com) (free, no key, CORS-enabled) for the
coordinates in `data/field.js`, refreshes every 10 minutes, and shows current
conditions plus a three-day forecast. The sun rides its real sunrise-to-sunset
arc for the field's timezone, so its position matches the actual time of day.
The card belongs to the Farm framing: it hides in the All fields and house
views. If the request fails the card stays hidden and the scene works as before.

## Layout

```
khet/
├── index.html            page shell and import map
├── style.css             typography and layout
├── main.js               three.js scene, camera, materials
├── data/field.js         generated farm geometry + stats (do not edit)
├── data/neighbours.js    generated parcel, bund and road data (do not edit)
├── data/source/          the surveyed KML this site is built from
├── scripts/              pipeline that fixes the survey and writes data/
├── assets/               local Instrument Serif woff2 and the Khasra papers
├── vendor/               three.js r180 + OrbitControls (local, offline)
├── favicon.svg|ico
└── .nojekyll             serve files as-is on GitHub Pages
```

## Regenerating the farm geometry

The farm data comes from the survey project in `~/pankaj-project`:

```bash
cd ~/pankaj-project
python3 scripts/build_web_data.py --out ~/khet/data/field.js
```

Then commit `data/field.js` here. The script projects lon/lat to a local metre
frame about the field centroid and prints the vertex count and extent.

## Regenerating the parcels and the road

The uncle's fields and the village road come from `scripts/build_neighbours.py`
(needs Shapely 2.x, `python3 -m pip install shapely`):

```bash
cd ~/khet
python3 scripts/build_neighbours.py --kml "$HOME/Downloads/khet latest (1).kml"
```

The survey drew every field as its own sketch, so a shared side arrived as two
nearly parallel lines. The script welds those corners onto one line, takes the
farm ring as fixed, and writes the corrected rings back into the KML and to
`data/source/`. It then emits `data/neighbours.js` with the nine parcels, one
bund per shared uncle-to-uncle side, and three road bands (0.8 m shoulder,
4.4 m carriageway, 0.8 m shoulder) that start on the holding's own boundary and
run along the south side to the southern corner of Field 3, so the lane does not
climb the east side of the fields.

The run verifies and prints: overlap `0.0000 m²`, gap `0.0000 m²`, and an equal
internal-boundary length computed two ways — so every internal side is shared by
exactly two fields. Re-running on the already-corrected KML is a no-op.

To check the KML on its own:

```bash
python3 scripts/verify_coverage.py data/source/khet-latest.kml
```

It exits non-zero if any fields overlap, leave a hole, or an internal side is
not shared by exactly two fields.

## Deploy

Pages serves `main` from the repository root. Push to `main` and GitHub
rebuilds <https://pankajjjat.github.io/khet/> automatically.

## Not here yet

Satellite imagery, terrain relief, labels, extra sections. The page is one
shot; content gets added one piece at a time.
