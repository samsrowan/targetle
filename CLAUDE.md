# CLAUDE.md — Targetle

## Project overview

Targetle is a browser-based numeric guessing game about climate-pledge compliance.
A mystery country is drawn and the player must estimate **how many percentage points
its 2024 GHG emissions sit above (or below) a linear "compliance path" to that
country's 2030 Paris-Agreement NDC target.**

The player starts with limited information and earns more with each wrong guess.
Up to **4 guesses**; a guess is correct when it is **within ±2 percentage points**
of the true value.

The game is a **pure static site** (HTML + CSS + JS, ES modules, no bundler). All
data is **pre-computed by a small Python build script** and exported as a single JSON
file. No server, no framework — deployable to GitHub Pages, Netlify, or any static host.

It is modelled on a sibling game, **Climatle** (see `exemplars/`), and reuses its
dark, data-forward editorial aesthetic, fonts, and vanilla-JS architecture.

---

## The core mechanic (read this first)

For each playable country the dataset defines a **linear compliance path**: a straight
line from the country's emissions in the **base year 2015** to its **2030 NDC target**
(`ndc2_absolute_average`). The path value in year *y* is

```
path(y) = ghg_2015 + (ndc_target − ghg_2015) · (y − 2015) / (2030 − 2015)
```

The **answer** the player guesses is the 2024 **deviation** from that path, signed so
that **positive means emissions are ABOVE the path (behind the pledge)**:

```
answer = (ghg_observed_2024 − path_2024) / path_2024 × 100
```

This equals `−1 × ndc2_compliance_gap_lin_average` at year 2024 (the dataset's `gap`
column uses the opposite sign). Examples: Germany **+2.8** (just above), Brazil
**+63.7** (far above its path — emissions well over the compliant level), Indonesia
**−9.3** (below its path).

A guess `g` is **correct** iff `|g − answer| ≤ 2`.

---

## Game flow & the escalating clues

The single emissions chart gains layers as the player burns guesses. The country is
**never named** until the game ends — the descriptive sentence is a deliberately partial
reveal, so naming the country would defeat it.

| Stage | Shown on screen | Then… |
|-------|-----------------|-------|
| **Guess 1** | Observed GHG **1990–2015**; the **dashed compliance path** 2015→2030; the **2030 NDC target** marker. | Guess. If within ±2 → win. |
| **Guess 2** | + a descriptive sentence: *"This country is a {low / lower-middle / upper-middle / high}-income {democracy / autocracy} in {world region}."* | Guess. |
| **Guess 3** | + the **forecasted** GHG fan **2016–2030** (shaded bands, median highlighted — see below). | Guess. |
| **Guess 4** (final) | + **observed** emissions **2016–2021** (the line extends; 2022–2024 stay hidden — 2024 *is* the answer). | Final guess. |
| **End** | Reveal: country name, full observed series **through 2024**, the 2024 point highlighted against the path, and the true answer. | — |

After a wrong guess the player gets **no higher/lower hint** — only the next chart clue.
They refine their estimate by reading the trend, the target, the glide-path, the forecast
and the recent emissions. A live **guess marker** at 2024 shows what the current slider
value implies (red above the path / green below); the single most-recent **previous
guess** stays on the chart as a muted ring for reference. The answer's range is ≈ −50 … +80.

### Forecast fan (Guess-3 clue)

Use the dataset's harmonized projection percentiles **5 / 16 / 50 / 84 / 95**:

- Outer shaded band = **5th–95th** percentile (90% interval).
- Inner shaded band = **16th–84th** percentile (68% interval, ±1σ).
- **Median = 50th**, drawn as a highlighted line.

> Note: the original brief mentioned "14th/68th" percentiles; the data ships
> 5/16/50/84/95, so we use those.

---

## Data

### Source

`input/progress_ndc2.csv` — one row per `country × year`, 1990–2030, 189 countries,
75 columns. **Do not modify the raw file.** Columns the game uses:

