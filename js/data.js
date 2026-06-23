// data.js — loads json/targets.json and exposes accessors.

const DATA_URL = 'json/targets.json';

let countries = [];
let byIso = {};

export async function loadData() {
  const res = await fetch(DATA_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Failed to load ${DATA_URL}: ${res.status}`);
  countries = await res.json();
  byIso = {};
  for (const c of countries) byIso[c.iso3c] = c;
  return countries;
}

export function getCountries() { return countries; }
export function getCount() { return countries.length; }
export function getCountryByIso(iso) { return byIso[iso] || null; }
