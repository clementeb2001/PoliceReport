// End-to-end tests of the writing page (Playwright, headless Chromium).
const test = require('node:test'),
  assert = require('node:assert/strict'),
  http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path'),
  { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json'
};
let server, base, browser;
test.before(async () => {
  server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const f = path.join(root, p === '/' ? 'index.html' : p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return res.writeHead(404).end();
    res
      .writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' })
      .end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
test.after(async () => {
  await browser?.close();
  server?.close();
});
async function open() {
  const ctx = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: 1400, height: 900 },
    serviceWorkers: 'block'
  });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.accept());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await page.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  page.errors = errors;
  return page;
}
const addPerson = async (page, name, gender, extra = {}) => {
  if (!(await page.isVisible('#p-add'))) await page.click('#toggle-data');
  await page.click('#p-add');
  const i = (await page.locator('.person').count()) - 1;
  const box = page.locator('.person').nth(i);
  await box.getByLabel('Name (Nachname Vorname)').fill(name);
  if (gender) await box.getByLabel(/Geschlecht/).selectOption(gender);
  for (const [label, v] of Object.entries(extra)) await box.getByLabel(label).fill(v);
};
const template = (page, title) => page.locator('.tpl', { hasText: title }).locator('.tpl-add');

test('opens straight in the editor without errors', async () => {
  const page = await open();
  assert.equal(await page.locator('#text').isVisible(), true);
  assert.equal(await page.locator('nav').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('templates are listed alphabetically, favourites first', async () => {
  const page = await open();
  const titles = await page.locator('.tpl-add').allTextContents();
  const sorted = [...titles].sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base', numeric: true }));
  assert.deepEqual(titles, sorted);
  const last = titles.at(-1);
  await page
    .locator('.tpl', { hasText: last })
    .getByRole('button', { name: /Favorit/ })
    .click();
  assert.equal(await page.locator('.tpl-add').first().textContent(), last);
  await page.context().close();
});

test('inserting a template fills person, date, time, place only when the rule says auto', async () => {
  const page = await open();
  await addPerson(page, 'Muster Hans', 'm');
  await page.fill('#h-date', '15.12.2026');
  await page.fill('#h-place', 'Bern');
  await template(page, 'Identitätsüberprüfung').first().click();
  const v = await page.inputValue('#text');
  assert.match(v, /Muster Hans/);
  assert.match(v, /\{\{Datum\}\}/, 'date stays open without an auto rule');
  await page.context().close();
});

test('auto rule fills date/time/place from the header', async () => {
  const page = await open();
  await page.fill('#h-date', '15.12.2026');
  await page.fill('#h-time', '10:30');
  await page.fill('#h-place', 'Bern');
  await page.getByRole('button', { name: '+ Neu' }).click();
  await page.fill('#e-title', 'Kurztest');
  await page.fill('#e-body', 'Am {{Datum}} um {{Uhrzeit}} in {{Ort}} geschah {{Ereignis}}.');
  await page.getByLabel('Regel für Feld Datum').selectOption('auto');
  await page.getByLabel('Regel für Feld Uhrzeit').selectOption('auto');
  await page.getByLabel('Regel für Feld Ort').selectOption('auto');
  await page.getByLabel('Regel für Feld Ereignis').selectOption('must');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await template(page, 'Kurztest').click();
  assert.equal(await page.inputValue('#text'), 'Am 15.12.2026 um 10:30 in Bern geschah {{Ereignis}}.');
  assert.equal(await page.locator('#next-field').isDisabled(), false);
  await page.context().close();
});

test('a female person turns a masculine template feminine, also for interpreters', async () => {
  const page = await open();
  await addPerson(page, 'Muster Anna', 'f');
  await page.getByRole('button', { name: '+ Neu' }).click();
  await page.fill('#e-title', 'Zeuge');
  await page.fill('#e-body', 'Der Zeuge {{Person}} erklärte, der Dolmetscher habe er verstanden. Er unterschrieb.');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await template(page, 'Zeuge').click();
  const v = await page.inputValue('#text');
  assert.match(v, /Die Zeugin Muster Anna/);
  assert.match(v, /die Dolmetscherin/i);
  assert.match(v, /Sie unterschrieb/);
  await page.context().close();
});

test('@ inserts persons, personalia and vehicles; / inserts a template', async () => {
  const page = await open();
  await addPerson(page, 'Muster Hans', 'm', { Geburtsdatum: '01.02.1980', Anschrift: 'Bern' });
  await page.click('#v-add');
  await page.getByPlaceholder(/VW Golf/).fill('VW Golf, schwarz (BE 123456)');
  await page.click('#text');
  await page.keyboard.type('Beteiligt: @');
  assert.equal(await page.locator('#pop').isVisible(), true);
  await page.keyboard.type('FZG');
  // Return to the editor before the previous blur timer expires.
  await page.evaluate(() => {
    const t = document.querySelector('#text');
    t.blur();
    t.focus();
  });
  await page.waitForTimeout(170);
  assert.equal(await page.locator('#pop').isVisible(), true);
  await page.keyboard.press('Enter');
  assert.match(await page.inputValue('#text'), /VW Golf, schwarz \(BE 123456\)/);
  await page.keyboard.type(' und @Personalien');
  await page.keyboard.press('Enter');
  assert.match(await page.inputValue('#text'), /Muster Hans, geb\. 01\.02\.1980, wohnhaft Bern/);
  await page.keyboard.press('Enter');
  await page.keyboard.type('/Anhörung');
  await page.keyboard.press('Enter');
  assert.match(await page.inputValue('#text'), /erklärte Muster Hans in/);
  await page.context().close();
});

test('Tab jumps to the next open field', async () => {
  const page = await open();
  await page.fill('#text', 'Vorne {{Eins}} Mitte {{Zwei}} Ende');
  await page.click('#text');
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('Tab');
  assert.equal(
    await page.evaluate(() => {
      const t = document.getElementById('text');
      return t.value.slice(t.selectionStart, t.selectionEnd);
    }),
    '{{Eins}}'
  );
  await page.keyboard.press('Tab');
  assert.equal(
    await page.evaluate(() => {
      const t = document.getElementById('text');
      return t.value.slice(t.selectionStart, t.selectionEnd);
    }),
    '{{Zwei}}'
  );
  await page.context().close();
});

test('categories can be added, renamed, deleted and filter the list', async () => {
  const page = await open();
  await page.getByRole('button', { name: '✎ Kategorien' }).click();
  await page.fill('#cat-new', 'Verkehr');
  await page.keyboard.press('Enter');
  const input = page.locator('#cat-dialog .cat-list input').last();
  await input.fill('Straßenverkehr');
  await page.locator('#cat-dialog .cat-list li').last().getByRole('button', { name: 'Umbenennen' }).click();
  await page.locator('#cat-dialog').getByRole('button', { name: 'Schließen' }).click();
  assert.equal(await page.locator('.chip', { hasText: 'Straßenverkehr' }).count(), 1);
  await page.getByRole('button', { name: '+ Neu' }).click();
  await page.fill('#e-title', 'Unfall');
  await page.fill('#e-body', 'Unfall bei {{Ort}}.');
  await page.selectOption('#e-cat', { label: 'Straßenverkehr' });
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.locator('.chip', { hasText: 'Straßenverkehr' }).click();
  assert.deepEqual(await page.locator('.tpl-add').allTextContents(), ['Unfall']);
  await page.getByRole('button', { name: '✎ Kategorien' }).click();
  await page
    .locator('#cat-dialog .cat-list li', { hasText: '' })
    .filter({ has: page.locator('input[value="Straßenverkehr"]') })
    .getByRole('button', { name: 'Löschen' })
    .click();
  await page.locator('#cat-dialog').getByRole('button', { name: 'Schließen' }).click();
  assert.equal(await page.locator('.chip', { hasText: 'Straßenverkehr' }).count(), 0);
  assert.ok((await page.locator('.tpl-add').count()) > 3, 'list is back to all templates');
  await page.context().close();
});

test('French switches the template set', async () => {
  const page = await open();
  await page.click('#lang-fr');
  assert.ok((await page.locator('.tpl-add').allTextContents()).some((t) => /Audition/.test(t)));
  await page.click('#lang-de');
  assert.ok((await page.locator('.tpl-add').allTextContents()).some((t) => /Anhörung/.test(t)));
  await page.context().close();
});

test('word export builds a docx with header and expanded text', async () => {
  const page = await open();
  await addPerson(page, 'Muster Hans', 'm');
  await page.fill('#h-number', '123456');
  await page.fill('#h-place', 'Bern');
  await page.fill('#text', 'SUB1 erschien. @O ist der Ort.');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#do-word')]);
  const file = await dl.path();
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /JDA \d{4}\/123456-1/);
  assert.match(xml, /Muster Hans erschien\. Bern ist der Ort\./);
  assert.match(dl.suggestedFilename(), /\.docx$/);
  await page.context().close();
});

test('print sheet carries the header and the text', async () => {
  const page = await open();
  await page.fill('#h-number', '000321');
  await page.fill('#text', 'Hallo Welt');
  await page.evaluate(() => (window.print = () => {}));
  await page.click('#do-print');
  const sheet = await page.inputValue('#text');
  assert.equal(sheet, 'Hallo Welt');
  assert.match(await page.locator('#print-sheet').textContent(), /JDA \d{4}\/000321-1[\s\S]*Hallo Welt/);
  await page.context().close();
});

test('nothing of the case is stored in the browser', async () => {
  const page = await open();
  await addPerson(page, 'Geheim Gerda', 'f');
  await page.fill('#text', 'Streng vertraulicher Inhalt Geheim Gerda');
  const dump = await page.evaluate(
    () => JSON.stringify({ ...localStorage }) + JSON.stringify(Object.keys(sessionStorage))
  );
  assert.doesNotMatch(dump, /Geheim|vertraulich/);
  await page.context().close();
});

test('axe finds no violations (light and dark)', async () => {
  const page = await open();
  const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.evaluate(axe);
    const r = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
    assert.deepEqual(
      r.violations.map((v) => v.id + ' ' + v.nodes.map((n) => n.target.join(' ')).join('|')),
      [],
      scheme
    );
  }
  await addPerson(page, 'A', 'f');
  await page.getByRole('button', { name: '✎ Kategorien' }).click();
  await page.evaluate(axe);
  const r = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
  assert.deepEqual(
    r.violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
    []
  );
  await page.context().close();
});

test('shortcuts, stable references, focus and encrypted recovery', async () => {
  const page = await open();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'text');
  await addPerson(page, 'Muster Alpha', 'm', { Geburtsdatum: '01.01.1990' });
  await addPerson(page, 'Test Beta', 'f');
  await page.click('#v-add');
  await page.getByPlaceholder(/VW Golf/).fill('Testauto');
  await page.click('#o-add');
  await page.getByPlaceholder(/Mobiltelefon/).fill('Testkoffer');
  await page.fill('#h-place', 'Testort');
  await page.click('#text');
  await page.keyboard.type('SUB1 @SUB1 @P2 @FZG1, GEG1 @O SUB1.geb ');
  assert.equal(
    await page.inputValue('#text'),
    'Muster Alpha Muster Alpha Test Beta Testauto, Testkoffer Testort 01.01.1990 '
  );
  await page.click('[aria-label="SUB1 entfernen"]');
  await page.fill('#text', '@SUB1 SUB2');
  assert.equal(await page.inputValue('#text'), '@SUB1 Test Beta');
  await page.click('#toggle-focus');
  assert.equal(await page.locator('.lib').isVisible(), false);
  await page.keyboard.press('Escape');
  await page.click('#draft');
  await page.fill('#password', 'Testwert-12345');
  await page.click('#unlock');
  await page.waitForFunction(() => document.querySelector('#draft').textContent.includes('gesichert'));
  await page.fill('#text', 'Testinhalt Beta');
  await page.waitForFunction(() => document.querySelector('#draft').textContent.includes('gesichert'));
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /Testinhalt|Beta|Testort|Testwert/);
  await page.reload();
  await page.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  await page.click('#draft');
  await page.fill('#password', 'Falscher-Wert');
  await page.click('#unlock');
  await page.waitForSelector('#unlock:enabled');
  assert.equal(await page.inputValue('#text'), '');
  await page.fill('#password', 'Testwert-12345');
  await page.click('#unlock');
  await page.waitForFunction(() => document.querySelector('#text').value === 'Testinhalt Beta');
  assert.equal(await page.inputValue('#h-place'), 'Testort');
  await page.click('#draft');
  await page.click('#erase');
  assert.equal(await page.evaluate(() => localStorage.getItem('pr.encrypted.1')), null);
  await page.fill('#text', '@SUB1 @FZG9');
  assert.equal(await page.inputValue('#text'), '@SUB1 @FZG9');
  await page.click('#lang-fr');
  assert.equal(await page.innerText('#ed-title'), 'Texte du rapport');
  await page.click('#lang-de');
  assert.equal(await page.innerText('#ed-title'), 'Protokolltext');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
test('search, zoom and compact layout preserve the document', async () => {
  const page = await open();
  const sentence = 'Testfall A. Testfall B.';
  await page.fill('#text', sentence);
  await page.click('#find');
  await page.fill('#query', 'Testfall');
  assert.equal(await page.innerText('#found'), '1 / 2');
  await page.click('#next');
  assert.equal(await page.innerText('#found'), '2 / 2');
  await page.click('#end-find');
  await page.click('#larger');
  assert.equal(await page.locator('#text').evaluate((el) => getComputedStyle(el).fontSize), '18px');
  await page.click('#toggle-focus');
  await page.click('#toggle-focus');
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow ' + width);
  }
  assert.equal(await page.inputValue('#text'), sentence);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
test('local AI adapter with simulated model: installation, review, undo and protected facts', async () => {
  const page = await open();
  await page.context().setOffline(true);
  const requests = [];
  page.on('request', (r) => {
    if (!/icon\.svg/.test(r.url())) requests.push(r.url());
  });
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'userAgentData', { value: { brands: [{ brand: 'Google Chrome' }] } });
    window.calls = [];
    window.modelState = 'downloadable';
    Object.defineProperty(window, 'LanguageModel', {
      value: {
        availability: async () => window.modelState,
        create: async (options) => {
          window.calls.push(JSON.stringify(options));
          window.modelState = 'available';
          return {
            destroy() {},
            async prompt(text) {
              window.calls.push(text);
              return window.proposal;
            }
          };
        }
      }
    });
  });
  const doc = 'Nicht ausgewählt.\nWir kamen um 12:30 an.';
  await page.fill('#text', doc);
  await page.click('#rewrite');
  await page.click('#ai-install');
  await page.waitForSelector('#ai-run');
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(window.calls)), /12:30|ausgewählt/);
  await page.evaluate(() => (window.proposal = 'Ankunft um 13:30.'));
  await page.click('#ai-run');
  await page.waitForSelector('#ai-output');
  assert.equal(await page.isVisible('#ai-take'), false);
  assert.match(await page.innerText('#ai-state'), /gesperrt/);
  await page.evaluate(() => (window.proposal = 'Um 12:30 kamen wir an.'));
  await page.click('#ai-run');
  await page.waitForSelector('#ai-take');
  assert.equal(await page.inputValue('#text'), doc);
  assert.equal(await page.evaluate(() => window.calls.at(-1)), 'Wir kamen um 12:30 an.');
  await page.click('#ai-take');
  assert.equal(await page.inputValue('#text'), 'Nicht ausgewählt.\nUm 12:30 kamen wir an.');
  await page.click('#undo-ai');
  assert.equal(await page.inputValue('#text'), doc);
  await page.fill('#text', 'MÜLLER war bei ACME.');
  await page.click('#rewrite');
  await page.evaluate(() => (window.proposal = 'Müller befand sich bei Acme.'));
  await page.click('#ai-run');
  await page.waitForSelector('#ai-take');
  assert.equal(await page.innerText('#ai-output'), 'MÜLLER befand sich bei ACME.');
  await page.evaluate(() => (window.proposal = 'Meyer befand sich bei ACME.'));
  await page.click('#ai-run');
  await page.waitForFunction(() => document.querySelector('#ai-state').innerText.includes('gesperrt'));
  assert.equal(await page.isVisible('#ai-take'), false);
  await page.keyboard.press('Escape');
  await page.click('#lang-fr');
  await page.fill('#text', 'Il a dit «bonjour».');
  await page.click('#rewrite');
  await page.evaluate(() => (window.proposal = 'Il a dit «bonsoir».'));
  await page.click('#ai-run');
  await page.waitForSelector('#ai-output');
  assert.match(await page.innerText('#ai-state'), /bloquée/);
  assert.equal(await page.isVisible('#ai-take'), false);
  await page.keyboard.press('Escape');
  await page.fill('#text', 'Arrivée à 12:30.');
  await page.click('#rewrite');
  await page.evaluate(() => (window.proposal = 'Nous arrivons à 12h30.'));
  await page.click('#ai-run');
  await page.waitForSelector('#ai-take');
  assert.equal(await page.innerText('#ai-output'), 'Nous arrivons à 12:30.');
  await page.keyboard.press('Escape');
  await page.fill('#text', 'On est arrivé à la gare à 12:30 et on a parlé avec le témoin.');
  await page.click('#rewrite');
  await page.evaluate(() => (window.proposal = 'Nous avons arrêté à 12:30 et avons discuté avec le témoin.'));
  await page.click('#ai-run');
  await page.waitForSelector('#ai-output');
  assert.match(await page.innerText('#ai-state'), /bloquée/);
  assert.equal(await page.isVisible('#ai-take'), false);
  await page.keyboard.press('Escape');
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /12:30|bonjour/);
  assert.deepEqual(requests, []);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
