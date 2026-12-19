// Unit tests of the DOM-free helpers: text.js, hinweise.js, schutz.js, word.js.
const test = require('node:test'),
  assert = require('node:assert/strict');
const X = require('../text.js'),
  H = require('../hinweise.js'),
  G = require('../schutz.js');

test('SUB tokens and data tokens expand', () => {
  const people = [{ name: 'Max Muster', birth: '01.02.1990' }, { name: 'Anna Beispiel' }];
  const ctx = { date: '15.12.2026', time: '10:30', place: 'Bern', az: 'JDA 2026/123456-1', officer: 'Kpl Müller' };
  assert.equal(
    X.expandTokens('SUB1 (geb. SUB1.geb) traf sub2 am @D um @T in @O, @AZ, @N, SUB3, @{{x}}', people, ctx),
    'Max Muster (geb. 01.02.1990) traf Anna Beispiel am 15.12.2026 um 10:30 in Bern, JDA 2026/123456-1, Kpl Müller, SUB3, @{{x}}'
  );
  assert.equal(X.expandTokens('@P1 / @P1.Name / @P1.Vorname / @P3', people), 'Max Muster / Muster / Max / @P3');
});

test('grammatical form follows the genders; Anrede and er/sie tokens', () => {
  const m = { gender: 'm' },
    f = { gender: 'f' };
  assert.equal(X.autoGrammar([m]), 'm');
  assert.equal(X.autoGrammar([f]), 'f');
  assert.equal(X.autoGrammar([f, f]), 'pf');
  assert.equal(X.autoGrammar([m, f]), 'p');
  assert.equal(X.autoGrammar([m, { name: 'x' }]), '');
  assert.equal(X.autoGrammar([]), '');
  assert.equal(
    X.expandTokens('SUB1.Anrede SUB1.Name: SUB1.er', [{ name: 'Anna Beispiel', gender: 'f' }]),
    'Frau Beispiel: sie'
  );
});

test('feminize: masculine template wording becomes feminine, fields and tokens stay untouched', () => {
  const f = (x, l = 'de') => X.feminize(x, l);
  assert.equal(
    f('Der Beschuldigte {{Person}} gab an, er habe sein Handy verloren. Dem Beschuldigten wurde ihm bekannt gegeben.'),
    'Die Beschuldigte {{Person}} gab an, sie habe ihr Handy verloren. Der Beschuldigten wurde ihr bekannt gegeben.'
  );
  assert.equal(f('Herr SUB1.Name, der Zeuge, sagte aus.'), 'Frau SUB1.Name, die Zeugin, sagte aus.');
  assert.equal(f('Den mutmasslichen Täter sah der Lenker.'), 'Die mutmassliche Täterin sah die Lenkerin.');
  assert.equal(
    f('Ein Beschuldigter, einem Geschädigten, des Verdächtigen'),
    'Eine Beschuldigte, einer Geschädigten, der Verdächtigen'
  );
  assert.equal(f('Am @D in @O: der Täter {{Täter}} SUB2.Vorname'), 'Am @D in @O: die Täterin {{Täter}} SUB2.Vorname');
  assert.equal(f('Die Täter und die Beschuldigten'), 'Die Täter und die Beschuldigten');
  assert.equal(f('Il a été interpellé. Le prévenu.', 'fr'), 'Elle a été interpellée. La prévenue.');
});

test('feminize: interpreters, lawyers, doctors, police officers', () => {
  const f = (x) => X.feminize(x, 'de');
  assert.equal(
    f('Der Dolmetscher übersetzte. Dem Dolmetscher wurde gedankt.'),
    'Die Dolmetscherin übersetzte. Der Dolmetscherin wurde gedankt.'
  );
  assert.equal(
    f('Den Rechtsanwalt und des Arztes, ein Polizist, dem Polizisten'),
    'Die Rechtsanwältin und der Ärztin, eine Polizistin, der Polizistin'
  );
  assert.equal(f('Die Dolmetscher (Mehrzahl)'), 'Die Dolmetscher (Mehrzahl)');
});

