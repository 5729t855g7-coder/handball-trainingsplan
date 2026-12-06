// Eingebaute Pläne im Format "handball-plan@1".
// Dasselbe Format nutzt Claude, wenn es dir ein neues Ziel schreibt (siehe PLAN-FORMAT.md).

const AUFWAERMEN_A = {
  id: 'ga-warm',
  name: 'Aufwärmen',
  erfassen: 'keine',
  wie: '3 min Seilspringen oder Rad, Hüfte und Sprunggelenke mobilisieren, 2 × 10 Kniebeugen ohne Gewicht, 2 × 5 lockere Strecksprünge.',
  warum: 'Gelenke und Sehnen vorbereiten.',
  vorgaben: { '1-16': { text: '10 min' } },
};

const AUFWAERMEN_B = {
  id: 'gb-warm',
  name: 'Aufwärmen',
  erfassen: 'keine',
  wie: 'Sprung-ABC, Skippings, Armkreisen, 2 Steigerungsläufe.',
  warum: 'Bereit machen für maximale Bewegungen.',
  vorgaben: { '1-16': { text: '8 min' } },
};

const ex = (o) => o;

// Prehab ist in beiden Plänen gleich
const PREHAB = {
  titel: 'Schulterschutz (Prehab)',
  dauer: '15 min',
  hinweis: 'Nach dem Training. Kein Oberkörpertraining, sondern Schutz für den Wurfarm.',
  uebungen: [
    ex({ id: 'pr-er', name: 'Außenrotation mit Theraband', erfassen: 'kg', einheit: 'kg oder Bandstärke', wie: 'Ellbogen am Körper, Unterarm nach außen drehen.', warum: 'Stärkt die kleinen Muskeln hinten an der Schulter, die den Wurfarm schützen.', vorgaben: { '1-16': { saetze: 2, wdh: 15, seite: 'pro Seite' } } }),
    ex({ id: 'pr-ytw', name: 'Y-T-W in Bauchlage', erfassen: 'kg', einheit: 'kg (meist ohne)', wie: 'Arme in Y-, T- und W-Form anheben.', warum: 'Stabilisiert das Schulterblatt. Bouldern zieht die Schultern nach vorn.', vorgaben: { '1-16': { saetze: 2, wdh: 8, seite: 'je Form' } } }),
    ex({ id: 'pr-cph', name: 'Copenhagen Plank', erfassen: 'zeit', wie: 'Seitstütz, oberes Bein auf einer Bank.', warum: 'Schützt die Leiste, die im Handball oft Probleme macht.', vorgaben: { '1-16': { saetze: 2, sek: 20, seite: 'pro Seite' } } }),
    ex({ id: 'pr-balance', name: 'Einbeinstand auf weichem Untergrund', erfassen: 'zeit', wie: 'Auf Kissen oder Matte.', warum: 'Außen landen oft auf einem Bein.', vorgaben: { '1-16': { saetze: 2, sek: 30, seite: 'pro Bein' } } }),
    ex({ id: 'pr-sleeper', name: 'Sleeper Stretch', erfassen: 'zeit', wie: 'Auf der Wurfarm-Seite liegen, Unterarm sanft Richtung Boden drücken.', warum: 'Hält die Wurfschulter beweglich.', vorgaben: { '1-16': { saetze: 2, sek: 30 } } }),
  ],
};

const PREHAB_KURZ = {
  titel: 'Schulterschutz kurz (optional)',
  dauer: '5 min',
  hinweis: 'Übung 1 und 2, wenn Zeit ist.',
  optional: true,
  uebungen: PREHAB.uebungen.slice(0, 2),
};

// ---------- Ziel 1: die 8 Wochen ----------

