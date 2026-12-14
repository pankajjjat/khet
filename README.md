# Farm-House

A home on the web for one real farm: a 1.945 acre farm-house site at
27.2822° N, 77.4706° E, in Nagla Tuhiram, Tehsil Kumher, Deeg district,
Rajasthan, as the Khasra papers record it.

The front page is a slow orbiting drone view of the holding. Its boundary,
pond, gate, fence line, running track and village road come from surveyed KML -
nothing is drawn by hand. Around it sit the neighbouring fields, and around
those the village on satellite imagery. The rest of the site keeps the papers,
the weather, mandi prices, a field journal and crop notes in one place.

**Live:** <https://pankajjjat.github.io/khet/>

![The farm view](docs/farm.jpg)

*The farm view by day. After sunset the site turns dark and the boundary lamps
switch on - see [the night view](docs/farm-night.jpg).*

## Run locally

```bash
python3 -m http.server 8765
```

Open <http://127.0.0.1:8765/>. No build step, no dependencies to install.
three.js and the font are vendored, so the site works offline once loaded
(the service worker caches it); only the weather and mandi feeds need network.

`?still` freezes the orbit (handy for screenshots). `?debug` exposes
`window.__khet` and `window.__theme` for inspection.

## Pages

| Page | What it is |
|---|---|
| `index.html` | The farm scene. Click the house to circle it; click the field to fly back. The marker at the farm's centre opens its Khasra papers. |
| `weather.html` | Now, the sun's real arc, eight detail tiles and a seven-day forecast from Open-Meteo. |
| `records.html` | A field journal kept on this device: sowing, water, spray, harvest, sale - with units, payment, status, machine, labour, party, filters, a spending chart and JSON/CSV export. |
| `mandi.html` | Today's mandi rates (data.gov.in) and the monthly archive since 2005 (CEDA), filterable by commodity, district and year. |
| `knowledge.html` | The crop index. Each crop has its own page (`crop.html?c=<id>`) in English, Hinglish or Hindi, with a lifecycle blueprint, isometric stage cards, key facts, a glossary and sources. |

## Day and night

The site follows the sun at the field: dark after sunset, light again at
sunrise, computed from the farm's coordinates (`theme.js`) with no network call.
At night the boundary lamps switch on and the scene drops to moonlight. A small
button in the bottom-right corner cycles Auto / Light / Dark and remembers the
choice.

## Satellite imagery

The farm view lies on one georeferenced satellite image of the village
(`assets/satellite.jpg`, 3 km square), fetched once by
`scripts/fetch_satellite.py` from Esri World Imagery and committed - so the site
needs no key and no network at runtime. Credit: **Imagery © Esri, Maxar,
Earthstar Geographics**.

## Layout

```
khet/
├── index.html           farm scene shell and import map
├── weather.html         weather page
├── records.html         field journal
├── mandi.html           mandi prices
├── knowledge.html       crop index
├── crop.html            one crop page (?c=<id>)
├── style.css            typography and layout, light and dark
├── main.js              three.js scene, camera, materials, lights
├── weather.js           Open-Meteo call and the sun arc
├── records.js           the journal (localStorage + export)
├── mandi.js             renders the daily rates and the archive
├── knowledge.js         renders the crop index
├── crop.js              renders one crop in English, Hinglish or Hindi
├── menu.js              the shared dropdown menu
├── theme.js             day/night from the sun, the theme override, PWA
├── sw.js                offline cache
├── manifest.webmanifest
├── data/
│   ├── field.js            farm geometry + stats (generated, do not edit)
│   ├── neighbours.js       fields, bunds and road (generated, do not edit)
│   ├── crops.js            crop notes, three languages, with sources
│   ├── satellite.js        bounds of the satellite image
│   ├── mandi.json          today's mandi rates
│   ├── mandi-history.json  monthly mandi archive
│   └── source/             the surveyed KML files
├── scripts/             data pipelines (see below)
├── assets/              font, Khasra papers, satellite image, icons
├── vendor/              three.js r180 + OrbitControls (local, offline)
└── favicon.svg|ico, .nojekyll
```

## Data pipelines

All scripts are plain Python 3; the survey ones need Shapely 2.x
(`python3 -m pip install shapely`).

| Script | Reads | Writes |
|---|---|---|
| `import_kml.py` | a surveyed KML | `data/neighbours.js` (and a corrected KML with `--write-kml`) |
| `build_neighbours.py` | the original survey KML | the welded KML and `data/neighbours.js` |
| `verify_coverage.py` | a KML | a report; exits non-zero on overlap, gap or unshared side |
| `fetch_mandi.py` | data.gov.in (key needed) | `data/mandi.json` |
| `fetch_mandi_history.py` | CEDA, Ashoka University | `data/mandi-history.json` |
| `fetch_satellite.py` | Esri World Imagery | `assets/satellite.jpg`, `data/satellite.js` |

### Importing an updated KML

```bash
python3 scripts/import_kml.py --kml "path/to/survey.kml" \
  --out data/neighbours.js --write-kml data/source/fixed.kml
```

The farm ring ("Khet area") must match `data/field.js` exactly - it is the
anchor and is never moved. The road is a second anchor, so fields meet it
exactly. Every other polygon becomes a field: corners are welded, the rings are
polygonised into one clean coverage (no overlap, no gap), shared sides become
bunds, and the road polygon is split into its three bands. It writes nothing
unless the checks pass; `--no-write` inspects a run without writing.

### Farm geometry

`data/field.js` comes from the survey project outside this repo, and is
committed by hand:

```bash
cd ~/pankaj-project
python3 scripts/build_web_data.py --out ~/khet/data/field.js
```

### Mandi prices

The daily feed needs a free data.gov.in key, kept out of the repo:

```bash
python3 scripts/fetch_mandi.py
```

The key is read from `DATA_GOV_IN_KEY` or `~/.config/khet/datagovin.key`. The
script keeps a rolling 90-day window for the districts around the farm. The
monthly archive needs no key:

```bash
python3 scripts/fetch_mandi_history.py
```

It lags the daily feed, so the page always labels the last month it has.

## Records

Entries live in the browser's `localStorage` - nothing is sent anywhere. Use
**Export JSON** to keep a copy and **Import JSON** to move them to another
device, and **Export CSV** for a spreadsheet.

## Deploy

GitHub Pages serves `main` from the repository root. Push to `main` and
<https://pankajjjat.github.io/khet/> rebuilds automatically.
