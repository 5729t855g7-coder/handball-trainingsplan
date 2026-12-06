// Plan-Daten und Wochenlogik.
// Alles hier ist reines JavaScript ohne Browser-Funktionen, damit es sich auch in Node testen lässt.

export const DEFAULT_START = '2026-12-07'; // Montag von Woche 1
export const WEEKS = 8;

export const PHASES = [
  { id: 'grundlage', name: 'Grundlage', weeks: [1, 2], focus: 'Technik und Landen' },
  { id: 'kraft', name: 'Kraft', weeks: [3, 4, 5], focus: 'Jede Woche etwas schwerer' },
  { id: 'power', name: 'Power', weeks: [6, 7], focus: 'Kraft in Tempo umsetzen' },
  { id: 'zuspitzen', name: 'Zuspitzen', weeks: [8], focus: 'Weniger Umfang, Topform' },
];

export function phaseOf(week) {
  return PHASES.find((p) => p.weeks.includes(week)) || null;
}

export const DEFAULT_WEEK_OPTIONS = { game: 'sa', stress: false, boulderTue: false, gymBFri: false };

export const GAME_LABELS = { sa: 'Samstag', so: 'Sonntag', none: 'Kein Spiel' };

// ---------- Datumshilfen (alles in lokaler Zeit, Format JJJJ-MM-TT) ----------

export function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // 12 Uhr mittags: keine Probleme mit der Zeitumstellung
}

export function addDays(iso, n) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function daysBetween(aIso, bIso) {
  return Math.round((fromISO(bIso) - fromISO(aIso)) / 86400000);
}

// Woche (1–8) und Wochentag (0 = Montag) für ein Datum; null außerhalb des Plans.
export function locate(iso, start = DEFAULT_START) {
  const diff = daysBetween(start, iso);
  if (diff < 0 || diff >= WEEKS * 7) return null;
  return { week: Math.floor(diff / 7) + 1, dow: diff % 7 };
}

export function dateOf(week, dow, start = DEFAULT_START) {
  return addDays(start, (week - 1) * 7 + dow);
}

const W = (week, map) => {
  // map: { '1-2': value, '3-5': value, ... } -> Wert für die Woche
  for (const [range, value] of Object.entries(map)) {
    const [a, b] = range.split('-').map(Number);
    if (week >= a && week <= (b || a)) return value;
  }
  return null;
};

// ---------- Übungen ----------
// track: 'kg' = Gewicht + Wdh. + RPE, 'reps' = Wdh. + RPE, 'time' = Sekunden + RPE, null = nichts eintragen
// presc(week) liefert die Vorgabe für die Woche oder null (Übung fällt weg).

