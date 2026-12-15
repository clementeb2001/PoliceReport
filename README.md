# PoliceReport Studio 4.0 — offline demonstration

German/French, fully static report workspace. German on every new start. Categorized searchable template library, favorites, reusable common data, person references, free text, editable section order, optional clauses and four grammatical form choices, generic report-structure presets, per-section completeness, plausibility warnings, local language review, clipboard and TXT/Word-compatible RTF export, template JSON import/export.

The local language checker is LingoTweaker 0.2.8, a WebAssembly port of LanguageTool's open grammar/spelling resources. It uses the DE and FR packs from the same pinned version, loaded from the service worker's local cache, checked by SHA-256 and processed in a dedicated local worker. No report text is submitted to a server, nor is any text used in asset requests. The review accepts only user-selected corrections or manually edited text. It does not guarantee error-free language or facts. The browser downloads approximately 35 MB of static engine and language data once while online (offline cache ready). Modern browsers with WebAssembly, Cache Storage, Service Worker, Web Workers and DecompressionStream are needed.

Source: https://github.com/fiduswriter/LingoTweaker/tree/819dc354224c9087ff486708adfd413ecb45f466
Versioned packages: https://www.npmjs.com/package/lingotweaker-wasm/v/0.2.8 ; https://www.npmjs.com/package/lingotweaker-data-de/v/0.2.8 ; https://www.npmjs.com/package/lingotweaker-data-fr/v/0.2.8
LingoTweaker and reused LanguageTool resources are distributed under LGPL-2.1-or-later and other applicable licenses, see LingoTweaker-LICENSE.txt and LingoTweaker-THIRD_PARTY_NOTICES.md. LingoTweaker files are included unmodified. The user may replace the engine and data with compatible builds; source and build instructions are available upstream. The PoliceReport application code does not restrict reverse engineering of the library for modifications.

Demonstration only: fictional data exclusively. No professional validation or approval. Generic report structures and plausibility rules do not establish statutory or internal police requirements. Report, common data, persons and review edits are held in memory; editable templates and favorites persist in localStorage. Never enter confidential information in templates. No external library requests, backend, analytics or AI service during use; the service worker precaches an exact allowlist of release files, then serves controlled app requests from cache only and rejects unknown URLs and non-GET requests. The browser can still check for static program updates. The page CSP blocks network connections and form submissions. The proofreading worker reads only the release cache, and report, person, and review text are cleared on pagehide/reload. Spelling and autocomplete explicitly disabled in editable fields so browser cloud spell check is not requested; device/browser configuration remains outside the app's control. Offline use depends on browser cache retention and first successful loading.

## Forms mode (`formulare.html`)

Fill Word blank forms automatically and print them in their original layout.

1. Connect a folder with your `.docx` forms (Chrome/Edge; only the folder reference is remembered, never the contents) or pick files for this session (works in every browser).
2. Type the case data and persons once. The gaps of every form are recognised and filled: dotted/underscored lines (`.........`), Word form fields (text, checkbox, drop-down) and content controls. `[Bracketed]` placeholders can be switched on per form.
3. Check the preview, then print or export: one filled Word file, or all forms of the case as a ZIP.

Nothing is uploaded or stored: the case lives in memory and is gone when the tab is closed. Gaps are matched by their label ("Name", "Geburtsdatum", "Uhrzeit", …, see `forms-data.js`); anything the app cannot match you type in directly.

Limits: only `.docx` (not the old `.doc`, not PDF); gaps in headers and footers are not detected; unusual layouts can print slightly differently than in Word (the preview uses the open-source docx-preview renderer).

## Development

- `version.js` is the single source of truth for the release (cache name, asset list). Bump `v` there once per release.
- Third-party code in `vendor/` (JSZip, docx-preview) with their licenses; update by copying from `node_modules` after `npm update`.
- Source layout: `data.js` (default templates, translations), `features.js` (smart templates, audit rules), `export.js` (download, RTF), `draft.js` (optional encrypted local draft, off by default), `app.js` (UI), `proof-*.js` (local language check).
- Tests: `npm install`, then `npm test` (unit tests plus browser tests with Playwright and axe accessibility checks). With a pre-installed Chromium: `CHROMIUM_PATH=/path/to/chromium npm test`. CI runs the same on every pull request.
- Code style: `npx prettier --write .` (config in `.prettierrc.json`).

## Optional local draft

Off by default. When switched on (checkbox in the header), the report in progress is stored encrypted (AES-GCM, non-extractable key in IndexedDB) in this browser for at most 24 hours and restored on the next visit. Switching it off or using "New report" deletes it. This protects against casual reading of the stored data, not against someone using the same browser profile.


## Studio 4.0
Case-centered workspace with person roles, vehicle and object registers, timeline, explicit references in reports, guided navigation, keyboard shortcuts and focus layout. The existing forms mode, session-only template imports and optional encrypted local draft remain available. Case data is held in memory by default; the existing explicit encrypted draft option also includes the new registers. No network data transmission.

