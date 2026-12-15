const test = require('node:test'),
  assert = require('node:assert/strict');
const { DOMParser, XMLSerializer } = require('@xmldom/xmldom');
const JSZip = require('jszip');
globalThis.DOMParser = DOMParser;
globalThis.XMLSerializer = XMLSerializer;
const PRDocx = require('../docx-forms.js');
const { dotsForm, fieldForm, sdtForm } = require('./fixtures.js');

const textOf = async (buf) => {
  const xml = await (await JSZip.loadAsync(buf)).file('word/document.xml').async('string');
  return xml
    .replace(/<w:br\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '');
};

test('dotted lines: detects gaps with sensible labels', async () => {
  const d = await PRDocx.load(await dotsForm(), JSZip);
  const labels = d.gaps.map((g) => g.label);
  assert.deepEqual(labels, [
    'Name',
    'Vorname',
    'Geburtsdatum',
    'in',
    'Wohnort',
    'Telefon',
    'Datum',
    'Uhrzeit'
  ]);
  assert.ok(d.gaps.every((g) => g.kind === 'text' && g.source === 'dots'));
});

test('dotted lines: fills, including a line split across runs, and keeps the surrounding text', async () => {
  const d = await PRDocx.load(await dotsForm(), JSZip);
  const byLabel = Object.fromEntries(d.gaps.map((g) => [g.label, g.id]));
  const out = await PRDocx.build(d, {
    [byLabel.Name]: 'MUSTER',
    [byLabel.Vorname]: 'Max',
    [byLabel.Geburtsdatum]: '01.02.1990',
    [byLabel.in]: 'Luxembourg',
    [byLabel.Wohnort]: 'Rue 1, Bettembourg',
    [byLabel.Datum]: '15.12.2026'
  });
  const t = await textOf(out);
  assert.match(t, /Name: MUSTER Vorname: Max/);
  assert.match(t, /Geburtsdatum: 01\.02\.1990 in Luxembourg/);
  assert.match(t, /Wohnort\s*Rue 1, Bettembourg/);
  assert.match(t, /Datum: 15\.12\.2026\s+Uhrzeit: \.{8}/); // untouched gap stays a dotted line
  assert.doesNotMatch(t, /Name: \./);
});

test('building twice from the same source is repeatable (source is not mutated)', async () => {
  const d = await PRDocx.load(await dotsForm(), JSZip);
  const id = d.gaps[0].id;
  const a = await textOf(await PRDocx.build(d, { [id]: 'A' }));
  const b = await textOf(await PRDocx.build(d, { [id]: 'B' }));
  assert.match(a, /Name: A /);
  assert.match(b, /Name: B /);
  assert.match(await textOf(await PRDocx.build(d, {})), /Name: \.{10,}/);
});

test('multi-line values become line breaks', async () => {
  const d = await PRDocx.load(await dotsForm(), JSZip);
  const out = await PRDocx.build(d, { [d.gaps[0].id]: 'Zeile1\nZeile2' });
  assert.match(await textOf(out), /Name: Zeile1\nZeile2 /);
});

test('legacy form fields: text, dropdown, checkbox', async () => {
  const d = await PRDocx.load(await fieldForm(), JSZip);
  assert.deepEqual(
    d.gaps.map((g) => [g.kind, g.label]),
    [
      ['text', 'Name'],
      ['select', 'Geschlecht'],
      ['check', 'Rechtsbelehrung erfolgt']
    ]
  );
  assert.deepEqual(d.gaps[1].options, ['männlich', 'weiblich', 'divers']);
  const [name, sex, chk] = d.gaps.map((g) => g.id);
  const out = await PRDocx.build(d, { [name]: 'Muster', [sex]: 'weiblich', [chk]: true });
  const xml = await (await JSZip.loadAsync(out)).file('word/document.xml').async('string');
  assert.match(xml, /Muster/);
  assert.match(xml, /<w:result w:val="1"\/>/);
  assert.match(xml, /<w:checked\/>/);
  // render copy shows a glyph instead of the field, so the browser preview can display it
  const preview = await textOf(await PRDocx.build(d, { [chk]: true }, { forRender: true }));
  assert.match(preview, /☒ Rechtsbelehrung/);
  assert.match(await textOf(await PRDocx.build(d, {}, { forRender: true })), /☐ Rechtsbelehrung/);
});

test('content controls: text, checkbox, dropdown', async () => {
  const d = await PRDocx.load(await sdtForm(), JSZip);
  assert.deepEqual(
    d.gaps.map((g) => [g.kind, g.label]),
    [
      ['text', 'Tatort'],
      ['check', 'Anzeige erstattet'],
      ['select', 'Status']
    ]
  );
  const [ort, chk, st] = d.gaps.map((g) => g.id);
  const out = await PRDocx.build(d, { [ort]: 'Bahnhof', [chk]: true, [st]: 'erledigt' });
  const xml = await (await JSZip.loadAsync(out)).file('word/document.xml').async('string');
  assert.match(xml, /Bahnhof/);
  assert.doesNotMatch(xml, /showingPlcHdr|PlaceholderText|Klicken Sie hier/);
  assert.match(xml, /w14:checked w14:val="1"/);
  assert.match(xml, /erledigt/);
});

test('bracket placeholders are only detected when asked for', async () => {
  const buf = await require('./fixtures.js').docx('<w:p><w:r><w:t>Am [Datum] in [Ort]</w:t></w:r></w:p>');
  assert.equal((await PRDocx.load(buf, JSZip)).gaps.length, 0);
  const d = await PRDocx.load(buf, JSZip, { brackets: true });
  assert.deepEqual(
    d.gaps.map((g) => g.label),
    ['Datum', 'Ort']
  );
  assert.match(await textOf(await PRDocx.build(d, { g0: '1.1.', g1: 'Bern' })), /Am 1\.1\. in Bern/);
});

test('rejects things that are not Word documents', async () => {
  await assert.rejects(() => PRDocx.load(Buffer.from('nope'), JSZip));
});