export const EXERCISES = {
  // Gym A
  'ga-warm': {
    name: 'Aufwärmen',
    track: null,
    how: '3 min Seilspringen oder Rad, Hüfte und Sprunggelenke mobilisieren, 2 × 10 Kniebeugen ohne Gewicht, 2 × 5 lockere Strecksprünge.',
    why: 'Gelenke und Sehnen vorbereiten.',
    presc: () => ({ text: '10 min' }),
  },
  'ga-boxjump': {
    name: 'Box Jumps',
    track: 'reps',
    how: 'Auf einen Kasten springen (Kniehöhe reicht), weich landen, runtersteigen statt runterspringen.',
    why: 'Absprung explosiv machen, sauber landen lernen.',
    presc: (w) => W(w, { '1-2': { sets: 3, reps: 3, rest: '90 s' }, '8': { sets: 2, reps: 3, rest: '90 s' } }),
  },
  'ga-drop': {
    name: 'Drop Jumps',
    track: 'reps',
    how: 'Vom Kasten nach vorn heruntersteigen, landen und sofort so hoch wie möglich abspringen. Bodenkontakt so kurz wie bei einem Flummi.',
    why: 'Trainiert den schnellen Absprung, wie beim Sprungwurf nach dem Anlauf.',
    presc: (w) =>
      W(w, {
        '3-5': { sets: 4, reps: 3, rest: '90 s', load: '30 cm' },
        '6-7': { sets: 3, reps: 3, rest: '90 s', load: '40 cm' },
      }),
  },
  'ga-hurdle': {
    name: 'Hürdensprünge',
    track: 'reps',
    how: 'Mehrere niedrige Hürden hintereinander, beidbeinig mit kurzem Bodenkontakt überspringen.',
    why: 'Mehrere schnelle Absprünge hintereinander, wie im Spiel.',
    presc: (w) => W(w, { '6-7': { sets: 3, reps: 4, rest: '90 s' } }),
  },
  'ga-trapbar': {
    name: 'Trap-Bar-Kreuzheben',
    track: 'kg',
    progression: { inc: [2.5, 5] },
    how: 'Ohne Trap Bar: Kniebeuge. Beim ersten Mal die Technik von einem Trainer im Studio zeigen lassen.',
    why: 'Hauptübung: baut die meiste Kraft für den Absprung auf.',
    presc: (w) =>
      W(w, {
        '1-2': { sets: 3, reps: 6, rpe: 7, rest: '2–3 min' },
        '3-5': { sets: 4, reps: 4, rpe: 8, rest: '2–3 min', note: 'Jede Woche +2,5–5 kg, wenn alle Sätze sauber klappen.' },
        '6-7': { sets: 3, reps: 3, rpe: 8, rest: '2–3 min', note: 'Direkt nach jedem Satz 3 Box Jumps: Die schwere Übung macht die Muskeln kurz „wach“.' },
        '8': { sets: 2, reps: 3, rpe: 7, rest: '2–3 min', note: 'Leichte Woche: lieber etwas zu leicht als zu schwer.' },
      }),
  },
  'ga-bss': {
    name: 'Bulgarian Split Squat',
    track: 'kg',
    kgHint: 'kg pro Hand',
    progression: { inc: [1, 2] },
    how: 'Hinterer Fuß auf der Bank, vorderes Knie über dem Fuß.',
    why: 'Außen springen einbeinig ab, also braucht jedes Bein für sich Kraft.',
    presc: (w) =>
      W(w, {
        '1-2': { sets: 3, reps: 10, side: 'pro Bein', rpe: 7, rest: '90 s' },
        '3-5': { sets: 3, reps: 8, side: 'pro Bein', rpe: 8, rest: '90 s', note: 'Schwerer als in Woche 1–2.' },
        '6-7': { sets: 3, reps: 6, side: 'pro Bein', rpe: 8, rest: '90 s', note: 'Explosiv hochdrücken.' },
        '8': { sets: 2, reps: 6, side: 'pro Bein', rpe: 7, rest: '90 s' },
      }),
  },
  'ga-hipthrust': {
    name: 'Hip Thrust',
    track: 'kg',
    progression: { inc: [2.5, 5] },
    how: 'Schultern auf der Bank, Stange über der Hüfte, Hüfte strecken bis Oberkörper und Oberschenkel eine Linie bilden.',
    why: 'Die Hüftstreckung ist der Motor für Sprung und Antritt.',
    presc: (w) =>
      W(w, {
        '1-2': { sets: 3, reps: 10, rpe: 7, rest: '90 s' },
        '3-5': { sets: 3, reps: 8, rpe: 8, rest: '90 s', note: 'Schwerer als in Woche 1–2.' },
        '6-7': { sets: 3, reps: 6, rpe: 8, rest: '90 s', note: 'Explosiv hochdrücken.' },
        '8': { sets: 2, reps: 6, rpe: 7, rest: '90 s' },
      }),
  },
  'ga-nordic': {
    name: 'Nordic Hamstring Curls',
    track: 'reps',
    how: 'Partner oder Gerät hält die Füße, langsam nach vorn ablassen.',
    why: 'Schützt die Oberschenkelrückseite vor Zerrungen.',
    presc: (w) => W(w, { '1-2': { sets: 2, reps: 4, rest: '2 min' }, '3-7': { sets: 3, reps: 5, rest: '2 min' } }),
  },
  'ga-calf': {
    name: 'Wadenheben einbeinig',
    track: 'kg',
    kgHint: 'kg Kurzhantel',
    progression: { inc: [1, 2] },
    how: 'An einer Stufe, mit Kurzhantel, ganz runter und ganz hoch.',
    why: 'Wade und Achillessehne liefern den letzten Schub beim Absprung.',
    presc: () => ({ sets: 3, reps: 12, side: 'pro Bein', rest: '60 s' }),
  },
  'ga-pallof': {
    name: 'Pallof Press',
    track: 'kg',
    progression: { inc: [1.25, 2.5] },
    how: 'Seitlich zum Kabelzug oder Band stehen, Arme gerade nach vorn drücken, nicht mitdrehen.',
    why: 'Ein stabiler Rumpf leitet die Kraft der Beine in den Wurf.',
    presc: () => ({ sets: 3, reps: 10, side: 'pro Seite', rest: '60 s' }),
  },

  // Gym B
  'gb-warm': {
    name: 'Aufwärmen',
    track: null,
    how: 'Sprung-ABC, Skippings, Armkreisen, 2 Steigerungsläufe.',
    why: 'Bereit machen für maximale Bewegungen.',
    presc: () => ({ text: '8 min' }),
  },
  'gb-jumpthrow': {
    name: 'Sprungwurf-Absprung',
    track: 'reps',
    how: '3 Anlaufschritte, einbeinig maximal hoch abspringen, Wurfarm nach oben (ohne Ball).',
    why: 'Genau deine Bewegung als Außen, voller Fokus auf Höhe.',
    presc: () => ({ sets: 4, reps: 3, rest: '60 s' }),
  },
  'gb-skater': {
    name: 'Skater-Sprünge',
    track: 'reps',
    how: 'Seitlich von Bein zu Bein springen, Landung kurz halten.',
    why: 'Seitliche Kraft für Richtungswechsel und Antritt.',
    presc: () => ({ sets: 3, reps: 5, side: 'pro Seite', rest: '60 s' }),
  },
  'gb-rot': {
    name: 'Medizinball-Rotationswurf',
    track: 'kg',
    kgHint: 'kg Ball',
    how: 'Seitlich zur Wand stehen, Wurf aus der Hüftdrehung.',
    why: 'Wurfkraft entsteht in der Drehung von Hüfte und Rumpf.',
    presc: (w) => ({ sets: 4, reps: 5, side: 'pro Seite', rest: '60 s', load: w >= 3 && w <= 5 ? '4 kg' : '3 kg' }),
  },
  'gb-overhead': {
    name: 'Medizinball-Überkopfwurf',
    track: 'kg',
    kgHint: 'kg Ball',
    how: 'Gegen die Wand, aus Schrittstellung, beidhändig.',
    why: 'Die ganze Wurfkette vom Bein bis zur Hand in einer Bewegung.',
    presc: () => ({ sets: 3, reps: 6, rest: '60 s', load: '2–3 kg' }),
  },
  'gb-chest': {
    name: 'Medizinball-Brustpass',
    track: 'kg',
    kgHint: 'kg Ball',
    how: 'Explosiv gegen die Wand stoßen.',
    why: 'Bouldern trainiert Ziehen, der Wurf braucht auch Drücken.',
    presc: () => ({ sets: 3, reps: 6, rest: '60 s', load: '3 kg' }),
  },
  'gb-sprint': {
    name: 'Antritte über 10 m',
    track: 'reps',
    optional: true,
    how: 'Aus verschiedenen Starts: Stand, seitlich, nach Rückwärtslaufen.',
    why: 'Antritt (optional, wenn Zeit übrig ist).',
    presc: () => ({ sets: 5, reps: 1, rest: '60–90 s' }),
  },

  // Schulterschutz (Prehab)
  'pr-er': {
    name: 'Außenrotation mit Theraband',
    track: 'kg',
    kgHint: 'kg oder Bandstärke',
    how: 'Ellbogen am Körper, Unterarm nach außen drehen.',
    why: 'Stärkt die kleinen Muskeln hinten an der Schulter, die den Wurfarm schützen.',
    presc: () => ({ sets: 2, reps: 15, side: 'pro Seite' }),
  },
  'pr-ytw': {
    name: 'Y-T-W in Bauchlage',
    track: 'kg',
    kgHint: 'kg (meist ohne)',
    how: 'Arme in Y-, T- und W-Form anheben.',
    why: 'Stabilisiert das Schulterblatt. Bouldern zieht die Schultern nach vorn.',
    presc: () => ({ sets: 2, reps: 8, side: 'je Form' }),
  },
  'pr-cph': {
    name: 'Copenhagen Plank',
    track: 'time',
    how: 'Seitstütz, oberes Bein auf einer Bank.',
    why: 'Schützt die Leiste, die im Handball oft Probleme macht.',
    presc: () => ({ sets: 2, secs: 20, side: 'pro Seite' }),
  },
  'pr-balance': {
    name: 'Einbeinstand auf weichem Untergrund',
    track: 'time',
    how: 'Auf Kissen oder Matte.',
    why: 'Außen landen oft auf einem Bein.',
    presc: () => ({ sets: 2, secs: 30, side: 'pro Bein' }),
  },
  'pr-sleeper': {
    name: 'Sleeper Stretch',
    track: 'time',
    how: 'Auf der Wurfarm-Seite liegen, Unterarm sanft Richtung Boden drücken.',
    why: 'Hält die Wurfschulter beweglich.',
    presc: () => ({ sets: 2, secs: 30 }),
  },
};

