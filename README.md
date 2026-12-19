# PoliceReport 4.0

Persönliches Hilfsmittel zum **schnellen Schreiben von Protokollen** (Deutsch und Französisch). Nicht für den dienstlichen Einsatz.

Live: https://clementeb2001.github.io/PoliceReport/

## Version 4.0 · v69

- „Mehr“ bündelt zusätzliche Werkzeuge auch am Laptop. Markiere einen Text, um direkt mit ihm zu arbeiten. Bei `{{vor Ort|telefonisch}}` erscheinen die Alternativen zur Auswahl.
- Mit `[[;anf]]` verweist eine Vorlage auf eine weitere Vorlage mit dem Kürzel `anf`. Fehlende oder zyklische Verweise bleiben als offene Felder sichtbar.
- Für „Alle benannten Personen“ eine Vorlage mit Pluralform verwenden, etwa `{{Personen}} [[form:war|war|waren|waren]] vor Ort.` Die Namensliste wird beim Einfügen als Text übernommen.
- Unter „Mehr“ → „Wiederkehrende Sätze“ kannst du Wiederholungen im aktuellen Vorgang als Vorlage bearbeiten. Vor dem Speichern alle Falldaten entfernen. Vorlagen sind lokal unverschlüsselt.
- Die Abschlusskontrolle vergleicht ausgewählte explizite Angaben zwischen Dokumenten, etwa `GEG1 Wert 12 €`, `FZG1: AB 1234`, `SUB1 geb. 01.02.1998` oder `Ankunft: 14:30`. Die Hinweise sind keine Vollständigkeitsgarantie.
- Mit Web Locks kann nur ein Tab pro Browserprofil und Ursprung schreiben. Bei einer Warnung wegen fehlender Unterstützung nur einen Tab nutzen. Vor dem Schließen die Speicherbestätigung abwarten. Bei abruptem Abbruch können letzte Eingaben verloren gehen.

## Version 3.1 · v68

Auf kleinen Bildschirmen öffnet „Mehr“ die zusätzlichen Werkzeuge. Offene Felder bleiben einzeln anspringbar und sind im Assistenten zusammengefasst.

„Speichern und schließen“ sichert den aktuellen Passwortentwurf und leert den Editor. Ein Wechsel zur automatischen Gerätesicherung erfordert eine Bestätigung. Dabei bleibt der Passwortplatz als separater Stand erhalten. Änderungen danach sind im selben Browser ohne Passwort zugänglich. Bei Konflikten oder Entschlüsselungsfehlern bleibt der ältere verschlüsselte Stand separat auf dem Gerät. Die Wiederherstellung ist bei leerem Editor möglich, solange der Schlüssel und die Daten lesbar sind. Für diese Kopien gilt ebenfalls die 14-Tage-Frist bei erneutem Start. Bei Speicherfehlern die App offen lassen und die Arbeit sichern.

## Version 3.0 · v67

- Mit `/besch` auch nach einem Leerzeichen suchen. Pfeile wechseln die Vorschau, Enter oder Tab fügt ein, Esc schließt sie. Titel, Kürzel und Inhalt werden durchsucht. Titel und Kürzel tolerieren kleine Tippfehler.
- Unter **Ansicht** lassen sich Schrift, Zeilenabstand, Breite der Seitenleisten am Desktop und sichtbare Werkzeuge ändern. Kopieren kann zusätzlich HTML bereitstellen und überzählige Leerzeilen entfernen. Word übernimmt Schrift und Zeilenabstand im Textkörper.
- Die optionale lokale Nutzungshäufigkeit speichert nur Baustein-IDs mit Zähler. Ausschalten leert den Zähler. Eigene Schreibkorrekturen bleiben im Wörterbuch.
- Unter **Sichern & Laden → Word QuickParts** lokale Word-Dateien (.docx, .dotx, .dotm bis 12 MiB) mit eingebettetem Glossar auswählen. Nur markierte Texte speichern. Keine Makros, Word-Feldfunktionen oder Formatvorlagen werden übernommen. Platzhalter und Inhalt prüfen.
- Vier Hinweise suchen in der Nähe der jeweiligen Textstelle. Explizit nummerierte Gegenstände mit widersprüchlichen Eurobeträgen können Hinweise auslösen. Keine automatische Zuordnung freier Formulierungen. Ignorierte Hinweise bleiben an derselben Textposition auch in der Abschlusskontrolle ausgeblendet.

