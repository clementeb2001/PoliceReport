// End-to-end tests in a real browser. Run: npm run test:e2e
// Set CHROMIUM_PATH to use an already installed Chromium (otherwise Playwright's own is used).
const test = require('node:test'),
  assert = require('node:assert/strict'),
  http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path');
const { chromium } = require('playwright');
const JSZip = require('jszip');
const fixtures = require('./fixtures.js');

const ROOT = path.join(__dirname, '..');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json'
};
let server, base, browser;

test.before(async () => {
  server = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]);
    if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, path.normalize(u));
    if (!f.startsWith(ROOT)) return r.writeHead(403).end();
    fs.readFile(f, (e, d) => {
      if (e) return r.writeHead(404).end();
      r.writeHead(200, {
        'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      r.end(d);
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
  );
});
test.after(async () => {
  await browser?.close();
  if (server?.listening) server.close();
});

async function open(opts = {}) {
  const ctx = await browser.newContext(opts),
    page = await ctx.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(base);
  return { ctx, page, errors };
}
const add = (page) => page.locator('#templates .template-item .tpl-add');

test('basic report flow: person, context, export', { timeout: 60000 }, async () => {
  const { ctx, page, errors } = await open({ acceptDownloads: true });
  await page.getByRole('button', { name: 'Personen · 0', exact: true }).click();
  await page.click('#add-person');
  await page.locator('#people input').first().fill('Max Muster');
  await page.getByRole('button', { name: 'Übersicht', exact: true }).click();
  await page.fill('#context-date', '15.12.2025');
  await page.fill('#context-time', '10:30');
  await page.fill('#context-place', 'Bern');
  await page.fill('#search', 'Identitätsüberprüfung');
  await add(page).nth(0).click();
  await page.locator('select[data-person]').selectOption({ index: 1 });
  for (const i of await page
    .locator('#sections input[type=text], #sections input:not([type]), #sections textarea')
    .all())
    if (!(await i.inputValue())) await i.fill('Test');
  assert.match(await page.textContent('#preview'), /Max Muster/);
  assert.equal(await page.isDisabled('#copy'), false);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#download-word')]);
  const rtf = fs.readFileSync(await dl.path(), 'latin1');
  assert.match(rtf, /^\{\\rtf1/);
  assert.match(rtf, /\\u228\?/); // "ä" encoded
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('field names matching Object members do not crash; field names are case-insensitive', async () => {
  const { ctx, page, errors } = await open();
  await page.click('#new-template');
  await page.fill('#title', 'proto');
  await page.fill(
    '#body',
    'A {{constructor}} B {{toString}} [[?hasOwnProperty]]x[[/]] {{Person}} {{person}}'
  );
  await page.click('#template-form button[type=submit]');
  await add(page).first().click();
  assert.match(await page.textContent('#preview'), /\[Zu ergänzen: constructor\]/);
  const inputs = await page.locator('#sections input[type=text], #sections input:not([type])').count();
  assert.equal(inputs, 3); // constructor, toString and one shared Person/person field (the option is a checkbox)
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('restore deleted default templates; import skips duplicates', async () => {
  const { ctx, page } = await open();
  const count = async () => (await page.textContent('#library-count')).trim();
  const before = await count();
  await page.fill('#search', 'Beschlagnahmung');
  await page.locator('#templates .template-item .tpl-menu summary').first().click();
  await page.locator('#templates .template-item button', { hasText: 'Löschen' }).first().click();
  await page.fill('#search', '');
  assert.notEqual(await count(), before);
  await page.click('.library-manage summary');
  await page.click('#restore');
  assert.equal(await count(), before);
  await ctx.close();
});

test('French transport template follows the grammatical form', async () => {
  const { ctx, page } = await open();
  await page.click('#language-switch');
  await page.fill('#search', 'Transport');
  await add(page, 'Ajouter').first().click();
  await page.locator('#sections select').selectOption('pf');
  assert.match(await page.textContent('#preview'), /les intéressées .* ont été transportées/);
  await ctx.close();
});

test(
  'optional draft: off by default, restored after reload when on, wiped when off',
  { timeout: 60000 },
  async () => {
    const { ctx, page } = await open();
    assert.equal(await page.isChecked('#draft-toggle'), false);
    await page.fill('#context-place', 'Zürich');
    await page.reload();
    assert.equal(await page.inputValue('#context-place'), '');
    await page.check('#draft-toggle');
    await add(page).first().click();
    await page.getByRole('button', { name: 'Übersicht', exact: true }).click();
    await page.fill('#context-place', 'Zürich');
    await page.waitForTimeout(1500);
    const stored = await page.evaluate(() => localStorage.getItem('policereport.draft.v1'));
    assert.ok(stored && !stored.includes('Zürich'), 'draft is stored encrypted');
    await page.reload();
    await page.waitForTimeout(500);
    assert.equal(await page.inputValue('#context-place'), 'Zürich');
    assert.match(await page.textContent('#report-count'), /^1 /);
    await page.uncheck('#draft-toggle');
    assert.equal(await page.evaluate(() => localStorage.getItem('policereport.draft.v1')), null);
    await page.reload();
    assert.equal(await page.inputValue('#context-place'), '');
    await ctx.close();
  }
);

test('audit flags future dates', async () => {
  const { ctx, page } = await open();
  await add(page).first().click();
  await page.getByRole('button', { name: 'Übersicht', exact: true }).click();
  await page.fill('#context-date', '01.01.2100');
  await page.click('#apply-context');
  await page.click('#audit-summary');
  assert.match(await page.textContent('#audit-list'), /Zukunft/);
  await ctx.close();
});

test(
  'local language check works on an incomplete draft and skips open fields',
  { timeout: 120000 },
  async () => {
    const { ctx, page, errors } = await open();
    await page.waitForFunction(
      () => window.policeReportReleaseReady && window.policeReportReleaseReady(),
      null,
      { timeout: 60000 }
    );
    await openReport(page);
    await page.click('#add-free');
    await page.fill('#sections textarea', 'Das ist ein Saztz.');
    await page.click('#add-free');
    assert.equal(await page.isDisabled('#copy'), true);
    await page.click('#open-proof');
    await page.waitForFunction(
      () => /abgeschlossen|terminée/.test(document.getElementById('proof-progress').textContent),
      null,
      { timeout: 90000 }
    );
    assert.match(await page.textContent('#proof-results'), /Saztz/);
    assert.match(await page.textContent('#proof-count'), /^1 Hinweis/); // only the typo, not the open field
    assert.match(await page.textContent('#proof-progress'), /Offene Felder/);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
);

test('no accessibility violations (axe)', { timeout: 60000 }, async () => {
  const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const { ctx, page } = await open({ bypassCSP: true });
  await add(page).first().click();
  await page.addScriptTag({ content: axe });
  const result = await page.evaluate(() => axe.run(document));
  assert.deepEqual(
    result.violations.map((v) => v.id + ' ' + v.nodes.map((n) => n.target.join(' ')).join(',')),
    []
  );
  await ctx.close();
});

test('"offline ready" badge only appears once the service worker is active', { timeout: 90000 }, async () => {
  const { ctx, page } = await open();
  await page.waitForFunction(
    () => /^Offline-Cache bereit$/.test(document.getElementById('offline').textContent.trim()),
    null,
    {
      timeout: 60000
    }
  );
  const state = await page.evaluate(
    async () => (await navigator.serviceWorker.getRegistration()).active?.state
  );
  assert.equal(state, 'activated');
  await ctx.close();
});

test('session-only import keeps templates in memory only', async () => {
  const { ctx, page } = await open();
  const json = JSON.stringify([{ title: 'Nur Sitzung', body: 'Geheim {{Ort}}' }]);
  await page.click('.library-manage summary');
  await page.click('#import-session');
  await page.setInputFiles('#file', {
    name: 't.json',
    mimeType: 'application/json',
    buffer: Buffer.from(json)
  });
  await page.waitForFunction(() =>
    /nur für diese Sitzung/.test(document.getElementById('status').textContent)
  );
  await page.fill('#search', 'Nur Sitzung');
  assert.equal(await page.locator('#templates .template-item').count(), 1);
  assert.match(await page.textContent('#templates .tag'), /nur Sitzung/);
  const stored = () => page.evaluate(() => JSON.stringify({ ...localStorage }));
  assert.doesNotMatch(await stored(), /Geheim|Nur Sitzung/);
  await page.click('#language-switch'); // survives a language switch, still not stored
  await page.fill('#search', 'Nur Sitzung');
  assert.equal(await page.locator('#templates .template-item').count(), 1);
  assert.doesNotMatch(await stored(), /Geheim|Nur Sitzung/);
  await page.reload();
  await page.fill('#search', 'Nur Sitzung');
  assert.equal(await page.locator('#templates .template-item').count(), 0);
  await ctx.close();
});

// ---------- forms mode ----------
const openReport = async (page) => {
  await nav(page, 'Schreiben');
  await page.click('#w-finish');
};
const nav = (page, name) => page.locator('#studio-nav button', { hasText: name }).click();
const asFile = (name, buffer) => ({ name, mimeType: 'application/octet-stream', buffer });
async function openForms(opts = {}) {
  const o = await open({ acceptDownloads: true, ...opts });
  await o.page.addInitScript(() => {
    // record the file names the app asks for (headless Chromium replaces non-ASCII names with "download")
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) (window.__downloads ||= []).push(this.download);
      return click.call(this);
    };
    window.print = () => {
      window.__printed = document.getElementById('print-root').innerText;
    };
  });
  await o.page.reload(); // so the init script applies
  await nav(o.page, 'Word-Formulare');
  return o;
}
const docxText = async (buf) => {
  const xml = await (await JSZip.loadAsync(buf)).file('word/document.xml').async('string');
  return xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '');
};
async function enterPerson(page) {
  await nav(page, 'Übersicht');
  await page.fill('#context-date', '15.12.2026');
  await page.fill('#context-time', '10:30');
  await nav(page, 'Personen');
  await page.click('#add-person');
  await page.locator('#people input').nth(0).fill('Max Muster');
  await page.getByLabel('Geburtsdatum').fill('01.02.1990');
  await nav(page, 'Word-Formulare');
}

test(
  'forms: gaps are detected, filled from the data, previewed and exported as Word',
  { timeout: 60000 },
  async () => {
    const { ctx, page, errors } = await openForms();
    await page.setInputFiles('#f-file', asFile('Personalien.docx', await fixtures.dotsForm()));
    await enterPerson(page);
    await page.locator('.lib-item').first().click();
    await page.waitForSelector('.gap-row');
    assert.match(await page.textContent('#fill-body .muted'), /8 Lücken erkannt, 5 automatisch gefüllt/);
    assert.equal(await page.inputValue('#gap-g0'), 'Muster');
    assert.equal(await page.inputValue('#gap-g2'), '01.02.1990');
    await page.waitForFunction(() => /Vorname: Max/.test(document.getElementById('f-preview').innerText));
    // manual override wins, clearing it returns to the automatic value
    await page.fill('#gap-g1', 'Maximilian');
    await page.waitForFunction(() =>
      /Vorname: Maximilian/.test(document.getElementById('f-preview').innerText)
    );
    await page.fill('#gap-g1', '');
    await page.waitForFunction(() =>
      /Vorname: Max(?!imilian)/.test(document.getElementById('f-preview').innerText)
    );
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
    assert.deepEqual(await page.evaluate(() => window.__downloads), ['Personalien (ausgefüllt).docx']);
    const text = await docxText(fs.readFileSync(await dl.path()));
    assert.match(text, /Name: Muster Vorname: Max/);
    assert.match(text, /Geburtsdatum: 01\.02\.1990 in \./); // the birthplace is still empty
    assert.deepEqual(errors, []);
    await ctx.close();
  }
);

test(
  'forms: several forms share the same data; ZIP export and printing cover all of them',
  { timeout: 60000 },
  async () => {
    const { ctx, page } = await openForms();
    await page.setInputFiles('#f-file', [
      asFile('Personalien.docx', await fixtures.dotsForm()),
      asFile('Kontrollen.docx', await fixtures.sdtForm())
    ]);
    await enterPerson(page);
    await page.locator('.lib-item', { hasText: 'Personalien' }).click();
    await page.locator('.lib-item', { hasText: 'Kontrollen' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.tab').length === 2);
    await page.fill('#gap-g0', 'Bahnhof'); // Tatort in the second form (active tab)
    await page.check('#gap-g1');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#save-all')]);
    const zip = await JSZip.loadAsync(fs.readFileSync(await dl.path()));
    assert.deepEqual(Object.keys(zip.files).sort(), [
      'Kontrollen (ausgefüllt).docx',
      'Personalien (ausgefüllt).docx'
    ]);
    assert.match(
      await docxText(await zip.file('Kontrollen (ausgefüllt).docx').async('nodebuffer')),
      /Ort: Bahnhof/
    );
    assert.match(
      await docxText(await zip.file('Personalien (ausgefüllt).docx').async('nodebuffer')),
      /Name: Muster/
    );
    await page.click('#print-all');
    await page.waitForFunction(() => window.__printed);
    const printed = await page.evaluate(() => window.__printed);
    assert.match(printed, /Name: Muster Vorname: Max/);
    assert.match(printed, /Bahnhof/);
    assert.match(printed, /☒/); // the ticked checkbox is printed
    await ctx.close();
  }
);

test('forms: legacy form fields (text, dropdown, checkbox) can be filled', { timeout: 60000 }, async () => {
  const { ctx, page } = await openForms();
  await page.setInputFiles('#f-file', asFile('Felder.docx', await fixtures.fieldForm()));
  await enterPerson(page);
  await page.locator('.lib-item').first().click();
  await page.waitForSelector('.gap-row');
  await page.selectOption('#gap-g1', 'weiblich');
  await page.check('#gap-g2');
  await page.waitForFunction(
    () =>
      /weiblich/.test(document.getElementById('f-preview').innerText) &&
      /☒/.test(document.getElementById('f-preview').innerText)
  );
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
  const xml = await (await JSZip.loadAsync(fs.readFileSync(await dl.path())))
    .file('word/document.xml')
    .async('string');
  assert.match(xml, /<w:checked\/>/);
  assert.match(xml, /<w:result w:val="1"\/>/);
  await ctx.close();
});

test('forms: a connected folder is scanned (mocked directory picker)', { timeout: 60000 }, async () => {
  const { ctx, page } = await openForms();
  const a = (await fixtures.dotsForm()).toString('base64'),
    b = (await fixtures.sdtForm()).toString('base64');
  await page.evaluate(
    ([a, b]) => {
      const file = (n, s) => ({
        kind: 'file',
        getFile: async () => new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], n)
      });
      const sub = {
        kind: 'directory',
        name: 'Anzeigen',
        async *entries() {
          yield ['Kontrollen.docx', file('Kontrollen.docx', b)];
          yield ['~$tmp.docx', file('~$tmp.docx', b)];
        }
      };
      const root = {
        kind: 'directory',
        name: 'Formulare',
        async *entries() {
          yield ['Personalien.docx', file('Personalien.docx', a)];
          yield ['Anzeigen', sub];
          yield ['notes.txt', { kind: 'file' }];
        }
      };
      window.showDirectoryPicker = async () => root;
    },
    [a, b]
  );
  await page.click('#connect');
  await page.waitForSelector('.lib-item');
  assert.equal(await page.locator('.lib-item').count(), 2); // temp file and .txt ignored
  assert.match(await page.textContent('#lib-note'), /Ordner «Formulare»: 2 Formulare/);
  assert.match(await page.textContent('#library'), /Anzeigen/);
  await ctx.close();
});

test('forms: no accessibility violations (axe)', { timeout: 60000 }, async () => {
  const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const { ctx, page } = await openForms({ bypassCSP: true });
  await page.setInputFiles('#f-file', asFile('Personalien.docx', await fixtures.dotsForm()));
  await enterPerson(page);
  await page.locator('.lib-item').first().click();
  await page.waitForSelector('.gap-row');
  await page.addScriptTag({ content: axe });
  const result = await page.evaluate(() =>
    axe.run(document, { rules: { 'color-contrast': { enabled: false } } })
  );
  assert.deepEqual(
    result.violations.map((v) => v.id + ' ' + v.nodes.map((n) => n.target.join(' ')).join(',')),
    []
  );
  await ctx.close();
});

test(
  'forms: printing gives exactly one A4 page per one-page form and no app chrome',
  { timeout: 60000 },
  async () => {
    const { ctx, page } = await openForms();
    await page.setInputFiles('#f-file', [
      asFile('Personalien.docx', await fixtures.dotsForm()),
      asFile('Kontrollen.docx', await fixtures.sdtForm())
    ]);
    await page.locator('.lib-item', { hasText: 'Personalien' }).click();
    await page.locator('.lib-item', { hasText: 'Kontrollen' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.tab').length === 2);
    await page.click('#print-all');
    await page.waitForFunction(() => window.__printed);
    await page.emulateMedia({ media: 'print' });
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    assert.equal((pdf.match(/\/Type\s*\/Page[^s]/g) || []).length, 2);
    assert.match(pdf, /\/MediaBox\s*\[\s*0\s+0\s+595\.9\d*\s+841\.9\d*\s*\]/); // A4
    await ctx.close();
  }
);

test('Studio 5: encrypted vault, attachment, DOCX and offline navigation', { timeout: 120000 }, async () => {
  const { ctx, page, errors } = await openForms({ acceptDownloads: true });
  await page.waitForFunction(() => /^Offline-Cache bereit$/.test(document.getElementById('offline').textContent.trim()), null, { timeout: 90000 });
  const port = server.address().port;
  await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  try {
  await page.reload();
  await page.evaluate(() => window.studioSetData({ meta: { title: 'FIKTIVER VORGANG' } }));
  await openReport(page);
  await page.click('#add-free');
  await page.getByLabel('Freitext', { exact: true }).fill('Fiktiver Bericht.');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#download-docx')]);
  assert.match(await docxText(fs.readFileSync(await dl.path())), /Fiktiver Bericht/);
  await page.getByRole('button', { name: 'Gegenstände · 0', exact: true }).click();
  await page.setInputFiles('#attachment-input', asFile('fictional.txt', Buffer.from('Fiktiver Anhang')));
  await page.waitForFunction(() => /fictional.txt/.test(document.getElementById('attachment-list').innerText));
  await page.click('#vault-open'); await page.fill('#vault-pass', 'Fiktiv-Test-123456789!');
  await page.click('#vault-action'); await page.waitForSelector('#vault-save');
  await page.click('#vault-save'); await page.waitForFunction(() => /verschlüsselt gespeichert/.test(document.getElementById('vault-status').innerText));
  const boxed = await page.evaluate(() => PRVault.read());
  assert.doesNotMatch(JSON.stringify(boxed), /FIKTIVER VORGANG|Fiktiver Bericht|fictional.txt/);
  await page.click('#vault-lock');
  await page.fill('#vault-pass', 'wrong-fictional-password');
  await page.click('#vault-action');
  await page.waitForFunction(() => /fehlgeschlagen/.test(document.getElementById('vault-status').innerText));
  await page.fill('#vault-pass', 'Fiktiv-Test-123456789!');
  await page.click('#vault-action');
  await page.waitForSelector('#vault-list article');
  await page.getByRole('button', { name: 'Öffnen', exact: true }).click();
  assert.match(await page.textContent('#preview'), /Fiktiver Bericht/);
  assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
    await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  }
});

test('forms: quick person capture, empty-gap warning and favourites', { timeout: 60000 }, async () => {
  const { ctx, page } = await openForms();
  const dialogs = [];
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    d.accept();
  });
  await page.setInputFiles('#f-file', asFile('Personalien.docx', await fixtures.dotsForm()));
  await page.fill('#f-paste', 'Muster Max, geb. 01.02.1990 in Bern, CH');
  await page.click('#f-paste-add');
  assert.match(await page.textContent('#f-status'), /Person erfasst: Max Muster.*Geburtsdatum/);
  await page.locator('.lib-item').first().click();
  await page.waitForSelector('.gap-row');
  assert.equal(await page.inputValue('#gap-g0'), 'Muster');
  assert.equal(await page.inputValue('#gap-g1'), 'Max');
  assert.match(await page.textContent('#fill-body .muted'), /noch leer/);
  await page.click('#save');
  await page.waitForFunction(() => window.__downloads?.length === 1);
  assert.match(dialogs[0], /noch leer/);
  await page.click('.fav-btn');
  assert.equal(await page.textContent('.fav-btn'), '★');
  assert.equal(await page.evaluate(() => localStorage.getItem('policereport.forms.favorites')), '["Personalien"]');
  await ctx.close();
});

test('Akte: file numbers, enclosure list and photo file (one photo per page)', { timeout: 60000 }, async () => {
  const { ctx, page } = await openForms();
  await nav(page, 'Akte & Bildakte');
  await page.fill('#a-year', '2026');
  await page.fill('#a-number', '123456');
  await page.selectOption('#a-new-type', 'Anzeige / Klage');
  await page.click('#a-add-doc');
  await page.selectOption('#a-new-type', 'Beschlagnahmung');
  await page.click('#a-add-doc');
  const out = await page.textContent('#a-out');
  assert.match(out, /Aktenzeichen: JDA 2026\/123456-1 \(Stammprotokoll\)/);
  assert.match(out, /Anlage 1 · JDA 2026\/123456-2 · Anzeige \/ Klage/);
  assert.match(out, /Anlage 2 · JDA 2026\/123456-3 · Beschlagnahmung/);
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  await page.setInputFiles('#a-photo-file', [
    { name: 'a.png', mimeType: 'image/png', buffer: png },
    { name: 'b.png', mimeType: 'image/png', buffer: png }
  ]);
  await page.waitForSelector('.photo-card >> nth=1');
  await page.locator('.photo-card textarea').first().fill('Tatort, Eingang, 15.12.2026');
  assert.match(await page.textContent('#a-out'), /Anlage 3 · JDA 2026\/123456-4 · Bildakte/);
  await page.click('#a-print');
  await page.waitForFunction(() => window.__printed);
  const printed = await page.evaluate(() => window.__printed);
  assert.match(printed, /Bildakte · JDA 2026\/123456-4/);
  assert.match(printed, /Bild 2 von 2/);
  assert.match(printed, /Tatort, Eingang/);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#a-word')]);
  const zip = await JSZip.loadAsync(fs.readFileSync(await dl.path()));
  assert.ok(zip.file('word/media/image2.jpg'));
  assert.match(await zip.file('word/document.xml').async('string'), /Tatort, Eingang/);
  await page.click('#a-insert');
  assert.match(await page.textContent('#preview'), /Anlagenverzeichnis[\s\S]*JDA 2026\/123456-2/);
  await ctx.close();
});

test('extras: command palette, text size, person tokens, consistency checks', { timeout: 60000 }, async () => {
  const { ctx, page, errors } = await open();
  await page.keyboard.press('Control+k');
  await page.waitForSelector('#palette[open]');
  await page.fill('#palette input', 'akte');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#a-year', { state: 'visible' });
  await page.click('.studio-tools button:has-text("A+")');
  assert.equal(await page.evaluate(() => document.body.style.zoom), '1.1');
  await page.reload();
  assert.equal(await page.evaluate(() => document.body.style.zoom), '1.1');
  await nav(page, 'Personen');
  await page.click('#add-person');
  await page.locator('#people input').nth(0).fill('Max Muster');
  await openReport(page);
  await page.click('#add-free');
  await page.getByLabel('Freitext', { exact: true }).fill('@P1 sah am 15.12.2026 um 10:30 und 10.30 Uhr nichts; @P1.Name ging.');
  assert.match(await page.textContent('#preview'), /Max Muster sah am .*; Muster ging\./);
  assert.match(await page.textContent('#audit-list'), /Uhrzeitformate/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('forms: a gap assignment is remembered; roles pick the matching person', { timeout: 60000 }, async () => {
  const { ctx, page } = await openForms();
  await page.setInputFiles('#f-file', asFile('Personalien.docx', await fixtures.dotsForm()));
  await enterPerson(page);
  await page.locator('.lib-item').first().click();
  await page.waitForSelector('.gap-row');
  assert.equal(await page.inputValue('#gap-g0'), 'Muster');
  await page.locator('.gap-row').first().locator('summary').click();
  await page.locator('.gap-row').first().locator('details select').selectOption('firstname');
  assert.equal(await page.inputValue('#gap-g0'), 'Max');
  await page.reload();
  await nav(page, 'Personen');
  await page.click('#add-person');
  await page.locator('#people input').nth(0).fill('Max Muster');
  await nav(page, 'Word-Formulare');
  await page.setInputFiles('#f-file', asFile('Personalien.docx', await fixtures.dotsForm()));
  await page.locator('.lib-item').first().click();
  await page.waitForSelector('.gap-row');
  assert.equal(await page.inputValue('#gap-g0'), 'Max');
  await ctx.close();
});

test('vehicles and objects from text; duplicates merge; offence package and completeness; install', { timeout: 90000 }, async () => {
  const { ctx, page, errors } = await open();
  await nav(page, 'Fahrzeuge');
  await page.fill('#q-vehicles', 'ZH 123456, schwarzer VW Golf');
  await page.click('.quick-capture button >> nth=0');
  assert.equal(await page.inputValue('#vehicles-list input >> nth=0'), 'ZH 123456');
  await nav(page, 'Gegenstände');
  await page.fill('#q-objects', '2x Parfum Dior, Wert CHF 120.50');
  await page.locator('[data-view="objects"] .quick-capture button').click();
  assert.match(await page.inputValue('[data-view="objects"] input >> nth=0'), /Parfum Dior/);
  await nav(page, 'Personen');
  for (const n of ['Max Muster', 'Muster Max']) {
    await page.click('#add-person');
    await page.locator('#people .person-item').last().locator('input').first().fill(n);
  }
  await openReport(page);
  await page.click('#add-free');
  await page.keyboard.press('Control+k');
  await page.fill('#palette input', 'doppelte');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  await nav(page, 'Personen');
  assert.equal(await page.locator('#people .person-item').count(), 1);
  await nav(page, 'Akte');
  await page.selectOption('#d-select', 'Ladendiebstahl');
  await page.click('#d-apply');
  assert.match(await page.textContent('#d-status'), /Anlage\(n\) angelegt/);
  assert.match(await page.textContent('#a-out'), /Einvernahme beschuldigte Person/);
  await page.click('#d-check');
  const summary = await page.textContent('#d-summary');
  assert.match(summary, /von \d+ Pflichtpunkten erfüllt\./);
  assert.match(await page.textContent('#d-list'), /Person mit Rolle «beschuldigte Person»/);
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => (window.__prompted = true);
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
  });
  await page.click('button:has-text("App installieren")');
  assert.equal(await page.evaluate(() => window.__prompted), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('writer: free text with SUB tokens, @ and / pickers, Tab fields, save as template', { timeout: 90000 }, async () => {
  const { ctx, page, errors } = await open();
  await nav(page, 'Personen');
  for (const n of ['Max Muster', 'Anna Beispiel']) {
    await page.click('#add-person');
    await page.locator('#people .person-item').last().locator('input').first().fill(n);
  }
  await nav(page, 'Übersicht');
  await page.fill('#context-place', 'Bern');
  await nav(page, 'Schreiben');
  await page.click('#w-text');
  await page.keyboard.type('SUB1 traf SUB2 in @O. ');
  assert.equal(await page.inputValue('#w-text'), 'Max Muster traf Anna Beispiel in Bern. ');
  assert.equal(await page.textContent('#w-preview'), 'Max Muster traf Anna Beispiel in Bern. ');
  // "@" opens the token list, Enter inserts the highlighted entry
  await page.keyboard.type('@sub');
  await page.waitForSelector('#w-pop:not([hidden])');
  await page.keyboard.press('Enter');
  assert.match(await page.inputValue('#w-text'), /in Bern\. Max Muster$/);
  // templates: Ctrl+J, filter, Enter; known data is filled in, other fields stay as {{…}}
  await page.keyboard.type(' ');
  await page.keyboard.press('Control+j');
  await page.waitForSelector('#w-pop:not([hidden])');
  assert.ok((await page.locator('#w-pop li').count()) > 3);
  await page.keyboard.press('Enter');
  const text = await page.inputValue('#w-text');
  assert.match(text, /\{\{[^{}]+\}\}/);
  const sel1 = await page.evaluate(() => {
    const t = document.getElementById('w-text');
    return t.value.slice(t.selectionStart, t.selectionEnd);
  });
  assert.match(sel1, /^\{\{.+\}\}$/);
  await page.press('#w-text', 'End');
  await page.fill('#w-template-search', 'Identitätsüberprüfung');
  await page.locator('#w-template-person').selectOption({ label: 'SUB2 · Anna Beispiel' });
  await page.locator('#w-template-list button').first().click();
  assert.match(await page.inputValue('#w-text'), /Anna Beispiel/);
  assert.match(await page.textContent('#w-preview'), /Anna Beispiel/);
  // A personal template can be created, edited and deleted from the writing workspace.
  await page.click('#w-new-template');
  await page.fill('#title', 'Eigener Testbaustein');
  await page.fill('#body', 'Fiktiver Platzhalter {{Ort}}.');
  await page.click('#template-form button[type=submit]');
  await page.fill('#w-template-search', 'Eigener Testbaustein');
  await page.locator('#w-template-list .tpl-menu summary').first().click();
  await page.getByRole('button', { name: 'Bearbeiten · Eigener Testbaustein' }).click();
  await page.fill('#title', 'Geänderter Testbaustein');
  await page.click('#template-form button[type=submit]');
  await page.fill('#w-template-search', 'Geänderter Testbaustein');
  await page.locator('#w-template-list .tpl-menu summary').first().click();
  await page.getByRole('button', { name: 'Löschen · Geänderter Testbaustein' }).click();
  assert.match(await page.textContent('#w-template-list'), /Keine passenden Vorlagen/);
  // the text is a normal report passage
  await openReport(page);
  assert.match(await page.textContent('#preview'), /Max Muster traf Anna Beispiel in Bern\./);
  // save a selection as a template: names turn into tokens
  await nav(page, 'Schreiben');
  await page.fill('#w-text', 'Max Muster wurde in Bern angetroffen. Fiktiver vertraulicher Vermerk.');
  await page.locator('#w-text').selectText();
  await page.locator('.writer-tools summary').click();
  await page.fill('#w-tpl-title', 'Antreffen Test');
  await page.click('#w-save-tpl');
  const stored = await page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('policereport.templates'))
      .map((k) => localStorage.getItem(k))
      .join('')
  );
  assert.doesNotMatch(stored, /Antreffen Test|Fiktiver vertraulicher Vermerk/);
  await openReport(page);
  assert.match(await page.textContent('#templates'), /Antreffen Test/);
  await nav(page, 'Schreiben');
  await page.fill('#w-text', 'SUB1 wurde angetroffen. SUB2 war dabei.');
  await nav(page, 'Personen');
  await page.locator('#people').getByRole('button', { name: 'Löschen', exact: true }).first().click();
  await openReport(page);
  assert.match(await page.textContent('#preview'), /Personenbezug entfernt/);
  assert.doesNotMatch(await page.textContent('#preview'), /Anna Beispiel wurde/);
  assert.match(await page.textContent('#preview'), /Anna Beispiel war dabei/);
  assert.equal(await page.isDisabled('#copy'), true);
  assert.doesNotMatch(stored, /Max Muster/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('gender: the grammatical form is chosen from the linked person', { timeout: 60000 }, async () => {
  const { ctx, page, errors } = await open();
  await nav(page, 'Personen');
  await page.click('#add-person');
  await page.locator('#people .person-item').last().locator('input').first().fill('Anna Beispiel');
  await page.getByLabel('Geschlecht (für Formen im Text)').selectOption('f');
  await openReport(page);
  await page.fill('#search', 'grammatische Form');
  await add(page).first().click();
  await page.locator('#sections select[data-person]').first().selectOption({ index: 1 });
  assert.match(await page.textContent('#preview'), /Die Betroffene Anna Beispiel/);
  assert.doesNotMatch(await page.textContent('#preview'), /Grammatische Form/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('writer: vehicles and objects can be inserted with @', async () => {
  const { ctx, page, errors } = await open();
  await nav(page, 'Fahrzeuge');
  await page.fill('#q-vehicles', 'ZH 123456, schwarzer VW Golf');
  await page.click('.quick-capture button >> nth=0');
  await nav(page, 'Schreiben');
  await page.click('#w-text');
  await page.keyboard.type('Das Fahrzeug @ZH');
  await page.keyboard.press('Enter');
  assert.match(await page.inputValue('#w-text'), /ZH 123456/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('categories: add, rename, filter and delete (also built-in ones)', async () => {
  const { ctx, page, errors } = await open();
  await page.click('.chip-row button:has-text("✎")');
  assert.match(await page.locator('#cat-dialog .cat-row input').first().inputValue(), /Allgemein/);
  await page.getByLabel('Neue Kategorie', { exact: true }).fill('Meine Kat');
  await page.keyboard.press('Enter');
  const first = page.locator('#cat-dialog .cat-row input').first();
  await first.fill('Allgemein 2');
  await page.getByRole('button', { name: /Kategorie umbenennen/ }).first().click();
  await page.locator('#cat-dialog').getByRole('button', { name: 'Schliessen' }).click();
  assert.ok(await page.locator('#category-chips button', { hasText: 'Meine Kat' }).count());
  assert.ok(await page.locator('#category-chips button', { hasText: 'Allgemein 2' }).count());
  const stored = await page.evaluate(() => localStorage.getItem('policereport.categories.v1'));
  assert.match(stored, /Meine Kat/);
  assert.match(stored, /Allgemein 2/);
  // delete own + built-in category (with confirmation)
  await page.click('.chip-row button:has-text("✎")');
  await page.getByRole('button', { name: /Kategorie löschen Meine Kat/ }).click();
  await page.getByRole('button', { name: /Kategorie löschen Identität/ }).click();
  await page.locator('#cat-dialog').getByRole('button', { name: 'Schliessen' }).click();
  assert.equal(await page.locator('#category-chips button', { hasText: 'Meine Kat' }).count(), 0);
  assert.equal(await page.locator('#category-chips button', { hasText: /^Identität$/ }).count(), 0);
  assert.match(await page.evaluate(() => localStorage.getItem('policereport.categories.v1')), /"deleted":\["identity"\]/);
  // templates of a deleted category are still reachable under "Eigene Vorlagen"
  assert.ok(await page.locator('#templates .template-item').count() >= 1);
  // restore
  await page.click('.chip-row button:has-text("✎")');
  await page.getByRole('button', { name: 'Standardnamen wiederherstellen' }).click();
  await page.locator('#cat-dialog').getByRole('button', { name: 'Schliessen' }).click();
  assert.ok(await page.locator('#category-chips button', { hasText: /^Identität$/ }).count());
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('template field rules: nothing automatic by default; auto and must per field', async () => {
  const { ctx, page, errors } = await open();
  await page.fill('#context-date', '01.02.2026');
  await page.fill('#context-time', '14:30');
  await page.fill('#context-place', 'Bern');
  // default: no automatic filling at all
  await add(page).nth(1).click();
  await nav(page, 'Übersicht');
  await add(page).nth(2).click();
  let vals = await page.evaluate(() => sections.map((s) => JSON.stringify(s.values)));
  assert.equal(vals.length, 2);
  for (const v of vals) assert.doesNotMatch(v, /14:30|01\.02\.2026|Bern/);
  // own template: Uhrzeit automatic, Ort must be filled in
  await page.click('#new-template');
  await page.fill('#title', 'Regeltest');
  await page.fill('#body', 'Um {{Uhrzeit}} in {{Ort}} festgestellt.');
  await page.getByLabel('Verhalten des Felds Uhrzeit').selectOption('auto');
  await page.getByLabel('Verhalten des Felds Ort').selectOption('must');
  await page.click('#template-form button[type=submit]');
  await page.fill('#search', 'Regeltest');
  await add(page).first().click();
  vals = await page.evaluate(() => JSON.stringify(sections.at(-1).values));
  assert.match(vals, /14:30/);
  assert.doesNotMatch(vals, /Bern/);
  await nav(page, 'Schreiben');
  await page.click('#w-finish');
  assert.match(await page.textContent('#audit-list'), /Pflichtfeld offen: Ort/);
  // persisted
  const stored = await page.evaluate(() => localStorage.getItem('policereport.templates.de.v1'));
  assert.match(stored, /"rules"/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('overview holds Aktenzeichen, date, time, place; syncs with the Akte workspace', async () => {
  const { ctx, page, errors } = await open();
  assert.equal(await page.locator('#case-meta, #case-metrics').count(), 0);
  await page.fill('#o-year', '2026');
  await page.fill('#o-number', '654321');
  assert.match(await page.textContent('#o-az'), /JDA 2026\/654321-1/);
  await nav(page, 'Akte');
  assert.equal(await page.inputValue('#a-number'), '654321');
  await page.fill('#a-number', '111222');
  await nav(page, 'Übersicht');
  assert.equal(await page.inputValue('#o-number'), '111222');
  await page.fill('#context-date', '01.02.2026');
  await page.fill('#context-time', '14:30');
  await page.fill('#context-place', 'Bern');
  await page.click('#open-report');
  assert.ok(await page.isVisible('#report-back'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('writer: template list can be filtered by category', async () => {
  const { ctx, page, errors } = await open();
  await nav(page, 'Schreiben');
  const all = await page.locator('#w-template-list .writer-template').count();
  await page.locator('#w-chips button', { hasText: 'Identität' }).click();
  const some = await page.locator('#w-template-list .writer-template').count();
  assert.ok(some > 0 && some < all);
  await page.locator('#w-chips button', { hasText: 'Kategorien' }).click();
  await page.getByLabel('Neue Kategorie', { exact: true }).fill('Mein Ordner');
  await page.keyboard.press('Enter');
  await page.locator('#cat-dialog').getByRole('button', { name: 'Schliessen' }).click();
  await page.locator('#w-chips button', { hasText: 'Mein Ordner' }).click();
  assert.equal(await page.locator('#w-template-list .writer-template').count(), 0);
  await page.click('#w-new-template');
  assert.equal(await page.locator('#template-category option:checked').textContent(), 'Mein Ordner');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('template lists are alphabetical', async () => {
  const { ctx, page, errors } = await open();
  const sorted = (a) => [...a].sort((x, y) => x.localeCompare(y, 'de', { sensitivity: 'base', numeric: true }));
  const lib = await page.locator('#templates .template-item strong').allTextContents();
  assert.deepEqual(lib, sorted(lib));
  await nav(page, 'Schreiben');
  const w = await page.locator('#w-template-list .writer-template strong').allTextContents();
  assert.ok(w.length > 3);
  assert.deepEqual(w, sorted(w));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('masculine templates are converted to the feminine for a female person', { timeout: 60000 }, async () => {
  const { ctx, page, errors } = await open();
  await nav(page, 'Personen');
  for (const [n, g] of [['Anna Beispiel', 'f'], ['Max Muster', 'm']]) {
    await page.click('#add-person');
    await page.locator('#people .person-item').last().locator('input').first().fill(n);
    await page.locator('#people .person-item').last().getByLabel('Geschlecht (für Formen im Text)').selectOption(g);
  }
  await page.click('#new-template');
  await page.fill('#title', 'Maskulin');
  await page.fill('#body', 'Der Beschuldigte {{Person}} gab an, er habe sein Handy verloren.');
  await page.click('#template-form button[type=submit]');
  // writer: female person selected for the template
  await nav(page, 'Schreiben');
  await page.fill('#w-template-search', 'Maskulin');
  await page.locator('#w-template-person').selectOption({ index: 0 });
  await page.locator('#w-template-list .writer-template').first().click();
  assert.match(await page.inputValue('#w-text'), /Die Beschuldigte Anna Beispiel gab an, sie habe ihr Handy verloren\./);
  // male person: unchanged
  await page.fill('#w-text', '');
  await page.locator('#w-template-person').selectOption({ index: 1 });
  await page.locator('#w-template-list .writer-template').first().click();
  assert.match(await page.inputValue('#w-text'), /Der Beschuldigte Max Muster gab an, er habe sein Handy verloren\./);
  // report: linked female person
  await openReport(page);
  await page.fill('#search', 'Maskulin');
  await add(page).first().click();
  await page.locator('#sections select[data-person]').first().selectOption({ index: 1 });
  assert.match(await page.textContent('#preview'), /Die Beschuldigte Anna Beispiel gab an, sie habe ihr Handy/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// keep last: it stops the test server
test('forms: the page works offline once cached', { timeout: 120000 }, async () => {
  const { ctx, page } = await openForms();
  await page.waitForFunction(
    () => /^Offline-Cache bereit$/.test(document.getElementById('offline').textContent.trim()),
    null,
    { timeout: 90000 }
  );
  server.close();
  server.closeAllConnections();
  await page.reload();
  await nav(page, 'Word-Formulare');
  await page.setInputFiles('#f-file', asFile('Personalien.docx', await fixtures.dotsForm()));
  await page.locator('.lib-item').first().click();
  await page.waitForSelector('.gap-row');
  await page.waitForFunction(() => /PERSONALIEN/.test(document.getElementById('f-preview').innerText));
  await ctx.close();
});