// W8 in Gym B: halber Umfang (Sätze halbiert, aufgerundet)
function halve(p) {
  if (!p || !p.sets) return p;
  return { ...p, sets: Math.ceil(p.sets / 2) };
}

export function prescriptionFor(exId, week, ctx = {}) {
  const ex = EXERCISES[exId];
  if (!ex) return null;
  let p = ex.presc(week);
  if (!p) return null;
  if (ctx.session === 'gymB' && week === 8) p = halve(p);
  return p;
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

// ---------- Einheiten ----------

const GYM_A = ['ga-warm', 'ga-boxjump', 'ga-drop', 'ga-hurdle', 'ga-trapbar', 'ga-bss', 'ga-hipthrust', 'ga-nordic', 'ga-calf', 'ga-pallof'];
const GYM_B = ['gb-warm', 'gb-jumpthrow', 'gb-skater', 'gb-rot', 'gb-overhead', 'gb-chest', 'gb-sprint'];
const PREHAB = ['pr-er', 'pr-ytw', 'pr-cph', 'pr-balance', 'pr-sleeper'];
const PREHAB_SHORT = ['pr-er', 'pr-ytw'];

function exerciseList(ids, week, session, opts = {}) {
  return ids
    .filter((id) => !(opts.noSprints && id === 'gb-sprint'))
    .map((id) => ({ id, ...EXERCISES[id], p: prescriptionFor(id, week, { session }) }))
    .filter((e) => e.p);
}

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

function session(type, week, extra = {}) {
  const base = {
    handball: { title: 'Handballtraining' },
    gymA: {
      title: 'Gym A: Kraft und Sprung',
      duration: '60–75 min',
      note: 'Sprünge immer zuerst, mit frischen Beinen.',
      exercises: exerciseList(GYM_A, week, 'gymA'),
    },
    gymB: {
      title: 'Gym B: Explosiv und Wurf',
      duration: '30–40 min',
      note: 'Jede Wiederholung mit voller Kraft. Werden die Sprünge langsamer, ist die Übung beendet.',
      exercises: exerciseList(GYM_B, week, 'gymB', extra),
    },
    prehab: {
      title: 'Schulterschutz (Prehab)',
      duration: '15 min',
      note: 'Kein Oberkörpertraining, sondern Schutz für den Wurfarm.',
      exercises: exerciseList(PREHAB, week, 'prehab'),
    },
    prehabShort: {
      title: 'Schulterschutz kurz (optional)',
      duration: '5 min',
      note: 'Übung 1 und 2, wenn Zeit ist.',
      optional: true,
      exercises: exerciseList(PREHAB_SHORT, week, 'prehabShort'),
    },
    boulder: { title: 'Bouldern', duration: '60–90 min', note: 'Locker bis mittel.' },
    boulderLight: {
      title: 'Bouldern locker',
      duration: 'max. 60 min',
      note: 'Spiel am Samstag: keine Maximalversuche, aufhören, bevor die Unterarme dichtmachen.',
    },
    boulderOptional: {
      title: 'Bouldern (optional)',
      duration: '60–90 min',
      optional: true,
      note: 'Kein Spiel diese Woche: Eine zweite Boulder-Session ist okay, der andere Wochenendtag bleibt Ruhetag.',
    },
    game: { title: 'Spiel', note: 'Ernährung am Spieltag beachten.' },
    rest: { title: 'Ruhetag', note: 'Spazieren und Dehnen sind okay, kein Extra-Training.' },
    free: { title: 'Frei', note: 'Bouldern ist diese Woche auf Dienstag verlegt.' },
  }[type];
  return { type, id: extra.id || type, ...base, ...extra.override };
}

// Alle Einheiten eines Tages nach den Regeln des Plans und den Wochen-Einstellungen
export function sessionsFor(week, dow, opts = DEFAULT_WEEK_OPTIONS) {
  const o = { ...DEFAULT_WEEK_OPTIONS, ...opts };
  const gymBOnThu = !o.stress && !o.gymBFri;
  const gymBOnFri = !o.stress && o.gymBFri;
  const list = [];
  switch (dow) {
    case 0: // Montag
      list.push(session('handball', week, { override: { duration: '1:30 h' } }));
      list.push(session('prehab', week, { override: { note: 'Nach dem Training. Kein Oberkörpertraining, sondern Schutz für den Wurfarm.' } }));
      break;
    case 1: // Dienstag
      list.push(session('gymA', week));
      if (o.boulderTue) list.push(session('boulder', week, { override: { note: 'Nach Gym A, locker bis mittel.' } }));
      break;
    case 2: // Mittwoch
      list.push(session('handball', week, { override: { duration: '3 h' } }));
      break;
    case 3: // Donnerstag
      if (gymBOnThu)
        list.push(session('gymB', week, { override: { note: 'Vor dem Handballtraining. ' + session('gymB', week).note } }));
      list.push(session('handball', week, { override: { duration: '1:30 h' } }));
      list.push(session('prehabShort', week));
      break;
    case 4: // Freitag
      if (gymBOnFri)
        list.push(
          session('gymB', week, {
            noSprints: true,
            override: { note: 'Diese Woche am Freitag, ohne Antritte. ' + session('gymB', week).note },
          }),
        );
      if (o.boulderTue) {
        if (!gymBOnFri) list.push(session('free', week));
      } else if (o.game === 'sa') list.push(session('boulderLight', week));
      else list.push(session('boulder', week));
      break;
    case 5: // Samstag
      if (o.game === 'sa') list.push(session('game', week));
      else if (o.game === 'so') list.push(session('rest', week));
      else list.push(session('boulderOptional', week));
      break;
    case 6: // Sonntag
      if (o.game === 'so') list.push(session('game', week));
      else list.push(session('rest', week));
      break;
  }
  return list;
}

// ---------- Tages-Checkliste ----------

const TRAINING_TYPES = new Set(['handball', 'gymA', 'gymB', 'boulder', 'boulderLight', 'game']);

export function checklistFor(week, dow, sessions) {
  const items = [];
  for (const s of sessions) {
    if (s.type === 'rest' || s.type === 'free') continue;
    items.push({ id: `s-${s.id}`, label: s.title, kind: 'session', sessionId: s.id, optional: !!s.optional });
  }
  const isGame = sessions.some((s) => s.type === 'game');
  const isTraining = sessions.some((s) => TRAINING_TYPES.has(s.type));

  if (dow === 0) items.push({ id: 'b-weigh', label: 'Wiegen: morgens vor dem Frühstück', kind: 'body' });

  items.push({ id: 'n-protein', label: 'Protein: 110–150 g, verteilt auf 4–5 Mahlzeiten', kind: 'food' });
  if (isGame) {
    items.push({ id: 'n-game-3h', label: '3 h vor dem Spiel: viele Kohlenhydrate, wenig Fett', kind: 'food' });
    items.push({ id: 'n-game-1h', label: '1 h vor dem Spiel: eine Banane', kind: 'food' });
    items.push({ id: 'n-game-half', label: 'Halbzeit: Wasser oder Schorle', kind: 'food' });
    items.push({ id: 'n-post', label: 'Nach dem Spiel: Protein plus Kohlenhydrate', kind: 'food' });
  } else if (isTraining) {
    items.push({ id: 'n-pre', label: '2–3 h vor dem Training: richtige Mahlzeit, viele Kohlenhydrate', kind: 'food' });
    if (dow === 2) items.push({ id: 'n-wed', label: 'In den Trainingspausen: Saftschorle und eine Banane', kind: 'food' });
    items.push({ id: 'n-post', label: 'Nach dem Training (1–2 h): Protein plus Kohlenhydrate', kind: 'food' });
  }
  items.push({
    id: 'n-drink',
    label: isTraining ? 'Trinken: über den Tag plus ca. 0,5 l pro Trainingsstunde' : 'Trinken: über den Tag verteilt (Urin hellgelb)',
    kind: 'food',
  });
  items.push({ id: 'n-quark', label: 'Vor dem Schlafen: Quark oder Skyr', kind: 'food' });
  items.push({ id: 'z-sleep', label: '8–10 Stunden Schlaf', kind: 'sleep' });
  return items;
}

// ---------- Kompletter Tag ----------

export function dayPlan(iso, start = DEFAULT_START, weekOptions = {}) {
  const loc = locate(iso, start);
  if (!loc) return null;
  const opts = { ...DEFAULT_WEEK_OPTIONS, ...(weekOptions[loc.week] || {}) };
  const sessions = sessionsFor(loc.week, loc.dow, opts);
  return {
    date: iso,
    week: loc.week,
    dow: loc.dow,
    phase: phaseOf(loc.week),
    options: opts,
    sessions,
    checklist: checklistFor(loc.week, loc.dow, sessions),
  };
}

// Nächste Woche mit derselben Einheit (für die Coach-Vorschläge)
export function nextSessionDate(iso, sessionType, start = DEFAULT_START, weekOptions = {}) {
  const loc = locate(iso, start);
  if (!loc) return null;
  for (let w = loc.week + 1; w <= WEEKS; w++) {
    for (let d = 0; d < 7; d++) {
      const plan = dayPlan(dateOf(w, d, start), start, weekOptions);
      if (plan && plan.sessions.some((s) => s.type === sessionType)) return plan.date;
    }
  }
  return null;
}

export const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export function longDate(iso) {
  const d = fromISO(iso);
  const dow = (d.getDay() + 6) % 7;
  return `${WEEKDAYS[dow]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
}
