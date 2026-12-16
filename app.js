'use strict';
const $ = (id) => document.getElementById(id);
let lang = 'de',
  cacheState = 'Mode local',
  people = [],
  sections = [],
  editing = null,
  templates = [],
  favourites = new Set(),
  onlyFavourites = false,
  rawReport = '',
  reviewedText = null,
  reviewedSource = null;
translations['Assistant de rédaction']='Protokollassistent';
translations['Plus']='Mehr';
translations['Outil personnel.']='Persönliches Hilfsmittel.';
translations['Pas pour un usage de service.']='Nicht für den dienstlichen Einsatz.';
translations['Traitement dans le navigateur · Les données restent locales. Le coffre et le brouillon sont facultatifs et chiffrés.']='Verarbeitung im Browser · Daten bleiben lokal. Tresor und Entwurf sind optional und verschlüsselt.';
const tr = (t) => (lang === 'de' ? translations[t] || t : t);
const countText = (n, deOne, deMany, frOne, frMany) =>
  n + ' ' + (lang === 'de' ? (n === 1 ? deOne : deMany) : n === 1 ? frOne : frMany);
const keyFor = (l) => (l === 'fr' ? 'policereport.templates.v1' : 'policereport.templates.de.v1');
const favKey = (l) => 'policereport.favourites.' + l + '.v1';
const uid = () => crypto.randomUUID();
// Prototype-free maps: field names like {{constructor}} must never resolve to Object.prototype members.
const dict = (o) => Object.assign(Object.create(null), o);
function valid(t) {
  return (
    t &&
    typeof t.title === 'string' &&
    t.title.trim() &&
    typeof t.body === 'string' &&
    t.body.trim() &&
    t.title.length <= 100 &&
    t.body.length <= 30000
  );
}
function safeCategory(t) {
  const c = Object.hasOwn(groups, t.category)
    ? t.category
    : (t.id || '').match(/^(?:de-)?base-(\d+)$/)
      ? baseGroups[Number(t.id.match(/\d+$/)[0])] || 'general'
      : 'custom';
  return Object.hasOwn(groups, c) ? c : 'custom';
}
const staleTransportFr =
  'Le {{date}} à {{heure}}, {{personne}} a été transportée de {{départ}} à {{destination}}. Modalités : {{modalités}}.';
