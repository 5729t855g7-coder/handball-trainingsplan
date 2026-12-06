// Oberfläche: Heute, Plan (mit Zielen), Ernährung, Mehr (Einstellungen) und die Tagesansicht.
// Aufbau: render() zeichnet die aktuelle Ansicht als HTML, Klicks laufen zentral über data-act.

import * as P from './plan.js';
import * as C from './coach.js';
import * as S from './store.js';
import { groupBySlot, DEFAULT_TIMES, TIME_LABELS } from './tagesablauf.js';
import { dayMarkdown, dayFilename } from './export.js';
import { buildClaudePrompt } from './vorlage.js';

const $app = document.getElementById('app');
const $tabs = document.getElementById('tabs');
const $toast = document.getElementById('toast');

const ui = {
  openDetails: new Set(), // aufgeklappte "So geht's"-Bereiche
  openEx: new Set(), // aufgeklappte Übungen
  exInit: new Set(), // Tage, für die schon die erste offene Übung aufgeklappt wurde
  daySeg: {}, // gewählter Reiter pro Tag
  sheetWeek: null, // Montag-Datum der Woche im Wochen-Fenster
  zielSheet: false, // Fenster "Neues Ziel" offen
  planText: '', // eingefügter Plan im Fenster
  pendingPlan: null, // geprüfter Plan, bereit zum Starten
  pendingStart: null,
  planErrors: null,
  calOffset: 0, // Kalender verschieben (in Wochen)
  arcAnimated: false,
  confirmReset: false,
  confirmEnd: false,
};

// ---------- Hilfen ----------

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const todayISO = () => P.toISO(new Date());
const st = () => S.getState();
const times = () => ({ ...DEFAULT_TIMES, ...(st().settings.times || {}) });
const planFor = (date) => P.dayPlan(date, S.cfg());
const sugKey = (weekKey, exId) => `${weekKey}|${exId}`;
const num = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return String(v ?? '').trim() !== '' && Number.isFinite(n) ? n : null;
};
const fmt1 = (x) => (Math.round(x * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const ICON = {
  today:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 18a9 9 0 0 1 18 0" stroke-dasharray="2.6 2.4"/><path d="M8 18a4 4 0 0 1 8 0"/></svg>',
  plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2.5v3M16 2.5v3M8 13h2M14 13h2M8 17h2"/></svg>',
  food: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h18a9 9 0 0 1-18 0Z"/><path d="M8 8c0-2 2-2 2-4M13 8c0-2 2-2 2-4"/></svg>',
  settings:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
  check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.2 3L13 4.5"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  share:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.2"/><circle cx="15" cy="17" r="2.2"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $toast.classList.remove('show'), 2200);
}

function dayProgress(date) {
  const plan = planFor(date);
  if (!plan) return null;
  const done = S.dayData(date).done || {};
  const items = plan.checklist.filter((i) => !i.optional);
  const n = items.filter((i) => done[i.id]).length;
  return { n, total: items.length, ratio: items.length ? n / items.length : 0 };
}

// ---------- Darstellung (hell/dunkel) ----------

const media = window.matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const pref = st().settings.theme || 'system';
  const theme = pref === 'system' ? (media.matches ? 'light' : 'dark') : pref;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#eef1f5' : '#0c1c33');
}
media.addEventListener?.('change', applyTheme);

// ---------- Router ----------

function parseRoute() {
  const parts = (location.hash || '#/heute').replace(/^#\/?/, '').split('/');
  const name = parts[0] || 'heute';
  if (name === 'tag' && /^\d{4}-\d{2}-\d{2}$/.test(parts[1] || '')) return { name: 'tag', date: parts[1], focus: parts[2] };
  if (['heute', 'plan', 'ernaehrung', 'einstellungen'].includes(name)) return { name };
  return { name: 'heute' };
}

function renderNav(name) {
  const current = name === 'tag' ? 'plan' : name;
  const tab = (id, label, icon) =>
    `<a class="tab" href="#/${id}" ${current === id ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></a>`;
  $tabs.innerHTML =
    tab('heute', 'Heute', ICON.today) + tab('plan', 'Plan', ICON.plan) + tab('ernaehrung', 'Ernährung', ICON.food) + tab('einstellungen', 'Mehr', ICON.settings);
}

function render({ keepScroll = true } = {}) {
  const r = parseRoute();
  const y = window.scrollY;
  let html = '';
  if (r.name === 'heute') html = viewToday();
  else if (r.name === 'plan') html = viewPlan();
  else if (r.name === 'ernaehrung') html = viewNutrition();
  else if (r.name === 'tag') html = viewDay(r.date);
  else if (r.name === 'einstellungen') html = viewSettings();
  $app.innerHTML = html;
  renderNav(r.name);
  if (keepScroll) window.scrollTo(0, y);
  afterRender();
}

function afterRender() {
  if (ui.sheetWeek) openWeekSheet(ui.sheetWeek);
  if (ui.zielSheet) openZielSheet();
  $app.querySelectorAll('details[data-key]').forEach((d) =>
    d.addEventListener('toggle', () => {
      if (d.open) ui.openDetails.add(d.dataset.key);
      else ui.openDetails.delete(d.dataset.key);
    }),
  );
  setupChart();
}

window.addEventListener('hashchange', () => {
  ui.confirmReset = false;
  ui.confirmEnd = false;
  const r = parseRoute();
  if (r.name === 'tag' && r.focus) ui.daySeg[r.date] = 'training';
  render({ keepScroll: false });
  window.scrollTo(0, 0);
  if (r.name === 'tag' && r.focus) {
    requestAnimationFrame(() => document.getElementById(`session-${r.focus}`)?.scrollIntoView({ block: 'start' }));
  }
});

// ---------- 9-Meter-Bogen ----------
// Ein Strich pro Tag des aktuellen Ziels (oder der 4-Wochen-Welle im Grundplan), Lücken zwischen den Phasen.

function arcSvg(ctx, todayDate) {
  const cx = 160;
  const cy = 166;
  const r = 146;
  const slots = ctx.weeks * 7;
  const phaseStarts = new Set(ctx.plan.phases.slice(1).map((p) => (Math.min(...p.weeks) - 1) * 7));
  const gap = phaseStarts.size ? Math.min(5, 15 / phaseStarts.size) : 0;
  const slotDeg = (180 - gap * phaseStarts.size) / slots;
  const dashDeg = slotDeg * (slots > 40 ? 0.5 : 0.62);
  const width = slots > 40 ? 8 : 11;
  const pt = (deg) => {
    const a = (deg * Math.PI) / 180;
    return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy - r * Math.sin(a)).toFixed(2)}`;
  };
  let angle = 180;
  let paths = '';
  for (let i = 0; i < slots; i++) {
    if (phaseStarts.has(i)) angle -= gap;
    const a0 = angle - (slotDeg - dashDeg) / 2;
    const a1 = a0 - dashDeg;
    const date = P.addDays(ctx.start, i);
    const prog = date <= todayDate || S.getState().days[date] ? dayProgress(date) : null;
    let cls = 'dash';
    if (prog && prog.ratio >= 1) cls += ' done';
    else if (prog && prog.ratio > 0) cls += ' partial';
    if (date === todayDate) cls += ' today';
    paths += `<path class="${cls}" style="--i:${i};stroke-width:${date === todayDate ? width + 5 : width}px" d="M ${pt(a0)} A ${r} ${r} 0 0 1 ${pt(a1)}"/>`;
    angle -= slotDeg;
  }
  const half = (r / 9) * 1.5;
  const goal = `<path class="goal" d="M 4 ${cy} H ${cx - half} M ${cx + half} ${cy} H 316 M ${cx - half} ${cy} v 8 h ${half * 2} v -8"/>`;
  return `<svg viewBox="0 0 320 178" role="img" aria-label="Fortschritt: ein Strich pro Tag als gestrichelte 9-Meter-Linie">${goal}${paths}</svg>`;
}

// ---------- Bausteine ----------

function timelineHtml(plan, { markNext = false, openLinks = false, showNotes = false } = {}) {
  const data = S.dayData(plan.date);
  const done = data.done || {};
  const grams = data.protein?.g || {};
  const sessions = Object.fromEntries(plan.sessions.map((s) => [s.id, s]));
  let nextId = null;
  if (markNext) {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    nextId = plan.timeline.find((i) => i.time !== null && !done[i.id] && i.time >= nowMin - 20)?.id || null;
  }
  return groupBySlot(plan.timeline)
    .map(
      (g) => `<div class="tl-group"><h3 class="tl-head">${esc(g.label)}</h3><ul class="tl-list">${g.items
        .map((i) => {
          const s = i.sessionId ? sessions[i.sessionId] : null;
          const open = openLinks && s?.exercises?.length ? `<a class="open-btn" href="#/tag/${plan.date}/${s.id}">Öffnen</a>` : '';
          const g = grams[i.id] ?? i.protein;
          const prot = i.kind === 'food' && g ? `<span class="tl-prot">${g} g</span>` : '';
          const note = showNotes && s && !s.exercises?.length && s.note ? `<span class="check-note">${esc(s.note)}</span>` : '';
          const sub = [i.sub, i.optional ? 'optional' : ''].filter(Boolean).join(', ');
          return `<li class="tl-item${i.id === nextId ? ' next' : ''}${i.kind === 'session' ? ' is-session' : ''}">
            <span class="tl-time">${esc(i.timeText)}</span>
            <button class="check" data-act="check" data-date="${plan.date}" data-item="${i.id}" aria-pressed="${!!done[i.id]}">
              <span class="box">${ICON.check}</span>
              <span class="check-label">${i.kind === 'session' ? `<strong>${esc(i.label)}</strong>` : esc(i.label)}${
                sub ? `<span class="check-sub">${esc(sub)}</span>` : ''
              }${note}</span>
            </button>${open || prot}</li>`;
        })
        .join('')}</ul></div>`,
    )
    .join('');
}

function progressHtml(date) {
  const p = dayProgress(date);
  if (!p) return '';
  return `<div class="progress" aria-hidden="true"><span data-progress-bar="${date}" style="--p:${p.ratio}"></span></div>`;
}

function progressText(date) {
  const p = dayProgress(date);
  return p ? `<span class="muted small" data-progress-text="${date}">${p.n} von ${p.total}</span>` : '';
}

function refreshProgress(date) {
  const p = dayProgress(date);
  if (!p) return;
  document.querySelectorAll(`[data-progress-text="${date}"]`).forEach((el) => (el.textContent = `${p.n} von ${p.total}`));
  document.querySelectorAll(`[data-progress-bar="${date}"]`).forEach((el) => el.style.setProperty('--p', p.ratio));
  const prot = S.proteinFor(planFor(date));
  document.querySelectorAll(`[data-protein-total="${date}"]`).forEach((el) => (el.textContent = `${prot} g`));
  document.querySelectorAll(`[data-protein-bar="${date}"]`).forEach((el) => el.style.setProperty('--p', Math.min(1, prot / 150)));
}

function weekHint(o) {
  const out = [];
  if (o.game === 'sa') out.push(o.boulderTue ? 'Bouldern Di nach Gym A, Freitag frei.' : 'Freitag nur locker bouldern, max. 60 min.');
  if (o.game === 'so') out.push('Freitag normal bouldern, Samstag Ruhetag.');
  if (o.game === 'none') out.push('Samstag optional bouldern, Sonntag Ruhetag.');
  if (o.stress) out.push('Gym B fällt weg.');
  else if (o.gymBFri) out.push('Gym B am Freitag, ohne Antritte.');
  if (o.boulderTue && o.game !== 'sa') out.push('Bouldern Di nach Gym A.');
  return out.join(' ');
}

function weekControls(week) {
  // week = Montag-Datum der Woche
  const o = S.weekOptions(week);
  const seg = ['sa', 'so', 'none']
    .map(
      (g) =>
        `<button role="radio" aria-checked="${o.game === g}" data-act="weekOpt" data-week="${week}" data-key="game" data-val="${g}">${
          g === 'none' ? 'Kein Spiel' : P.GAME_LABELS[g]
        }</button>`,
    )
    .join('');
  const chip = (key, label) =>
    `<button class="chip" aria-pressed="${!!o[key]}" data-act="weekOpt" data-week="${week}" data-key="${key}">${label}</button>`;
  const gameTime =
    o.game !== 'none'
      ? `<label class="inline-field"><span>Anwurf</span><input class="input time" type="time" data-act="gameTime" data-week="${week}" value="${esc(
          o.gameTime || times().game,
        )}"></label>`
      : '';
  return `<span class="field-label">Spiel am</span>
    <div class="seg" role="radiogroup" aria-label="Spieltag">${seg}</div>
    ${gameTime}
    <div class="chips">${chip('stress', 'Stressige Woche')}${chip('boulderTue', 'Bouldern am Dienstag')}${chip('gymBFri', 'Gym B am Freitag')}</div>
    <p class="hint">${esc(weekHint(o))}</p>`;
}

