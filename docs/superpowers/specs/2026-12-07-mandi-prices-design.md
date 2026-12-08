# Mandi prices for khet — design

2026-12-07

## Intent

The site `pankajjjat.github.io/khet` is a single-screen 3D view of a 1.945 acre
farm at 27.2822 N, 77.4706 E (Mathura district, Uttar Pradesh). Its owner sells
produce at nearby mandis and wants the same site to answer three questions:

1. What is my crop worth today, at the mandis around me?
2. How has that price moved over the years (season, festival peaks, MSP)?
3. Where should I take the harvest — which of the ~20 nearby mandis pays most
   after distance?

This is a personal decision tool, not a public data portal.

## What exists today

- Static site on GitHub Pages, served from `main` at the repo root.
- No build step. Vanilla ES modules. three.js r180 and the font are vendored,
  and the README states "no network at runtime".
- One page: `index.html` + `main.js` (3D scene) + `data/field.js` (generated
  geometry). `data/field.js` is written by a Python script that lives outside
  this repo and is committed by hand.
- Visual language: white, Instrument Serif display, Adwaita Sans body, tokens
  `--ink --muted --faint --rule --green`, `--pad: clamp(20px, 3.4vw, 46px)`.
  Restrained, print-like, one idea per screen.

## Goals

- The latest reported modal price per quintal, per commodity, for ~20 mandis
  within about 60 km of the farm, with distance.
- A price history chart per commodity: enough years to see the annual cycle.
- A "where to sell" ranking that accounts for distance, not just headline price.
- MSP as a reference line, because "is this a good price" is the actual question.
- Zero running cost, zero server to babysit, and the key never in the repo.
- The existing farm page keeps working exactly as it does now.

## Non-goals

- Not a public API for other people.
- Not every commodity in India. Only what is grown or sold around Mathura, plus
  a few staples for comparison.
- No user accounts, no login, no write actions.
- No live intraday ticker. Daily granularity is the real granularity of mandi
  reporting.
- **No arrival tonnage in v1.** The chosen live source does not carry it; see
  "Arrivals" under Decisions.

## Anti-goals (would make this a failure even if it runs)

- A page that silently shows stale numbers as if they were today's.
- A captcha solver or anything that hides that we are scraping a government
  site's anti-automation control.
- A build step, npm install, or a charting library added to a repo whose whole
  charm is that it is three files and no toolchain.
- An API key committed to a public repository.

## Constraints found in recon

- `agmarknet.gov.in` is now "Agmarknet 2.0", a React app over
  `api.agmarknet.gov.in/v1`. Metadata is open (609 commodities, 36 states,
  districts, markets). **Every price/arrival endpoint requires a captcha** or a
  `report_ticket` obtained by solving one. `learn_site` cannot pass it.
- `agmarknet.ceda.ashoka.edu.in` (CEDA, Ashoka University, same DMI source) has
  an open JSON API, no key: `/api/prices` (POST) with
  `{state_id, commodity_id, district_id, calculation_type, start_date,
  end_date}`, `calculation_type` `d` or `m`. 453 commodities, 36 states,
  districts. Daily and monthly back to 2005. **Data currently ends around
  October 2025** — roughly a 14-month gap to today. District aggregates, not
  individual mandis.
- `data.gov.in` resource `9ef84268-d588-465a-a308-a864a43d0070` ("Current Daily
  Price of Various Commodities from Various Markets (Mandi)") is market-level —
  state, district, market, commodity, variety, grade, min/max/modal price,
  arrival date — updated daily, free, no captcha, but needs a free API key and
  holds only the current day.

### Verified with the real key (2026-12-07)

- Resource returns `status: ok`, **13,376 rows** for the current day.
- Fields, exactly: `state, district, market, commodity, variety, grade,
  arrival_date, min_price, max_price, modal_price`. **No arrivals column** —
  the reviewer was right.
- `arrival_date` format is `DD/MM/YYYY`, e.g. `07/12/2026`.
- Prices are integers in ₹ per quintal.
- CEDA ids for the ten proposed commodities: onion 23, potato 24, tomato 78,
  cauliflower 34, cabbage 154, brinjal 35, bhindi 85, wheat 1,
  paddy(common) 2, mustard 12.
- CEDA state Uttar Pradesh = 9; districts Mathura 145, Agra 146, Firozabad 147,
  Aligarh 143, Etah 201. Hathras and Kasganj are not in CEDA's district list.
- CEDA monthly coverage for Mathura district: onion 183 points (2006-06 →
  2025-10), potato 250 (2005-01 →), tomato 170, wheat 250. Confirms the archive
  ends at 2025-10.

## Approaches considered

**A. Server + database, site queries an endpoint.** Best for arbitrary queries
and growth, but it needs a host, a database, a cron, and TLS — a second system
to keep alive for one user's dashboard.

**B. Scheduled job writes JSON into the repo, Pages serves it.** The job runs on
GitHub Actions, commits `data/*.json`, Pages redeploys. No server, no cost,
history is versioned in git, and the page stays a static file. Downside: no
ad-hoc queries; the set of questions must be decided in advance.

**C. Browser calls data.gov.in directly.** The key would ship to every visitor
and each page view burns rate limit. Rejected.

**Chosen: B.** It matches the repo's constraints exactly (static, no build step,
no runtime network to third parties — the page fetches its own committed JSON),
and the questions here are known in advance.