test('word export removes characters that are invalid in XML', async () => {
  const page = await open();
  await page.evaluate(() => {
    const t = document.getElementById('text');
    t.value = 'A\u000Cb\u0001c';
    t.dispatchEvent(new Event('input'));
  });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#do-word')]);
  const JSZip = require('jszip');
  const xml = await (await JSZip.loadAsync(fs.readFileSync(await dl.path()))).file('word/document.xml').async('string');
  assert.match(xml, />Abc</);
  assert.doesNotMatch(xml, /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/);
  await page.context().close();
});

test('template backup restores custom categories and lands in its language', async () => {
  const page = await open();
  const file = path.join(require('node:os').tmpdir(), 'pr-backup-' + process.pid + '.json');
  fs.writeFileSync(
    file,
    JSON.stringify({
      lang: 'fr',
      categories: { custom: [{ id: 'c-abcd12', name: 'Circulation' }], renamed: {}, deleted: [] },
      templates: [{ id: 'x-1', title: 'Accident test', body: 'Accident à {{lieu}}.', category: 'c-abcd12' }]
    })
  );
  await page.locator('summary', { hasText: 'Sichern' }).click();
  await page.setInputFiles('#tpl-file', file);
  await page.waitForFunction(() => /Sicherung geladen/.test(document.getElementById('status').textContent));
  assert.equal(await page.locator('.tpl-add', { hasText: 'Accident test' }).count(), 0);
  await page.click('#lang-fr');
  await page.locator('.chip', { hasText: 'Circulation' }).click();
  assert.deepEqual(await page.locator('.tpl-add').allTextContents(), ['Accident test']);
  fs.unlinkSync(file);
  await page.context().close();
});