function installBanner() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  if (!ios || standalone || st().settings.installHintDismissed) return '';
  return `<div class="banner"><p>Als App: Teilen-Symbol, dann „Zum Home-Bildschirm“.</p>
    <button class="close" data-act="dismissInstall" aria-label="Hinweis ausblenden">${ICON.x}</button></div>`;
}

const weekSheetDialog = () => `<dialog class="sheet" id="weekSheet" aria-labelledby="weekSheetTitle"></dialog>`;

function openWeekSheet(week) {
  const dlg = document.getElementById('weekSheet');
  if (!dlg) return;
  const ctx = P.context(week, S.cfg());
  dlg.innerHTML = `<div class="row spread"><h2 id="weekSheetTitle">KW ${P.isoWeek(week)}: ${esc(ctx.phase.name)}</h2>
    <button class="btn ghost small-btn" data-act="closeSheet">Fertig</button></div>
    <p class="muted small" style="margin-top:4px">${esc(P.longDate(week))} bis ${esc(P.longDate(P.addDays(week, 6)))}. ${esc(ctx.plan.name)}, Woche ${ctx.week} von ${ctx.weeks}.</p>
    ${weekControls(week)}`;
  if (!dlg.open) dlg.showModal();
  dlg.onclose = () => {
    ui.sheetWeek = null;
  };
  dlg.onclick = (e) => {
    if (e.target === dlg) dlg.close();
  };
}

// ---------- Ansicht: Heute ----------

function viewToday() {
  const t = todayISO();
  const plan = planFor(t);
  const ctx = plan.ctx;
  const animate = !ui.arcAnimated;
  ui.arcAnimated = true;
  const dayNo = P.daysBetween(ctx.start, t) + 1;
  const upcoming = P.upcomingZiel(t, st().ziele);

  let html = `<div class="top-row"><p class="today-date">${esc(P.longDate(t))}</p>
      <button class="open-btn" data-act="weekSheet" data-week="${plan.weekKey}">Woche anpassen</button></div>
    <div class="arc compact ${animate ? 'animate' : ''}">${arcSvg(ctx, t)}
      <div class="arc-center"><div class="wk" aria-label="Woche ${ctx.week} von ${ctx.weeks}">${ctx.week}<small>/${ctx.weeks}</small></div>
      <div class="phase-name">${esc(ctx.phase.name)}</div></div></div>
    <p class="arc-caption">${esc(ctx.plan.name)}<span>Tag ${dayNo} von ${ctx.weeks * 7}</span></p>`;
  html += installBanner();

  if (upcoming && P.daysBetween(t, upcoming.start) <= 7) {
    const n = P.daysBetween(t, upcoming.start);
    html += `<div class="banner"><p><strong>${esc(P.planJsonOf(upcoming).name)}</strong> startet ${n === 1 ? 'morgen' : `in ${n} Tagen`}.</p>
      <a class="open-btn" href="#/plan">Ansehen</a></div>`;
  } else if (ctx.kind === 'grund') {
    html += `<div class="banner"><p>Kein Ziel aktiv, der Grundplan läuft.</p><button class="open-btn" data-act="newZiel">Neues Ziel</button></div>`;
  } else if (P.daysBetween(t, ctx.end) <= 7) {
    const n = P.daysBetween(t, ctx.end);
    html += `<div class="banner"><p>Dein Ziel endet ${n === 1 ? 'morgen' : `in ${n} Tagen`}. Danach läuft der Grundplan weiter.</p>
      <button class="open-btn" data-act="newZiel">Neues Ziel</button></div>`;
  }

  const pending = plan.sessions
    .flatMap((s) => s.exercises || [])
    .filter((ex) => st().suggestions[sugKey(plan.weekKey, ex.id)]?.status === 'pending');
  if (pending.length) {
    html += `<div class="banner"><p><strong>Coach:</strong> ${pending.length} ${pending.length === 1 ? 'Vorschlag' : 'Vorschläge'} für heute</p>
      <a class="open-btn" href="#/tag/${t}/gymA">Ansehen</a></div>`;
  }

  html += `<section class="block"><div class="row spread"><h2>Heute</h2>${progressText(t)}</div>${progressHtml(t)}
    ${timelineHtml(plan, { markNext: true, openLinks: true })}
    <div class="btn-row"><a class="btn ghost wide" href="#/tag/${t}">Tagebuch und Details</a></div></section>`;
  return html + weekSheetDialog() + zielSheetDialog();
}

// ---------- Ansicht: Plan ----------