// ---------- user categories (names only; stored locally with the templates) ----------
const CAT_KEY = 'policereport.categories.v1';
const originalGroups = { ...groups };
const PERMANENT_CATEGORY = 'custom'; // fallback for templates without a category
function loadCategories() {
  try {
    const c = JSON.parse(localStorage.getItem(CAT_KEY));
    if (!c || typeof c !== 'object') return;
    for (const k of c.deleted || [])
      if (Object.hasOwn(originalGroups, k) && k !== PERMANENT_CATEGORY) delete groups[k];
    for (const [k, n] of Object.entries(c.renamed || {}))
      if (Object.hasOwn(groups, k) && Object.hasOwn(originalGroups, k) && typeof n === 'string' && n.trim())
        groups[k] = n.trim().slice(0, 40);
    for (const x of c.custom || [])
      if (x && /^c-[a-z0-9]{4,12}$/.test(x.id) && typeof x.name === 'string' && x.name.trim())
        groups[x.id] = x.name.trim().slice(0, 40);
  } catch {}
}
function saveCategories() {
  const renamed = {},
    custom = [],
    deleted = [];
  for (const k of Object.keys(originalGroups)) if (!Object.hasOwn(groups, k)) deleted.push(k);
  for (const [k, n] of Object.entries(groups)) {
    if (Object.hasOwn(originalGroups, k)) {
      if (n !== originalGroups[k]) renamed[k] = n;
    } else custom.push({ id: k, name: n });
  }
  try {
    localStorage.setItem(CAT_KEY, JSON.stringify({ renamed, custom, deleted }));
  } catch {}
}
loadCategories();
function openCategoryDialog() {
  let dlg = $('cat-dialog');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'cat-dialog';
    dlg.setAttribute('aria-labelledby', 'cat-title');
    document.body.append(dlg);
  }
  const T = (de, fr) => (lang === 'de' ? de : fr);
  const shown = (k) => (Object.hasOwn(originalGroups, k) && groups[k] === originalGroups[k] ? tr(groups[k]) : groups[k]);
  let note = '';
  const refresh = () => {
    if ($('category-filter').value && !Object.hasOwn(groups, $('category-filter').value))
      $('category-filter').value = '';
    fillCategories();
    renderTemplates();
    window.PRWriter?.shown?.();
    saveCategories();
  };
  const draw = () => {
    dlg.replaceChildren();
    const h = el('h2', T('Kategorien verwalten', 'Gérer les catégories'));
    h.id = 'cat-title';
    dlg.append(h);
    const list = el('div', undefined, 'cat-list');
    for (const k of Object.keys(groups)) {
      const row = el('div', undefined, 'cat-row'),
        input = el('input');
      input.value = shown(k);
      input.maxLength = 40;
      input.setAttribute('aria-label', T('Name der Kategorie', 'Nom de la catégorie') + ' ' + shown(k));
      const commit = () => {
        const v = input.value.trim();
        if (!v || v === shown(k)) {
          input.value = shown(k);
          return;
        }
        groups[k] = Object.hasOwn(originalGroups, k) && v === tr(originalGroups[k]) ? originalGroups[k] : v.slice(0, 40);
        note = T('Umbenannt: ', 'Renommée : ') + v;
        refresh();
        draw();
      };
      input.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        }
      };
      row.append(input, button(T('Umbenennen', 'Renommer'), commit, 'secondary small', T('Kategorie umbenennen', 'Renommer la catégorie') + ' ' + shown(k)));
      if (k !== PERMANENT_CATEGORY)
        row.append(
          button(T('Löschen', 'Supprimer'), () => {
            const name = shown(k);
            if (!confirm(T('«' + name + '» löschen? Die Vorlagen darin wandern nach «Eigene Vorlagen».', 'Supprimer « ' + name + ' » ? Les modèles passent dans « Personnalisé ».'))) return;
            delete groups[k];
            note = T('Gelöscht: ', 'Supprimée : ') + name;
            refresh();
            draw();
          }, 'danger small', T('Kategorie löschen', 'Supprimer la catégorie') + ' ' + shown(k))
        );
      list.append(row);
    }
    dlg.append(list);
    const add = el('div', undefined, 'cat-row'),
      inp = el('input');
    inp.placeholder = T('Neue Kategorie', 'Nouvelle catégorie');
    inp.maxLength = 40;
    inp.setAttribute('aria-label', T('Neue Kategorie', 'Nouvelle catégorie'));
    const doAdd = () => {
      const v = inp.value.trim();
      if (!v) return;
      groups['c-' + Math.random().toString(36).slice(2, 8)] = v.slice(0, 40);
      note = T('Hinzugefügt: ', 'Ajoutée : ') + v;
      refresh();
      draw();
      dlg.querySelector('.cat-add input')?.focus();
    };
    inp.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        doAdd();
      }
    };
    add.classList.add('cat-add');
    add.append(inp, button(T('Hinzufügen', 'Ajouter'), doAdd, 'small'));
    dlg.append(add);
    const status = el('p', note, 'status');
    status.setAttribute('role', 'status');
    dlg.append(status);
    dlg.append(el('p', T('Namen ändern: Text anpassen, dann «Umbenennen» (oder Enter). Gelöschte Kategorien: die Vorlagen wandern nach «Eigene Vorlagen».', 'Modifier : changer le texte puis « Renommer ».'), 'muted'));
    const foot = el('div', undefined, 'cat-row');
    if (Object.keys(originalGroups).some((k) => !Object.hasOwn(groups, k) || groups[k] !== originalGroups[k]))
      foot.append(
        button(T('Standardnamen wiederherstellen', 'Rétablir les noms standard'), () => {
          for (const k of Object.keys(originalGroups)) groups[k] = originalGroups[k];
          note = T('Standardkategorien wiederhergestellt.', 'Catégories standard rétablies.');
          refresh();
          draw();
        }, 'secondary small')
      );
    foot.append(button(T('Schliessen', 'Fermer'), () => dlg.close(), 'secondary'));
    dlg.append(foot);
  };
  draw();
  dlg.showModal();
}
function loadTemplates() {
  const sessionOnly = templates.filter((t) => t.session); // imported "for this session only": memory only, never stored
  const defaults = [...(lang === 'de' ? deDefaults : frDefaults), ...PRFeatures.smart[lang]];
  templates = defaults.map((t) => ({ ...t }));
  try {
    const saved = JSON.parse(localStorage.getItem(keyFor(lang)));
    if (Array.isArray(saved) && saved.every(valid)) {
      templates = saved.map((t) => ({
        id: typeof t.id === 'string' ? t.id : uid(),
        title: t.title,
        body: t.body,
        category: safeCategory(t),
        ...rulesOf(t)
      }));
      const migration = 'policereport.smart-v3.' + lang;
      if (!localStorage.getItem(migration)) {
        for (const t of PRFeatures.smart[lang])
          if (!templates.some((x) => x.id === t.id)) templates.push({ ...t });
        localStorage.setItem(keyFor(lang), JSON.stringify(templates));
        localStorage.setItem(migration, '1');
      }
      if (lang === 'fr' && !localStorage.getItem('policereport.fix-transport.fr')) {
        const fixed = frDefaults[8];
        for (const t of templates) if (t.id === fixed.id && t.body === staleTransportFr) t.body = fixed.body;
        localStorage.setItem(keyFor(lang), JSON.stringify(templates));
        localStorage.setItem('policereport.fix-transport.fr', '1');
      }
    }
  } catch {}
  try {
    const saved = JSON.parse(localStorage.getItem(favKey(lang)));
    favourites = new Set(Array.isArray(saved) ? saved : []);
  } catch {
    favourites = new Set();
  }
  templates = [...templates, ...sessionOnly];
}
function save() {
  try {
    localStorage.setItem(keyFor(lang), JSON.stringify(templates.filter((t) => !t.session)));
    localStorage.setItem('policereport.smart-v3.' + lang, '1');
  } catch {
    $('status').textContent = tr('Enregistrement local indisponible.');
  }
  renderTemplates();
}
function toggleFavourite(t) {
  if (favourites.has(t.id)) favourites.delete(t.id);
  else favourites.add(t.id);
  try {
    localStorage.setItem(
      favKey(lang),
      JSON.stringify([...favourites].filter((id) => !templates.some((t) => t.id === id && t.session)))
    );
  } catch {}
  renderTemplates();
}
function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function button(text, fn, cls = 'secondary', description = '') {
  const b = el('button', text, cls);
  b.type = 'button';
  b.onclick = fn;
  if (description) {
    b.title = description;
    b.setAttribute('aria-label', description);
  }
  return b;
}
function field(label, value, fn, wide = false) {
  const l = el('label', label, wide ? 'wide' : ''),
    i = el(wide ? 'textarea' : 'input');
  i.value = value || '';
  i.spellcheck = false;
  i.autocomplete = 'off';
  i.setAttribute('autocorrect', 'off');
  i.setAttribute('autocapitalize', 'off');
  i.oninput = () => fn(i.value);
  l.append(i);
  return l;
}
const K = (f) => f.toLowerCase();
// Per-template field rules: 'must' = has to be filled in by hand, 'auto' = filled from the basic data (date/time/place).
const CONTEXT_FIELDS = ['date', 'datum', 'heure', 'uhrzeit', 'lieu', 'ort'];
function cleanRules(r) {
  const out = {};
  if (r && typeof r === 'object')
    for (const [k, v] of Object.entries(r))
      if (typeof k === 'string' && k.length <= 100 && (v === 'must' || (v === 'auto' && CONTEXT_FIELDS.includes(k))))
        out[k] = v;
  return out;
}
const rulesOf = (t) => {
  const r = cleanRules(t.rules);
  return Object.keys(r).length ? { rules: r } : {};
};
// One field per name, regardless of letter case ({{Person}} and {{person}} are the same field); first spelling is the label.
function fields(body) {
  const seen = new Map();
  for (const m of body.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
    const n = m[1].trim();
    if (!seen.has(K(n))) seen.set(K(n), n);
  }
  return [...seen.values()];
}
function fillCategories() {
  for (const [id, all] of [
    ['category-filter', true],
    ['template-category', false]
  ]) {
    const sel = $(id),
      prev = sel.value;
    sel.replaceChildren();
    if (all) sel.append(new Option(tr('Toutes catégories'), ''));
    Object.entries(groups).forEach(([k, v]) => sel.append(new Option(tr(v), k)));
    sel.value = all
      ? Object.hasOwn(groups, prev)
        ? prev
        : ''
      : Object.hasOwn(groups, prev)
        ? prev
        : 'custom';
  }
  $('category-filter').setAttribute('aria-label', tr('Catégorie'));
}
const staticNodes = [];
for (const root of document.querySelectorAll('header, .workspace-intro, main, dialog, footer')) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    const k = n.nodeValue.trim();
    if (Object.hasOwn(translations, k)) staticNodes.push([n, k, n.nodeValue]);
  }
}
const switcher = button(
  'FR · Français',
  () => {
    lang = lang === 'de' ? 'fr' : 'de';
    onlyFavourites = false;
    $('search').value = '';
    $('category-filter').value = '';
    loadTemplates();
    applyLanguage();
    if (sections.length)
      $('status').textContent =
        lang === 'de'
          ? 'Vorhandene Abschnitte bleiben in ihrer ursprünglichen Sprache.'
          : 'Les passages existants conservent leur langue d’origine.';
  },
  'secondary'
);
switcher.id = 'language-switch';
$('offline').after(switcher);
function applyLanguage() {
  document.documentElement.lang = lang;
  document.title =
    'PoliceReport Studio · ' + (lang === 'de' ? 'Protokollassistent' : 'Assistant de rédaction');
  for (const [n, k, original] of staticNodes) n.nodeValue = original.replace(k, tr(k));
  $('draft-toggle').parentElement.title =
    lang === 'de' ? 'Lokaler verschlüsselter Entwurf, max. 24 Std.' : 'Brouillon local chiffré, 24 h max.';
  $('search').placeholder = tr('Rechercher un modèle…');
  $('search').setAttribute('aria-label', tr('Rechercher'));
  $('context-date').placeholder = lang === 'de' ? 'TT.MM.JJJJ' : 'JJ.MM.AAAA';
  $('context-time').title =
    lang === 'de'
      ? 'Wird nicht automatisch in Vorlagen eingesetzt (jede Handlung hat ihre eigene Uhrzeit). Mit @T im Text oder «Leere Felder ergänzen» einsetzbar.'
      : 'Non inséré automatiquement dans les modèles (chaque acte a son heure). Utilisable avec @T ou « Compléter les champs vides ».';
  $('offline').textContent = tr(cacheState);
  switcher.textContent = lang === 'de' ? 'FR · Français' : 'DE · Deutsch';
  switcher.setAttribute(
    'aria-label',
    lang === 'de' ? 'FR · Français – auf Französisch wechseln' : 'DE · Deutsch – passer en allemand'
  );
  for (const id of ['close-presets', 'close-proof', 'close-privacy'])
    $(id).setAttribute('aria-label', tr('Fermer'));
  $('cancel').setAttribute('aria-label', tr('Annuler'));
  $('status').textContent = '';
  fillCategories();
  renderPeople();
  renderTemplates();
  renderSections();
  window.updateProofReady?.();
  window.studioRefresh?.();
  window.proRefresh?.();
}
// The time of the basic data is only inserted on explicit request: every passage of a
// report (arrival, identity check, ...) happens at its own time.
function contextValue(f, explicit = false) {
  const ext=window.studioContextValue?.(f);if(typeof ext==='string'&&ext)return ext;
  const k = f.toLowerCase();
  return ['date', 'datum'].includes(k)
    ? $('context-date').value.trim()
    : ['heure', 'uhrzeit'].includes(k)
      ? explicit
        ? $('context-time').value.trim()
        : ''
      : ['lieu', 'ort'].includes(k)
        ? $('context-place').value.trim()
        : '';
}
function sectionValue(s, f) {
  if (f === '@grammaticalForm') return '';
  const ev=window.studioEntityValue?.(s,f);if(ev!==undefined)return ev;
  const k = K(f),
    p = Object.hasOwn(s.persons, k) ? people.find((x) => x.id === s.persons[k]) : null;
  const raw = (p ? p.name : Object.hasOwn(s.values, k) ? s.values[k] : '') || '';
  return window.PRChecks && !p ? PRChecks.expandTokens(raw, people) : raw;
}
function applyContext() {
  let count = 0;
  for (const s of sections)
    for (const f of fields(PRFeatures.activeBody(s))) {
      const v = contextValue(f, true);
      if (v && !sectionValue(s, f).trim()) {
        s.values[K(f)] = v;
        count++;
      }
    }
  renderSections();
  $('status').textContent = tr('Champs vides complétés : ') + count;
}
function addSection(t, opts = {}) {
  const values = dict();
  const rules = cleanRules(t.rules);
  for (const f of fields(t.body)) {
    // nothing is filled in on its own, except fields the template marks as automatic
    if (rules[K(f)] !== 'auto') continue;
    const v = contextValue(f, true);
    if (v) values[K(f)] = v;
  }
  sections.push({
    rules,
    id: uid(),
    title: t.title,
    body: t.body,
    language:lang,
    values,
    persons: dict(),
    entities:dict(),
    options: dict(),
    grammar: ''
  });
  renderSections();
  if (!opts.stay) window.studioOpenReport?.();
}
function remapReportPeople(previous, merged) {
  const remap = (text) => PRChecks.remapPersonTokens(text, previous, people, merged);
  for (const section of sections) {
    section.body = remap(section.body);
    for (const key of Object.keys(section.values)) section.values[key] = remap(section.values[key]);
  }
}
function renderPeople() {
  const box = $('people');
  box.replaceChildren();
  if (!people.length) box.append(el('div', tr('Aucune personne renseignée.'), 'empty'));
  people.forEach((p, i) => {
    const c = el('div', undefined, 'item person-item');
    c.append(
      field(tr('Personne ') + (i + 1), p.name, (v) => {
        p.name = v;
        renderPreview();
        document.querySelectorAll('select[data-person]').forEach((s) => {
          for (const o of s.options) if (o.value === p.id) o.textContent = v || tr('Personne sans nom');
        });
      }),
      button(
        tr('Supprimer'),
        () => {
          const previous = people;
          people = people.filter((x) => x !== p);
          remapReportPeople(previous);
          for (const section of sections)
            for (const [fieldName, id] of Object.entries(section.persons))
              if (id === p.id) {
                delete section.persons[fieldName];
                delete section.values[fieldName];
              }
          for(const section of sections)for(const [fieldName,ref] of Object.entries(section.entities||{}))if(ref.kind==='people'&&ref.id===p.id){delete section.entities[fieldName];delete section.values[fieldName]}
          renderPeople();
          renderSections();
        },
        'danger small'
      )
    );
    if(window.studioPeopleDetails)c.append(window.studioPeopleDetails(p));
    box.append(c);
  });
}
function renderTemplates() {
  const box = $('templates'),
    q = $('search').value.toLowerCase(),
    cat = $('category-filter').value;
  box.replaceChildren();
  $('all-templates').classList.toggle('active', !onlyFavourites);
  $('all-templates').setAttribute('aria-pressed', String(!onlyFavourites));
  $('favorites').classList.toggle('active', onlyFavourites);
  $('favorites').setAttribute('aria-pressed', String(onlyFavourites));
  const visible = templates.filter(
    (t) =>
      (!onlyFavourites || favourites.has(t.id)) &&
      (!cat || safeCategory(t) === cat) &&
      (t.title + ' ' + t.body).toLowerCase().includes(q)
  );
  $('library-count').textContent = visible.length + ' / ' + templates.length + tr(' modèles');
  if (!visible.length) box.append(el('div', tr('Aucun résultat.'), 'empty'));
  const chips = $('category-chips');
  chips.replaceChildren();
  for (const o of $('category-filter').options) {
    const chip = button(o.text, () => {
      $('category-filter').value = o.value;
      renderTemplates();
    }, 'filter' + (o.value === cat ? ' active' : ''));
    chip.setAttribute('aria-pressed', String(o.value === cat));
    chips.append(chip);
  }
  const edit = button(lang === 'de' ? '✎ Kategorien' : '✎ Catégories', openCategoryDialog, 'filter');
  chips.append(edit);
  // favourites first, everything else (and each group) alphabetical
  visible.sort(
    (a, b) =>
      Number(favourites.has(b.id)) - Number(favourites.has(a.id)) ||
      a.title.localeCompare(b.title, lang, { sensitivity: 'base', numeric: true })
  );
  visible.forEach((t) => {
    const c = el('article', undefined, 'template-item'),
      h = el('div', undefined, 'template-head'),
      tag = el(
        'span',
        tr(groups[safeCategory(t)]) + (t.session ? ' · ' + (lang === 'de' ? 'nur Sitzung' : 'session') : ''),
        'tag'
      );
    const fav = button(
      favourites.has(t.id) ? '★' : '☆',
      () => toggleFavourite(t),
      'favorite-button' + (favourites.has(t.id) ? ' active' : ''),
      tr(favourites.has(t.id) ? 'Retirer des favoris' : 'Ajouter aux favoris')
    );
    fav.setAttribute('aria-pressed', String(favourites.has(t.id)));
    const add = button('+', () => addSection(t), 'tpl-add small', tr('+ Ajouter') + ' · ' + t.title);
    const menu = el('details', undefined, 'tpl-menu'),
      summary = el('summary', '⋯');
    summary.setAttribute('aria-label', tr('Plus') + ' · ' + t.title);
    menu.append(
      summary,
      button(tr('Modifier'), () => openEditor(t), 'secondary small'),
      button(tr('Supprimer'), () => deleteTemplate(t), 'danger small')
    );
    const name = el('strong', t.title);
    name.title = t.title;
    h.append(name, fav, add, menu);
    c.append(h, tag);
    box.append(c);
  });
}
function isWide(f) {
  return /observation|beobachtung|déclaration|aussage|description|beschreibung|événement|ereignis|instructions|anweisungen|motif|grund|modalit|freitext|texte libre|mitteilung|notification|réaction|reaktion|feststellung|verlauf|hergang|vorgehen|sachverhalt|fahrzeuge|schäden|verletzungen|déroulement|faits|dommages|suite|véhicules/i.test(
    f
  );
}
function renderSections() {
  const box = $('sections');
  box.replaceChildren();
  $('report-count').textContent = countText(
    sections.length,
    'Abschnitt',
    'Abschnitte',
    'passage',
    'passages'
  );
  if (!sections.length)
    box.append(el('div', tr('Aucun passage. Ajoutez un modèle ou un texte libre.'), 'empty'));
  sections.forEach((s, i) => {
    const c = el('article', undefined, 'item section-item'),
      h = el('div', undefined, 'section-head'),
      heading = el('div'),
      acts = el('div', undefined, 'section-actions'),
      inputs = el('div', undefined, 'section-fields'),
      state = el('span', undefined, 'section-state');
    state.dataset.sectionId = s.id;
    const mixed = new Set(sections.map((x) => x.language || lang)).size > 1;
    heading.append(
      el('strong', i + 1 + '. ' + s.title + (mixed ? ' [' + (s.language || lang).toUpperCase() + ']' : ''), 'section-title'),
      el('br'),
      state
    );
    const up = button('↑', () => move(i, -1), 'secondary', tr('Déplacer vers le haut')),
      down = button('↓', () => move(i, 1), 'secondary', tr('Déplacer vers le bas'));
    up.disabled = !i;
    down.disabled = i === sections.length - 1;
    acts.append(
      up,
      down,
      button(tr('Dupliquer'), () => {
        sections.splice(i + 1, 0, {
          ...s,
          id: uid(),
          values: dict(s.values),
          persons: dict(s.persons),
          entities:dict(s.entities),
          options: dict(s.options)
        });
        renderSections();
      }),
      button(
        tr('Retirer'),
        () => {
          sections.splice(i, 1);
          renderSections();
        },
        'danger'
      )
    );
    h.append(heading, acts);
    c.append(h);
    const controls = el('div', undefined, 'section-options');
    if (PRFeatures.hasVariant(s.body)) {
      const l = el('label', tr('Forme grammaticale')),
        sel = el('select');
      sel.append(
        new Option(tr('Choisir…'), ''),
        new Option(tr('Masculin singulier'), 'm'),
        new Option(tr('Féminin singulier'), 'f'),
        new Option(tr('Pluriel masculin / mixte'), 'p'),
        new Option(tr('Pluriel féminin'), 'pf')
      );
      sel.value = s.grammar || '';
      sel.onchange = () => {
        s.grammar = sel.value;
        renderSections();
      };
      l.append(sel);
      controls.append(l);
    }
    for (const name of PRFeatures.options(s.body)) {
      const l = el('label'),
        i = el('input');
      i.type = 'checkbox';
      i.checked = Object.hasOwn(s.options, name) && !!s.options[name];
      i.onchange = () => {
        s.options = dict({ ...s.options, [name]: i.checked });
        renderSections();
      };
      l.append(i, document.createTextNode(name));
      controls.append(l);
    }
    if (controls.children.length) c.append(controls);
    fields(PRFeatures.activeBody(s))
      .filter((f) => f !== '@grammaticalForm')
      .forEach((f) => {
        if (['personne', 'person'].includes(f.toLowerCase()) && people.length) {
          const l = el('label', tr('Personne enregistrée')),
            sel = el('select');
          sel.dataset.person = '';
          sel.append(new Option(tr('Saisie manuelle'), ''));
          people.forEach((p) => sel.append(new Option(p.name || tr('Personne sans nom'), p.id)));
          sel.value = (Object.hasOwn(s.persons, K(f)) && s.persons[K(f)]) || '';
          sel.onchange = () => {
            s.persons[K(f)] = sel.value;
            if (sel.value) delete s.values[K(f)];
            renderSections();
          };
          l.append(sel);
          inputs.append(l);
        }
        if (!window.studioEntityField?.(s,f,inputs)&&!people.some((p) => Object.hasOwn(s.persons, K(f)) && p.id === s.persons[K(f)]))
        {
          const lab = field(
            f,
            Object.hasOwn(s.values, K(f)) ? s.values[K(f)] : '',
            (v) => {
              s.values[K(f)] = v;
              renderPreview();
            },
            isWide(f)
          );
          if (s.rules?.[K(f)] === 'must') {
            lab.classList.add('must-field');
            lab.querySelector('input,textarea')?.setAttribute('aria-required', 'true');
            lab.title = lang === 'de' ? 'Pflichtfeld: selbst ausfüllen' : 'Champ obligatoire';
          }
          inputs.append(lab);
        }
      });
    c.append(inputs);
    box.append(c);
  });
  renderPreview();
}
function move(i, d) {
  const target = i + d;
  if (target < 0 || target >= sections.length) return;
  [sections[i], sections[target]] = [sections[target], sections[i]];
  renderSections();
}
function renderPreview() {
  let missing = 0;
  const result = sections
    .map((s) => {
      const missingFields = new Set();
      const rendered = PRFeatures.activeBody(s).replace(
        /\{\{\s*([^{}]+?)\s*\}\}(\.)?/g,
        (_, raw, dot = '') => {
          const f = raw.trim(),
            v = sectionValue(s, f);
          if (!v.trim()) {
            missingFields.add(f);
            return (
              '[' +
              tr('À compléter : ') +
              (f === '@grammaticalForm' ? tr('Forme grammaticale') : f) +
              ']' +
              dot
            );
          }
          if (dot && /[.?!…]$/.test(v.trimEnd())) return v.trimEnd();
          return v + dot;
        }
      );
      const sectionMissing = missingFields.size;
      missing += sectionMissing;
      const state = document.querySelector('[data-section-id="' + s.id + '"]');
      if (state) {
        state.textContent = sectionMissing
          ? countText(sectionMissing, 'offenes Feld', 'offene Felder', 'champ ouvert', 'champs ouverts')
          : tr('Complet');
        state.classList.toggle('complete', sectionMissing === 0);
      }
      return rendered;
    })
    .join('\n\n');
  rawReport = window.PRChecks ? PRChecks.expandTokens(result, people, window.PRCtx?.()) : result;
  if (reviewedSource !== null && rawReport !== reviewedSource) {
    reviewedText = null;
    reviewedSource = null;
    $('status').textContent = tr('Le rapport source a changé ; la révision doit être refaite.');
  }
  const finalText = reviewedText ?? rawReport;
  if (window.PRChecks && rawReport.includes(PRChecks.removedPersonToken)) missing++;
  if (window.PRWriter) missing += window.PRWriter.unfilledFields();
  $('preview').textContent = finalText || tr('Votre texte apparaîtra ici.');
  $('checks').textContent = missing
    ? countText(missing, 'fehlendes Feld', 'fehlende Felder', 'champ manquant', 'champs manquants')
    : sections.length
      ? tr('Champs complétés')
      : tr('Aucun passage');
  $('checks').classList.toggle('incomplete', missing > 0);
  $('checks').classList.toggle('complete', sections.length > 0 && missing === 0);
  const words = finalText.trim() ? finalText.trim().split(/\s+/).length : 0;
  $('stats').textContent =
    countText(words, 'Wort', 'Wörter', 'mot', 'mots') +
    ' · ' +
    countText(finalText.length, 'Zeichen', 'Zeichen', 'caractère', 'caractères') +
    (reviewedText !== null ? ' · ' + (lang === 'de' ? 'Sprachlich überarbeitet' : 'Texte révisé') : '');
  $('open-proof').disabled = !finalText.trim();
  $('copy').disabled =
    $('download').disabled =
    $('download-word').disabled =
      !sections.length || missing > 0 || !finalText.trim();
  window.proExportState?.(!$("download").disabled);
  renderAudit();
  window.studioCounts?.();
  window.draftChanged?.();
  return finalText;
}
function renderAudit() {
  const issues = PRFeatures.audit(sections, people, sectionValue, fields, lang).concat(window.proAudit?.()||[]),
    box = $('audit-box'),
    list = $('audit-list');
  $('audit-summary').textContent =
    tr('Contrôle de cohérence') +
    ' · ' +
    (issues.length
      ? countText(
          issues.length,
          'Hinweis zur Prüfung',
          'Hinweise zur Prüfung',
          'indice à vérifier',
          'indices à vérifier'
        )
      : sections.length
        ? tr('Aucun indice selon les règles disponibles.')
        : '—');
  box.classList.toggle('warning-audit', issues.length > 0);
  list.replaceChildren();
  for (const issue of issues) list.append(el('li', issue));
  if (!issues.length) list.append(el('li', tr('Aucun indice selon les règles disponibles.')));
}
window.proofGetReport = () => renderPreview();
window.proofAcceptText = (text) => {
  reviewedSource = rawReport;
  reviewedText = text;
  renderPreview();
  $('status').textContent = tr('Le texte révisé est utilisé pour la copie et l’export.');
};
let chosenPreset = null,
  chosenParts = new Set();