## Architecture

```
GitHub Actions (cron 07:00 and 13:00 IST, + manual dispatch)
  └─ scripts/fetch_prices.py
       ├─ data.gov.in  /resource/9ef84268…  (today, market-level, paginated)
       ├─ filter to the mandi list in data/mandis.json
       ├─ upsert by (date, mandi, commodity, variety, grade)
       └─ append to data/prices/<district>.json   (rolling 90 days)
  └─ scripts/rollup_history.py
       └─ month-to-date mean of our own rows → data/history/<commodity>.live.json
  └─ commit + push  →  Pages redeploys

One-time (run locally, committed by hand, like data/field.js)
  └─ scripts/backfill_history.py
       └─ CEDA /api/prices → data/history/<commodity>.archive.json (monthly, 2005→)
```

- `data/mandis.json` — the ~20 mandis: name, district, state, lat, lon,
  distance_km from the farm origin, and the data.gov.in market name to match.
  Curated once, hand-checked; the script only reads it.
- `data/commodities.json` — one entry per commodity: display name, CEDA
  `commodity_id`, the data.gov.in `commodity` string, and MSP by marketing year.
  This is the join table between the two sources; nothing is matched by fuzzy
  string.
- `data/prices/<district>.json` — array of daily rows, trimmed to a rolling 90
  days so the repo does not grow without bound.
- `data/history/<commodity>.archive.json` — CEDA monthly series, district level.
- `data/history/<commodity>.live.json` — monthly mean of our own market rows,
  written by `rollup_history.py`.
- `mandi.html` + `mandi.js` + a `style.css` addition — the page.
- Link from the farm page footer: "Mandi prices →".

## Data model

```json
// data/prices/mathura.json
{
  "updated": "2026-12-07T13:00:00+05:30",
  "latest_arrival_date": "2026-12-07",
  "source": "data.gov.in resource 9ef84268",
  "rows": [
    { "date": "2026-12-07", "mandi": "Mathura", "commodity": "Onion",
      "variety": "Other", "grade": "FAQ",
      "min": 1800, "max": 2400, "modal": 2100 }
  ]
}
```

```json
// data/history/onion.archive.json
{
  "commodity": "Onion", "unit": "₹/quintal", "source": "CEDA /api/prices",
  "scope": "Mathura district, monthly mean",
  "series": [ { "t": "2025-10", "min": 1500, "max": 2600, "modal": 2100 } ]
}
```

```json
// data/commodities.json
{ "onion": { "name": "Onion", "ceda_id": 23, "gov_commodity": "Onion",
             "msp": { "2025-26": null, "2026-27": null } } }
```

Prices are ₹ per quintal, as the sources report them. No unit conversion.

## Mandi selection

The 20 mandis are not guessed from a radius query — they are listed in
`data/mandis.json` with coordinates, chosen from Mathura, Agra, Hathras, Aligarh,
Firozabad, Palwal, and Bharatpur districts, then pruned to what the API actually
reports on. Distance is computed once with the haversine formula from
`FIELD.origin` and stored; the page does not recompute it.

## "Where to sell" logic

For a chosen commodity:

```
net_per_quintal = modal_price − (distance_km × 2 × transport_rate_per_km_per_quintal)
```

- `transport_rate` is a single constant, default ₹3.5 per km per quintal,
  editable in `mandis.json` so it can be tuned without touching code.
- Rank by `net_per_quintal`, not by headline modal price.
- Show the delta against the best mandi.
- The harvest quantity input only multiplies the total ("10 qtl → ₹21,000"); it
  does not change the ranking, because the cost model has no fixed per-trip term.
  It is labelled "proceeds", never "best for 10 qtl".
- If a mandi has no row for the latest arrival date, show "no report", never a
  carried-forward number.

## Decisions

Calls made while reviewing this document, recorded so they are not re-litigated:

- **Arrivals are out of v1.** The data.gov.in mandi resource carries state,
  district, market, commodity, variety, grade, arrival_date and min/max/modal
  price — no tonnage. The "thin market" warning is therefore cut rather than
  faked. Tonnage needs agmarknet's captcha-gated reports; that is Phase 2 and
  only if the owner asks for it.
