'use strict';
// Single source of truth for the release. Bump `v` (and `cache`) once per release.
(() => {
  const v = '11',
    cache = 'policereport-studio-3.1-v' + v;
  self.PR_RELEASE = {
    v,
    cache,
    previous: 'policereport-studio-3.1-v' + (v - 1),
    assets: [
      './',
      './index.html',
      './formulare.html',
      './version.js',
      './style.css?v=' + v,
      './app.js?v=' + v,
      './studio.js?v=' + v,
      './features.js?v=' + v,
      './docx-forms.js?v=' + v,
      './forms-data.js?v=' + v,
      './forms.js?v=' + v,
      './forms.css?v=' + v,
      './vendor/jszip.min.js?v=' + v,
      './vendor/docx-preview.min.js?v=' + v,
      './data.js?v=' + v,
      './export.js?v=' + v,
      './draft.js?v=' + v,
      './proof-ui.js?v=' + v,
      './proof-worker.js?v=' + v,
      './manifest.webmanifest',
      './icon.svg?v=' + v,
      './lt_wasm.js',
      './lt_wasm_bg.wasm',
      './de.pack.gz',
      './fr.pack.gz'
    ],
    legacy: [
      './style.css?v=' + (v - 1),
      './app.js?v=' + (v - 1),
      './features.js?v=' + (v - 1),
      './proof-ui.js?v=' + (v - 1),
      './proof-worker.js?v=' + (v - 1),
      './icon.svg?v=' + (v - 1)
    ]
  };
})();