function renderPresets() {
  const list = $('preset-list'),
    details = $('preset-details');
  list.replaceChildren();
  details.replaceChildren();
  const data = PRFeatures.presets(lang);
  const grid = el('div', undefined, 'preset-grid');
  data.forEach((p) => {
    const b = button(
      p.title,
      () => {
        chosenPreset = p;
        chosenParts = new Set(p.sections.map((_, i) => i));
        renderPresets();
      },
      'secondary' + (chosenPreset?.id === p.id ? ' active' : '')
    );
    grid.append(b);
  });
  list.append(grid);
  if (chosenPreset) {
    for (const [i, s] of chosenPreset.sections.entries()) {
      const l = el('label', undefined, 'preset-choice'),
        c = el('input');
      c.type = 'checkbox';
      c.checked = chosenParts.has(i);
      c.onchange = () => {
        if (c.checked) chosenParts.add(i);
        else chosenParts.delete(i);
        $('insert-preset').disabled = !chosenParts.size;
      };
      l.append(c, document.createTextNode(s.title));
      details.append(l);
    }
  }
  $('insert-preset').disabled = !chosenPreset || !chosenParts.size;
}
$('open-presets').onclick = () => {
  chosenPreset = null;
  chosenParts = new Set();
  renderPresets();
  $('preset-dialog').showModal();
};
$('close-presets').onclick = () => $('preset-dialog').close();
$('insert-preset').onclick = () => {
  if (!chosenPreset) return;
  let added = 0;
  for (const [i, s] of chosenPreset.sections.entries())
    if (chosenParts.has(i)) {
      addSection(s);
      added++;
    }
  $('preset-dialog').close();
  $('status').textContent = countText(
    added,
    'Abschnitt hinzugefügt.',
    'Abschnitte hinzugefügt.',
    'passage ajouté.',
    'passages ajoutés.'
  );
};
function deleteTemplate(template) {
  if (!confirm(tr('Supprimer ce modèle ?'))) return false;
  templates = templates.filter((item) => item !== template);
  favourites.delete(template.id);
  try {
    localStorage.setItem(favKey(lang), JSON.stringify([...favourites].filter((id) =>
      !templates.some((item) => item.id === id && item.session))));
  } catch {}
  save();
  return true;
}
let editingRules = {};
function drawRules() {
  const box = $('field-rules');
  if (!box) return;
  box.replaceChildren();
  const de = lang === 'de';
  const names = fields($('body').value).filter((f) => f !== '@grammaticalForm');
  for (const k of Object.keys(editingRules)) if (!names.some((f) => K(f) === k)) delete editingRules[k];
  if (!names.length) return;
  box.append(el('strong', de ? 'Felder dieser Vorlage' : 'Champs de ce modèle'));
  for (const f of names) {
    const row = el('label', f, 'rule-row'),
      sel = el('select');
    sel.append(new Option(de ? 'Offen lassen' : 'Laisser ouvert', ''));
    sel.append(new Option(de ? 'Muss ich ausfüllen ★' : 'À remplir moi-même ★', 'must'));
    if (CONTEXT_FIELDS.includes(K(f)))
      sel.append(new Option(de ? 'Automatisch aus Grunddaten' : 'Automatiquement (données de base)', 'auto'));
    sel.value = editingRules[K(f)] || '';
    sel.setAttribute('aria-label', (de ? 'Verhalten des Felds ' : 'Comportement du champ ') + f);
    sel.onchange = () => {
      if (sel.value) editingRules[K(f)] = sel.value;
      else delete editingRules[K(f)];
    };
    row.append(sel);
    box.append(row);
  }
}
function openEditor(t) {
  editing = t || null;
  $('title').value = t?.title || '';
  $('body').value = t?.body || '';
  $('template-category').value = t ? safeCategory(t) : 'custom';
  editingRules = cleanRules(t?.rules);
  drawRules();
  $('editor').showModal();
}
$('template-form').onsubmit = (e) => {
  e.preventDefault();
  const t = {
    id: editing?.id || uid(),
    title: $('title').value.trim(),
    body: $('body').value.trim(),
    category: $('template-category').value,
    ...rulesOf({ rules: editingRules }),
    ...(editing?.session ? { session: true, reportDerived: editing.reportDerived } : {})
  };
  if (!valid(t)) return;
  templates = editing ? templates.map((x) => (x === editing ? t : x)) : [...templates, t];
  onlyFavourites = false;
  $('search').value = '';
  $('category-filter').value = t.category;
  save();
  $('editor').close();
};
$('body').addEventListener('input', drawRules);
$('cancel').onclick = () => $('editor').close();
$('new-template').onclick = () => openEditor(null);
$('add-person').onclick = () => {
  people.push({ id: uid(), name: '' });
  renderPeople();
  renderSections();
};
$('search').oninput = renderTemplates;
$('category-filter').onchange = renderTemplates;
$('all-templates').onclick = () => {
  onlyFavourites = false;
  renderTemplates();
};
$('favorites').onclick = () => {
  onlyFavourites = true;
  renderTemplates();
};
$('add-free').onclick = () =>
  addSection({
    title: tr('Texte libre'),
    body: lang === 'de' ? '{{Freitext}}' : '{{Texte libre du rapport}}'
  });
