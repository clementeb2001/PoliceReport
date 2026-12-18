'use strict';
// Schreibhinweise ohne DOM: Grammatik, Stil und Daten (Uhrzeiten, Daten, offene Felder).
// Nur Hinweise; der Text wird nie selbständig geändert.
(function (root) {
  // Contextual guidance is advisory. Never silently rewrite reported speech.
  function reportHints(source, lang) {
    const T = (de, fr) => (lang === 'de' ? de : fr);
    const hits = [];
    function rule(rx, message, kind = 'style', options = () => []) {
      for (const m of source.matchAll(rx)) {
        const original = m[0],
          start = m.index;
        hits.push({ original, start, end: start + original.length, message, kind, suggestions: options(m) });
      }
    }
    const agree = T('Subjekt und Verb prüfen.', 'Vérifiez l’accord du sujet et du verbe.');
    if (lang === 'de') {
      const verbs = {
        haben: 'hat',
        sind: 'ist',
        waren: 'war',
        wurden: 'wurde',
        hat: 'haben',
        ist: 'sind',
        war: 'waren',
        wurde: 'wurden'
      };
      const fix = (m) => [m[1] + ' ' + verbs[m[2].toLowerCase()]];
      rule(
        /\b((?:der|ein) (?:Zeuge|Fahrer|Beamte|Beschuldigte|Mann)|(?:die|eine) (?:Zeugin|Fahrerin|Beamtin|Beschuldigte|Frau|Person)|das (?:Fahrzeug|Opfer)) (haben|sind|waren|wurden)\b/giu,
        agree,
        'grammar',
        fix
      );
      rule(
        /\b(die (?:Zeugen|Zeuginnen|Personen|Fahrzeuge|Beamten|Beschuldigten)) (hat|ist|war|wurde)\b/giu,
        agree,
        'grammar',
        fix
      );
      rule(
        /\b(?:offensichtlich|eindeutig|zweifellos|angeblich)\b/giu,
        'Worauf stützt sich diese Einschätzung? Eigene Beobachtung und fremde Aussage getrennt wiedergeben.'
      );
      rule(
        /\b(?:gestern|heute|vorhin|später|kurz darauf)\b/giu,
        'Ist der Zeitpunkt später noch eindeutig? Wenn bekannt, Datum oder Uhrzeit ergänzen.'
      );
      rule(
        /\b(?:sehr schnell|aggressiv|verdächtig|betrunken)\b/giu,
        'Welche konkreten Beobachtungen stützen die Beschreibung? Keine Messwerte ergänzen, die nicht vorliegen.'
      );
    } else {
      const fix = (m) => [m[1] + ' ' + { a: 'ont', est: 'sont', ont: 'a', sont: 'est' }[m[2].toLowerCase()]];
      rule(
        /\b((?:les|des) (?:témoins|victimes|personnes|agents|véhicules|conducteurs)) (a|est)\b/giu,
        agree,
        'grammar',
        fix
      );
      rule(
        /\b((?:le|un) (?:témoin|conducteur|véhicule)|(?:la|une) (?:personne|victime|conductrice)) (ont|sont)\b/giu,
        agree,
        'grammar',
        fix
      );
      rule(
        /\b(?:manifestement|visiblement|évidemment|apparemment)\b/giu,
        'Précisez la source et distinguez les constatations des déclarations.'
      );
      rule(
        /\b(?:hier|aujourd’hui|aujourd'hui|plus tard|peu après)\b/giu,
        'La date ou l’heure est-elle connue ? Précisez-la si possible.'
      );
      rule(
        /\b(?:très vite|agressif|agressive|suspecte|ivre)\b/giu,
        'Quels faits observés justifient cette description ? Ne supposez aucune mesure.'
      );
    }
    rule(
      /(?<!\d)(?:2[4-9]|[3-9]\d):[0-5]\d\b|\b\d{1,2}:[6-9]\d\b/g,
      T('Uhrzeit anhand der Quelle prüfen.', 'Vérifiez l’heure dans la source.'),
      'facts'
    );
    for (const m of source.matchAll(/\b(\d\d)([./])(\d\d)\2(\d{4})\b/g)) {
      const date = new Date(Date.UTC(+m[4], m[3] - 1, +m[1]));
      if (date.getUTCDate() !== +m[1] || date.getUTCMonth() + 1 !== +m[3])
        hits.push({
          start: m.index,
          end: m.index + m[0].length,
          original: m[0],
          message: T('Ungültiges Datum. Quelle prüfen.', 'Date invalide. Vérifiez la source.'),
          kind: 'facts',
          suggestions: []
        });
    }
    rule(
      /[^.!?\n]+(?=[.!?\n]|$)/gu,
      T(
        'Langer Satz. Lassen sich die einzelnen Vorgänge trennen?',
        'Phrase longue. Pouvez-vous séparer les événements ?'
      ),
      'length'
    );

    const seenLines = new Set();
    for (const m of source.matchAll(/[^\n]+/g)) {
      const line = m[0].trim();
      if (line.length < 35) continue;
      if (seenLines.has(line))
        hits.push({
          start: m.index,
          end: m.index + m[0].length,
          original: m[0],
          message: T(
            'Dieser Absatz kommt bereits vor. Ist die Wiederholung beabsichtigt?',
            'Ce paragraphe figure déjà dans le rapport. Est-ce volontaire ?'
          ),
          kind: 'style',
          suggestions: []
        });
      seenLines.add(line);
    }
    if (lang === 'de') {
      rule(
        /\b(?:gab an|erklärte|bestätigte|berichtete|sagte) dass\b/giu,
        'Vor dem Nebensatz mit „dass“ steht ein Komma.',
        'grammar',
        (m) => [m[0].replace(/ dass$/i, ', dass')]
      );
      rule(
        /\b(?:ca\.|circa|etwa|ungefähr) (?:ca\.|circa|etwa|ungefähr|rund) /giu,
        'Eine Näherungsangabe genügt.',
        'style',
        (m) => [m[0].split(' ')[0] + ' ']
      );
    } else {
      rule(
        /\b(?:la victime|la personne|la conductrice) a été (?:entendu|interpellé|informé|transporté)(?!\p{L})/giu,
        'Vérifiez l’accord du participe passé au féminin.',
        'grammar',
        (m) => [m[0] + 'e']
      );
    }
    rule(
      /\{\{[^{}\n]+\}\}/gu,
      T(
        'Offenes Vorlagenfeld. Mit Tab zur nächsten Lücke springen.',
        'Champ du modèle à compléter. Tab passe au champ suivant.'
      ),
      'facts'
    );
    rule(
      /\b(?:[01]?\d|2[0-3])(?:h|:)[6-9]\d\b/gu,
      T('Minuten müssen zwischen 00 und 59 liegen.', 'Les minutes doivent être comprises entre 00 et 59.'),
      'facts'
    );
    rule(
      /(?<!\p{L})(\p{L}{3,})(?:[ \t]+\1)(?!\p{L})/giu,
      T('Unbeabsichtigte Wiederholung?', 'Répétition involontaire ?'),
      'grammar',
      (m) => [m[1]]
    );


    // Advisory completeness checks: no required fields, no automatic edits.
    // Keyword matches cover the current document only, not the underlying facts.
    const guard = typeof module !== 'undefined' && module.exports ? require('./schutz.js') : root.PRGuard;
    const quotes = guard ? guard.quoteSpans(source) : [];
    const unquoted = source.split('');
    for (const [start, end] of quotes)
      for (let i = start; i < end; i++) if (unquoted[i] !== '\n') unquoted[i] = ' ';
    const body = unquoted.join('').replace(/\{\{[^{}\n]+\}\}/gu, (m) => ' '.repeat(m.length));
    function completeness(trigger, detail, message) {
      const seen = new Set();
      const anchors = [...body.matchAll(trigger)];
      for (const [i, m] of anchors.entries()) {
        const pos = m.index;
        const prior = anchors[i-1], next = anchors[i+1];
        const from = Math.max(body.lastIndexOf('\n', pos) + 1, pos - 450,
          prior ? prior.index + prior[0].length : 0);
        const fragment = body.slice(from, pos);
        const start = from + Math.max(fragment.lastIndexOf('. '), fragment.lastIndexOf('! '), fragment.lastIndexOf('? ')) + 1;
        const end = Math.min(next?.index ?? body.length, pos + 500);
        const contextAfter = body.slice(pos, end).split(/\n\s*\n/u)[0].split(/\n/).slice(0,2).join('\n');
        const section = body.slice(start, pos) + contextAfter;
        if (detail.test(section)) continue;
        const key = m[0].toLowerCase() + '|' + section.trim().split(/[.!?\n]/)[0].trim();
        if (seen.has(key)) continue;
        const before = body.slice(Math.max(0, m.index - 90), m.index);
        const after = body.slice(m.index + m[0].length, m.index + m[0].length + 45);
        const context = (before.split(/[.!?\n;]/).pop() || '') + m[0] + (after.split(/[.!?\n;]/)[0] || '');
        // Avoid obvious negated, planned or hypothetical measures. Ambiguity is
        // still possible; a hint is never evidence that a measure occurred.
        if (lang === 'de'
          ? /\b(?:nicht(?! nur)|niemals|kein(?:e[nmrs]?)?|weder|gegebenenfalls|würde[n]?|soll(?:te[n]?)?)\b/iu.test(context)
          : /\b(?:nullement|aucun(?:e|es|s)?|jamais|pas|sans|éventuellement|pourrait|devrait)\b/iu.test(context)) continue;
        seen.add(key);
        hits.push({
          original: source.slice(m.index, m.index + m[0].length),
          start: m.index,
          end: m.index + m[0].length,
          message,
          kind: 'facts',
          advisory: true,
          suggestions: []
        });
        if (seen.size >= 12) break;
      }
    }
    if (lang === 'de') {
      completeness(
        /\b(?:beschlagnahmt(?:e[nrms]?)?|sichergestellt(?:e[nrms]?)?)\b/giu,
        /(?<!\p{L})(?:Asservat(?:e[n]?|enkammer)?|Verbleib|verwahrt|aufbewahrt|hinterlegt|übergeben|ausgehändigt|zurückgegeben|deponiert)(?!\p{L})/iu,
        'Mögliche Lücke: Ist der Verbleib des Gegenstands angegeben, soweit bekannt?'
      );
      completeness(
        /\b(?:Diebstahl|Ladendiebstahl|entwendet(?:e[nrms]?)?|gestohlen(?:e[nrms]?)?)\b/giu,
        /(?:\d[\d., \u00a0]{0,20}(?:€|EUR\b|Euro\b)|\b(?:Warenwert|Schadenswert|Kaufpreis|Wert)\b[^.!?\n]{0,40}\b(?:unbekannt|nicht bekannt|nicht feststellbar|nicht bezifferbar|offen|nicht ermittelbar)\b)/iu,
        'Mögliche Lücke: Ist der Wert der entwendeten Gegenstände angegeben oder als unbekannt dokumentiert?'
      );
      completeness(
        /\b(?:Identität|Identitätsüberprüfung)\b[^.!?\n]{0,65}(?<!\p{L})(?:überprüft|geprüft|festgestellt)(?!\p{L})|\bIdentitätsüberprüfung\s+(?:erfolgte|durchgeführt)\b/giu,
        /\b(?:Personalausweis(?:es|e|en)?|Identitätskarte[n]?|Reisepass(?:es)?|Führerschein(?:s|es)?|Ausweis(?:es)?|Dokument(?:s|es|e|en)?|mündlich(?:e[nrms]?)?|Angaben zur Person|Personalangaben|Datenbankabfrage|nicht feststellbar|nicht möglich)\b/iu,
        'Mögliche Lücke: Ist beschrieben, wie die Identität überprüft wurde?'
      );
      completeness(
        /\b(?:Staatsanwaltschaft|Staatsanwält(?:in|e)|Staatsanwalt|Parquet)\b[^.!?\n]{0,65}\b(?:kontaktiert|informiert|verständigt|erreicht)\b/giu,
        /\b(?:Anordnung|Anweisung|verfügte|ordnete|angewiesen|entschied|Rückmeldung|Entscheidung|keine Weisung|keine Anweisung|nicht erreichbar|keine Antwort)\b/iu,
        'Mögliche Lücke: Ist eine etwaige Rückmeldung oder Entscheidung der Staatsanwaltschaft dokumentiert?'
      );
    } else {
      completeness(
        /(?<!\p{L})(?:saisi(?:e|s|es)?|confisqué(?:e|s|es)?)(?!\p{L})/giu,
        /(?<!\p{L})(?:scellé(?:e|s|es)?|dépôt|déposé(?:e|s|es)?|conservé(?:e|s|es)?|remis(?:e|es)?|restitué(?:e|s|es)?|gardé(?:e|s|es)?|destination|devenir)(?!\p{L})/iu,
        'Information à vérifier : le devenir de l’objet est-il indiqué, s’il est connu ?'
      );
      completeness(
        /(?<!\p{L})(?:vol à l[’']étalage|vol|dérobé(?:e|s|es)?|volé(?:e|s|es)?)(?!\p{L})/giu,
        /(?:\d[\d., \u00a0]{0,20}(?:€|EUR\b|euros?\b)|\b(?:valeur|montant|prix)\b[^.!?\n]{0,45}(?:inconnu(?:e)?|indéterminé(?:e)?|non (?:déterminé|chiffré|communiqué)(?:e)?))/iu,
        'Information à vérifier : la valeur des objets dérobés est-elle indiquée ou signalée comme inconnue ?'
      );
      completeness(
        /(?:vérification de l[’']identité|contrôle d[’']identité|identité[^.!?\n]{0,40}(?:vérifiée|établie))/giu,
        /(?:carte d[’']identité|passeport|permis de conduire|document d[’']identité|déclarations? verbales?|pièce d[’']identité|base de données|impossible|non établie)/iu,
        'Information à vérifier : les modalités de la vérification d’identité sont-elles précisées ?'
      );
      completeness(
        /(?:parquet|procureur(?:e)?(?: d[’']État)?)[^.!?\n]{0,65}(?:contacté(?:e)?|informé(?:e)?|avisé(?:e)?|joint(?:e)?)/giu,
        /(?:instruction|directive|ordonné|décision|réponse|demandé|autorisé|non joignable|sans réponse|aucune instruction)/iu,
        'Information à vérifier : la réponse ou les instructions éventuelles du parquet sont-elles documentées ?'
      );
    }

    // Compare explicit references only. Never infer that two unrelated prices refer to one object.
    const amounts = new Map();
    for (const m of body.matchAll(/\b(GEG\d+|objet\s+n[°º]?\s*\d+|Gegenstand\s+(?:Nr\.\s*)?\d+)\s*[:–-]?\s*(?:(?:Wert|valeur)\s*[:=]?\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:€|EUR\b|euros?\b)/giu)) {
      const key = m[1].toLowerCase().replace(/\s/g, '');
      const amount = Number(m[2].replace(',', '.'));
      if (amounts.has(key) && amounts.get(key) !== amount) {
        hits.push({ start:m.index, end:m.index+m[0].length, original:m[0], kind:'facts', advisory:true, suggestions:[],
          message:T('Unterschiedliche Beträge zum selben Gegenstand. Betrag prüfen.', 'Montants différents pour le même objet. Vérifier la valeur.') });
      } else amounts.set(key, amount);
    }
    // Only compare explicitly labelled times for the same numbered event.
    const times = new Map();
    for (const m of body.matchAll(/(?:Eintreffen|Ankunft|Arrivée|Départ|Abfahrt)\s+(?:Nr\.?\s*|n°\s*)?\d+\s*[:–-]\s*([01]?\d|2[0-3])[:h]([0-5]\d)/giu)) {
      const key = m[0].split(/[:–-]/)[0].trim().toLowerCase();
      const minute = Number(m[1])*60+Number(m[2]);
      if (times.has(key) && times.get(key)!==minute)
        hits.push({start:m.index,end:m.index+m[0].length,original:m[0],kind:'facts',advisory:true,suggestions:[],
          message:T('Abweichende Uhrzeiten für denselben Eintrag. Zeit und Tag prüfen.', 'Heures différentes pour la même entrée. Vérifier le jour et l’heure.')});
      else times.set(key,minute);
    }
    for (const m of body.matchAll(/(?:^|\n)(\d{1,3})[ \t]+(?:Gegenstände|objets)[ \t]*:[ \t]*((?:\n[ \t]*(?:[-•]|\d+[.)])[ \t]+[^\n]+)+)/giu)) {
      const count=m[2].split('\n').length-1;
      if (Number(m[1])===count) continue;
      const start=m.index+(m[0].startsWith('\n')?1:0);
      hits.push({start,end:start+m[1].length,original:m[1],kind:'facts',advisory:true,suggestions:[],
        message:T('Anzahl prüfen. Erkannte Listenpunkte: ', 'Vérifier le nombre. Éléments de liste détectés : ')+count});
    }
    const amts = typeof module !== 'undefined' && module.exports ? require('./amtsstil.js') : root.PRAmts;
    const base = hits.slice();
    if (amts)
      for (const h of amts.amtsHints(source, lang))
        if (!base.some((o) => o.kind !== 'length' && o.start < h.end && h.start < o.end)) hits.push(h);
    return hits.filter((h) => h.kind !== 'length' || h.original.trim().split(/\s+/).length > 32);
  }

  const api = { reportHints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PRHints = api;
})(typeof self !== 'undefined' ? self : globalThis);