function zielCard(t) {
  const ctx = P.context(t, S.cfg());
  const upcoming = P.upcomingZiel(t, st().ziele);
  let html = '<section class="ziel-card">';
  if (ctx.kind === 'ziel') {
    const json = P.planJsonOf(ctx.ziel);
    const done = Math.min(1, (P.daysBetween(ctx.start, t) + 1) / (ctx.weeks * 7));
    html += `<h2>${esc(json.name)}</h2>${json.ziel ? `<p class="muted small">${esc(json.ziel)}</p>` : ''}
      <p class="ziel-meta">Woche ${ctx.week} von ${ctx.weeks}, ${esc(ctx.phase.name)}. Bis ${esc(P.longDate(P.addDays(ctx.end, -1)))}.</p>
      <div class="progress"><span style="--p:${done}"></span></div>
      <label class="inline-field"><span>Start</span><input class="input date" type="date" data-act="zielStart" data-id="${esc(ctx.ziel.id)}" value="${esc(ctx.ziel.start)}"></label>
      <div class="btn-row"><button class="btn" data-act="newZiel">Neues Ziel</button>
      <button class="btn danger" data-act="endZiel" data-id="${esc(ctx.ziel.id)}">${ui.confirmEnd ? 'Wirklich beenden? Nochmal tippen' : 'Ziel beenden'}</button></div>`;
  } else {
    html += `<h2>Grundplan</h2><p class="muted small">Kein Ziel aktiv. 3 Wochen steigern, 1 Woche leichter, immer weiter, bis du ein neues Ziel startest.</p>
      <p class="ziel-meta">Woche ${ctx.week} von 4, ${esc(ctx.phase.name)}.</p>
      <div class="btn-row"><button class="btn" data-act="newZiel">Neues Ziel</button></div>`;
  }
  if (upcoming) {
    html += `<div class="ziel-next"><p><strong>Geplant:</strong> ${esc(P.planJsonOf(upcoming).name)} ab ${esc(P.longDate(upcoming.start))}</p>
      <label class="inline-field"><span>Start</span><input class="input date" type="date" data-act="zielStart" data-id="${esc(upcoming.id)}" value="${esc(upcoming.start)}"></label>
      <div class="btn-row"><button class="btn ghost small-btn" data-act="delZiel" data-id="${esc(upcoming.id)}">Geplantes Ziel entfernen</button></div></div>`;
  }
  return html + '</section>';
}

function viewPlan() {
  const t = todayISO();
  const cfg = S.cfg();
  const thisMonday = P.mondayOf(t);
  const first = P.addDays(thisMonday, (ui.calOffset - 2) * 7);
  let html = `<h1>Plan</h1>${zielCard(t)}`;
  html += `<div class="cal-nav"><button class="btn ghost small-btn" data-act="calShift" data-val="-4" aria-label="Frühere Wochen">${ICON.left}Früher</button>
    <button class="btn ghost small-btn" data-act="calShift" data-val="0">Heute</button>
    <button class="btn ghost small-btn" data-act="calShift" data-val="4" aria-label="Spätere Wochen">Später${ICON.right}</button></div>`;
  html += `<div class="cal-head"><span></span>${P.WEEKDAYS_SHORT.map((d) => `<span>${d}</span>`).join('')}</div>`;
  let lastGroup = '';
  for (let w = 0; w < 12; w++) {
    const monday = P.addDays(first, w * 7);
    const ctx = P.context(monday, cfg);
    const group = `${ctx.plan.name}|${ctx.phase.name}|${ctx.start}`;
    if (group !== lastGroup) {
      const ph = ctx.phase;
      const range = ph.weeks.length > 1 ? `Woche ${Math.min(...ph.weeks)}–${Math.max(...ph.weeks)}` : `Woche ${ph.weeks[0]}`;
      html += `<div class="cal-phase"><h2>${esc(ph.name)}</h2><span class="muted small">${esc(ctx.plan.name)}, ${range}</span></div>`;
      lastGroup = group;
    }
    html += `<div class="cal-week"><button class="cal-wk ${monday === thisMonday ? 'current' : ''}" data-act="weekSheet" data-week="${monday}" aria-label="KW ${P.isoWeek(monday)} anpassen"><small>KW</small>${P.isoWeek(monday)}${ICON.gear}</button>`;
    for (let d = 0; d < 7; d++) {
      const date = P.addDays(monday, d);
      const plan = planFor(date);
      const prog = dayProgress(date);
      const labels = plan.sessions
        .filter((s) => s.type !== 'prehab' && s.type !== 'prehabShort')
        .map((s) => P.SESSION_SHORT[s.type])
        .slice(0, 2);
      const light = plan.sessions.every((s) => s.type === 'rest' || s.type === 'free');
      const cls = ['cell', prog.ratio >= 1 ? 'full' : '', date === t ? 'today' : '', date < t ? 'past' : '', light ? 'light' : '']
        .filter(Boolean)
        .join(' ');
      html += `<a class="${cls}" href="#/tag/${date}" style="--p:${prog.ratio}" aria-label="${esc(P.longDate(date))}: ${esc(
        plan.sessions.map((s) => s.title).join(', '),
      )}, ${prog.n} von ${prog.total} erledigt">
        <span class="fill"></span><span class="d">${P.fromISO(date).getDate()}</span>${labels.map((l) => `<span class="s">${esc(l)}</span>`).join('')}</a>`;
    }
    html += `</div>`;
  }
  html += `<div class="legend"><span><b>A</b>Gym A</span><span><b>B</b>Gym B</span><span><b>HB</b>Handball</span><span><b>Bo</b>Bouldern</span><span><b>Spiel</b></span><span><b>Ruhe</b></span></div>`;

  const past = st().ziele.filter((z) => P.zielEnd(z) <= t).sort((a, b) => (a.start < b.start ? 1 : -1));
  if (past.length) {
    html += `<details class="why block" data-key="pastZiele" ${ui.openDetails.has('pastZiele') ? 'open' : ''}><summary>Frühere Ziele (${past.length})</summary>
      <ul class="entries">${past
        .map(
          (z) =>
            `<li><span>${esc(P.planJsonOf(z)?.name || 'Ziel')}</span><span class="muted small">${esc(P.shortDate(z.start))} bis ${esc(P.shortDate(P.addDays(P.zielEnd(z), -1)))}${
              z.endedAt ? ', vorzeitig beendet' : ''
            }</span><span></span></li>`,
        )
        .join('')}</ul></details>`;
  }
  return html + weekSheetDialog() + zielSheetDialog();
}

// ---------- Neues Ziel (Fenster) ----------

const zielSheetDialog = () => `<dialog class="sheet tall" id="zielSheet" aria-labelledby="zielSheetTitle"></dialog>`;

function defaultZielStart() {
  const t = todayISO();
  const ctx = P.context(t, S.cfg());
  // Wenn ein Ziel läuft: direkt danach. Sonst: nächster Montag.
  if (ctx.kind === 'ziel') return ctx.end;
  return P.addDays(P.mondayOf(t), 7);
}

function planPreviewHtml() {
  if (ui.planErrors) {
    return `<div class="warn-box"><strong>Der Plan passt noch nicht:</strong><ul class="rules small">${ui.planErrors
      .map((e) => `<li>${esc(e)}</li>`)
      .join('')}</ul><p class="small" style="margin-top:8px">Schick Claude diese Liste, dann korrigiert es den Plan.</p></div>`;
  }
  const j = ui.pendingPlan;
  if (!j) return '';
  const start = P.mondayOf(ui.pendingStart || defaultZielStart());
  const units = Object.values(j.einheiten)
    .map((u) => `${esc(u.titel)}: ${u.uebungen.length} ${u.uebungen.length === 1 ? 'Übung' : 'Übungen'}`)
    .join('<br>');
  const phases = j.phasen
    .map((p) => `${esc(p.name)} (Woche ${Math.min(...p.wochen)}${p.wochen.length > 1 ? `–${Math.max(...p.wochen)}` : ''})`)
    .join(', ');
  const ctx = P.context(start, S.cfg());
  const overlap =
    ctx.kind === 'ziel' && ctx.start < start ? `<p class="hint">„${esc(ctx.plan.name)}“ endet dann am ${esc(P.longDate(P.addDays(start, -1)))}.</p>` : '';
  return `<div class="preview"><h3>${esc(j.name)}</h3>${j.ziel ? `<p class="muted small">${esc(j.ziel)}</p>` : ''}
    <p class="small" style="margin-top:8px"><strong>${j.wochen} ${j.wochen === 1 ? 'Woche' : 'Wochen'}:</strong> ${phases}</p>
    <p class="small" style="margin-top:6px">${units}</p>
    <label class="inline-field"><span>Start (Montag)</span><input class="input date" type="date" id="zielStartInput" value="${esc(start)}"></label>
    ${overlap}
    <div class="btn-row"><button class="btn signal wide" data-act="startZiel">Ziel starten</button></div></div>`;
}