$('apply-context').onclick = applyContext;
function clearReport() {
  people = [];
  sections = [];
  window.studioClear?.();
  window.proClear?.();
  reviewedText = null;
  reviewedSource = null;
  rawReport = '';
  window.resetProof?.();
  for (const id of ['context-date', 'context-time', 'context-place']) $(id).value = '';
  renderPeople();
  renderSections();
  $('status').textContent = '';
}
// Serializable snapshot of the work in progress (used by the optional local draft).
window.PRApp = {
  getState: () => ({
    lang,
    context: {
      date: $('context-date').value,
      time: $('context-time').value,
      place: $('context-place').value
    },
    people: people.map((p) => ({ id:p.id,name:p.name,role:p.role||'',birth:p.birth||'',address:p.address||'',contact:p.contact||'',birthplace:p.birthplace||'',nationality:p.nationality||'',profession:p.profession||'',idDocument:p.idDocument||'',gender:p.gender||'' })),
    studio:window.studioGetData?.(),
    pro:window.proGetData?.(),
    review: reviewedText!==null?{text:reviewedText,source:reviewedSource}:null,
    sections: sections.map((s) => ({
      id: s.id,
      title: s.title,
      body: s.body,
      values: { ...s.values },
      persons: { ...s.persons },
      entities:{...s.entities},language:s.language||lang,
      options: { ...s.options },
      grammar: s.grammar
    }))
  }),
  setState(d) {
    const str = (x) => typeof x === 'string';
    const map = (o, ok) => {
      const out = dict();
      if (o && typeof o === 'object' && !Array.isArray(o))
        for (const [k, v] of Object.entries(o)) if (ok(v)) out[k] = v;
      return out;
    };
    if (!d || !['de', 'fr'].includes(d.lang) || !Array.isArray(d.sections) || !Array.isArray(d.people))
      return false;
    if (d.sections.length > 200 || d.people.length > 200) return false;
    const ok = d.sections.every((s) => s && str(s.title) && str(s.body) && s.body.length <= 30000);
    if (!ok || !d.people.every((p) => p && str(p.id) && str(p.name))) return false;
    if (d.lang !== lang) {
      lang = d.lang;
      loadTemplates();
    }
    people = d.people.map((p) => ({id:p.id,name:p.name,role:str(p.role)?p.role:'',birth:str(p.birth)?p.birth:'',address:str(p.address)?p.address:'',contact:str(p.contact)?p.contact:'',birthplace:str(p.birthplace)?p.birthplace:'',nationality:str(p.nationality)?p.nationality:'',profession:str(p.profession)?p.profession:'',idDocument:str(p.idDocument)?p.idDocument:'',gender:['m','f'].includes(p.gender)?p.gender:''}));
    sections = d.sections.map((s) => ({
      id: str(s.id) ? s.id : uid(),
      title: s.title,
      body: s.body,
      values: map(s.values, str),
      persons: map(s.persons, str),
      entities:map(s.entities,v=>v&&['people','vehicles','objects'].includes(v.kind)&&str(v.id)),language:['de','fr'].includes(s.language)?s.language:lang,
      options: map(s.options, (v) => typeof v === 'boolean'),
      grammar: ['m', 'f', 'p', 'pf'].includes(s.grammar) ? s.grammar : ''
    }));
    const c = d.context || {};
    $('context-date').value = str(c.date) ? c.date : '';
    $('context-time').value = str(c.time) ? c.time : '';
    $('context-place').value = str(c.place) ? c.place : '';
    window.studioSetData?.(d.studio);
    window.proSetData?.(d.pro);
    reviewedText=null;reviewedSource=null;
    applyLanguage();
    if(d.review&&str(d.review.text)&&str(d.review.source)&&d.review.source===rawReport){reviewedText=d.review.text;reviewedSource=rawReport;renderPreview()}
    return true;
  }
};
$('open-privacy').onclick = () => $('privacy-dialog').showModal();
$('close-privacy').onclick = $('close-privacy-bottom').onclick = () => $('privacy-dialog').close();
window.addEventListener('pagehide', () => {
  window.draftSuppress?.();
  clearReport();
  $('search').value = '';
  $('title').value = '';
  $('body').value = '';
  editing = null;
  if ($('editor').open) $('editor').close();
});
window.addEventListener('beforeunload', (e) => {
  if ((sections.length || people.length || (window.studioHasData?.()||window.proHasData?.())) && !window.draftActive?.()) {
    e.preventDefault();
    e.returnValue = '';
  }
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    clearReport();
    window.draftRestore?.();
  }
});
$('reset').onclick = () => {
  if (
    (!sections.length &&
      !people.length && !(window.studioHasData?.()||window.proHasData?.()) &&
      !$('context-date').value &&
      !$('context-time').value &&
      !$('context-place').value) ||
    confirm(tr('Effacer le rapport et les personnes de cette session ?'))
  ) {
    clearReport();
  }
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(renderPreview());
    $('status').textContent = tr('Texte copié.');
  } catch {
    $('status').textContent = tr('Copie indisponible. Sélectionnez le texte manuellement.');
  }
};
$('download').onclick = () => {
  download(
    lang === 'de' ? 'protokoll-fiktiv.txt' : 'rapport-fictif.txt',
    renderPreview(),
    'text/plain;charset=utf-8'
  );
  $('status').textContent = tr('Téléchargement préparé.');
};
$('download-word').onclick = () => {
  download(
    lang === 'de' ? 'protokoll-fiktiv.rtf' : 'rapport-fictif.rtf',
    rtf(renderPreview()),
    'application/rtf'
  );
  $('status').textContent = tr('Téléchargement préparé.');
};
$('export').onclick = () =>
  download('models-police-report-' + lang + '.json', JSON.stringify(templates.filter((t) => !t.reportDerived), null, 2), 'application/json');
