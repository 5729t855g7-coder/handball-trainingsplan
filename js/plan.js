// Plan-Logik: Welcher Plan gilt an welchem Tag (Ziel oder Grundplan), welche Einheiten stehen an,
// und wie sieht der Tagesablauf aus. Reines JavaScript ohne Browser-Funktionen, damit es in Node testbar bleibt.
//
// Begriffe:
// - Plan: Daten im Format "handball-plan@1" (siehe plaene.js und PLAN-FORMAT.md)
// - Ziel: ein Plan mit Startdatum und fester Dauer, z. B. die 8 Wochen "Topform"
// - Grundplan: läuft immer dann, wenn kein Ziel aktiv ist (4-Wochen-Welle, endlos)

import { buildTimeline } from './tagesablauf.js';
import { BUILTIN, GRUNDPLAN } from './plaene.js';

export const FORMAT = 'handball-plan@1';
export const UNIT_KEYS = ['gymA', 'gymB', 'prehab', 'prehabKurz'];
export const DEFAULT_ZIELE = [{ id: 'z1', builtin: 'topform-8', start: '2026-12-07' }];
const BASE_ANCHOR = '2026-11-30'; // Montag, ab dem der Grundplan vor dem ersten Ziel zählt

export const DEFAULT_WEEK_OPTIONS = { game: 'sa', stress: false, boulderTue: false, gymBFri: false };
export const GAME_LABELS = { sa: 'Samstag', so: 'Sonntag', none: 'Kein Spiel' };

// ---------- Datumshilfen (lokale Zeit, Format JJJJ-MM-TT) ----------

export function toISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fromISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // 12 Uhr: keine Probleme mit der Zeitumstellung
}

export function addDays(iso, n) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function daysBetween(aIso, bIso) {
  return Math.round((fromISO(bIso) - fromISO(aIso)) / 86400000);
}

export const weekday = (iso) => (fromISO(iso).getDay() + 6) % 7; // 0 = Montag
export const mondayOf = (iso) => addDays(iso, -weekday(iso));

export function isoWeek(iso) {
  const d = fromISO(iso);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 86400000 + 1) / 7);
}