function openZielSheet() {
  const dlg = document.getElementById('zielSheet');
  if (!dlg) return;
  dlg.innerHTML = `<div class="row spread"><h2 id="zielSheetTitle">Neues Ziel</h2><button class="btn ghost small-btn" data-act="closeZiel">Schließen</button></div>
    <ol class="steps small">
      <li><strong>Anfrage kopieren</strong> und in einen Claude-Chat einfügen. Schreib dein Ziel dazu.</li>
      <li><strong>Antwort von Claude</strong> hier einfügen oder als Datei wählen, dann prüfen.</li>
    </ol>
    <div class="btn-row"><button class="btn" data-act="copyPrompt">Anfrage für Claude kopieren</button></div>
    <textarea class="input code" id="planText" placeholder="Plan von Claude hier einfügen" aria-label="Plan von Claude">${esc(ui.planText)}</textarea>
    <div class="btn-row"><button class="btn" data-act="checkPlan">Plan prüfen</button>
      <button class="btn ghost" data-act="pickPlanFile">Datei wählen</button>
      <input type="file" id="planFile" accept=".json,application/json,text/plain" hidden></div>
    <div id="planPreview">${planPreviewHtml()}</div>`;
  if (!dlg.open) dlg.showModal();
  dlg.onclose = () => {
    ui.zielSheet = false;
  };
}

function checkPlanText(text) {
  ui.planText = text;
  ui.pendingPlan = null;
  ui.planErrors = null;
  ui.pendingStart = null;
  try {
    const json = P.parsePlanText(text);
    const v = P.validatePlan(json);
    if (v.ok) ui.pendingPlan = json;
    else ui.planErrors = v.errors;
  } catch (e) {
    ui.planErrors = [e.message];
  }
  const box = document.getElementById('planPreview');
  if (box) box.innerHTML = planPreviewHtml();
}

function startZiel() {
  const json = ui.pendingPlan;
  if (!json) return;
  const input = document.getElementById('zielStartInput');
  const start = P.mondayOf(input?.value && /^\d{4}-\d{2}-\d{2}$/.test(input.value) ? input.value : defaultZielStart());
  ui.zielSheet = false;
  ui.pendingPlan = null;
  ui.pendingStart = null;
  ui.planText = '';
  document.getElementById('zielSheet')?.close();
  S.update((s) => {
    // Ein laufendes Ziel endet, wenn das neue beginnt
    for (const z of s.ziele) if (z.start < start && start < P.zielEnd(z)) z.endedAt = start;
    s.ziele.push({ id: `z${Date.now()}`, start, plan: json });
  });
  toast(`„${json.name}“ startet am ${P.longDate(start)}`);
}

// ---------- Ansicht: Ernährung ----------

// Steigung in kg pro Woche aus den Einträgen der letzten 21 Tage (lineare Regression)
export function weightTrend(list) {
  if (list.length < 2) return null;
  const last = list[list.length - 1][0];
  const recent = list.filter(([d]) => P.daysBetween(d, last) <= 21);
  if (recent.length < 2) return null;
  const xs = recent.map(([d]) => P.daysBetween(recent[0][0], d));
  if (xs[xs.length - 1] < 10) return null;
  const ys = recent.map(([, kg]) => kg);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const sxy = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0);
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  return sxx ? (sxy / sxx) * 7 : null;
}

function weightStatus(list) {
  if (!list.length) return { cls: '', text: 'Wiege dich 1× pro Woche, montags vor dem Frühstück.' };
  const rate = weightTrend(list);
  if (rate === null) return { cls: '', text: 'Für einen Trend braucht es Einträge über mindestens 10 Tage.' };
  const r = `${rate >= 0 ? '+' : '−'}${fmt1(Math.abs(rate))} kg pro Woche`;
  if (rate < 0.1) return { cls: 'warn', text: `${r}: zu wenig. Iss rund 300 kcal mehr pro Tag, z. B. Haferflocken mit Milch und Banane.` };
  if (rate > 0.5) return { cls: 'warn', text: `${r}: zu schnell. Weniger Süßes und Snacks.` };
  return { cls: 'ok', text: `${r}: im Plan.` };
}

function weightChart(list) {
  const t = todayISO();
  const lastDay = list.length && list[list.length - 1][0] > t ? list[list.length - 1][0] : t;
  const earliest = P.addDays(P.mondayOf(t), -16 * 7);
  const shown = list.filter(([d]) => d >= earliest);
  const first = P.mondayOf(shown.length ? shown[0][0] : t);
  const end = P.addDays(lastDay, 28);
  const span = Math.max(1, P.daysBetween(first, end));
  const base = shown[0]?.[1] ?? 74;
  const baseDay = shown[0]?.[0] ?? first;
  const kgs = shown.map(([, kg]) => kg);
  const corr = (rate, d) => base + (P.daysBetween(baseDay, d) / 7) * rate;
  const yMin = Math.floor(Math.min(base - 1, ...kgs));
  const yMax = Math.ceil(Math.max(corr(0.5, end) + 0.5, ...kgs));
  const W = 340;
  const H = 190;
  const L = 30;
  const R = 8;
  const T = 14;
  const B = 24;
  const x = (d) => L + (P.daysBetween(first, d) / span) * (W - L - R);
  const y = (kg) => T + (1 - (kg - yMin) / (yMax - yMin)) * (H - T - B);
  // Zielbereich: +0,25 bis +0,5 kg pro Woche ab dem ersten Eintrag
  const band = `M ${x(baseDay)} ${y(corr(0.25, baseDay))} L ${x(end)} ${y(corr(0.25, end))} L ${x(end)} ${y(corr(0.5, end))} L ${x(baseDay)} ${y(corr(0.5, baseDay))} Z`;
  let grid = '';
  const step = yMax - yMin > 6 ? 2 : 1;
  for (let v = yMin; v <= yMax; v += step) {
    grid += `<line class="gl" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }
  const tickEvery = span > 120 ? 28 : 14;
  for (let d = first; d <= end; d = P.addDays(d, tickEvery)) {
    if (x(d) > W - R - 20) break;
    grid += `<text class="ax" x="${x(d)}" y="${H - 6}">${P.shortDate(d)}</text>`;
  }
  const pts = shown.map(([d, kg]) => [Number(x(d).toFixed(1)), Number(y(kg).toFixed(1)), d, kg]);
  const line = pts.length > 1 ? `<path class="wline" d="M ${pts.map(([px, py]) => `${px} ${py}`).join(' L ')}"/>` : '';
  const dots = pts.map(([px, py]) => `<circle class="wdot" cx="${px}" cy="${py}" r="4.5"/>`).join('');
  const today = `<line class="todayline" x1="${x(t)}" x2="${x(t)}" y1="${T}" y2="${H - B}"/>`;
  const label = `<text class="band-label" x="${x(end) - 2}" y="${y(corr(0.5, end)) - 7}" text-anchor="end">Zielbereich</text>`;
  return `<div class="chart" data-points='${esc(JSON.stringify(pts))}'>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gewichtsverlauf mit Zielbereich">
      ${grid}<path class="band" d="${band}"/>${label}${today}${line}${dots}
      <line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}" style="display:none"/>
    </svg><div class="tip" role="status" hidden></div></div>`;
}

function setupChart() {
  const box = $app.querySelector('.chart');
  if (!box) return;
  const pts = JSON.parse(box.dataset.points || '[]');
  if (!pts.length) return;
  const svg = box.querySelector('svg');
  const tip = box.querySelector('.tip');
  const cross = box.querySelector('.cross');
  const show = (clientX) => {
    const r = svg.getBoundingClientRect();
    const vx = ((clientX - r.left) / r.width) * 340;
    let best = pts[0];
    for (const p of pts) if (Math.abs(p[0] - vx) < Math.abs(best[0] - vx)) best = p;
    cross.setAttribute('x1', best[0]);
    cross.setAttribute('x2', best[0]);
    cross.style.display = '';
    const d = P.fromISO(best[2]);
    tip.textContent = `${P.WEEKDAYS_SHORT[(d.getDay() + 6) % 7]}, ${d.getDate()}.${d.getMonth() + 1}.: ${fmt1(best[3])} kg`;
    tip.hidden = false;
    tip.style.left = `${Math.min(Math.max((best[0] / 340) * 100, 18), 82)}%`;
  };
  const hide = () => {
    tip.hidden = true;
    cross.style.display = 'none';
  };
  svg.addEventListener('pointermove', (e) => show(e.clientX));
  svg.addEventListener('pointerdown', (e) => show(e.clientX));
  svg.addEventListener('pointerleave', hide);
}

function viewNutrition() {
  const t = todayISO();
  const plan = planFor(t);
  const list = S.weightList();
  const status = weightStatus(list);
  const lastEntry = list[list.length - 1];

  let html = `<h1>Ernährung</h1>`;

  html += `<section class="block tight"><div class="row spread"><h2>Gewicht</h2>${
    lastEntry ? `<span class="muted small">zuletzt ${fmt1(lastEntry[1])} kg</span>` : ''
  }</div>
    <div class="weight-entry"><input class="input big" inputmode="decimal" id="weightInput" value="${st().weights[t] != null ? fmt1(num(st().weights[t])) : ''}" placeholder="${
      lastEntry ? fmt1(lastEntry[1]) : '74,0'
    }" aria-label="Gewicht heute in kg"><span class="unit">kg</span>
    <button class="btn" data-act="saveWeight" data-date="${t}">Speichern</button></div>
    <p class="status ${status.cls}">${esc(status.text)}</p>
    ${weightChart(list)}
    ${
      list.length
        ? `<details class="why" data-key="weights" ${ui.openDetails.has('weights') ? 'open' : ''}><summary>Alle Einträge (${list.length})</summary>
        <ul class="entries">${[...list]
          .reverse()
          .map(
            ([d, kg]) =>
              `<li><span>${esc(P.longDate(d))}</span><strong>${fmt1(kg)} kg</strong><button class="icon-btn tiny" data-act="delWeight" data-date="${d}" aria-label="Eintrag löschen">${ICON.x}</button></li>`,
          )
          .join('')}</ul></details>`
        : ''
    }</section>`;

  if (plan) {
    const data = S.dayData(plan.date);
    const prot = S.proteinFor(plan);
    const extras = data.protein?.extra || [];
    const grams = data.protein?.g || {};
    const done = data.done || {};
    const meals = plan.timeline.filter((i) => i.kind === 'food' && i.time !== null);
    const label = plan.date === t ? 'heute' : `am ${P.longDate(plan.date)}`;
    html += `<section class="block"><h2>Protein ${esc(label)}</h2>
      <div class="prot-head"><span class="prot-num" data-protein-total="${plan.date}">${prot} g</span><span class="muted small">Ziel 110–150 g</span></div>
      <div class="prot-bar" aria-hidden="true"><span data-protein-bar="${plan.date}" style="--p:${Math.min(1, prot / 150)}"></span><i style="left:${(110 / 150) * 100}%"></i></div>
      <div class="chips">${[10, 20, 30].map((g) => `<button class="chip" data-act="addProtein" data-date="${plan.date}" data-val="${g}">+${g} g extra</button>`).join('')}
      ${extras.map((g, i) => `<button class="chip on" data-act="delProtein" data-date="${plan.date}" data-i="${i}" aria-label="Extra ${g} g entfernen">${g} g ${ICON.x}</button>`).join('')}</div>
    </section>
    <section class="block"><h2>Mahlzeiten</h2>
      <ul class="meals">${meals
        .map(
          (i) => `<li class="meal">
          <span class="tl-time">${esc(i.timeText)}</span>
          <button class="check" data-act="check" data-date="${plan.date}" data-item="${i.id}" aria-pressed="${!!done[i.id]}">
            <span class="box">${ICON.check}</span><span class="check-label">${esc(i.label)}<span class="check-sub">${esc(i.sub)}</span></span></button>
          ${
            i.protein
              ? `<label class="gram"><input inputmode="numeric" data-act="mealGram" data-date="${plan.date}" data-item="${i.id}" value="${esc(
                  grams[i.id] ?? i.protein,
                )}" aria-label="Protein in Gramm: ${esc(i.label)}"><span>g</span></label>`
              : '<span></span>'
          }</li>`,
        )
        .join('')}</ul></section>`;
  }

  html += `<section class="block"><h2>Ziele und Regeln</h2>
    <dl class="goals">
      <div><dt>Kalorien</dt><dd>3.300–3.600<small>kcal pro Tag</small></dd></div>
      <div><dt>Protein</dt><dd>110–150<small>g pro Tag</small></dd></div>
      <div><dt>Kohlenhydrate</dt><dd>370–520<small>g, mehr Mi und Spieltag</small></dd></div>
      <div><dt>Gewicht</dt><dd>+0,25<small>kg pro Woche, max. 0,5</small></dd></div>
    </dl>
    <ul class="rules">
      <li><strong>Trinken:</strong> über den Tag plus 0,5 l pro Trainingsstunde, Urin hellgelb.</li>
      <li><strong>Spieltag:</strong> 3 h vorher viele Kohlenhydrate, 1 h vorher Banane, in der Halbzeit trinken.</li>
      <li><strong>Gewicht steigt 2 Wochen nicht:</strong> rund 300 kcal mehr pro Tag.</li>
      <li><strong>Supplements:</strong> kein Kreatin, kein Koffein oder Pre-Workout. Vitamin D nur nach Absprache mit dem Hausarzt.</li>
    </ul></section>`;
  return html;
}