$('restore').onclick = () => {
  const defaults = [...(lang === 'de' ? deDefaults : frDefaults), ...PRFeatures.smart[lang]],
    missing = defaults.filter((d) => !templates.some((t) => t.id === d.id));
  if (!missing.length) {
    $('status').textContent =
      lang === 'de'
        ? 'Alle Standardvorlagen sind bereits vorhanden.'
        : 'Tous les modèles standard sont déjà présents.';
    return;
  }
  if (
    !confirm(
      lang === 'de'
        ? 'Gelöschte Standardvorlagen wiederherstellen?'
        : 'Rétablir les modèles standard supprimés ?'
    )
  )
    return;
  templates = [...templates, ...missing.map((t) => ({ ...t }))];
  onlyFavourites = false;
  $('search').value = '';
  $('category-filter').value = '';
  save();
  $('status').textContent = countText(
    missing.length,
    'Vorlage wiederhergestellt.',
    'Vorlagen wiederhergestellt.',
    'modèle rétabli.',
    'modèles rétablis.'
  );
};
let importSessionOnly = false;
$('import').onclick = () => {
  importSessionOnly = false;
  $('file').click();
};
$('import-session').onclick = () => {
  importSessionOnly = true;
  $('file').click();
};
$('file').onchange = async () => {
  const sessionOnly = importSessionOnly;
  try {
    const f = $('file').files[0];
    if (!f || f.size > 1000000) throw Error();
    const a = JSON.parse(await f.text());
    if (!Array.isArray(a) || a.length > 200 || !a.every(valid)) throw Error();
    const fresh = a
      .filter((t) => !templates.some((x) => x.title === t.title && x.body === t.body))
      .map((t) => ({
        id: uid(),
        title: t.title,
        body: t.body,
        category: safeCategory(t),
        ...rulesOf(t),
        ...(sessionOnly ? { session: true } : {})
      }));
    if (!fresh.length) {
      $('status').textContent = tr('Aucun nouveau modèle (déjà présents).');
      $('file').value = '';
      return;
    }
    templates = [...templates, ...fresh];
    onlyFavourites = false;
    $('search').value = '';
    $('category-filter').value = '';
    save();
    $('status').textContent = sessionOnly
      ? lang === 'de'
        ? 'Vorlagen nur für diese Sitzung geladen. Es wird nichts gespeichert.'
        : 'Modèles chargés pour cette session seulement. Rien n’est enregistré.'
      : tr('Modèles importés.');
  } catch {
    $('status').textContent = tr('Fichier JSON invalide.');
  }
  $('file').value = '';
};
loadTemplates();
applyLanguage();
const releaseCache = PR_RELEASE.cache,
  releaseFiles = PR_RELEASE.assets;