test('optional parts and grammatical forms; no prototype leaks', () => {
  const s = { body: 'A[[?X]] B[[/]] [[form:m|f|p]]', options: { X: true }, grammar: 'f' };
  assert.equal(X.activeBody(s), 'A B f');
  assert.equal(X.activeBody({ ...s, options: {} }), 'A f');
  assert.match(X.activeBody({ ...s, grammar: '' }), /@grammaticalForm/);
  assert.equal(X.activeBody({ body: 'a[[?constructor]]b[[/]]' }), 'a');
  assert.equal(X.activeBody({ body: 'Der Zeuge kam.', grammar: 'f' }), 'Die Zeugin kam.');
});

test('writing hints: grammar, open fields, invalid dates and times', () => {
  const msgs = (t, l = 'de') => H.reportHints(t, l).map((h) => h.original + ' | ' + h.message);
  const de = msgs('Die Zeugen ist gekommen. Am 31.02.2026 um 25:10 sah er {{Ort}}. Er gab an dass er da war.').join(
    '\n'
  );
  for (const re of [/Die Zeugen ist/, /31\.02\.2026/, /25:10/, /\{\{Ort\}\}/, /gab an dass/]) assert.match(de, re);
  assert.match(msgs('Les témoins a vu la voiture.', 'fr').join('\n'), /Les témoins a/);
  assert.deepEqual(msgs('Am 15.12.2026 um 10:30 kam der Zeuge.'), []);
});

test('guard: quotes, words in capitals and changed facts', () => {
  assert.deepEqual(G.quoteSpans('Er sagte „Hallo“ und «Salut».'), [
    [9, 16],
    [21, 28]
  ]);
  assert.deepEqual(
    G.uppercaseWords('MÜLLER bei ACME und Bern').map((m) => m[0]),
    ['MÜLLER', 'ACME']
  );
  assert.equal(G.keepCase('MÜLLER war da.', 'Müller befand sich dort.'), 'MÜLLER befand sich dort.');
  const changed = (a, b, o = {}) => G.changedFacts(a, b, { lang: 'de', ...o });
  assert.equal(changed('Wir kamen um 12:30 an.', 'Um 12:30 kamen wir an.'), false);
  assert.equal(changed('Wir kamen um 12:30 an.', 'Wir kamen um 13:30 an.'), true);
  assert.equal(changed('Er war nicht da.', 'Er war da.'), true);
  assert.equal(changed('Muster Hans kam.', 'Hans kam.', { names: ['Muster Hans'] }), true);
  assert.equal(changed('In Bern war es ruhig.', 'Es war ruhig.', { place: 'Bern' }), true);
});

test('word: docx is built with header, text and signature', async () => {
  global.JSZip = require('jszip');
  const W = require('../word.js');
  const blob = await W.buildDocx(
    'Zeile 1\n\nZeile <2> & \u000C',
    [
      ['JDA 2026/123456-1', true],
      ['Bern', false]
    ],
    'Amtierende(r): X'
  );
  const zip = await global.JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(
    xml,
    /JDA 2026\/123456-1[\s\S]*Bern[\s\S]*Zeile 1[\s\S]*Zeile &lt;2&gt; &amp; <[\s\S]*Amtierende\(r\): X/
  );
  assert.doesNotMatch(xml, /\u000C/);
});

test('amtsstil: formal suggestions, indirect speech and no shortening hints', () => {
  const H = require('../hinweise.js');
  const de = (t) => H.reportHints(t, 'de').filter((h) => h.kind === 'formal');
  const sug = (t, o) => de(t).find((h) => h.original === o)?.suggestions;
  assert.deepEqual(sug('Sein Handy war kaputt.', 'Handy'), ['Mobiltelefon']);
  assert.deepEqual(sug('Danach ging er.', 'Danach'), ['Im Anschluss daran', 'Anschließend']);
  assert.deepEqual(sug('Wir kontrollierten den Lenker.', 'Wir kontrollierten den Lenker'), [
    'Der Lenker wurde einer Kontrolle unterzogen'
  ]);
  assert.deepEqual(sug('Er sagte: „Ich war zu Hause.“', 'sagte: „Ich war zu Hause.“'), [
    'gab an, er sei zu Hause gewesen.'
  ]);
  const quote = de('Die Zeugin meinte: Ich habe meinen Schlüssel verloren.')[0];
  assert.equal(quote.allowQuote, true);
  assert.deepEqual(quote.suggestions, ['gab an, sie habe ihren Schlüssel verloren.']);
  assert.equal(
    H.reportHints(
      'Im Anschluss daran wurde aus diesem Grund festgestellt, dass zum jetzigen Zeitpunkt nichts fehlte.',
      'de'
    ).length,
    0
  );
  const fr = H.reportHints('Il a dit : « Je suis rentré chez moi. » Nous avons contrôlé le conducteur.', 'fr');
  assert.ok(fr.some((h) => h.suggestions.includes('a déclaré qu’il était rentré chez lui.')));
  assert.ok(fr.some((h) => h.suggestions.includes('Il a été procédé au contrôle du conducteur')));
});

