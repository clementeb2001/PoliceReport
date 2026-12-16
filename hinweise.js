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
      rule(/\bzum jetzigen Zeitpunkt\b/giu, 'Kürzer formulieren, falls der Zeitbezug gleich bleibt.', 'style', (m) => [
        m[0][0] === 'Z' ? 'Jetzt' : 'jetzt'
      ]);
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
      rule(/\bdans le but de\b/giu, 'Formulation plus concise si le sens reste inchangé.', 'style', (m) => [
        m[0][0] === 'D' ? 'Pour' : 'pour'
      ]);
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
    const concise = (rx, word) =>
      rule(
        rx,
        T(
          'Kürzere Formulierung. Bitte den Sinn im Satz prüfen.',
          'Formulation plus concise. Vérifiez le sens dans la phrase.'
        ),
        'style',
        (m) => [m[0][0] === m[0][0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word]
      );
    if (lang === 'de') {
      concise(/\bzum gegenwärtigen Zeitpunkt\b/giu, 'jetzt');
      concise(/\bunter Zuhilfenahme von\b/giu, 'mit');
      concise(/\bim Anschluss daran\b/giu, 'danach');
      concise(/\bin der Zeit von\b/giu, 'von');
      concise(/\baus diesem Grund\b/giu, 'deshalb');
      concise(/\baufgrund der Tatsache, dass\b/giu, 'weil');
      concise(/\bzum Zwecke der\b/giu, 'zur');
      rule(
        /\b(?:gab an|erklärte|bestätigte|berichtete|sagte) dass\b/giu,
        'Vor dem Nebensatz mit „dass“ steht ein Komma.',
        'grammar',
        (m) => [m[0].replace(/ dass$/i, ', dass')]
      );
      rule(
        /\b(?:man konnte feststellen|es wurde festgestellt|es wurde mitgeteilt)\b/giu,
        'Wer hat das beobachtet oder mitgeteilt? Wenn bekannt, die Quelle nennen.'
      );
      rule(
        /\b(?:ca\.|circa|etwa|ungefähr) (?:ca\.|circa|etwa|ungefähr|rund) /giu,
        'Eine Näherungsangabe genügt.',
        'style',
        (m) => [m[0].split(' ')[0] + ' ']
      );
    } else {
      concise(/\bà l’heure actuelle\b/giu, 'actuellement');
      concise(/(?<!\p{L})à l['’]heure actuelle\b/giu, 'actuellement');
      concise(/\ben raison du fait que\b/giu, 'parce que');
      concise(/\bdans le cadre de la\b/giu, 'lors de la');
      concise(/\bpar la suite\b/giu, 'ensuite');
      concise(/\bau moyen de\b/giu, 'avec');
      rule(
        /\b(?:il a été constaté|il nous a été signalé|il a été rapporté)(?!\p{L})/giu,
        'Qui a constaté ou signalé ces faits ? Précisez la source si elle est connue.'
      );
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

    return hits.filter((h) => h.kind !== 'length' || h.original.trim().split(/\s+/).length > 32);
  }

  const api = { reportHints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PRHints = api;
})(typeof self !== 'undefined' ? self : globalThis);
