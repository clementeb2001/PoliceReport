'use strict';
// Schutzprüfungen ohne DOM für KI-Vorschläge und Korrekturen: Zitate, Wörter in Grossbuchstaben
// und Tatsachen (Zahlen, Verneinungen, Namen, Orte, Handlungen) dürfen sich nicht verändern.
(function (root) {
  // Unicode names, including compounds such as D’ANGELO and AUTO-SERVICE.
  const wordPattern = /[\p{L}\p{M}\d]+(?:[-‐‑'’&][\p{L}\p{M}\d]+)*/gu;
  function uppercaseWords(text) {
    return Array.from(text.matchAll(wordPattern)).filter(([s]) => /\p{Lu}/u.test(s) && !/\p{Ll}/u.test(s));
  }
  function keepCase(original, proposal) {
    const words = uppercaseWords(original);
    if (!words.length) return proposal;
    const forms = new Map(words.map(([s]) => [s.toLowerCase(), s]));
    const all = original.match(wordPattern) || [];
    return proposal.replace(wordPattern, (s) => {
      const key = s.toLowerCase(),
        fixed = forms.get(key);
      if (!fixed || all.some((t) => t !== fixed && t.toLowerCase() === key)) return s;
      return fixed;
    });
  }
  function quoteSpans(source) {
    const ranges = [];
    for (const q of source.matchAll(/„[^“]*?(?:“|$)|«[^»]*?(?:»|$)|“[^”]*?(?:”|$)|"[^"]*(?:"|$)|»[^«]*(?:«|$)/gu))
      ranges.push([q.index, q.index + q[0].length]);
    return ranges;
  }
  function anchors(text, names) {
    const fixed =
      text.match(
        /\d+(?:[.,:/-]\d+)*|\{\{[^{}]+\}\}|(?<!\p{L})(?:nicht|nie|kein(?:e|en|em|er|es)?|ohne|weder|unbekannt|vermutlich|möglicherweise|angeblich|laut|pas|jamais|sans|aucun[e]?|ni|peut-être|selon|aurait|auraient)(?!\p{L})/giu
      ) || [];
    for (const [a, b] of quoteSpans(text)) fixed.push(text.slice(a, b));
    for (const name of names) {
      for (const token of name.trim().split(/\s+/).filter(Boolean)) {
        for (let i = 1; i < text.split(token).length; i++) fixed.push(token);
      }
    }
    return JSON.stringify(fixed.sort());
  }
  // true if a proposal may have changed facts: numbers, negations, quotes, names, places, actions
  function changedFacts(before, after, { lang, names = [], place = '' }) {
    if (anchors(before, names) !== anchors(after, names)) return true;
    const numbers = (s) => JSON.stringify(s.match(/\d+(?:[.,:/-]\d+)*/g) || []);
    if (numbers(before) !== numbers(after)) return true;
    const terms =
      lang === 'fr'
        ? [
            /\bappel\p{L}*/iu,
            /\b(?:joindre|joint|contact\p{L}*|répond\p{L}*)/iu,
            /\b(?:gare|gares)\b/iu,
            /\barriv\p{L}*/iu,
            /\barrêt\p{L}*/iu,
            /\binterpell\p{L}*/iu,
            /\bquitt\p{L}*/iu,
            /\btémoin\p{L}*/iu,
            /\bvictime\p{L}*/iu,
            /\b(?:suspect|suspects|suspecte|suspectes)\b/iu,
            /\bbless\p{L}*/iu,
            /\bpolice\b/iu,
            /\bdomicile\b/iu,
            /\bhôpital\b/iu,
            /\bvéhicule\p{L}*/iu,
            /\bcommissariat\b/iu
          ]
        : [
            /\b(?:rief|riefen|anruf\p{L}*|angerufen|telefoniert)\b/iu,
            /\b(?:kontakt\p{L}*|erreicht|gespräch\p{L}*|abgenommen)\b/iu,
            /\bbahnhof\p{L}*/iu,
            /\b(?:ankunft|angekommen|eintrafen|eintraf|eingetroffen|ankam|ankamen)\b/iu,
            /\b(?:festgenomm\p{L}*|festnahm\p{L}*)/iu,
            /\bverhaft\p{L}*/iu,
            /\bzeug\p{L}*/iu,
            /\bgeschädigt\p{L}*/iu,
            /\bopfer\p{L}*/iu,
            /\bverletzt\p{L}*/iu,
            /\bpolizei\b/iu,
            /\bwohnung\b/iu,
            /\bkrankenhaus\b/iu,
            /\bfahrzeug\p{L}*/iu,
            /\bbeschuldigt\p{L}*/iu
          ];
    if (terms.some((re) => re.test(before) !== re.test(after))) return true;
    place = place.toLowerCase();
    return !!place && before.toLowerCase().includes(place) !== after.toLowerCase().includes(place);
  }
  const api = { wordPattern, uppercaseWords, keepCase, quoteSpans, changedFacts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PRGuard = api;
})(typeof self !== 'undefined' ? self : globalThis);
