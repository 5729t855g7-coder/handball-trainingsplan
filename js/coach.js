// Coach: rechnet nach den Regeln aus dem Plan aus, mit welchem Gewicht die nächste Einheit startet.
//
// Regel aus dem Plan: Klappen alle Sätze sauber und mit der geplanten Reserve (RPE),
// gibt es nächste Woche +2,5–5 kg. Bricht die Technik ein oder zieht etwas, bleibt das Gewicht gleich.
//
// Ergänzung für Phasenwechsel (z. B. 3 × 6 → 4 × 4): Aus dem besten Satz wird geschätzt,
// wie viel du einmal schaffen würdest (e1RM), und daraus das Gewicht für das neue Schema berechnet.

export const DEFAULT_TARGET_RPE = 8;

export function parseNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

// Geschätztes Maximum: Gewicht × (1 + (Wdh. + Reserve) / 30), Reserve = 10 − RPE
export function e1rm(kg, reps, rpe) {
  const reserve = rpe ? Math.max(0, 10 - rpe) : 2;
  return kg * (1 + (reps + reserve) / 30);
}

export function weightFor(e1, reps, rpe) {
  const reserve = Math.max(0, 10 - (rpe || DEFAULT_TARGET_RPE));
  return e1 / (1 + (reps + reserve) / 30);
}

export function roundTo(x, step) {
  return Math.round(x / step) * step;
}

export function fmtKg(x) {
  if (x === null || x === undefined) return '';
  return (Math.round(x * 100) / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 });
}

// ex = Übung mit track und progression, p = Vorgabe heute, next = Vorgabe in der nächsten Einheit
// log = { sets: [{kg, reps, rpe}], clean: true }
export function evaluateExercise(ex, p, log, next) {
  const base = { exId: ex?.id, name: ex?.name || ex?.id };

  if (!ex || ex.track !== 'kg' || !ex.progression || !p) return null;
  if (!next) return { ...base, status: 'none', reason: 'In der nächsten Einheit gibt es diese Übung nicht.' };

  const sets = (log?.sets || [])
    .map((s) => ({ kg: parseNum(s.kg), reps: parseNum(s.reps), rpe: parseNum(s.rpe) }))
    .filter((s) => s.kg !== null && s.reps !== null);

  if (sets.length === 0) return { ...base, status: 'none', reason: 'Keine Sätze mit Gewicht und Wiederholungen eingetragen.' };

  const step = ex.progression.inc[0];
  const bigStep = ex.progression.inc[1];
  const targetRpe = p.rpe || DEFAULT_TARGET_RPE;
  const current = Math.max(...sets.map((s) => s.kg));
  const workSets = sets.filter((s) => s.kg === current);
  const schemeChanges = next.reps !== p.reps || (next.rpe || null) !== (p.rpe || null);
  const clean = log?.clean !== false;

  const missingRpe = workSets.some((s) => s.rpe === null);
  const allReps = workSets.length >= p.sets && workSets.slice(0, p.sets).every((s) => s.reps >= p.reps);
  const maxRpe = missingRpe ? null : Math.max(...workSets.map((s) => s.rpe));
  const reserveOk = maxRpe !== null && maxRpe <= targetRpe;

  let status;
  let to;
  let reason;

  if (!clean) {
    status = 'hold';
    to = current;
    reason = 'Technik unsauber oder etwas zieht: Das Gewicht bleibt gleich.';
  } else if (missingRpe) {
    status = 'hold';
    to = current;
    reason = 'Ohne RPE lässt sich die Reserve nicht beurteilen. Trag beim nächsten Mal den RPE ein, dann rechnet der Coach die Steigerung aus.';
  } else if (!allReps) {
    status = 'hold';
    to = current;
    reason = `Nicht alle ${p.sets} Sätze mit ${p.reps} Wiederholungen geschafft: Das Gewicht bleibt gleich.`;
  } else if (!reserveOk) {
    status = 'hold';
    to = current;
    reason = `Alle Sätze geschafft, aber schwerer als geplant (RPE ${fmtKg(maxRpe)} statt höchstens ${targetRpe}): Das Gewicht bleibt gleich.`;
  } else {
    status = 'up';
    const inc = maxRpe <= targetRpe - 1 ? bigStep : step;
    to = current + inc;
    reason =
      inc === bigStep
        ? `Alle Sätze sauber und mit viel Reserve (RPE höchstens ${fmtKg(maxRpe)}): +${fmtKg(inc)} kg.`
        : `Alle Sätze sauber und mit der geplanten Reserve: +${fmtKg(inc)} kg.`;
  }

  if (schemeChanges) {
    // Neues Wiederholungsschema: aus dem besten Satz umrechnen
    const best = Math.max(...workSets.map((s) => e1rm(s.kg, s.reps, s.rpe)));
    const converted = roundTo(weightFor(best, next.reps, next.rpe), step);
    const schema = `${next.sets} × ${next.reps}${next.rpe ? ', RPE ' + next.rpe : ''}`;
    if (status === 'up') {
      to = converted;
      reason = `Neues Schema nächste Woche (${schema}). Umgerechnet aus deinem besten Satz: ${fmtKg(converted)} kg.`;
    } else {
      to = Math.min(current, converted);
      reason += ` Nächste Woche gilt ein neues Schema (${schema}).`;
    }
    if (to < current && status === 'up') status = 'down';
  }

  return { ...base, status, from: current, to, reason, nextSets: next.sets, nextReps: next.reps, nextRpe: next.rpe || null };
}

// Wertet alle Übungen einer Einheit aus. nextSession = dieselbe Einheit in der nächsten Woche
// (kann aus einem anderen Plan stammen, z. B. Grundplan nach dem Ziel)
export function evaluateSession(session, logs, nextSession) {
  const results = [];
  for (const ex of session.exercises || []) {
    const next = nextSession?.exercises?.find((e) => e.id === ex.id)?.p || null;
    const r = evaluateExercise(ex, ex.p, logs?.[ex.id], next);
    if (r) results.push(r);
  }
  return results;
}
