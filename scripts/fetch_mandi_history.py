#!/usr/bin/env python3
"""Fetch monthly mandi price history and write data/mandi-history.json.

Source: CEDA, Ashoka University (https://agmarknet.ceda.ashoka.edu.in), which
serves the Agmarknet/DMI archive as district monthly averages. No key needed.
It lags the daily feed, so the page labels the last month it has.

    python3 scripts/fetch_mandi_history.py

Standard library only.
"""
from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "mandi-history.json"
API = "https://agmarknet.ceda.ashoka.edu.in/api/prices"
START = "2005-01-01"
END = date.today().isoformat()

# The districts around the farm. Deeg was carved out of Bharatpur in 2023, so
# Bharatpur carries the older record for this side.
DISTRICTS = [
    {"state_id": 8, "district_id": 105, "state": "Rajasthan", "district": "Bharatpur"},
    {"state_id": 8, "district_id": 104, "state": "Rajasthan", "district": "Alwar"},
    {"state_id": 9, "district_id": 145, "state": "Uttar Pradesh", "district": "Mathura"},
    {"state_id": 9, "district_id": 146, "state": "Uttar Pradesh", "district": "Agra"},
]

COMMODITIES = [
    (1, "Wheat"),
    (2, "Paddy"),
    (4, "Maize"),
    (6, "Gram"),
    (12, "Mustard"),
    (23, "Onion"),
    (24, "Potato"),
    (78, "Tomato"),
]


def price(value):
    return None if value is None else round(value)


def post(payload: dict) -> list[dict]:
    body = json.dumps(payload).encode()
    request = urllib.request.Request(
        API, data=body, headers={"Content-Type": "application/json", "User-Agent": "khet/1.0"}
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response).get("data") or []


def main() -> int:
    series = []
    for district in DISTRICTS:
        for commodity_id, commodity in COMMODITIES:
            try:
                rows = post(
                    {
                        "state_id": district["state_id"],
                        "district_id": district["district_id"],
                        "commodity_id": commodity_id,
                        "calculation_type": "m",
                        "start_date": START,
                        "end_date": END,
                    }
                )
            except (urllib.error.URLError, TimeoutError, ValueError) as error:
                print(f"  skip {district['district']} / {commodity}: {error}", file=sys.stderr)
                continue
            rows.sort(key=lambda row: row["t"])
            if not rows:
                continue
            series.append(
                {
                    "commodity": commodity,
                    "district": district["district"],
                    "state": district["state"],
                    "rows": [
                        [
                            row["t"],
                            price(row["p_min"]),
                            price(row["p_max"]),
                            price(row["p_modal"]),
                        ]
                        for row in rows
                    ],
                }
            )
            print(f"  {district['district']:<10} {commodity:<8} {len(rows):>4} months")
            time.sleep(0.4)

    latest = max((entry["rows"][-1][0] for entry in series), default=None)
    data = {
        "source": "CEDA, Ashoka University - Agmarknet monthly district averages",
        "unit": "INR/quintal",
        "fetched": date.today().isoformat(),
        "latest_month": latest,
        "columns": ["month", "min", "max", "modal"],
        "series": series,
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)} - {len(series)} series, latest {latest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