test('amtsstil: extended vocabulary, passive forms and no false alarms', () => {
  const A = require('../amtsstil.js');
  const first = (t, lang = 'de') => Object.fromEntries(A.amtsHints(t, lang).map((h) => [h.original, h.suggestions[0]]));
  const de = first(
    'Anschließend durchsuchten wir das Fahrzeug. Wir stellten das Messer sicher. Ich nahm ihn fest. ' +
      'Wir trafen um 22.10 Uhr vor Ort ein. Er roch stark nach Alkohol. Er ist rumgelaufen.'
  );
  assert.equal(
    de['Anschließend durchsuchten wir das Fahrzeug'],
    'Anschließend wurde das Fahrzeug einer Durchsuchung unterzogen'
  );
  assert.equal(de['Wir stellten das Messer sicher'], 'Das Messer wurde sichergestellt');
  assert.equal(de['Ich nahm ihn fest'], 'Er wurde festgenommen');
  assert.equal(de['Wir trafen um 22.10 Uhr vor Ort ein'], 'Die Patrouille traf um 22.10 Uhr vor Ort ein');
  assert.equal(de['Er roch stark nach Alkohol'], 'Bei ihm wurde starker Alkoholgeruch wahrgenommen');
  assert.equal(de.rumgelaufen, 'herumgelaufen');
  const speech = first('Er sagte: „Ich rief die Polizei an.“ Der Mann erklärte: „Ich sah, dass er wegrannte.“');
  assert.equal(speech['sagte: „Ich rief die Polizei an.“'], 'gab an, er habe die Polizei angerufen.');
  assert.equal(speech['erklärte: „Ich sah, dass er wegrannte.“'], 'erklärte, er habe gesehen, dass er wegrannte.');
  // Namen in Großbuchstaben, Farben, Rausch, Heim und förmlicher Text bleiben unmarkiert
  for (const t of [
    'AUTO-SERVICE MÜLLER war geschlossen.',
    'Das Fahrzeug war blau.',
    'Er stand unter Rausch.',
    'Sie lebt in einem Heim.',
    'Vor Ort wurde der Lenker angetroffen und einer Kontrolle unterzogen. Er gab an, er habe die Vorfahrt übersehen.'
  ])
    assert.deepEqual(A.amtsHints(t, 'de'), [], t);
  const fr = first(
    'Il a dit : « Je n’ai rien fait. » On l’a menotté. Ensuite, nous avons interpellé l’individu.',
    'fr'
  );
  assert.equal(fr['a dit : « Je n’ai rien fait. »'], 'a déclaré qu’il n’avait rien fait.');
  assert.equal(fr['On l’a menotté'], 'Il a été procédé à son menottage');
  assert.equal(fr['nous avons interpellé l’individu'], 'il a été procédé à l’interpellation de l’individu');
  assert.deepEqual(A.amtsHints('Ci-joint le rapport.', 'fr'), []);
});

