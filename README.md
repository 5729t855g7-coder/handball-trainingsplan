# Handball-Trainingsplan (PWA)

Mein Handball-Training (Außen) mit Fokus auf **Sprungkraft und Wurfkraft** als App fürs Handy. Läuft ohne Ende: ein Grundplan, der immer weiter steigert, und **Ziele** (Trainingsblöcke mit fester Dauer), die ich von Claude schreiben lasse und in die App lade.

**App öffnen:** https://5729t855g7-coder.github.io/handball-trainingsplan/

## Funktionen

- **Heute:** aktuelle Woche (1–8), Phase und der Tagesablauf mit Uhrzeiten: Mahlzeiten, Training, Schlaf, nach Tageszeiten sortiert.
- **Ernährung:** Gewicht eintragen mit Verlaufsdiagramm und Zielbereich, Mahlzeiten-Plan mit Uhrzeiten, Protein mitzählen, Ziele und Regeln.
- **Woche anpassen:** Spiel am Samstag, Spiel am Sonntag oder kein Spiel, dazu „Stressige Woche“, „Bouldern am Dienstag“ und „Gym B am Freitag“. Die Woche passt sich nach den Regeln aus dem Plan an.
- **Ziele und Grundplan:** Ein Ziel (z. B. die 8 Wochen „Topform“) ersetzt für seine Dauer den Grundplan. Danach läuft der Grundplan weiter (3 Wochen steigern, 1 Woche leichter). Neues Ziel: Anfrage für Claude kopieren, Antwort einfügen, prüfen, starten. Format: [PLAN-FORMAT.md](PLAN-FORMAT.md).
- **Plan:** durchlaufender Kalender nach Kalenderwochen. Ein Tipp auf einen Tag öffnet die Tagesansicht mit Übungen, Sätzen, Wiederholungen, Pausen und Ziel-RPE für genau diese Woche.
- **Tracking:** Gewicht, Wiederholungen und RPE pro Satz eintragen.
- **Coach:** „Training auswerten & nächste Woche planen“ prüft die Werte nach den Plan-Regeln und schlägt die Gewichte für die nächste Gym-A-Einheit vor. Übernommen wird erst nach Bestätigung.
- **Tagebuch:** Stimmung, Schlaf, Gewicht, Muskelkater und Schmerz-Check (Knie, Ferse, Schulter) plus Notizen.
- **Obsidian-Export:** Jeder Tag als Markdown-Datei mit YAML-Frontmatter (Teilen-Menü auf dem iPhone oder Download) oder in die Zwischenablage kopieren.
- **Offline:** Funktioniert nach dem ersten Öffnen ohne Internet.
- **Backup:** Alle Daten als JSON-Datei sichern und wieder laden.

## Auf dem iPhone installieren

1. Den Link oben in **Safari** öffnen.
2. Unten auf das **Teilen-Symbol** tippen.
3. **Zum Home-Bildschirm** wählen.

## Datenschutz

Alle Einträge (Häkchen, Gewichte, Notizen, Tagebuch) liegen nur im Speicher des Browsers auf dem Handy. Nichts davon wird ins Internet geschickt oder in dieses Repository geschrieben. Öffentlich ist nur der Code.

Tipp: Ab und zu in den Einstellungen ein Backup speichern, zum Beispiel in iCloud Drive.

## So ist der Code aufgebaut

| Datei | Was drin ist |
|---|---|
| `js/plaene.js` | Die eingebauten Pläne: Ziel „Topform“ (8 Wochen) und der Grundplan |
| `js/plan.js` | Welcher Plan wann gilt, Prüfen von importierten Plänen, Einheiten pro Tag, Wochen-Anpassung |
| `js/vorlage.js` | Die Anfrage für Claude mit deinem Stand und dem Plan-Format |
| `js/tagesablauf.js` | Der Tagesablauf mit Uhrzeiten: Mahlzeiten, Training und Schlaf, berechnet aus den Trainingszeiten |
| `js/coach.js` | Die Regeln für die Gewichtsvorschläge |
| `js/store.js` | Speichern und Laden (localStorage), Backup |
| `js/export.js` | Markdown-Export für Obsidian |
| `js/app.js` | Die Oberfläche: Heute, Plan, Tagesansicht, Einstellungen |
| `css/app.css` | Aussehen (Farben vom Hallenboden, Hell- und Dunkelmodus) |
| `sw.js` | Service Worker für den Offline-Betrieb |
| `manifest.webmanifest` | Name, Farben und Icons für den Home-Bildschirm |

Neue Ziele kommen über die App (Import). Den Grundplan änderst du in `js/plaene.js`. Danach in `sw.js` die Versionsnummer erhöhen (z. B. `htp-1.2.1`), damit das Handy die neue Version lädt.

## Lokal ausprobieren

```bash
python3 -m http.server 8000
```

Dann http://localhost:8000 im Browser öffnen.

## Lizenzen

Schrift: Barlow Condensed, SIL Open Font License 1.1 (`fonts/OFL-Barlow.txt`).