## Einfache Vollständigkeitsprüfung (ab v66)

Die vorhandenen Datenhinweise und die Abschlusskontrolle melden zusätzlich mögliche Lücken bei vier erkannten Sachverhalten: Verbleib sichergestellter Gegenstände, Wert bei Diebstahl, Modalitäten einer Identitätsprüfung und etwaige Rückmeldung der Staatsanwaltschaft. Die Regeln gelten automatisch für den aktuellen Text auf Deutsch oder Französisch. Hinweise ändern den Text nicht, sperren die Ausgabe nicht und lassen sich in der Schreibprüfung ignorieren. Es sind bewusst keine Profile oder neuen Pflichtfelder nötig. Die Suche prüft nur ausgewählte Wörter und Formulierungen im aktuellen Dokument; andere Formulierungen, mehrere Sachverhalte, Angaben in anderen Dokumenten und komplexe Verneinungen können zu übersehenen oder unnötigen Hinweisen führen. Keine rechtliche Vollständigkeitsprüfung.

## Neuer Schreibplatz ab Version 2.0 (ab v60)

Der Bericht bleibt ein Klartextdokument. Die linke Leiste öffnet Kopfdaten, Bausteine, Falldaten, Fokus und Prüfung. Auf großen Bildschirmen zeigt ein kurzer Mauszeigerstopp die geschlossene Seitenleiste an. Klicken hält sie offen. Über das Mond- oder Sonnensymbol wechselst du zwischen heller und dunkler Darstellung.

- **Format** bearbeitet die markierten Absätze oder die aktuelle Zeile. Nummerierung, Überschriften, Aufzählungen und bereinigte Abstände bleiben als Text auch im Export erhalten. Enter setzt eine Liste fort, ein zweites Enter beendet sie.
- **Einfügen** bietet Falldaten und zum bisherigen Text passende Bausteine an. Auch die Auswahl mit `/` berücksichtigt den Kontext. Beginne einen passenden Satz und bestätige die angebotene Fortsetzung mit Tab. Die Vorschläge stammen aus lokalen Vorlagen und vorgegebenen Satzanfängen.
- **Ablage** merkt sich bis zu zwölf markierte Passagen im aktuellen Fall. Die App liest die Systemzwischenablage dafür nicht aus. Beim Fallwechsel oder Neuladen wird diese Liste geleert.
- **Änderungen** vergleicht den Text mit dem letzten Bearbeitungsschritt oder einem früheren Stand. Der Bereich zwischen der ersten und letzten Abweichung ist markiert. Du kannst einen früheren Text übernehmen. Die letzten 60 Bearbeitungsschritte bleiben je Dokument im Arbeitsspeicher. Für längerfristige Sicherung nutze den verschlüsselten Entwurf. Die Änderungshistorie ist kein revisionssicheres Protokoll.
- **Wörterbuch** verwaltet zusätzlich dauerhafte Korrekturpaare je Sprache, etwa `Beipsiel = Beispiel`. Die Regel greift bei exakt dieser Schreibweise nach der Leertaste. Lösche die Zeile, um die Regel zu entfernen. Regeln und Fachwörter sind lokal unverschlüsselt. Verwende ausschließlich allgemeine Wörter.
- **Prüfung** unterscheidet Rechtschreibung, Grammatik, Sachangaben, Amtsstil und Lesbarkeit. Abweichungen bei Namen, Rollen, Geburtsdaten, Kennzeichen und Zeiten sind mögliche Auffälligkeiten. Die Regeln erkennen nur bestimmte Schreibweisen und Satzmuster. Zitate und Inhalte immer selbst prüfen.
- **Synonyme** für ausgewählte Wörter findest du per Rechtsklick oder Alt + S. Alt + H öffnet Suchen und Ersetzen. Ersetzt wird im aktiven Dokument außerhalb erkannter Zitate. Bei „Alle ersetzen“ wird vorab die Anzahl angezeigt.
- **Tastatur** öffnet die Liste der Befehle. Alt + 1, 2 und 3 steuern Bausteine, Falldaten und Fokus. Alt + I, C und M öffnen Einfügen, Ablage und Format. Alt + Enter öffnet die Abschlusskontrolle.
- **Schnelleingabe** mit Leerzeichen nach `;jetzt`, `;heute`, `;gestern`, `;az`, `;ort` oder `;maintenant`, `;aujourdhui`, `;hier`, `;ref`, `;lieu`. Eigene gleichnamige Bausteine haben Vorrang. Datum und Uhrzeit richten sich nach dem Gerät.
- **Rollen** mit `SUB1.B`, `SUB1.BA` und `SUB1.BD` liefern für unterstützte Rollen die Form mit Artikel in Nominativ, Akkusativ oder Dativ. `SUB1.ER`, `SUB1.IHN`, `SUB1.IHM` und `SUB1.SEIN` liefern Pronomen und die Grundform des Possessivartikels. Prüfe die Endung im Satz. Unbekannte Zuordnungen bleiben als Kürzel erkennbar.