// ---------- Ansicht: Tag ----------

function viewDay(date) {
  const plan = planFor(date);
  const data = S.dayData(date);
  const prev = P.addDays(date, -1);
  const next = P.addDays(date, 1);
  const hasPrev = true;
  const hasNext = true;
  const trainSessions = plan.sessions.filter((s) => s.exercises?.length);
  const hasGym = plan.sessions.some((s) => s.type === 'gymA' || s.type === 'gymB');
  let seg = ui.daySeg[date] || (hasGym ? 'training' : 'ablauf');
  if (seg === 'training' && !trainSessions.length) seg = 'ablauf';

  const tabs = [['ablauf', 'Ablauf'], ...(trainSessions.length ? [['training', 'Training']] : []), ['tagebuch', 'Tagebuch']];
  let html = `<header class="day-head">
      <a class="icon-btn ${hasPrev ? '' : 'placeholder'}" href="#/tag/${prev}" aria-label="Vorheriger Tag">${ICON.left}</a>
      <div class="title"><h1>${esc(P.longDate(date))}</h1><p class="muted small">${esc(plan.ctx.plan.name)}, Woche ${plan.week}, ${esc(plan.phase.name)}</p></div>
      <a class="icon-btn ${hasNext ? '' : 'placeholder'}" href="#/tag/${next}" aria-label="Nächster Tag">${ICON.right}</a>
    </header>
    <div class="day-tabs"><div class="seg" role="tablist" aria-label="Bereich">${tabs
      .map(
        ([id, label]) =>
          `<button role="tab" aria-selected="${seg === id}" aria-checked="${seg === id}" data-act="daySeg" data-date="${date}" data-val="${id}">${label}</button>`,
      )
      .join('')}</div>
      <button class="icon-btn" data-act="exportMenu" aria-label="Tag exportieren">${ICON.share}</button></div>`;

  if (seg === 'ablauf') {
    html += `<section class="block tight"><div class="row spread"><h2>Ablauf</h2>${progressText(date)}</div>${progressHtml(date)}
      ${timelineHtml(plan, { showNotes: true })}</section>`;
  } else if (seg === 'training') {
    for (const s of trainSessions) html += sessionHtml(plan, s, data);
  } else {
    html += notesHtml(date, data) + diaryHtml(date, data);
  }
  html += `<dialog class="sheet" id="exportSheet" aria-labelledby="exportTitle"><div class="row spread"><h2 id="exportTitle">Tag exportieren</h2>
      <button class="btn ghost small-btn" data-act="closeExport">Schließen</button></div>
      <p class="muted small" style="margin-top:6px">Markdown für Obsidian. Auf dem iPhone per AirDrop an den Mac oder „In Dateien sichern“.</p>
      <div class="btn-row"><button class="btn" data-act="exportMd" data-date="${date}">Datei teilen</button>
      <button class="btn ghost" data-act="copyMd" data-date="${date}">Kopieren</button></div></dialog>`;
  return html;
}

function exStatus(ex, log) {
  const sets = (log?.sets || []).filter((x) => String(x.reps ?? '').trim() !== '');
  return { done: sets.length, total: ex.p.sets || 0, complete: ex.p.sets ? sets.length >= ex.p.sets : false };
}

function sessionHtml(plan, s, data) {
  let html = `<section class="session" id="session-${s.id}"><div class="session-head"><h2>${esc(s.title)}</h2>${
    s.duration ? `<span class="muted small">${esc(s.duration)}</span>` : ''
  }</div>`;

  const incoming = s.exercises
    .map((ex) => ({ ex, sg: st().suggestions[sugKey(plan.weekKey, ex.id)] }))
    .filter((x) => x.sg && x.sg.status === 'pending');
  if (incoming.length) {
    html += `<div class="coach-box"><h3>Vorschläge vom Coach</h3>
      ${incoming
        .map(
          ({ ex, sg }) => `<div class="coach-item"><strong>${esc(ex.name)}</strong>${changeHtml(sg.from, sg.kg)}
          <p class="coach-reason">${esc(sg.reason)}</p>
          <div class="btn-row"><button class="btn small-btn" data-act="acceptSug" data-key="${sugKey(plan.weekKey, ex.id)}">Übernehmen</button>
          <button class="btn ghost small-btn" data-act="dismissSug" data-key="${sugKey(plan.weekKey, ex.id)}">Verwerfen</button></div></div>`,
        )
        .join('')}
      ${incoming.length > 1 ? `<button class="btn wide" data-act="acceptAllIncoming" data-week="${plan.weekKey}">Alle übernehmen</button>` : ''}
    </div>`;
  }

  // Beim ersten Öffnen des Tages die erste noch offene Übung aufklappen
  if (!ui.exInit.has(plan.date)) {
    ui.exInit.add(plan.date);
    const firstOpen = plan.sessions
      .filter((x) => x.exercises?.length)
      .flatMap((x) => x.exercises)
      .find((ex) => ex.track && !exStatus(ex, data.logs?.[ex.id]).complete);
    if (firstOpen) ui.openEx.add(`${plan.date}|${firstOpen.id}`);
  }

  for (const ex of s.exercises) html += exerciseHtml(plan, ex, data);
  if (s.type === 'gymA') html += coachHtml(plan, data);
  return html + '</section>';
}

