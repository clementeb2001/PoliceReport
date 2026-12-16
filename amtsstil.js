'use strict';
// Amtsstil-Assistent ohne KI und ohne DOM: markiert umgangssprachliche Wendungen und schlägt
// förmliche Fassungen vor (Wortwahl, Redewiedergabe, Übergänge, Nominalstil, indirekte Rede im
// Konjunktiv). Nur Vorschläge; übernommen wird nur, was angeklickt wird.
(function (root) {
  const L = '\\p{L}';
  const word = (w) => new RegExp('(?<![' + L + '])(?:' + w + ')(?![' + L + '])', 'giu');
  const startRx = /(?:^|[.!?:]\s*[“”"»«]?\s+|\n\s*)$/u;
  const DATIVE = { den: 'dem', die: 'der', das: 'dem', ihn: 'ihm', sie: 'ihr', einen: 'einem', eine: 'einer' };
  const dative = (s) => s.replace(/^(\p{L}+)/u, (a) => DATIVE[a] || a);
  const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

  // [pattern, suggestions, nounLike] – nounLike keeps the capital letter of the suggestion
  const DE_WORDS = [
    ['Handy', ['Mobiltelefon'], true],
    ['Handys', ['Mobiltelefone'], true],
    ['Auto', ['Fahrzeug', 'Personenwagen'], true],
    ['Autos', ['Fahrzeuge', 'Personenwagen'], true],
    ['Klamotten', ['Kleidung', 'Bekleidung'], true],
    ['Knast', ['Justizvollzugsanstalt', 'Haftanstalt'], true],
    ['Kippe', ['Zigarette'], true],
    ['Kippen', ['Zigaretten'], true],
    ['Bude', ['Wohnung'], true],
    ['Kneipe', ['Gaststätte'], true],
    ['Kumpel', ['Bekannter'], true],
    ['Schlägerei', ['tätliche Auseinandersetzung'], false],
    ['der Typ', ['die männliche Person'], false],
    ['den Typ', ['die männliche Person'], false],
    ['dem Typ', ['der männlichen Person'], false],
    ['der Kerl', ['die männliche Person'], false],
    ['kaputt', ['beschädigt', 'defekt']],
    ['kaputte', ['beschädigte', 'defekte']],
    ['kaputten', ['beschädigten', 'defekten']],
    ['besoffen', ['alkoholisiert']],
    ['besoffene', ['alkoholisierte']],
    ['besoffenen', ['alkoholisierten']],
    ['klauen', ['entwenden']],
    ['klaute', ['entwendete']],
    ['klauten', ['entwendeten']],
    ['geklaut', ['entwendet']],
    ['abgehauen', ['geflüchtet']],
    ['haute ab', ['entfernte sich', 'flüchtete']],
    ['hauten ab', ['entfernten sich', 'flüchteten']],
    ['kriegte', ['erhielt']],
    ['kriegten', ['erhielten']],
    ['gekriegt', ['erhalten']],
    ['checken', ['überprüfen']],
    ['checkte', ['überprüfte']],
    ['gecheckt', ['überprüft']],
    ['abgecheckt', ['überprüft']],
    ['okay', ['in Ordnung']],
    ['verprügelt', ['tätlich angegriffen']],
    ['ein paar', ['einige', 'mehrere']],
    ['bisschen', ['wenig']],
    ['so ca\\.', ['ca.']],
    ['nochmal|noch mal', ['erneut']],
    ['rief die Polizei', ['verständigte die Polizei', 'avisierte die Polizei']],
    ['riefen die Polizei', ['verständigten die Polizei', 'avisierten die Polizei']],
    ['holte die Polizei', ['verständigte die Polizei', 'avisierte die Polizei']],
    ['holten die Polizei', ['verständigten die Polizei', 'avisierten die Polizei']]
  ];
  const DE_SPEECH = [
    ['sagte', ['gab an', 'führte aus', 'gab zu Protokoll']],
    ['sagten', ['gaben an', 'führten aus', 'gaben zu Protokoll']],
    ['meinte', ['gab an', 'brachte vor']],
    ['meinten', ['gaben an', 'brachten vor']],
    ['erzählte', ['schilderte', 'gab an']],
    ['erzählten', ['schilderten', 'gaben an']],
    ['hat gesagt', ['gab an', 'führte aus']],
    ['hat erzählt', ['schilderte']],
    ['hat gemeint', ['gab an']]
  ];
  const DE_LINKS = [
    ['danach', ['im Anschluss daran', 'anschließend']],
    ['dann', ['anschließend', 'daraufhin']],
    ['wegen', ['aufgrund', 'infolge']],
    ['weil', ['da']],
    ['aber', ['jedoch']],
    ['trotzdem', ['dennoch', 'gleichwohl']],
    ['sofort', ['unverzüglich']],
    ['vorher', ['zuvor']],
    ['hinterher', ['im Nachgang', 'nachträglich']],
    ['zuerst', ['zunächst']],
    ['gleich darauf', ['unmittelbar darauf']]
  ];
  const FR_WORDS = [
    ['(?<!téléphone )portable', ['téléphone portable'], true],
    ['bagnole', ['véhicule'], true],
    ['voiture', ['véhicule'], true],
    ['voitures', ['véhicules'], true],
    ['flic', ['agent de police'], true],
    ['flics', ['agents de police'], true],
    ['fric', ['argent'], true],
    ['boulot', ['travail', 'emploi'], true],
    ['le mec', ['l’individu']],
    ['un mec', ['un individu']],
    ['les mecs', ['les individus']],
    ['il a dit', ['il a déclaré', 'il a indiqué']],
    ['elle a dit', ['elle a déclaré', 'elle a indiqué']],
    ['ils ont dit', ['ils ont déclaré', 'ils ont indiqué']],
    ['elles ont dit', ['elles ont déclaré', 'elles ont indiqué']],
    ['nous a dit', ['nous a déclaré', 'nous a indiqué']],
    ['a raconté', ['a relaté']],
    ['après ça|après cela', ['par la suite']],
    ['puis', ['par la suite', 'ensuite']],
    ['à cause de', ['en raison de']],
    ['à cause du', ['en raison du']],
    ['parce que', ['étant donné que', 'dès lors que']],
    ['parce qu’', ['étant donné qu’']],
    ['mais', ['toutefois', 'cependant']],
    ['tout de suite', ['immédiatement', 'sans délai']],
    ["d’abord|d'abord", ['dans un premier temps']],
    ['encore une fois', ['à nouveau']]
  ];

  // nominative subject for "Wir kontrollierten <Objekt>"
  const DE_OBJECTS = {
    ihn: 'Die Person',
    sie: 'Die Person',
    'die Person': 'Die Person',
    'den Mann': 'Der Mann',
    'die Frau': 'Die Frau',
    'den Lenker': 'Der Lenker',
    'die Lenkerin': 'Die Lenkerin',
    'den Fahrer': 'Der Fahrer',
    'die Fahrerin': 'Die Fahrerin',
    'das Fahrzeug': 'Das Fahrzeug',
    'die Wohnung': 'Die Wohnung',
    'den Zeugen': 'Der Zeuge',
    'die Zeugin': 'Die Zeugin',
    'den Beschuldigten': 'Der Beschuldigte',
    'die Beschuldigte': 'Die Beschuldigte'
  };
  const DE_ACTIONS = {
    kontrollierten: 'wurde einer Kontrolle unterzogen',
    durchsuchten: 'wurde einer Durchsuchung unterzogen',
    befragten: 'wurde befragt',
    informierten: 'wurde in Kenntnis gesetzt',
    belehrten: 'wurde über die Rechte belehrt'
  };
  // Konjunktiv I / Ersatzformen for "Ich <Verb> …" in reported speech
  const DE_KONJ = {
    bin: ['sei', ''],
    war: ['sei', 'gewesen'],
    habe: ['habe', ''],
    hatte: ['habe', 'gehabt'],
    kann: ['könne', ''],
    konnte: ['habe', 'können'],
    muss: ['müsse', ''],
    musste: ['habe', 'müssen'],
    will: ['wolle', ''],
    wollte: ['habe', 'wollen'],
    darf: ['dürfe', ''],
    durfte: ['habe', 'dürfen'],
    soll: ['solle', ''],
    weiß: ['wisse', ''],
    wusste: ['habe', 'gewusst'],
    werde: ['werde', ''],
    wurde: ['sei', 'worden']
  };
  const SPEECH_VERB = {
    sagte: 'gab an',
    meinte: 'gab an',
    erklärte: 'erklärte',
    'gab an': 'gab an',
    'führte aus': 'führte aus',
    'gab zu Protokoll': 'gab zu Protokoll'
  };
  function konjunktiv(source, add, T) {
    const rx =
      /(?<![\p{L}])(sagte|meinte|erklärte|gab an|führte aus|gab zu Protokoll)\s*[:,]\s*[„"»«]?\s*Ich\s+(\p{L}+)(?:\s+([^.!?“”"«»\n]*?))?\s*([.!?])[“”"«»]?/gu;
    for (const m of source.matchAll(rx)) {
      const before = source.slice(Math.max(0, m.index - 60), m.index);
      const female =
        /(?<![\p{L}])(?:sie|die|frau|zeugin|beschuldigte|geschädigte|fahrerin|lenkerin)\s+(?:\p{L}+\s+){0,3}$/iu.test(
          before
        ) && !/(?<![\p{L}])(?:er|der|herr)\s+(?:\p{L}+\s+){0,3}$/iu.test(before);
      const pron = female ? 'sie' : 'er',
        poss = female ? 'ihr' : 'sein';
      const verb = m[2].toLowerCase();
      const conj = DE_KONJ[verb];
      if (!conj) {
        add(m, T('Indirekte Rede: Aussage im Konjunktiv wiedergeben (z. B. «er sei …», «er habe …»).', ''), [], true);
        continue;
      }
      let rest = (m[3] || '')
        .replace(/(?<![\p{L}])ich(?![\p{L}])/gu, pron)
        .replace(/(?<![\p{L}])mich(?![\p{L}])/gu, 'sich')
        .replace(/(?<![\p{L}])mir(?![\p{L}])/gu, 'sich')
        .replace(/(?<![\p{L}])mein(e|en|em|er|es)?(?![\p{L}])/gu, (_, e) => poss + (e || ''));
      let tail = conj[1];
      if (verb === 'wurde' && !/(?:^|\s)ge\p{L}+(?:t|en)$/u.test(rest)) tail = 'geworden';
      const out =
        SPEECH_VERB[m[1]] +
        ', ' +
        pron +
        ' ' +
        conj[0] +
        (rest ? ' ' + rest : '') +
        (tail ? ' ' + tail : '') +
        (m[4] || '.');
      add(m, T('Indirekte Rede im Konjunktiv, wie im Bericht an das Gericht üblich.', ''), [out], true);
    }
  }
  const FR_IMPARFAIT = {
    suis: 'était',
    étais: 'était',
    ai: 'avait',
    avais: 'avait',
    peux: 'pouvait',
    pouvais: 'pouvait',
    vais: 'allait',
    sais: 'savait',
    dois: 'devait',
    veux: 'voulait'
  };
  function discoursIndirect(source, add, T) {
    const rx =
      /(?<![\p{L}])(a déclaré|a dit|a indiqué|a expliqué)\s*:\s*[«"“]\s*[Jj]e\s+(?:(m['’]|me\s)\s*)?(\p{L}+)(?:\s+([^.!?«»"“”\n]*?))?\s*[.!?]\s*[»"”]?/gu;
    for (const m of source.matchAll(rx)) {
      const before = source.slice(Math.max(0, m.index - 40), m.index);
      const female = /(?<![\p{L}])(?:elle|la|madame)\s+(?:\p{L}+\s+){0,3}$/iu.test(before);
      const pron = female ? 'elle' : 'il';
      const v = FR_IMPARFAIT[m[3].toLowerCase()];
      if (!v) {
        add(m, T('', 'Discours indirect : reformulez « qu’il… » à l’imparfait ou au plus-que-parfait.'), [], true);
        continue;
      }
      const rest = (m[4] || '')
        .replace(/(?<![\p{L}])moi(?![\p{L}])/gu, female ? 'elle' : 'lui')
        .replace(/(?<![\p{L}])mon(?![\p{L}])/gu, 'son')
        .replace(/(?<![\p{L}])ma(?![\p{L}])/gu, 'sa')
        .replace(/(?<![\p{L}])mes(?![\p{L}])/gu, 'ses');
      const verbDecl = m[1] === 'a dit' ? 'a déclaré' : m[1];
      const out = verbDecl + ' qu’' + pron + ' ' + (m[2] ? 's’' : '') + v + (rest ? ' ' + rest : '') + '.';
      add(m, T('', 'Discours indirect, comme d’usage dans un rapport destiné à la justice.'), [out], true);
    }
  }

  function amtsHints(source, lang) {
    const T = (de, fr) => (lang === 'de' ? de : fr);
    const hits = [];
    const add = (m, message, suggestions, allowQuote = false) =>
      hits.push({
        start: m.index,
        end: m.index + m[0].length,
        original: m[0],
        message,
        kind: 'formal',
        suggestions,
        allowQuote
      });
    const fit = (m, list, nounLike) => {
      const atStart = startRx.test(source.slice(0, m.index));
      const cap = /^\p{Lu}/u.test(m[0]);
      return list.map((s) => (nounLike ? s : cap && atStart ? upper(s) : cap ? s : lower(s)));
    };
    const words = (list, message) => {
      for (const [w, sug, noun] of list) for (const m of source.matchAll(word(w))) add(m, message, fit(m, sug, noun));
    };
    if (lang === 'de') {
      words(DE_WORDS, 'Umgangssprachlich. Förmlichere Wortwahl für den Bericht:');
      words(DE_SPEECH, 'Förmlichere Redewiedergabe:');
      words(DE_LINKS, 'Förmlicherer Übergang im Amtsstil:');
      const objects = Object.keys(DE_OBJECTS).join('|');
      for (const m of source.matchAll(
        new RegExp(
          '(?<=^|[.!?]\\s*[»“”"]?\\s+|\\n)Wir (' + Object.keys(DE_ACTIONS).join('|') + ') (' + objects + ')(?=[.,;])',
          'gu'
        )
      ))
        add(m, 'Nominalstil / Passiv, wie in Berichten üblich:', [DE_OBJECTS[m[2]] + ' ' + DE_ACTIONS[m[1]]]);
      for (const m of source.matchAll(
        new RegExp('(?<=^|[.!?]\\s*[»“”"]?\\s+|\\n)Wir nahmen (' + objects + ') fest(?=[.,;])', 'gu')
      ))
        add(m, 'Nominalstil / Passiv, wie in Berichten üblich:', [
          DE_OBJECTS[m[1]] + ' wurde festgenommen',
          'Die Festnahme erfolgte'
        ]);
      for (const m of source.matchAll(
        /(?<=^|[.!?]\s*[»“”"]?\s+|\n)Wir fuhren (?:hin|dorthin|zum Einsatzort|vor Ort|dahin)(?=[.,;])/gu
      ))
        add(m, 'Amtsstil:', ['Die Patrouille begab sich vor Ort', 'Es erfolgte die Fahrt zum Einsatzort']);
      for (const m of source.matchAll(
        /(?<![\p{L}])fuhren wir (?:hin|dorthin|zum Einsatzort|vor Ort|dahin)(?![\p{L}])/gu
      ))
        add(m, 'Amtsstil:', ['begab sich die Patrouille vor Ort']);
      for (const m of source.matchAll(/(?<=^|[.!?]\s*[»“”"]?\s+|\n)Wir stellten fest, dass/gu))
        add(m, 'Amtsstil:', ['Es wurde festgestellt, dass', 'Festgestellt wurde, dass']);
      for (const m of source.matchAll(/(?<=^|[.!?]\s*[»“”"]?\s+|\n)Wir sahen, dass/gu))
        add(m, 'Amtsstil:', ['Es wurde beobachtet, dass']);
      for (const m of source.matchAll(/(?<=^|[.!?]\s*[»“”"]?\s+|\n)Wir sprachen mit ((?:\p{L}+\s?){1,5}?)(?=[.,;])/gu))
        add(m, 'Nominalstil:', ['Mit ' + m[1].trim() + ' wurde ein Gespräch geführt']);
      for (const m of source.matchAll(/(?<=^|[.!?]\s*[»“”"]?\s+|\n)Wir riefen ((?:\p{L}+\s?){1,5}?) an(?=[.,;])/gu))
        add(m, 'Nominalstil:', ['Mit ' + dative(m[1].trim()) + ' wurde telefonisch Kontakt aufgenommen']);
      for (const m of source.matchAll(word('irgendwie|irgendwas|irgendwann|halt|eh')))
        add(m, 'Umgangssprachlich und unbestimmt. Bitte konkret beschreiben oder streichen.', []);
      konjunktiv(source, add, T);
    } else {
      words(FR_WORDS, 'Registre familier ou peu soutenu. Formulation administrative :');
      for (const m of source.matchAll(
        /(?<=^|[.!?]\s*[»“”"]?\s+|\n)(?:On|Nous) (?:est|sommes) (?:allés?|partis?|venus?) (?:sur place|sur les lieux|là-bas)(?=[.,;])/gu
      ))
        add(m, 'Style administratif :', ['La patrouille s’est rendue sur les lieux']);
      const obj =
        '(l’individu|la personne|le conducteur|la conductrice|le véhicule|le prévenu|la prévenue|le témoin|l’intéressé|l’intéressée)';
      for (const [verb, noun] of [
        ['contrôlé', 'au contrôle'],
        ['fouillé', 'à la fouille'],
        ['interpellé', 'à l’interpellation'],
        ['auditionné', 'à l’audition']
      ])
        for (const m of source.matchAll(
          new RegExp('(?<=^|[.!?]\\s*[»“”"]?\\s+|\\n)(?:On a|Nous avons) ' + verb + ' ' + obj + '(?=[.,;])', 'gu')
        )) {
          const o = m[1];
          const de = /^l’/.test(o) ? 'de ' + o : o.startsWith('le ') ? 'du ' + o.slice(3) : 'de ' + o;
          add(m, 'Style administratif (forme nominale) :', ['Il a été procédé ' + noun + ' ' + de]);
        }
      for (const m of source.matchAll(/(?<=^|[.!?]\s*[»“”"]?\s+|\n)(?:On a|Nous avons) constaté que/gu))
        add(m, 'Style administratif :', ['Il a été constaté que']);
      for (const m of source.matchAll(/(?<![\p{L}’'])[Oo]n (?=\p{L})/gu))
        add(m, '« On » est familier dans un rapport : préférez « nous » ou une tournure passive.', []);
      discoursIndirect(source, add, T);
    }
    // a narrower hit inside a wider one (e.g. "sagte" inside reported speech) is dropped
    const over = (a, b) => a !== b && a.start < b.end && b.start < a.end;
    return hits.filter(
      (h) =>
        !hits.some(
          (o) =>
            over(o, h) &&
            ((o.allowQuote && !h.allowQuote) || (o.allowQuote === h.allowQuote && o.end - o.start > h.end - h.start))
        )
    );
  }
  const api = { amtsHints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PRAmts = api;
})(typeof self !== 'undefined' ? self : globalThis);