test('handover frames: round trip, checksum and shape check', async () => {
  const U = require('../uebergabe.js');
  const state = {
    workspace: {
      docs: [{ title: '', text: 'Bericht ' + 'ä'.repeat(3000), versions: [] }],
      current: 0,
      previousNames: []
    },
    text: 'Bericht über die Kontrolle. ' + 'x'.repeat(4000),
    people: [{ name: 'Muster Max' }],
    vehicles: [],
    objects: [],
    lang: 'de',
    fields: [],
    header: ['', '', ''],
    selected: ''
  };
  const frames = await U.pack(state);
  assert.ok(frames.length >= 1 && frames.every((f) => f.startsWith('PR1|') && f.length < 700));
  assert.deepEqual(await U.unpack([...frames].reverse().map(U.frame)), state);
  assert.equal(U.frame('hallo'), null);
  const broken = frames.map(U.frame);
  broken[0] = { ...broken[0], data: broken[0].data.replace(/^./, (c) => (c === 'A' ? 'B' : 'A')) };
  await assert.rejects(U.unpack(broken));
  if (frames.length > 1) await assert.rejects(U.unpack(frames.slice(1).map(U.frame)));
  assert.equal(U.valid({ text: 1 }), false);
  assert.equal(U.valid(state), true);
});

test('handover file: only the paired device opens it, tampering is detected', async () => {
  const U = require('../uebergabe.js');
  const state = {
    text: 'Bericht für den Laptop',
    people: [],
    vehicles: [],
    objects: [],
    lang: 'de',
    fields: [],
    header: []
  };
  const p = U.newPair();
  assert.deepEqual(U.pairCode(p.code).raw, p.raw);
  assert.equal(U.pairCode('PRK1|x|y'), null);
  const mine = await U.pairKey(p.id, p.raw),
    other = U.newPair();
  const file = await U.seal(state, mine);
  assert.doesNotMatch(file, /Bericht für/);
  assert.deepEqual(await U.unseal(file, await U.pairKey(p.id, p.raw)), state);
  await assert.rejects(U.unseal(file, await U.pairKey(other.id, other.raw)), /pair/);
  await assert.rejects(U.unseal(file, await U.pairKey(p.id, other.raw)), /broken/);
  await assert.rejects(U.unseal(file, null), /pair/);
  await assert.rejects(U.unseal('hallo', mine), /format/);
  const line = file.split('\n')[1];
  const bad = file.replace(line, line.slice(0, -4) + (line.endsWith('AAAA') ? 'BBBB' : 'AAAA'));
  await assert.rejects(U.unseal(bad, mine), /broken/);
});


test('advisory completeness checks in German and French never suggest replacements', () => {
  const hints = (s, lang = 'de') => H.reportHints(s, lang).filter((h) => h.advisory);
  for (const [lang, incomplete, complete] of [
    ['de', 'Das Mobiltelefon wurde beschlagnahmt.', 'Das Mobiltelefon wurde beschlagnahmt und dem Asservatendienst übergeben.'],
    ['de', 'Die Verkäuferin meldete einen Diebstahl.', 'Die Verkäuferin meldete einen Diebstahl in Höhe von 120 Euro.'],
    ['de', 'Die Identität wurde überprüft.', 'Die Identität wurde anhand eines Personalausweises überprüft.'],
    ['de', 'Die Staatsanwaltschaft wurde informiert.', 'Die Staatsanwaltschaft wurde informiert. Die Entscheidung erfolgte mündlich.'],
    ['fr', 'Le téléphone a été saisi.', 'Le téléphone a été saisi et déposé au dépôt.'],
    ['fr', 'Un vol a été signalé.', 'Un vol a été signalé. La valeur est de 120 euros.'],
    ['fr', 'Il a été procédé à une vérification de l’identité.', 'Il a été procédé à une vérification de l’identité sur présentation du passeport.'],
    ['fr', 'Le parquet a été avisé.', 'Le parquet a été avisé. Aucune instruction supplémentaire.']
  ]) {
    const found = hints(incomplete, lang);
    assert.equal(found.length, 1, incomplete);
    assert.equal(found[0].kind, 'facts');
    assert.deepEqual(found[0].suggestions, []);
    assert.equal(incomplete.slice(found[0].start, found[0].end), found[0].original);
    assert.equal(hints(complete, lang).length, 0, complete);
  }
  assert.equal(hints('Das Telefon wurde nicht beschlagnahmt.').length, 0);
  assert.equal(hints('Le téléphone n’a pas été saisi.', 'fr').length, 0);
  assert.equal(hints('Er sagte: „Mein Handy wurde gestohlen.“').length, 0);
  assert.equal(hints('Die Ware wurde gestohlen. Der Wert ist unbekannt.').length, 0);
  assert.equal(hints('Die Ware wurde gestohlen. Die Ware wurde gestohlen.').length, 1);
  assert.equal(hints('Wir trafen am Einsatzort ein.').length, 0);
});

