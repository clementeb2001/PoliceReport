'use strict';
// Amtsstil-Assistent ohne KI und ohne DOM: markiert umgangssprachliche Wendungen und schlägt
// förmliche Fassungen vor (Wortwahl, Redewiedergabe, Übergänge, Nominalstil/Passiv, indirekte Rede
// im Konjunktiv bzw. discours indirect). Nur Vorschläge; übernommen wird nur, was angeklickt wird.
(function (root) {
  const NL = '(?<![\\p{L}])';
  const NR = '(?![\\p{L}])';
  // sentence start: text start, after . ! ? (optionally closing quote) or a line break
  const S = '(?<=^|[.!?]\\s*[»“”"]?\\s+|\\n\\s*)';
  const startRx = /(?:^|[.!?:]\s*[“”"»«]?\s+|\n\s*)$/u;
  const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  const rx = (src, flags = 'gu') => new RegExp(src, flags);

  // ---------- Deutsch: Wortwahl ----------
  // [Muster, Vorschläge, Substantiv?] – Substantive behalten die Großschreibung des Vorschlags
  const DE_WORDS = [
    // Gegenstände, Orte, Personen
    ['Handy', ['Mobiltelefon'], true],
    ['Handys', ['Mobiltelefone'], true],
    ['Smartphone', ['Mobiltelefon'], true],
    ['Auto', ['Fahrzeug', 'Personenkraftwagen'], true],
    ['Autos', ['Fahrzeuge', 'Personenkraftwagen'], true],
    ['Karre', ['Fahrzeug'], true],
    ['Laster', ['Lastkraftwagen'], true],
    ['Moped', ['Kleinkraftrad'], true],
    ['Krankenwagen', ['Rettungswagen'], true],
    ['Sanis', ['Rettungsdienst', 'Rettungssanitäter'], true],
    ['Klamotten', ['Kleidung', 'Bekleidung'], true],
    ['Knast', ['Justizvollzugsanstalt', 'Haftanstalt'], true],
    ['Kippe', ['Zigarette'], true],
    ['Kippen', ['Zigaretten'], true],
    ['Bude', ['Wohnung'], true],
    ['Kneipe', ['Gaststätte'], true],
    ['Kumpel', ['Bekannter'], true],
    ['Kumpels', ['Bekannte'], true],
    ['Kids', ['Kinder', 'Jugendliche'], true],
    ['Jungs', ['Jugendliche', 'junge Männer'], true],
    ['Mädels', ['junge Frauen'], true],
    ['Leute', ['Personen'], true],
    ['Typen', ['männliche Personen'], true],
    ['Bullen', ['Polizeibeamte'], true],
    ['Kohle|Knete', ['Bargeld', 'Geld'], true],
    ['Geldbeutel', ['Geldbörse'], true],
    ['Knarre', ['Schusswaffe'], true],
    ['Koks', ['Kokain'], true],
    ['Joint', ['Cannabiszigarette'], true],
    ['Dealer', ['Betäubungsmittelhändler'], true],
    ['Krach', ['Lärm', 'Streit'], true],
    ['Zoff', ['Streit', 'Auseinandersetzung'], true],
    ['Blechschaden', ['Sachschaden'], true],
    ['Revier|Wache', ['Dienststelle'], true],
    ['Papiere', ['Ausweisdokumente', 'Fahrzeugpapiere'], true],
    ['Schlägerei|Prügelei', ['tätliche Auseinandersetzung'], false],
    ['der Typ|der Kerl', ['die männliche Person'], false],
    ['den Typ|den Kerl', ['die männliche Person'], false],
    ['dem Typ|dem Kerl', ['der männlichen Person'], false],
    ['ein Typ|ein Kerl', ['eine männliche Person'], false],
    ['einen Typ|einen Kerl', ['eine männliche Person'], false],
    // Zustände
    ['kaputt', ['beschädigt', 'defekt']],
    ['kaputte', ['beschädigte', 'defekte']],
    ['kaputten', ['beschädigten', 'defekten']],
    ['kaputtgemacht|kaputt gemacht', ['beschädigt']],
    ['zerdeppert|geschrottet', ['beschädigt', 'zerstört']],
    ['besoffen', ['alkoholisiert']],
    ['besoffene', ['alkoholisierte']],
    ['besoffenen', ['alkoholisierten']],
    ['zugedröhnt|zu gedröhnt|bekifft|zugekifft', ['unter dem Einfluss von Betäubungsmitteln']],
    ['abgefackelt|angezündet', ['in Brand gesetzt']],
    ['pleite', ['zahlungsunfähig', 'mittellos']],
    ['okay|ok', ['in Ordnung']],
    // Handlungen
    ['klauen', ['entwenden']],
    ['klaute', ['entwendete']],
    ['klauten', ['entwendeten']],
    ['geklaut', ['entwendet']],
    ['mitgehen lassen', ['entwendet']],
    ['abgehauen|weggerannt|abgedüst', ['geflüchtet']],
    ['haute ab|rannte weg|düste ab', ['entfernte sich', 'flüchtete']],
    ['hauten ab|rannten weg', ['entfernten sich', 'flüchteten']],
    ['abhauen', ['sich entfernen', 'flüchten']],
    ['kriegte', ['erhielt']],
    ['kriegten', ['erhielten']],
    ['gekriegt', ['erhalten']],
    ['checken|abchecken', ['überprüfen']],
    ['checkte', ['überprüfte']],
    ['gecheckt|abgecheckt', ['überprüft']],
    ['kapiert', ['verstanden']],
    ['kapierte', ['verstand']],
    ['guckte|kuckte', ['sah', 'blickte']],
    ['geguckt|gekuckt', ['gesehen', 'geschaut']],
    ['nachgucken|nachkucken|nachschauen', ['nachsehen', 'überprüfen']],
    ['schaute nach', ['überprüfte']],
    ['verprügelt|vermöbelt|verkloppt', ['tätlich angegriffen', 'geschlagen']],
    ['verprügelte', ['schlug', 'griff tätlich an']],
    ['haute', ['schlug']],
    ['gehauen', ['geschlagen']],
    ['geschubst', ['gestoßen']],
    ['schubste', ['stieß']],
    ['gekickt', ['getreten']],
    ['abgestochen', ['mit einem Messer verletzt']],
    ['ausgerastet', ['die Beherrschung verloren']],
    ['rastete aus', ['verlor die Beherrschung']],
    ['pöbelte', ['beleidigte', 'verhielt sich ausfällig']],
    ['angepöbelt', ['beleidigt', 'verbal angegangen']],
    ['angemacht', ['belästigt', 'angesprochen']],
    ['pinkeln', ['urinieren']],
    ['pinkelte', ['urinierte']],
    ['gepinkelt', ['uriniert']],
    ['kotzen', ['sich erbrechen']],
    ['kotzte', ['erbrach sich']],
    ['gekotzt', ['erbrochen']],
    ['heulte', ['weinte']],
    ['geheult', ['geweint']],
    ['gecrasht|gekracht|geknallt', ['kollidiert']],
    ['krachte|knallte', ['prallte', 'kollidierte']],
    ['aufgemacht', ['geöffnet']],
    ['zugemacht', ['geschlossen']],
    ['abgemacht|ausgemacht', ['vereinbart']],
    ['gab Bescheid|sagte Bescheid', ['informierte', 'setzte in Kenntnis']],
    ['gaben Bescheid|sagten Bescheid', ['informierten', 'setzten in Kenntnis']],
    ['rief die Polizei|holte die Polizei', ['verständigte die Polizei', 'alarmierte die Polizei']],
    ['riefen die Polizei|holten die Polizei', ['verständigten die Polizei', 'alarmierten die Polizei']],
    ['hat die Polizei gerufen|hat die Polizei geholt', ['verständigte die Polizei']],
    // Kurzformen
    ['drauf', ['darauf']],
    ['drin', ['darin']],
    ['drüber', ['darüber']],
    ['drunter', ['darunter']],
    ['dran', ['daran']],
    ['drum', ['darum']],
    ['raus', ['heraus', 'hinaus']],
    ['runter', ['herunter', 'hinunter']],
    ['rüber', ['herüber', 'hinüber']],
    ['rauf', ['herauf', 'hinauf']],
    ['grad|grade', ['gerade']],
    ['nich', ['nicht']],
    ["’nen|'nen|nen", ['einen']],
    ['nochmal|noch mal', ['erneut']],
    ['erstmal|erst mal', ['zunächst']],
    ['ein paar', ['einige', 'mehrere']],
    ['ein bisschen|bisschen', ['etwas']],
    ['jede Menge', ['eine Vielzahl']],
    ['so was|sowas', ['so etwas', 'derartiges']],
    ['so ca\\.|so circa', ['ca.']],
    ['so gegen|so um', ['gegen']],
    ['heim', ['nach Hause']],
    ['daheim', ['zu Hause']]
  ];
  // Redewiedergabe
  const DE_SPEECH = [
    ['sagte', ['gab an', 'führte aus', 'gab zu Protokoll']],
    ['sagten', ['gaben an', 'führten aus', 'gaben zu Protokoll']],
    ['sagt', ['gibt an']],
    ['meinte', ['gab an', 'brachte vor']],
    ['meinten', ['gaben an', 'brachten vor']],
    ['erzählte', ['schilderte', 'gab an']],
    ['erzählten', ['schilderten', 'gaben an']],
    ['behauptete', ['gab an', 'brachte vor']],
    ['behaupteten', ['gaben an', 'brachten vor']],
    ['quatschte|laberte', ['sprach', 'redete']],
    ['motzte|meckerte', ['beschwerte sich']],
    ['brüllte', ['schrie']],
    ['hat gesagt|hat gemeint|hat angegeben|hat behauptet', ['gab an', 'führte aus']],
    ['haben gesagt|haben angegeben', ['gaben an']],
    ['hat erzählt', ['schilderte']],
    ['hat erklärt', ['erklärte']],
    ['gab zu', ['räumte ein']]
  ];
  // Übergänge und Verknüpfungen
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
    ['gleich darauf', ['unmittelbar darauf']],
    ['auf einmal', ['plötzlich', 'unvermittelt']],
    ['deswegen', ['aus diesem Grund', 'daher']],
    ['also', ['somit', 'folglich']],
    ['gleichzeitig', ['zeitgleich']],
    ['bis jetzt', ['bislang', 'bis dato']],
    ['zum Schluss|am Schluss|am Ende', ['abschließend', 'schließlich']],
    ['außerdem', ['des Weiteren', 'zudem']],
    ['wie gesagt', ['wie bereits ausgeführt']]
  ];
  // unbestimmt oder umgangssprachlich, ohne Vorschlag (nur Kleinschreibung)
  const DE_VAGUE =
    'irgendwie|irgendwas|irgendwann|irgendwo|halt|eh|total|mega|krass|übelst|komisch|ziemlich|ganz schön';

  // ---------- Deutsch: Nominalstil / Passiv für "Wir …" ----------
  // [Plural, Singular (für «Ich …»), Partikel am Satzende, Passivform]
  const DE_ACTIONS = [
    ['kontrollierten', 'kontrollierte', '', 'wurde einer Kontrolle unterzogen'],
    ['durchsuchten', 'durchsuchte', '', 'wurde einer Durchsuchung unterzogen'],
    ['überprüften', 'überprüfte', '', 'wurde einer Überprüfung unterzogen'],
    ['befragten', 'befragte', '', 'wurde befragt'],
    ['vernahmen', 'vernahm', '', 'wurde vernommen'],
    ['informierten', 'informierte', '', 'wurde in Kenntnis gesetzt'],
    ['belehrten', 'belehrte', '', 'wurde über die Rechte belehrt'],
    ['identifizierten', 'identifizierte', '', 'wurde identifiziert'],
    ['fesselten', 'fesselte', '', 'wurde gefesselt'],
    ['beschlagnahmten', 'beschlagnahmte', '', 'wurde beschlagnahmt'],
    ['fotografierten', 'fotografierte', '', 'wurde fotografisch dokumentiert'],
    ['verständigten', 'verständigte', '', 'wurde verständigt'],
    ['alarmierten', 'alarmierte', '', 'wurde alarmiert'],
    ['kontaktierten', 'kontaktierte', '', 'wurde kontaktiert'],
    ['beruhigten', 'beruhigte', '', 'wurde beruhigt'],
    ['ermahnten', 'ermahnte', '', 'wurde ermahnt'],
    ['verwarnten', 'verwarnte', '', 'wurde verwarnt'],
    ['entließen', 'entließ', '', 'wurde entlassen'],
    ['nahmen', 'nahm', 'fest', 'wurde festgenommen'],
    ['nahmen', 'nahm', 'in Gewahrsam', 'wurde in Gewahrsam genommen'],
    ['nahmen', 'nahm', 'mit', 'wurde zur Dienststelle verbracht'],
    ['stellten', 'stellte', 'sicher', 'wurde sichergestellt'],
    ['hielten', 'hielt', 'an', 'wurde angehalten'],
    ['sprachen', 'sprach', 'an', 'wurde angesprochen'],
    ['trafen', 'traf', 'an', 'wurde angetroffen'],
    ['forderten', 'forderte', 'auf', 'wurde aufgefordert'],
    ['wiesen', 'wies', 'weg', 'wurde weggewiesen'],
    ['zeigten', 'zeigte', 'an', 'wurde zur Anzeige gebracht'],
    ['ließen', 'ließ', 'gehen|laufen', 'wurde entlassen'],
    ['brachten', 'brachte', 'zur Dienststelle|auf die Wache|aufs Revier', 'wurde zur Dienststelle verbracht'],
    ['brachten', 'brachte', 'ins Krankenhaus|ins Spital', 'wurde in das Krankenhaus verbracht'],
    ['fuhren', 'fuhr', 'nach Hause', 'wurde nach Hause gefahren']
  ];
  // schwache Substantive: Akkusativ → Nominativ
  const DE_WEAK = {
    Zeugen: 'Zeuge',
    Polizisten: 'Polizist',
    Passanten: 'Passant',
    Menschen: 'Mensch',
    Kunden: 'Kunde',
    Nachbarn: 'Nachbar',
    Kollegen: 'Kollege',
    Insassen: 'Insasse',
    Patienten: 'Patient',
    Studenten: 'Student',
    Touristen: 'Tourist',
    Demonstranten: 'Demonstrant',
    Jungen: 'Junge',
    Burschen: 'Bursche',
    Herrn: 'Herr'
  };
  const DE_PLURAL =
    /^(?:Männer|Kinder|Fahrzeuge|Gegenstände|Betäubungsmittel|Dokumente|Ausweise|Papiere|Räume|Schlüssel)$/u;
  const DE_OBJ =
    '(ihn|sie|Herrn \\p{Lu}[\\p{L}-]+|Frau \\p{Lu}[\\p{L}-]+|beide(?: \\p{Lu}\\p{L}+)?|die beiden \\p{Lu}\\p{L}+|(?:den|die|das) \\p{Lu}[\\p{L}-]+)';
  // Akkusativ-Objekt → [Nominativ, Plural?] – mehrere Lesarten bei «sie»
  function nominative(obj) {
    if (obj === 'ihn') return [['er', false]];
    if (obj === 'sie')
      return [
        ['die Person', false],
        ['die Personen', true]
      ];
    let m = /^Herrn (.+)$/u.exec(obj);
    if (m) return [['Herr ' + m[1], false]];
    if (/^Frau /u.test(obj)) return [[obj, false]];
    if (/^(?:beide|die beiden)/u.test(obj)) return [[obj === 'beide' ? 'beide Personen' : obj, true]];
    m = /^(den|die|das) (.+)$/u.exec(obj);
    const [, art, noun] = m;
    if (art === 'das') return [[obj, false]];
    if (art === 'die') return [[obj, DE_PLURAL.test(noun) || /(?:en|innen)$/u.test(noun)]];
    if (DE_WEAK[noun]) return [['der ' + DE_WEAK[noun], false]];
    if (/(?:igt|ig|lich|iert|etzt|ellt|offen|ohen|amt|ten)en$/u.test(noun) && noun.length >= 9)
      return [['der ' + noun.slice(0, -1), false]];
    return [['der ' + noun, false]];
  }
  const plural = (form) => form.replace(/^wurde /u, 'wurden ');

  // ---------- Deutsch: indirekte Rede ----------
  // Präsens/Präteritum nach «Ich» → [Konjunktiv-Hilfsverb, Partizip am Ende]
  const DE_KONJ = {
    bin: ['sei', ''],
    war: ['sei', 'gewesen'],
    habe: ['habe', ''],
    hab: ['habe', ''],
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
    sollte: ['habe', 'sollen'],
    mag: ['möge', ''],
    möchte: ['möchte', ''],
    weiß: ['wisse', ''],
    wusste: ['habe', 'gewusst'],
    werde: ['werde', ''],
    wurde: ['sei', 'worden'],
    tu: ['tue', ''],
    sah: ['habe', 'gesehen'],
    ging: ['sei', 'gegangen'],
    kam: ['sei', 'gekommen'],
    lief: ['sei', 'gelaufen'],
    fuhr: ['sei', 'gefahren'],
    fiel: ['sei', 'gefallen'],
    blieb: ['sei', 'geblieben'],
    stieg: ['sei', 'gestiegen'],
    sprang: ['sei', 'gesprungen'],
    rannte: ['sei', 'gerannt'],
    floh: ['sei', 'geflohen'],
    stand: ['habe', 'gestanden'],
    saß: ['habe', 'gesessen'],
    lag: ['habe', 'gelegen'],
    trank: ['habe', 'getrunken'],
    aß: ['habe', 'gegessen'],
    schlug: ['habe', 'geschlagen'],
    gab: ['habe', 'gegeben'],
    nahm: ['habe', 'genommen'],
    hielt: ['habe', 'gehalten'],
    rief: ['habe', 'gerufen'],
    schrie: ['habe', 'geschrien'],
    sprach: ['habe', 'gesprochen'],
    traf: ['habe', 'getroffen'],
    fand: ['habe', 'gefunden'],
    verlor: ['habe', 'verloren'],
    bekam: ['habe', 'bekommen'],
    verließ: ['habe', 'verlassen'],
    warf: ['habe', 'geworfen'],
    trat: ['habe', 'getreten'],
    schlief: ['habe', 'geschlafen'],
    dachte: ['habe', 'gedacht'],
    brachte: ['habe', 'gebracht'],
    kannte: ['habe', 'gekannt'],
    tat: ['habe', 'getan'],
    ließ: ['habe', 'gelassen'],
    zog: ['habe', 'gezogen'],
    half: ['habe', 'geholfen'],
    stahl: ['habe', 'gestohlen'],
    stach: ['habe', 'gestochen'],
    schoss: ['habe', 'geschossen'],
    biss: ['habe', 'gebissen'],
    schob: ['habe', 'geschoben'],
    las: ['habe', 'gelesen'],
    bat: ['habe', 'gebeten'],
    sang: ['habe', 'gesungen']
  };
  const DE_SEIN_WEAK = /^(?:reiste|wanderte|joggte|landete|stolperte|folgte|rutschte|stürzte|eilte|flüchtete)$/u;
  const DE_PARTICLE = /^(?:an|auf|aus|ab|ein|mit|weg|zu|zurück|fest|los|vor|nach|her|hin|durch|um|heim|weiter)$/u;
  // Konjunktivform eines Verbs nach «Ich»
  function konjForm(verb) {
    if (DE_KONJ[verb]) return DE_KONJ[verb];
    if (/^\p{Ll}+te$/u.test(verb) && verb.length > 4) {
      const stem = /ete$/u.test(verb) ? verb.slice(0, -1) : verb.slice(0, -2) + 't';
      const ge = /^(?:be|ver|er|ent|zer|ge|emp|miss|über|unter|hinter|wider)/u.test(stem) || /iert$/u.test(stem);
      return [DE_SEIN_WEAK.test(verb) ? 'sei' : 'habe', (ge ? '' : 'ge') + stem];
    }
    if (/^\p{Ll}{2,}e$/u.test(verb)) return [verb, ''];
    return null;
  }
  const SPEECH_VERB = {
    sagte: 'gab an',
    meinte: 'gab an',
    behauptete: 'gab an',
    erzählte: 'schilderte',
    erklärte: 'erklärte',
    antwortete: 'antwortete',
    erwiderte: 'erwiderte',
    schilderte: 'schilderte',
    'gab an': 'gab an',
    'führte aus': 'führte aus',
    'räumte ein': 'räumte ein',
    'gab zu': 'räumte ein',
    'gab zu Protokoll': 'gab zu Protokoll'
  };
  const KONJ_RX = rx(
    NL +
      '(' +
      Object.keys(SPEECH_VERB)
        .sort((a, b) => b.length - a.length)
        .join('|') +
      ')\\s*[:,]\\s*[„"»«]?\\s*Ich\\s+(\\p{L}+)((?:,?\\s+)[^.!?“”"«»\\n]*?)?\\s*([.!?])[“”"«»]?'
  );
  function konjunktiv(source, add) {
    for (const m of source.matchAll(KONJ_RX)) {
      const before = source.slice(Math.max(0, m.index - 60), m.index);
      const female =
        /(?<![\p{L}])(?:sie|die|frau|zeugin|beschuldigte|geschädigte|fahrerin|lenkerin|mitteilerin|anruferin)\s+(?:\p{L}+\s+){0,3}$/iu.test(
          before
        ) && !/(?<![\p{L}])(?:er|der|herr)\s+(?:\p{L}+\s+){0,3}$/iu.test(before);
      const pron = female ? 'sie' : 'er',
        poss = female ? 'ihr' : 'sein';
      const conj = konjForm(m[2].toLowerCase());
      if (!conj) {
        add(m, 'Indirekte Rede: Aussage im Konjunktiv wiedergeben (z. B. «er sei …», «er habe …»).', [], true);
        continue;
      }
      const swap = (t) =>
        t
          .replace(/(?<![\p{L}])ich(?![\p{L}])/gu, pron)
          .replace(/(?<![\p{L}])mich(?![\p{L}])/gu, 'sich')
          .replace(/(?<![\p{L}])mir(?![\p{L}])/gu, 'sich')
          .replace(/(?<![\p{L}])mein(e|en|em|er|es)?(?![\p{L}])/gu, (_, e) => poss + (e || ''));
      let [head, ...more] = (m[3] || '').split(',');
      head = swap(head.trim());
      const after = more.length ? ',' + swap(more.join(',')) : '';
      let tail = conj[1];
      if (m[2].toLowerCase() === 'wurde' && !/(?:^|\s)ge\p{L}+(?:t|en)$/u.test(head)) tail = 'geworden';
      if (tail) {
        const words = head.split(/\s+/u).filter(Boolean);
        if (words.length && DE_PARTICLE.test(words[words.length - 1])) tail = words.pop() + tail;
        head = words.join(' ');
      }
      const out =
        SPEECH_VERB[m[1]] +
        ', ' +
        pron +
        ' ' +
        conj[0] +
        (head ? ' ' + head : '') +
        (tail ? ' ' + tail : '') +
        after +
        m[4];
      add(m, 'Indirekte Rede im Konjunktiv, wie im Bericht an das Gericht üblich.', [out], true);
    }
  }

  // ---------- Französisch ----------
  const FR_WORDS = [
    ['(?<!téléphone |ordinateur |PC )portable', ['téléphone portable'], true],
    ['bagnole', ['véhicule'], true],
    ['voiture', ['véhicule'], true],
    ['voitures', ['véhicules'], true],
    ['flic|keuf', ['agent de police'], true],
    ['flics|keufs', ['agents de police'], true],
    ['fric|thune|pognon', ['argent'], true],
    ['boulot', ['travail', 'emploi'], true],
    ['appart', ['appartement'], true],
    ['resto', ['restaurant'], true],
    ['bouffe', ['nourriture'], true],
    ['texto', ['SMS', 'message'], true],
    ['gamin|gosse', ['mineur', 'enfant'], true],
    ['gamins|gosses', ['mineurs', 'enfants'], true],
    ['nana|meuf', ['femme', 'jeune femme'], true],
    ['flingue', ['arme à feu'], true],
    ['came', ['stupéfiants'], true],
    ['shit', ['résine de cannabis'], true],
    ['beuh', ['herbe de cannabis'], true],
    ['(?<!ci-)joint', ['cigarette de cannabis'], true],
    ['dealer', ['trafiquant de stupéfiants'], true],
    ['taule', ['établissement pénitentiaire'], true],
    ['bagarre', ['rixe', 'altercation physique'], true],
    ['engueulade', ['altercation verbale'], true],
    ['le mec|le type|le gars', ['l’individu']],
    ['un mec|un type|un gars', ['un individu']],
    ['les mecs|les types|les gars', ['les individus']],
    ['bourré|saoul|soûl', ['en état d’ébriété']],
    ['bourrée|saoule|soûle', ['en état d’ébriété']],
    ['piqué|chouré|fauché', ['dérobé', 'soustrait']],
    ['piquer', ['dérober']],
    ['s’est barré|s’est tiré|s’est cassé', ['s’est enfui', 's’est éloigné']],
    ['se sont barrés|se sont tirés', ['se sont enfuis']],
    ['cassé', ['endommagé']],
    ['cassée', ['endommagée']],
    ['il a dit', ['il a déclaré', 'il a indiqué']],
    ['elle a dit', ['elle a déclaré', 'elle a indiqué']],
    ['ils ont dit', ['ils ont déclaré', 'ils ont indiqué']],
    ['elles ont dit', ['elles ont déclaré', 'elles ont indiqué']],
    ['nous a dit', ['nous a déclaré', 'nous a indiqué']],
    ['a raconté', ['a relaté']],
    ['a gueulé|a crié', ['a hurlé', 'a crié']],
    ['ok|okay', ['d’accord']],
    ['du coup', ['par conséquent']],
    ['en fait', ['en réalité']],
    ['après ça|après cela', ['par la suite']],
    ['puis', ['par la suite', 'ensuite']],
    ['à cause de', ['en raison de']],
    ['à cause du', ['en raison du']],
    ['parce que|vu que', ['étant donné que', 'dès lors que']],
    ['parce qu’|vu qu’', ['étant donné qu’']],
    ['mais', ['toutefois', 'cependant']],
    ['tout de suite', ['immédiatement', 'sans délai']],
    ["d’abord|d'abord", ['dans un premier temps']],
    ['encore une fois', ['à nouveau']],
    ['quand', ['lorsque']],
    ['malgré que', ['bien que']],
    ['pas mal de', ['plusieurs', 'un certain nombre de']],
    ['plein de', ['de nombreux', 'de nombreuses']]
  ];
  const FR_VAGUE = 'genre|truc|trucs|machin|vachement|super|bizarre';
  // [participe, nom avec article, nom avec possessif]
  const FR_ACTIONS = [
    ['contrôlée?s?', 'au contrôle', 'son contrôle'],
    ['fouillée?s?', 'à la fouille', 'sa fouille'],
    ['(?:interpellée?s?|arrêtée?s?)', 'à l’interpellation', 'son interpellation'],
    ['(?:auditionnée?s?|entendue?s?)', 'à l’audition', 'son audition'],
    ['menottée?s?', 'au menottage', 'son menottage'],
    ['identifiée?s?', 'à l’identification', 'son identification'],
    ['saisie?s?', 'à la saisie', 'sa saisie'],
    ['(?:transportée?s?|conduite?s?)', 'au transport', 'son transport'],
    ['placée?s? en garde à vue', 'au placement en garde à vue', 'son placement en garde à vue'],
    ['(?:relâchée?s?|libérée?s?)', 'à la remise en liberté', 'sa remise en liberté']
  ];
  const FR_IMPARFAIT = {
    suis: 'était',
    étais: 'était',
    ai: 'avait',
    avais: 'avait',
    peux: 'pouvait',
    pouvais: 'pouvait',
    vais: 'allait',
    allais: 'allait',
    sais: 'savait',
    savais: 'savait',
    dois: 'devait',
    devais: 'devait',
    veux: 'voulait',
    voulais: 'voulait',
    fais: 'faisait',
    faisais: 'faisait',
    connais: 'connaissait',
    viens: 'venait',
    sors: 'sortait',
    dors: 'dormait',
    bois: 'buvait',
    vois: 'voyait',
    crois: 'croyait',
    prends: 'prenait',
    mets: 'mettait',
    dis: 'disait',
    lis: 'lisait',
    écris: 'écrivait',
    finis: 'finissait'
  };
  const imparfait = (v) =>
    FR_IMPARFAIT[v] ||
    (/^\p{Ll}{2,}e$/u.test(v)
      ? /ge$/u.test(v)
        ? v.slice(0, -1) + 'eait'
        : /ce$/u.test(v)
          ? v.slice(0, -2) + 'çait'
          : v.slice(0, -1) + 'ait'
      : null);
  const FR_RX =
    /(?<![\p{L}])(a déclaré|a dit|a indiqué|a expliqué|a affirmé|a précisé|a répondu)\s*:\s*[«"“]\s*(?:[Jj]e\s+|[Jj]['’])(?:(n['’]|ne\s+))?(?:(m['’]|me\s+))?(\p{L}+)(?:\s+([^.!?«»"“”\n]*?))?\s*[.!?]\s*[»"”]?/gu;
  function discoursIndirect(source, add) {
    for (const m of source.matchAll(FR_RX)) {
      const before = source.slice(Math.max(0, m.index - 40), m.index);
      const female = /(?<![\p{L}])(?:elle|la|madame|mme)\s+(?:\p{L}+\s+){0,3}$/iu.test(before);
      const pron = female ? 'elle' : 'il';
      const v = imparfait(m[4].toLowerCase());
      if (!v) {
        add(m, 'Discours indirect : reformulez « qu’il… » à l’imparfait ou au plus-que-parfait.', [], true);
        continue;
      }
      const rest = (m[5] || '')
        .replace(/(?<![\p{L}])moi(?![\p{L}])/gu, female ? 'elle' : 'lui')
        .replace(/(?<![\p{L}])mon(?![\p{L}])/gu, 'son')
        .replace(/(?<![\p{L}])ma(?![\p{L}])/gu, 'sa')
        .replace(/(?<![\p{L}])mes(?![\p{L}])/gu, 'ses')
        .replace(/(?<![\p{L}])que je(?![\p{L}])/gu, 'qu’' + pron)
        .replace(/(?<![\p{L}])je(?![\p{L}])/gu, pron);
      const vowel = (t) => /^[aeiouyéèêâîôûh]/iu.test(t);
      const refl = m[3] ? (vowel(v) ? 's’' : 'se ') : '';
      const neg = m[2] ? (vowel(refl || v) ? 'n’' : 'ne ') : '';
      const verbDecl = m[1] === 'a dit' ? 'a déclaré' : m[1];
      const out = verbDecl + ' qu’' + pron + ' ' + neg + refl + v + (rest ? ' ' + rest : '') + '.';
      add(m, 'Discours indirect, comme d’usage dans un rapport destiné à la justice.', [out], true);
    }
  }
  const frOf = (o) =>
    /^l[’']/u.test(o)
      ? 'de ' + o.replace("'", '’')
      : /^le /u.test(o)
        ? 'du ' + o.slice(3)
        : /^les /u.test(o)
          ? 'des ' + o.slice(4)
          : 'de ' + o;

  // ---------- vorkompiliert ----------
  const compile = (list) => list.map(([w, sug, noun]) => [rx(NL + '(?:' + w + ')' + NR, 'giu'), sug, noun]);
  const C = {
    deWords: compile(DE_WORDS),
    deSpeech: compile(DE_SPEECH),
    deLinks: compile(DE_LINKS),
    frWords: compile(FR_WORDS),
    deVague: rx(NL + '(?:' + DE_VAGUE + ')' + NR),
    frVague: rx(NL + '(?:' + FR_VAGUE + ')' + NR),
    dePrefix: rx(NL + '(raus(?!ch)|rum(?![äpmb])|runter|rüber|rauf)(\\p{Ll}{3,})'),
    deWe: DE_ACTIONS.map(([pl, sg, part, out]) => [
      rx(S + '(?:Wir ' + pl + '|Ich ' + sg + ') ' + DE_OBJ + (part ? ' (?:' + part + ')' : '') + '(?=[.,;])'),
      rx(
        S +
          '(\\p{Lu}\\p{L}+) (?:' +
          pl +
          ' wir|' +
          sg +
          ' ich) ' +
          DE_OBJ +
          (part ? ' (?:' + part + ')' : '') +
          '(?=[.,;])'
      ),
      out
    ]),
    frActs: FR_ACTIONS.map(([verb, art, poss]) => [
      rx(
        NL +
          "(?:[Oo]n a|[Nn]ous avons|[Jj]['’]ai) " +
          verb +
          " (l[’']\\p{L}+|(?:le|la|les|son|sa|ses) \\p{L}+(?: \\p{L}+)?)(?=[.,;])"
      ),
      rx(NL + "(?:[Oo]n l[’']a|[Nn]ous l[’']avons|[Jj]e l[’']ai) " + verb + '(?=[.,;])'),
      art,
      poss
    ])
  };

  function amtsHints(source, lang) {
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
    const atStart = (m) => startRx.test(source.slice(0, m.index));
    // Groß-/Kleinschreibung des Vorschlags an die Fundstelle anpassen
    const fit = (m, list, nounLike) => {
      const cap = /^\p{Lu}/u.test(m[0]);
      return list.map((s) => (nounLike ? s : cap && atStart(m) ? upper(s) : cap ? s : lower(s)));
    };
    const caseAt = (m, s) => (atStart(m) ? upper(s) : lower(s));
    // ganz in Großbuchstaben (Namen, Firmen) wird nie markiert
    const shout = (t) => t.length > 1 && t === t.toUpperCase() && /\p{Lu}/u.test(t);
    const words = (list, message) => {
      for (const [re, sug, noun] of list)
        for (const m of source.matchAll(re))
          if (!shout(m[0]) && (noun || !/^\p{Lu}/u.test(m[0]) || atStart(m))) add(m, message, fit(m, sug, noun));
    };
    if (lang === 'de') {
      words(C.deWords, 'Umgangssprachlich. Förmlichere Wortwahl für den Bericht:');
      words(C.deSpeech, 'Förmlichere Redewiedergabe:');
      words(C.deLinks, 'Förmlicherer Übergang im Amtsstil:');
      for (const m of source.matchAll(C.dePrefix)) {
        const long = {
          raus: ['heraus', 'hinaus'],
          rum: ['herum'],
          runter: ['herunter', 'hinunter'],
          rüber: ['herüber', 'hinüber'],
          rauf: ['herauf', 'hinauf']
        };
        add(
          m,
          'Umgangssprachliche Kurzform.',
          long[m[1]].map((p) => p + m[2])
        );
      }
      for (const [a, b, out] of C.deWe) {
        for (const m of source.matchAll(a))
          add(
            m,
            'Nominalstil / Passiv, wie in Berichten üblich:',
            nominative(m[1]).map(([n, pl]) => upper(n) + ' ' + (pl ? plural(out) : out))
          );
        for (const m of source.matchAll(b)) {
          if (/^(?:Wir|Ich|Als|Wenn|Weil|Da|Nachdem)$/u.test(m[1])) continue;
          add(
            m,
            'Nominalstil / Passiv, wie in Berichten üblich:',
            nominative(m[2]).map(([n, pl]) => {
              const verb = pl ? plural(out) : out;
              return m[1] + ' ' + verb.split(' ')[0] + ' ' + n + ' ' + verb.split(' ').slice(1).join(' ');
            })
          );
        }
      }
      const phrase = (re, list, message = 'Amtsstil:') => {
        for (const m of source.matchAll(re)) add(m, message, typeof list === 'function' ? list(m) : list);
      };
      phrase(rx(S + 'Wir fuhren (?:hin|dorthin|zum Einsatzort|vor Ort|dahin|zum Ereignisort)(?=[.,;])'), [
        'Die Patrouille begab sich vor Ort',
        'Es erfolgte die Fahrt zum Einsatzort'
      ]);
      phrase(rx(NL + 'fuhren wir (?:hin|dorthin|zum Einsatzort|vor Ort|dahin)' + NR), [
        'begab sich die Patrouille vor Ort'
      ]);
      phrase(rx(S + 'Wir begaben uns'), ['Die Patrouille begab sich']);
      phrase(
        rx(
          S + 'Wir (?:trafen ((?:[^.!?\\n]|\\.(?=\\d)){0,40}?) ein|kamen ((?:[^.!?\\n]|\\.(?=\\d)){0,40}?) an)(?=[.,;])'
        ),
        (m) => ['Die Patrouille traf ' + (m[1] || m[2]) + ' ein']
      );
      phrase(rx(S + '(?:Als wir (?:vor Ort |am Einsatzort |dort )?(?:ankamen|eintrafen)|Bei unserem Eintreffen),?'), [
        'Beim Eintreffen der Patrouille'
      ]);
      phrase(rx(S + 'Wir (?:stellten fest|haben festgestellt), dass'), [
        'Es wurde festgestellt, dass',
        'Festgestellt wurde, dass'
      ]);
      phrase(rx(S + 'Wir konnten feststellen, dass'), ['Es konnte festgestellt werden, dass']);
      phrase(rx(S + 'Wir (?:sahen|beobachteten), dass'), ['Es wurde beobachtet, dass']);
      phrase(rx(S + 'Wir bemerkten, dass'), ['Es wurde wahrgenommen, dass']);
      phrase(rx(S + 'Wir erfuhren, dass'), ['Es wurde in Erfahrung gebracht, dass']);
      phrase(
        rx(S + 'Wir sprachen mit ((?:\\p{L}+\\s?){1,5}?)(?=[.,;])'),
        (m) => ['Mit ' + m[1].trim() + ' wurde ein Gespräch geführt'],
        'Nominalstil:'
      );
      const DAT = { den: 'dem', die: 'der', das: 'dem', ihn: 'ihm', sie: 'ihr', einen: 'einem', eine: 'einer' };
      phrase(
        rx(S + 'Wir riefen ((?:\\p{L}+\\s?){1,5}?) an(?=[.,;])'),
        (m) => [
          'Mit ' + m[1].trim().replace(/^(\p{L}+)/u, (a) => DAT[a] || a) + ' wurde telefonisch Kontakt aufgenommen'
        ],
        'Nominalstil:'
      );
      phrase(
        rx(S + 'Wir (sagten|erklärten|teilten) (ihm|ihr|ihnen)(?: mit)?(?=[,.;])'),
        (m) => [upper(m[3] || m[2]) + ' wurde ' + (m[1] === 'erklärten' ? 'erläutert' : 'mitgeteilt')],
        'Nominalstil / Passiv:'
      );
      phrase(
        rx(S + 'Wir machten (?:mit (ihm|ihr) )?(einen|eine|ein) (\\p{Lu}\\p{L}+)(?=[.,;])'),
        (m) => [
          (m[1]
            ? 'Mit ' + m[1] + ' wurde ' + m[2].replace(/^einen$/u, 'ein') + ' ' + m[3]
            : upper(m[2]).replace(/^Einen$/u, 'Ein') + ' ' + m[3] + ' wurde') + ' durchgeführt'
        ],
        'Nominalstil / Passiv:'
      );
      phrase(rx(S + '(Er|Sie) roch (stark |deutlich )?nach Alkohol'), (m) => [
        'Bei ' +
          (m[1] === 'Er' ? 'ihm' : 'ihr') +
          ' wurde ' +
          (m[2] ? m[2].trim() + 'er ' : '') +
          'Alkoholgeruch wahrgenommen'
      ]);
      phrase(rx(S + '(Er|Sie) hatte eine Fahne'), (m) => [
        'Bei ' + (m[1] === 'Er' ? 'ihm' : 'ihr') + ' wurde Atemalkoholgeruch wahrgenommen'
      ]);
      phrase(rx(NL + 'machte(n)? (die|das|den) (Tür|Fenster|Kofferraum|Tasche|Haustür|Wohnungstür) auf' + NR), (m) => [
        'öffnete' + (m[1] ? 'n' : '') + ' ' + m[2] + ' ' + m[3]
      ]);
      phrase(rx(NL + 'machte(n)? (die|das|den) (Tür|Fenster|Kofferraum|Tasche|Haustür|Wohnungstür) zu' + NR), (m) => [
        'schloss' + (m[1] ? 'en' : '') + ' ' + m[2] + ' ' + m[3]
      ]);
      for (const m of source.matchAll(C.deVague))
        add(m, 'Umgangssprachlich oder unbestimmt. Bitte konkret beschreiben oder streichen.', []);
      konjunktiv(source, add);
    } else {
      words(C.frWords, 'Registre familier ou peu soutenu. Formulation administrative :');
      for (const [full, pron, art, poss] of C.frActs) {
        for (const m of source.matchAll(full))
          add(m, 'Style administratif (forme nominale) :', [caseAt(m, 'il a été procédé ' + art + ' ' + frOf(m[1]))]);
        for (const m of source.matchAll(pron))
          add(m, 'Style administratif (forme nominale) :', [caseAt(m, 'il a été procédé à ' + poss)]);
      }
      const phrase = (re, list, message = 'Style administratif :') => {
        for (const m of source.matchAll(re))
          add(
            m,
            message,
            (typeof list === 'function' ? list(m) : list).map((s) => caseAt(m, s))
          );
      };
      phrase(
        rx(
          NL +
            '(?:[Oo]n (?:est|était)|[Nn]ous (?:sommes|étions)) (?:allée?s?|partie?s?|venue?s?) (?:sur place|sur les lieux|là-bas)' +
            NR
        ),
        ['la patrouille s’est rendue sur les lieux']
      );
      phrase(rx(NL + '(?:[Oo]n est|[Nn]ous sommes) arrivée?s? (?:sur place|sur les lieux)' + NR), [
        'la patrouille est arrivée sur les lieux',
        'à l’arrivée de la patrouille sur les lieux'
      ]);
      phrase(rx(NL + '(?:[Oo]n a|[Nn]ous avons) (?:constaté|vu|remarqué|observé) que' + NR), [
        'il a été constaté que',
        'il a été observé que'
      ]);
      phrase(rx(NL + '(?:[Oo]n lui a|[Nn]ous lui avons) (dit|expliqué|signalé|demandé) (que|de)' + NR), (m) => [
        'il lui a été ' +
          { dit: 'signifié', expliqué: 'expliqué', signalé: 'signalé', demandé: 'demandé' }[m[1]] +
          ' ' +
          m[2]
      ]);
      phrase(rx(NL + '(?:[Oo]n a|[Nn]ous avons) fait (un|une) (\\p{L}+)' + NR), (m) => [
        'il a été procédé à ' + m[1] + ' ' + m[2]
      ]);
      phrase(rx(NL + '(?:[Oo]n a|[Nn]ous avons) (?:appelé|prévenu|avisé) (le|la|les|l’) ?(\\p{L}+)' + NR), (m) => [
        'avis a été donné ' + { le: 'au ', la: 'à la ', les: 'aux ', 'l’': 'à l’' }[m[1]] + m[2]
      ]);
      phrase(rx(NL + "(Il|Elle) sentait (fortement )?l[’']alcool" + NR), (m) => [
        'une ' + (m[2] ? 'forte ' : '') + 'odeur d’alcool émanait de sa personne',
        'son haleine sentait ' + (m[2] ? 'fortement ' : '') + 'l’alcool'
      ]);
      for (const m of source.matchAll(C.frVague))
        add(m, 'Terme familier ou vague : décrivez précisément ou supprimez.', []);
      for (const m of source.matchAll(/(?<![\p{L}’'])[Oo]n (?=\p{L})/gu))
        add(m, '« On » est familier dans un rapport : préférez « nous » ou une tournure passive.', []);
      discoursIndirect(source, add);
    }
    // Vorrang: indirekte Rede vor Einzelwörtern, sonst die längere Fundstelle
    const over = (a, b) => a !== b && a.start < b.end && b.start < a.end;
    return hits.filter(
      (h) =>
        !hits.some(
          (o) =>
            over(o, h) &&
            ((o.allowQuote && !h.allowQuote) ||
              (o.allowQuote === h.allowQuote &&
                (o.end - o.start > h.end - h.start || (o.end - o.start === h.end - h.start && o.start < h.start))))
        )
    );
  }
  const api = { amtsHints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PRAmts = api;
})(typeof self !== 'undefined' ? self : globalThis);
