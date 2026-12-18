import './version.js';
import init, { LtEngine, detect_json } from './lt_wasm.js';
const hashes = {
  'lt_wasm_bg.wasm': '5bdfeaacec8fb315ba26917a2dc3e2eeb41f8bc2b4ea6028c599ee2004bf81ce',
  'de.pack.gz': '25f6618e45a0bce2686e7bd96a1e0097f0a61c6a33e838d604780cc84f8e131c',
  'fr.pack.gz': 'ec9eecaaac6855322718f68d086225d21edc8ee10e0acfde52c277bf4eb76f22'
};
const engines = new Map();
let core;
async function bytes(name) {
  const cache = await caches.open(self.PR_RELEASE.cache);
  const response = await cache.match(new URL(name, import.meta.url).href);
  if (!response?.ok)
    throw Error('Offline language files are not cached yet. Reload online and wait for the offline cache.');
  const data = await response.arrayBuffer();
  if (hashes[name]) {
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (b) =>
      b.toString(16).padStart(2, '0')
    ).join('');
    if (hash !== hashes[name]) throw Error('Language file integrity check failed');
  }
  return data;
}
async function initialize() {
  if (!core) {
    core = (async () => {
      await init({ module_or_path: await bytes('lt_wasm_bg.wasm') });
    })().catch((e) => {
      core = null;
      throw e;
    });
  }
  return core;
}
async function engine(lang) {
  if (engines.has(lang)) return engines.get(lang);
  await initialize();
  const compressed = await bytes(lang + '.pack.gz');
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const pack = new Uint8Array(await new Response(stream).arrayBuffer());
  const e = new LtEngine(
    lang === 'de' ? 'de-DE' : 'fr-FR',
    pack,
    JSON.stringify({ today: new Date().toISOString(), picky: true })
  );
  engines.set(lang, e);
  return e;
}
function byteIndex(text) {
  const result = [0];
  let b = 0,
    i = 0;
  for (const cp of text) {
    const size = new TextEncoder().encode(cp).length;
    for (let j = 0; j < size; j++) result[b + j] = i;
    b += size;
    i += cp.length;
    result[b] = i;
  }
  return result;
}
function matchText(text, base, lang, e) {
  const offsets = byteIndex(text),
    out = JSON.parse(e.check_matches_json(text)).matches;
  return out
    .map((m) => {
      const start = offsets[m.range.start],
        end = offsets[m.range.end];
      if (start === undefined || end === undefined || end < start) return null;
      return {
        start: base + start,
        end: base + end,
        original: text.slice(start, end),
        language: lang,
        category: m.category_name || m.category_id || '',
        message: m.message || m.short_message || m.description || '',
        rule: m.rule_id,
        suggestions: (m.suggestions || [])
          .map((s) => s.value)
          .filter((s) => typeof s === 'string')
          .slice(0, 8)
      };
    })
    .filter(Boolean);
}
let paragraphs = new Map();
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(() => handle(data)).catch(() => {});
};
async function handle(data) {
  if (data.type !== 'check') return;
  let { id, text, language, fallback } = data;
  try {
    await initialize();
    const next = new Map();
    const matches = [],
      counts = {},
      segments =
        language === 'auto'
          ? Array.from(text.matchAll(/[^\n]+(?:\n(?!\n)[^\n]+)*/g)).map((m) => ({
              text: m[0],
              start: m.index
            }))
          : Array.from(text.matchAll(/[^\n]+/g), (m) => ({ text: m[0], start: m.index }));
    for (const s of segments) {
      let lang = language;
      if (lang === 'auto') {
        const detected = JSON.parse(detect_json(s.text)).resolved || fallback;
        lang = detected.startsWith('fr') ? 'fr' : detected.startsWith('de') ? 'de' : fallback;
      }
      const e = await engine(lang);
      counts[lang] = e.active_rule_count();
      const key = lang + '|' + s.text;
      const list = next.get(key) || paragraphs.get(key) || matchText(s.text, 0, lang, e);
      next.set(key, list);
      for (const m of list) matches.push({ ...m, start: m.start + s.start, end: m.end + s.start });
    }
    paragraphs = next;
    matches.sort((a, b) => a.start - b.start || a.end - b.end);
    self.postMessage({ id, matches, counts });
  } catch (e) {
    self.postMessage({ id, error: String(e?.message || e) });
  }
}