## Studio 5.0
- Password-protected multi-case vault in IndexedDB. AES-256-GCM with unique IV, PBKDF2-SHA-256 (600,000 rounds, random salt). No case names or index fields stored in cleartext; password never persisted. Explicit save only; backup is the encrypted envelope. Store the password separately and keep a backup. The existing optional 24h browser draft excludes attachments.
- Local attachments up to 12 MB total per case, 20 files, SHA-256 digests and manual reference/transfer notes. Attachments are not an official chain-of-custody/audit log. Never open an untrusted file; files are not executed or embedded.
- Native DOCX export, browser-local print/Save as PDF, dark appearance, improved validation. Print destinations and browser/OS settings are outside the app’s control; select local PDF rather than a cloud printer.
- Limitations: offline use requires an initial successful cache installation; the browser can remove local storage. The vault is not an agency-approved records management or evidence system and cannot protect against a compromised browser profile/device. Fictional data only until independently authorized and assessed.

## Word forms inside the workspace

"Word-Formulare" is a workspace (Alt + 8). It reads date, time and place from the overview and the persons from the people workspace, so nothing is typed twice. `formulare.html` only redirects to `/#formulare`. Forms and the data stay in memory; only the connected folder handle is remembered.

## Studio 5.0 desktop workspace
Desktop-inspired responsive shell: persistent left navigation with local-only status, compact command bar, independent library/editor/preview panes, matching integrated forms workspace, dark appearance and focus layout. No new network dependencies or changes to case storage, export or offline policy.

### Quick capture, empty-gap check, favourites

Paste free text ("Muster Max, geb. 01.02.1990 in Bern, CH, Hauptstrasse 5, 3000 Bern, 079 …") in the forms workspace and a person is created. Before printing or exporting, the app warns about gaps that are still empty. Starred forms (only their file names, in `localStorage`) and recently used forms are listed first.

### Akte & Bildakte (workspace, Alt + 9)

File numbers follow `JDA <year>/<6 digits>-<n>`: `-1` is the Stammprotokoll, enclosures get `-2`, `-3` … in list order (reorder with ↑/↓). The enclosure list can be copied or inserted into the report. The Bildakte takes photos (one per A4 page, EXIF rotation applied, metadata dropped by re-encoding), captions and prints or exports to Word. Photos and numbers live in memory only.

### Checks, tokens, palette, text size

- **Consistency checks** (audit list): mixed date/time formats, `ß` (Swiss spelling uses `ss`), mixed quotes, double spaces, repeated words, names spelled in two cases, time ranges whose end precedes the start, future dates, enclosures dated before the complaint.
- **Person tokens** in any report field: `@P1` (full name), `@P1.Name`, `@P1.Vorname`, `@P1.geb`, `@P1.adr`, `@P1.tel` (number = order in the people workspace).
- **Mixed-language reports:** every passage keeps its own language; a `[DE]`/`[FR]` marker shows when both are present. Persons, dates and places are shared.
- **Command palette:** Ctrl/Cmd + K. **Text size:** A− / A+ in the toolbar (stored as interface preference only).

### Offence packages, completeness, roles, remembered assignments, install

- **Delikt-Paket** (Akte workspace): creates the enclosures, adds matching forms (by keyword in the file name) and a text module for the chosen offence. The packages in `delikt.js` are generic defaults. The completeness list shows what is still missing before hand-over.
- **Roles** (suspect, injured, witness, reporting): form gaps such as "geschädigte Person" automatically take the person with that role.
- **Gap assignment**: in the fill panel every gap has a "Zuordnung" menu. The choice is remembered per form (labels only, `localStorage`).
- **Quick capture** for vehicles and objects, **duplicate people** detection and merge (Ctrl/Cmd + K).
- **Install as an app**: PNG icons plus an install button (Chrome/Edge).

### Schreiben (free writing, Alt + 6)

Type the protocol yourself. `SUB1`, `SUB2` … are the persons in the order of the people workspace (`SUB1.Name`, `.Vorname`, `.geb`, `.adr`, `.tel`), `@D` date, `@T` time, `@O` place, `@AZ` file number, `@N` officer. `@` opens a list of these, `/` at the start of a line (or Ctrl+J) a list of templates that are inserted with the known data; `{{fields}}` that remain are reached with Tab / Shift+Tab. A selection can be saved as a template; names and data are turned back into tokens so no personal data is stored. The text is a normal report passage ("Stammprotokoll (Text)"), so preview, checks, proofreading and export work as before.

### Gender and grammatical forms

Persons have a "Geschlecht" field. Template variants (`[[form:…]]`) are chosen automatically from the persons a passage refers to (one man → masculine, one woman → feminine, several → plural, all women → feminine plural); if a gender is missing the passage still asks for the form. Form checkboxes "männlich/weiblich" and a "Geschlecht" gap follow the person too. Tokens `SUB1.Anrede` (Herr/Frau) and `SUB1.er` (er/sie) are available in free text.
