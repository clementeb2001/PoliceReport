'use strict';
// Pure helper checks (no DOM): consistency of spelling and dates, time ranges, person tokens (@P1).
(function (root) {
  const MONTHS =
    'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre';
  const uniq = (a) => [...new Set(a)];
  function textChecks(text, lang) {
    const T = (de, fr) => (lang === 'de' ? de : fr);
    const out = [];
    text = String(text || '');
    if (!text.trim()) return out;
    const dateKinds = [];
    if (/\b\d{1,2}\.\d{1,2}\.\d{4}\b/.test(text)) dateKinds.push('15.12.2026');
    if (/\b\d{1,2}\.\d{1,2}\.\d{2}(?!\d)/.test(text.replace(/\b\d{1,2}\.\d{1,2}\.\d{4}\b/g, ''))) dateKinds.push('15.12.26');
    if (/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(text)) dateKinds.push('15/12/2026');
    if (/\b\d{4}-\d{2}-\d{2}\b/.test(text)) dateKinds.push('2026-12-15');
    if (new RegExp('\\b\\d{1,2}(?:er|\\.)?\\s+(?:' + MONTHS + ')\\s+\\d{4}', 'i').test(text)) dateKinds.push('15. Dezember 2026');
    if (dateKinds.length > 1)
      out.push(T('Uneinheitliche Datumsformate: ', 'Formats de date incohérents : ') + dateKinds.join(' / '));
    const timeKinds = [];
    if (/\b\d{1,2}:\d{2}\b/.test(text)) timeKinds.push('10:30');
    if (/\b\d{1,2}\.\d{2}\s*Uhr\b/.test(text)) timeKinds.push('10.30 Uhr');
    if (/\b\d{1,2}h\d{2}\b/.test(text)) timeKinds.push('10h30');
    if (timeKinds.length > 1)
      out.push(T('Uneinheitliche Uhrzeitformate: ', 'Formats d’heure incohérents : ') + timeKinds.join(' / '));
    if (lang === 'de' && /ß/.test(text))
      out.push('«ß» gefunden. In der Schweiz wird «ss» geschrieben (z. B. Strasse).');
    const quotes = [];
    if (/«|»/.test(text)) quotes.push('« »');
    if (/"[^"\n]+"/.test(text)) quotes.push('" "');
    if (/„|“/.test(text)) quotes.push('„ “');
    if (quotes.length > 1)
      out.push(T('Uneinheitliche Anführungszeichen: ', 'Guillemets incohérents : ') + quotes.join(' / '));
    if (/\S {2,}\S/.test(text)) out.push(T('Doppelte Leerzeichen im Text.', 'Espaces multiples dans le texte.'));
    if (/\S [,.;](?!\.)/.test(text)) out.push(T('Leerzeichen vor Satzzeichen.', 'Espace avant la ponctuation.'));
    const rep = text.match(/\b([A-Za-zÄÖÜäöüéèàçêâîôû]{3,})\s+\1\b/i);
    if (rep) out.push(T('Wortwiederholung: «', 'Mot répété : «') + rep[0].replace(/\s+/g, ' ') + '»');
    const caps = uniq(text.match(/\b[A-ZÄÖÜÉÈ]{4,}\b/g) || []);
    for (const c of caps) {
      const cap = c[0] + c.slice(1).toLowerCase();
      if (new RegExp('\\b' + cap + '\\b').test(text))
        out.push(T('Namen uneinheitlich geschrieben: ', 'Nom écrit de façons différentes : ') + c + ' / ' + cap);
    }
    for (const m of text.matchAll(/(\d{1,2})[:.h](\d{2})\s*(?:Uhr)?\s*(?:bis|-|–|à)\s*(\d{1,2})[:.h](\d{2})/g)) {
      const a = +m[1] * 60 + +m[2],
        b = +m[3] * 60 + +m[4];
      if (m[1] <= 24 && m[3] <= 24 && b < a)
        out.push(T('Zeitraum prüfen (Ende vor Beginn): ', 'Vérifier la plage horaire (fin avant début) : ') + m[0]);
    }
    for (const m of uniq(text.match(/(?:@P|\bSUB)\d{1,2}(?:\.\w+)?/gi) || []))
      out.push(T('Kürzel ohne Person: ', 'Marqueur sans personne : ') + m);
    for (const m of uniq(text.match(/@(?:AZ|D|T|O|N)(?![\w])/g) || []))
      out.push(T('Kürzel ohne Angabe: ', 'Marqueur sans donnée : ') + m);
    const open = text.match(/\{\{[^{}]+\}\}/g);
    if (open) out.push(T('Offene Platzhalter im Text: ', 'Champs ouverts dans le texte : ') + open.length + ' (' + uniq(open).slice(0, 3).join(', ') + ')');
    return out;
  }
  function timelineChecks(events, docs, parseDate, parseTime, now, lang) {
    const T = (de, fr) => (lang === 'de' ? de : fr);
    const out = [];
    now = now || Date.now();
    for (const e of events || []) {
      const d = e.date ? parseDate(e.date) : null;
      if (d !== null && d > now + 864e5) out.push(T('Zeitstrahl: Datum liegt in der Zukunft: ', 'Chronologie : date dans le futur : ') + e.date);
    }
    let anzeige = null;
    (docs || []).forEach((d) => {
      if (!d.date) return;
      const t = parseDate(d.date);
      if (t === null) return out.push(T('Anlage mit ungültigem Datum: ', 'Pièce avec date invalide : ') + d.ref);
      if (t > now + 864e5) out.push(T('Anlage mit Datum in der Zukunft: ', 'Pièce datée dans le futur : ') + d.ref);
      if (d.type === 'Anzeige / Klage' && (anzeige === null || t < anzeige)) anzeige = t;
    });
    if (anzeige !== null)
      for (const d of docs)
        if (/^(Einvernahme|Beschlagnahmung|Sicherstellung)/.test(d.type) && d.date) {
          const t = parseDate(d.date);
          if (t !== null && t < anzeige)
            out.push(T('Zeitfolge prüfen: ', 'Vérifier la chronologie : ') + d.ref + T(' ist vor der Anzeige datiert.', ' est antérieur à la plainte.'));
        }
    return out;
  }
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
  const removedPersonToken = '⟦Personenbezug entfernt / Personne supprimée⟧';
  function remapPersonTokens(text, previous, current, merged = {}) {
    return text.replace(/(@P|\bSUB)(\d{1,2})(?:\.(Name|Vorname|geb|adr|tel|Anrede|er))?(?![\w])/gi,
      (token, prefix, number, field) => {
        const original = previous[Number(number) - 1];
        if (!original) return token;
        const id = Object.hasOwn(merged, original.id) ? merged[original.id] : original.id;
        const index = current.findIndex((person) => person.id === id);
        return index < 0 ? removedPersonToken : prefix + (index + 1) + (field ? '.' + field : '');
      });
  }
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
      .replace(/@(AZ|D|T|O|N)(?![\w])/g, (m, k) => ctx[{ AZ: 'az', D: 'date', T: 'time', O: 'place', N: 'officer' }[k]] || m);
  }
  const normName = (n) =>
    String(n || '')
      .toLowerCase()
      .replace(/[^a-zäöüéèàçêâîôû\s-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .sort()
      .join(' ');
  function lev(a, b) {
    const m = a.length,
      n = b.length;
    if (Math.abs(m - n) > 2) return 9;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++)
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  // pairs [i, j] of people that are probably the same person
  function personDuplicates(people) {
    const out = [];
    for (let i = 0; i < people.length; i++)
      for (let j = i + 1; j < people.length; j++) {
        const a = normName(people[i].name),
          b = normName(people[j].name);
        if (!a || !b) continue;
        const sameBirth = people[i].birth && people[i].birth === people[j].birth;
        if (a === b || lev(a, b) <= 1 || (sameBirth && lev(a, b) <= 3)) out.push([i, j]);
      }
    return out;
  }
  // keep a's values, fill empty ones from b
  function mergePersons(a, b) {
    const m = { ...a };
    for (const k of Object.keys(b)) if (k !== 'id' && !String(m[k] || '').trim() && b[k]) m[k] = b[k];
    return m;
  }
  // grammatical form from the genders of the persons a passage refers to: m, f, p (plural), pf (plural, all female)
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
  const WEAK = { Zeuge: 'Zeugin', Kunde: 'Kundin', Patient: 'Patientin', Passant: 'Passantin', Insasse: 'Insassin', Nachbar: 'Nachbarin', Polizist: 'Polizistin', Student: 'Studentin', Mandant: 'Mandantin', Kollege: 'Kollegin', Beamte: 'Beamtin' };
  const UMLAUT_FEM = { Rechtsanwalt: 'Rechtsanwältin', Anwalt: 'Anwältin', Staatsanwalt: 'Staatsanwältin', Arzt: 'Ärztin' };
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
      const nounEnd = { der: 'e', dem: 'en', den: 'en', des: 'en', ein: 'er', einem: 'en', einen: 'en', eines: 'en' }[art];
      const newEnd = { der: 'e', dem: 'en', den: 'e', des: 'en', ein: 'e', einem: 'en', einen: 'e', eines: 'en' }[art];
      t = t.replace(new RegExp('\\b(' + art + ')\\s+' + adj + '(' + ADJ_NOUNS + ')' + (nounEnd === 'e' ? '' : '(?:)') + '(?![a-zäöüß])', 'gi'), (m, a0, a1, n) => {
        // base form ends in "e": adjust the case ending
        const base = n.slice(0, -1);
        const out = base + 'e' + (newEnd === 'en' ? 'n' : newEnd === 'e' ? '' : '');
        return cap(a0, newArt) + ' ' + fixAdj(a1, map) + out;
      });
    }
    // oblique/masculine forms of adjective nouns: ...ten / ...ter
    const adjBase = ADJ_NOUNS.split('|').map((n) => n.slice(0, -1)).join('|'); // Beschuldigt
    for (const [art, newArt, map] of forms) {
      const suffix = { der: 'e', dem: 'en', den: 'en', des: 'en', ein: 'er', einem: 'en', einen: 'en', eines: 'en' }[art];
      const newSuffix = { der: 'e', dem: 'en', den: 'e', des: 'en', ein: 'e', einem: 'en', einen: 'e', eines: 'en' }[art];
      t = t.replace(new RegExp('\\b(' + art + ')\\s+' + adj + '(' + adjBase + ')' + suffix + '(?![a-zäöüß])', 'gi'), (m, a0, a1, n) =>
        cap(a0, newArt) + ' ' + fixAdj(a1, map) + n + newSuffix
      );
    }
    // bare masculine adjective noun (Beschuldigter -> Beschuldigte)
    t = t.replace(new RegExp('\\b(' + adjBase + ')er(?![a-zäöüß])', 'g'), '$1e');
    // agent nouns (der Täter -> die Täterin)
    const strong = STRONG.split('|').filter((n) => !WEAK[n]);
    for (const [art, newArt, map] of forms) {
      const gen = art === 'des' || art === 'eines';
      t = t.replace(new RegExp('\\b(' + art + ')\\s+' + adj + '(' + strong.join('|') + ')' + (gen ? 'e?s' : '') + '(?![a-zäöüß])', 'gi'), (m, a0, a1, n) =>
        cap(a0, newArt) + ' ' + fixAdj(a1, map) + (UMLAUT_FEM[n[0].toUpperCase() + n.slice(1)] || n + 'in')
      );
    }
    for (const [base, fem] of Object.entries(WEAK)) {
      if (!fem) continue;
      for (const [art, newArt, map] of forms) {
        const ending = art === 'der' || art === 'ein' ? '' : base.endsWith('e') ? 'n' : 'en';
        t = t.replace(new RegExp('\\b(' + art + ')\\s+' + adj + '(' + base + ')' + ending + '(?![a-zäöüß])', 'gi'), (m, a0, a1) =>
          cap(a0, newArt) + ' ' + fixAdj(a1, map) + fem
        );
      }
    }
    // man / woman, titles, pronouns
    t = t
      .replace(/\b(der|dem|den|des)\s+Mann\b/g, (m, a) => ({ der: 'die', dem: 'der', den: 'die', des: 'der' })[a] + ' Frau')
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
    const nouns = 'prévenu|plaignant|lésé|suspect|témoin|passager|employé|voisin|intéressé|propriétaire|locataire|client|conducteur|responsable|mis en cause|auteur|déclarant|requérant|détenteur';
    const fem = (n) => ({ témoin: 'témoin', propriétaire: 'propriétaire', locataire: 'locataire', responsable: 'responsable', auteur: 'auteure', conducteur: 'conductrice', 'mis en cause': 'mise en cause', déclarant: 'déclarante', requérant: 'requérante', détenteur: 'détentrice' })[n] || n + 'e';
    const re = (art) => new RegExp('\\b(' + art + ')\\s+(' + nouns + ')(?![a-zàâçéèêëîïôûùüÿ])', 'gi');
    t = t.replace(re('le'), (m, a, n) => cap(a, 'la') + ' ' + fem(n.toLowerCase()));
    t = t.replace(re('un'), (m, a, n) => cap(a, 'une') + ' ' + fem(n.toLowerCase()));
    t = t.replace(re('au'), (m, a, n) => cap(a, 'à la') + ' ' + fem(n.toLowerCase()));
    t = t.replace(re('du'), (m, a, n) => cap(a, 'de la') + ' ' + fem(n.toLowerCase()));
    t = t.replace(new RegExp("\\b(l['’])(" + nouns + ')(?![a-zàâçéèêëîïôûùüÿ])', 'gi'), (m, a, n) => a + fem(n.toLowerCase()));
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
  const api = { feminize, remapPersonTokens, removedPersonToken, autoGrammar, personDuplicates, mergePersons, textChecks, timelineChecks, expandTokens, splitName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PRChecks = api;
})(typeof self !== 'undefined' ? self : globalThis);
