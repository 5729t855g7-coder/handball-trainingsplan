// Oberfläche: Heute, Plan (Kalender), Tagesansicht, Einstellungen.
// Aufbau: render() zeichnet die aktuelle Ansicht als HTML, Klicks werden zentral über data-act verarbeitet.

import * as P from './plan.js';
import * as C from './coach.js';
import * as S from './store.js';
import { dayMarkdown, dayFilename } from './export.js';

const $app = document.getElementById('app');
const $tabs = document.getElementById('tabs');
const $toast = document.getElementById('toast');

const ui = {
  openDetails: new Set(), // aufgeklappte "So geht's"-Bereiche
  sheetWeek: null, // offenes Wochen-Sheet im Plan
  arcAnimated: false,
  confirmReset: false,
};

// ---------- Hilfen ----------

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const todayISO = () => P.toISO(new Date());
const st = () => S.getState();
const start = () => st().settings.start || P.DEFAULT_START;
const planFor = (date) => P.dayPlan(date, start(), st().weeks);
const sugKey = (week, exId) => `${week}|${exId}`;

const ICON = {
  today:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 18a9 9 0 0 1 18 0" stroke-dasharray="2.6 2.4"/><path d="M8 18a4 4 0 0 1 8 0"/></svg>',
  plan:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2.5v3M16 2.5v3M8 13h2M14 13h2M8 17h2"/></svg>',
  settings:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
  check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.2 3L13 4.5"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.2"/><circle cx="15" cy="17" r="2.2"/></svg>',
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
  const color = theme === 'light' ? '#eef1f5' : '#0c1c33';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}
media.addEventListener?.('change', applyTheme);

// ---------- Router ----------

