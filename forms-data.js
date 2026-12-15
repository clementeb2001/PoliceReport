'use strict';
// Maps the label of a gap ("Name", "Geburtsdatum", "Uhrzeit", …) to a known data field, so the
// values typed once (case data and persons) fill every matching gap in every form.
(function (root) {
  // order matters: the first matching rule wins
  const RULES = [
    [
      'fullname',
      /^(nach|familien)?name\s*(,|und|und\/|et|\/|&)\s*vorname$|^vorname\s*(,|und|et|\/|&)\s*(nach|familien)?name$|^nom\s*(,|et|\/)\s*prénom$|^name vorname$/
    ],
    ['firstname', /^vorname|^prénom|^prenom/],
    ['lastname', /^(nach|familien)?name$|^nom( de famille)?$|^nachname|^familienname/],
    ['birthdate', /geburtsdatum|geboren am|^geb\.? ?am|date de naissance|né\(e\) le|^né le|^geburtstag$/],
    ['birthplace', /geburtsort|geboren in|^geb\.? ?in|lieu de naissance|né\(e\) à|^né à/],
    ['nationality', /staatsangehörigkeit|staatsbürgerschaft|nationalität|nationalité/],
    [
      'address',
      /^(wohn)?adresse|anschrift|wohnort|wohnhaft|wohnsitz|domicile|^adresse|^straße|^strasse|^rue|^plz/
    ],
    ['phone', /telefon|^tel\b|gsm|handy|mobil|téléphone/],
    ['profession', /^beruf|profession/],
    ['idDocument', /ausweis|reisepass|identitätsdokument|identitätskarte|pièce d.identité/],
    ['reportNo', /protokoll\s*(-?nr|nummer|-?no)|aktenzeichen|^jda|referenz|n° du pv|numéro de pv/],
    ['unit', /dienststelle|^service\b|polizeidienststelle/],
    ['time', /uhrzeit|^zeit$|tatzeit|^heure|^um$|gegen/],
    ['date', /^datum$|^date$|^am$|tatdatum|vorfallsdatum|ereignisdatum|^den$/],
    ['place', /^ort$|tatort|einsatzort|fundort|^lieu$|ort des (vorfalls|geschehens|einsatzes)/],
    ['officer1', /amtierende[rn]?|beamte[rn]?|sachbearbeiter|rédacteur|agent verbalisant/]
  ];
  const PERSON_KEYS = new Set([
    'fullname',
    'firstname',
    'lastname',
    'birthdate',
    'birthplace',
    'nationality',
    'address',
    'phone',
    'profession',
    'idDocument'
  ]);
  const GENERAL_KEYS = ['date', 'time', 'place', 'unit', 'reportNo', 'officer1'];

  const norm = (l) =>
    String(l || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/[\s:.,;–-]+$/g, '')
      .trim();
  // `context` (the text around the gap) resolves short labels such as "in" ("Geburtsdatum … in …")
  function semanticKey(label, context) {
    const n = norm(label);
    if (!n) return null;
    if (/^(in|à|a)$/.test(n) && /geb|naiss/i.test(context || '')) return 'birthplace';
    const bare = n.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    for (const [key, re] of RULES) if (re.test(n) || (bare !== n && re.test(bare))) return key;
    return null;
  }
  const isPersonKey = (k) => PERSON_KEYS.has(k);
  function personValue(key, p) {
    if (!p) return '';
    if (key === 'fullname')
      return [
        String(p.lastname || '')
          .toUpperCase()
          .trim(),
        String(p.firstname || '').trim()
      ]
        .filter(Boolean)
        .join(' ');
    return String(p[key] || '').trim();
  }
  // data = { general: {date, time, place, unit, reportNo, officer1}, people: [ {lastname, …} ] }
  function autoValue(label, data, personIndex, context) {
    const key = semanticKey(label, context);
    if (!key) return { key: null, value: '' };
    if (isPersonKey(key)) return { key, value: personValue(key, data.people[personIndex]) };
    return { key, value: String((data.general && data.general[key]) || '').trim() };
  }
  const api = {
    semanticKey,
    isPersonKey,
    personValue,
    autoValue,
    GENERAL_KEYS,
    PERSON_KEYS: [...PERSON_KEYS]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PRData = api;
})(typeof self !== 'undefined' ? self : globalThis);