function changeHtml(from, to) {
  if (from === to) return `<div class="coach-change">bleibt bei ${C.fmtKg(to)} kg</div>`;
  return `<div class="coach-change">${C.fmtKg(from)} kg<span class="arrow">→</span>${C.fmtKg(to)} kg</div>`;
}

function targetFor(plan, ex) {
  const sg = st().suggestions[sugKey(plan.weekKey, ex.id)];
  if (sg && sg.status === 'accepted') return { kg: sg.kg, label: 'Ziel' };
  const last = S.lastWeight(ex.id, plan.date);
  if (last) return { kg: last, label: 'zuletzt' };
  return null;
}

function exerciseHtml(plan, ex, data) {
  const p = ex.p;
  if (!ex.track) {
    return `<div class="ex warm"><div class="row spread"><strong>${esc(ex.name)}</strong><span class="muted small">${esc(p.text || '')}</span></div>
      <p class="small muted" style="margin-top:4px">${esc(ex.how)}</p></div>`;
  }
  const log = data.logs?.[ex.id] || { sets: [], clean: true };
  const key = `${plan.date}|${ex.id}`;
  const open = ui.openEx.has(key);
  const parts = P.prescriptionParts(p);
  const short = parts.filter((x) => !x.endsWith('Pause')).join(', ');
  const target = ex.track === 'kg' ? targetFor(plan, ex) : null;
  const stt = exStatus(ex, log);
  const statusHtml = stt.complete
    ? `<span class="ex-done" aria-label="erledigt">${ICON.check}</span>`
    : `<span class="ex-count" data-count="${esc(key)}" aria-label="${stt.done} von ${stt.total} Sätzen">${stt.done}/${stt.total}</span>`;

  let html = `<article class="ex${open ? ' open' : ''}${stt.complete ? ' complete' : ''}" id="ex-${ex.id}">
    <button class="ex-toggle" data-act="toggleEx" data-key="${esc(key)}" aria-expanded="${open}">
      <span class="ex-main"><span class="ex-title">${esc(ex.name)}${ex.optional ? ' <span class="muted small">(optional)</span>' : ''}</span>
      <span class="ex-meta">${esc(short)}${target ? `<b>${C.fmtKg(target.kg)} kg ${target.label}</b>` : ''}</span></span>
      ${statusHtml}<span class="chev">${ICON.down}</span>
    </button>`;
  if (!open) return html + '</article>';

  const loadNum = p.load && /^\d+(,\d+)?\s*kg$/.test(p.load) ? p.load.replace(/\s*kg$/, '') : '';
  const kgPh = target ? C.fmtKg(target.kg) : loadNum;
  const repPh = p.reps ?? p.secs ?? '';
  const rpePh = p.rpe ?? '';
  const nSets = Math.max(p.sets || 1, log.sets.length);
  const hasKg = ex.track === 'kg';
  const amountLabel = ex.track === 'time' ? 'Sek.' : 'Wdh.';
  let rows = `<div class="set ${hasKg ? '' : 'no-kg'}"><span></span>${hasKg ? `<span class="set-head">${esc(ex.kgHint || 'kg')}</span>` : ''}<span class="set-head">${amountLabel}</span><span class="set-head">RPE</span></div>`;
  for (let i = 0; i < nSets; i++) {
    const v = log.sets[i] || {};
    const input = (f, ph, mode, label) =>
      `<input data-act="set" data-date="${plan.date}" data-ex="${ex.id}" data-i="${i}" data-f="${f}" value="${esc(v[f] ?? '')}" placeholder="${esc(ph)}" inputmode="${mode}" enterkeyhint="next" autocomplete="off" aria-label="Satz ${i + 1}, ${label}">`;
    rows += `<div class="set ${hasKg ? '' : 'no-kg'}"><span class="set-n">${i + 1}</span>
      ${hasKg ? input('kg', kgPh, 'decimal', 'Gewicht') : ''}${input('reps', repPh, 'numeric', amountLabel)}${input('rpe', rpePh, 'decimal', 'RPE')}</div>`;
  }
  const rest = parts.find((x) => x.endsWith('Pause'));
  html += `<div class="ex-body">
    ${rest || p.note ? `<p class="ex-note">${esc([rest, p.note].filter(Boolean).join('. '))}</p>` : ''}
    <div class="sets">${rows}</div>
    <div class="ex-actions">
      <button class="btn ghost small-btn" data-act="fillPlan" data-date="${plan.date}" data-ex="${ex.id}">Wie geplant</button>
      <button class="btn ghost small-btn" data-act="addSet" data-date="${plan.date}" data-ex="${ex.id}">Satz dazu</button>
      ${ex.progression ? `<button class="chip clean" aria-pressed="${log.clean !== false}" data-act="toggleClean" data-date="${plan.date}" data-ex="${ex.id}">Technik sauber</button>` : ''}
    </div>
    <details class="why" data-key="${esc(key)}" ${ui.openDetails.has(key) ? 'open' : ''}><summary>So geht's</summary>
      <p>${esc(ex.how)}</p><p class="muted">${esc(ex.why)}</p></details>
  </div></article>`;
  return html;
}

function coachHtml(plan, data) {
  const next = P.nextSession(plan.date, 'gymA', S.cfg());
  const results = data.coach?.results || [];
  let html = `<div class="coach-box" id="coach"><h3>Coach</h3>`;
  if (!next) return html + `<p class="muted small">Keine nächste Gym-A-Einheit gefunden.</p></div>`;
  const other = next.plan.ctx.plan.name !== plan.ctx.plan.name ? ` (${esc(next.plan.ctx.plan.name)})` : '';
  html += `<p class="muted small">Vorschläge für ${esc(P.longDate(next.date))}${other}, nach den Plan-Regeln.</p>
    <div class="btn-row"><button class="btn signal wide" data-act="coach" data-date="${plan.date}">Training auswerten & nächste Woche planen</button></div>`;
  if (results.length) {
    const nextKey = next.plan.weekKey;
    let pendingCount = 0;
    html += results
      .map((r) => {
        const sg = st().suggestions[sugKey(nextKey, r.exId)];
        let action = '';
        if (r.status !== 'none' && sg && sg.srcDate === plan.date) {
          if (sg.status === 'pending') {
            pendingCount++;
            action = `<div class="btn-row"><button class="btn small-btn" data-act="acceptSug" data-key="${sugKey(nextKey, r.exId)}">Übernehmen</button>
              <button class="btn ghost small-btn" data-act="dismissSug" data-key="${sugKey(nextKey, r.exId)}">Verwerfen</button></div>`;
          } else action = `<p class="status-tag">${sg.status === 'accepted' ? 'Übernommen' : 'Verworfen'}</p>`;
        }
        const change = r.status === 'none' ? '' : changeHtml(r.from, r.to);
        return `<div class="coach-item"><strong>${esc(r.name)}</strong>${change}<p class="coach-reason">${esc(r.reason)}</p>${action}</div>`;
      })
      .join('');
    if (pendingCount > 1) html += `<button class="btn wide" data-act="acceptAllFrom" data-date="${plan.date}" data-week="${nextKey}">Alle übernehmen</button>`;
  }
  return html + '</div>';
}

function notesHtml(date, data) {
  return `<section class="block tight"><h2>Trainings-Notizen</h2>
    <textarea class="input" data-act="notes" data-date="${date}" placeholder="Was lief gut, was war schwer?" aria-label="Trainings-Notizen">${esc(data.notes || '')}</textarea></section>`;
}

function scale(date, key, values, current, cls = '') {
  return `<div class="scale ${cls}" role="radiogroup">${values
    .map(
      ([v, label, warn]) =>
        `<button role="radio" aria-checked="${String(current) === String(v)}" class="${warn ? 'warn' : ''}" data-act="diary" data-date="${date}" data-key="${key}" data-val="${v}">${esc(label)}</button>`,
    )
    .join('')}</div>`;
}

