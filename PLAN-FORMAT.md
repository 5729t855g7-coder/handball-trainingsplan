# Plan-Format `handball-plan@1`

So sieht ein Ziel (Trainingsblock) aus, das du in die App lädst. Am einfachsten lässt du es von Claude schreiben: In der App unter **Plan → Neues Ziel → Anfrage für Claude kopieren**. Die Anfrage enthält deinen Stand, deine letzten Gewichte und dieses Format.

## Aufbau

```json
{
  "format": "handball-plan@1",
  "name": "Saisonstart explosiv",
  "ziel": "In 6 Wochen bis zum Rückrundenstart maximal explosiv",
  "wochen": 6,
  "phasen": [
    { "name": "Kraft", "fokus": "Jede Woche etwas schwerer", "wochen": [1, 2, 3] },
    { "name": "Power", "fokus": "Kraft in Tempo umsetzen", "wochen": [4, 5] },
    { "name": "Peak", "fokus": "Frisch sein", "wochen": [6] }
  ],
  "einheiten": {
    "gymA": {
      "titel": "Gym A: Kraft und Sprung",
      "dauer": "60–75 min",
      "hinweis": "Sprünge immer zuerst.",
      "uebungen": [
        { "id": "ga-warm", "name": "Aufwärmen", "erfassen": "keine", "wie": "…", "warum": "…", "vorgaben": { "1-6": { "text": "10 min" } } },
        {
          "id": "ga-trapbar",
          "name": "Trap-Bar-Kreuzheben",
          "erfassen": "kg",
          "steigerung": [2.5, 5],
          "wie": "…",
          "warum": "…",
          "vorgaben": {
            "1-3": { "saetze": 4, "wdh": 4, "rpe": 8, "pause": "2–3 min" },
            "4-5": { "saetze": 3, "wdh": 3, "rpe": 8, "pause": "2–3 min", "hinweis": "Direkt danach 3 Box Jumps" },
            "6": { "saetze": 2, "wdh": 3, "rpe": 7, "pause": "2–3 min" }
          }
        }
      ]
    }
  }
}
```

## Felder

| Feld | Bedeutung |
|---|---|
| `format` | immer `"handball-plan@1"` |
| `name` | kurzer Name des Ziels |
| `ziel` | was am Ende erreicht sein soll |
| `wochen` | Dauer, 1 bis 16 |
| `phasen` | jede Woche gehört zu genau einer Phase |
| `einheiten` | `gymA` (Dienstag), `gymB` (Donnerstag vor dem Training), `prehab` (Montag nach dem Training), `prehabKurz` (Donnerstag, optional). Nicht benötigte weglassen. |

### Übung

| Feld | Bedeutung |
|---|---|
| `id` | eindeutiger Name, z. B. `ga-trapbar`. **Für dieselbe Übung immer dieselbe id**, dann führt die App deine Gewichte weiter. |
| `name` | Anzeigename |
| `erfassen` | `kg` (Gewicht, Wdh., RPE), `wdh` (Wdh., RPE), `zeit` (Sekunden, RPE), `keine` |
| `steigerung` | nur bei `kg`: kleiner und großer Schritt für den Coach, z. B. `[2.5, 5]` |
| `einheit` | optional, Hinweis beim Gewicht, z. B. `"kg pro Hand"` |
| `optional` | `true` = darf wegfallen (z. B. wenn Gym B auf Freitag rutscht) |
| `wie`, `warum` | kurze Erklärung |
| `vorgaben` | pro Woche oder Wochenbereich (`"1-3"`, `"4"`): `saetze`, `wdh` oder `sek`, `rpe`, `pause`, `hinweis`, `last` (z. B. `"4 kg"`), `seite` (z. B. `"pro Bein"`), oder `text` (z. B. `"10 min"`). Woche ohne Vorgabe = Übung fällt weg. |

## Was die App daraus macht

- Das Ziel startet an einem Montag und ersetzt für seine Dauer den Grundplan.
- Handball, Spiel, Bouldern, Ernährung und Schlaf laufen unabhängig davon weiter.
- Nach dem Ziel läuft der Grundplan weiter (3 Wochen steigern, 1 Woche leichter), bis du das nächste Ziel startest.
- Der Coach rechnet auch über die Grenze hinweg: Die letzte Einheit eines Ziels wird auf die erste Einheit danach umgerechnet.