## So arbeitest du

- Die App startet auf Deutsch im Textfeld. Fokus blendet die Seitenleisten und Kopfdaten aus, Esc beendet den Fokus. Einfach losschreiben.
- **Bausteine** (links): Klick fügt den Baustein an der Schreibmarke ein, mit Person, Datum, Uhrzeit und Ort. Favoriten zuerst, dann häufig genutzte Bausteine im aktuellen Fall, danach alphabetisch.
- **@** im Text: Personen, Personalien, Datum, Uhrzeit, Ort, Aktenzeichen, Fahrzeuge und Gegenstände einfügen.
- **Kürzel** wie SUB1, @SUB1, @P1, SUB1.geb, FZG1, GEG1, @AZ, @D, @T, @O und @N mit Leerzeichen, Enter oder Tab abschließen. Ein Punkt kann auch ein Feld einleiten. Nummern bleiben nach Löschungen frei. Ersetzter Text ist eine Momentaufnahme. Wenn du einen vollständigen Namen änderst, kannst du passende Stellen in allen Dokumenten prüfen und einzeln aktualisieren. Zitate bleiben geschützt. Einzelne Namensbestandteile und andere Daten bitte von Hand prüfen.
- **Schreibassistent** prüft auch bei geschlossener Seitenleiste während des Schreibens im Browser (LingoTweaker, DE/FR). Klicke auf eine Fundstelle zum Markieren. Ein Klick oder Rechtsklick auf ein markiertes Wort öffnet die Vorschläge. Mit Alt+Pfeil nach unten, den Pfeiltasten und Enter geht es auch per Tastatur. „Immer ersetzen“ merkt sich den gezeigten Ersatz für genau diese Schreibweise in der aktuellen Sprache bis zu einem neuen Protokoll, zum Zurücksetzen oder zum Schließen. Die Regel bleibt im Arbeitsspeicher. Wörter in Großbuchstaben sind von Wortkorrekturen ausgenommen. Bei der KI-Übernahme wird die Großschreibung wiederhergestellt oder eine abweichende Folge solcher Wörter blockiert. Stilhinweise und Datumsprüfungen sind regelbasiert. Hinweise prüfen, keine Garantie auf Vollständigkeit.
- **/** am Zeilenanfang: Baustein per Suche einfügen.
- **Tab**: springt zum nächsten offenen Feld `{{…}}`.
- **Männlich/weiblich**: Bausteine werden in der männlichen Form gespeichert. Bei einer weiblichen Person passt die App den Text automatisch an (Zeugin, Dolmetscherin, sie/ihr …), auch auf Französisch.
- **Kopfdaten**: Aktenzeichen `JDA JAHR/NNNNNN-1`, Datum, Uhrzeit, Ort, Amtierende(r). Pro Baustein lässt sich festlegen, welche Felder automatisch aus den Kopfdaten kommen und welche Pflichtfelder sind.
- **Ausgabe**: Drucken, Word-Datei (.docx) oder Kopieren. Offene Felder werden vorher gemeldet.

## Schreibwerkzeuge ab v59

- Unter **Falldaten** erfasst du Personen. Gib den Nachnamen zuerst ein. Trenne mehrteilige Nachnamen mit einem Komma vom Vornamen. Für die erste Person liefern `SUB1.N` den Nachnamen, `.V` den Vornamen, `.P` die Personalien, `.R` die Rolle, `.A` die Anschrift und `.G` das Geburtsdatum.
- Vergib beim Bearbeiten eines Bausteins ein Kürzel wie `;anf`. Drücke im Text danach die Leertaste. Tippst du stattdessen den Beginn des Bausteins am Zeilenanfang, übernimmt Tab die angebotene Fortsetzung. Esc verwirft den Vorschlag.
- **+ Dokument** erzeugt einen weiteren Text für denselben Fall. Kopfdaten, Personen, Fahrzeuge und Gegenstände gelten für alle Dokumente. Klicke den aktiven Reiter erneut an, um ihn umzubenennen oder zu löschen. Die Ausgabe betrifft nur den aktiven Text.
- **Verlauf** enthält bis zu zwölf Textstände pro Dokument. Die Wiederherstellung verändert keine Kopfdaten oder Personen. Nur der passwortgeschützte Entwurf bewahrt Dokumente und Verlauf über einen Neustart hinweg.
- **Wörterbuch** nimmt eigene Fachwörter auf. Es liegt wie die Bausteine unverschlüsselt im Browser. Keine Personen- oder Falldaten eintragen. Prüfe neue Bausteine trotz automatischer Ersetzungen manuell. Bereits gespeicherte Vorlagen und Sicherungsdateien werden nicht rückwirkend bereinigt.
- **Abschlusskontrolle** zeigt die Druckvorschau, offene Felder und auffällige Zeitfolgen. Ein Klick führt zur jeweiligen Stelle. Ungültige Kopfdaten sperren die Ausgabe bis zur Korrektur. Ein Tageswechsel kann eine rückläufige Uhrzeit erklären.
- Die lokale Sprachprüfung nutzt unveränderte Textzeilen erneut. Das optionale KI-Modell bleibt nach einer erfolgreichen Antwort bis zu 90 Sekunden im Arbeitsspeicher. Prüfe jeden Vorschlag auf inhaltliche Änderungen.

## Bausteine sichern

Unter «Sichern & Laden» legst du einmal eine Sicherungsdatei fest, zum Beispiel in deinem Dokumente-Ordner. Danach schreibt die App jede Änderung an Bausteinen, Favoriten und Kategorien automatisch in diese Datei (Chrome und Edge). Nach einem Browser-Neustart fragt der Browser bei der ersten Änderung einmal nach («Jetzt sichern»). Sind keine eigenen Bausteine im Browser vorhanden (zum Beispiel nach dem Löschen der Browserdaten), bietet die App an, die Sicherung wieder zu laden. In anderen Browsern zeigt die App ungesicherte Änderungen an und sichert per Download.

## Auf dem Handy

- Unter 640 px Breite gehört der Bildschirm dem Text: Kopfdaten, Bausteine und Falldaten öffnen sich erst auf Antippen (immer nur ein Fenster).
- Die Vorschlagsliste für `@` und `/` erscheint direkt unter der Schreibmarke, damit sie nicht unter der Bildschirmtastatur liegt.
- Einmal online öffnen und warten, bis «Offline bereit» erscheint (rund 36 MB Sprachdateien). Danach funktioniert alles ohne Netz.
- Die erste Sprachprüfung nach dem Start braucht einige Sekunden, danach geht es schnell. Fehlen die Sprachdateien, bleiben Amtsstil- und Datenhinweise trotzdem verfügbar.

## Datenschutz

Einmal online laden und auf „Offline bereit · DE / FR“ warten. Die App lädt feste Programmdateien und prüft auf Updates. Sie versendet keine Falldaten. Bei Bedarf anschließend die Netzwerkverbindung trennen. Browser-Erweiterungen, Systemdienste, Zwischenablage, Ausdrucke und exportierte Dateien liegen außerhalb der App.

Der letzte Arbeitsstand wird verschlüsselt im Browser (IndexedDB) mit dort gespeichertem Geräteschlüssel automatisch gesichert. Wer denselben Browser benutzen kann, kann die Sitzung ohne Passwort öffnen. Beim nächsten Start nach 14 Tagen Inaktivität oder bei „Neues Protokoll“ wird die Sitzung entfernt. Für vertrauliche Entwürfe stehen fünf getrennte Passwortplätze zur Verfügung. Platz 1 verwendet das bisherige Format. Nach „Entwurf gesichert“ wird die automatische Wiederherstellung ohne Passwort für diesen Fall unterdrückt.  „Neues Protokoll“ behält die Passwortplätze und setzt die automatische Gerätesicherung wieder in Gang. Ohne Passwort oder nach Löschen der Browserdaten sind die Entwürfe nicht wiederherstellbar. Lokaler Speicher ist begrenzt. Nur einen Tab gleichzeitig verwenden. Vorlagen, Favoriten und Kategorien werden unverschlüsselt lokal gespeichert. Keine Falldaten in Vorlagen eintragen.

## Entwicklung

```bash
CHROMIUM_PATH=/opt/pw-browsers/chromium npm test
```

```bash
npm run format
```

| Datei                                      | Inhalt                                                                                  |
| ------------------------------------------ | --------------------------------------------------------------------------------------- |
| `index.html`, `schreiben.css`              | Seite und Gestaltung                                                                    |
| `schreiben.js`                             | Bedienung: Editor, Bausteine, Personen, Ausgabe                                         |
| `data.js`                                  | Standard-Bausteine DE/FR                                                                |
| `text.js`                                  | Kürzel (SUB1, @D …), weibliche Form, Varianten und optionale Teile (ohne DOM, getestet) |
| `amtsstil.js`                              | Amtsstil-Assistent: förmliche Wortwahl, Nominalstil, indirekte Rede (ohne KI, getestet) |
| `hinweise.js`                              | Schreibhinweise (ohne DOM, getestet)                                                    |
| `schutz.js`                                | Schutzprüfungen für KI und Korrekturen (ohne DOM, getestet)                             |
| `word.js`                                  | Word-Export                                                                             |
| `sicherung.js`                             | Sicherungsdatei für Bausteine                                                           |
| `ki.js`, `local-model.js`                  | lokale KI                                                                               |
| `entwurf.js`                               | verschlüsselter Entwurf                                                                 |
| `proof-worker.js`, `lt_wasm*`, `*.pack.gz` | Offline-Rechtschreibprüfung                                                             |
| `version.js`, `sw.js`                      | Release und Offline-Betrieb (bei jeder Änderung `v` hochzählen)                         |

Die frühere, grössere Version (Übersicht, Zeitstrahl, Word-Formulare, Bildakte, Tresor) liegt im Git-Tag `alt-v42`.

## Schreibansicht v46

- F7 öffnet den Assistenten. Bei geöffnetem Assistenten werden Fundstellen nach einer Schreibpause im Text markiert. Ein Klick in die Markierung zeigt den zugehörigen Hinweis. Mit den Filtern lassen sich Sprache, Stil und Daten einzeln ansehen.
- Für erkannte Zitate werden keine direkten Ersetzungen angeboten. Die Erkennung basiert auf Anführungszeichen. Hinweise und Zitatgrenzen bleiben zu prüfen. Rückgängig gilt für die letzten übernommenen Vorschläge bis zur nächsten eigenen Eingabe oder bis zum Schließen des Assistenten.
- Strg+F oder ⌘F durchsucht den Text. Enter springt weiter, Umschalt+Enter zurück. A− und A+ ändern nur die Anzeige.

## Lokale KI ab v48

1. PoliceReport über den Weblink öffnen und auf „Offline bereit“ warten. Wenn nötig einmal neu laden.
2. Unter „KI umformulieren“ die Schaltfläche „Offline-KI laden“ wählen. Fenster bis zur Bestätigung geöffnet lassen. Dabei lädt der Browser einmalig ca. 494 MB. Nur bei zulässigen Downloads fortfahren. Es ist keine Installation eines Programms erforderlich.
3. Netzwerk trennen, die App im selben Browserprofil öffnen und einen Absatz oder eine Auswahl prüfen lassen. Der Status der App allein bestätigt nicht die Verfügbarkeit des Modells. Die KI-Dateien lassen sich im KI-Dialog löschen.

Voraussetzungen sind ein aktueller Desktopbrowser mit Service Worker, Cache Storage, WebAssembly SIMD und verschachtelten Workern, ausreichend Arbeitsspeicher und freier lokaler Speicher. Die KI läuft auf dem Prozessor. Geschwindigkeit und Verfügbarkeit hängen vom Gerät ab. Beim Löschen der Websitedaten oder bei Speicherbereinigung muss das Paket erneut geladen werden. Ohne aktive Offline-Steuerung kann in einem kompatiblen Google Chrome noch der bisherige Gemini-Nano-Modus erscheinen. Der Dialog benennt das aktive Modell.

Für das optionale Modell lädt der Service Worker ausschließlich feste Dateien von Hugging Face (inklusive Dateiserver) und jsDelivr. Wie bei jedem Download können Anbieter Verbindungsdaten wie die IP-Adresse sehen. Das Protokoll ist kein Teil dieser Anfragen. Die App prüft die heruntergeladenen Dateien per SHA-256 und hält sie getrennt vom Programmcache. Die Textverarbeitung mit dem eingebauten Modell läuft in einem separaten Worker, dessen Verbindungsrichtlinie ausschließlich lokale Blob-URLs zulässt. Es gibt keinen Online-Inferenzdienst.

Der KI-Dialog verwendet die Auswahl oder den aktuellen Absatz. Kurze Absätze eignen sich am besten. Vorschläge vor Übernahme Satz für Satz mit dem Original abgleichen. Die Prüfung einzelner Zahlen, Namen, Anführungszeichen und Verneinungen ist unvollständig. Ein kleines Modell kann Sachverhalte verändern, erfinden oder auslassen. Kein Ersatz für eine dienstliche Freigabe.

Modell: [Qwen2.5-0.5B-Instruct GGUF Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) unter [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). Laufzeit: [wllama 2.3.7](https://github.com/ngxson/wllama) mit [llama.cpp](https://github.com/ggml-org/llama.cpp).

### wllama

MIT License

Copyright (c) 2024 Xuan Son NGUYEN

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Automatische Wortkorrektur ab v52

Ein Leerzeichen löst die Korrektur aus. Häufige Tippfehler und selbst gewählte Ersetzungen werden sofort korrigiert. Die lokale Prüfung ergänzt eindeutige Schreibvorschläge nach kurzer Berechnung. Mehrdeutiges bleibt zur Auswahl markiert. Vollständig großgeschriebene Wörter, erkannte Zitate und eingetragene Namen bleiben geschützt. Direkt danach mit Strg+Z, ⌘Z oder dem Rückgängig-Pfeil zurücknehmen. Kein KI-Download nötig.
