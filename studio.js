'use strict';
(function (root) {
  const roles = [
    [
      /beschuldigt|suspect|prévenu|mis en cause/i,
      ['Beschuldigte', 'Beschuldigten', 'Beschuldigten', 'Beschuldigte', 'Beschuldigten'],
      ['le suspect', 'la suspecte']
    ],
    [/zeuge|zeugin|témoin/i, ['Zeuge', 'Zeugen', 'Zeugen', 'Zeugin', 'Zeugin'], ['le témoin', 'la témoin']],
    [
      /geschädigt|victime|opfer/i,
      ['Geschädigte', 'Geschädigten', 'Geschädigten', 'Geschädigte', 'Geschädigten'],
      ['la victime', 'la victime']
    ],
    [/fahrer|conduct/i, ['Fahrer', 'Fahrer', 'Fahrer', 'Fahrerin', 'Fahrerin'], ['le conducteur', 'la conductrice']],
    [
      /dolmetsch|interprète/i,
      ['Dolmetscher', 'Dolmetscher', 'Dolmetscher', 'Dolmetscherin', 'Dolmetscherin'],
      ['l’interprète', 'l’interprète']
    ],
    [
      /anzeigeerstatt|plaignant/i,
      ['Anzeigeerstatter', 'Anzeigeerstatter', 'Anzeigeerstatter', 'Anzeigeerstatterin', 'Anzeigeerstatterin'],
      ['le plaignant', 'la plaignante']
    ]
  ];
  function form(p, key, lang) {
    if (!['m', 'f'].includes(p.gender)) return '';
    const f = p.gender === 'f',
      fr = lang === 'fr';
    const pronouns = fr
      ? { ER: f ? 'elle' : 'il', IHM: 'lui', SEIN: 'son', IHN: f ? 'la' : 'le' }
      : { ER: f ? 'sie' : 'er', IHM: f ? 'ihr' : 'ihm', SEIN: f ? 'ihr' : 'sein', IHN: f ? 'sie' : 'ihn' };
    if (pronouns[key]) return pronouns[key];
    const role = roles.find((r) => r[0].test(p.role)),
      i = ['B', 'BA', 'BD'].indexOf(key);
    if (!role || i < 0) return '';
    if (fr) {
      const noun = role[2][+f];
      return i !== 2 ? noun : noun.startsWith('le ') ? 'au ' + noun.slice(3) : 'à ' + noun;
    }
    return (f ? ['die', 'die', 'der'] : ['der', 'den', 'dem'])[i] + ' ' + role[1][f ? (i === 2 ? 4 : 3) : i];
  }
  function timeCode(code, c, now = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    if (['jetzt', 'maintenant'].includes(code)) return pad(now.getHours()) + ':' + pad(now.getMinutes());
    if (['heute', 'gestern', 'hier', 'aujourdhui'].includes(code)) {
      const d = new Date(now);
      if (['gestern', 'hier'].includes(code)) d.setDate(d.getDate() - 1);
      return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear();
    }
    return { az: c.az, ref: c.az, ort: c.place, lieu: c.place }[code] || '';
  }
  const synonyms = {
    de: [
      ['sagte', 'erklärte', 'äußerte'],
      ['sah', 'beobachtete', 'bemerkte'],
      ['danach', 'anschließend', 'daraufhin'],
      ['zuvor', 'vorher'],
      ['ebenfalls', 'auch', 'gleichfalls'],
      ['erneut', 'nochmals'],
      ['unverzüglich', 'sofort'],
      ['gegenwärtig', 'derzeit'],
      ['ungefähr', 'etwa', 'circa'],
      ['erhielt', 'bekam'],
      ['überprüfte', 'kontrollierte'],
      ['festgestellt', 'bemerkt'],
      ['befragte', 'stellte Fragen an'],
      ['Handy', 'Mobiltelefon'],
      ['Auto', 'Pkw'],
      ['Angaben', 'Auskünfte'],
      ['ferner', 'außerdem', 'zudem'],
      ['schließlich', 'abschließend'],
      ['mitgeteilt', 'bekannt gegeben']
    ],
    fr: [
      ['ensuite', 'puis', 'après cela'],
      ['auparavant', 'précédemment'],
      ['également', 'aussi'],
      ['immédiatement', 'aussitôt'],
      ['environ', 'approximativement'],
      ['actuellement', 'présentement'],
      ['déclaré', 'indiqué', 'précisé'],
      ['constaté', 'observé', 'remarqué'],
      ['déclaration', 'propos'],
      ['voiture', 'automobile'],
      ['portable', 'téléphone mobile'],
      ['rapidement', 'vite'],
      ['finalement', 'enfin'],
      ['toutefois', 'cependant'],
      ['selon', 'd’après']
    ]
  };
  function alternatives(word, lang) {
    const same = (s) => s.toLowerCase() === word.toLowerCase();
    return (synonyms[lang].find((row) => row.some(same)) || [])
      .filter((s) => !same(s))
      .map((s) => (/^\p{Lu}/u.test(word) ? s[0].toUpperCase() + s.slice(1) : s));
  }
  const normalize = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  function near(a, b) {
    if (Math.abs(a.length - b.length) > 1 || a === b || Math.min(a.length, b.length) < 4) return false;
    let i = 0;
    while (a[i] === b[i]) i++;
    return (
      a.slice(i + 1) === b.slice(i) ||
      a.slice(i) === b.slice(i + 1) ||
      a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
    );
  }
  function checks(source, lang, people, vehicles) {
    const hits = [],
      t = (de, fr) => (lang === 'de' ? de : fr);
    const add = (m, message, kind = 'facts') =>
      hits.push({ start: m.index, end: m.index + m[0].length, original: m[0], message, kind, suggestions: [] });
    const names = people
      .filter((p) => p?.name.trim())
      .map((p) => ({
        ...p,
        parts: p.name
          .trim()
          .split(/[,\s]+/)
          .map(normalize)
      }));
    const known = new Set(names.flatMap((p) => p.parts));
    for (const m of source.matchAll(/(?<!\p{L})\p{Lu}[\p{L}’-]{3,}(?!\p{L})/gu)) {
      const v = normalize(m[0]);
      if (known.has(v)) continue;
      const p = names.find((x) => near(v, x.parts[0]));
      if (p) add(m, t('Schreibweise mit Falldaten abgleichen · ', 'Comparer avec le dossier · ') + p.name);
    }
    const plate = /\b[A-Z]{1,3}[- ]?\d{3,6}\b/g;
    const plates = vehicles
      .filter(Boolean)
      .flatMap((v) => v.text.toUpperCase().match(plate) || [])
      .map((x) => x.replace(/[- ]/g, ''));
    if (plates.length)
      for (const m of source.matchAll(plate)) {
        const x = m[0].replace(/[- ]/g, '');
        if (!plates.includes(x) && !/^(?:SUB|FZG|GEG|JDA)/.test(x))
          add(m, t('Kennzeichen nicht in den Falldaten.', 'Immatriculation absente du dossier.'));
      }
    const date = (s) => s.split(/[./-]/).map(Number).join('.');
    let last = -1,
      tense = '';
    for (const m of source.matchAll(/\b([01]?\d|2[0-3])[:h]([0-5]\d)\b/g)) {
      const n = +m[1] * 60 + Number(m[2]);
      if (n < last)
        add(m, t('Zeitfolge oder Tageswechsel prüfen.', 'Vérifier la chronologie ou le changement de jour.'));
      last = n;
    }
    for (const m of source.matchAll(/[^!?\n]+?(?:[!?]|\.(?=\s+\p{Lu}|\n|$)|(?=\n|$))/gu)) {
      const s = m[0],
        lower = normalize(s);
      const matches = names.filter((p) => lower.includes(normalize(p.name.trim())));
      if (matches.length === 1) {
        const p = matches[0];
        const birth = s.match(/(?:geb\.|geboren|née?|naissance)\s*(?:am|le|:)?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4})/iu);
        if (birth && p.birth && date(birth[1]) !== date(p.birth))
          add(m, t('Geburtsdatum abgleichen · ', 'Vérifier la date de naissance · ') + p.birth);
        const role = roles.find((x) => x[0].test(p.role));
        if (role && roles.some((x) => x !== role && x[0].test(s)))
          add(m, t('Rolle laut Falldaten prüfen · ', 'Vérifier le rôle indiqué · ') + p.role);
      }
      if (/[„“"«»]/.test(s)) continue;
      const past =
        lang === 'de'
          ? /\bwir (?:fuhren|trafen|stellten|begaben|befragten|nahmen|waren|sahen)\b/i
          : /\bnous (?:avons|étions|sommes arrivés)\b/iu;
      const present =
        lang === 'de'
          ? /\bwir (?:fahren|treffen|stellen|begeben|befragen|nehmen|sind|sehen)\b/i
          : /\bnous (?:constatons|arrivons|interrogeons|observons)\b/iu;
      const next = past.test(s) ? 'past' : present.test(s) ? 'present' : '';
      if (next && tense && next !== tense)
        add(m, t('Zeitformwechsel beabsichtigt?', 'Changement de temps voulu ?'), 'style');
      if (next) tense = next;
      if (
        lang === 'de' &&
        /\b(?:gab an|erklärte|sagte|berichtete),? (?:dass )?(?:er|sie) (?:hat|ist|war|kann|muss|will|wird)\b/iu.test(s)
      )
        add(m, 'Indirekte Rede prüfen. Je nach Aussage passen etwa „habe“, „sei“, „könne“ oder „müsse“.', 'formal');
      if (lang === 'fr' && /(?:a déclaré|a indiqué|a expliqué) qu[’'](?:il|elle) (?:est|a |va |peut )/iu.test(s))
        add(m, 'Discours indirect. Vérifier la concordance des temps selon la chronologie.', 'formal');
    }
    return hits;
  }
  const api = { form, timeCode, alternatives, checks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Studio = api;
})(globalThis);
