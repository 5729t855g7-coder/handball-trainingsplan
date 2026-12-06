// Tagesablauf: macht aus den Einheiten eines Tages eine Checkliste mit Uhrzeiten,
// sortiert nach Tageszeiten (Morgens, Mittags, Vor dem Training, Training, Nach dem Training, Abends).

export const DEFAULT_TIMES = {
  hbMon: '20:30',
  hbWed: '18:30',
  hbThu: '20:30',
  gymA: '17:00',
  gymB: '19:15',
  boulder: '17:00',
  game: '15:00',
};

export const TIME_LABELS = {
  hbMon: 'Handball Montag',
  hbWed: 'Handball Mittwoch',
  hbThu: 'Handball Donnerstag',
  gymA: 'Gym A (Dienstag)',
  gymB: 'Gym B (Donnerstag)',
  boulder: 'Bouldern',
  game: 'Spiel (Anwurf)',
};

export const SLOTS = {
  allday: 'Den ganzen Tag',
  morning: 'Morgens',
  midday: 'Mittags',
  afternoon: 'Nachmittags',
  pre: 'Vor dem Training',
  training: 'Training',
  post: 'Nach dem Training',
  evening: 'Abends',
};

const GAME_SLOTS = { pre: 'Vor dem Spiel', training: 'Spiel', post: 'Nach dem Spiel' };

// ---------- Zeit-Hilfen (Minuten seit Mitternacht) ----------

