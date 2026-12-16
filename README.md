# PoliceReport

Persönliches Hilfsmittel zum **schnellen Schreiben von Protokollen** (Deutsch und Französisch). Nicht für den dienstlichen Einsatz.

Live: https://clementeb2001.github.io/PoliceReport/

## So arbeitest du

- Die App startet auf Deutsch im Textfeld. Fokus blendet die Seitenleisten und Kopfdaten aus, Esc beendet den Fokus. Einfach losschreiben.
- **Bausteine** (links): Klick fügt den Baustein an der Schreibmarke ein, mit Person, Datum, Uhrzeit und Ort. Alphabetisch sortiert, Favoriten oben, eigene Kategorien, Suche.
- **@** im Text: Personen, Personalien, Datum, Uhrzeit, Ort, Aktenzeichen, Fahrzeuge und Gegenstände einfügen.
- **Kürzel** wie SUB1, @SUB1, @P1, SUB1.geb, FZG1, GEG1, @AZ, @D, @T, @O und @N mit Leerzeichen, Enter oder Tab abschließen. Ein Punkt kann auch ein Feld einleiten. Nummern bleiben nach Löschungen frei. Ersetzter Text ist eine Momentaufnahme. Änderungen an Stammdaten übernehmen Sie im Text selbst.
- **Schreibassistent** prüft bei geöffnetem Seitenbereich nach einer Schreibpause im Browser (LingoTweaker, DE/FR). Klicke auf eine Fundstelle zum Markieren. Nur ein Klick auf einen Ersatzvorschlag verändert den Text. Stilhinweise und Datumsprüfungen sind regelbasiert. Hinweise prüfen, keine Garantie auf Vollständigkeit.
- **/** am Zeilenanfang: Baustein per Suche einfügen.
- **Tab**: springt zum nächsten offenen Feld `{{…}}`.
- **Männlich/weiblich**: Bausteine werden in der männlichen Form gespeichert. Bei einer weiblichen Person passt die App den Text automatisch an (Zeugin, Dolmetscherin, sie/ihr …), auch auf Französisch.
- **Kopfdaten**: Aktenzeichen `JDA JAHR/NNNNNN-1`, Datum, Uhrzeit, Ort, Amtierende(r). Pro Baustein lässt sich festlegen, welche Felder automatisch aus den Kopfdaten kommen und welche Pflichtfelder sind.
- **Ausgabe**: Drucken, Word-Datei (.docx) oder Kopieren. Offene Felder werden vorher gemeldet.

## Datenschutz

Einmal online laden und auf „Offline bereit · DE / FR“ warten. Die App lädt feste Programmdateien und prüft auf Updates. Sie versendet keine Falldaten. Bei Bedarf anschließend die Netzwerkverbindung trennen. Browser-Erweiterungen, Systemdienste, Zwischenablage, Ausdrucke und exportierte Dateien liegen außerhalb der App.
 
Ohne aktivierte Sicherung bleiben Falldaten im Arbeitsspeicher. Unter „Entwurf“ lässt sich ein lokaler Speicherplatz mit Passwort aktivieren (AES-GCM, PBKDF2-SHA256). Nach Änderungen auf „Entwurf gesichert“ warten. Über „Entwurf“ wiederherstellen oder löschen. „Neues Protokoll“ beendet die automatische Sicherung und lässt den gesicherten Stand bestehen. Ohne Passwort oder nach Löschen der Browserdaten ist er nicht wiederherstellbar. Vorlagen, Favoriten und Kategorien werden unverschlüsselt lokal gespeichert. Keine Falldaten in Vorlagen eintragen.

## Entwicklung

```bash
CHROMIUM_PATH=/opt/pw-browsers/chromium npm test
```

Dateien: `index.html`, `schreiben.js`, `schreiben.css`, `data.js` (Standard-Bausteine), `checks.js` (Platzhalter, Geschlechts-Anpassung), `features.js` (Varianten/Optionen), `version.js` (Release, bei jeder Änderung hochzählen), `sw.js`.

Die frühere, grössere Version (Übersicht, Zeitstrahl, Word-Formulare, Bildakte, Tresor) liegt im Git-Tag `alt-v42`.

## Schreibansicht v46

- F7 öffnet den Assistenten. Bei geöffnetem Assistenten werden Fundstellen nach einer Schreibpause im Text markiert. Ein Klick in die Markierung zeigt den zugehörigen Hinweis. Mit den Filtern lassen sich Sprache, Stil und Daten einzeln ansehen.
- Für erkannte Zitate werden keine direkten Ersetzungen angeboten. Die Erkennung basiert auf Anführungszeichen. Hinweise und Zitatgrenzen bleiben zu prüfen. Rückgängig gilt für die letzten übernommenen Vorschläge bis zur nächsten eigenen Eingabe oder bis zum Schließen des Assistenten.
- Strg+F oder ⌘F durchsucht den Text. Enter springt weiter, Umschalt+Enter zurück. A− und A+ ändern nur die Anzeige.

## Lokale KI ab v47

„KI umformulieren“ nutzt die Prompt API von Google Chrome auf dem Computer. Verfügbarkeit und Sprachen werden vom Browser geprüft. Das Modell wird separat von Chrome verwaltet. Nur bei Bedarf und nach Klick auf „Modell herunterladen“ wird es eingerichtet. Dafür ist eine Internetverbindung erforderlich. Die App übergibt bei der Einrichtung keinen Protokolltext. Der Offline-Status der App umfasst das Modell nicht.

Nach der Einrichtung kann die Verbindung getrennt werden. Mit „Vorschlag erstellen“ wird nur die markierte Passage oder der aktuelle Absatz (maximal 3.000 Zeichen) an die lokale Modellsitzung übergeben. Keine Cloud-Alternative. Ergebnisse erscheinen zuerst zur Kontrolle. Die Prüfung einzelner Zahlen, Namen, Anführungszeichen und Verneinungen ist unvollständig. Sinn, Fakten und Quellen immer am Original prüfen. Der Rückgängig-Pfeil gilt bis zur nächsten eigenen Eingabe oder zum Schließen des Assistenten.

[Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) · [Geräteanforderungen](https://developer.chrome.com/docs/ai/get-started)
