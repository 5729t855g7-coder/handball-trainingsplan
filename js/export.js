// Markdown-Export eines Tages für Obsidian (mit YAML-Frontmatter)

import { longDate, prescriptionParts } from './plan.js';
import { fmtKg } from './coach.js';
import { groupBySlot } from './tagesablauf.js';

const MOOD = ['', 'sehr schlecht', 'schlecht', 'okay', 'gut', 'sehr gut'];
const PAIN = { ok: 'ok', leicht: 'leicht', schmerz: 'Schmerz' };
const SORE = { keiner: 'keiner', leicht: 'leicht', mittel: 'mittel', stark: 'stark' };

const yaml = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const cell = (v) => (v === undefined || v === null || v === '' ? '–' : String(v).replace(/\|/g, '/'));

export function dayFilename(date) {
  return `${date} Training.md`;
}

// extra = { weight, protein }
export function dayMarkdown(plan, data, incoming = [], extra = {}) {
  const done = data.done || {};
  const lines = [];
  const sessions = plan.sessions.filter((s) => s.type !== 'rest' && s.type !== 'free');
  const doneCount = plan.checklist.filter((i) => done[i.id]).length;

  lines.push('---');
  lines.push(`date: ${plan.date}`);
  lines.push(`plan: ${yaml(plan.ctx?.plan?.name || '')}`);
  lines.push(`woche: ${plan.week}`);
  lines.push(`phase: ${yaml(plan.phase.name)}`);
  lines.push('einheiten:');
  if (sessions.length) sessions.forEach((s) => lines.push(`  - ${yaml(s.title)}`));
  else lines.push(`  - ${yaml('Ruhetag')}`);
  lines.push(`erledigt: "${doneCount}/${plan.checklist.length}"`);
  if (data.diary?.mood) lines.push(`stimmung: ${data.diary.mood}`);
  if (data.diary?.sleepQ) lines.push(`schlafqualitaet: ${data.diary.sleepQ}`);
  if (data.diary?.sleepH) lines.push(`schlafstunden: ${String(data.diary.sleepH).replace(',', '.')}`);
  if (extra.weight) lines.push(`gewicht: ${String(extra.weight).replace(',', '.')}`);
  if (extra.protein) lines.push(`protein: ${extra.protein}`);
  lines.push('tags:');
  lines.push('  - handball');
  lines.push('  - training');
  lines.push('---');
  lines.push('');
  lines.push(`# ${longDate(plan.date)}: ${plan.ctx?.plan?.name ? plan.ctx.plan.name + ', ' : ''}Woche ${plan.week}, ${plan.phase.name}`);
  lines.push('');

  lines.push('## Tagesablauf');
  lines.push('');
  const g = data.protein?.g || {};
  for (const group of groupBySlot(plan.timeline)) {
    lines.push(`### ${group.label}`);
    lines.push('');
    for (const i of group.items) {
      const grams = i.kind === 'food' && (g[i.id] ?? i.protein) ? `, ${g[i.id] ?? i.protein} g Protein` : '';
      const sub = i.sub ? ` (${i.sub}${grams})` : grams ? ` (${grams.slice(2)})` : '';
      lines.push(`- [${done[i.id] ? 'x' : ' '}] ${i.timeText ? i.timeText + ' ' : ''}${i.label}${sub}${i.optional ? ', optional' : ''}`);
    }
    lines.push('');
  }
  if (extra.protein || extra.weight) {
    lines.push('## Ernährung');
    lines.push('');
    if (extra.protein) lines.push(`- Protein: ${extra.protein} g (Ziel 110–150 g)`);
    if (extra.weight) lines.push(`- Gewicht: ${extra.weight} kg`);
    lines.push('');
  }

  for (const s of plan.sessions) {
    lines.push(`## ${s.title}`);
    lines.push('');
    const meta = [s.duration, s.note].filter(Boolean).join('. ');
    if (meta) {
      lines.push(meta);
      lines.push('');
    }
    for (const ex of s.exercises || []) {
      const parts = prescriptionParts(ex.p);
      lines.push(`### ${ex.name}${parts.length ? ` (${parts.join(', ')})` : ''}`);
      lines.push('');
      if (ex.p.note) {
        lines.push(`> ${ex.p.note}`);
        lines.push('');
      }
      const log = data.logs?.[ex.id];
      const sets = (log?.sets || []).filter((x) => x.kg || x.reps || x.rpe);
      if (ex.track && sets.length) {
        const amount = ex.track === 'time' ? 'Sek.' : 'Wdh.';
        if (ex.track === 'kg') {
          lines.push(`| Satz | kg | ${amount} | RPE |`);
          lines.push('|---|---|---|---|');
          sets.forEach((x, n) => lines.push(`| ${n + 1} | ${cell(x.kg)} | ${cell(x.reps)} | ${cell(x.rpe)} |`));
        } else {
          lines.push(`| Satz | ${amount} | RPE |`);
          lines.push('|---|---|---|');
          sets.forEach((x, n) => lines.push(`| ${n + 1} | ${cell(x.reps)} | ${cell(x.rpe)} |`));
        }
        if (log.clean === false) lines.push('', 'Technik unsauber oder etwas hat gezogen.');
        lines.push('');
      } else if (ex.track) {
        lines.push('Nichts eingetragen.');
        lines.push('');
      }
    }
  }

  const coach = data.coach?.results || [];
  if (coach.length || incoming.length) {
    lines.push('## Coach');
    lines.push('');
    if (incoming.length) {
      lines.push('Zielgewichte für heute:');
      lines.push('');
      for (const sg of incoming) {
        const state = sg.status === 'accepted' ? 'übernommen' : sg.status === 'dismissed' ? 'verworfen' : 'offen';
        lines.push(`- ${sg.name || sg.exId}: ${fmtKg(sg.kg)} kg (${state})`);
      }
      lines.push('');
    }
    if (coach.length) {
      lines.push('Auswertung für die nächste Woche:');
      lines.push('');
      for (const r of coach) {
        const change = r.status === 'none' ? '' : r.from === r.to ? `bleibt bei ${fmtKg(r.to)} kg. ` : `${fmtKg(r.from)} → ${fmtKg(r.to)} kg. `;
        lines.push(`- **${r.name}:** ${change}${r.reason}`);
      }
      lines.push('');
    }
  }

  if (data.notes?.trim()) {
    lines.push('## Trainings-Notizen');
    lines.push('');
    lines.push(data.notes.trim());
    lines.push('');
  }

  const d = data.diary || {};
  const diaryLines = [];
  if (d.mood) diaryLines.push(`- Stimmung: ${d.mood}/5 (${MOOD[d.mood]})`);
  if (d.sleepQ || d.sleepH)
    diaryLines.push(`- Schlaf: ${[d.sleepQ ? `Qualität ${d.sleepQ}/5` : '', d.sleepH ? `${d.sleepH} h` : ''].filter(Boolean).join(', ')}`);
  if (d.soreness) diaryLines.push(`- Muskelkater: ${SORE[d.soreness]}`);
  const pains = [
    ['Knie', d.knee],
    ['Ferse', d.heel],
    ['Schulter', d.shoulder],
  ].filter(([, v]) => v);
  if (pains.length) diaryLines.push(`- Schmerz-Check: ${pains.map(([k, v]) => `${k} ${PAIN[v]}`).join(', ')}`);
  if (diaryLines.length || d.text?.trim()) {
    lines.push('## Tagebuch');
    lines.push('');
    lines.push(...diaryLines);
    if (d.text?.trim()) {
      if (diaryLines.length) lines.push('');
      lines.push(d.text.trim());
    }
    lines.push('');
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}