export const toMin = (hhmm) => {
  const [h, m] = String(hhmm || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export const toHHMM = (min) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

const roundUp15 = (min) => Math.ceil(min / 15) * 15;

// Dauer der Einheiten in Minuten
function duration(s, dow) {
  switch (s.type) {
    case 'handball':
      return dow === 2 ? 180 : 90;
    case 'gymA':
      return 70;
    case 'gymB':
      return 35;
    case 'boulder':
    case 'boulderOptional':
      return 75;
    case 'boulderLight':
      return 60;
    case 'game':
      return 90;
    case 'prehab':
      return 15;
    case 'prehabShort':
      return 5;
    default:
      return 0;
  }
}

const TRAINING = new Set(['handball', 'gymA', 'gymB', 'boulder', 'boulderLight', 'boulderOptional', 'game']);

// Startzeit jeder Einheit
function placeSessions(sessions, dow, opts, t) {
  const blocks = [];
  const byType = (type) => blocks.find((b) => b.s.type === type);
  const order = ['gymA', 'gymB', 'handball', 'boulder', 'boulderLight', 'boulderOptional', 'game', 'prehab', 'prehabShort'];
  const sorted = [...sessions].filter((s) => order.includes(s.type)).sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  for (const s of sorted) {
    let start;
    switch (s.type) {
      case 'handball':
        start = toMin(dow === 0 ? t.hbMon : dow === 2 ? t.hbWed : t.hbThu);
        break;
      case 'gymA':
        start = toMin(t.gymA);
        break;
      case 'gymB':
        start = dow === 3 ? toMin(t.gymB) : toMin(t.boulder) - 45; // freitags vor dem Bouldern
        break;
      case 'boulder':
        start = dow === 1 && byType('gymA') ? byType('gymA').end + 20 : toMin(t.boulder);
        break;
      case 'boulderLight':
      case 'boulderOptional':
        start = toMin(t.boulder);
        break;
      case 'game':
        start = toMin(opts.gameTime || t.game);
        break;
      case 'prehab':
      case 'prehabShort': {
        const hb = byType('handball');
        start = hb ? hb.end : toMin('18:00');
        break;
      }
    }
    blocks.push({ s, start, end: start + duration(s, dow) });
  }
  return blocks.sort((a, b) => a.start - b.start);
}

export function buildTimeline(sessions, dow, opts = {}, times = {}) {
  const t = { ...DEFAULT_TIMES, ...times };
  const weekend = dow >= 5;
  const blocks = placeSessions(sessions, dow, opts, t);
  const training = blocks.filter((b) => TRAINING.has(b.s.type));
  const game = blocks.find((b) => b.s.type === 'game');
  const first = training[0];
  const lastEnd = blocks.length ? Math.max(...blocks.map((b) => b.end)) : null;
  const items = [];
  const add = (it) => items.push({ kind: 'food', protein: 0, ...it });

  add({
    id: 'n-drink',
    time: null,
    role: 'allday',
    label: 'Trinken',
    sub: training.length ? 'Über den Tag, plus 0,5 l pro Trainingsstunde' : 'Über den Tag verteilt',
  });
  if (dow === 0) add({ id: 'b-weigh', time: toMin('06:45'), label: 'Wiegen', sub: 'Vor dem Frühstück', kind: 'body' });

  add({ id: 'n-breakfast', time: toMin(weekend ? '09:00' : '07:00'), label: 'Frühstück', sub: 'Haferflocken, Milch, Banane, Nüsse', protein: 25 });
  if (!weekend) add({ id: 'n-break', time: toMin('10:00'), label: 'Pausensnack', sub: '2 Vollkornbrote mit Käse, Apfel', protein: 20 });

  let post = null;
  if (game) {
    const pre = game.start - 180;
    if (Math.abs(pre - toMin('13:00')) > 90) add({ id: 'n-lunch', time: toMin('13:00'), label: 'Mittagessen', sub: 'Nudeln oder Reis mit Hähnchen, Gemüse', protein: 40 });
    add({ id: 'n-game-3h', time: pre, role: 'pre', label: 'Essen vor dem Spiel', sub: 'Viele Kohlenhydrate, wenig Fett', protein: 30 });
    add({ id: 'n-game-1h', time: game.start - 60, role: 'pre', label: 'Banane', sub: '1 h vor dem Anwurf' });
    add({ id: 'n-game-half', time: game.start + 35, role: 'training', label: 'Halbzeit', sub: 'Wasser oder Schorle' });
    post = { id: 'n-post', time: game.end + 20, role: 'post', label: 'Essen nach dem Spiel', sub: 'Protein und Kohlenhydrate', protein: 30 };
  } else if (first) {
    const pre = first.start - 150;
    if (pre <= toMin('15:00')) {
      add({ id: 'n-lunch', time: toMin('13:00'), label: 'Mittagessen', sub: 'Viele Kohlenhydrate, z. B. Nudeln mit Hähnchen', protein: 40 });
    } else {
      add({ id: 'n-lunch', time: toMin('13:00'), label: 'Mittagessen', sub: 'Nudeln oder Reis mit Hähnchen, Gemüse', protein: 40 });
      add({ id: 'n-pre', time: pre, role: 'pre', label: 'Essen vor dem Training', sub: 'Viele Kohlenhydrate, wenig Fett', protein: 30 });
    }
    add({ id: 'n-snack', time: first.start - 45, role: 'pre', label: 'Snack', sub: 'Banane oder Brot mit Honig', protein: 5 });
    const long = blocks.find((b) => b.s.type === 'handball' && b.end - b.start >= 180);
    if (long) add({ id: 'n-wed', time: long.start + 90, role: 'training', label: 'In der Pause', sub: 'Saftschorle und eine Banane' });
    post = { id: 'n-post', time: lastEnd + 15, role: 'post', label: 'Essen nach dem Training', sub: 'Protein und Kohlenhydrate, z. B. Kartoffeln mit Eiern', protein: 25 };
  } else {
    add({ id: 'n-lunch', time: toMin('13:00'), label: 'Mittagessen', sub: 'Nudeln oder Reis mit Hähnchen, Gemüse', protein: 40 });
    add({ id: 'n-dinner', time: toMin('18:30'), label: 'Abendessen', sub: 'Kartoffeln, Eier, Gemüse', protein: 25 });
  }

  for (const b of blocks) {
    items.push({
      id: `s-${b.s.id}`,
      time: b.start,
      role: 'training',
      label: b.s.title,
      sub: b.s.duration || '',
      kind: 'session',
      sessionId: b.s.id,
      optional: !!b.s.optional,
    });
  }

  const bedtime = roundUp15(Math.max(toMin('22:00'), (lastEnd ?? 0) + 45));
  if (post && bedtime - post.time < 75) {
    // Spätes Training: Essen danach und Quark zusammenlegen
    add({ ...post, sub: 'Quark mit Haferflocken und Obst', protein: 30 });
  } else {
    if (post) add(post);
    add({ id: 'n-quark', time: bedtime - 30, label: 'Quark oder Skyr', sub: '200 g, z. B. mit Beeren', protein: 25 });
  }
  add({ id: 'z-sleep', time: bedtime, label: 'Schlafen', sub: '8–10 Stunden', kind: 'sleep' });

  for (const it of items) it.slot = slotFor(it);
  items.sort((a, b) => (a.time ?? -1) - (b.time ?? -1));
  const labels = game ? { ...SLOTS, ...GAME_SLOTS } : SLOTS;
  for (const it of items) {
    it.slotLabel = labels[it.slot];
    it.timeText = it.time === null ? '' : toHHMM(it.time);
  }
  return items;
}

function slotFor(it) {
  if (it.role === 'allday') return 'allday';
  if (it.role === 'pre' || it.role === 'training' || it.role === 'post') return it.role;
  if (it.time < toMin('11:00')) return 'morning';
  if (it.time < toMin('15:00')) return 'midday';
  if (it.time < toMin('18:00')) return 'afternoon';
  return 'evening';
}

// Aufeinanderfolgende Einträge mit gleicher Tageszeit zusammenfassen
export function groupBySlot(items) {
  const groups = [];
  for (const it of items) {
    const last = groups[groups.length - 1];
    if (last && last.slot === it.slot) last.items.push(it);
    else groups.push({ slot: it.slot, label: it.slotLabel, items: [it] });
  }
  return groups;
}
