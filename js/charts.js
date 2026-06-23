// charts.js — single progressive trajectory chart, layered by reveal level.
//
// renderChart(country, { level, status }) decides which datasets to draw:
//   level 1-2 : observed 1990-2015 · dashed compliance path · 2030 target
//   level 3   : + forecast fan 2016-2030 (5-95 & 16-84 bands, median)
//   level 4   : + observed 2016-2021 (line extends)
//   final     : everything + observed through 2024, 2024 point & gap highlighted

const COL = {
  observed: '#f0f0f0',
  path:     '#FF9800',   // amber — the pledge/compliance path
  target:   '#FF9800',
  median:   '#00BCD4',   // cyan — forecast
  bandOuter: 'rgba(0,188,212,0.10)',
  bandInner: 'rgba(0,188,212,0.22)',
  faint:    'rgba(0,188,212,0.35)',
  above:    '#ff5252',   // red — emissions ABOVE the path (behind / bad)
  below:    '#00e676',   // green — BELOW the path (ahead / good)
  prev:     '#9e9e9e',   // muted ring — previous guess
  grid:     '#1e1e1e',
  text:     '#888',
};

let chart = null;

const pts = (years, vals) => years.map((y, i) => ({ x: y, y: vals[i] }));

function valueAt(years, vals, year) {
  const i = years.indexOf(year);
  return i === -1 ? null : vals[i];
}

export function renderChart(country, { level, status, guessValue = 0, prevGuessValue = null }) {
  const ctx = document.getElementById('chart');
  if (chart) chart.destroy();

  const isFinal = status !== 'playing';
  const showForecast = isFinal || level >= 3;
  const obsThrough = isFinal ? 2024 : (level >= 4 ? 2021 : country.base_year);
  const revealedName = isFinal ? country.name : null;

  // Observed, sliced to the years the player is allowed to see.
  const oi = country.years_obs.filter(y => y <= obsThrough);
  const ov = oi.map(y => valueAt(country.years_obs, country.ghg_observed, y));

  const datasets = [];

  // ── Forecast fan (drawn first so it sits beneath the lines) ──────────────
  // Order matters: each `fill:'-1'` fills to the immediately preceding dataset.
  if (showForecast) {
    const yp = country.years_proj;
    datasets.push(
      { label: '_p95', data: pts(yp, country.proj_95), borderColor: COL.faint, borderWidth: 0.5, pointRadius: 0, fill: false, tension: 0.2 },
      { label: '_p05', data: pts(yp, country.proj_05), borderColor: COL.faint, borderWidth: 0.5, pointRadius: 0, fill: '-1', backgroundColor: COL.bandOuter, tension: 0.2 },
      { label: '_p84', data: pts(yp, country.proj_84), borderColor: 'transparent', borderWidth: 0, pointRadius: 0, fill: false, tension: 0.2 },
      { label: '_p16', data: pts(yp, country.proj_16), borderColor: 'transparent', borderWidth: 0, pointRadius: 0, fill: '-1', backgroundColor: COL.bandInner, tension: 0.2 },
      { label: 'Forecast median', data: pts(yp, country.proj_50), borderColor: COL.median, borderWidth: 2, borderDash: [6, 4], pointRadius: 0, fill: false, tension: 0.2 },
    );
  }

  // ── Observed line ─────────────────────────────────────────────────────────
  datasets.push({
    label: 'Observed',
    data: pts(oi, ov),
    borderColor: COL.observed,
    borderWidth: 2.5,
    pointRadius: 0,
    pointHitRadius: 6,
    fill: false,
    tension: 0.15,
  });

  // ── Compliance path (2015 base → 2030 target) ──────────────────────────────
  datasets.push({
    label: 'Compliance path',
    data: [{ x: country.base_year, y: country.ghg_base }, { x: country.goal_year, y: country.ndc_target }],
    borderColor: COL.path,
    borderWidth: 2,
    borderDash: [6, 4],
    pointRadius: 0,
    fill: false,
  });

  // ── 2030 NDC target marker ─────────────────────────────────────────────────
  datasets.push({
    label: '2030 NDC target',
    data: [{ x: country.goal_year, y: country.ndc_target }],
    borderColor: COL.target,
    backgroundColor: COL.target,
    pointRadius: 8,
    pointStyle: 'triangle',
    showLine: false,
  });

  // ── Final reveal: gap connector + 2024 point ──────────────────────────────
  if (isFinal) {
    const obs24 = valueAt(country.years_obs, country.ghg_observed, 2024);
    const gapColor = country.answer >= 0 ? COL.above : COL.below;
    datasets.push({
      label: '2024 gap',
      data: [{ x: 2024, y: country.path_2024 }, { x: 2024, y: obs24 }],
      borderColor: gapColor,
      borderWidth: 2,
      borderDash: [2, 2],
      pointRadius: 0,
      fill: false,
    });
    datasets.push({
      label: '2024 emissions',
      data: [{ x: 2024, y: obs24 }],
      borderColor: '#fff',
      backgroundColor: '#fff',
      pointRadius: 6,
      pointStyle: 'circle',
      showLine: false,
    });
  }

  // ── Guess markers (only while playing) ─────────────────────────────────────
  // Previous guess: a muted hollow ring at the level that guess implied (only
  // the single most-recent one). Live guess: a filled dot that tracks the
  // slider, coloured red when above the path (behind) / green when below
  // (ahead), with a connector back to the glide-path so the deviation is clear.
  if (status === 'playing') {
    if (prevGuessValue != null) {
      datasets.push({
        label: 'Previous guess',
        data: [{ x: 2024, y: country.path_2024 * (1 + prevGuessValue / 100) }],
        borderColor: 'transparent',
        pointRadius: 6,
        pointStyle: 'circle',
        pointBackgroundColor: 'rgba(0,0,0,0)',
        pointBorderColor: COL.prev,
        pointBorderWidth: 2,
        showLine: false,
      });
    }
    const col = guessValue > 0 ? COL.above : COL.below;
    datasets.push({
      label: 'Your guess',
      data: [{ x: 2024, y: country.path_2024 }, { x: 2024, y: country.path_2024 * (1 + guessValue / 100) }],
      borderColor: col,
      borderWidth: 1.5,
      borderDash: [3, 3],
      pointRadius: [0, 6],
      pointStyle: 'circle',
      pointBackgroundColor: col,
      pointBorderColor: '#fff',
      pointBorderWidth: 1.5,
      fill: false,
    });
  }

  // ── Custom legend (point-style markers that mirror the chart) ──────────────
  const legendItems = [
    legLine('Observed', COL.observed),
    legLine('Glide-path', COL.path, [3, 3]),
    legPoint('2030 NDC target', COL.target, 'triangle'),
  ];
  if (showForecast) {
    legendItems.push(legLine('Forecast median', COL.median, [4, 3]));
    legendItems.push(legPoint('Forecast 68% / 90%', 'rgba(0,188,212,0.45)', 'rect'));
  }
  if (status === 'playing') {
    if (prevGuessValue != null) legendItems.push(legRing('Previous guess', COL.prev));
    legendItems.push(legPoint('Your guess', guessValue > 0 ? COL.above : COL.below, 'circle', '#fff'));
  }

  const titleLine1 = revealedName
    ? `${revealedName}: GHG emissions`
    : 'Mystery country: GHG emissions';

  chart = new Chart(ctx, {
    type: 'line',
    data: { datasets },
    options: {
      animation: { duration: 500 },
      responsive: true,
      maintainAspectRatio: false,
      events: [],
      plugins: {
        legend: {
          display: true,
          position: 'bottom',
          labels: {
            color: '#ccc',
            font: { family: "'DM Sans'", size: 11 },
            generateLabels: () => legendItems,
            boxWidth: 24,
            padding: 12,
            usePointStyle: true,
          },
        },
        title: {
          display: true,
          text: [titleLine1, 'MtCO₂e · glide-path: 2015 → 2030 target'],
          color: '#e0e0e0',
          font: { family: "'DM Sans'", size: 14, weight: 500 },
          padding: { bottom: 8 },
        },
        tooltip: { enabled: false },
      },
      scales: {
        x: {
          type: 'linear',
          min: 1990,
          max: 2032,
          ticks: {
            color: COL.text,
            stepSize: 5,
            includeBounds: false,
            callback: (v) => v,
            font: { family: "'JetBrains Mono'", size: 11 },
          },
          grid: { color: COL.grid },
        },
        y: {
          beginAtZero: false,
          // `bounds: 'data'` makes the axis fit the (padded) data limits exactly,
          // instead of snapping out to the nearest round tick (which re-introduced 0).
          bounds: 'data',
          // Hug the data with a ~5% margin top & bottom (no zero baseline) so the
          // lowest line isn't jammed against the axis and the 2030 marker doesn't clip.
          afterDataLimits(scale) {
            const pad = (scale.max - scale.min) * 0.05;
            scale.min -= pad;
            scale.max += pad;
          },
          title: {
            display: true,
            text: 'GHG emissions (MtCO₂e)',
            color: COL.text,
            font: { family: "'DM Sans'", size: 12 },
          },
          ticks: {
            color: COL.text,
            font: { family: "'JetBrains Mono'", size: 11 },
          },
          grid: { color: COL.grid },
        },
      },
    },
  });

  return chart;
}