function parseRoute() {
  const parts = (location.hash || '#/heute').replace(/^#\/?/, '').split('/');
  const name = parts[0] || 'heute';
  if (name === 'tag' && /^\d{4}-\d{2}-\d{2}$/.test(parts[1] || '')) return { name: 'tag', date: parts[1], focus: parts[2] };
  if (['heute', 'plan', 'einstellungen'].includes(name)) return { name };
  return { name: 'heute' };
}

function renderNav(name) {
  const tab = (id, href, label, icon) =>
    `<a class="tab" href="${href}" ${name === id ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></a>`;
  const current = name === 'tag' ? 'plan' : name;
  $tabs.innerHTML =
    tab('heute', '#/heute', 'Heute', ICON.today) +
    tab('plan', '#/plan', 'Plan', ICON.plan) +
    tab('einstellungen', '#/einstellungen', 'Einstellungen', ICON.settings);
  $tabs.querySelectorAll('.tab').forEach((a) => {
    if (a.getAttribute('href') === `#/${current}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function render({ keepScroll = true } = {}) {
  const r = parseRoute();
  const y = window.scrollY;
  let html = '';
  if (r.name === 'heute') html = viewToday();
  else if (r.name === 'plan') html = viewPlan();
  else if (r.name === 'tag') html = viewDay(r.date);
  else if (r.name === 'einstellungen') html = viewSettings();
  $app.innerHTML = html;
  renderNav(r.name);
  if (keepScroll) window.scrollTo(0, y);
  afterRender(r);
}

function afterRender(r) {
  if (r.name === 'plan' && ui.sheetWeek) openWeekSheet(ui.sheetWeek);
  $app.querySelectorAll('details[data-key]').forEach((d) =>
    d.addEventListener('toggle', () => {
      if (d.open) ui.openDetails.add(d.dataset.key);
      else ui.openDetails.delete(d.dataset.key);
    }),
  );
}

window.addEventListener('hashchange', () => {
  ui.confirmReset = false;
  render({ keepScroll: false });
  window.scrollTo(0, 0);
  const r = parseRoute();
  if (r.name === 'tag' && r.focus) {
    requestAnimationFrame(() => document.getElementById(`session-${r.focus}`)?.scrollIntoView({ block: 'start' }));
  }
});

// ---------- 9-Meter-Bogen ----------

function arcSvg(todayDate) {
  const cx = 160;
  const cy = 166;
  const r = 146;
  const gap = 5; // Grad zwischen den Phasen
  const slots = 56;
  const phaseStarts = new Set([14, 35, 49]);
  const slotDeg = (180 - gap * 3) / slots;
  const dashDeg = slotDeg * 0.5;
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
    const date = P.addDays(start(), i);
    const prog = dayProgress(date);
    let cls = 'dash';
    if (prog && prog.ratio >= 1) cls += ' done';
    else if (prog && prog.ratio > 0) cls += ' partial';
    if (date === todayDate) cls += ' today';
    paths += `<path class="${cls}" style="--i:${i}" d="M ${pt(a0)} A ${r} ${r} 0 0 1 ${pt(a1)}"/>`;
    angle -= slotDeg;
  }
  // Tor in der Mitte der Grundlinie (3 m breit, Bogen = 9 m)
  const half = (r / 9) * 1.5;
  const goal = `<path class="goal" d="M 4 ${cy} H ${cx - half} M ${cx + half} ${cy} H 316 M ${cx - half} ${cy} v 8 h ${half * 2} v -8"/>`;
  return `<svg viewBox="0 0 320 178" role="img" aria-label="Fortschritt über 56 Tage als gestrichelte 9-Meter-Linie">${goal}${paths}</svg>`;
}

// ---------- Bausteine ----------

function checklistHtml(plan, { openLinks = false } = {}) {
  const done = S.dayData(plan.date).done || {};
  const sessionById = Object.fromEntries(plan.sessions.map((s) => [s.id, s]));
  return `<ul class="checks">${plan.checklist
    .map((i) => {
      const s = i.sessionId ? sessionById[i.sessionId] : null;
      const sub = s ? [s.duration, i.optional ? 'optional' : ''].filter(Boolean).join(', ') : '';
      const open =
        openLinks && s && s.exercises?.length
          ? `<a class="open-btn" href="#/tag/${plan.date}/${s.id}">Öffnen</a>`
          : '';
      return `<li><button class="check" data-act="check" data-date="${plan.date}" data-item="${i.id}" aria-pressed="${!!done[i.id]}">
        <span class="box">${ICON.check}</span>
        <span class="check-label">${i.kind === 'session' ? `<strong>${esc(i.label)}</strong>` : esc(i.label)}${sub ? `<span class="check-sub">${esc(sub)}</span>` : ''}</span>
      </button>${open}</li>`;
    })
    .join('')}</ul>`;
}

function progressHtml(date) {
  const p = dayProgress(date);
  if (!p) return '';
  return `<div class="row spread"><span class="muted small" data-progress-text="${date}">${p.n} von ${p.total} erledigt</span></div>
    <div class="progress" aria-hidden="true"><span data-progress-bar="${date}" style="--p:${p.ratio}"></span></div>`;
}

function refreshProgress(date) {
  const p = dayProgress(date);
  if (!p) return;
  document.querySelectorAll(`[data-progress-text="${date}"]`).forEach((el) => (el.textContent = `${p.n} von ${p.total} erledigt`));
  document.querySelectorAll(`[data-progress-bar="${date}"]`).forEach((el) => el.style.setProperty('--p', p.ratio));
}

function weekHint(o) {
  const out = [];
  if (o.game === 'sa') out.push(o.boulderTue ? 'Spiel am Samstag, Bouldern am Dienstag nach Gym A, Freitag frei.' : 'Spiel am Samstag: Freitag nur locker bouldern, höchstens 60 min.');
  if (o.game === 'so') out.push('Spiel am Sonntag: Freitag normal bouldern, Samstag Ruhetag.');
  if (o.game === 'none') out.push('Kein Spiel: Samstag ist eine zweite Boulder-Session möglich, Sonntag Ruhetag.');
  if (o.stress) out.push('Stressige Woche: Gym B fällt weg, Gym A bleibt.');
  else if (o.gymBFri) out.push('Gym B ist am Freitag vor dem Bouldern, ohne Antritte.');
  if (o.boulderTue && o.game !== 'sa') out.push('Bouldern ist am Dienstag nach Gym A.');
  return out.join(' ');
}

function weekControls(week) {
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
  return `<span class="field-label">Spiel am</span>
    <div class="seg" role="radiogroup" aria-label="Spieltag">${seg}</div>
    <div class="chips">${chip('stress', 'Stressige Woche')}${chip('boulderTue', 'Bouldern am Dienstag')}${chip('gymBFri', 'Gym B am Freitag')}</div>
    <p class="hint">${esc(weekHint(o))}</p>`;
}

function installBanner() {
  const s = st().settings;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  if (!ios || standalone || s.installHintDismissed) return '';
  return `<div class="banner"><p><strong>Als App installieren:</strong> In Safari unten auf das Teilen-Symbol tippen, dann „Zum Home-Bildschirm“.</p>
    <button class="close" data-act="dismissInstall">Ausblenden</button></div>`;
}

// ---------- Ansicht: Heute ----------

function viewToday() {
  const t = todayISO();
  const loc = P.locate(t, start());
  const s0 = start();
  const animate = !ui.arcAnimated;
  ui.arcAnimated = true;
  let html = `<p class="today-date">${esc(P.longDate(t))}</p>`;

  if (!loc) {
    const before = P.daysBetween(t, s0) > 0;
    if (before) {
      const n = P.daysBetween(t, s0);
      html += `<div class="arc ${animate ? 'animate' : ''}">${arcSvg(t)}
        <div class="arc-center"><div class="phase-name">Start in ${n} ${n === 1 ? 'Tag' : 'Tagen'}</div></div></div>
        <p class="arc-caption">Woche 1 beginnt am ${esc(P.longDate(s0))}</p>`;
      html += installBanner();
      html += `<section class="block"><h2>Woche 1 vorbereiten</h2>${weekControls(1)}
        <div class="btn-row"><a class="btn" href="#/tag/${s0}">Ersten Tag ansehen</a></div></section>`;
      return html;
    }
    const doneDays = Array.from({ length: 56 }, (_, i) => dayProgress(P.addDays(s0, i))).filter((p) => p && p.ratio >= 1).length;
    html += `<div class="arc">${arcSvg(t)}<div class="arc-center"><div class="phase-name">Plan geschafft</div></div></div>
      <p class="arc-caption">${doneDays} von 56 Tagen komplett abgehakt</p>
      <section class="block"><p>Die 8 Wochen sind vorbei. Im Plan siehst du alle Tage, in den Einstellungen kannst du ein neues Startdatum setzen.</p>
      <div class="btn-row"><a class="btn" href="#/plan">Zum Plan</a><a class="btn ghost" href="#/einstellungen">Einstellungen</a></div></section>`;
    return html;
  }

  const plan = planFor(t);
  const dayNo = P.daysBetween(s0, t) + 1;
  html += `<div class="arc ${animate ? 'animate' : ''}">${arcSvg(t)}
    <div class="arc-center">
      <div class="wk" aria-label="Woche ${plan.week} von 8">${plan.week}<small>/8</small></div>
      <div class="phase-name">${esc(plan.phase.name)}</div>
    </div></div>
    <p class="arc-caption">${esc(plan.phase.focus)}<span>Tag ${dayNo} von 56</span></p>`;
  html += installBanner();

  // offene Coach-Vorschläge für heute
  const pending = plan.sessions
    .flatMap((s) => s.exercises || [])
    .filter((ex) => st().suggestions[sugKey(plan.week, ex.id)]?.status === 'pending');
  if (pending.length) {
    html += `<div class="banner"><p><strong>${pending.length} ${pending.length === 1 ? 'Vorschlag' : 'Vorschläge'} vom Coach</strong> für heute warten auf deine Bestätigung.</p>
      <a class="open-btn" href="#/tag/${t}/gymA">Ansehen</a></div>`;
  }

  html += `<section class="block"><div class="row spread"><h2>Heute</h2><a class="open-btn" href="#/tag/${t}">Tag öffnen</a></div>
    ${progressHtml(t)}${checklistHtml(plan, { openLinks: true })}</section>`;

  html += `<section class="block"><h2>Diese Woche anpassen</h2>${weekControls(plan.week)}</section>`;
  return html;
}

// ---------- Ansicht: Plan ----------

function viewPlan() {
  const t = todayISO();
  const s0 = start();
  const curWeek = P.locate(t, s0)?.week;
  let html = `<h1>8 Wochen</h1><p class="muted" style="margin-top:4px">Start: ${esc(P.longDate(s0))}. Tippe auf eine Woche, um sie anzupassen.</p>`;
  html += `<div class="cal-head"><span></span>${P.WEEKDAYS_SHORT.map((d) => `<span>${d}</span>`).join('')}</div>`;
  for (const ph of P.PHASES) {
    const range = ph.weeks.length > 1 ? `Woche ${ph.weeks[0]}–${ph.weeks[ph.weeks.length - 1]}` : `Woche ${ph.weeks[0]}`;
    html += `<div class="cal-phase"><h2>${esc(ph.name)}</h2><span class="muted small">${range}</span></div>`;
    for (const w of ph.weeks) {
      html += `<div class="cal-week"><button class="cal-wk ${w === curWeek ? 'current' : ''}" data-act="weekSheet" data-week="${w}" aria-label="Woche ${w} anpassen">W${w}${ICON.gear}</button>`;
      for (let d = 0; d < 7; d++) {
        const date = P.dateOf(w, d, s0);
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
        const day = P.fromISO(date).getDate();
        html += `<a class="${cls}" href="#/tag/${date}" style="--p:${prog.ratio}" aria-label="${esc(P.longDate(date))}: ${esc(
          plan.sessions.map((s) => s.title).join(', '),
        )}, ${prog.n} von ${prog.total} erledigt">
          <span class="fill"></span><span class="d">${day}</span>${labels.map((l) => `<span class="s">${esc(l)}</span>`).join('')}</a>`;
      }
      html += `</div>`;
    }
  }
  html += `<div class="legend"><span><b>A</b>Gym A</span><span><b>B</b>Gym B</span><span><b>HB</b>Handball</span><span><b>Bo</b>Bouldern</span><span><b>Spiel</b></span><span><b>Ruhe</b>Ruhetag</span></div>`;
  html += `<dialog class="sheet" id="weekSheet" aria-labelledby="weekSheetTitle"></dialog>`;
  return html;
}

function openWeekSheet(week) {
  const dlg = document.getElementById('weekSheet');
  if (!dlg) return;
  const ph = P.phaseOf(week);
  dlg.innerHTML = `<div class="row spread"><h2 id="weekSheetTitle">Woche ${week}: ${esc(ph.name)}</h2>
    <button class="btn ghost small-btn" data-act="closeSheet">Fertig</button></div>
    <p class="muted small" style="margin-top:4px">${esc(P.longDate(P.dateOf(week, 0, start())))} bis ${esc(P.longDate(P.dateOf(week, 6, start())))}</p>
    ${weekControls(week)}`;
  if (!dlg.open) dlg.showModal();
  dlg.onclose = () => {
    ui.sheetWeek = null;
  };
  dlg.onclick = (e) => {
    if (e.target === dlg) dlg.close();
  };
}

// ---------- Ansicht: Tag ----------

function viewDay(date) {
  const plan = planFor(date);
  if (!plan) {
    return `<div class="empty"><h1>Kein Plan-Tag</h1><p class="muted" style="margin-top:8px">${esc(P.longDate(date))} liegt außerhalb der 8 Wochen.</p>
      <div class="btn-row" style="justify-content:center"><a class="btn" href="#/plan">Zum Plan</a></div></div>`;
  }
  const data = S.dayData(date);
  const prev = P.addDays(date, -1);
  const next = P.addDays(date, 1);
  const hasPrev = !!P.locate(prev, start());
  const hasNext = !!P.locate(next, start());
  let html = `<header class="day-head">
      <a class="icon-btn ${hasPrev ? '' : 'placeholder'}" href="#/tag/${prev}" aria-label="Vorheriger Tag">${ICON.left}</a>
      <div class="title"><h1>${esc(P.longDate(date))}</h1><p class="muted small">Woche ${plan.week}, ${esc(plan.phase.name)}</p></div>
      <a class="icon-btn ${hasNext ? '' : 'placeholder'}" href="#/tag/${next}" aria-label="Nächster Tag">${ICON.right}</a>
    </header>`;

  html += `<section class="block"><h2>Checkliste</h2>${progressHtml(date)}${checklistHtml(plan)}</section>`;

  for (const s of plan.sessions) html += sessionHtml(plan, s, data);

  html += notesHtml(date, data);
  html += diaryHtml(date, data);
  html += `<section class="block"><h2>Export</h2>
    <p class="muted small" style="margin-top:6px">Speichert den Tag als Markdown-Datei für Obsidian (mit Frontmatter, Checkliste, Gewichten, Coach und Tagebuch). Auf dem iPhone öffnet sich das Teilen-Menü: per AirDrop an den Mac schicken oder „In Dateien sichern“ und dann in den Vault legen.</p>
    <div class="btn-row"><button class="btn" data-act="exportMd" data-date="${date}">Für Obsidian exportieren</button>
    <button class="btn ghost" data-act="copyMd" data-date="${date}">Markdown kopieren</button></div></section>`;
  return html;
}

function sessionHtml(plan, s, data) {
  let html = `<section class="session" id="session-${s.id}"><div class="session-head"><h2>${esc(s.title)}</h2>${
    s.duration ? `<span class="muted small">${esc(s.duration)}</span>` : ''
  }</div>`;
  if (s.note) html += `<p class="session-meta">${esc(s.note)}</p>`;

  if (!s.exercises?.length) return html + '</section>';

  // Vorschläge vom Coach für diese Einheit
  const incoming = s.exercises
    .map((ex) => ({ ex, sg: st().suggestions[sugKey(plan.week, ex.id)] }))
    .filter((x) => x.sg && x.sg.status === 'pending');
  if (incoming.length) {
    html += `<div class="coach-box"><h3>Vorschläge vom Coach</h3>
      <p class="muted small">Aus deiner letzten Einheit berechnet. Erst nach deiner Bestätigung werden sie als Ziel eingetragen.</p>
      ${incoming
        .map(
          ({ ex, sg }) => `<div class="coach-item"><div class="row spread"><strong>${esc(ex.name)}</strong></div>
          ${changeHtml(sg.from, sg.kg)}
          <p class="coach-reason">${esc(sg.reason)}</p>
          <div class="btn-row"><button class="btn small-btn" data-act="acceptSug" data-key="${sugKey(plan.week, ex.id)}">Übernehmen</button>
          <button class="btn ghost small-btn" data-act="dismissSug" data-key="${sugKey(plan.week, ex.id)}">Verwerfen</button></div></div>`,
        )
        .join('')}
      ${incoming.length > 1 ? `<button class="btn wide" data-act="acceptAllIncoming" data-week="${plan.week}" data-session="${s.id}">Alle übernehmen</button>` : ''}
    </div>`;
  }

  for (const ex of s.exercises) html += exerciseHtml(plan, s, ex, data);

  if (s.type === 'gymA') html += coachHtml(plan, s, data);
  return html + '</section>';
}

function changeHtml(from, to) {
  if (from === to) return `<div class="coach-change">bleibt bei ${C.fmtKg(to)} kg</div>`;
  return `<div class="coach-change">${C.fmtKg(from)} kg<span class="arrow">→</span>${C.fmtKg(to)} kg</div>`;
}

function targetFor(plan, ex) {
  const sg = st().suggestions[sugKey(plan.week, ex.id)];
  if (sg && sg.status === 'accepted') return { kg: sg.kg, label: 'Ziel' };
  const last = S.lastWeight(ex.id, plan.date);
  if (last) return { kg: last, label: 'zuletzt' };
  return null;
}

function exerciseHtml(plan, s, ex, data) {
  const p = ex.p;
  if (!ex.track) {
    return `<div class="ex"><div class="ex-head"><h3>${esc(ex.name)}</h3><span class="muted small">${esc(p.text || '')}</span></div>
      <p class="small" style="margin-top:6px">${esc(ex.how)}</p></div>`;
  }
  const log = data.logs?.[ex.id] || { sets: [], clean: true };
  const parts = P.prescriptionParts(p);
  const target = ex.track === 'kg' ? targetFor(plan, ex) : null;
  const loadNum = p.load && /^\d+(,\d+)?\s*kg$/.test(p.load) ? p.load.replace(/\s*kg$/, '') : '';
  const kgPh = target ? C.fmtKg(target.kg) : loadNum;
  const repPh = p.reps ?? p.secs ?? '';
  const rpePh = p.rpe ?? '';
  const nSets = Math.max(p.sets || 1, log.sets.length);
  const key = `${plan.date}|${ex.id}`;
  const hasKg = ex.track === 'kg';
  const amountLabel = ex.track === 'time' ? 'Sek.' : 'Wdh.';

  let rows = `<div class="set ${hasKg ? '' : 'no-kg'}"><span></span>${hasKg ? `<span class="set-head">${esc(ex.kgHint || 'kg')}</span>` : ''}<span class="set-head">${amountLabel}</span><span class="set-head">RPE</span></div>`;
  for (let i = 0; i < nSets; i++) {
    const v = log.sets[i] || {};
    const input = (f, ph, mode, label) =>
      `<input data-act="set" data-date="${plan.date}" data-ex="${ex.id}" data-i="${i}" data-f="${f}" value="${esc(v[f] ?? '')}" placeholder="${esc(ph)}" inputmode="${mode}" enterkeyhint="next" autocomplete="off" aria-label="Satz ${i + 1}, ${label}">`;
    rows += `<div class="set ${hasKg ? '' : 'no-kg'}"><span class="set-n">${i + 1}</span>
      ${hasKg ? input('kg', kgPh, 'decimal', 'Gewicht in kg') : ''}
      ${input('reps', repPh, 'numeric', ex.track === 'time' ? 'Sekunden' : 'Wiederholungen')}
      ${input('rpe', rpePh, 'decimal', 'RPE')}</div>`;
  }

  return `<article class="ex" id="ex-${ex.id}">
    <div class="ex-head"><div><h3>${esc(ex.name)}${ex.optional ? ' <span class="muted small">(optional)</span>' : ''}</h3>
      <div class="pills">${parts.map((x) => `<span class="pill ${x.startsWith('RPE') ? 'rpe' : ''}">${esc(x)}</span>`).join('')}</div></div>
      ${target ? `<div class="ex-target">${C.fmtKg(target.kg)} kg<small>${target.label}</small></div>` : ''}
    </div>
    ${p.note ? `<p class="ex-note">${esc(p.note)}</p>` : ''}
    <details class="why" data-key="${esc(key)}" ${ui.openDetails.has(key) ? 'open' : ''}><summary>So geht's und warum</summary>
      <p>${esc(ex.how)}</p><p class="muted">${esc(ex.why)}</p></details>
    <div class="sets">${rows}</div>
    <div class="ex-actions">
      <button class="btn ghost small-btn" data-act="fillPlan" data-date="${plan.date}" data-ex="${ex.id}">Wie geplant</button>
      <button class="btn ghost small-btn" data-act="addSet" data-date="${plan.date}" data-ex="${ex.id}">Satz dazu</button>
      ${
        ex.progression
          ? `<button class="chip clean" aria-pressed="${log.clean !== false}" data-act="toggleClean" data-date="${plan.date}" data-ex="${ex.id}">Technik sauber</button>`
          : ''
      }
    </div>
  </article>`;
}

function coachHtml(plan, s, data) {
  const nextDate = P.nextSessionDate(plan.date, 'gymA', start(), st().weeks);
  const results = data.coach?.results || [];
  let html = `<div class="coach-box" id="coach"><h3>Coach</h3>`;
  if (!nextDate) {
    html += `<p class="muted small" style="margin-top:4px">Das ist die letzte Gym-A-Einheit im Plan. Es gibt keine nächste Woche mehr, für die der Coach rechnen kann.</p></div>`;
    return html;
  }
  html += `<p class="muted small" style="margin-top:4px">Prüft deine Gewichte und RPE-Werte nach den Plan-Regeln und schlägt die Gewichte für die nächste Gym-A-Einheit vor (${esc(
    P.longDate(nextDate),
  )}).</p>
    <div class="btn-row"><button class="btn signal wide" data-act="coach" data-date="${plan.date}">Training auswerten & nächste Woche planen</button></div>`;
  if (results.length) {
    const nextWeek = P.locate(nextDate, start()).week;
    html += results
      .map((r) => {
        const sg = st().suggestions[sugKey(nextWeek, r.exId)];
        let action = '';
        if (r.status !== 'none' && sg && sg.srcDate === plan.date) {
          if (sg.status === 'pending')
            action = `<div class="btn-row"><button class="btn small-btn" data-act="acceptSug" data-key="${sugKey(nextWeek, r.exId)}">Übernehmen</button>
              <button class="btn ghost small-btn" data-act="dismissSug" data-key="${sugKey(nextWeek, r.exId)}">Verwerfen</button></div>`;
          else action = `<p class="status-tag">${sg.status === 'accepted' ? 'Übernommen' : 'Verworfen'}</p>`;
        }
        const change = r.status === 'none' ? '' : changeHtml(r.from, r.to);
        return `<div class="coach-item"><strong>${esc(r.name)}</strong>${change}<p class="coach-reason">${esc(r.reason)}</p>${action}</div>`;
      })
      .join('');
    const pendingCount = results.filter((r) => st().suggestions[sugKey(nextWeek, r.exId)]?.status === 'pending' && st().suggestions[sugKey(nextWeek, r.exId)]?.srcDate === plan.date).length;
    if (pendingCount > 1)
      html += `<button class="btn wide" data-act="acceptAllFrom" data-date="${plan.date}" data-week="${nextWeek}">Alle übernehmen</button>`;
  }
  return html + '</div>';
}

function notesHtml(date, data) {
  return `<section class="block"><h2>Trainings-Notizen</h2>
    <textarea class="input" data-act="notes" data-date="${date}" placeholder="Wie lief das Training? Was war schwer, was leicht?" aria-label="Trainings-Notizen">${esc(data.notes || '')}</textarea></section>`;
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
    <span class="field-label">Stimmung (1 = sehr schlecht, 5 = sehr gut)</span>${scale(date, 'mood', five, d.mood)}
    <span class="field-label">Schlafqualität (1 bis 5)</span>${scale(date, 'sleepQ', five, d.sleepQ)}
    <div class="two-col">
      <label><span class="field-label">Schlaf in Stunden</span><input class="input" inputmode="decimal" data-act="diaryInput" data-date="${date}" data-key="sleepH" value="${esc(d.sleepH ?? '')}" placeholder="z. B. 8,5"></label>
      <label><span class="field-label">Gewicht in kg</span><input class="input" inputmode="decimal" data-act="diaryInput" data-date="${date}" data-key="weight" value="${esc(d.weight ?? '')}" placeholder="optional"></label>
    </div>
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
    <span class="field-label">Schmerz-Check</span>
    <div class="pain-row"><span>Knie</span>${scale(date, 'knee', pain, d.knee, 'three')}</div>
    <div class="pain-row"><span>Ferse</span>${scale(date, 'heel', pain, d.heel, 'three')}</div>
    <div class="pain-row"><span>Schulter</span>${scale(date, 'shoulder', pain, d.shoulder, 'three')}</div>
    ${
      anyPain
        ? `<div class="warn-box"><strong>Achtung:</strong> Bei Schmerz in Knie, Ferse oder Wurfschulter Sprünge reduzieren und mit Trainer oder Arzt sprechen. Muskelkater ist normal, Schmerz in Gelenken oder Sehnen nicht.</div>`
        : ''
    }
    <span class="field-label">Tagebuch</span>
    <textarea class="input" data-act="diaryInput" data-date="${date}" data-key="text" placeholder="Wie geht's dir heute?" aria-label="Tagebuch">${esc(d.text || '')}</textarea>
  </section>`;
}

// ---------- Ansicht: Einstellungen ----------

function viewSettings() {
  const s = st().settings;
  const themeSeg = [
    ['system', 'System'],
    ['light', 'Hell'],
    ['dark', 'Dunkel'],
  ]
    .map(([v, l]) => `<button role="radio" aria-checked="${(s.theme || 'system') === v}" data-act="theme" data-val="${v}">${l}</button>`)
    .join('');
  return `<h1>Einstellungen</h1>
  <section class="block">
    <div class="setting"><h2>Startdatum</h2>
      <p class="muted small" style="margin-top:4px">An diesem Tag beginnt Woche 1. Am besten ein Montag.</p>
      <input class="input" type="date" data-act="start" value="${esc(s.start)}" style="margin-top:10px" aria-label="Startdatum">
    </div>
    <div class="setting"><h2>Darstellung</h2><div class="seg" role="radiogroup" aria-label="Darstellung" style="margin-top:10px">${themeSeg}</div></div>
    <div class="setting"><h2>Deine Daten</h2>
      <p class="muted small" style="margin-top:4px">Alles wird nur auf diesem Gerät gespeichert. Speichere ab und zu ein Backup, zum Beispiel in iCloud Drive, damit nichts verloren geht.</p>
      <div class="btn-row"><button class="btn" data-act="backup">Backup speichern</button>
      <button class="btn ghost" data-act="restore">Backup laden</button>
      <input type="file" id="restoreFile" accept="application/json,.json" hidden></div>
      <div class="btn-row"><button class="btn danger" data-act="reset">${ui.confirmReset ? 'Wirklich alles löschen? Nochmal tippen' : 'Alle Daten löschen'}</button></div>
    </div>
    <div class="setting"><h2>Auf dem iPhone installieren</h2>
      <ol class="steps"><li>Diese Seite in <strong>Safari</strong> öffnen.</li><li>Unten auf das <strong>Teilen-Symbol</strong> tippen.</li><li><strong>Zum Home-Bildschirm</strong> wählen und bestätigen.</li></ol>
      <p class="muted small" style="margin-top:8px">Danach startet der Plan wie eine App und funktioniert auch ohne Internet im Gym.</p>
    </div>
    <div class="setting"><h2>So rechnet der Coach</h2>
      <p class="small" style="margin-top:6px">Nach Gym A prüft der Coach jede Übung mit Gewicht nach der Regel aus deinem Plan:</p>
      <ol class="steps small">
        <li>Alle Sätze mit den geplanten Wiederholungen geschafft, RPE nicht höher als geplant, Technik sauber: mehr Gewicht. Trap-Bar und Hip Thrust +2,5 kg, bei viel Reserve (RPE mindestens 1 unter Plan) +5 kg. Kurzhantel-Übungen in kleineren Schritten.</li>
        <li>Ein Satz nicht geschafft, RPE zu hoch, Technik unsauber oder etwas zieht: Das Gewicht bleibt gleich.</li>
        <li>Ändert sich das Schema (z. B. 3 × 6 auf 4 × 4), rechnet der Coach aus deinem besten Satz das passende Gewicht um. In Woche 8 wird es dadurch bewusst leichter.</li>
      </ol>
      <p class="muted small" style="margin-top:8px">Die Vorschläge werden erst nach deiner Bestätigung als Ziel eingetragen. Sprünge und Medizinballwürfe haben feste Vorgaben aus dem Plan.</p>
    </div>
    <div class="setting"><h2>Über die App</h2>
      <p class="muted small" style="margin-top:4px">Version 1.0. Inhalt: Trainingsplan Handball, Sprung- und Wurfkraft, 8 Wochen. Bei Schmerzen gilt immer: Trainer oder Arzt fragen.</p>
    </div>
  </section>`;
}

// ---------- Export ----------

function markdownFor(date) {
  const plan = planFor(date);
  const data = S.dayData(date);
  const incoming = plan.sessions
    .flatMap((s) => s.exercises || [])
    .map((ex) => st().suggestions[sugKey(plan.week, ex.id)] && { ...st().suggestions[sugKey(plan.week, ex.id)], exId: ex.id })
    .filter(Boolean);
  return dayMarkdown(plan, data, incoming);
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

function setLogValue(date, exId, i, field, value) {
  S.update(
    (s) => {
      const d = S.ensureDay(s, date);
      const log = (d.logs[exId] ||= { sets: [], clean: true });
      while (log.sets.length <= i) log.sets.push({});
      log.sets[i][field] = value.trim();
    },
    { quiet: true, debounce: true },
  );
}

function fillPlan(date, exId) {
  const plan = planFor(date);
  const ex = plan.sessions.flatMap((s) => s.exercises || []).find((e) => e.id === exId);
  if (!ex) return;
  const target = ex.track === 'kg' ? targetFor(plan, ex) : null;
  const loadNum = ex.p.load && /^\d+(,\d+)?\s*kg$/.test(ex.p.load) ? ex.p.load.replace(/\s*kg$/, '') : '';
  const kg = target ? C.fmtKg(target.kg) : loadNum;
  S.update((s) => {
    const d = S.ensureDay(s, date);
    const log = (d.logs[exId] ||= { sets: [], clean: true });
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
  toast(!kg && ex.track === 'kg' ? 'Trag beim ersten Mal dein Gewicht selbst ein, dazu den RPE.' : 'Trag noch deinen RPE ein.');
}

function runCoach(date) {
  const plan = planFor(date);
  const session = plan.sessions.find((s) => s.type === 'gymA');
  const nextDate = P.nextSessionDate(date, 'gymA', start(), st().weeks);
  if (!session || !nextDate) return;
  S.saveNow();
  const data = S.dayData(date);
  const results = C.evaluateSession(session, plan.week, data.logs);
  const nextWeek = P.locate(nextDate, start()).week;
  S.update((s) => {
    const d = S.ensureDay(s, date);
    d.coach = { at: new Date().toISOString(), nextDate, results };
    for (const r of results) {
      if (r.status === 'none') continue;
      s.suggestions[sugKey(nextWeek, r.exId)] = {
        exId: r.exId,
        kg: r.to,
        from: r.from,
        reason: r.reason,
        status: 'pending',
        srcDate: date,
      };
    }
  });
  const n = results.filter((r) => r.status !== 'none').length;
  toast(n ? `${n} ${n === 1 ? 'Vorschlag' : 'Vorschläge'} für ${P.longDate(nextDate)}` : 'Keine Gewichte zum Auswerten eingetragen');
  requestAnimationFrame(() => document.getElementById('coach')?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
}

function setSuggestion(key, status) {
  S.update((s) => {
    if (s.suggestions[key]) s.suggestions[key].status = status;
  });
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
      ui.sheetWeek = Number(week);
      openWeekSheet(ui.sheetWeek);
      break;
    case 'closeSheet':
      document.getElementById('weekSheet')?.close();
      ui.sheetWeek = null;
      break;
    case 'fillPlan':
      fillPlan(date, ex);
      break;
    case 'addSet':
      S.update((s) => {
        const d = S.ensureDay(s, date);
        const log = (d.logs[ex] ||= { sets: [], clean: true });
        const plan = planFor(date);
        const exDef = plan.sessions.flatMap((x) => x.exercises || []).find((x) => x.id === ex);
        while (log.sets.length < (exDef?.p.sets || 0)) log.sets.push({});
        log.sets.push({});
      });
      break;
    case 'toggleClean':
      S.update((s) => {
        const d = S.ensureDay(s, date);
        const log = (d.logs[ex] ||= { sets: [], clean: true });
        log.clean = log.clean === false;
      });
      break;
    case 'coach':
      runCoach(date);
      break;
    case 'acceptSug':
      setSuggestion(key, 'accepted');
      toast('Als Ziel eingetragen');
      break;
    case 'dismissSug':
      setSuggestion(key, 'dismissed');
      break;
    case 'acceptAllIncoming': {
      const plan = P.dayPlan(P.dateOf(Number(week), 0, start()), start(), st().weeks);
      S.update((s) => {
        for (const [k, sg] of Object.entries(s.suggestions)) if (k.startsWith(`${week}|`) && sg.status === 'pending') sg.status = 'accepted';
      });
      void plan;
      toast('Alle als Ziel eingetragen');
      break;
    }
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
    case 'exportMd': {
      S.saveNow();
      const res = await shareOrDownload(dayFilename(date), markdownFor(date), 'text/markdown');
      if (res === 'downloaded') toast('Datei gespeichert');
      break;
    }
    case 'copyMd':
      S.saveNow();
      toast((await copyText(markdownFor(date))) ? 'Markdown kopiert' : 'Kopieren hat nicht geklappt');
      break;
    case 'theme':
      S.update((s) => (s.settings.theme = val));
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
      S.update((s) => (s.settings.installHintDismissed = true));
      break;
    case 'reload':
      window.__swWaiting?.postMessage('skipWaiting');
      break;
  }
});

document.addEventListener('input', (e) => {
  const el = e.target;
  const act = el.dataset?.act;
  if (!act) return;
  const { date, key } = el.dataset;
  if (act === 'set') setLogValue(date, el.dataset.ex, Number(el.dataset.i), el.dataset.f, el.value);
  else if (act === 'notes')
    S.update((s) => (S.ensureDay(s, date).notes = el.value), { quiet: true, debounce: true });
  else if (act === 'diaryInput')
    S.update((s) => (S.ensureDay(s, date).diary[key] = el.value), { quiet: true, debounce: true });
});

document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset?.act === 'start' && /^\d{4}-\d{2}-\d{2}$/.test(el.value)) {
    S.update((s) => (s.settings.start = el.value), { quiet: true });
    toast(`Woche 1 startet am ${P.longDate(el.value)}`);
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

// Eingaben sichern, bevor die App in den Hintergrund geht
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') S.saveNow();
  else if (parseRoute().name === 'heute') render();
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
          bar.innerHTML = '<button class="btn signal small-btn" data-act="reload">Neue Version: jetzt laden</button>';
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

// Browser bitten, die Daten nicht automatisch zu löschen
navigator.storage?.persist?.().catch(() => {});

applyTheme();
render({ keepScroll: false });
