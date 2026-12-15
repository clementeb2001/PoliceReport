# PoliceReport Studio 3.1 — offline demonstration

German/French, fully static report workspace. German on every new start. Categorized searchable template library, favorites, reusable common data, person references, free text, editable section order, optional clauses and four grammatical form choices, generic report-structure presets, per-section completeness, plausibility warnings, local language review, clipboard and TXT/Word-compatible RTF export, template JSON import/export.

The local language checker is LingoTweaker 0.2.8, a WebAssembly port of LanguageTool's open grammar/spelling resources. It uses the DE and FR packs from the same pinned version, loaded from the service worker's local cache, checked by SHA-256 and processed in a dedicated local worker. No report text is submitted to a server, nor is any text used in asset requests. The review accepts only user-selected corrections or manually edited text. It does not guarantee error-free language or facts. The browser downloads approximately 35 MB of static engine and language data once while online (offline cache ready). Modern browsers with WebAssembly, Cache Storage, Service Worker, Web Workers and DecompressionStream are needed.

Source: https://github.com/fiduswriter/LingoTweaker/tree/819dc354224c9087ff486708adfd413ecb45f466
Versioned packages: https://www.npmjs.com/package/lingotweaker-wasm/v/0.2.8 ; https://www.npmjs.com/package/lingotweaker-data-de/v/0.2.8 ; https://www.npmjs.com/package/lingotweaker-data-fr/v/0.2.8
LingoTweaker and reused LanguageTool resources are distributed under LGPL-2.1-or-later and other applicable licenses, see LingoTweaker-LICENSE.txt and LingoTweaker-THIRD_PARTY_NOTICES.md. LingoTweaker files are included unmodified. The user may replace the engine and data with compatible builds; source and build instructions are available upstream. The PoliceReport application code does not restrict reverse engineering of the library for modifications.

Demonstration only: fictional data exclusively. No professional validation or approval. Generic report structures and plausibility rules do not establish statutory or internal police requirements. Report, common data, persons and review edits are held in memory; editable templates and favorites persist in localStorage. Never enter confidential information in templates. No external library requests, backend, analytics or AI service during use; the service worker precaches an exact allowlist of release files, then serves controlled app requests from cache only and rejects unknown URLs and non-GET requests. The browser can still check for static program updates. The page CSP blocks network connections and form submissions. The proofreading worker reads only the release cache, and report, person, and review text are cleared on pagehide/reload. Spelling and autocomplete explicitly disabled in editable fields so browser cloud spell check is not requested; device/browser configuration remains outside the app's control. Offline use depends on browser cache retention and first successful loading.

## Development

`version.js` is the single source of truth for the release (cache name, asset list). Bump `v` there once per release. Unit tests for `features.js`: `node --test tests/features.test.js`.

Code style: `npx prettier --write .` (config in `.prettierrc.json`).
