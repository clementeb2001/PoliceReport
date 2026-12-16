'use strict';
// Text helpers without DOM access: data shortcuts (SUB1, @D …), masculine -> feminine wording,
// template variants ([[form:…]]) and optional parts ([[?…]]…[[/]]). Used by the page and the tests.
(function (root) {
  function splitName(name) {
    name = String(name || '').trim();
    if (name.includes(',')) {
      const [last, ...rest] = name.split(',');
      return { lastname: last.trim(), firstname: rest.join(',').trim() };
    }
    const i = name.lastIndexOf(' ');
    return i < 0 ? { lastname: name, firstname: '' } : { firstname: name.slice(0, i), lastname: name.slice(i + 1) };
  }
  // "SUB1" / "@P1" -> full name, ".Name" family name, ".Vorname", ".geb", ".adr", ".tel";
  // "@D" date, "@T" time, "@O" place, "@AZ" file number, "@N" officer
  function expandTokens(text, people, ctx) {
    ctx = ctx || {};
    return String(text)
      .replace(/(?:@P|\bSUB)(\d{1,2})(?:\.(Name|Vorname|geb|adr|tel|Anrede|er))?(?![\w])/gi, (m, n, part) => {
        const p = people[Number(n) - 1];
        if (!p) return m;
        const s = splitName(p.name);
        const v = !part
          ? p.name
          : {
              name: s.lastname,
              vorname: s.firstname,
              geb: p.birth,
              adr: p.address,
              tel: p.contact,
              anrede: p.gender === 'f' ? 'Frau' : p.gender === 'm' ? 'Herr' : '',
              er: p.gender === 'f' ? 'sie' : p.gender === 'm' ? 'er' : ''
            }[part.toLowerCase()];
        return v || m;
      })
      .replace(
        /@(AZ|D|T|O|N)(?![\w])/g,
        (m, k) => ctx[{ AZ: 'az', D: 'date', T: 'time', O: 'place', N: 'officer' }[k]] || m
      );
  }
  function autoGrammar(persons) {
    const list = persons.filter(Boolean);
    if (!list.length || list.some((p) => !['m', 'f'].includes(p.gender))) return '';
    if (list.length === 1) return list[0].gender;
    return list.every((p) => p.gender === 'f') ? 'pf' : 'p';
  }

  // ---------- masculine -> feminine wording (rule based, singular only) ----------
  // Templates are written in the masculine form; when the linked person is female, wording that
  // refers to the person is converted. Fields ({{…}}), person tokens (SUB1.Name) and data tokens
  // (@D) are never touched. This is a word list, not a grammar engine: always read the result.
  const PROTECTED = /(\{\{[^{}]*\}\}|SUB\d+(?:\.[A-Za-zäöüÄÖÜ]+)?|@(?:AZ|[DTON]|P\d+(?:\.[A-Za-z]+)?)|\[\[[^\]]*\]\])/;
  const cap = (orig, repl) => (/^[A-ZÄÖÜÉ]/.test(orig) ? repl[0].toUpperCase() + repl.slice(1) : repl);
  const ADJ_NOUNS =
    'Beschuldigte|Geschädigte|Betroffene|Verdächtige|Angehaltene|Festgenommene|Verletzte|Beteiligte|Angeschuldigte|Angeklagte|Verstorbene|Anwesende|Meldende|Reisende|Angestellte|Vorgeladene|Unfallbeteiligte|Anzeigende|Kontrollierte|Überprüfte|Befragte|Vermisste|Verhaftete|Tatverdächtige|Mitbeschuldigte';
  const STRONG =
    'Täter|Fahrer|Lenker|Halter|Eigentümer|Besitzer|Mieter|Vermieter|Verkäufer|Käufer|Mitarbeiter|Anzeigeerstatter|Fussgänger|Fußgänger|Radfahrer|Velofahrer|Autofahrer|Beifahrer|Arbeiter|Kläger|Anwohner|Bewohner|Inhaber|Betreiber|Geschäftsführer|Unfallverursacher|Ladendieb|Dieb|Mittäter|Mitfahrer|Anzeigesteller|Auskunftgeber|Kontrolleur|Gast|Passagier|Lieferant|Schuldner|Gläubiger|Dolmetscher|Übersetzer|Verteidiger|Vertreter|Gutachter|Sachbearbeiter|Verfasser|Ersthelfer|Sanitäter|Lehrer|Schüler|Arbeitgeber|Mitbewohner|Mitarbeiter|Vorgesetzter|Begleiter|Ermittler|Rechtsanwalt|Anwalt|Staatsanwalt|Arzt|Pfleger|Betreuer|Berater|Dienstleister|Veranstalter|Verwalter|Wirt|Zeuge';
  const WEAK = {
    Zeuge: 'Zeugin',
    Kunde: 'Kundin',
    Patient: 'Patientin',
    Passant: 'Passantin',
    Insasse: 'Insassin',
    Nachbar: 'Nachbarin',
    Polizist: 'Polizistin',
    Student: 'Studentin',
    Mandant: 'Mandantin',
    Kollege: 'Kollegin',
    Beamte: 'Beamtin'
  };
  const UMLAUT_FEM = {
    Rechtsanwalt: 'Rechtsanwältin',
    Anwalt: 'Anwältin',
    Staatsanwalt: 'Staatsanwältin',
    Arzt: 'Ärztin'
  };
  function feminizeDe(t) {
    const adj = '(?:([a-zäöüß]+(?:e|en|er|em|es))\\s+)?';
    const word = (n) => '(' + n + ')';
    // [article, newArticle, adjective ending map]
    const forms = [
      ['der', 'die', { e: 'e' }],
      ['dem', 'der', { en: 'en' }],
      ['den', 'die', { en: 'e' }],
      ['des', 'der', { en: 'en' }],
      ['ein', 'eine', { er: 'e' }],
      ['einem', 'einer', { en: 'en' }],
      ['einen', 'eine', { en: 'e' }],
      ['eines', 'einer', { en: 'en' }]
    ];
    const fixAdj = (a, map) => {
      if (!a) return '';
      for (const [from, to] of Object.entries(map)) if (a.endsWith(from)) return a.slice(0, -from.length) + to + ' ';
      return a + ' ';
    };
    // nouns formed from adjectives (der Beschuldigte / ein Beschuldigter)
    for (const [art, newArt, map] of forms) {
      const nounEnd = { der: 'e', dem: 'en', den: 'en', des: 'en', ein: 'er', einem: 'en', einen: 'en', eines: 'en' }[
        art
      ];
      const newEnd = { der: 'e', dem: 'en', den: 'e', des: 'en', ein: 'e', einem: 'en', einen: 'e', eines: 'en' }[art];
      t = t.replace(
        new RegExp(
          '\\b(' + art + ')\\s+' + adj + '(' + ADJ_NOUNS + ')' + (nounEnd === 'e' ? '' : '(?:)') + '(?![a-zäöüß])',
          'gi'
        ),
        (m, a0, a1, n) => {
          // base form ends in "e": adjust the case ending
          const base = n.slice(0, -1);
          const out = base + 'e' + (newEnd === 'en' ? 'n' : newEnd === 'e' ? '' : '');
          return cap(a0, newArt) + ' ' + fixAdj(a1, map) + out;
        }
      );
    }
    // oblique/masculine forms of adjective nouns: ...ten / ...ter
    const adjBase = ADJ_NOUNS.split('|')
      .map((n) => n.slice(0, -1))
      .join('|'); // Beschuldigt
    for (const [art, newArt, map] of forms) {
      const suffix = { der: 'e', dem: 'en', den: 'en', des: 'en', ein: 'er', einem: 'en', einen: 'en', eines: 'en' }[
        art
      ];
      const newSuffix = { der: 'e', dem: 'en', den: 'e', des: 'en', ein: 'e', einem: 'en', einen: 'e', eines: 'en' }[
        art
      ];
      t = t.replace(
        new RegExp('\\b(' + art + ')\\s+' + adj + '(' + adjBase + ')' + suffix + '(?![a-zäöüß])', 'gi'),
        (m, a0, a1, n) => cap(a0, newArt) + ' ' + fixAdj(a1, map) + n + newSuffix
      );
    }
    // bare masculine adjective noun (Beschuldigter -> Beschuldigte)
    t = t.replace(new RegExp('\\b(' + adjBase + ')er(?![a-zäöüß])', 'g'), '$1e');
    // agent nouns (der Täter -> die Täterin)
    const strong = STRONG.split('|').filter((n) => !WEAK[n]);
    for (const [art, newArt, map] of forms) {
      const gen = art === 'des' || art === 'eines';
      t = t.replace(
        new RegExp(
          '\\b(' + art + ')\\s+' + adj + '(' + strong.join('|') + ')' + (gen ? 'e?s' : '') + '(?![a-zäöüß])',
          'gi'
        ),
        (m, a0, a1, n) =>
          cap(a0, newArt) + ' ' + fixAdj(a1, map) + (UMLAUT_FEM[n[0].toUpperCase() + n.slice(1)] || n + 'in')
      );
    }
    for (const [base, fem] of Object.entries(WEAK)) {
      if (!fem) continue;
      for (const [art, newArt, map] of forms) {
        const ending = art === 'der' || art === 'ein' ? '' : base.endsWith('e') ? 'n' : 'en';
        t = t.replace(
          new RegExp('\\b(' + art + ')\\s+' + adj + '(' + base + ')' + ending + '(?![a-zäöüß])', 'gi'),
          (m, a0, a1) => cap(a0, newArt) + ' ' + fixAdj(a1, map) + fem
        );
      }
    }
    // man / woman, titles, pronouns
    t = t
      .replace(
        /\b(der|dem|den|des)\s+Mann\b/g,
        (m, a) => ({ der: 'die', dem: 'der', den: 'die', des: 'der' })[a] + ' Frau'
      )
      .replace(/\bmännlich(e|er|en|em|es)?\b/g, (m, e) => 'weiblich' + (e || ''))
      .replace(/\bHerrn?\b/g, 'Frau')
      .replace(/\bEr\b/g, 'Sie')
      .replace(/\ber\b/g, 'sie')
      .replace(/\bIhn\b/g, 'Sie')
      .replace(/\bihn\b/g, 'sie')
      .replace(/\bIhm\b/g, 'Ihr')
      .replace(/\bihm\b/g, 'ihr')
      .replace(/\b(S|s)eine(n|m|r|s)?\b/g, (m, c, e) => (c === 'S' ? 'I' : 'i') + 'hre' + (e || ''))
      .replace(/\b(S|s)ein(?=\s+[A-ZÄÖÜ])/g, (m, c) => (c === 'S' ? 'I' : 'i') + 'hr');
    return t;
  }
  function feminizeFr(t) {
    const nouns =
      'prévenu|plaignant|lésé|suspect|témoin|passager|employé|voisin|intéressé|propriétaire|locataire|client|conducteur|responsable|mis en cause|auteur|déclarant|requérant|détenteur';
    const fem = (n) =>
      ({
        témoin: 'témoin',
        propriétaire: 'propriétaire',
        locataire: 'locataire',
        responsable: 'responsable',
        auteur: 'auteure',
        conducteur: 'conductrice',
        'mis en cause': 'mise en cause',
        déclarant: 'déclarante',
        requérant: 'requérante',
        détenteur: 'détentrice'
      })[n] || n + 'e';
    const re = (art) => new RegExp('\\b(' + art + ')\\s+(' + nouns + ')(?![a-zàâçéèêëîïôûùüÿ])', 'gi');
    t = t.replace(re('le'), (m, a, n) => cap(a, 'la') + ' ' + fem(n.toLowerCase()));
    t = t.replace(re('un'), (m, a, n) => cap(a, 'une') + ' ' + fem(n.toLowerCase()));
    t = t.replace(re('au'), (m, a, n) => cap(a, 'à la') + ' ' + fem(n.toLowerCase()));
    t = t.replace(re('du'), (m, a, n) => cap(a, 'de la') + ' ' + fem(n.toLowerCase()));
    t = t.replace(
      new RegExp("\\b(l['’])(" + nouns + ')(?![a-zàâçéèêëîïôûùüÿ])', 'gi'),
      (m, a, n) => a + fem(n.toLowerCase())
    );
    return t
      .replace(/(?<![A-Za-zàâçéèêëîïôûùüÿ])été\s+([a-zàâçéèêëîïôûùüÿ]+é)(?![a-zàâçéèêëîïôûùüÿ])/g, 'été $1e')
      .replace(/\bMonsieur\b/g, 'Madame')
      .replace(/\bIl\b/g, 'Elle')
      .replace(/\bil\b/g, 'elle');
  }
  function feminize(text, lang) {
    const fn = lang === 'fr' ? feminizeFr : feminizeDe;
    return String(text || '')
      .split(PROTECTED)
      .map((part, i) => (i % 2 ? part : fn(part)))
      .join('');
  }

  // ---------- template variants ----------
  const variants = /\[\[form:([^|\]]+)\|([^|\]]+)\|([^|\]]+)(?:\|([^\]]+))?\]\]/g;
  const option = /\[\[\?([^\]]+)\]\]([\s\S]*?)\[\[\/\]\]/g;
  const hasVariant = (body) => [...body.matchAll(variants)].length > 0;
  // grammar: 'm', 'f', 'p' (plural), 'pf' (female plural); options: label -> include optional part
  function activeBody({ body, options = {}, grammar = '', language = 'de' }) {
    let out = body
      .replace(option, (_, label, content) => (options[label.trim()] === true ? content : ''))
      .replace(variants, (_, m, f, p, pf) => ({ m, f, p, pf: pf || p })[grammar] || '{{@grammaticalForm}}')
      .replace(/[ \t]+\n/g, '\n')
      .trim();
    // templates written in the masculine: convert the wording for a single female person
    if (grammar === 'f' && !hasVariant(body)) out = feminize(out, language);
    return out;
  }

  const api = { activeBody, autoGrammar, expandTokens, feminize, splitName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PRText = api;
})(typeof self !== 'undefined' ? self : globalThis);
