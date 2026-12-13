#!/usr/bin/env python3
"""Fetch mandi prices around the farm and write data/mandi.json.

Source: data.gov.in "Current Daily Price of Various Commodities from Various
Markets (Mandi)" — resource 9ef84268-d588-465a-a308-a864a43d0070.

The resource holds only the current day, so this script is designed to be run
daily (GitHub Actions). It merges the day's rows into a rolling window so the
site keeps a little history even though the API does not.

Standard library only. No dependencies.

    python3 scripts/fetch_mandi.py            # fetch and write
    python3 scripts/fetch_mandi.py --discover # list markets seen for targets
    python3 scripts/fetch_mandi.py --dry-run  # fetch, print, write nothing

Key: DATA_GOV_IN_KEY, or ~/.config/khet/datagovin.key
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

RESOURCE = "9ef84268-d588-465a-a308-a864a43d0070"
BASE = f"https://api.data.gov.in/resource/{RESOURCE}"
PAGE = 1000
KEEP_DAYS = 90
IST = timezone(timedelta(hours=5, minutes=30))

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "mandi.json"

# (state, district) exactly as data.gov.in spells them.
TARGETS = [
    ("Rajasthan", "Jaipur"),
    ("Rajasthan", "Alwar"),
    ("Rajasthan", "Bharatpur"),
    ("Rajasthan", "Deeg"),
    ("Uttar Pradesh", "Mathura"),
    ("Uttar Pradesh", "Agra"),
    ("Delhi", "New Delhi"),
    ("Delhi", "North Delhi"),
    ("Delhi", "South Delhi"),
    ("Delhi", "South West Delhi"),
    ("Delhi", "North West Delhi"),
    ("Delhi", "West Delhi"),
    ("Delhi", "East Delhi"),
    ("Delhi", "Central Delhi"),
    ("Delhi", "Shahdara"),
]

COMMODITIES = {
    "Onion", "Potato", "Tomato", "Cauliflower", "Cabbage", "Brinjal",
    "Bhindi(Ladies Finger)", "Wheat", "Paddy(Dhan)(Common)", "Mustard",
}


def read_key() -> str:
    key = os.environ.get("DATA_GOV_IN_KEY", "").strip()
    if key:
        return key
    path = Path.home() / ".config" / "khet" / "datagovin.key"
    if path.exists():
        return path.read_text().strip()
    sys.exit(
        "No API key. Set DATA_GOV_IN_KEY or write it to "
        "~/.config/khet/datagovin.key"
    )


def get(url: str, tries: int = 5) -> dict:
    """GET with backoff. data.gov.in returns 502s under load."""
    delay = 2
    last: Exception | None = None
    for attempt in range(1, tries + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "khet/1.0"})
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.load(r)
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError) as e:
            last = e
            if attempt == tries:
                break
            print(f"  retry {attempt}/{tries - 1} after {e}", file=sys.stderr)
            time.sleep(delay)
            delay *= 2
    raise SystemExit(f"gave up: {last}")


def fetch_all(key: str) -> list[dict]:
    rows: list[dict] = []
    offset = 0
    total = None
    while True:
        qs = urllib.parse.urlencode(
            {"api-key": key, "format": "json", "limit": PAGE, "offset": offset}
        )
        payload = get(f"{BASE}?{qs}")
        if payload.get("status") != "ok":
            raise SystemExit(f"API said: {payload}")
        total = payload.get("total", 0)
        page = payload.get("records") or []
        rows.extend(page)
        print(f"  offset {offset:>5}  +{len(page):<4}  {len(rows)}/{total}")
        if not page or len(rows) >= total:
            return rows
        offset += PAGE
        time.sleep(1)  # be polite


def to_iso(ddmmyyyy: str) -> str | None:
    try:
        return datetime.strptime(ddmmyyyy.strip(), "%d/%m/%Y").date().isoformat()
    except (ValueError, AttributeError):
        return None


def keep(row: dict, targets: set[tuple[str, str]]) -> bool:
    key = (row.get("state", "").strip(), row.get("district", "").strip())
    if key not in targets:
        return False
    if COMMODITIES and row.get("commodity", "").strip() not in COMMODITIES:
        return False
    return True


def shape(row: dict) -> dict:
    return {
        "date": to_iso(row["arrival_date"]),
        "state": row["state"].strip(),
        "district": row["district"].strip(),
        "mandi": row["market"].strip(),
        "commodity": row["commodity"].strip(),
        "variety": (row.get("variety") or "").strip(),
        "grade": (row.get("grade") or "").strip(),
        "min": int(row["min_price"]),
        "max": int(row["max_price"]),
        "modal": int(row["modal_price"]),
    }


def merge(existing: dict, fresh: list[dict]) -> dict:
    """Upsert on (date, mandi, commodity, variety, grade); trim to KEEP_DAYS."""
    cutoff = (date.today() - timedelta(days=KEEP_DAYS)).isoformat()
    seen: dict[tuple, dict] = {}
    for r in (existing.get("rows") or []) + fresh:
        if not r.get("date") or r["date"] < cutoff:
            continue
        seen[(r["date"], r["mandi"], r["commodity"], r["variety"], r["grade"])] = r
    rows = sorted(
        seen.values(),
        key=lambda r: (r["date"], r["state"], r["district"], r["mandi"], r["commodity"]),
    )
    latest = max((r["date"] for r in rows), default=None)
    return {
        "updated": datetime.now(IST).isoformat(timespec="seconds"),
        "latest_arrival_date": latest,
        "source": "data.gov.in resource 9ef84268",
        "window_days": KEEP_DAYS,
        "rows": rows,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--discover", action="store_true",
                    help="print the state/district/market values actually seen")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    key = read_key()
    targets = {(s, d) for s, d in TARGETS}
    print(f"fetching {len(targets)} target districts from data.gov.in…")
    raw = fetch_all(key)
    print(f"  {len(raw)} rows for the country today")

    hits = [r for r in raw if keep(r, targets)]
    print(f"  {len(hits)} rows match the targets and commodity list")

    if args.discover:
        by_district: dict[tuple, set] = {}
        for r in raw:
            k = (r["state"].strip(), r["district"].strip())
            by_district.setdefault(k, set()).add(r["market"].strip())
        print("\nTarget districts present in today's feed:")
        for st, d in TARGETS:
            markets = sorted(by_district.get((st, d), ()))
            flag = "OK " if markets else "MISSING"
            print(f"  {flag} {st} / {d}: {len(markets)} markets")
            for m in markets:
                print(f"        - {m}")
        unknown = sorted({k for k in by_district if k not in targets})
        print(f"\n{len(unknown)} other state/district pairs in the feed "
              f"(not requested) — showing Delhi/Rajasthan/UP only:")
        for st, d in unknown:
            if st in ("Delhi", "Rajasthan", "Uttar Pradesh"):
                print(f"  {st} / {d}")
        return 0

    if not hits:
        print("ERROR: no rows matched — the feed or the district names changed.",
              file=sys.stderr)
        return 1

    shaped = [shape(r) for r in hits]
    existing = json.loads(OUT.read_text()) if OUT.exists() else {}
    doc = merge(existing, shaped)

    if args.dry_run:
        print(json.dumps(doc["rows"][:3], indent=2, ensure_ascii=False))
        print(f"… {len(doc['rows'])} rows in the window, latest {doc['latest_arrival_date']}")
        return 0

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)} — {len(doc['rows'])} rows, "
          f"latest arrival {doc['latest_arrival_date']}")

    per: dict[str, int] = {}
    for r in doc["rows"]:
        if r["date"] == doc["latest_arrival_date"]:
            per[r["district"]] = per.get(r["district"], 0) + 1
    for d, n in sorted(per.items()):
        print(f"  {d:<14} {n:>4} rows on the latest day")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
