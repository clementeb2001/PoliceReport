// Run with: node --test tests/features.test.js
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'features.js'), 'utf8'), ctx);
const F = ctx.window.PRFeatures;
const dict = (o) => Object.assign(Object.create(null), o);

test('parseDate accepts valid dates and rejects invalid ones', () => {
  assert.notEqual(F.parseDate('15.12.2026'), null);
  assert.notEqual(F.parseDate('2026-12-15'), null);
  assert.equal(F.parseDate('31.02.2026'), null);
  assert.equal(F.parseDate('abc'), null);
  assert.equal(F.parseDate('1.1.1800'), null);
});
test('parseTime validates ranges', () => {
  assert.notEqual(F.parseTime('10:30'), null);
  assert.notEqual(F.parseTime('9h05'), null);
  assert.equal(F.parseTime('24:00'), null);
  assert.equal(F.parseTime('10:60'), null);
});
test('optional blocks and grammatical forms', () => {
  const s = { body: 'A[[?X]] B[[/]] [[form:m|f|p]]', options: dict({ X: true }), grammar: 'f' };
  assert.equal(F.activeBody(s), 'A B f');
  assert.equal(F.activeBody({ ...s, options: dict() }), 'A f');
  assert.match(F.activeBody({ ...s, grammar: '' }), /@grammaticalForm/);
  assert.equal(JSON.stringify(F.options(s.body)), '["X"]');
});
test('option labels named like Object members do not leak from the prototype', () => {
  const s = { body: 'a[[?constructor]]b[[/]]', options: dict(), grammar: '' };
  assert.equal(F.activeBody(s), 'a');
});
test('audit flags end before start and out-of-order sections', () => {
  const fieldNames = (b) => [...new Set([...b.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1].trim()))];
  const sv = (s, f) => (Object.hasOwn(s.values, f) ? s.values[f] : '');
  const mk = (d, t) => ({
    title: 'T',
    body: 'Am {{Datum}} um {{Uhrzeit}}',
    values: dict({ Datum: d, Uhrzeit: t }),
    persons: dict(),
    options: dict(),
    grammar: ''
  });
  const issues = F.audit([mk('15.12.2026', '12:00'), mk('15.12.2026', '11:00')], [], sv, fieldNames, 'de');
  assert.ok(issues.some((i) => /liegt zeitlich vor/.test(i)));
  assert.equal(F.audit([mk('15.12.2026', '11:00')], [], sv, fieldNames, 'de').length, 0);
});
test('presets exist for both languages', () => {
  for (const l of ['de', 'fr']) assert.equal(F.presets(l).length, 5);
});

test('audit flags future dates, future times and implausibly old dates', () => {
  const fieldNames = (b) => [...new Set([...b.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1].trim()))];
  const sv = (s, f) => (Object.hasOwn(s.values, f) ? s.values[f] : '');
  const mk = (d, tm) => ({
    title: 'T',
    body: 'Am {{Datum}} um {{Uhrzeit}}',
    values: dict({ Datum: d, Uhrzeit: tm }),
    persons: dict(),
    options: dict(),
    grammar: ''
  });
  const now = new Date(2026, 11, 15, 12, 0); // local time
  const run = (d, tm) => F.audit([mk(d, tm)], [], sv, fieldNames, 'de', now);
  assert.ok(run('16.12.2026', '08:00').some((i) => /Zukunft/.test(i)));
  assert.ok(run('15.12.2026', '18:00').some((i) => /Uhrzeit liegt in der Zukunft/.test(i)));
  assert.ok(run('01.01.1990', '08:00').some((i) => /weit zurück/.test(i)));
  assert.equal(run('15.12.2026', '11:00').length, 0);
  assert.equal(run('14.12.2026', '23:59').length, 0);
});