- **Two history series, never joined.** `*.archive.json` is CEDA's district
  monthly mean; `*.live.json` is the mean of our own market rows. They use
  different definitions, so the chart draws them as two strokes (solid archive,
  dotted live) with a labelled break, and no percentage change is computed
  across the boundary.
- **The headline number is the best-net mandi**, i.e. the one you would actually
  drive to — not the nearest, not a district average. Its timestamp is the
  row's `arrival_date`, worded "as of 07 Dec", never "today".
- **"vs last month" is same-source only**: the selected mandi's modal today
  against its own modal in the last month present in `live.json`. Before 30 days
  of live data exist, the comparison is hidden rather than borrowed from the
  archive.
- **One row per mandi per commodity per day for display.** If several
  varieties/grades report, prefer grade `FAQ`, then variety `Other`/`Local`,
  then the row with the highest modal; the chosen variety is shown in the row's
  title attribute so the number is not anonymous. The fetcher stores all rows;
  the choice happens in the page.
- **The cron runs twice a day** (07:00 and 13:00 IST) because data.gov.in keeps
  only the current day and a missed run is a permanent hole. An empty day exits
  non-zero so GitHub emails a failure instead of committing nothing quietly.
- **MSP is a static table** in `data/commodities.json`, hand-updated when CACP
  announces a year, drawn as a horizontal reference line. No MSP source is
  scraped.
- **Commodity names are joined by `data/commodities.json`, never by string
  matching.** CEDA and data.gov.in use different taxonomies.

## UI

A second page in the same visual language: white, Instrument Serif headings,
hairline rules, the `--green` accent for the best mandi. One column, max-width
~1100px, no cards, no shadows.

```
Mandi prices                                  ● 07 Dec, 13:00 · data as of 07 Dec
Mathura · 20 mandis within 60 km

[ Onion ▾ ]    Best net  ₹2,180 /qtl   ▲ 4.2% vs last month

  ₹ ┤  ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈  MSP ₹2,400
    │        ╭───────────╮
    │  ╭─────╯           ╰──╮ · · · · · ·
    └──┴───────────────────────┴────────
      2021   2022   2023   2024   2025  │ 2026
                                     archive│live

Where to sell
  Khair         12 km   ₹2,180   ▲ best
  Mathura        4 km   ₹2,100   −₹80
  Chhata        28 km   ₹2,050   −₹130
  ...
  ─ no report: Raya, Mant

10 qtl → ₹21,800 at Khair (before transport)
Source DMI · data.gov.in · archive via CEDA
```

Chart: hand-rolled inline SVG, ~120 lines, no library. Hover shows the month and
price. Mobile: the table collapses to two lines per mandi.

## Secrets

- The data.gov.in key lives only in the GitHub Actions secret
  `DATA_GOV_IN_KEY`, read by the workflow as an env var.
- Local runs read `~/.config/khet/datagovin.key`. Never written to the repo.
- If the key leaks, rotate it at data.gov.in; nothing else breaks.

## Risks and open items

1. **The 14-month gap (Nov 2025 → today).** CEDA stops at Oct 2025; data.gov.in
   starts today. The chart shows a labelled break between the two series. The
   gap closes only by (a) our daily job accumulating forward, or (b) an optional
   one-time backfill against agmarknet itself with one human-solved captcha per
   session. (b) is the only route to market-level history and is deliberately
   left out of the first build.
2. **A missed day is permanent.** data.gov.in holds only the current day, so if
   both cron runs fail there is no refetch. Mitigation: two runs, a non-zero
   exit on an empty day, and the GitHub failure email. Accepted for v1.
3. **data.gov.in rate limits and pagination.** Unknown until the key is in hand;
   the fetcher paginates with a conservative limit, retries once, and fails
   loudly rather than writing a partial day.
4. **Market-name matching.** data.gov.in names ("Mathura", "Kosi Kalan",
   "Chhata") must match the curated list exactly, including spelling variants.
   Unmatched rows are reported in the workflow log, not silently dropped.
5. **MSP needs a yearly hand edit** when CACP announces new support prices. It
   is a table, not a feed; if it goes stale the chart will say so by drawing the
   line only for years that have a value.
6. **Commodity scope.** The first build covers ~10 commodities; adding more is
   one entry in `data/commodities.json` once the pattern is proven.

## What's left to the builder

- Exact commodity list (proposed: onion, potato, tomato, cauliflower, cabbage,
  brinjal, okra, wheat, paddy, mustard).
- Exact 20 mandis, subject to what the API reports.
- Chart interaction details.
- Whether the farm page links to the mandi page or the mandi page becomes the
  landing page.
