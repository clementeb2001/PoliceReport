'use strict';
// Single source of truth for the release. Bump `v` (and `cache`) once per release.
(() => {
  const v = '53',
    cache = 'policereport-studio-3.1-v' + v;
  self.PR_RELEASE = {
    v,
    cache,
    previous: 'policereport-studio-3.1-v' + (v - 1),
    assets: [
      './local-model.js?v=' + v,
      './proof-worker.js','./lt_wasm.js','./lt_wasm_bg.wasm','./de.pack.gz','./fr.pack.gz',
      './',
      './index.html',
      './version.js',
      './schreiben.css?v=' + v,
      './data.js?v=' + v,
      './checks.js?v=' + v,
      './features.js?v=' + v,
      './schreiben.js?v=' + v,
      './vendor/jszip.min.js?v=' + v,
      './manifest.webmanifest',
      './icon.svg?v=' + v,
      './icon-192.png?v=' + v,
      './icon-512.png?v=' + v,
      './icon-maskable-512.png?v=' + v
    ],
    legacy: []
  };
})();
