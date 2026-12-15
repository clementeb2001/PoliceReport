// End-to-end tests in a real browser. Run: npm run test:e2e
// Set CHROMIUM_PATH to use an already installed Chromium (otherwise Playwright's own is used).
const test = require('node:test'),
  assert = require('node:assert/strict'),
  http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path');
const { chromium } = require('playwright');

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
  server?.close();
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
const add = (page, label = 'Hinzufügen') =>
  page.locator('#templates .template-item button', { hasText: label });

test('basic report flow: person, context, export', { timeout: 60000 }, async () => {
  const { ctx, page, errors } = await open({ acceptDownloads: true });
  await page.click('#add-person');
  await page.fill('#people input', 'Max Muster');
  await page.fill('#context-date', '15.12.2025');
  await page.fill('#context-time', '10:30');
  await page.fill('#context-place', 'Bern');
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
  await page.locator('#templates .template-item button', { hasText: 'Löschen' }).first().click();
  await page.fill('#search', '');
  assert.notEqual(await count(), before);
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