// Legend markers built as point styles so each mirrors its chart series:
// `legLine` (optionally dashed), `legPoint` (filled triangle/rect/circle),
// `legRing` (hollow circle for the previous guess).
function legLine(text, color, dash = []) {
  return { text, strokeStyle: color, fillStyle: color, lineWidth: 2.5, lineDash: dash, pointStyle: 'line', fontColor: '#ccc', hidden: false };
}
function legPoint(text, color, pointStyle, border) {
  return { text, fillStyle: color, strokeStyle: border || color, lineWidth: border ? 1.5 : 1, pointStyle, fontColor: '#ccc', hidden: false };
}
function legRing(text, color) {
  return { text, fillStyle: 'rgba(0,0,0,0)', strokeStyle: color, lineWidth: 2, pointStyle: 'circle', fontColor: '#ccc', hidden: false };
}

// Live-update the "Your guess" marker without re-creating the chart (called as
// the slider/number input moves): moves the 2024 point + connector and recolours
// it red (above the path) / green (below).
export function updateGuessMarker(country, value) {
  if (!chart) return;
  const ds = chart.data.datasets.find(d => d.label === 'Your guess');
  if (!ds) return;
  const col = value > 0 ? COL.above : COL.below;
  ds.data[1].y = country.path_2024 * (1 + value / 100);
  ds.borderColor = col;
  ds.pointBackgroundColor = col;
  chart.update('none');
}
