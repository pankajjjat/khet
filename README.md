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
to fly back out to the whole plot. A faint circle at the centre of the farm
opens its Khasra jamabandi papers.

## Weather

The weather has its own page (`weather.html`). It calls
[Open-Meteo](https://open-meteo.com) (free, no key, CORS-enabled) for the
coordinates in `data/field.js`, refreshes every 10 minutes, and shows current
conditions plus a seven-day forecast. The sun rides its real
sunrise-to-sunset arc for the field's timezone, so its position matches the
actual time of day. If the request fails the page says so and the rest of the
site works as before.

## Day and night

The page follows the sun at the field: the site turns dark after sunset and
light again at sunrise, computed from the farm's coordinates (`theme.js`), so
it needs no network. At night the light poles around the boundary come on and
the scene lighting drops to a moonlit level. A small **theme** button in the
bottom-right corner cycles Auto / Light / Dark, and the choice is remembered.

## Pages

The menu links the farm scene (`index.html`), the weather (`weather.html`),
mandi prices (`mandi.html`) and the crop knowledge pages (`knowledge.html`,
one page per crop at `crop.html?c=<id>`). Mandi prices come from
`data/mandi.json`, written by `scripts/fetch_mandi.py` (see below). Crop notes
live in `data/crops.js`, in English, Hindi and Hinglish, each with a
lifecycle blueprint, stage-by-stage guidance and its sources; add a crop by
appending an entry there.

## Layout

```
khet/
├── index.html            farm scene shell and import map
├── weather.html          weather page
├── mandi.html            mandi prices page
├── knowledge.html        crop index
├── crop.html             one crop page (?c=<id>)
├── style.css             typography and layout
├── main.js               three.js scene, camera, materials
├── weather.js            Open-Meteo call and the sun arc
├── mandi.js              renders data/mandi.json
├── knowledge.js          renders the crop index
├── crop.js               renders one crop in Hindi or Hinglish
├── menu.js               the shared dropdown menu
├── theme.js              day/night from the sun, and the theme override
├── data/field.js         generated farm geometry + stats (do not edit)
├── data/neighbours.js    generated parcel, bund and road data (do not edit)
├── data/crops.js         crop notes, Hindi + Hinglish, with sources
├── data/mandi.json       today's mandi rates (fetch_mandi.py)
├── data/mandi-history.json  monthly mandi archive (fetch_mandi_history.py)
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

## Importing an updated KML

`scripts/import_kml.py` rebuilds `data/neighbours.js` from a surveyed KML
(needs Shapely 2.x):

```bash
python3 scripts/import_kml.py --kml "~/Downloads/Untitled map project.kml"
```

The farm ring ("Khet area") must match `data/field.js` exactly - it is the
anchor and is never moved. Every other polygon becomes a field: corners are
welded, the rings are polygonised into one clean coverage (no overlap, no gap),
shared sides become bunds, and the road polygon is split into its three bands.
It writes nothing unless the coverage checks pass; use `--no-write` to inspect a
run, or `--out` to write elsewhere.

Add `--write-kml path/to/fixed.kml` to also write the corrected field rings
back to a KML - two fields then share one boundary line instead of two nearly
parallel ones. `data/source/khet-neighbours-2026-12-fixed.kml` is that output
for the December 2026 survey.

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

## Mandi prices

`mandi.html` reads `data/mandi.json`. Fill it from the data.gov.in daily mandi
feed (needs a free API key, kept out of the repo):

```bash
python3 scripts/fetch_mandi.py            # or: DATA_GOV_IN_KEY=... python3 scripts/fetch_mandi.py
```

The key is read from `DATA_GOV_IN_KEY` or `~/.config/khet/datagovin.key`. The
script keeps a rolling 90-day window of rows for the districts around the farm.

The monthly archive in `data/mandi-history.json` comes from CEDA, Ashoka
University (the Agmarknet archive, no key), for the same districts:

```bash
python3 scripts/fetch_mandi_history.py
```

It lags the daily feed, so the page always shows the last month it has.

## Deploy

Pages serves `main` from the repository root. Push to `main` and GitHub
rebuilds <https://pankajjjat.github.io/khet/> automatically.

## Not here yet

Satellite imagery, terrain relief, labels, extra sections. The page is one
shot; content gets added one piece at a time.