test('3.0: separate incomplete measures and compare amounts only under explicit references', () => {
  const hints = (s,l='de') => H.reportHints(s,l).filter(x=>x.advisory);
  const a = 'Das Telefon wurde beschlagnahmt und übergeben.\nDer Schlüssel wurde beschlagnahmt.';
  assert.deepEqual(hints(a).map(x=>x.start),[a.lastIndexOf('beschlagnahmt')]);
  assert.equal(hints('Le téléphone a été saisi et déposé.\nLe sac a été saisi.', 'fr').length,1);
  assert.equal(hints('GEG1: 20 €. GEG1: 25 €').length,1);
  assert.equal(hints('GEG1: 20 €. GEG2: 25 €').length,0);
  assert.equal(hints('GEG1: 20 €. GEG1: 20,00 EUR').length,0);
});

test('3.0: explicit event identifiers and numbered object lists', () => {
  const hints = (s,l='de') => H.reportHints(s,l).filter(x=>x.advisory);
  assert.equal(hints('Ankunft 1: 13:15. Ankunft 1: 13:45.').length,1);
  assert.equal(hints('Ankunft 1: 13:15. Ankunft 2: 13:45.').length,0);
  assert.equal(hints('3 Gegenstände:\n- A\n- B').length,1);
  assert.equal(hints('2 objets :\n1. A\n2. B','fr').length,0);
});

test('4.0 QuickParts compose without losing mandatory fields or looping',()=>{
  const S=require('../studio.js');
  const a={shortcut:'a',body:'Vor [[;b]]',rules:{ort:'auto'}},b={shortcut:'b',body:'{{Ort}}',rules:{ort:'must'}};
  const result=S.compose(a,[a,b],'de');
  assert.equal(result.body,'Vor {{Ort}}');
  assert.equal(result.rules.ort,'must');
  b.body='[[;a]]';
  assert.match(S.compose(a,[a,b],'de').body,/Baustein prüfen/);
  assert.match(S.compose(a,[a],'fr').body,/Vérifier/);
});
test('4.0 comparison respects quoted statements, formatting and references',()=>{
  const S=require('../studio.js');
  const docs=[{text:'GEG1 Wert 12,00 €\nFZG1: AB 1234\nSUB1 geb. 01.02.1998'},
    {text:'GEG1 Wert 12 EUR\nFZG1: AB-1234\nSUB1 geb. 1.2.1999\n„GEG1 Wert 99 €“'}];
  assert.deepEqual(S.across(docs,'de').map(x=>x.label),['Geburtsdatum']);
  assert.equal(S.across([{text:'GEG1 Anzahl 3'},{text:'GEG1 Anzahl 4'}],'de').length,1);
});
test('4.0 suggestions exclude numeric identifiers',()=>{
  const phrase='Die Beteiligten wurden vor Ort angetroffen.';
  const text=phrase+'\nAnschließend wurde SUB1 vor Ort angetroffen.';
  assert.deepEqual(require('../studio.js').recurring([{text},{text}]),[[phrase,2]]);
});
test('4.0 chronological checks respect a dated midnight crossing',()=>{
  const S=require('../studio.js');
  const times=t=>S.checks(t,'de',[],[]).filter(x=>x.message.includes('Zeitfolge'));
  assert.equal(times('Am 18.12.2026 23:50. Am 19.12.2026 00:15.').length,0);
  assert.equal(times('Am 18.12.2026 23:50. Am 18.12.2026 00:15.').length,1);
});
test('4.0 quoted times do not alter the narrative chronology',()=>{
  const S=require('../studio.js');
  const hits=S.checks('À 19h00. « À 13h00. » À 19h10.','fr',[],[]);
  assert.equal(hits.some(x=>x.message.includes('chronologie')),false);
});
