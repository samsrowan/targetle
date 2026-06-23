#!/usr/bin/env python3
"""Build json/targets.json for Targetle from the raw progress_ndc2 CSV.

A country is *playable* iff it has a valid 2024 linear-compliance gap on the
`_average` NDC variant AND a 2030 goal year. For each such country we emit the
observed series (1990-2024), the harmonized forecast fan (2016-2030), the 2030
NDC target, the linear-compliance-path anchors, the precomputed answer, and the
metadata used by the descriptive-sentence clue.

Run from the repo root:  python3 build/build_data.py
"""

import csv
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, "input", "progress_ndc2.csv")
OUT = os.path.join(ROOT, "json", "targets.json")

BASE_YEAR = 2015
GOAL_YEAR = 2030
OBS_START = 1990
OBS_END = 2024
PROJ_START = 2016  # forecast horizon shown to the player (2015 is the anchor = observed)

INCOME_LABEL = {
    "Low income": "low-income",
    "Lower middle income": "lower-middle-income",
    "Upper middle income": "upper-middle-income",
    "High income": "high-income",
}


def num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def load_rows():
    with open(SRC, newline="") as f:
        rows = list(csv.DictReader(f))
    # drop junk rows (NA year / NA country)
    return [r for r in rows if num(r["year"]) is not None and r["country"] != "NA"]


def by_country(rows):
    out = {}
    for r in rows:
        out.setdefault(r["iso3c"], {})[int(num(r["year"]))] = r
    return out


def series(country_rows, col, y0, y1):
    """Return (years, values) for a column over [y0, y1], skipping missing years."""
    years, vals = [], []
    for y in range(y0, y1 + 1):
        r = country_rows.get(y)
        v = num(r[col]) if r else None
        if v is not None:
            years.append(y)
            vals.append(round(v, 4))
    return years, vals


def build():
    rows = load_rows()
    data = by_country(rows)

    countries = []
    skipped = {"no_gap": 0, "bad_goal": 0, "no_meta": 0}

    for iso, crows in data.items():
        r24 = crows.get(OBS_END)
        if not r24:
            skipped["no_gap"] += 1
            continue

        gap = num(r24["ndc2_compliance_gap_lin_average"])
        if gap is None:
            skipped["no_gap"] += 1
            continue

        if r24["cw_ndc2_ghgtarget_goalyear"] != str(GOAL_YEAR):
            skipped["bad_goal"] += 1
            continue

        base = crows.get(BASE_YEAR)
        ghg_base = num(base["ghg_observed"]) if base else None
        ndc_target = num(r24["ndc2_absolute_average"])
        path_2024 = num(r24["ndc2_compliance_path_lin_average"])
        income = INCOME_LABEL.get(r24["income"])
        poly = num(r24["v2x_polyarchy"])
        region = r24["region_sr"]
        if None in (ghg_base, ndc_target, path_2024, income, poly) or region in ("NA", ""):
            skipped["no_meta"] += 1
            continue

        years_obs, ghg_obs = series(crows, "ghg_observed", OBS_START, OBS_END)
        years_proj, proj50 = series(crows, "proj_50_harmonized", PROJ_START, GOAL_YEAR)
        # align all five percentile arrays to years_proj
        proj = {}
        ok = True
        for p in ("05", "16", "50", "84", "95"):
            yp, vp = series(crows, f"proj_{p}_harmonized", PROJ_START, GOAL_YEAR)
            if yp != years_proj:
                ok = False
                break
            proj[p] = vp
        if not ok or not years_proj:
            # forecast clue would be malformed; skip the country entirely
            skipped["no_meta"] += 1
            continue

        # answer = (observed - path)/path * 100 = -gap ; positive => above path
        answer = round(-gap, 3)

        countries.append({
            "iso3c": iso,
            "name": r24["country"],
            "answer": answer,
            "base_year": BASE_YEAR,
            "ghg_base": round(ghg_base, 4),
            "goal_year": GOAL_YEAR,
            "ndc_target": round(ndc_target, 4),
            "path_2024": round(path_2024, 4),
            "years_obs": years_obs,
            "ghg_observed": ghg_obs,
            "years_proj": years_proj,
            "proj_05": proj["05"],
            "proj_16": proj["16"],
            "proj_50": proj["50"],
            "proj_84": proj["84"],
            "proj_95": proj["95"],
            "income_label": income,
            "regime": "democracy" if poly > 0.5 else "autocracy",
            "region": region,
        })

    countries.sort(key=lambda c: c["name"])

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(countries, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = os.path.getsize(OUT) / 1024
    print(f"Wrote {len(countries)} countries -> {os.path.relpath(OUT, ROOT)} ({size_kb:.0f} KB)")
    print(f"Skipped: {skipped}")
    ans = sorted(c["answer"] for c in countries)
    print(f"Answer range: {ans[0]:+.1f} .. {ans[-1]:+.1f}  (median {ans[len(ans)//2]:+.1f})")


if __name__ == "__main__":
    build()
