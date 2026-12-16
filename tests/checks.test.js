const test = require('node:test'),
  assert = require('node:assert/strict');
const C = require('../checks.js');
const pf = (s) => {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : null;
};

test('text checks: mixed formats, ß, repeated words, names, time ranges, tokens', () => {
  const r = C.textChecks(
    'Am 15.12.2026 und 1/2/2026 um 10:30 und 10.30 Uhr. Muster und MUSTER, der der Mann, Straße, von 23:00 bis 01:00 @P3',
    'de'
  ).join('\n');
  for (const re of [/Datumsformate/, /Uhrzeitformate/, /«ß»/, /Wortwiederholung/, /MUSTER \/ Muster/, /Zeitraum prüfen/, /Kürzel ohne Person: @P3/])
    assert.match(r, re);
  assert.deepEqual(C.textChecks('Am 15.12.2026 um 10:30 sah Muster die Strasse.', 'de'), []);
});

test('timeline checks: future dates and enclosures dated before the complaint', () => {
  const now = Date.UTC(2026, 11, 15);
  const r = C.timelineChecks(
    [{ date: '01.01.2030' }],
    [
      { ref: 'JDA 2026/123456-2', type: 'Anzeige / Klage', date: '10.12.2026' },
      { ref: 'JDA 2026/123456-3', type: 'Einvernahme beschuldigte Person', date: '09.12.2026' }
    ],
    pf,
    () => 0,
    now,
    'de'
  );
  assert.equal(r.length, 2);
  assert.match(r.join(), /Zukunft/);
  assert.match(r.join(), /-3 ist vor der Anzeige/);
});

test('person tokens expand to names and details', () => {
  const people = [{ name: 'Max Muster', birth: '01.02.1990' }];
  assert.equal(C.expandTokens('@P1 / @P1.Name / @P1.Vorname / @P1.geb / @P2', people), 'Max Muster / Muster / Max / 01.02.1990 / @P2');
});

test('duplicate people are found and merged', () => {
  const ppl = [{ name: 'Max Muster' }, { name: 'Muster Max', birth: '01.02.1990' }, { name: 'Anna Beispiel' }];
  assert.deepEqual(C.personDuplicates(ppl), [[0, 1]]);
  assert.deepEqual(C.mergePersons({ id: 'a', name: 'Max Muster', birth: '' }, { id: 'b', name: 'x', birth: '01.02.1990' }), {
    id: 'a',
    name: 'Max Muster',
    birth: '01.02.1990'
  });
});

test('SUB tokens and data tokens expand', () => {
  const people = [{ name: 'Max Muster', birth: '01.02.1990' }, { name: 'Anna Beispiel' }];
  const ctx = { date: '15.12.2026', time: '10:30', place: 'Bern', az: 'JDA 2026/123456-1', officer: 'Kpl Müller' };
  assert.equal(
    C.expandTokens('SUB1 (geb. SUB1.geb) traf sub2 am @D um @T in @O, @AZ, @N, SUB3, @{{x}}', people, ctx),
    'Max Muster (geb. 01.02.1990) traf Anna Beispiel am 15.12.2026 um 10:30 in Bern, JDA 2026/123456-1, Kpl Müller, SUB3, @{{x}}'
  );
  assert.match(C.textChecks('Offen {{Ort}} und SUB4', 'de').join('\n'), /Kürzel ohne Person: SUB4[\s\S]*Offene Platzhalter/);
});

test('grammatical form follows the genders; Anrede and er/sie tokens', () => {
  const m = { gender: 'm' },
    f = { gender: 'f' };
  assert.equal(C.autoGrammar([m]), 'm');
  assert.equal(C.autoGrammar([f]), 'f');
  assert.equal(C.autoGrammar([f, f]), 'pf');
  assert.equal(C.autoGrammar([m, f]), 'p');
  assert.equal(C.autoGrammar([m, { name: 'x' }]), '');
  assert.equal(C.autoGrammar([]), '');
  assert.equal(
    C.expandTokens('SUB1.Anrede SUB1.Name: SUB1.er', [{ name: 'Anna Beispiel', gender: 'f' }]),
    'Frau Beispiel: sie'
  );
});

test('feminize: masculine template wording becomes feminine, fields and tokens stay untouched', () => {
  const f = (x, l = 'de') => C.feminize(x, l);
  assert.equal(
    f('Der Beschuldigte {{Person}} gab an, er habe sein Handy verloren. Dem Beschuldigten wurde ihm bekannt gegeben.'),
    'Die Beschuldigte {{Person}} gab an, sie habe ihr Handy verloren. Der Beschuldigten wurde ihr bekannt gegeben.'
  );
  assert.equal(f('Herr SUB1.Name, der Zeuge, sagte aus.'), 'Frau SUB1.Name, die Zeugin, sagte aus.');
  assert.equal(f('Den mutmasslichen Täter sah der Lenker.'), 'Die mutmassliche Täterin sah die Lenkerin.');
  assert.equal(f('Ein Beschuldigter, einem Geschädigten, des Verdächtigen'), 'Eine Beschuldigte, einer Geschädigten, der Verdächtigen');
  // protected: data tokens and open fields
  assert.equal(f('Am @D in @O: der Täter {{Täter}} SUB2.Vorname'), 'Am @D in @O: die Täterin {{Täter}} SUB2.Vorname');
  // plural article forms are not touched
  assert.equal(f('Die Täter und die Beschuldigten'), 'Die Täter und die Beschuldigten');
  assert.equal(f('Il a été interpellé. Le prévenu.', 'fr'), 'Elle a été interpellée. La prévenue.');
});

test('feminize: interpreters, lawyers, doctors, police officers', () => {
  const f = (x) => C.feminize(x, 'de');
  assert.equal(f('Der Dolmetscher übersetzte. Dem Dolmetscher wurde gedankt.'), 'Die Dolmetscherin übersetzte. Der Dolmetscherin wurde gedankt.');
  assert.equal(f('Den Rechtsanwalt und des Arztes, ein Polizist, dem Polizisten'), 'Die Rechtsanwältin und der Ärztin, eine Polizistin, der Polizistin');
  assert.equal(f('Die Dolmetscher (Mehrzahl)'), 'Die Dolmetscher (Mehrzahl)');
});
