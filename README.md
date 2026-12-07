# Farm-House

A single-screen, white page with a slow orbiting drone view of a 1.945 acre
farm-house site. The boundary shape, pond, gate, fence line and village road are
all derived from the surveyed KML — nothing is drawn by hand. The farm house is
a 12 × 36 ft two-storey building with an external stair, an upper room and an
open gym terrace.

**Live:** <https://pankajjjat.github.io/khet/>

## Run locally

```bash
cd ~/khet
python3 -m http.server 8765
```

Open <http://127.0.0.1:8765/>. No build step, no network at runtime — three.js
and the font are vendored.

`?still` freezes the orbit (handy for screenshots). `?debug` exposes
`window.__khet` for inspection.

## Layout

```
khet/
├── index.html            page shell and import map
├── style.css             typography and layout
├── main.js               three.js scene, camera, materials
├── data/field.js         generated geometry + stats (do not edit)
├── assets/               local Instrument Serif woff2
├── vendor/               three.js r180 + OrbitControls (local, offline)
├── favicon.svg|ico
└── .nojekyll             serve files as-is on GitHub Pages
```

## Regenerating the geometry

The data comes from the survey project in `~/pankaj-project`:

```bash
cd ~/pankaj-project
python3 scripts/build_web_data.py --out ~/khet/data/field.js
```

Then commit `data/field.js` here. The script projects lon/lat to a local metre
frame about the field centroid and prints the vertex count and extent.

## Deploy

Pages serves `main` from the repository root. Push to `main` and GitHub
rebuilds <https://pankajjjat.github.io/khet/> automatically.

## Not here yet

Satellite imagery, terrain relief, labels, extra sections. The page is one
shot; content gets added one piece at a time.
