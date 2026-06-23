# Targetle

A browser-based numeric guessing game about climate-pledge compliance. A mystery
country is drawn; you estimate **how many percentage points its 2024 greenhouse-gas
emissions sit above or below a linear path to its 2030 Paris-Agreement (NDC) target**.

- 4 guesses; win by landing **within ±2 percentage points**.
- Each miss unlocks a clue: a description of the country, a forecast fan, then recent
  emissions — plus a higher/lower hint.
- **Daily** puzzle by default; add `?practice` for unlimited random rounds.

Pure static site — vanilla HTML/CSS/JS (ES modules) + [Chart.js](https://www.chartjs.org/)
via CDN. No build step for the app itself.

## Run locally

ES modules require HTTP (not `file://`):

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Rebuild the data

`json/targets.json` is generated from the raw CSV in `input/`:

```bash
python3 build/build_data.py
```

## Deploy (GitHub Pages)

The app lives at the repo root, so serve the repo root via Pages
(Settings → Pages → Branch: `main` / `/root`). `.nojekyll` is included so Pages
serves the `js/` and `json/` folders verbatim. The share link points at
`samsrowan.github.io/targetle`.

> The daily puzzle is a seeded shuffle indexed by day number; the `EPOCH` constant
> in `js/game.js` sets which date is puzzle #1 (currently 2026-06-22 → Greece).
> Change `SHUFFLE_SEED` to reshuffle the country order.

## Layout

```
index.html            css/style.css           js/{data,charts,game,app}.js
json/targets.json      build/build_data.py     input/progress_ndc2.csv (raw)
CLAUDE.md              .nojekyll
```

See `CLAUDE.md` for the full mechanic, data dictionary, and design decisions.
