// game.js — state machine: daily/practice mode, guesses, scoring, share.

import { getCountries, getCountryByIso } from './data.js';

const MAX_GUESSES = 4;
const TOLERANCE = 2;             // ±2 percentage points = correct
const STORAGE_KEY = 'targetle-state-v1';   // bump to reset any pre-launch saved games
// Epoch is the day before launch, so the first daily puzzle is #1.
const EPOCH = new Date(2026, 5, 21);   // months 0-indexed: 5 = June → 2026-06-21

let state = null;
let mode = 'daily';              // 'daily' | 'practice'

// ── Deterministic daily selection ────────────────────────────────────────────
function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function puzzleNumber() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.floor((now - EPOCH) / 86400000);
}

// Seeded PRNG (mulberry32) → a fixed shuffle of the country list. The day's
// puzzle number indexes into that shuffle, so every player sees the same country
// each day and the sequence runs through all N countries before any repeat —
// each day is a genuinely new country. (Practice mode is independently random.)
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SHUFFLE_SEED = 0x54677c;   // fixed → identical daily rotation for every player

function dailyOrder(countries) {
  const a = countries.slice();
  const rng = mulberry32(SHUFFLE_SEED);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getDailyTarget(countries, num) {
  const order = dailyOrder(countries);
  const i = (((num - 1) % order.length) + order.length) % order.length;   // puzzle #1 → order[0]
  return order[i];
}

// ── Init ─────────────────────────────────────────────────────────────────────
export function initGame() {
  const params = new URLSearchParams(window.location.search);
  mode = params.has('practice') ? 'practice' : 'daily';

  if (mode === 'practice') return startPractice();

  const today = dateKey();
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed.date === today && getCountryByIso(parsed.targetIso)) {
        state = parsed;
        return state;
      }
    } catch (_) { /* ignore corrupt state */ }
  }

  const countries = getCountries();
  const num = puzzleNumber();
  const target = getDailyTarget(countries, num);
  state = freshState(target, today, num);
  saveState();
  return state;
}

function startPractice() {
  const countries = getCountries();
  const target = countries[Math.floor(Math.random() * countries.length)];
  state = freshState(target, 'practice-' + Date.now(), 0);
  return state;
}

export function nextPractice() {
  if (mode !== 'practice') return null;
  return startPractice();
}

function freshState(target, date, num) {
  return {
    mode,
    date,
    puzzleNumber: num,
    targetIso: target.iso3c,
    answer: target.answer,
    guesses: [],          // [{ value, diff, correct, hint }]
    status: 'playing',    // 'playing' | 'won' | 'lost'
  };
}

// ── Accessors ────────────────────────────────────────────────────────────────
export function getState() { return state; }
export function getMode() { return mode; }
export function getTarget() { return getCountryByIso(state.targetIso); }
export function maxGuesses() { return MAX_GUESSES; }

// Reveal level drives the chart layering. While playing, the level equals the
// number of clues unlocked (= guesses made + 1, capped). When finished, 'final'.
export function revealLevel() {
  if (state.status !== 'playing') return 'final';
  return Math.min(state.guesses.length + 1, MAX_GUESSES);
}

// ── Guessing ─────────────────────────────────────────────────────────────────
export function makeGuess(value) {
  if (state.status !== 'playing') return null;
  if (!Number.isFinite(value)) return null;

  const diff = value - state.answer;          // + = guessed too high
  const correct = Math.abs(diff) <= TOLERANCE;
  // Directional hint: where the TRUE value sits relative to the guess.
  const hint = correct ? 'correct' : (state.answer > value ? 'higher' : 'lower');

  const detail = { num: state.guesses.length + 1, value, diff, correct, hint };
  state.guesses.push(detail);

  if (correct) state.status = 'won';
  else if (state.guesses.length >= MAX_GUESSES) state.status = 'lost';

  saveState();
  return detail;
}

function saveState() {
  if (mode === 'daily') {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) { /* quota */ }
  }
}

// ── Share ────────────────────────────────────────────────────────────────────
export function buildShareText() {
  const s = state;
  // One marker per guess: 🎯 within ±2 · ⬆️ guessed too high (off up) ·
  // ⬇️ guessed too low (off down). diff = guess − answer.
  const arrows = s.guesses.map(g =>
    g.correct ? '🎯' : (g.diff > 0 ? '⬆️' : '⬇️')
  ).join('');

  return [
    `Targetle #${s.puzzleNumber}`,
    `${arrows} /${MAX_GUESSES}`,
    'samsrowan.github.io/targetle',
  ].join('\n');
}
