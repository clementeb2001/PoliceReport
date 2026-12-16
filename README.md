# PoliceReport

Persönliches Hilfsmittel zum **schnellen Schreiben von Protokollen** (Deutsch und Französisch). Nicht für den dienstlichen Einsatz.

Live: https://clementeb2001.github.io/PoliceReport/

## So arbeitest du

- Die App öffnet direkt im Textfeld. Einfach losschreiben.
- **Bausteine** (links): Klick fügt den Baustein an der Schreibmarke ein, mit Person, Datum, Uhrzeit und Ort. Alphabetisch sortiert, Favoriten oben, eigene Kategorien, Suche.
- **@** im Text: Personen, Personalien, Datum, Uhrzeit, Ort, Aktenzeichen, Fahrzeuge und Gegenstände einfügen.
- **/** am Zeilenanfang: Baustein per Suche einfügen.
- **Tab**: springt zum nächsten offenen Feld `{{…}}`.
- **Männlich/weiblich**: Bausteine werden in der männlichen Form gespeichert. Bei einer weiblichen Person passt die App den Text automatisch an (Zeugin, Dolmetscherin, sie/ihr …), auch auf Französisch.
- **Kopfdaten**: Aktenzeichen `JDA JAHR/NNNNNN-1`, Datum, Uhrzeit, Ort, Amtierende(r). Pro Baustein lässt sich festlegen, welche Felder automatisch aus den Kopfdaten kommen und welche Pflichtfelder sind.
- **Ausgabe**: Drucken, Word-Datei (.docx) oder Kopieren. Offene Felder werden vorher gemeldet.

## Datenschutz

Fälle werden nicht gespeichert. Text, Personen, Fahrzeuge und Kopfdaten liegen nur im Arbeitsspeicher. Im Browser bleiben nur Bausteine, Favoriten, Kategorien und die Sprachwahl. Beim Schliessen mit ungespeichertem Text fragt der Browser nach. Keine Uploads, keine externen Dienste, funktioniert offline (Service Worker).

## Entwicklung

```bash
CHROMIUM_PATH=/opt/pw-browsers/chromium npm test
```

Dateien: `index.html`, `schreiben.js`, `schreiben.css`, `data.js` (Standard-Bausteine), `checks.js` (Platzhalter, Geschlechts-Anpassung), `features.js` (Varianten/Optionen), `version.js` (Release, bei jeder Änderung hochzählen), `sw.js`.

Die frühere, grössere Version (Übersicht, Zeitstrahl, Word-Formulare, Bildakte, Tresor) liegt im Git-Tag `alt-v42`.