function diaryHtml(date, data) {
  const d = data.diary || {};
  const five = [1, 2, 3, 4, 5].map((n) => [n, String(n)]);
  const pain = [
    ['ok', 'ok'],
    ['leicht', 'leicht'],
    ['schmerz', 'Schmerz', true],
  ];
  const anyPain = ['knee', 'heel', 'shoulder'].some((k) => d[k] === 'schmerz');
  return `<section class="block"><h2>Tagebuch</h2>
    <span class="field-label">Stimmung (1–5)</span>${scale(date, 'mood', five, d.mood)}
    <span class="field-label">Schlaf (1–5)</span>${scale(date, 'sleepQ', five, d.sleepQ)}
    <label class="inline-field"><span>Schlaf in Stunden</span><input class="input short" inputmode="decimal" data-act="diaryInput" data-date="${date}" data-key="sleepH" value="${esc(d.sleepH ?? '')}" placeholder="8,5"></label>
    <span class="field-label">Muskelkater</span>${scale(
      date,
      'soreness',
      [
        ['keiner', 'keiner'],
        ['leicht', 'leicht'],
        ['mittel', 'mittel'],
        ['stark', 'stark'],
      ],
      d.soreness,
      'four',
    )}
    <span class="field-label">Schmerz</span>
    <div class="pain-row"><span>Knie</span>${scale(date, 'knee', pain, d.knee, 'three')}</div>
    <div class="pain-row"><span>Ferse</span>${scale(date, 'heel', pain, d.heel, 'three')}</div>
    <div class="pain-row"><span>Schulter</span>${scale(date, 'shoulder', pain, d.shoulder, 'three')}</div>
    ${anyPain ? `<div class="warn-box">Sprünge reduzieren und mit Trainer oder Arzt sprechen.</div>` : ''}
    <span class="field-label">Notiz</span>
    <textarea class="input" data-act="diaryInput" data-date="${date}" data-key="text" placeholder="Wie geht's dir?" aria-label="Tagebuch">${esc(d.text || '')}</textarea>
  </section>`;
}

// ---------- Ansicht: Mehr (Einstellungen) ----------

function viewSettings() {
  const s = st().settings;
  const tm = times();
  const themeSeg = [
    ['system', 'System'],
    ['light', 'Hell'],
    ['dark', 'Dunkel'],
  ]
    .map(([v, l]) => `<button role="radio" aria-checked="${(s.theme || 'system') === v}" data-act="theme" data-val="${v}">${l}</button>`)
    .join('');
  return `<h1>Mehr</h1>
  <section class="block tight">
    <div class="setting"><h2>Trainingszeiten</h2>
      <p class="muted small" style="margin-top:4px">Daraus rechnet die App die Uhrzeiten im Tagesablauf.</p>
      <div class="times">${Object.keys(DEFAULT_TIMES)
        .map(
          (k) =>
            `<label class="time-row"><span>${esc(TIME_LABELS[k])}</span><input class="input time" type="time" data-act="time" data-key="${k}" value="${esc(tm[k])}"></label>`,
        )
        .join('')}</div>
    </div>
    <div class="setting"><h2>Darstellung</h2><div class="seg" role="radiogroup" aria-label="Darstellung" style="margin-top:10px">${themeSeg}</div></div>
    <div class="setting"><h2>Daten</h2>
      <p class="muted small" style="margin-top:4px">Alles bleibt auf diesem Handy. Speichere ab und zu ein Backup.</p>
      <div class="btn-row"><button class="btn" data-act="backup">Backup speichern</button>
      <button class="btn ghost" data-act="restore">Backup laden</button>
      <input type="file" id="restoreFile" accept="application/json,.json" hidden></div>
      <div class="btn-row"><button class="btn danger" data-act="reset">${ui.confirmReset ? 'Wirklich löschen? Nochmal tippen' : 'Alle Daten löschen'}</button></div>
    </div>
    <div class="setting"><h2>So rechnet der Coach</h2>
      <ul class="rules small">
        <li>Alle Sätze geschafft, RPE nicht über Plan, Technik sauber: mehr Gewicht (+2,5 kg, bei viel Reserve +5 kg).</li>
        <li>Satz verpasst, RPE zu hoch oder Technik unsauber: Gewicht bleibt.</li>
        <li>Neues Schema (z. B. 3 × 6 auf 4 × 4): Umrechnung aus deinem besten Satz.</li>
      </ul>
    </div>
    <div class="setting"><h2>Installieren</h2>
      <p class="small" style="margin-top:4px">In Safari: Teilen-Symbol, dann „Zum Home-Bildschirm“.</p>
      <p class="muted small" style="margin-top:8px">Version 1.2</p>
    </div>
  </section>`;
}

// ---------- Export ----------

function markdownFor(date) {
  const plan = planFor(date);
  const data = S.dayData(date);
  const incoming = plan.sessions
    .flatMap((s) => s.exercises || [])
    .map((ex) => st().suggestions[sugKey(plan.weekKey, ex.id)] && { ...st().suggestions[sugKey(plan.weekKey, ex.id)], exId: ex.id, name: ex.name })
    .filter(Boolean);
  return dayMarkdown(plan, data, incoming, { weight: st().weights[date], protein: S.proteinFor(plan) });
}