test('own text becomes a template with case data turned into fields', async () => {
  const page = await open();
  await addPerson(page, 'Muster Hans', 'm', { Geburtsdatum: '01.02.1980' });
  await page.fill('#h-date', '15.12.2026');
  await page.fill('#h-time', '10:30');
  await page.fill('#h-place', 'Bern');
  await page.fill(
    '#text',
    'Erste Zeile.\nAm 15.12.2026 um 10:30 wurde Muster Hans (geb. 01.02.1980) in Bern kontrolliert. Muster zeigte sich kooperativ.'
  );
  await page.evaluate(() => {
    const t = document.getElementById('text');
    t.focus();
    t.setSelectionRange(t.value.length - 5, t.value.length - 5);
  });
  await page.click('#to-template');
  assert.equal(
    await page.inputValue('#e-body'),
    'Am {{Datum}} um {{Uhrzeit}} wurde {{Person}} (geb. {{Geburtsdatum}}) in {{Ort}} kontrolliert. {{Person}} zeigte sich kooperativ.'
  );
  assert.match(await page.locator('#tpl-dialog').innerText(), /Ersetzt:/);
  await page.fill('#e-title', 'Kontrolle eigen');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.fill('#text', '');
  await template(page, 'Kontrolle eigen').click();
  assert.match(await page.inputValue('#text'), /wurde Muster Hans \(geb\./);
  await page.fill('#text', 'In Bern sprach Muster Hans.');

  await page.click('#to-template');
  assert.equal(await page.inputValue('#e-body'), 'In {{Ort}} sprach {{Person}}.');
  await page.context().close();
});

test('backup file: chosen once, then every template change is written automatically', async () => {
  const page = await open();
  await page.evaluate(() => {
    window.written = [];
    const handle = {
      name: 'PoliceReport-Bausteine.json',
      queryPermission: async () => 'granted',
      requestPermission: async () => 'granted',
      createWritable: async () => {
        let buf = '';
        return { write: async (t) => (buf += t), close: async () => window.written.push(buf) };
      }
    };
    window.showSaveFilePicker = async () => handle;
  });
  await page.locator('summary', { hasText: 'Sichern' }).click();
  assert.match(await page.locator('#backup-state').innerText(), /Sicherungsdatei fest/);
  await page.click('#backup-file');
  await page.waitForFunction(() => window.written.length === 1);
  assert.match(
    await page.locator('#backup-state').innerText(),
    /Automatisch gesichert in «PoliceReport-Bausteine\.json»/
  );
  await page.getByRole('button', { name: '+ Neu' }).click();
  await page.fill('#e-title', 'Gesicherter Baustein');
  await page.fill('#e-body', 'Text {{Ort}}.');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.waitForFunction(() => window.written.length === 2);
  const data = JSON.parse(await page.evaluate(() => window.written.at(-1)));
  assert.equal(data.format, 2);
  assert.ok(data.templates.de.some((t) => t.title === 'Gesicherter Baustein'));
  assert.ok(data.templates.fr.length > 0, 'both languages are saved');
  assert.equal(await page.locator('#backup-flag').isVisible(), false);
  await page.context().close();
});

test('without own templates the app offers to restore a backup (both languages)', async () => {
  const page = await open();
  assert.equal(await page.locator('#restore-hint').isVisible(), true);
  const file = path.join(require('node:os').tmpdir(), 'pr-backup2-' + process.pid + '.json');
  fs.writeFileSync(
    file,
    JSON.stringify({
      app: 'PoliceReport',
      format: 2,
      categories: { custom: [], renamed: {}, deleted: [] },
      templates: {
        de: [{ id: 'd1', title: 'Mein DE', body: 'Hallo.', category: 'custom' }],
        fr: [{ id: 'f1', title: 'Mon FR', body: 'Salut.', category: 'custom' }]
      },
      favourites: { de: ['d1'], fr: [] }
    })
  );
  await page.setInputFiles('#tpl-file', file);
  await page.waitForFunction(() => /Sicherung geladen/.test(document.getElementById('status').textContent));
  assert.equal(await page.locator('#restore-hint').isVisible(), false);
  assert.equal(await page.locator('.tpl-add').first().textContent(), 'Mein DE', 'favourite restored on top');
  await page.click('#lang-fr');
  assert.ok((await page.locator('.tpl-add').allTextContents()).includes('Mon FR'));
  fs.unlinkSync(file);
  await page.context().close();
});

test('phone layout: full-width editor, panels on demand, @ list under the caret', async () => {
  const { devices } = require('playwright');
  const { defaultBrowserType, ...phone } = devices['Pixel 7'];
  const ctx = await browser.newContext({ ...phone, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await page.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  assert.equal(await page.isVisible('.head'), false);
  assert.equal(await page.isVisible('.lib'), false);
  assert.equal(await page.isVisible('.data'), false);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  // the writing field starts in the upper half of the phone screen
  assert.ok(
    await page.evaluate(() => document.querySelector('#text').getBoundingClientRect().top < innerHeight * 0.45)
  );
  for (const id of ['toggle-head', 'toggle-lib', 'toggle-data', 'toggle-focus', 'proof', 'draft'])
    assert.ok(await page.locator('#' + id).isVisible(), id);
  await page.tap('#toggle-data');
  assert.equal(await page.getAttribute('#toggle-data', 'aria-pressed'), 'true');
  assert.equal(await page.isVisible('.data'), true);
  await addPerson(page, 'Muster Hans');
  await page.tap('#toggle-lib');
  assert.equal(await page.isVisible('.lib'), true);
  assert.equal(await page.isVisible('.data'), false);
  await page.tap('#toggle-lib');
  await page.tap('#text');
  await page.keyboard.type('Am Einsatzort wurde @Mu');
  const pop = await page.locator('#pop').boundingBox();
  const field = await page.locator('#text').boundingBox();
  assert.ok(pop.y < field.y + 120, 'list sits under the first line');
  await page.locator('#pop li').first().tap();
  assert.equal(await page.inputValue('#text'), 'Am Einsatzort wurde Muster Hans');
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('.modes button, #smaller, #larger, #find')]
      .filter((b) => b.offsetParent)
      .filter((b) => b.getBoundingClientRect().height < 40)
      .map((b) => b.id)
  );
  assert.deepEqual(small, []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('review blocks invalid output and locates errors', async () => {
  const p = await open();
  p.setDefaultTimeout(4000);
  await p.fill('#h-number', '12345');
  await p.fill('#h-date', '31.02.2026');
  await p.fill('#h-time', '27:89');
  await p.fill('#text', '10:15 Test. 09:00 {{Ort}}. SUB9');
  await p.click('#do-print');
  assert.equal(await p.innerText('#print-sheet'), '');
  assert.match(await p.innerText('#review'), /Aktenzeichen.*Datum.*Uhrzeit.*Zeitfolge/s);
  await p.locator('#review .issue').filter({ hasText: 'Datum' }).first().click();
  assert.equal(await p.evaluate(() => document.activeElement.id), 'h-date');
  await p.fill('#h-date', '29.02.2028');
  await p.fill('#h-time', '23:59');
  await p.fill('#h-number', '123456');
  await p.click('#check-report');
  assert.match(await p.innerText('#preview'), /29.02.2028/);
  assert.equal(await p.isVisible('#review-do-word'), true);
  assert.deepEqual(p.errors, []);
  await p.context().close();
});
test('template privacy, shortcuts, Tab and custom terms', async () => {
  const p = await open();
  p.setDefaultTimeout(5000);
  await addPerson(p, 'Muster Alpha', 'm', { Geburtsdatum: '01.02.1991', Rolle: 'Zeuge', Anschrift: 'Testweg' });
  await p.fill('#text', 'MUSTER wurde am 01.02.1991 geboren.');
  await p.click('#to-template');
  assert.equal(await p.inputValue('#e-body'), '{{Person}} wurde am {{Geburtsdatum}} geboren.');
  await p.fill('#e-title', 'Neutral');
  await p.fill('#e-body', 'MUSTER erschien.');
  const save = p.getByRole('button', { name: 'Speichern', exact: true });
  await save.click();
  assert.match(await p.innerText('#tpl-dialog'), /Mögliche Falldaten/);
  await p.fill('#e-code', ';anf');
  await p.fill('#e-body', 'Bei Dienstbeginn erschien {{Person}}.');
  await save.click();
  assert.doesNotMatch(await p.evaluate(() => JSON.stringify(localStorage)), /MUSTER|01\.02\.1991/);
  await p.fill('#text', '');
  await p.keyboard.type(';anf ');
  assert.equal(await p.inputValue('#text'), 'Bei Dienstbeginn erschien Muster Alpha. ');
  await p.fill('#text', 'Bei Dienst');
  await p.keyboard.press('Tab');
  assert.equal(await p.inputValue('#text'), 'Bei Dienstbeginn erschien Muster Alpha.');
  await p.fill('#text', '');
  await p.keyboard.type('SUB1.N SUB1.V SUB1.R SUB1.A SUB1.G SUB1.P ');
  assert.match(await p.inputValue('#text'), /^Muster Alpha Zeuge Testweg 01.02.1991 Muster Alpha, geb\./);
  await p.click('#mobile-more');
  await p.click('#more-lexicon');
  await p.fill('#terms', 'Fharzeug');
  await p.click('#save-words');
  await p.fill('#text', 'Fharzeug');
  await p.keyboard.press('Space');
  assert.equal(await p.inputValue('#text'), 'Fharzeug ');
  assert.deepEqual(p.errors, []);
  await p.context().close();
});
test('document changes, quote protection, encrypted history and reset', async () => {
  const p = await open();
  p.setDefaultTimeout(5000);
  await addPerson(p, 'Muster Alpha');
  await p.fill('#text', 'Muster Alpha. „Muster Alpha.“');
  await p.click('#doc-add');
  await p.fill('#doc-title', 'Zweites');
  await p.click('#doc-ok');
  await p.fill('#text', 'SUB1');
  assert.equal(await p.inputValue('#text'), 'Muster Alpha');
  await p.fill('#p-name-0', 'Muster Beta');
  await p.keyboard.press('Tab');
  await p.click('#apply-links');
  assert.equal(await p.inputValue('#text'), 'Muster Beta');
  await p.click('#docs button');
  assert.equal(await p.inputValue('#text'), 'Muster Beta. „Muster Alpha.“');
  await p.click('#draft');
  await p.fill('#password', 'Fiktiver-Test-456');
  await p.click('#unlock');
  await p.waitForFunction(() => document.querySelector('#draft').textContent.includes('gesichert'));
  assert.doesNotMatch(await p.evaluate(() => JSON.stringify(localStorage)), /Muster|Alpha|Beta|Zweites/);
  await p.reload();
  await p.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  await p.click('#draft');
  await p.fill('#password', 'Fiktiver-Test-456');
  await p.click('#unlock');
  await p.getByText('Zweites', { exact: true }).click();
  assert.equal(await p.inputValue('#text'), 'Muster Beta');
  await p.click('#mobile-more');
  await p.click('#more-history');
  await p.click('#versions summary');
  await p.click('#versions details button');
  assert.equal(await p.inputValue('#text'), 'Muster Alpha');
  await p.click('#new-report');
  assert.equal(await p.inputValue('#text'), '');
  assert.equal(await p.locator('#docs [aria-pressed]').count(), 1);
  assert.deepEqual(p.errors, []);
  await p.context().close();
});
test('no implication of a successful call', () => {
  const a = require('../amtsstil.js'),
    g = require('../schutz.js');
  const t = 'Wir riefen den Zeugen an. Er nahm nicht ab.';
  assert.doesNotMatch(JSON.stringify(a.amtsHints(t, 'de')), /Kontakt aufgenommen/);
  assert.ok(g.changedFacts(t, 'Wir nahmen Kontakt mit dem Zeugen auf. Er nahm nicht ab.', { lang: 'de' }));
});

test('online writing and local checks do not transmit case content', async () => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(base);
  await p.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  await p.waitForSelector('#ready[data-ok=true]');
  await p.reload();
  await p.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  await p.waitForSelector('#ready[data-ok=true]');
  const requests = [];
  ctx.on('request', (r) => requests.push([r.method(), r.url(), r.postData(), JSON.stringify(r.headers())]));
  p.on('websocket', (s) => requests.push(['ws', s.url()]));
  await addPerson(p, 'FiktivkennungXQ Alpha');
  await p.fill('#text', 'SUB1 erschien um 10:15.');
  await p.click('#doc-add');
  await p.fill('#doc-title', 'Zweitschrift');
  await p.click('#doc-ok');
  await p.fill('#text', 'FiktivkennungXQ');
  await p.click('#check-report');
  await p.keyboard.press('Escape');
  await p.click('#mobile-more');
  await p.click('#more-history');
  await p.click('#checkpoint');
  await p.waitForTimeout(600);
  assert.doesNotMatch(JSON.stringify(requests), /FiktivkennungXQ|Zweitschrift/);
  for (const [method, url, body] of requests) {
    assert.equal(method, 'GET');
    assert.equal(body, null);
    assert.ok(url.startsWith(base) && !url.includes('?Fiktiv'));
  }
  assert.doesNotMatch(await p.evaluate(() => JSON.stringify(localStorage)), /FiktivkennungXQ|Zweitschrift/);
  await ctx.close();
});

test('2.0 roles, midnight, consistency and changes in tense', () => {
  const S = require('../studio.js');
  const p = { name: 'Muster Alpha', role: 'Beschuldigter', gender: 'm', birth: '01.01.1990' };
  assert.deepEqual(
    ['B', 'BA', 'BD', 'ER', 'IHN', 'IHM', 'SEIN'].map((k) => S.form(p, k, 'de')),
    ['der Beschuldigte', 'den Beschuldigten', 'dem Beschuldigten', 'er', 'ihn', 'ihm', 'sein']
  );
  assert.equal(S.form({ ...p, gender: 'f' }, 'BD', 'de'), 'der Beschuldigten');
  assert.equal(S.form({ ...p, gender: 'f' }, 'BD', 'fr'), 'à la suspecte');
  assert.equal(S.form({ ...p, role: 'Zeugin', gender: 'f' }, 'BA', 'de'), 'die Zeugin');
  assert.equal(S.form({ ...p, gender: '' }, 'ER', 'de'), '');
  assert.equal(S.timeCode('gestern', {}, new Date(2024, 2, 1)), '29.02.2024');
  const result = S.checks(
    'Muster Alpha, geboren am 02.01.1990, ist Zeuge. Mustar fuhr AB1235. Wir fuhren weiter. Wir stellen fest.',
    'de',
    [p],
    [{ text: 'AB1234' }]
  );
  for (const label of ['Geburtsdatum', 'Rolle', 'Schreibweise', 'Kennzeichen', 'Zeitform'])
    assert.ok(
      result.some((x) => x.message.includes(label)),
      label
    );
  assert.ok(S.checks('Il a déclaré qu’il est malade.', 'fr', [], []).some((x) => x.kind === 'formal'));
});
test('2.0 typing, paragraph numbering, undo, redo, diff and synonyms', async () => {
  const p = await open();
  p.setDefaultTimeout(3500);
  await addPerson(p, 'Muster Alpha', 'm', { Rolle: 'Beschuldigter' });
  await p.fill('#h-place', 'Teststadt');
  await p.fill('#h-number', '234567');
  await p.fill('#text', '');
  await p.keyboard.type('SUB1.B SUB1.BA SUB1.BD SUB1.ER SUB1.IHM SUB1.SEIN ;ort ;az ;jetzt ;heute ;gestern ');
  assert.match(
    await p.inputValue('#text'),
    /^der Beschuldigte den Beschuldigten dem Beschuldigten er ihm sein Teststadt JDA \d+\/234567-1 \d\d:\d\d \d\d\.\d\d\.\d{4} \d\d\.\d\d\.\d{4} /
  );
  await p.fill('#text', 'Erster Satz. Auf Nachfrage');
  await p.keyboard.press('Tab');
  assert.match(await p.inputValue('#text'), /Auf Nachfrage gab Muster Alpha an/);
  await p.fill('#text', 'Eins\nZwei');
  await p.locator('#text').selectText();
  await p.click('#format');
  await p.click('#fmt-list');
  assert.equal(await p.inputValue('#text'), '1. Eins\n2. Zwei');
  await p.keyboard.press('Enter');
  assert.equal(await p.inputValue('#text'), '1. Eins\n2. Zwei\n3. ');
  await p.click('#undo');
  assert.equal(await p.inputValue('#text'), '1. Eins\n2. Zwei');
  await p.click('#redo');
  assert.equal(await p.inputValue('#text'), '1. Eins\n2. Zwei\n3. ');
  await p.click('#mobile-more');
  await p.click('#more-changes');
  assert.match(await p.innerText('#diff ins'), /3\./);
  await p.keyboard.press('Escape');
  await p.fill('#text', 'Danach');
  await p.keyboard.press('Alt+s');
  await p.click('#synonyms button');
  assert.equal(await p.inputValue('#text'), 'Anschließend');
  await p.click('#lang-fr');
  await p.fill('#text', '');
  await p.keyboard.type('SUB1.BD SUB1.ER ;lieu ');
  assert.equal(await p.inputValue('#text'), 'au suspect il Teststadt ');
  assert.deepEqual(p.errors, []);
  await p.context().close();
});
test('2.0 find and replace excludes quotations and case clips never persist', async () => {
  const p = await open();
  p.setDefaultTimeout(4000);
  await p.fill('#text', 'Testspur Testspur „Testspur“');
  await p.locator('#text').selectText();
  await p.click('#mobile-more');
  await p.click('#more-clips');
  await p.click('#clip-add');
  await p.click('#find');
  await p.fill('#query', 'Testspur');
  await p.fill('#replace-with', 'Fundort');
  await p.click('#every');
  assert.equal(await p.inputValue('#text'), 'Fundort Fundort „Testspur“');
  await p.click('#end-find');
  await p.fill('#text', '');
  await p.click('#mobile-more');
  await p.click('#more-clips');
  await p.click('#paste-0');
  assert.equal(await p.inputValue('#text'), 'Testspur Testspur „Testspur“');
  assert.doesNotMatch(await p.evaluate(() => JSON.stringify(localStorage)), /Testspur|Fundort/);
  await p.click('#new-report');
  await p.click('#mobile-more');
  await p.click('#more-clips');
  assert.equal(await p.locator('#paste-0').count(), 0);
  assert.deepEqual(p.errors, []);
  await p.context().close();
});
test('2.0 local spelling rules and colour preference survive restart', async () => {
  const p = await open();
  p.setDefaultTimeout(4000);
  await p.click('#theme');
  await p.click('#mobile-more');
  await p.click('#more-lexicon');
  await p.fill('#correction-rules', 'Beipsiel = Beispiel');
  await p.click('#save-words');
  await p.reload();
  await p.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  assert.equal(await p.getAttribute('html', 'data-skin'), 'dark');
  await p.fill('#text', '');
  await p.keyboard.type('Beipsiel BEIPSIEL "Beipsiel "');
  assert.equal(await p.inputValue('#text'), 'Beispiel BEIPSIEL "Beipsiel "');
  await p.click('#lang-fr');
  await p.fill('#text', 'Beipsiel');
  await p.keyboard.press('Space');
  assert.equal(await p.inputValue('#text'), 'Beipsiel ');
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test('2.0 mouse selection for synonyms and automatic side panel', async () => {
  const p = await open();
  p.setDefaultTimeout(5000);
  await p.fill('#text', 'Danach fand die Kontrolle statt.');
  const [x, y] = await p.locator('#text').evaluate((el) => {
    const b = el.getBoundingClientRect(),
      s = getComputedStyle(el);
    return [b.left + parseFloat(s.paddingLeft) + 22, b.top + parseFloat(s.paddingTop) + 15];
  });
  await p.mouse.click(x, y, { button: 'right' });
  await p.click('#synonyms button');
  assert.equal(await p.inputValue('#text'), 'Anschließend fand die Kontrolle statt.');
  await p.hover('#toggle-data');
  await p.waitForSelector('#p-add');
  await p.click('#p-add');
  await p.fill('#p-name-0', 'Beispiel Lina');
  assert.equal(await p.isVisible('#p-name-0'), true);
  assert.deepEqual(p.errors, []);
  await p.context().close();
});
test('the report saves itself encrypted on the device and comes back after a reload', async () => {
  const page = await open();
  await page.fill('#text', 'Geheimer Einsatzbericht Zwischenstand');
  await page.waitForFunction(() => /Gesichert/.test(document.querySelector('#autosave').textContent), null, {
    timeout: 8000
  });
  const raw = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const r = indexedDB.open('policereport-session');
        r.onsuccess = () => {
          const g = r.result.transaction('kv').objectStore('kv').get('state');
          g.onsuccess = () => resolve(new TextDecoder().decode(g.result.data) + JSON.stringify(localStorage));
        };
      })
  );
  assert.doesNotMatch(raw, /Geheim|Einsatzbericht/);
  await page.reload();
  await page.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  await page.waitForFunction(() => document.querySelector('#text').value.includes('Zwischenstand'), null, {
    timeout: 8000
  });
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => d.accept());
  await page.click('#new-report');
  await page.waitForTimeout(300);
  await page.reload();
  await page.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  await page.waitForTimeout(1500);
  assert.equal(await page.inputValue('#text'), '');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('handover: QR codes from one device restore the report on the other', async () => {
  const sender = await open();
  await addPerson(sender, 'Muster Max', 'm');
  const long =
    Array.from({ length: 300 }, (_, i) => 'Satz ' + ((i * 7919) % 1000).toString(36) + (i * i).toString(16) + '.').join(
      ' '
    ) + ' ENDE';
  await sender.fill('#text', long);
  await sender.click('#handover');
  await sender.click('#handover-send');
  const frames = new Map();
  for (let k = 0; k < 80; k++) {
    const info = await sender.textContent('#handover-info');
    const m = /Code (\d+) von (\d+)/.exec(info);
    const img = await sender.evaluate(() => document.querySelector('#handover-qr').toDataURL());
    frames.set(m ? m[1] : '1', img);
    if (!m || frames.size === +m[2]) break;
    await sender.waitForTimeout(150);
  }
  assert.ok(frames.size > 1, 'long text needs several codes');
  const receiver = await open();
  await receiver.evaluate(
    (imgs) => {
      const c = document.createElement('canvas');
      c.width = c.height = 600;
      const ctx = c.getContext('2d');
      const pics = imgs.map((src) => Object.assign(new Image(), { src }));
      let i = 0;
      setInterval(() => {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, 600, 600);
        if (pics[i].complete) ctx.drawImage(pics[i], 20, 20);
        i = (i + 1) % pics.length;
      }, 200);
      const stream = c.captureStream(10);
      navigator.mediaDevices.getUserMedia = async () => stream;
    },
    [...frames.values()]
  );
  await receiver.click('#handover');
  await receiver.click('#handover-receive');
  await receiver.waitForFunction((t) => document.querySelector('#text').value === t, long, { timeout: 20000 });
  if (!(await receiver.isVisible('.person'))) await receiver.click('#toggle-data');
  assert.equal(
    await receiver.locator('.person').first().getByLabel('Name (Nachname Vorname)').inputValue(),
    'Muster Max'
  );
  assert.deepEqual(sender.errors, []);
  assert.deepEqual(receiver.errors, []);
  await sender.context().close();
  await receiver.context().close();
});

test('handover file: pair once by QR, then the file opens only on the paired device', async () => {
  const fakeCamera = (page, img) =>
    page.evaluate((src) => {
      const c = document.createElement('canvas');
      c.width = c.height = 560;
      const ctx = c.getContext('2d');
      const pic = Object.assign(new Image(), { src });
      setInterval(() => pic.complete && ctx.drawImage(pic, 0, 0), 100);
      const stream = c.captureStream(10);
      navigator.mediaDevices.getUserMedia = async () => stream;
    }, img);
  const phone = await open(),
    laptop = await open(),
    stranger = await open();
  await laptop.click('#handover');
  await laptop.click('#handover-pair');
  await laptop.click('#handover-pair-show');
  await laptop.waitForSelector('#handover-qr');
  const code = await laptop.evaluate(() => document.querySelector('#handover-qr').toDataURL());
  await fakeCamera(phone, code);
  await phone.click('#handover');
  await phone.click('#handover-pair');
  await phone.click('#handover-pair-scan');
  await phone.waitForSelector('text=Die Geräte sind gekoppelt', { timeout: 15000 });
  await phone.keyboard.press('Escape');
  await laptop.keyboard.press('Escape');

  await phone.fill('#text', 'Vertraulicher Bericht vom Handy');
  await phone.click('#handover');
  await phone.click('#handover-file-send');
  const [download] = await Promise.all([phone.waitForEvent('download'), phone.click('#handover-save')]);
  const file = await download.path();
  assert.match(download.suggestedFilename(), /^PoliceReport-Uebergabe-.*\.txt$/);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /Vertraulich/);

  for (const [page, ok] of [
    [laptop, true],
    [stranger, false]
  ]) {
    await page.click('#handover');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#handover-file-open')]);
    await chooser.setFiles(file);
    if (ok)
      await page.waitForFunction(() => document.querySelector('#text').value === 'Vertraulicher Bericht vom Handy');
    else {
      await page.waitForSelector('text=nicht von einem gekoppelten Gerät');
      assert.equal(await page.inputValue('#text'), '');
    }
  }
  for (const page of [phone, laptop, stranger]) {
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

test('3.0 searches after spaces, previews, persists appearance and isolates draft slots', async () => {
  const p = await open();
  try {
    p.setDefaultTimeout(7500);
    await p.fill('#text', 'Test /beshc');
    assert.match(await p.innerText('#pop .v3-preview'), /beschlagnahm|Sicherstellung|Beschlagnahm|sichergestellt/i);
    await p.press('#text','Enter');
    assert.doesNotMatch(await p.inputValue('#text'),/beshc/);
    await p.click('#mobile-more');
  await p.click('#more-view3');
    await p.selectOption('#opt-face','Georgia');
    await p.click('#dismiss-options3');
    await p.fill('#text','Fiktiver Zweitentwurf');
    await p.click('#draft');
    await p.selectOption('#draft-slot','2');
    await p.fill('#password','Testentwurf-1234');
    await p.click('#unlock');
    await p.waitForFunction(()=>document.querySelector('#draft').textContent.includes('gesichert'));
    await p.reload();
  await p.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
    await p.click('#draft');
    assert.equal(await p.inputValue('#text'),'');
    assert.match(await p.locator('#text').evaluate(t=>getComputedStyle(t).fontFamily),/Georgia/);
    await p.selectOption('#draft-slot','2');
    await p.fill('#password','Testentwurf-1234');
    await p.click('#unlock');
    await p.waitForFunction(()=>document.querySelector('#text').value==='Fiktiver Zweitentwurf');
    assert.deepEqual(p.errors,[]);
  } finally { await p.context().close(); }
});

test('3.0 imports only selected Word glossary entries as plain text', async () => {
  const p = await open();
  try {
    p.setDefaultTimeout(6000);
    const Zip = require('jszip'), zip = new Zip();
    zip.file('word/glossary/document.xml','<w:glossaryDocument xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docParts><w:docPart><w:docPartPr><w:name w:val="Testvorlage"/></w:docPartPr><w:docPartBody><w:p><w:r><w:t>Neutraler Text.</w:t></w:r></w:p></w:docPartBody></w:docPart></w:docParts></w:glossaryDocument>');
    await p.locator('#backup summary').click();
    await p.locator('#backup input[accept*="dotx"]').setInputFiles({name:'muster.dotx',mimeType:'application/octet-stream',buffer:await zip.generateAsync({type:'nodebuffer'})});
    await p.check('#word-parts input');
    await p.click('#accept-parts');
    await template(p,'Testvorlage').click();
    assert.equal(await p.inputValue('#text'),'Neutraler Text.');
    assert.deepEqual(p.errors,[]);
  } finally { await p.context().close(); }
});

test('3.1 phone bounds, menus and preview after long input', async t => {
  for (const name of ['iPhone SE','iPhone 13','Pixel 7','Galaxy S9+','iPhone 15 Pro Max']) {
    const {defaultBrowserType,...device}=require('playwright').devices[name];
    const ctx=await browser.newContext({...device,serviceWorkers:'block'});
    try {
      const p=await ctx.newPage();
      p.setDefaultTimeout(5000);
      await p.goto(base);
  await p.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
      await p.fill('#text','Protokoll '.repeat(130)+'A'.repeat(350));
      const m=await p.evaluate(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        return {width:innerWidth,height:innerHeight,left:rect('#text').left,right:rect('#text').right,
          top:rect('#text').top,wrap:rect('.ed-wrap').width,editor:rect('.editor').width,review:rect('#check-report').right};
      });
      t.diagnostic(name+' '+JSON.stringify(m));
      assert.ok(m.left>=0 && m.right<=m.width+0.5 && m.wrap<=m.editor && m.review<=m.width && m.top<m.height*0.45,name);
      assert.doesNotMatch(await p.getAttribute('#text','placeholder'),/Tab|F7/);
      await p.tap('#mobile-more');
      await p.tap('#more-view3');
      assert.ok(await p.isVisible('#options3'));
      await p.click('#dismiss-options3');
      await p.fill('#text','/besch');
      assert.ok((await p.locator('#pop .v3-preview').boundingBox()).height<=40);
      await p.tap('#pop li:first-child');
      assert.match(await p.inputValue('#text'),/beschlagnahmt/);
    } finally {await ctx.close();}
  }
});

test('3.1 password exit requires an explicit choice and preserves both paths', async()=>{
  const p=await open();
  try {
    p.setDefaultTimeout(8000);
    await p.fill('#text','Test A');
    await p.click('#draft');
    await p.fill('#password','TestGeheimnis-123');
    await p.click('#unlock');
    await p.waitForFunction(()=>document.querySelector('#draft').textContent.includes('gesichert'));
    await p.fill('#text','Test B');
    await p.click('#draft');
    await p.click('#save-close');
    await p.waitForFunction(()=>!document.querySelector('#text').value);
    await p.reload();
  await p.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
    await p.getByRole('button',{name:'Entwurf öffnen',exact:true}).waitFor();
    assert.equal(await p.inputValue('#text'),'');
    await p.click('#draft');
    await p.fill('#password','TestGeheimnis-123');
    await p.click('#unlock');
    await p.waitForFunction(()=>document.querySelector('#draft').textContent.includes('gesichert'));
    assert.equal(await p.inputValue('#text'),'Test B');
    await p.click('#draft');
    await p.click('#use-device');
    await p.waitForSelector('#draft-dialog',{state:'hidden'});
    await p.fill('#text','Test C');
    await p.waitForTimeout(1400);
    await p.reload();
  await p.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
    await p.waitForFunction(()=>document.querySelector('#text').value==='Test C');
    assert.deepEqual(p.errors,[]);
  } finally {await p.context().close();}
});

test('3.1 preserves unreadable encrypted record and continues saving',async()=>{
  const p=await open();
  try {
    p.setDefaultTimeout(8000);
    await p.fill('#text','A');
    await p.waitForFunction(()=>document.querySelector('#autosave').textContent.includes('Gesichert'));
    await p.evaluate(()=>new Promise((resolve,reject)=>{
      const req=indexedDB.open('policereport-session');
      req.onsuccess=()=>{
        const tx=req.result.transaction('kv','readwrite');
        tx.objectStore('kv').put({at:Date.now(),iv:new Uint8Array(12),data:new Uint8Array(1)},'state');
        tx.oncomplete=()=>resolve();tx.onerror=reject;
      };
    }));
    await p.reload();
  await p.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
    await p.waitForSelector('#recovery button');
    await p.fill('#text','Neuer Arbeitsstand');
    await p.waitForFunction(()=>document.querySelector('#autosave').textContent.includes('Gesichert'));
    await p.reload();
  await p.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
    await p.waitForFunction(()=>document.querySelector('#text').value==='Neuer Arbeitsstand');
    await p.waitForSelector('#recovery button');
    assert.deepEqual(p.errors,[]);
  } finally {await p.context().close();}
});

test('3.1 combines open fields without inflating the issue count',async()=>{
  const p=await open();
  try {
    p.setDefaultTimeout(8000);
    await p.fill('#text','{{Ort}} {{Zeit}} {{Datum}}');
    await p.click('#proof');
    await p.waitForSelector('#jump-fields');
    assert.match(await p.innerText('#jump-fields'),/3 offene Felder/);
    assert.equal(await p.locator('.hint[data-kind=facts]').count(),0);
    await p.click('#jump-fields');
    assert.ok(await p.evaluate(()=>document.querySelector('#text').selectionEnd>document.querySelector('#text').selectionStart));
  } finally {await p.context().close();}
});

test('4.0 alternatives and repeated sentences',async()=>{
  const p=await open();
  try {
    p.setDefaultTimeout(6000);
    await p.fill('#text','{{vor Ort|telefonisch}}');
    await p.locator('#text').selectText();
    await p.click('#variant-1');
    assert.equal(await p.inputValue('#text'),'telefonisch');
    await p.fill('#text','Die Beteiligten wurden vor Ort angetroffen. Die Beteiligten wurden vor Ort angetroffen.');
    await p.click('#mobile-more');
    await p.click('#phrase-library');
    await p.waitForSelector('#phrase-0');
  } finally {await p.context().close();}
});
test('4.0 writer lock and recovery after closing the first tab',async()=>{
  const p=await open(),ctx=p.context();
  try {
    ctx.setDefaultTimeout(8000);
    await p.fill('#text','Fiktiver Testfall');
    await p.waitForFunction(()=>document.querySelector('#autosave').textContent.includes('Gesichert'));
    const q=await ctx.newPage();
    await q.goto(base);
    await q.waitForSelector('.writer-blocked');
    await p.close({runBeforeUnload:false});
    await q.reload();
    await q.waitForFunction(()=>document.querySelector('#text')?.value==='Fiktiver Testfall');
  } finally {await ctx.close();}
});

test('4.0 nested plural template and jump between conflicting documents',async()=>{
  const p=await open();
  try {
    p.setDefaultTimeout(6000);
    for(const [title,code,body] of [
      ['Gruppenform',';gruppe','{{Personen}} [[form:war|war|waren|waren]] vor Ort.'],
      ['Testverbund',';verbund','Ankunft. [[;gruppe]]']
    ]) {
      await p.getByRole('button',{name:'+ Neu'}).click();
      await p.fill('#e-title',title);
      await p.fill('#e-code',code);
      await p.fill('#e-body',body);
      await p.getByRole('button',{name:'Speichern',exact:true}).click();
    }
    await addPerson(p,'Muster Lea','f');
    await addPerson(p,'Beispiel Marie','f');
    await p.selectOption('#tpl-person','@all');
    await template(p,'Testverbund').click();
    assert.equal(await p.inputValue('#text'),'Ankunft. Muster Lea und Beispiel Marie waren vor Ort.');
    await p.fill('#text','Ankunft: 14:30');
    await p.click('#doc-add');
    await p.fill('#doc-title','Zweites');
    await p.click('#doc-ok');
    await p.fill('#text','Ankunft: 15:30');
    await p.click('#check-report');
    await p.locator('#review .issue').filter({hasText:'Ankunft: 14:30'}).first().click();
    assert.equal(await p.inputValue('#text'),'Ankunft: 14:30');
    assert.deepEqual(p.errors,[]);
  } finally {await p.context().close();}
});

test('offline test: keep last', async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(base);
  await page.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(
    async () =>
      ((await caches.keys()).length > 0 && !!navigator.serviceWorker.controller) ||
      (await navigator.serviceWorker.getRegistration())?.active,
    null,
    { timeout: 15000 }
  );
  await page.reload();
  await page.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('#mobile-more',{state:'attached',timeout:8000});
  assert.equal(await page.locator('#text').isVisible(), true);
  await page.waitForSelector('#ready[data-ok=true]', { timeout: 8000 });
  const requests = [];
  page.on('request', (r) => requests.push([r.method(), r.url(), r.postData()]));
  await page.fill('#text', 'Danach');
  await page.keyboard.press('Alt+s');
  await page.click('#synonyms button');
  assert.equal(await page.inputValue('#text'), 'Anschließend');
  await page.locator('#text').selectText();
  await page.click('#mobile-more');
  await page.click('#more-clips');
  await page.click('#clip-add');
  await page.fill('#text', '');
  await page.click('#mobile-more');
  await page.click('#more-clips');
  await page.click('#paste-0');
  await page.click('#find');
  await page.fill('#query', 'Anschließend');
  await page.fill('#replace-with', 'Später');
  await page.click('#one');
  assert.equal(await page.inputValue('#text'), 'Später');
  await page.click('#end-find');
  await page.click('#mobile-more');
  await page.click('#more-changes');
  await page.keyboard.press('Escape');
  await page.click('#format');
  await page.click('#fmt-list');
  assert.equal(await page.inputValue('#text'), '1. Später');
  await page.click('#undo');
  assert.equal(await page.inputValue('#text'), 'Später');
  await page.click('#redo');
  assert.equal(await page.inputValue('#text'), '1. Später');
  await page.fill('#text', '');
  await page.click('#rewrite');
  await page.waitForSelector('#ai-state');
  await page.waitForSelector('#ai-install');
  assert.match(await page.innerText('#ai-install'), /494 MB/);
  assert.equal(await page.isVisible('#ai-run'), false);
  assert.equal(requests.length, 0);
  await page.keyboard.press('Escape');

  await page.fill('#text', '');
  await page.keyboard.type('Fharzeug');
  assert.equal(await page.inputValue('#text'), 'Fharzeug');
  await page.keyboard.press('Space');
  assert.equal(await page.inputValue('#text'), 'Fahrzeug ');
  await page.keyboard.press('Control+z');
  assert.equal(await page.inputValue('#text'), 'Fharzeug ');
  await page.keyboard.type('Test');
  assert.equal(await page.inputValue('#text'), 'Fharzeug Test');
  await page.fill('#h-place', 'Fharzeug');
  await page.fill('#text', 'Fharzeug');
  await page.keyboard.press('Space');
  assert.equal(await page.inputValue('#text'), 'Fharzeug ');
  await page.fill('#h-place', '');
  await page.fill('#text', '');
  await page.keyboard.type('FHARZEUG NCIHT AUTO-FHARZEUG "Fharzeug " Herr Fharzeug nciht geschriben ');
  assert.equal(
    await page.inputValue('#text'),
    'FHARZEUG NCIHT AUTO-FHARZEUG "Fharzeug " Herr Fharzeug nicht geschrieben '
  );
  await page.fill('#text', 'Das Fahrzeugg.');
  await page.keyboard.press('Space');
  assert.equal(await page.inputValue('#text'), 'Das Fahrzeug. ');
  await page.fill('#text', 'Das ');
  await page.keyboard.type('fahrzeug war ');
  await page.waitForFunction(() => document.querySelector('#text').value === 'Das Fahrzeug war ', null, {
    timeout: 12000
  });
  await page.keyboard.type('da');
  assert.equal(await page.inputValue('#text'), 'Das Fahrzeug war da');
  await page.click('#lang-fr');
  await page.fill('#text', 'Le véhiculle');
  await page.keyboard.press('Space');
  assert.equal(await page.inputValue('#text'), 'Le véhicule ');
  await page.click('#lang-de');
  const caps = 'MÜLLER D’ANGELO AUTO-SERVICE ÉVRARD';
  await page.fill('#text', caps + ' sah das Fharzeug.');
  const mark = page.locator('#marks mark').filter({ hasText: 'Fharzeug' }).first();
  await mark.waitFor({ timeout: 15000 });
  assert.equal(await page.isVisible('#assistant'), false);
  assert.ok((await page.locator('#marks mark').allTextContents()).every((x) => !/[ÜÉ]|ANGELO|AUTO/.test(x)));
  await page.click('#proof');
  await page.waitForSelector('#results .hint');
  assert.ok((await page.locator('#results .excerpt').allTextContents()).every((x) => !/[ÜÉ]|ANGELO|AUTO/.test(x)));
  await page.click('#close-assistant');
  await mark.waitFor();
  const hit = await mark.boundingBox();
  await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2);
  assert.equal(await page.locator('#corrections .choice').first().textContent(), 'Fahrzeug');
  await page.click('#corrections .learn', { timeout: 3000 });
  assert.equal(await page.inputValue('#text'), caps + ' sah das Fahrzeug.');
  await page.focus('#text');
  await page.evaluate(() => {
    const t = document.querySelector('#text');
    t.setSelectionRange(t.value.length, t.value.length);
  });
  await page.keyboard.type(' Fharzeug FHARZEUG "Fharzeug "');
  assert.equal(await page.inputValue('#text'), caps + ' sah das Fahrzeug. Fahrzeug FHARZEUG "Fharzeug "');
  await page.click('#auto-clear');
  await page.fill('#text', 'Das Fharzeug.');
  await mark.waitFor();
  await page.evaluate(() => document.querySelector('#text').setSelectionRange(6, 6));
  await page.keyboard.press('Alt+ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await page.inputValue('#text'), 'Das Fahrzeug.');
  await page.click('#undo-ai');
  assert.equal(await page.inputValue('#text'), 'Das Fharzeug.');
  await page.click('#lang-fr');
  await page.fill('#text', 'DUPONT a vu le véhiculle.');
  const markFr = page.locator('#marks mark').filter({ hasText: 'véhiculle' }).first();
  await markFr.waitFor({ timeout: 15000 });
  const frBox = await markFr.boundingBox();
  await page.mouse.click(frBox.x + 5, frBox.y + 6, { button: 'right' });
  await page.locator('#corrections .choice').first().click({ timeout: 4000 });
  assert.equal(await page.inputValue('#text'), 'DUPONT a vu le véhicule.');
  await page.click('#lang-de');
  for (const [language, sample] of [
    ['de', 'Das ist ist ein Test.'],
    ['fr', 'Ceci est est un test.']
  ]) {
    await page.click('#lang-' + language);
    await page.fill('#text', sample);
    await page.click('#proof');
    await page.waitForFunction(
      () =>
        document.querySelector('#results p') ||
        /nicht verfügbar|indisponible/.test(document.querySelector('#results').textContent),
      null,
      { timeout: 30000 }
    );
    assert.ok(await page.locator('#results p').count(), await page.innerText('#results'));
    const de = language === 'de';
    await page.fill(
      '#text',
      de ? 'Der Zeuge haben das Fharzeug gesehen. 31.02.2026' : 'Les témoins a vu le véhiculle. 31.02.2026'
    );
    const card = page
      .locator('.hint')
      .filter({ has: page.locator('.excerpt', { hasText: de ? 'Fharzeug' : 'véhiculle' }) })
      .first();
    await card.waitFor({ timeout: 15000 });
    assert.equal(await card.locator('.suggest').first().textContent(), de ? 'Fahrzeug' : 'véhicule');
    assert.match(await page.innerText('#results'), de ? /Ungültiges Datum/ : /Date invalide/);
    await page.getByRole('button', { name: de ? 'Der Zeuge hat' : 'Les témoins ont', exact: true }).click();
    assert.equal(
      await page.inputValue('#text'),
      de ? 'Der Zeuge hat das Fharzeug gesehen. 31.02.2026' : 'Les témoins ont vu le véhiculle. 31.02.2026'
    );
    await page.click('#undo-fix');
    assert.equal(
      await page.inputValue('#text'),
      de ? 'Der Zeuge haben das Fharzeug gesehen. 31.02.2026' : 'Les témoins a vu le véhiculle. 31.02.2026'
    );
    await page.fill('#text', de ? '„Der Zeuge haben“' : '«Les témoins a»');
    await page.waitForSelector('#results .hint');
    assert.equal(await page.locator('#results .suggest').count(), 0);
    if (de) {
      await page.fill('#text', 'Absatz mit fiktiven Daten.\n'.repeat(45) + 'Der Zeuge haben den Ort verlassen.');
      await page.waitForSelector('#marks mark');
      await page.click('#larger');
      await page.locator('#results .excerpt').filter({ hasText: 'Der Zeuge haben' }).click();
      await page.waitForFunction(() => document.querySelector('#marks').scrollTop > 0);
      assert.ok(
        await page.evaluate(
          () => Math.abs(document.querySelector('#text').scrollTop - document.querySelector('#marks').scrollTop) < 2
        )
      );
    }
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('#assistant'), false);
  }
  await page.click('#lang-de');
  await page.click('#proof');
  await page.fill('#text', 'Er sagte: „Ich war zu Hause.“ Sein Handy war kaputt.');
  const konj = page.getByRole('button', { name: 'gab an, er sei zu Hause gewesen.', exact: true });
  await konj.waitFor({ timeout: 15000 });
  assert.match(await page.innerText('#assistant'), /Amtsstil/);
  await konj.click();
  assert.equal(await page.inputValue('#text'), 'Er gab an, er sei zu Hause gewesen. Sein Handy war kaputt.');
  await page.getByRole('button', { name: 'Mobiltelefon', exact: true }).click();
  assert.equal(await page.inputValue('#text'), 'Er gab an, er sei zu Hause gewesen. Sein Mobiltelefon war kaputt.');
  await page.keyboard.press('Escape');
  await page.click('#toggle-focus');
  await page.click('#toggle-focus');
  await page.click('#lang-de');
  await addPerson(page, 'Muster Test', 'f');
  await page.fill('#text', 'SUB1');
  assert.equal(await page.inputValue('#text'), 'Muster Test');
  await page.locator('.tpl-add').first().click();
  page.on('dialog', (d) => d.accept());
  await Promise.all([page.waitForEvent('download'), page.click('#do-word')]);
  for (const [method, url, body] of requests) {
    assert.equal(method, 'GET');
    assert.equal(body, null);
    assert.ok(
      url.startsWith('blob:') || ['proof-worker.js', 'lt_wasm.js', 'version.js'].some((f) => url === base + f),
      url
    );
  }
  await ctx.close();
});