export const TOPFORM_8 = {
  format: 'handball-plan@1',
  name: 'Topform Sprung- und Wurfkraft',
  ziel: 'In 8 Wochen messbar höher springen, härter werfen und an Beinen und Po kräftiger werden. Topform am Ende von Woche 8.',
  wochen: 8,
  phasen: [
    { name: 'Grundlage', fokus: 'Technik und Landen', wochen: [1, 2] },
    { name: 'Kraft', fokus: 'Jede Woche etwas schwerer', wochen: [3, 4, 5] },
    { name: 'Power', fokus: 'Kraft in Tempo umsetzen', wochen: [6, 7] },
    { name: 'Zuspitzen', fokus: 'Weniger Umfang, Topform', wochen: [8] },
  ],
  einheiten: {
    gymA: {
      titel: 'Gym A: Kraft und Sprung',
      dauer: '60–75 min',
      hinweis: 'Sprünge immer zuerst, mit frischen Beinen.',
      uebungen: [
        AUFWAERMEN_A,
        ex({ id: 'ga-boxjump', name: 'Box Jumps', erfassen: 'wdh', wie: 'Auf einen Kasten springen (Kniehöhe reicht), weich landen, runtersteigen statt runterspringen.', warum: 'Absprung explosiv machen, sauber landen lernen.', vorgaben: { '1-2': { saetze: 3, wdh: 3, pause: '90 s' }, 8: { saetze: 2, wdh: 3, pause: '90 s' } } }),
        ex({ id: 'ga-drop', name: 'Drop Jumps', erfassen: 'wdh', wie: 'Vom Kasten nach vorn heruntersteigen, landen und sofort so hoch wie möglich abspringen. Bodenkontakt so kurz wie bei einem Flummi.', warum: 'Trainiert den schnellen Absprung, wie beim Sprungwurf nach dem Anlauf.', vorgaben: { '3-5': { saetze: 4, wdh: 3, pause: '90 s', last: '30 cm' }, '6-7': { saetze: 3, wdh: 3, pause: '90 s', last: '40 cm' } } }),
        ex({ id: 'ga-hurdle', name: 'Hürdensprünge', erfassen: 'wdh', wie: 'Mehrere niedrige Hürden hintereinander, beidbeinig mit kurzem Bodenkontakt überspringen.', warum: 'Mehrere schnelle Absprünge hintereinander, wie im Spiel.', vorgaben: { '6-7': { saetze: 3, wdh: 4, pause: '90 s' } } }),
        ex({
          id: 'ga-trapbar',
          name: 'Trap-Bar-Kreuzheben',
          erfassen: 'kg',
          steigerung: [2.5, 5],
          wie: 'Ohne Trap Bar: Kniebeuge. Beim ersten Mal die Technik von einem Trainer im Studio zeigen lassen.',
          warum: 'Hauptübung: baut die meiste Kraft für den Absprung auf.',
          vorgaben: {
            '1-2': { saetze: 3, wdh: 6, rpe: 7, pause: '2–3 min' },
            '3-5': { saetze: 4, wdh: 4, rpe: 8, pause: '2–3 min', hinweis: 'Jede Woche +2,5–5 kg, wenn alle Sätze sauber klappen.' },
            '6-7': { saetze: 3, wdh: 3, rpe: 8, pause: '2–3 min', hinweis: 'Direkt nach jedem Satz 3 Box Jumps: Die schwere Übung macht die Muskeln kurz „wach“.' },
            8: { saetze: 2, wdh: 3, rpe: 7, pause: '2–3 min', hinweis: 'Leichte Woche: lieber etwas zu leicht als zu schwer.' },
          },
        }),
        ex({
          id: 'ga-bss',
          name: 'Bulgarian Split Squat',
          erfassen: 'kg',
          einheit: 'kg pro Hand',
          steigerung: [1, 2],
          wie: 'Hinterer Fuß auf der Bank, vorderes Knie über dem Fuß.',
          warum: 'Außen springen einbeinig ab, also braucht jedes Bein für sich Kraft.',
          vorgaben: {
            '1-2': { saetze: 3, wdh: 10, seite: 'pro Bein', rpe: 7, pause: '90 s' },
            '3-5': { saetze: 3, wdh: 8, seite: 'pro Bein', rpe: 8, pause: '90 s', hinweis: 'Schwerer als in Woche 1–2.' },
            '6-7': { saetze: 3, wdh: 6, seite: 'pro Bein', rpe: 8, pause: '90 s', hinweis: 'Explosiv hochdrücken.' },
            8: { saetze: 2, wdh: 6, seite: 'pro Bein', rpe: 7, pause: '90 s' },
          },
        }),
        ex({
          id: 'ga-hipthrust',
          name: 'Hip Thrust',
          erfassen: 'kg',
          steigerung: [2.5, 5],
          wie: 'Schultern auf der Bank, Stange über der Hüfte, Hüfte strecken bis Oberkörper und Oberschenkel eine Linie bilden.',
          warum: 'Die Hüftstreckung ist der Motor für Sprung und Antritt.',
          vorgaben: {
            '1-2': { saetze: 3, wdh: 10, rpe: 7, pause: '90 s' },
            '3-5': { saetze: 3, wdh: 8, rpe: 8, pause: '90 s', hinweis: 'Schwerer als in Woche 1–2.' },
            '6-7': { saetze: 3, wdh: 6, rpe: 8, pause: '90 s', hinweis: 'Explosiv hochdrücken.' },
            8: { saetze: 2, wdh: 6, rpe: 7, pause: '90 s' },
          },
        }),
        ex({ id: 'ga-nordic', name: 'Nordic Hamstring Curls', erfassen: 'wdh', wie: 'Partner oder Gerät hält die Füße, langsam nach vorn ablassen.', warum: 'Schützt die Oberschenkelrückseite vor Zerrungen.', vorgaben: { '1-2': { saetze: 2, wdh: 4, pause: '2 min' }, '3-7': { saetze: 3, wdh: 5, pause: '2 min' } } }),
        ex({ id: 'ga-calf', name: 'Wadenheben einbeinig', erfassen: 'kg', einheit: 'kg Kurzhantel', steigerung: [1, 2], wie: 'An einer Stufe, mit Kurzhantel, ganz runter und ganz hoch.', warum: 'Wade und Achillessehne liefern den letzten Schub beim Absprung.', vorgaben: { '1-8': { saetze: 3, wdh: 12, seite: 'pro Bein', pause: '60 s' } } }),
        ex({ id: 'ga-pallof', name: 'Pallof Press', erfassen: 'kg', steigerung: [1.25, 2.5], wie: 'Seitlich zum Kabelzug oder Band stehen, Arme gerade nach vorn drücken, nicht mitdrehen.', warum: 'Ein stabiler Rumpf leitet die Kraft der Beine in den Wurf.', vorgaben: { '1-8': { saetze: 3, wdh: 10, seite: 'pro Seite', pause: '60 s' } } }),
      ],
    },
    gymB: {
      titel: 'Gym B: Explosiv und Wurf',
      dauer: '30–40 min',
      hinweis: 'Vor dem Handballtraining. Jede Wiederholung mit voller Kraft, werden die Sprünge langsamer, ist die Übung beendet.',
      uebungen: [
        AUFWAERMEN_B,
        ex({ id: 'gb-jumpthrow', name: 'Sprungwurf-Absprung', erfassen: 'wdh', wie: '3 Anlaufschritte, einbeinig maximal hoch abspringen, Wurfarm nach oben (ohne Ball).', warum: 'Genau deine Bewegung als Außen, voller Fokus auf Höhe.', vorgaben: { '1-7': { saetze: 4, wdh: 3, pause: '60 s' }, 8: { saetze: 2, wdh: 3, pause: '60 s' } } }),
        ex({ id: 'gb-skater', name: 'Skater-Sprünge', erfassen: 'wdh', wie: 'Seitlich von Bein zu Bein springen, Landung kurz halten.', warum: 'Seitliche Kraft für Richtungswechsel und Antritt.', vorgaben: { '1-7': { saetze: 3, wdh: 5, seite: 'pro Seite', pause: '60 s' }, 8: { saetze: 2, wdh: 5, seite: 'pro Seite', pause: '60 s' } } }),
        ex({
          id: 'gb-rot',
          name: 'Medizinball-Rotationswurf',
          erfassen: 'kg',
          einheit: 'kg Ball',
          wie: 'Seitlich zur Wand stehen, Wurf aus der Hüftdrehung.',
          warum: 'Wurfkraft entsteht in der Drehung von Hüfte und Rumpf.',
          vorgaben: {
            '1-2': { saetze: 4, wdh: 5, seite: 'pro Seite', pause: '60 s', last: '3 kg' },
            '3-5': { saetze: 4, wdh: 5, seite: 'pro Seite', pause: '60 s', last: '4 kg' },
            '6-7': { saetze: 4, wdh: 5, seite: 'pro Seite', pause: '60 s', last: '3 kg' },
            8: { saetze: 2, wdh: 5, seite: 'pro Seite', pause: '60 s', last: '3 kg' },
          },
        }),
        ex({ id: 'gb-overhead', name: 'Medizinball-Überkopfwurf', erfassen: 'kg', einheit: 'kg Ball', wie: 'Gegen die Wand, aus Schrittstellung, beidhändig.', warum: 'Die ganze Wurfkette vom Bein bis zur Hand in einer Bewegung.', vorgaben: { '1-7': { saetze: 3, wdh: 6, pause: '60 s', last: '2–3 kg' }, 8: { saetze: 2, wdh: 6, pause: '60 s', last: '2–3 kg' } } }),
        ex({ id: 'gb-chest', name: 'Medizinball-Brustpass', erfassen: 'kg', einheit: 'kg Ball', wie: 'Explosiv gegen die Wand stoßen.', warum: 'Bouldern trainiert Ziehen, der Wurf braucht auch Drücken.', vorgaben: { '1-7': { saetze: 3, wdh: 6, pause: '60 s', last: '3 kg' }, 8: { saetze: 2, wdh: 6, pause: '60 s', last: '3 kg' } } }),
        ex({ id: 'gb-sprint', name: 'Antritte über 10 m', erfassen: 'wdh', optional: true, wie: 'Aus verschiedenen Starts: Stand, seitlich, nach Rückwärtslaufen.', warum: 'Antritt (optional, wenn Zeit übrig ist).', vorgaben: { '1-7': { saetze: 5, wdh: 1, pause: '60–90 s' }, 8: { saetze: 3, wdh: 1, pause: '60–90 s' } } }),
      ],
    },
    prehab: PREHAB,
    prehabKurz: PREHAB_KURZ,
  },
};