async function shareOrDownload(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const file = new File([blob], filename, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'aborted';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

// ---------- Aktionen ----------

function findExercise(date, exId) {
  return planFor(date)
    .sessions.flatMap((s) => s.exercises || [])
    .find((e) => e.id === exId);
}

function fillPlan(date, exId) {
  const plan = planFor(date);
  const ex = findExercise(date, exId);
  if (!ex) return;
  const target = ex.track === 'kg' ? targetFor(plan, ex) : null;
  const loadNum = ex.p.load && /^\d+(,\d+)?\s*kg$/.test(ex.p.load) ? ex.p.load.replace(/\s*kg$/, '') : '';
  const kg = target ? C.fmtKg(target.kg) : loadNum;
  S.update((s) => {
    const log = (S.ensureDay(s, date).logs[exId] ||= { sets: [], clean: true });
    const n = Math.max(ex.p.sets || 1, log.sets.length);
    for (let i = 0; i < n; i++) {
      const cur = log.sets[i] || {};
      log.sets[i] = {
        kg: cur.kg || (ex.track === 'kg' ? kg : ''),
        reps: cur.reps || String(ex.p.reps ?? ex.p.secs ?? ''),
        rpe: cur.rpe || '', // RPE = dein Gefühl, das trägst du selbst ein
      };
    }
  });
  toast(!kg && ex.track === 'kg' ? 'Trag noch Gewicht und RPE ein.' : 'Trag noch deinen RPE ein.');
}

function runCoach(date) {
  const plan = planFor(date);
  const session = plan.sessions.find((x) => x.type === 'gymA');
  const next = P.nextSession(date, 'gymA', S.cfg());
  if (!session || !next) return;
  S.saveNow();
  const results = C.evaluateSession(session, S.dayData(date).logs, next.session);
  S.update((s) => {
    const d = S.ensureDay(s, date);
    d.coach = { at: new Date().toISOString(), nextDate: next.date, results };
    for (const r of results) {
      if (r.status === 'none') continue;
      s.suggestions[sugKey(next.plan.weekKey, r.exId)] = { exId: r.exId, kg: r.to, from: r.from, reason: r.reason, status: 'pending', srcDate: date };
    }
  });
  const n = results.filter((r) => r.status !== 'none').length;
  toast(n ? `${n} ${n === 1 ? 'Vorschlag' : 'Vorschläge'} für ${P.longDate(next.date)}` : 'Keine Gewichte eingetragen');
  requestAnimationFrame(() => document.getElementById('coach')?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
}

function saveWeight(date) {
  const kg = num(document.getElementById('weightInput')?.value);
  if (!kg || kg < 30 || kg > 200) {
    toast('Bitte ein Gewicht in kg eintragen, z. B. 74,2');
    return;
  }
  S.update((s) => {
    s.weights[date] = kg;
    const d = S.ensureDay(s, date);
    if (P.weekday(date) === 0) d.done['b-weigh'] = true;
  });
  toast(`${fmt1(kg)} kg gespeichert`);
}

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
  const act = el.dataset.act;
  const { date, ex, week, key, val } = el.dataset;

  switch (act) {
    case 'check': {
      const item = el.dataset.item;
      let now;
      S.update(
        (s) => {
          const d = S.ensureDay(s, date);
          now = !d.done[item];
          if (now) d.done[item] = true;
          else delete d.done[item];
        },
        { quiet: true },
      );
      document.querySelectorAll(`.check[data-date="${date}"][data-item="${item}"]`).forEach((b) => b.setAttribute('aria-pressed', String(now)));
      refreshProgress(date);
      break;
    }
    case 'weekOpt':
      S.update((s) => {
        const o = { ...P.DEFAULT_WEEK_OPTIONS, ...(s.weeks[week] || {}) };
        if (key === 'game') o.game = val;
        else o[key] = !o[key];
        s.weeks[week] = o;
      });
      break;
    case 'weekSheet':
      ui.sheetWeek = week;
      openWeekSheet(ui.sheetWeek);
      break;
    case 'calShift':
      ui.calOffset = Number(val) === 0 ? 0 : ui.calOffset + Number(val);
      render();
      break;
    case 'newZiel':
      ui.zielSheet = true;
      openZielSheet();
      break;
    case 'closeZiel':
      document.getElementById('zielSheet')?.close();
      ui.zielSheet = false;
      break;
    case 'copyPrompt': {
      const text = buildClaudePrompt(st(), todayISO(), S.lastLog);
      toast((await copyText(text)) ? 'Anfrage kopiert. Jetzt in Claude einfügen.' : 'Kopieren hat nicht geklappt');
      break;
    }
    case 'checkPlan':
      checkPlanText(document.getElementById('planText')?.value || '');
      break;
    case 'pickPlanFile':
      document.getElementById('planFile')?.click();
      break;
    case 'startZiel':
      startZiel();
      break;
    case 'endZiel':
      if (!ui.confirmEnd) {
        ui.confirmEnd = true;
        render();
      } else {
        ui.confirmEnd = false;
        const t = todayISO();
        S.update((s) => {
          const z = s.ziele.find((x) => x.id === el.dataset.id);
          if (z) z.endedAt = z.start > t ? z.start : t;
        });
        toast('Ziel beendet. Der Grundplan läuft weiter.');
      }
      break;
    case 'delZiel':
      S.update((s) => {
        s.ziele = s.ziele.filter((x) => x.id !== el.dataset.id);
      });
      toast('Geplantes Ziel entfernt');
      break;
    case 'closeSheet':
      document.getElementById('weekSheet')?.close();
      ui.sheetWeek = null;
      break;
    case 'daySeg':
      ui.daySeg[date] = val;
      render({ keepScroll: false });
      break;
    case 'toggleEx':
      if (ui.openEx.has(key)) ui.openEx.delete(key);
      else ui.openEx.add(key);
      render();
      break;
    case 'exportMenu':
      document.getElementById('exportSheet')?.showModal();
      break;
    case 'closeExport':
      document.getElementById('exportSheet')?.close();
      break;
    case 'fillPlan':
      fillPlan(date, ex);
      break;
    case 'addSet':
      S.update((s) => {
        const log = (S.ensureDay(s, date).logs[ex] ||= { sets: [], clean: true });
        const exDef = findExercise(date, ex);
        while (log.sets.length < (exDef?.p.sets || 0)) log.sets.push({});
        log.sets.push({});
      });
      break;
    case 'toggleClean':
      S.update((s) => {
        const log = (S.ensureDay(s, date).logs[ex] ||= { sets: [], clean: true });
        log.clean = log.clean === false;
      });
      break;
    case 'coach':
      runCoach(date);
      break;
    case 'acceptSug':
      S.update((s) => {
        if (s.suggestions[key]) s.suggestions[key].status = 'accepted';
      });
      toast('Als Ziel eingetragen');
      break;
    case 'dismissSug':
      S.update((s) => {
        if (s.suggestions[key]) s.suggestions[key].status = 'dismissed';
      });
      break;
    case 'acceptAllIncoming':
      S.update((s) => {
        for (const [k, sg] of Object.entries(s.suggestions)) if (k.startsWith(`${week}|`) && sg.status === 'pending') sg.status = 'accepted';
      });
      toast('Alle als Ziel eingetragen');
      break;
    case 'acceptAllFrom':
      S.update((s) => {
        for (const [k, sg] of Object.entries(s.suggestions))
          if (k.startsWith(`${week}|`) && sg.srcDate === date && sg.status === 'pending') sg.status = 'accepted';
      });
      toast('Alle als Ziel eingetragen');
      break;
    case 'diary':
      S.update((s) => {
        const d = S.ensureDay(s, date);
        d.diary[key] = String(d.diary[key]) === String(val) ? '' : isNaN(Number(val)) ? val : Number(val);
      });
      break;
    case 'saveWeight':
      saveWeight(date);
      break;
    case 'delWeight':
      S.update((s) => {
        delete s.weights[date];
      });
      break;
    case 'addProtein':
      S.update((s) => {
        S.ensureDay(s, date).protein.extra.push(Number(val));
      });
      break;
    case 'delProtein':
      S.update((s) => {
        S.ensureDay(s, date).protein.extra.splice(Number(el.dataset.i), 1);
      });
      break;
    case 'exportMd': {
      S.saveNow();
      const res = await shareOrDownload(dayFilename(date), markdownFor(date), 'text/markdown');
      if (res === 'downloaded') toast('Datei gespeichert');
      document.getElementById('exportSheet')?.close();
      break;
    }
    case 'copyMd':
      S.saveNow();
      toast((await copyText(markdownFor(date))) ? 'Markdown kopiert' : 'Kopieren hat nicht geklappt');
      document.getElementById('exportSheet')?.close();
      break;
    case 'theme':
      S.update((s) => {
        s.settings.theme = val;
      });
      applyTheme();
      break;
    case 'backup': {
      const res = await shareOrDownload(`handball-plan-backup-${todayISO()}.json`, S.exportBackup(), 'application/json');
      if (res === 'downloaded') toast('Backup gespeichert');
      break;
    }
    case 'restore':
      document.getElementById('restoreFile')?.click();
      break;
    case 'reset':
      if (!ui.confirmReset) {
        ui.confirmReset = true;
        render();
      } else {
        ui.confirmReset = false;
        S.resetAll();
        applyTheme();
        toast('Alle Daten gelöscht');
      }
      break;
    case 'dismissInstall':
      S.update((s) => {
        s.settings.installHintDismissed = true;
      });
      break;
    case 'reload':
      window.__swWaiting?.postMessage('skipWaiting');
      break;
  }
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'planText') ui.planText = el.value;
  if (el.id === 'zielStartInput') ui.pendingStart = el.value;
  const act = el.dataset?.act;
  if (!act) return;
  const { date, key } = el.dataset;
  if (act === 'set') {
    S.update(
      (s) => {
        const log = (S.ensureDay(s, date).logs[el.dataset.ex] ||= { sets: [], clean: true });
        const i = Number(el.dataset.i);
        while (log.sets.length <= i) log.sets.push({});
        log.sets[i][el.dataset.f] = el.value.trim();
      },
      { quiet: true, debounce: true },
    );
    // Zähler "2/4" sofort mitziehen
    const ex = findExercise(date, el.dataset.ex);
    const counter = document.querySelector(`[data-count="${date}|${el.dataset.ex}"]`);
    if (ex && counter) {
      const sNow = exStatus(ex, S.dayData(date).logs?.[ex.id]);
      counter.textContent = `${sNow.done}/${sNow.total}`;
    }
  } else if (act === 'notes') {
    S.update((s) => (S.ensureDay(s, date).notes = el.value), { quiet: true, debounce: true });
  } else if (act === 'diaryInput') {
    S.update((s) => (S.ensureDay(s, date).diary[key] = el.value), { quiet: true, debounce: true });
  } else if (act === 'mealGram') {
    S.update((s) => (S.ensureDay(s, date).protein.g[el.dataset.item] = num(el.value) ?? 0), { quiet: true });
    refreshProgress(date);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'weightInput') saveWeight(todayISO());
});

document.addEventListener('change', async (e) => {
  const el = e.target;
  const act = el.dataset?.act;
  if (act === 'zielStart' && /^\d{4}-\d{2}-\d{2}$/.test(el.value)) {
    const start = P.mondayOf(el.value);
    S.update((s) => {
      const z = s.ziele.find((x) => x.id === el.dataset.id);
      if (z) z.start = start;
    });
    toast(`Start: ${P.longDate(start)}`);
  }
  if (el.id === 'zielStartInput' && ui.pendingPlan) {
    ui.pendingStart = el.value;
    const box = document.getElementById('planPreview');
    if (box) box.innerHTML = planPreviewHtml();
  }
  if (el.id === 'planFile' && el.files?.[0]) {
    const text = await el.files[0].text();
    const ta = document.getElementById('planText');
    if (ta) ta.value = text;
    checkPlanText(text);
    el.value = '';
  }
  if (act === 'time' && /^\d{2}:\d{2}$/.test(el.value)) {
    S.update((s) => (s.settings.times = { ...(s.settings.times || {}), [el.dataset.key]: el.value }), { quiet: true });
    toast('Trainingszeit gespeichert');
  }
  if (act === 'gameTime' && /^\d{2}:\d{2}$/.test(el.value)) {
    S.update((s) => {
      s.weeks[el.dataset.week] = { ...P.DEFAULT_WEEK_OPTIONS, ...(s.weeks[el.dataset.week] || {}), gameTime: el.value };
    });
  }
  if (el.id === 'restoreFile' && el.files?.[0]) {
    try {
      S.importBackup(await el.files[0].text());
      applyTheme();
      toast('Backup geladen');
    } catch (err) {
      toast(err.message || 'Backup konnte nicht gelesen werden');
    }
    el.value = '';
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') S.saveNow();
  else if (['heute', 'ernaehrung'].includes(parseRoute().name)) render();
});
window.addEventListener('pagehide', () => S.saveNow());

S.subscribe(() => render());

// ---------- Offline (Service Worker) ----------

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        const showUpdate = (worker) => {
          window.__swWaiting = worker;
          if (document.querySelector('.update-bar')) return;
          const bar = document.createElement('div');
          bar.className = 'update-bar';
          bar.innerHTML = '<button class="btn signal small-btn" data-act="reload">Neue Version laden</button>';
          document.body.appendChild(bar);
        };
        if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          w?.addEventListener('statechange', () => {
            if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w);
          });
        });
      })
      .catch(() => {});
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      S.saveNow();
      location.reload();
    });
  });
}

navigator.storage?.persist?.().catch(() => {});

applyTheme();
render({ keepScroll: false });
