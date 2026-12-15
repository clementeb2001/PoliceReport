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
    ['gender', /^(geschlecht|sexe|genre)$/],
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
    'idDocument',
    'gender'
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
    if (key === 'gender') return p.gender === 'f' ? 'weiblich' : p.gender === 'm' ? 'männlich' : '';
    return String(p[key] || '').trim();
  }
  // data = { general: {date, time, place, unit, reportNo, officer1}, people: [ {lastname, …} ] }
  function autoValue(label, data, personIndex, context) {
    const key = semanticKey(label, context);
    if (!key) return { key: null, value: '' };
    if (isPersonKey(key)) return { key, value: personValue(key, data.people[personIndex]) };
    return { key, value: String((data.general && data.general[key]) || '').trim() };
  }

  // ---------- quick capture: "Muster Max, geb. 01.02.1990 in Bern, CH, Hauptstr. 5, 3000 Bern, 079 123 45 67" ----------
  const NATIONS = [
    [/\b(CH|Schweiz(?:er(?:in)?)?|Suisse|suisse)\b/, 'Schweiz'],
    [/\b(DE|Deutschland|Deutsche[r]?)\b/, 'Deutschland'],
    [/\b(FR|Frankreich|Franzose|Französin|France|française?)\b/, 'Frankreich'],
    [/\b(IT|Italien|Italiener(?:in)?|Italie|italien(?:ne)?)\b/, 'Italien'],
    [/\b(AT|Österreich|Österreicher(?:in)?)\b/, 'Österreich'],
    [/\b(ES|Spanien|Spanier(?:in)?)\b/, 'Spanien'],
    [/\b(PT|Portugal|Portugiese|Portugiesin)\b/, 'Portugal'],
    [/\b(TR|Türkei|Türke|Türkin)\b/, 'Türkei'],
    [/\b(XK|Kosovo|Kosovare|Kosovarin)\b/, 'Kosovo'],
    [/\b(RS|Serbien|Serbe|Serbin)\b/, 'Serbien'],
    [/\b(LK|Sri Lanka)\b/, 'Sri Lanka']
  ];
  function parsePerson(text, opts = {}) {
    const out = {};
    let rest = String(text || '')
      .replace(/\r/g, '')
      .trim();
    if (!rest) return out;
    // labelled lines ("Name: …", "Geburtsdatum: …") win over guessing
    const LABELS = [
      ['name', /^(?:name|nom)$/i],
      ['birth', /^(?:geburtsdatum|geb(?:oren)?\.?|date de naissance|né(?:e)? le)$/i],
      ['birthplace', /^(?:geburtsort|lieu de naissance)$/i],
      ['nationality', /^(?:staatsangeh[öo]rigkeit|nationalit[ée]|nationalität)$/i],
      ['address', /^(?:adresse|anschrift|wohnort|wohnhaft)$/i],
      ['contact', /^(?:telefon|tel\.?|handy|mobile|kontakt|t[ée]l[ée]phone)$/i],
      ['profession', /^(?:beruf|profession)$/i],
      ['idDocument', /^(?:ausweis(?:dokument)?|ausweisnummer|pass|id|pi[èe]ce d.identit[ée])$/i]
    ];
    const labelled = {};
    const lines = [];
    for (const line of rest.split('\n')) {
      const m = line.match(/^\s*([^:]{2,30}):\s*(.+)$/);
      const hit = m && LABELS.find(([, re]) => re.test(m[1].trim()));
      if (hit) labelled[hit[0]] = m[2].trim();
      else lines.push(line);
    }
    Object.assign(out, labelled);
    rest = lines.join(', ');
    const gm = rest.match(/\b(Herr|männlich|homme|masculin|Frau|weiblich|femme|féminin)\b/i);
    if (gm) {
      out.gender = /^(herr|männlich|homme|masculin)$/i.test(gm[1]) ? 'm' : 'f';
      rest = rest.replace(gm[0], ', ');
    }
    const take = (re, fn) => {
      const m = rest.match(re);
      if (!m) return;
      fn(m);
      rest = rest.replace(m[0], ', ');
    };
    if (!out.birth || !out.birthplace) {
      take(
        /(?:\b(?:geb(?:oren)?\.?|né(?:e)?|nee)\s*(?:am|le)?\s*)?\b(\d{1,2}\.\d{1,2}\.(?:\d{4}|\d{2}))(?:\s*(?:in|à|a)\s+([A-ZÄÖÜÉÈ][\wäöüéèà.\-]*(?:[ -][A-ZÄÖÜÉÈ][\wäöüéèà.\-]*)?))?/,
        (m) => {
          out.birth ||= m[1];
          if (m[2] && !out.birthplace && !/^(?:CH|DE|FR|IT|AT)$/.test(m[2])) out.birthplace = m[2];
        }
      );
    }
    take(/(\+?\d[\d ./\-]{7,}\d)/, (m) => {
      if (!out.contact) out.contact = m[1].trim();
    });
    if (!out.address)
      take(
        /(\d+\s?[a-zA-Z]?,?\s+(?:rue|avenue|av\.|chemin|ch\.|route|place|boulevard|quai)\b[\wäöüéèà.'’\- ]*?)\s*,?\s*(\d{4,5}\s+[A-ZÄÖÜÉÈ][\wäöüéèà.\-]*(?:[ -][A-ZÄÖÜÉÈ][\wäöüéèà.\-]*)?)/i,
        (m) => (out.address = m[1].trim() + ', ' + m[2].trim())
      );
    if (!out.address)
      take(
        /([A-ZÄÖÜÉÈ][\wäöüéèà.\- ]*?\s\d+\s?[a-zA-Z]?)\s*,?\s*(\d{4,5}\s+[A-ZÄÖÜÉÈ][\wäöüéèà.\-]*(?:[ -][A-ZÄÖÜÉÈ][\wäöüéèà.\-]*)?)/,
        (m) => (out.address = m[1].trim() + ', ' + m[2].trim())
      );
    if (!out.nationality)
      for (const [re, name] of NATIONS) {
        const m = rest.match(re);
        if (m) {
          out.nationality = name;
          rest = rest.replace(m[0], ', ');
          break;
        }
      }
    const parts = rest
      .split(/[,;]/)
      .map((x) => x.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (!out.name && parts.length) out.name = parts.shift();
    if (!out.profession && parts.length && !/\d/.test(parts[0])) out.profession = parts.shift();
    if (out.name) {
      const words = out.name.replace(/\s+/g, ' ').split(' ');
      const isUpper = (w) => w.length > 1 && w === w.toLocaleUpperCase() && /[A-ZÄÖÜ]/.test(w);
      const upper = words.filter(isUpper),
        other = words.filter((w) => !isUpper(w));
      // "MUSTER Max" -> "Max Muster"
      if (upper.length && other.length)
        out.name = [
          ...other,
          ...upper.map((w) => w.charAt(0) + w.slice(1).toLocaleLowerCase())
        ].join(' ');
      // "Muster Max" (family name first) -> "Max Muster"
      else if (opts.lastFirst && !labelled.name && words.length >= 2)
        out.name = [...words.slice(1), words[0]].join(' ');
    }
    return out;
  }

  // ---------- roles, manual mapping ----------
  const ROLE_RULES = [
    ['suspect', /beschuldigt|täter|tatverdächtig|verdächtig|prévenu|auteur|suspect/i],
    ['injured', /geschädigt|opfer|anzeigeerstatt|plaignant|lésé|victime/i],
    ['witness', /zeuge|zeugin|témoin/i],
    ['reporting', /meldende|melder|déclarant/i]
  ];
  const roleOf = (label, context) => {
    const t = String(label || '') + ' ' + String(context || '');
    const hit = ROLE_RULES.find(([, re]) => re.test(t));
    return hit ? hit[0] : '';
  };
  const KEY_LABELS = {
    fullname: 'Name Vorname',
    lastname: 'Name',
    firstname: 'Vorname',
    birthdate: 'Geburtsdatum',
    birthplace: 'Geburtsort',
    nationality: 'Staatsangehörigkeit',
    address: 'Adresse',
    phone: 'Telefon',
    profession: 'Beruf',
    idDocument: 'Ausweisdokument',
    gender: 'Geschlecht',
    date: 'Datum',
    time: 'Uhrzeit',
    place: 'Ort',
    unit: 'Dienststelle',
    reportNo: 'Protokollnummer / Aktenzeichen',
    officer1: 'Amtierende(r)'
  };
  function valueForKey(key, data, personIndex) {
    if (!key) return '';
    if (isPersonKey(key)) return personValue(key, data.people[personIndex]);
    return String((data.general && data.general[key]) || '').trim();
  }

  // ---------- quick capture: vehicles and objects ----------
  const COLORS =
    'schwarz|weiss|weiß|grau|silber|rot|blau|grün|gelb|orange|braun|beige|violett|gold|noir|blanc|gris|argent|rouge|bleu|vert|jaune|marron';
  const MAKES =
    'VW|Volkswagen|Audi|BMW|Mercedes|Opel|Ford|Renault|Peugeot|Citroën|Toyota|Fiat|Skoda|Seat|Tesla|Volvo|Honda|Mazda|Nissan|Hyundai|Kia|Suzuki|Dacia|Mini|Porsche|Yamaha|Piaggio|Kawasaki|Ducati|KTM|Jeep|Land Rover|Lexus|Subaru|Mitsubishi|Alfa Romeo|Smart|Cupra';
  function parseVehicle(text) {
    let rest = String(text || '').trim();
    const out = {};
    if (!rest) return out;
    let m = rest.match(/\b([A-Z]{2})[ -]?(\d{1,3}[ .]\d{3}|\d{1,6})\b/);
    if (m) {
      out.plate = m[1] + ' ' + m[2].replace(/[ .]/g, '');
      rest = rest.replace(m[0], ' ');
    } else if ((m = rest.match(/\b([A-ZÄÖÜ]{1,3}-[A-Z]{1,2}\s?\d{1,4}[EH]?)\b/))) {
      out.plate = m[1];
      rest = rest.replace(m[0], ' ');
    }
    m = rest.match(new RegExp('\\b(' + COLORS + ')(?:e[rnms]?)?\\b', 'i'));
    if (m) {
      out.color = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
      rest = rest.replace(m[0], ' ');
    }
    m = rest.match(new RegExp('\\b(' + MAKES + ')\\b(?:\\s+([\\wÄÖÜäöüé.\\-]+(?:\\s+\\d[\\w.\\-]*)?))?', 'i'));
    if (m) {
      out.make = (m[1] + (m[2] ? ' ' + m[2] : '')).trim();
      rest = rest.replace(m[0], ' ');
    }
    const left = rest.replace(/[,;]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (left) out.notes = left;
    return out;
  }
  function parseObject(text) {
    let rest = String(text || '').trim();
    const out = {};
    if (!rest) return out;
    let m = rest.match(/(?:Asservat|Ass\.?|Sicherstellung|scellé)\s*(?:Nr\.?|No\.?|n°)?\s*([\w\-./]+)/i);
    if (m) {
      out.reference = m[1];
      rest = rest.replace(m[0], ' ');
    }
    rest = rest.replace(/\b(?:Wert|Preis|Schaden|valeur|prix)\s*:?\s*(?=(?:CHF|Fr\.|EUR|€|\d))/i, '');
    m = rest.match(/(?:CHF|Fr\.|SFr\.?|EUR|€)\s?(\d+(?:[.'’]\d+)*(?:[.,]\d{1,2})?)(?:\s?(?:CHF|Fr\.|EUR|€))?|(\d+(?:[.'’]\d+)*(?:[.,]\d{1,2})?)\s?(?:CHF|Fr\.|EUR|€)/i);
    let price = '';
    if (m) {
      price = m[0].trim();
      rest = rest.replace(m[0], ' ');
    }
    m = rest.match(/^\s*(\d{1,4})\s*(?:x|×|Stk\.?|Stück|pce|pièces?)?\s+(?=\S)/i);
    if (m) {
      out.quantity = m[1];
      rest = rest.replace(m[0], ' ');
    }
    const parts = rest
      .split(/[,;]/)
      .map((x) => x.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (parts.length) out.name = parts.shift();
    const desc = [...parts, price && 'Wert ' + price].filter(Boolean).join(', ');
    if (desc) out.description = desc;
    return out;
  }
  const api = {
    roleOf,
    KEY_LABELS,
    valueForKey,
    parseVehicle,
    parseObject,
    parsePerson,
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