export const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export function longDate(iso) {
  const d = fromISO(iso);
  return `${WEEKDAYS[weekday(iso)]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
}

export function shortDate(iso) {
  const d = fromISO(iso);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
}

// ---------- Plan prüfen und übersetzen ----------

const TRACK = { kg: 'kg', wdh: 'reps', zeit: 'time', keine: null };

function parseRange(key) {
  const m = String(key).trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : a;
  return a >= 1 && b >= a ? [a, b] : null;
}

// Text aus einem Chat (auch mit ```json ... ``` drumherum) in ein Objekt verwandeln
export function parsePlanText(text) {
  const t = String(text || '').trim();
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('Im Text ist kein Plan zu finden. Kopiere die komplette Antwort von Claude mit den geschweiften Klammern.');
  try {
    return JSON.parse(t.slice(a, b + 1));
  } catch {
    throw new Error('Der Plan ist unvollständig oder fehlerhaft. Bitte Claude, den Plan nochmal komplett als JSON auszugeben.');
  }
}

export function validatePlan(p) {
  const errors = [];
  const isNum = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  if (!p || typeof p !== 'object') return { ok: false, errors: ['Das ist kein Plan.'] };
  if (p.format !== FORMAT) errors.push(`"format" muss "${FORMAT}" sein.`);
  if (!p.name || typeof p.name !== 'string') errors.push('Es fehlt ein "name".');
  if (!Number.isInteger(p.wochen) || p.wochen < 1 || p.wochen > 16) errors.push('"wochen" muss eine ganze Zahl von 1 bis 16 sein.');
  const W = Number.isInteger(p.wochen) ? p.wochen : 0;

  if (!Array.isArray(p.phasen) || !p.phasen.length) errors.push('Es fehlen "phasen".');
  else {
    const seen = new Set();
    for (const ph of p.phasen) {
      if (!ph?.name) errors.push('Eine Phase hat keinen "name".');
      for (const w of ph?.wochen || []) {
        if (!Number.isInteger(w) || w < 1 || w > W) errors.push(`Phase "${ph?.name}": Woche ${w} gibt es nicht.`);
        else if (seen.has(w)) errors.push(`Woche ${w} steht in zwei Phasen.`);
        else seen.add(w);
      }
    }
    for (let w = 1; w <= W; w++) if (!seen.has(w)) errors.push(`Woche ${w} gehört zu keiner Phase.`);
  }

  const units = p.einheiten;
  if (!units || typeof units !== 'object') errors.push('Es fehlen "einheiten".');
  else {
    const keys = Object.keys(units);
    if (!keys.some((k) => UNIT_KEYS.includes(k))) errors.push(`Mindestens eine Einheit nötig: ${UNIT_KEYS.join(', ')}.`);
    for (const k of keys) {
      if (!UNIT_KEYS.includes(k)) {
        errors.push(`Unbekannte Einheit "${k}". Erlaubt: ${UNIT_KEYS.join(', ')}.`);
        continue;
      }
      const u = units[k];
      if (!u?.titel) errors.push(`Einheit ${k}: Es fehlt ein "titel".`);
      if (!Array.isArray(u?.uebungen) || !u.uebungen.length) {
        errors.push(`Einheit ${k}: Es fehlen "uebungen".`);
        continue;
      }
      const ids = new Set();
      for (const e of u.uebungen) {
        const label = `${k}, ${e?.name || e?.id || '?'}`;
        if (!e?.id || typeof e.id !== 'string') errors.push(`${label}: Es fehlt eine "id".`);
        else if (ids.has(e.id)) errors.push(`${label}: Die id "${e.id}" kommt doppelt vor.`);
        else ids.add(e.id);
        if (!e?.name) errors.push(`${label}: Es fehlt ein "name".`);
        if (!(e?.erfassen in TRACK)) errors.push(`${label}: "erfassen" muss kg, wdh, zeit oder keine sein.`);
        if (e?.steigerung && !(Array.isArray(e.steigerung) && e.steigerung.length === 2 && e.steigerung.every((x) => isNum(x, 0.25, 20))))
          errors.push(`${label}: "steigerung" braucht zwei Zahlen, z. B. [2.5, 5].`);
        if (!e?.vorgaben || typeof e.vorgaben !== 'object' || !Object.keys(e.vorgaben).length) {
          errors.push(`${label}: Es fehlen "vorgaben".`);
          continue;
        }
        for (const [rk, v] of Object.entries(e.vorgaben)) {
          if (!parseRange(rk)) errors.push(`${label}: Wochenangabe "${rk}" ist ungültig (z. B. "1-3" oder "4").`);
          if (!v || typeof v !== 'object') {
            errors.push(`${label}: Vorgabe für Woche ${rk} fehlt.`);
            continue;
          }
          if (!v.text && !isNum(v.saetze, 1, 10)) errors.push(`${label}: In Woche ${rk} fehlen "saetze" (1–10).`);
          if (v.saetze && !v.wdh && !v.sek) errors.push(`${label}: In Woche ${rk} fehlt "wdh" oder "sek".`);
          if (v.wdh !== undefined && !isNum(v.wdh, 1, 100)) errors.push(`${label}: "wdh" in Woche ${rk} ist ungültig.`);
          if (v.sek !== undefined && !isNum(v.sek, 1, 600)) errors.push(`${label}: "sek" in Woche ${rk} ist ungültig.`);
          if (v.rpe !== undefined && !isNum(v.rpe, 1, 10)) errors.push(`${label}: "rpe" in Woche ${rk} muss zwischen 1 und 10 liegen.`);
        }
      }
    }
  }
  const unique = [...new Set(errors)];
  return { ok: unique.length === 0, errors: unique.slice(0, 12) };
}

const compiledCache = new WeakMap();

export function compilePlan(json) {
  if (compiledCache.has(json)) return compiledCache.get(json);
  const units = {};
  for (const key of UNIT_KEYS) {
    const u = json.einheiten?.[key];
    if (!u) continue;
    units[key] = {
      title: u.titel,
      duration: u.dauer || '',
      note: u.hinweis || '',
      optional: !!u.optional,
      exercises: (u.uebungen || []).map((e) => {
        const ranges = Object.entries(e.vorgaben || {})
          .map(([k, v]) => ({ r: parseRange(k), v }))
          .filter((x) => x.r);
        return {
          id: e.id,
          name: e.name,
          track: TRACK[e.erfassen] ?? null,
          kgHint: e.einheit || '',
          progression: e.erfassen === 'kg' && Array.isArray(e.steigerung) ? { inc: e.steigerung } : null,
          optional: !!e.optional,
          how: e.wie || '',
          why: e.warum || '',
          presc: (w) => {
            const hit = ranges.find((x) => w >= x.r[0] && w <= x.r[1]);
            if (!hit) return null;
            const v = hit.v;
            return { sets: v.saetze, reps: v.wdh, secs: v.sek, rpe: v.rpe, rest: v.pause, note: v.hinweis, load: v.last, side: v.seite, text: v.text };
          },
        };
      }),
    };
  }
  const compiled = {
    name: json.name,
    goal: json.ziel || '',
    weeks: json.wochen,
    repeat: !!json.wiederholen,
    phases: (json.phasen || []).map((p) => ({ name: p.name, focus: p.fokus || '', weeks: p.wochen || [] })),
    units,
  };
  compiledCache.set(json, compiled);
  return compiled;
}

export function phaseIn(plan, week) {
  return plan.phases.find((p) => p.weeks.includes(week)) || { name: '', focus: '', weeks: [week] };
}

// Lesbare Vorgabe, z. B. "3 × 6", "RPE 7", "2–3 min Pause"
export function prescriptionParts(p) {
  if (!p) return [];
  if (p.text) return [p.text];
  const parts = [];
  if (p.sets && p.reps) parts.push(`${p.sets} × ${p.reps}${p.side ? ' ' + p.side : ''}`);
  if (p.sets && p.secs) parts.push(`${p.sets} × ${p.secs} s${p.side ? ' ' + p.side : ''}`);
  if (p.load) parts.push(p.load);
  if (p.rpe) parts.push(`RPE ${p.rpe}`);
  if (p.rest) parts.push(`${p.rest} Pause`);
  return parts;
}

// ---------- Welcher Plan gilt wann ----------

export const planJsonOf = (z) => (z?.builtin ? BUILTIN[z.builtin] : z?.plan);

// Erster Tag NACH dem Ziel (bei vorzeitig beendetem Ziel der Tag des Beendens)
export function zielEnd(z) {
  const natural = addDays(z.start, (planJsonOf(z)?.wochen || 0) * 7);
  return z.endedAt && z.endedAt < natural ? z.endedAt : natural;
}

export function activeZiel(iso, ziele = []) {
  let best = null;
  for (const z of ziele) {
    if (!planJsonOf(z)) continue;
    if (z.start <= iso && iso < zielEnd(z) && (!best || z.start > best.start)) best = z;
  }
  return best;
}

export function upcomingZiel(iso, ziele = []) {
  return ziele.filter((z) => z.start > iso && planJsonOf(z)).sort((a, b) => (a.start < b.start ? -1 : 1))[0] || null;
}

function baseAnchor(iso, ziele) {
  let anchor = null;
  for (const z of ziele) {
    const end = zielEnd(z);
    if (end <= iso && (!anchor || end > anchor)) anchor = end;
  }
  return mondayOf(anchor || BASE_ANCHOR);
}

export function context(iso, cfg = {}) {
  const ziele = cfg.ziele || DEFAULT_ZIELE;
  const z = activeZiel(iso, ziele);
  if (z) {
    const plan = compilePlan(planJsonOf(z));
    const week = Math.floor(daysBetween(z.start, iso) / 7) + 1;
    return { kind: 'ziel', ziel: z, plan, week, weeks: plan.weeks, start: z.start, end: zielEnd(z), phase: phaseIn(plan, week) };
  }
  const plan = compilePlan(GRUNDPLAN);
  const anchor = baseAnchor(iso, ziele);
  const n = Math.floor(daysBetween(anchor, mondayOf(iso)) / 7);
  const week = (((n % 4) + 4) % 4) + 1;
  const start = addDays(mondayOf(iso), -(week - 1) * 7);
  return { kind: 'grund', ziel: null, plan, week, weeks: 4, start, end: addDays(start, 28), phase: phaseIn(plan, week) };
}

// ---------- Einheiten eines Tages ----------

export const SESSION_SHORT = {
  handball: 'HB',
  gymA: 'A',
  gymB: 'B',
  prehab: 'P',
  prehabShort: 'P',
  boulder: 'Bo',
  boulderLight: 'Bo',
  boulderOptional: 'Bo',
  game: 'Spiel',
  rest: 'Ruhe',
  free: 'Frei',
};

const FIXED = {
  handball: { title: 'Handballtraining' },
  boulder: { title: 'Bouldern', duration: '60–90 min', note: 'Locker bis mittel.' },
  boulderLight: { title: 'Bouldern locker', duration: 'max. 60 min', note: 'Spiel am Samstag: keine Maximalversuche, aufhören, bevor die Unterarme dichtmachen.' },
  boulderOptional: { title: 'Bouldern (optional)', duration: '60–90 min', optional: true, note: 'Kein Spiel: eine zweite Boulder-Session ist okay.' },
  game: { title: 'Spiel', note: 'Ernährung am Spieltag beachten.' },
  rest: { title: 'Ruhetag', note: 'Spazieren und Dehnen sind okay, kein Extra-Training.' },
  free: { title: 'Frei', note: 'Bouldern ist diese Woche auf Dienstag verlegt.' },
};

const UNIT_TYPE = { gymA: 'gymA', gymB: 'gymB', prehab: 'prehab', prehabKurz: 'prehabShort' };

function unitSession(ctx, key, extra = {}) {
  const u = ctx.plan.units[key];
  if (!u) return null;
  const exercises = u.exercises
    .filter((e) => !(extra.dropOptional && e.optional))
    .map((e) => ({ ...e, p: e.presc(ctx.week) }))
    .filter((e) => e.p);
  if (!exercises.length) return null;
  const type = UNIT_TYPE[key];
  return { type, id: type, title: u.title, duration: u.duration, note: [extra.notePrefix, u.note].filter(Boolean).join(' '), optional: u.optional, exercises };
}

const fixed = (type, extra = {}) => ({ type, id: type, ...FIXED[type], ...extra });

export function sessionsFor(ctx, dow, opts = DEFAULT_WEEK_OPTIONS) {
  const o = { ...DEFAULT_WEEK_OPTIONS, ...opts };
  const gymBOnThu = !o.stress && !o.gymBFri;
  const gymBOnFri = !o.stress && o.gymBFri;
  const list = [];
  const push = (s) => s && list.push(s);
  switch (dow) {
    case 0:
      push(fixed('handball', { duration: '1:30 h' }));
      push(unitSession(ctx, 'prehab'));
      break;
    case 1:
      push(unitSession(ctx, 'gymA'));
      if (o.boulderTue) push(fixed('boulder', { note: 'Nach Gym A, locker bis mittel.' }));
      if (!list.length) push(fixed('rest'));
      break;
    case 2:
      push(fixed('handball', { duration: '3 h' }));
      break;
    case 3:
      if (gymBOnThu) push(unitSession(ctx, 'gymB'));
      push(fixed('handball', { duration: '1:30 h' }));
      push(unitSession(ctx, 'prehabKurz'));
      break;
    case 4:
      if (gymBOnFri) push(unitSession(ctx, 'gymB', { dropOptional: true, notePrefix: 'Diese Woche am Freitag, ohne optionale Übungen.' }));
      if (o.boulderTue) {
        if (!list.length) push(fixed('free'));
      } else push(fixed(o.game === 'sa' ? 'boulderLight' : 'boulder'));
      break;
    case 5:
      push(fixed(o.game === 'sa' ? 'game' : o.game === 'so' ? 'rest' : 'boulderOptional'));
      break;
    case 6:
      push(fixed(o.game === 'so' ? 'game' : 'rest'));
      break;
  }
  return list;
}

// ---------- Kompletter Tag ----------
// cfg = { ziele, weeks (Wochen-Einstellungen nach Montag-Datum), times (Trainingszeiten) }

export function dayPlan(iso, cfg = {}) {
  const ctx = context(iso, cfg);
  const dow = weekday(iso);
  const weekKey = mondayOf(iso);
  const opts = { ...DEFAULT_WEEK_OPTIONS, ...(cfg.weeks?.[weekKey] || {}) };
  const sessions = sessionsFor(ctx, dow, opts);
  const timeline = buildTimeline(sessions, dow, opts, cfg.times || {});
  return { date: iso, dow, weekKey, week: ctx.week, weeks: ctx.weeks, phase: ctx.phase, ctx, options: opts, sessions, timeline, checklist: timeline };
}

// Nächster Tag mit derselben Einheit (für die Coach-Vorschläge)
export function nextSession(iso, sessionType, cfg = {}) {
  for (let i = 1; i <= 35; i++) {
    const d = addDays(iso, i);
    const plan = dayPlan(d, cfg);
    const s = plan.sessions.find((x) => x.type === sessionType);
    if (s) return { date: d, plan, session: s };
  }
  return null;
}
