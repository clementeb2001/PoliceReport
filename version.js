'use strict';
// Single source of truth for the release. Bump `v` (and `cache`) once per release.
(() => {
  const v = '69',
    cache = 'policereport-studio-3.1-v' + v;
  self.PR_RELEASE = {
    v,
    cache,
    previous: 'policereport-studio-3.1-v' + (v - 1),
    assets: [
      './local-model.js?v=' + v,
      './proof-worker.js',
      './lt_wasm.js',
      './lt_wasm_bg.wasm',
      './de.pack.gz',
      './fr.pack.gz',
      './',
      './index.html',
      './version.js',
      './schreiben.css?v=' + v,
      './data.js?v=' + v,
      './text.js?v=' + v,
      './amtsstil.js?v=' + v,
      './hinweise.js?v=' + v,
      './schutz.js?v=' + v,
      './word.js?v=' + v,
      './sicherung.js?v=' + v,
      './ki.js?v=' + v,
      './entwurf.js?v=' + v,
      './studio.js?v=' + v,
      './vendor/qrcode.min.js?v=' + v,
      './vendor/jsqr.min.js?v=' + v,
      './sitzung.js?v=' + v,
      './uebergabe.js?v=' + v,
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
  self.PR_RELEASE.legacy = self.PR_RELEASE.assets
    .filter(path=>path.endsWith('?v='+v))
    .map(path=>path.replace('?v='+v,'?v='+(Number(v)-1)));
})();
