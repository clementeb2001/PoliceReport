'use strict';
window.PRFeatures = (() => {
  const variants = /\[\[form:([^|\]]+)\|([^|\]]+)\|([^|\]]+)(?:\|([^\]]+))?\]\]/g;
  const option = /\[\[\?([^\]]+)\]\]([\s\S]*?)\[\[\/\]\]/g;
  const options = (body) => [...new Set([...body.matchAll(option)].map((m) => m[1].trim()))];
  const hasVariant = (body) => [...body.matchAll(variants)].length > 0;
  function activeBody(s) {
    const grammar = s.grammar || (typeof window !== 'undefined' && window.PRAutoGrammar ? window.PRAutoGrammar(s) : '');
    let out = s.body
      .replace(option, (_, label, content) => (s.options?.[label.trim()] ? content : ''))
      .replace(variants, (_, m, f, p, pf) => ({ m, f, p, pf: pf || p })[grammar] || '{{@grammaticalForm}}')
      .replace(/[ \t]+\n/g, '\n')
      .trim();
    // templates written in the masculine: convert the wording for a single female person
    if (grammar === 'f' && !hasVariant(s.body) && typeof window !== 'undefined' && window.PRChecks?.feminize)
      out = window.PRChecks.feminize(out, s.language || (typeof lang !== 'undefined' ? lang : 'de'));
    return out;
  }
  const smart = {
    de: [
      {
        id: 'smart-de-identity',
        title: 'Identitätsüberprüfung · mit optionalen Angaben',
        category: 'identity',
        body: 'Am {{Datum}} um {{Uhrzeit}} wurde in {{Ort}} die Identität von {{Person}} überprüft. Identitätsnachweis: {{Dokument}}. Ergebnis: {{Ergebnis}}.[[?Weitere Feststellungen]] Weitere Feststellungen: {{Feststellungen}}.[[/]][[?Dokument übergeben]] Übergebenes Dokument: {{Übergebenes Dokument}}.[[/]]'
      },
      {
        id: 'smart-de-notice',
        title: 'Mitteilung · grammatische Form',
        category: 'communication',
        body: '[[form:Der Betroffene|Die Betroffene|Die Betroffenen]] {{Person}} [[form:erhielt|erhielt|erhielten]] am {{Datum}} um {{Uhrzeit}} folgende Mitteilung: {{Mitteilung}}.[[?Reaktion dokumentieren]] Reaktion: {{Reaktion}}.[[/]]'
      },
      {
        id: 'smart-de-statement',
        title: 'Angaben der betroffenen Person(en)',
        category: 'communication',
        body: '[[form:Der Betroffene|Die Betroffene|Die Betroffenen]] {{Person}} [[form:gab|gab|gaben]] am {{Datum}} um {{Uhrzeit}} folgende Angaben zu Protokoll: {{Aussage}}.[[?Ergänzung aufgenommen]] Ergänzung: {{Ergänzung}}.[[/]]'
      }
    ],
    fr: [
      {
        id: 'smart-fr-identity',
        title: 'Vérification d’identité · mentions facultatives',
        category: 'identity',
        body: 'Le {{date}} à {{heure}}, à {{lieu}}, il a été procédé à la vérification de l’identité de {{personne}}. Document : {{document}}. Résultat : {{résultat}}.[[?Constatations supplémentaires]] Constatations supplémentaires : {{constatations}}.[[/]][[?Document remis]] Document remis : {{document remis}}.[[/]]'
      },
      {
        id: 'smart-fr-notice',
        title: 'Notification · accord grammatical',
        category: 'communication',
        body: '[[form:L’intéressé|L’intéressée|Les intéressés|Les intéressées]] {{personne}} [[form:a reçu|a reçu|ont reçu]] le {{date}} à {{heure}} la notification suivante : {{notification}}.[[?Documenter la réaction]] Réaction : {{réaction}}.[[/]]'
      },
      {
        id: 'smart-fr-statement',
        title: 'Déclarations de la ou des personnes',
        category: 'communication',
        body: '[[form:L’intéressé|L’intéressée|Les intéressés|Les intéressées]] {{personne}} [[form:a déclaré|a déclaré|ont déclaré]] le {{date}} à {{heure}} ce qui suit : {{déclaration}}.[[?Complément recueilli]] Complément : {{complément}}.[[/]]'
      }
    ]
  };
  const presetTitles = {
    de: [
      [
        'Diebstahl (gemeldeter Sachverhalt)',
        'Gemeldeter Sachverhalt',
        'Betroffener Gegenstand',
        'Feststellungen',
        'Weiteres Vorgehen'
      ],
      [
        'Sachbeschädigung',
        'Gemeldeter Sachverhalt',
        'Beschädigter Gegenstand und Zustand',
        'Feststellungen',
        'Weiteres Vorgehen'
      ],
      [
        'Verkehrsunfall',
        'Gemeldeter Unfallhergang',
        'Beteiligte Fahrzeuge und Personen',
        'Feststellungen / Schäden',
        'Weiteres Vorgehen'
      ],
      [
        'Körperverletzung (gemeldeter Sachverhalt)',
        'Gemeldeter Sachverhalt',
        'Angaben zu Verletzungen / Beobachtungen',
        'Feststellungen',
        'Weiteres Vorgehen'
      ],
      [
        'Allgemeiner Einsatz',
        'Einleitung und Anlass',
        'Chronologischer Ablauf',
        'Feststellungen',
        'Weiteres Vorgehen'
      ]
    ],
    fr: [
      ['Vol (faits signalés)', 'Faits signalés', 'Objet concerné', 'Constatations', 'Suite donnée'],
      ['Dégradation', 'Faits signalés', 'Objet endommagé et état', 'Constatations', 'Suite donnée'],
      [
        'Accident de la circulation',
        'Déroulement signalé',
        'Véhicules et personnes concernés',
        'Constatations / dommages',
        'Suite donnée'
      ],
      [
        'Violences (faits signalés)',
        'Faits signalés',
        'Informations sur les blessures / observations',
        'Constatations',
        'Suite donnée'
      ],
      ['Intervention générale', 'Introduction et motif', 'Chronologie', 'Constatations', 'Suite donnée']
    ]
  };
  function presets(lang) {
    return presetTitles[lang].map((arr, i) => ({
      id: String(i),
      title: arr[0],
      sections: arr.slice(1).map((title, j) => ({
        title,
        body:
          lang === 'de'
            ? j === 0
              ? 'Am {{Datum}} um {{Uhrzeit}}, in {{Ort}}: {{' + title + '}}.'
              : '{{' + title + '}}'
            : j === 0
              ? 'Le {{date}} à {{heure}}, à {{lieu}} : {{' + title + '}}.'
              : '{{' + title + '}}'
      }))
    }));
  }
  function parseDate(v) {
    const m = String(v)
        .trim()
        .match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/),
      iso = String(v)
        .trim()
        .match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m && !iso) return null;
    const [y, mo, d] = m ? [+m[3], +m[2], +m[1]] : [+iso[1], +iso[2], +iso[3]];
    if (y < 1900 || y > 2200) return null;
    const dt = new Date(0);
    dt.setUTCFullYear(y, mo - 1, d);
    dt.setUTCHours(0, 0, 0, 0);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt.getTime();
  }
  function parseTime(v) {
    const m = String(v)
      .trim()
      .match(/^(\d{1,2})[:hH.](\d{2})(?::(\d{2}))?$/);
    if (!m || +m[1] > 23 || +m[2] > 59 || +(m[3] || 0) > 59) return null;
    return (+m[1] * 60 + +m[2]) * 60000 + +(m[3] || 0) * 1000;
  }
  function audit(sections, people, sectionValue, fieldNames, lang, now = new Date()) {
    // Local wall-clock "now" expressed in the same UTC-based scale parseDate/parseTime use.
    const localNow = now.getTime() - now.getTimezoneOffset() * 60000,
      todayStart = Math.floor(localNow / 86400000) * 86400000;
    const issues = [],
      t = (de, fr) => (lang === 'de' ? de : fr),
      stamp = [];
    const labels = new Set();
    for (let i = 0; i < sections.length; i++) {
      const s = sections[i],
        fs = fieldNames(activeBody(s)),
        dateKey = fs.find((f) => ['date', 'datum'].includes(f.toLowerCase())),
        timeKey = fs.find((f) => ['heure', 'uhrzeit'].includes(f.toLowerCase()));
      const d = dateKey ? sectionValue(s, dateKey).trim() : '',
        h = timeKey ? sectionValue(s, timeKey).trim() : '',
        pd = d ? parseDate(d) : null,
        ph = h ? parseTime(h) : null;
      const prefix = i + 1 + '. ' + s.title + ': ';
      if (d && pd === null)
        issues.push(
          prefix +
            t('Datum oder Datumsformat prüfen (TT.MM.JJJJ).', 'Vérifier la date ou son format (JJ/MM/AAAA).')
        );
      if (h && ph === null) issues.push(prefix + t('Uhrzeit prüfen (HH:MM).', 'Vérifier l’heure (HH:MM).'));
      if (pd !== null && pd > todayStart)
        issues.push(prefix + t('Das Datum liegt in der Zukunft.', 'La date se situe dans le futur.'));
      else if (pd !== null && new Date(pd).getUTCFullYear() < 2000)
        issues.push(
          prefix +
            t(
              'Das Datum liegt sehr weit zurück. Jahr prüfen.',
              'La date est très ancienne. Vérifier l’année.'
            )
        );
      else if (pd !== null && ph !== null && pd + ph > localNow + 300000)
        issues.push(prefix + t('Die Uhrzeit liegt in der Zukunft.', 'L’heure se situe dans le futur.'));
      stamp.push(d && h && pd !== null && ph !== null ? pd + ph : null);
      const signature = activeBody(s) + '\0' + fs.map((f) => sectionValue(s, f)).join('\0');
      if (fs.every((f) => sectionValue(s, f).trim()) && labels.has(signature))
        issues.push(
          prefix + t('Ein identischer Abschnitt ist bereits vorhanden.', 'Un passage identique existe déjà.')
        );
      labels.add(signature);
      const endKey = fs.find((f) => /^(endzeit|heure de fin)$/.test(f.toLowerCase()));
      if (timeKey && endKey && h) {
        const end = sectionValue(s, endKey).trim(),
          parsed = parseTime(end);
        if (end && parsed === null) issues.push(prefix + t('Endzeit prüfen.', 'Vérifier l’heure de fin.'));
        else if (ph !== null && parsed !== null && parsed < ph)
          issues.push(
            prefix +
              t(
                'Endzeit liegt vor Beginn – Datum bzw. Tageswechsel prüfen.',
                'L’heure de fin précède le début – vérifier la date ou le changement de jour.'
              )
          );
      }
    }
    for (let i = 1; i < stamp.length; i++)
      if (stamp[i] !== null && stamp[i - 1] !== null && stamp[i] < stamp[i - 1])
        issues.push(
          t(
            'Abschnitt ' + (i + 1) + ' liegt zeitlich vor Abschnitt ' + i + '. Prüfe die Reihenfolge.',
            'Le passage ' + (i + 1) + ' précède chronologiquement le passage ' + i + '. Vérifier l’ordre.'
          )
        );
    const names = new Set();
    for (const p of people) {
      const n = p.name.trim().toLowerCase();
      if (n && names.has(n))
        issues.push(
          t(
            'Ein Personenname ist doppelt erfasst. Prüfe, ob es dieselbe Person ist.',
            'Un nom est saisi deux fois. Vérifier s’il s’agit de la même personne.'
          )
        );
      names.add(n);
    }
    return issues;
  }
  return { options, hasVariant, activeBody, smart, presets, audit, parseDate, parseTime };
})();
