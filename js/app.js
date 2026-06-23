// app.js — entry point: load data, wire DOM, drive the game.

import { loadData } from './data.js';
import { renderChart, updateGuessMarker } from './charts.js';
import {
  initGame, getState, getMode, getTarget, makeGuess,
  revealLevel, maxGuesses, buildShareText, nextPractice,
} from './game.js';

// ── DOM ──────────────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const els = {
  loading: $('loading'), game: $('game'),
  puzzleLabel: $('puzzle-label'), footerMode: $('footer-mode'),
  clue: $('clue-sentence'),
  guessArea: $('guess-area'), counter: $('guess-counter'),
  slider: $('guess-slider'), number: $('guess-number'), guessBtn: $('guess-btn'),
  feedback: $('feedback'), history: $('history'),
  resultPanel: $('result-panel'), resultMessage: $('result-message'),
  shareBtn: $('share-btn'), nextBtn: $('next-btn'), shareCopied: $('share-copied'),
  howtoToggle: $('howto-toggle'), howto: $('howto'),
  aboutToggle: $('about-toggle'), aboutContent: $('about-content'),
};

// ── Boot ─────────────────────────────────────────────────────────────────────
(async function boot() {
  try {
    await loadData();
  } catch (e) {
    els.loading.innerHTML = `<p style="color:#ff5252">Failed to load data — make sure json/targets.json exists.</p>`;
    console.error(e);
    return;
  }
  els.loading.classList.add('hidden');
  els.game.classList.remove('hidden');

  initGame();
  wireEvents();
  renderAll();
})();

// ── Formatting helpers ───────────────────────────────────────────────────────
function signed(v) {
  const x = Math.abs(v) < 0.05 ? 0 : v;     // avoid "-0.0"
  return `${x >= 0 ? '+' : ''}${x.toFixed(1)}%`;
}

const REGION_THE = { 'Middle East and Central Asia': true };
function clueSentence(c) {
  const article = /^[aeiou]/.test(c.income_label) ? 'an' : 'a';
  const region = (REGION_THE[c.region] ? 'the ' : '') + c.region;
  return `This country is ${article} ${c.income_label} ${c.regime} in ${region}.`;
}

// ── Render the whole UI from current state ───────────────────────────────────
function renderAll() {
  const state = getState();
  const target = getTarget();

  els.puzzleLabel.textContent = getMode() === 'practice' ? 'Practice mode' : `Daily · #${state.puzzleNumber}`;
  els.footerMode.textContent = getMode() === 'practice' ? 'practice mode' : `puzzle #${state.puzzleNumber}`;

  drawChart();

  // Restore history rows
  els.history.innerHTML = '';
  for (const g of state.guesses) appendHistory(g);

  // Clue sentence appears once the first guess has been spent.
  if (revealLevel() === 'final' || revealLevel() >= 2) {
    els.clue.textContent = clueSentence(target);
    els.clue.classList.remove('hidden');
  } else {
    els.clue.classList.add('hidden');
  }

  if (state.status === 'playing') {
    els.counter.textContent = `Guess ${state.guesses.length + 1} of ${maxGuesses()}`;
    syncInputs(parseFloat(els.slider.value) || 0);
  } else {
    showResult();
  }
}

function drawChart() {
  const state = getState();
  const rl = revealLevel();
  const level = rl === 'final' ? maxGuesses() : rl;
  const prev = state.guesses.length ? state.guesses[state.guesses.length - 1].value : null;
  renderChart(getTarget(), {
    level,
    status: state.status,
    guessValue: clamp(parseFloat(els.number.value) || 0),
    prevGuessValue: prev,
  });
}

// Live-preview the pending guess on the chart (no re-render) while playing.
function previewGuess() {
  const state = getState();
  if (!state || state.status !== 'playing') return;
  updateGuessMarker(getTarget(), clamp(parseFloat(els.number.value) || 0));
}

// ── Input sync (slider <-> number) ───────────────────────────────────────────
function clamp(v) { return Math.max(-90, Math.min(90, v)); }

function syncInputs(value) {
  const v = clamp(value);
  els.slider.value = String(v);
  els.number.value = String(v);
}

