// Speicher: alles liegt im localStorage dieses Browsers (auf deinem Handy).
// Nichts davon geht ins Internet. Backup als JSON-Datei über die Einstellungen.

import { DEFAULT_ZIELE, DEFAULT_WEEK_OPTIONS, addDays, mondayOf } from './plan.js';

const KEY = 'htp:v1';
const VERSION = 2;

function fresh() {
  return {
    version: VERSION,
    settings: { theme: 'system', installHintDismissed: false, times: {} },
    ziele: DEFAULT_ZIELE.map((z) => ({ ...z })), // { id, start, builtin | plan, endedAt? }
    weeks: {}, // { [Montag-Datum]: { game, gameTime, stress, boulderTue, gymBFri } }
    days: {}, // { [datum]: { done, logs, notes, diary, coach, protein: { g, extra } } }
    weights: {}, // { [datum]: kg }
    suggestions: {}, // { 'woche|übung': { kg, from, reason, status, srcDate } }
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    return migrate(JSON.parse(raw));
  } catch {
    return fresh();
  }
}

function migrate(data) {
  const base = fresh();
  if (!data || typeof data !== 'object') return base;
  const out = {
    ...base,
    ...data,
    settings: { ...base.settings, ...(data.settings || {}), times: { ...(data.settings?.times || {}) } },
    weeks: data.weeks || {},
    days: data.days || {},
    weights: data.weights || {},
    suggestions: data.suggestions || {},
    ziele: Array.isArray(data.ziele) && data.ziele.length ? data.ziele : null,
    version: VERSION,
  };
  // Version 1 hatte nur die 8 Wochen: Startdatum, Wochen 1–8 und Vorschläge nach Wochennummer
  if (!out.ziele) {
    const start = data.settings?.start || DEFAULT_ZIELE[0].start;
    out.ziele = [{ ...DEFAULT_ZIELE[0], start }];
    const toMonday = (n) => mondayOf(addDays(start, (Number(n) - 1) * 7));
    const weeks = {};
    for (const [k, v] of Object.entries(out.weeks)) weeks[/^\d+$/.test(k) ? toMonday(k) : k] = v;
    out.weeks = weeks;
    const sugg = {};
    for (const [k, v] of Object.entries(out.suggestions)) {
      const [w, ex] = k.split('|');
      sugg[/^\d+$/.test(w) ? `${toMonday(w)}|${ex}` : k] = v;
    }
    out.suggestions = sugg;
  }
  delete out.settings.start;
  // Alte Version: Gewicht stand im Tagebuch
  for (const [date, d] of Object.entries(out.days)) {
    if (d?.diary?.weight && !out.weights[date]) out.weights[date] = d.diary.weight;
    if (d?.diary) delete d.diary.weight;
  }
  return out;
}

let state = load();
const listeners = new Set();
let saveTimer = null;

export function getState() {
  return state;
}

export function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    console.error('Speichern fehlgeschlagen', e);
    return false;
  }
}

// Änderungen ausführen und speichern. quiet = ohne Neuzeichnen (z. B. beim Tippen)
export function update(fn, { quiet = false, debounce = false } = {}) {
  fn(state);
  if (debounce) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 400);
  } else {
    saveNow();
  }
  if (!quiet) listeners.forEach((l) => l(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function dayData(date) {
  return state.days[date] || { done: {}, logs: {}, notes: '', diary: {}, coach: null, protein: { g: {}, extra: [] } };
}

export function ensureDay(s, date) {
  if (!s.days[date]) s.days[date] = { done: {}, logs: {}, notes: '', diary: {}, coach: null };
  const d = s.days[date];
  d.done ||= {};
  d.logs ||= {};
  d.diary ||= {};
  d.protein ||= { g: {}, extra: [] };
  d.protein.g ||= {};
  d.protein.extra ||= [];
  return d;
}

// Protein des Tages: abgehakte Mahlzeiten (mit deiner Grammzahl) plus Extras
export function proteinFor(plan) {
  const d = dayData(plan.date);
  const g = d.protein?.g || {};
  const fromMeals = plan.timeline
    .filter((i) => i.kind === 'food' && d.done?.[i.id])
    .reduce((sum, i) => sum + (Number(g[i.id] ?? i.protein) || 0), 0);
  const extra = (d.protein?.extra || []).reduce((a, b) => a + (Number(b) || 0), 0);
  return fromMeals + extra;
}

export function weightList() {
  return Object.entries(state.weights)
    .map(([date, kg]) => [date, Number(String(kg).replace(',', '.'))])
    .filter(([, kg]) => Number.isFinite(kg) && kg > 0)
    .sort(([a], [b]) => (a < b ? -1 : 1));
}

export function weekOptions(weekKey) {
  return { ...DEFAULT_WEEK_OPTIONS, ...(state.weeks[weekKey] || {}) };
}

// Alles, was die Plan-Logik braucht
export function cfg() {
  return { ziele: state.ziele, weeks: state.weeks, times: state.settings.times || {} };
}

export function exportBackup() {
  saveNow();
  return JSON.stringify({ app: 'handball-trainingsplan', exportedAt: new Date().toISOString(), ...state }, null, 2);
}

export function importBackup(text) {
  const data = JSON.parse(text);
  if (!data || typeof data !== 'object' || !data.days || !data.settings) {
    throw new Error('Die Datei ist kein Backup dieser App.');
  }
  delete data.app;
  delete data.exportedAt;
  state = migrate(data);
  saveNow();
  listeners.forEach((l) => l(state));
}

export function resetAll() {
  state = fresh();
  saveNow();
  listeners.forEach((l) => l(state));
}

// Letzter Tag mit eingetragenen Gewichten für eine Übung (für die Claude-Anfrage)
export function lastLog(exId, beforeDate = '9999-12-31') {
  const dates = Object.keys(state.days)
    .filter((d) => d < beforeDate)
    .sort()
    .reverse();
  for (const d of dates) {
    const sets = (state.days[d].logs?.[exId]?.sets || []).filter((x) => String(x.kg ?? '').trim() !== '' && String(x.reps ?? '').trim() !== '');
    if (sets.length) return { date: d, sets };
  }
  return null;
}

// Letztes eingetragenes Gewicht einer Übung vor einem Datum (für Platzhalter)
export function lastWeight(exId, beforeDate) {
  const dates = Object.keys(state.days)
    .filter((d) => d < beforeDate)
    .sort()
    .reverse();
  for (const d of dates) {
    const sets = state.days[d].logs?.[exId]?.sets || [];
    const kgs = sets.map((s) => Number(String(s.kg ?? '').replace(',', '.'))).filter((n) => Number.isFinite(n) && n > 0);
    if (kgs.length) return Math.max(...kgs);
  }
  return null;
}
