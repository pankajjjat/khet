# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The farm's owner and their family, using it as a personal record and reference for their own 1.945 acre farm-house site near 27.282233° N, 77.470644° E (village Nagla Tuhiram, Tehsil Kumher, Deeg district, Rajasthan, per the Khasra papers). The crop knowledge pages are written for readers most comfortable in Hindi/Hinglish; the farm, weather and mandi pages stay in English. That split is a confirmed choice, not an accident.

## Product Purpose

A home on the web for one real farm. It keeps the surveyed shape of the holding (boundary, pond, gate, farm house, tree line, track), the Khasra papers, today's weather and mandi prices, and crop notes in one place. Success means the family can open it and see the farm and what it needs without asking anyone.

## Positioning

It is built from this farm's own survey, not a template: the boundary, pond, gate, fence line and village road all come from the surveyed KML, and the crop guidance speaks to the family's own crops in Hindi/Hinglish. A neighbouring product could not truthfully copy it without the same survey and the same family context.

## Operating Context

A static site served from the repository root on GitHub Pages (`pankajjjat.github.io/khet`). No build step; three.js and the font are vendored, so it works offline except the live weather call. It is responsive, so it reads on a phone as well as a desktop. Data is refreshed by small scripts: daily mandi rows from the Agmarknet feed via data.gov.in (key kept out of the repo), monthly mandi history from CEDA Ashoka University, farm geometry from the survey pipeline.

## Capabilities and Constraints

Confirmed in the codebase:

- **Farm scene** (`index.html`): an orbiting 3D drone view of the surveyed holding with Farm / All fields extents, click-to-circle the farm house, a detail card for the pond, house and field, and a Khasra papers dialog. `?still` freezes the orbit; `?debug` exposes `window.__khet`.
- **Weather** (`weather.html`): current conditions, the sun on its real sunrise-to-sunset arc, detail tiles and a seven-day forecast from Open-Meteo, refreshed every ten minutes, with a graceful failure message.
- **Water** (`water.html`): the surveyed pond surface, an adjustable depth (about 17-18 ft when full), irrigation / evaporation / seepage against the water held, days of water left, and 30-day rain, reference ET and 7-day rain from Open-Meteo. Assumptions persist on the device.
- **Mandi** (`mandi.html`): daily prices and monthly district history with commodity / district / year filters.
- **Knowledge** (`knowledge.html`, `crop.html?c=<id>`): a crop index and one page per crop in Hindi and Hinglish, with a lifecycle blueprint, stage-by-stage guidance, key facts, sources and a language switch. Crops are `wheat, paddy, maize, gram, mustard, potato, onion, tomato, beetroot`, grouped as `cereal, pulse, oilseed, vegetable`.
- A shared dropdown menu on every page, accessible labels, and a no-JavaScript / no-3D fallback.

Constraints:

- No build step; static files only; vendored dependencies; GitHub Pages.
- Generated data files are marked do-not-edit (`data/field.js`, `data/neighbours.js`).
- Crop notes live in `data/crops.js`; a new crop is one appended entry.

## Brand Commitments

Name: **Farm-House** on the pages, `khet` for the repo and URL. Voice: plain, warm and bilingual - English for the farm, weather and mandi chrome, Hindi/Hinglish for crop guidance.

## Evidence on Hand

Real data and documents, not placeholders:

- `data/source/khet-latest.kml` - the surveyed boundary.
- `data/field.js`, `data/neighbours.js` - generated farm geometry, nine parcels, bunds and road.
- `assets/` - the Khasra papers.
- `data/crops.js` - crop notes with sources.
- `data/mandi.json`, `data/mandi-history.json` - real mandi prices.
- `scripts/` - the survey and data-fetch pipeline.

## Product Principles

1. One real farm, not a template - this survey, these crops, this family.
2. Every line and number traces to real data (the survey, the live feed, the official archive); nothing is drawn or invented by hand.
3. Speak each reader's language - Hindi/Hinglish where the crop advice is read, English for technical chrome.
4. It must work in a field: static, offline-capable, no build step, readable on a phone.
5. Grow one piece at a time; each page stays one clear shot.