// ---------- Grundplan: läuft immer, wenn kein Ziel aktiv ist ----------
// 4-Wochen-Welle: 3 Wochen steigern, 1 Woche leichter. Wiederholt sich endlos.

export const GRUNDPLAN = {
  format: 'handball-plan@1',
  name: 'Grundplan',
  ziel: 'Dranbleiben und weiter steigern, bis du ein neues Ziel startest.',
  wochen: 4,
  wiederholen: true,
  phasen: [
    { name: 'Aufbau', fokus: 'Jede Woche etwas schwerer', wochen: [1, 2, 3] },
    { name: 'Entlastung', fokus: 'Leichter, damit der Körper aufholt', wochen: [4] },
  ],
  einheiten: {
    gymA: {
      titel: 'Gym A: Kraft und Sprung',
      dauer: '60–75 min',
      hinweis: 'Sprünge immer zuerst, mit frischen Beinen.',
      uebungen: [
        AUFWAERMEN_A,
        ex({ ...TOPFORM_8.einheiten.gymA.uebungen.find((u) => u.id === 'ga-drop'), vorgaben: { '1-3': { saetze: 4, wdh: 3, pause: '90 s', last: '30–40 cm' } } }),
        ex({ ...TOPFORM_8.einheiten.gymA.uebungen.find((u) => u.id === 'ga-boxjump'), vorgaben: { 4: { saetze: 2, wdh: 3, pause: '90 s' } } }),
        ex({
          ...TOPFORM_8.einheiten.gymA.uebungen.find((u) => u.id === 'ga-trapbar'),
          vorgaben: {
            '1-3': { saetze: 4, wdh: 4, rpe: 8, pause: '2–3 min', hinweis: 'Jede Woche +2,5–5 kg, wenn alle Sätze sauber klappen.' },
            4: { saetze: 2, wdh: 3, rpe: 7, pause: '2–3 min', hinweis: 'Leichte Woche.' },
          },
        }),
        ex({ ...TOPFORM_8.einheiten.gymA.uebungen.find((u) => u.id === 'ga-bss'), vorgaben: { '1-3': { saetze: 3, wdh: 8, seite: 'pro Bein', rpe: 8, pause: '90 s' }, 4: { saetze: 2, wdh: 6, seite: 'pro Bein', rpe: 7, pause: '90 s' } } }),
        ex({ ...TOPFORM_8.einheiten.gymA.uebungen.find((u) => u.id === 'ga-hipthrust'), vorgaben: { '1-3': { saetze: 3, wdh: 8, rpe: 8, pause: '90 s' }, 4: { saetze: 2, wdh: 6, rpe: 7, pause: '90 s' } } }),
        ex({ ...TOPFORM_8.einheiten.gymA.uebungen.find((u) => u.id === 'ga-nordic'), vorgaben: { '1-3': { saetze: 3, wdh: 5, pause: '2 min' } } }),
        ex({ ...TOPFORM_8.einheiten.gymA.uebungen.find((u) => u.id === 'ga-calf'), vorgaben: { '1-4': { saetze: 3, wdh: 12, seite: 'pro Bein', pause: '60 s' } } }),
        ex({ ...TOPFORM_8.einheiten.gymA.uebungen.find((u) => u.id === 'ga-pallof'), vorgaben: { '1-4': { saetze: 3, wdh: 10, seite: 'pro Seite', pause: '60 s' } } }),
      ],
    },
    gymB: {
      ...TOPFORM_8.einheiten.gymB,
      uebungen: TOPFORM_8.einheiten.gymB.uebungen.map((u) => {
        if (u.id === 'gb-warm') return u;
        const voll = { ...u.vorgaben['1-7'] || u.vorgaben['3-5'] };
        if (u.id === 'gb-rot') voll.last = '4 kg';
        const leicht = { ...voll, saetze: Math.ceil(voll.saetze / 2) };
        if (u.id === 'gb-rot') leicht.last = '3 kg';
        return { ...u, vorgaben: { '1-3': voll, 4: leicht } };
      }),
    },
    prehab: PREHAB,
    prehabKurz: PREHAB_KURZ,
  },
};

export const BUILTIN = { 'topform-8': TOPFORM_8, grundplan: GRUNDPLAN };