| Column | Meaning |
|--------|---------|
| `country`, `iso3c`, `year` | identity / time |
| `ghg_observed` | observed GHG, MtCO₂e (1990–2024) |
| `proj_05/16/50/84/95_harmonized` | forecast percentiles, MtCO₂e (≈2015–2030) |
| `ndc2_absolute_average` | 2030 NDC target level, MtCO₂e (the path's 2030 endpoint) |
| `ndc2_compliance_path_lin_average` | linear path value in each year |
| `ndc2_compliance_gap_lin_average` | `(path − observed)/path × 100`; **answer = −1× this at 2024** |
| `cw_ndc2_ghgtarget_goalyear` | NDC goal year (must be 2030 to be playable) |
| `income` | World-Bank income group |
| `region_sr` | world region (7-way) used in the descriptive sentence |
| `v2x_polyarchy` | V-Dem electoral-democracy index; **> 0.5 ⇒ democracy**, else autocracy |

### Playable universe — 135 countries

A country is playable iff it has a **valid 2024 linear-compliance gap**, a **2030**
goal year, *and* a complete **forecast fan** (the Guess-3 clue). This yields **135**
countries; all have complete observed series (1990–2024) and complete metadata.
Excluded examples:

- **USA / China / India** — no single-year absolute target ⇒ no linear path exists.
- **Malawi (2040), Uruguay (2025)** — goal year ≠ 2030.
- **10 small states** (Andorra, Barbados, Brunei, Dominica, Grenada, St Kitts & Nevis,
  Mauritania, North Korea, South Sudan, Seychelles) — no harmonized projection data,
  so no forecast clue.

We use the **`_average`** NDC variant throughout (the midpoint of conditional and
unconditional pledges). It is the most complete and keeps the target/path/answer
mutually consistent. Do not mix `_uncond` / `_cond` into the math.

### Build step — `build/build_data.py`

Reads `input/progress_ndc2.csv`, filters to the playable universe, and writes
**`json/targets.json`** (a single array of country objects). Run it whenever the CSV
changes:

```bash
python3 build/build_data.py        # → json/targets.json
```

Per-country JSON shape (snake_case keys):

```jsonc
{
  "iso3c": "DEU",
  "name": "Germany",
  "answer": 2.81,             // signed deviation, + = above path
  "base_year": 2015,
  "ghg_base": 904.24,         // observed at base year (path start)
  "goal_year": 2030,
  "ndc_target": 490.41,       // path 2030 endpoint
  "path_2024": 655.94,
  "years_obs":  [1990, …, 2024],
  "ghg_observed":[…],          // aligned to years_obs
  "years_proj": [2016, …, 2030],
  "proj_05": […], "proj_16": […], "proj_50": […],
  "proj_84": […], "proj_95": […],
  "income_label": "high-income",
  "regime": "democracy",       // polyarchy > 0.5
  "region": "Western Europe and North America"
}
```

The full observed series (incl. 2022–2024) ships in the JSON; the **client** controls
which years are drawn at each stage. This matches the exemplar (client-side puzzle data
is inherently inspectable — acceptable for this game).

---

## Web app

### Tech stack

- **No build step for the web app.** Vanilla HTML + CSS + JS (ES modules, loaded directly).
- **Charts:** [Chart.js](https://www.chartjs.org/) via CDN (one line + area/fan chart).
- **Fonts:** JetBrains Mono (numbers/data) + DM Sans (UI), via Google Fonts.
- No other runtime dependencies.

### File structure (repo root = GH Pages root)

```
index.html              # App shell; loads CSS, JS, Chart.js + fonts via CDN
css/
└── style.css           # Dark editorial theme (adapted from exemplar)
js/                     # ES modules, no bundler
├── data.js             # Loads json/targets.json, exposes accessors
├── charts.js           # Chart.js wrapper: progressive trajectory chart
├── game.js             # State machine: daily/practice, guesses, scoring, share
└── app.js              # Entry point: DOM wiring, slider+number input, render
json/
└── targets.json        # Generated by build/build_data.py
build/
└── build_data.py       # CSV → targets.json
input/
└── progress_ndc2.csv   # Raw source (do not modify)
exemplars/              # Reference game (Climatle) — not shipped
.nojekyll               # Skip Jekyll on GH Pages
README.md
CLAUDE.md               # This file
```

### Input

A **slider** (range −90 … +90, step 0.5) linked to a **number box** (type an exact
value). Both reflect the same pending guess; a "Submit guess" button commits it.
Display the live value and remaining guesses ("Guess 1 of 4"). The slider track runs
**green (below the path / ahead) → red (above / behind)**, matching the guess marker.

### Modes

- **Daily** (default): a fixed **seeded shuffle** (`mulberry32(SHUFFLE_SEED)`) of the
  country list, indexed by the day's puzzle number (`order[(puzzleNumber − 1) mod N]`).
  Every player sees the same country each day, and the sequence cycles through all 135
  countries before any repeat — each day is a genuinely new country. Puzzle **#1** is
  `order[0]`; the `EPOCH` constant sets which date is #1. Progress persists in
  `localStorage` (key `targetle-state-v1` — bump to reset all saved games). A Wordle-style
  share string is offered on finish — `Targetle #N`, then one marker per guess (**⬆️**
  guessed too high, **⬇️** too low, **🎯** within ±2) and `/4`, then `samsrowan.github.io/targetle`.
  One-click copy.
- **Practice** (`?practice`): a fresh random country each round with a "Next country"
  button; no persistence, no daily lock.

### Chart

One Chart.js line/area chart, real **MtCO₂e y-axis** (the country is anonymous, so
absolute levels are fine to show — unlike Climatle). The render function takes the
country data + a **reveal level** (1–4 or `final`) and assembles only the datasets that
level permits: observed line (sliced to the allowed years), dashed compliance path +
2030 target marker, and — from level 3 — the forecast fan (two `fill`-between bands +
**dashed** median). At `final`, draw the full observed series and highlight the 2024
point and its gap to the path.

While playing, a live **"Your guess" marker** sits at x=2024 at the level the current
slider value implies (`path_2024 × (1 + guess/100)`), coloured **red above** the path
(behind) / **green below** (ahead), with a connector to the glide-path; `updateGuessMarker()`
moves and recolours it on every input without re-creating the chart. The single most-recent
**previous guess** shows as a muted hollow ring. The chart has **no hover tooltip**
(`events: []`), and the y-axis hugs the data with a ~5% top/bottom margin (`bounds: 'data'`
+ `afterDataLimits`, no zero baseline). The legend uses point-style markers so each mirrors
its series (dashed line for the glide-path and median, triangle for the target, etc.).

---

## Conventions

- **ISO 3166-1 alpha-3** (`iso3c`) is the canonical country id.
- **JSON keys** snake_case · **JS** camelCase · **CSS classes** kebab-case.
- Colours via CSS custom properties; reuse the exemplar's palette
  (`--bg #0a0a0a`, `--accent #00e676`, danger `#ff5252`, etc.).
- Keep modules small and single-purpose, matching `exemplars/` style (no classes
  framework, plain functions + a module-level `state`).

---

## Data sources & citation

The build reads `input/progress_ndc2.csv`, which is itself assembled from the
following primary sources. Credit them in the app's "About" section:

- **Observed emissions:** EDGAR v8 — <https://edgar.jrc.ec.europa.eu/dataset_ghg80>
- **NDC targets** (current to 2021 / COP26): UNFCCC NDC Registry — <https://unfccc.int/NDCREG>
- **Forecasted emissions:** Vashold & Crespo Cuaresma (2024) —
  <https://www.nature.com/articles/s43247-024-01288-9>
- **Income groups:** World Bank WDI — <https://databank.worldbank.org/source/world-development-indicators>
- **Regime type:** V-Dem `v2x_polyarchy` (> 0.5 = democracy) — <https://www.v-dem.net>
```