// ── Events ───────────────────────────────────────────────────────────────────
function wireEvents() {
  els.slider.addEventListener('input', () => {
    els.number.value = els.slider.value;
    previewGuess();
  });
  els.number.addEventListener('input', () => {
    const v = parseFloat(els.number.value);
    if (Number.isFinite(v)) els.slider.value = String(clamp(v));
    previewGuess();
  });
  els.number.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitGuess(); });

  els.guessBtn.addEventListener('click', submitGuess);

  els.howtoToggle.addEventListener('click', () => {
    const open = els.howto.classList.toggle('hidden') === false;
    els.howtoToggle.setAttribute('aria-expanded', String(open));
  });
  els.aboutToggle.addEventListener('click', () => {
    els.aboutContent.classList.toggle('hidden');
  });

  els.shareBtn.addEventListener('click', shareResult);
  els.nextBtn.addEventListener('click', () => {
    nextPractice();
    els.resultPanel.classList.add('hidden');
    els.shareCopied.classList.add('hidden');
    els.feedback.textContent = '';
    els.guessArea.classList.remove('hidden');
    syncInputs(0);
    renderAll();
  });
}

// ── Submit a guess ───────────────────────────────────────────────────────────
function submitGuess() {
  const state = getState();
  if (state.status !== 'playing') return;

  const value = clamp(parseFloat(els.number.value));
  if (!Number.isFinite(value)) { els.number.focus(); return; }

  const detail = makeGuess(value);
  if (!detail) return;

  appendHistory(detail);
  drawChart();

  // Reveal the descriptive sentence after the first miss.
  if (getState().status === 'playing' && revealLevel() >= 2) {
    els.clue.textContent = clueSentence(getTarget());
    els.clue.classList.remove('hidden');
  }

  if (getState().status === 'playing') {
    els.counter.textContent = `Guess ${getState().guesses.length + 1} of ${maxGuesses()}`;
    els.feedback.textContent = 'Not within ±2 — a new clue is revealed. Read the chart and try again.';
  } else {
    els.feedback.textContent = '';
    showResult();
  }
}

// ── History rows ─────────────────────────────────────────────────────────────
function appendHistory(g) {
  const li = document.createElement('li');
  li.className = 'history-row ' + (g.correct ? 'hit' : 'miss');
  li.innerHTML = `
    <span class="h-num">#${g.num}</span>
    <span class="h-val">${signed(g.value)}</span>
    <span class="h-mark">${g.correct ? '🎯' : ''}</span>
    <span class="h-note">${g.correct ? 'within ±2' : ''}</span>`;
  els.history.appendChild(li);
}

// ── Result ───────────────────────────────────────────────────────────────────
function showResult() {
  const state = getState();
  const c = getTarget();
  els.guessArea.classList.add('hidden');
  els.resultPanel.classList.remove('hidden');

  const dir = c.answer >= 0 ? 'above' : 'below';
  const signColor = c.answer >= 0 ? '#ff5252' : '#00e676';
  const answerStr = `<span class="answer" style="color:${signColor}">${signed(c.answer)}</span> (${dir} the path)`;
  const reveal = `It was <span class="country-name">${c.name}</span> — ${c.income_label} ${c.regime} in ${c.region}.`;

  if (state.status === 'won') {
    els.resultMessage.innerHTML =
      `Nailed it in ${state.guesses.length}/${maxGuesses()}. The 2024 gap is ${answerStr}.<br>${reveal}`;
  } else {
    els.resultMessage.innerHTML =
      `Out of guesses. The 2024 gap is ${answerStr}.<br>${reveal}`;
  }

  if (getMode() === 'practice') {
    els.nextBtn.classList.remove('hidden');
    els.shareBtn.classList.add('hidden');
  } else {
    els.shareBtn.classList.remove('hidden');
    els.nextBtn.classList.add('hidden');
  }
}

// ── Share ────────────────────────────────────────────────────────────────────
async function shareResult() {
  const text = buildShareText();
  let ok = false;
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); ok = true; } catch (_) { /* fall through */ }
  }
  if (!ok) ok = copyViaTextarea(text);
  els.shareCopied.textContent = ok ? 'Copied to clipboard!' : 'Copy failed — select manually.';
  els.shareCopied.classList.remove('hidden');
  setTimeout(() => els.shareCopied.classList.add('hidden'), 2200);
}

function copyViaTextarea(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
  document.body.removeChild(ta);
  return ok;
}
