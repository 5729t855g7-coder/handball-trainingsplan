// Anfrage für Claude: Text mit deinem aktuellen Stand und dem Plan-Format.
// Du kopierst ihn in einen Claude-Chat, schreibst dein Ziel dazu und bekommst einen Plan zurück.

import * as P from './plan.js';
import { BUILTIN } from './plaene.js';
import { DEFAULT_TIMES } from './tagesablauf.js';

const BEISPIEL = {
  format: 'handball-plan@1',
  name: 'Kurzer Name des Ziels',
  ziel: 'Was am Ende erreicht sein soll',
  wochen: 4,
  phasen: [
    { name: 'Aufbau', fokus: 'Jede Woche etwas schwerer', wochen: [1, 2, 3] },
    { name: 'Entlastung', fokus: 'Leichter', wochen: [4] },
  ],
  einheiten: {
    gymA: {
      titel: 'Gym A: Kraft und Sprung',
      dauer: '60–75 min',
      hinweis: 'Sprünge immer zuerst.',
      uebungen: [
        { id: 'ga-warm', name: 'Aufwärmen', erfassen: 'keine', wie: '…', warum: '…', vorgaben: { '1-4': { text: '10 min' } } },
        {
          id: 'ga-trapbar',
          name: 'Trap-Bar-Kreuzheben',
          erfassen: 'kg',
          steigerung: [2.5, 5],
          wie: '…',
          warum: '…',
          vorgaben: { '1-3': { saetze: 4, wdh: 4, rpe: 8, pause: '2–3 min', hinweis: '…' }, 4: { saetze: 2, wdh: 3, rpe: 7, pause: '2–3 min' } },
        },
        { id: 'ga-bss', name: 'Bulgarian Split Squat', erfassen: 'kg', einheit: 'kg pro Hand', steigerung: [1, 2], wie: '…', warum: '…', vorgaben: { '1-4': { saetze: 3, wdh: 8, seite: 'pro Bein', rpe: 8, pause: '90 s' } } },
      ],
    },
    prehab: {
      titel: 'Schulterschutz (Prehab)',
      dauer: '15 min',
      uebungen: [{ id: 'pr-cph', name: 'Copenhagen Plank', erfassen: 'zeit', wie: '…', warum: '…', vorgaben: { '1-4': { saetze: 2, sek: 20, seite: 'pro Seite' } } }],
    },
  },
};

const fmt = (x) => String(x).replace('.', ',');

// Alle bekannten Übungen (eingebaute Pläne + importierte Ziele) mit id und Name
function knownExercises(ziele) {
  const map = new Map();
  const jsons = [...Object.values(BUILTIN), ...ziele.map((z) => P.planJsonOf(z)).filter(Boolean)];
  for (const j of jsons)
    for (const u of Object.values(j.einheiten || {}))
      for (const e of u.uebungen || []) if (!map.has(e.id)) map.set(e.id, { name: e.name, erfassen: e.erfassen });
  return map;
}

export function buildClaudePrompt(state, today, lastLog) {
  const t = { ...DEFAULT_TIMES, ...(state.settings.times || {}) };
  const cfg = { ziele: state.ziele, weeks: state.weeks, times: t };
  const ctx = P.context(today, cfg);
  const known = knownExercises(state.ziele || []);
  const weights = Object.entries(state.weights || {}).sort(([a], [b]) => (a < b ? -1 : 1));
  const lastWeight = weights.length ? weights[weights.length - 1][1] : null;

  const lines = [];
  for (const [id, e] of known) {
    if (e.erfassen !== 'kg') continue;
    const log = lastLog(id);
    if (!log) continue;
    const kg = Math.max(...log.sets.map((s) => Number(String(s.kg).replace(',', '.')) || 0));
    const work = log.sets.filter((s) => Number(String(s.kg).replace(',', '.')) === kg);
    const reps = work.map((s) => s.reps).join('/');
    const rpes = work.map((s) => s.rpe).filter(Boolean);
    lines.push(`- ${e.name} (${id}): ${fmt(kg)} kg, ${work.length} Sätze à ${reps} Wdh.${rpes.length ? `, RPE ${rpes.map(fmt).join('/')}` : ''} (am ${P.shortDate(log.date)})`);
  }

  // Schmerz-Check der letzten 14 Tage
  const pains = { knee: 0, heel: 0, shoulder: 0 };
  for (let i = 0; i < 14; i++) {
    const d = state.days[P.addDays(today, -i)]?.diary || {};
    for (const k of Object.keys(pains)) if (d[k] === 'schmerz') pains[k]++;
  }
  const painText = [
    ['Knie', pains.knee],
    ['Ferse', pains.heel],
    ['Schulter', pains.shoulder],
  ]
    .filter(([, n]) => n)
    .map(([k, n]) => `${k} ${n}× Schmerz`)
    .join(', ');

  return `Hallo Claude, erstelle mir bitte einen neuen Trainingsblock (ein „Ziel“) für meine Handball-Trainings-App.

MEIN ZIEL: [hier eintragen, z. B. „In 6 Wochen bis zum Saisonstart maximal explosiv“ oder „Weniger Übungen, weil ich Klausuren habe“]

Über mich: Handball, Position Außen, 1,80 m${lastWeight ? `, aktuell ${fmt(lastWeight)} kg` : ''}. Handballtraining Mo ${t.hbMon} (1:30 h), Mi ${t.hbWed} (3 h), Do ${t.hbThu} (1:30 h), am Wochenende meist ein Spiel, 1× pro Woche Bouldern. Einige Monate Gym-Erfahrung. Kein extra Oberkörpertraining (das macht das Bouldern), Fokus Sprungkraft und Wurfkraft.

Aktuell läuft: ${ctx.plan.name}, Woche ${ctx.week} von ${ctx.weeks} (${ctx.phase.name}).
${lines.length ? `Meine letzten Gewichte:\n${lines.join('\n')}` : 'Noch keine Gewichte eingetragen.'}${painText ? `\nSchmerz-Check der letzten 2 Wochen: ${painText}.` : ''}

Regeln für den Plan:
- Gib NUR das JSON aus, ohne Text davor oder danach.
- Halte dich genau an das Format unten (Schlüssel auf Deutsch, "format": "handball-plan@1").
- 1 bis 16 Wochen. Jede Woche gehört zu genau einer Phase.
- Mögliche Einheiten: gymA (Dienstag, Kraft und Sprung, 60–75 min), gymB (Donnerstag vor dem Handballtraining, 30–40 min, explosiv und Wurf), prehab (Montag nach dem Training, 15 min, Schulter und Leiste), prehabKurz (Donnerstag nach dem Training, 5 min, optional). Nicht benötigte Einheiten weglassen.
- Für Übungen, die es schon gibt, dieselbe id verwenden, damit die App meine Gewichte weiterführt: ${[...known].map(([id, e]) => `${id} (${e.name})`).join(', ')}.
- Neue Übungen bekommen eine neue id aus Kleinbuchstaben und Bindestrichen.
- "erfassen": "kg" (Gewicht), "wdh" (nur Wiederholungen), "zeit" (Sekunden, dann "sek" statt "wdh") oder "keine" (z. B. Aufwärmen mit "text").
- "steigerung" nur bei "kg": kleiner und großer Schritt in kg, z. B. [2.5, 5].
- "vorgaben" nach Wochen: "1-3" oder "4". Fehlt eine Woche, fällt die Übung in dieser Woche weg.
- RPE nur da, wo es sinnvoll ist. Keine Tests, keine Supplements.

Format (Beispiel, gekürzt):
${JSON.stringify(BEISPIEL, null, 1)}`;
}