window.policeReportReleaseReady = async () => {
  try {
    if (!(await caches.has(releaseCache))) return false;
    const c = await caches.open(releaseCache);
    return (await Promise.all(releaseFiles.map((path) => c.match(new URL(path, location.href).href)))).every(
      (r) => r?.ok
    );
  } catch {
    return false;
  }
};
async function checkOffline() {
  // "Ready" means the files are cached AND the service worker that serves them is active,
  // so the page really loads offline from this moment on.
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => null);
  const ready = (await window.policeReportReleaseReady()) && reg?.active?.state === 'activated';
  cacheState = ready ? 'Cache hors ligne prêt' : 'Préparation du cache hors ligne…';
  $('offline').textContent = tr(cacheState);
  $('offline').classList.toggle('pending', !ready);
  return ready;
}
if ('serviceWorker' in navigator) {
  let probes = 0;
  const timer = setInterval(async () => {
    if ((await checkOffline()) || ++probes > 180) clearInterval(timer);
  }, 1000);
  checkOffline();
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then(() => navigator.serviceWorker.ready)
    .then(checkOffline)
    .catch(() => {
      cacheState = 'Cache hors ligne incomplet';
      $('offline').textContent = tr(cacheState);
      $('offline').classList.add('pending');
    });
} else {
  cacheState = 'Mode local · cache indisponible';
  $('offline').textContent = tr(cacheState);
  $('offline').classList.add('pending');
}

