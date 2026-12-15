const test = require('node:test'),
  assert = require('node:assert/strict');
const D = require('../forms-data.js');
const k = (l) => D.semanticKey(l);

test('recognises common German and French labels', () => {
  const cases = {
    Name: 'lastname',
    'Name:': 'lastname',
    Nachname: 'lastname',
    Vorname: 'firstname',
    'Name, Vorname': 'fullname',
    'Name und Vorname': 'fullname',
    'Nom et prénom': 'fullname',
    Geburtsdatum: 'birthdate',
    'geboren am': 'birthdate',
    Geburtsort: 'birthplace',
    Staatsangehörigkeit: 'nationality',
    Wohnort: 'address',
    Adresse: 'address',
    Telefon: 'phone',
    Datum: 'date',
    Uhrzeit: 'time',
    Tatort: 'place',
    Dienststelle: 'unit',
    Protokollnummer: 'reportNo',
    'Name (Nachname)': 'lastname'
  };
  for (const [label, key] of Object.entries(cases)) assert.equal(k(label), key, label);
  assert.equal(k('Beschreibung des Vorfalls'), null);
  assert.equal(k(''), null);
});

test('fills from general data and from the chosen person', () => {
  const data = {
    general: { date: '15.12.2026', time: '10:30', place: 'Bahnhof', unit: 'C3R' },
    people: [
      { lastname: 'Muster', firstname: 'Max', birthdate: '01.02.1990' },
      { lastname: 'Beispiel', firstname: 'Eva' }
    ]
  };
  assert.deepEqual(D.autoValue('Datum', data, 0), { key: 'date', value: '15.12.2026' });
  assert.equal(D.autoValue('Name', data, 1).value, 'Beispiel');
  assert.equal(D.autoValue('Name, Vorname', data, 0).value, 'MUSTER Max');
  assert.equal(D.autoValue('Geburtsdatum', data, 1).value, '');
  assert.equal(D.autoValue('Name', data, 5).value, ''); // no such person
  assert.equal(D.autoValue('Irgendwas', data, 0).value, '');
});

test('short labels are resolved with the surrounding text', () => {
  assert.equal(D.semanticKey('in', 'Geburtsdatum: ........ in ▁▁▁'), 'birthplace');
  assert.equal(D.semanticKey('in', 'Wohnhaft in ▁▁▁'), null);
});

test('parsePerson: free text becomes person fields', () => {
  const PRData = require('../forms-data.js');
  const p = PRData.parsePerson(
    'Muster Max, geb. 01.02.1990 in Bern, CH, Hauptstrasse 5, 3000 Bern, 079 123 45 67, Schreiner',
    { lastFirst: true }
  );
  assert.deepEqual(p, {
    birth: '01.02.1990',
    birthplace: 'Bern',
    contact: '079 123 45 67',
    address: 'Hauptstrasse 5, 3000 Bern',
    nationality: 'Schweiz',
    name: 'Max Muster',
    profession: 'Schreiner'
  });
  assert.equal(PRData.parsePerson('MUSTER Max, 01.02.1990, Schweizer').name, 'Max Muster');
  assert.equal(PRData.parsePerson('Name: Anna Beispiel\nGeburtsdatum: 3.4.85').birth, '3.4.85');
  assert.deepEqual(PRData.parsePerson('   '), {});
});

test('vehicles, objects and roles are recognised from text', () => {
  assert.deepEqual(D.parseVehicle('ZH 123456, schwarzer VW Golf 7, Kratzer links'), {
    plate: 'ZH 123456',
    color: 'Schwarz',
    make: 'VW Golf 7',
    notes: 'Kratzer links'
  });
  assert.equal(D.parseVehicle('BE-123 456 weisser Audi A4').plate, 'BE 123456');
  assert.deepEqual(D.parseObject('2x Parfum Dior, Wert CHF 120.50, Asservat 12'), {
    reference: '12',
    quantity: '2',
    name: 'Parfum Dior',
    description: 'Wert CHF 120.50'
  });
  assert.equal(D.roleOf('Name der geschädigten Person', ''), 'injured');
  assert.equal(D.roleOf('Beschuldigter', ''), 'suspect');
  assert.equal(D.roleOf('Name', ''), '');
});

test('gender is recognised in captured text and as a form value', () => {
  assert.equal(D.parsePerson('Frau Anna Beispiel, 01.02.1990').gender, 'f');
  assert.equal(D.parsePerson('Herr Max Muster').gender, 'm');
  assert.equal(D.valueForKey('gender', { people: [{ gender: 'f' }] }, 0), 'weiblich');
  assert.equal(D.semanticKey('Geschlecht'), 'gender');
});
