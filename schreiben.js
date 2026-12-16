'use strict';
// PoliceReport – schlanke Schreibseite. Ein Textfeld, Bausteine links, Personen rechts.
// Fälle werden nicht gespeichert: Text, Personen und Kopfdaten liegen nur im Arbeitsspeicher.
// Im Browser bleiben nur Bausteine, Favoriten, Kategorien und die Sprache (localStorage).
(() => {
  const $ = (id) => document.getElementById(id);
  const uid = () => crypto.randomUUID();
  const LS = {
    get(k, d) {
      try {
        const v = JSON.parse(localStorage.getItem(k));
        return v === null ? d : v;
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
        return true;
      } catch {
        return false;
      }
    }
  };
  let lang = localStorage.getItem('policereport.lang') === 'fr' ? 'fr' : 'de';
  const T = (de, fr) => (lang === 'de' ? de : fr);

  // ---------- Zustand (nur Arbeitsspeicher) ----------
  let people = [];
  let vehicles = [];
  let objects = [];
  let must = new Set(); // Pflichtfelder aus eingefügten Bausteinen
  const ta = $('text');

  // ---------- Kategorien ----------
  const CAT_KEY = 'policereport.categories.v1';
  const ORIG = {
    general: ['Allgemein', 'Général'],
    identity: ['Identität', 'Identité'],
    measures: ['Massnahmen', 'Mesures'],
    observations: ['Feststellungen', 'Constatations'],
    communication: ['Kommunikation', 'Communication'],
    custom: ['Eigene Bausteine', 'Personnalisé']
  };
  const cat = { renamed: {}, custom: [], deleted: [] };
  (() => {
    const c = LS.get(CAT_KEY, null);
    if (!c || typeof c !== 'object') return;
    for (const k of c.deleted || []) if (ORIG[k] && k !== 'custom') cat.deleted.push(k);
    for (const [k, n] of Object.entries(c.renamed || {}))
      if (ORIG[k] && typeof n === 'string' && n.trim()) cat.renamed[k] = n.trim().slice(0, 40);
    for (const x of c.custom || [])
      if (x && /^c-[a-z0-9]{4,12}$/.test(x.id) && typeof x.name === 'string' && x.name.trim())
        cat.custom.push({ id: x.id, name: x.name.trim().slice(0, 40) });
  })();
  const saveCats = () => LS.set(CAT_KEY, cat);
  const catIds = () => [...Object.keys(ORIG).filter((k) => !cat.deleted.includes(k)), ...cat.custom.map((c) => c.id)];
  const catName = (k) =>
    cat.renamed[k] || cat.custom.find((c) => c.id === k)?.name || (ORIG[k] ? ORIG[k][lang === 'de' ? 0 : 1] : '');
  const safeCat = (t) => {
    if (catIds().includes(t.category)) return t.category;
    const m = (t.id || '').match(/^(?:de-)?base-(\d+)$/);
    const fallback = m ? baseGroups[Number(m[1])] : 'custom';
    return catIds().includes(fallback) ? fallback : 'custom';
  };

  // ---------- Bausteine ----------
  const keyFor = (l) => (l === 'fr' ? 'policereport.templates.v1' : 'policereport.templates.de.v1');
  const favKey = (l) => 'policereport.favourites.' + l + '.v1';
  const CONTEXT = ['date', 'datum', 'heure', 'uhrzeit', 'lieu', 'ort'];
  const K = (f) => f.toLowerCase().trim();
  const validT = (t) =>
    t && typeof t.title === 'string' && t.title.trim() && typeof t.body === 'string' && t.body.trim() &&
    t.title.length <= 100 && t.body.length <= 30000;
  const cleanRules = (r) => {
    const out = {};
    if (r && typeof r === 'object')
      for (const [k, v] of Object.entries(r))
        if (k.length <= 100 && (v === 'must' || (v === 'auto' && CONTEXT.includes(k)))) out[k] = v;
    return out;
  };
  let templates = [];
  let favourites = new Set();
  const norm = (t) => {
    const r = cleanRules(t.rules);
    return {
      id: typeof t.id === 'string' ? t.id : uid(),
      title: t.title,
      body: t.body,
      category: safeCat(t),
      ...(Object.keys(r).length ? { rules: r } : {})
    };
  };
  function loadTemplates() {
    const defaults = [...(lang === 'de' ? deDefaults : frDefaults), ...PRFeatures.smart[lang]];
    const saved = LS.get(keyFor(lang), null);
    templates =
      Array.isArray(saved) && saved.length && saved.every(validT) ? saved.map(norm) : defaults.map((t) => norm({ ...t }));
    const fav = LS.get(favKey(lang), []);
    favourites = new Set(Array.isArray(fav) ? fav : []);
  }
  const saveTemplates = () => {
    const ok = LS.set(keyFor(lang), templates);
    if (!ok) say('Speichern im Browser nicht möglich.');
    renderLibrary();
  };
  const saveFavs = () => LS.set(favKey(lang), [...favourites]);
  const fieldsOf = (body) => {
    const seen = new Map();
    for (const m of body.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) if (!seen.has(K(m[1]))) seen.set(K(m[1]), m[1].trim());
    return [...seen.values()];
  };

  // ---------- Kopfdaten ----------
  const val = (id) => $(id).value.trim();
  const azNumberOk = () => /^\d{6}$/.test(val('h-number'));
  const stamm = () => 'JDA ' + (val('h-year') || new Date().getFullYear()) + '/' + val('h-number') + '-1';
  const ctx = () => ({
    date: val('h-date'),
    time: val('h-time'),
    place: val('h-place'),
    officer: val('h-officer'),
    az: azNumberOk() ? stamm() : ''
  });

  // ---------- Hilfsfunktionen ----------
  let statusTimer = 0;
  function say(msg) {
    $('status').textContent = msg;
    clearTimeout(statusTimer);
    if (msg) statusTimer = setTimeout(() => ($('status').textContent = ''), 6000);
  }
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n[k] = v;
      else n.setAttribute(k, v);
    }
    n.append(...kids);
    return n;
  };
  const stringsAlike = (a, b) => a.localeCompare(b, lang, { sensitivity: 'base', numeric: true });
  const personLabel = (p, i) => 'SUB' + (i + 1) + ' · ' + (p.name.trim() || 'ohne Namen');
  const personalia = (p) => {
    const f = p.gender === 'f';
    const parts = [p.name.trim()];
    if (p.birth.trim()) parts.push(T('geb. ', f ? 'née le ' : 'né le ') + p.birth.trim());
    if (p.address.trim()) parts.push(T('wohnhaft ', f ? 'domiciliée à ' : 'domicilié à ') + p.address.trim());
    if (p.contact.trim()) parts.push(T('Tel. ', 'tél. ') + p.contact.trim());
    return parts.filter(Boolean).join(', ');
  };

  // ---------- Text einfügen ----------
  function insertAt(text, from, to) {
    ta.focus();
    ta.setSelectionRange(from, to);
    if (!document.execCommand('insertText', false, text)) {
      ta.setRangeText(text, from, to, 'end');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  function selectFirstField(from, to) {
    const slice = ta.value.slice(from, to);
    const m = /\{\{[^{}]+\}\}/.exec(slice);
    if (m) ta.setSelectionRange(from + m.index, from + m.index + m[0].length);
  }
  function templateText(t, person, index) {
    const options = new Proxy({}, { get: () => true });
    const grammar = PRChecks.autoGrammar([person]) || 'm';
    let body = PRFeatures.activeBody({ body: t.body, options, grammar, language: lang });
    const token = 'SUB' + (index + 1);
    const c = ctx();
    body = body.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, f) => {
      const k = K(f);
      if (t.rules?.[k] === 'must') must.add(k);
      if (t.rules?.[k] === 'auto') {
        if (['datum', 'date'].includes(k)) return c.date ? '@D' : m;
        if (['uhrzeit', 'heure'].includes(k)) return c.time ? '@T' : m;
        if (['ort', 'lieu'].includes(k)) return c.place ? '@O' : m;
      }
      if (['datum', 'date', 'uhrzeit', 'heure', 'zeit', 'ort', 'lieu', 'tatort'].includes(k)) return m;
      if (person && /^(person|personne|name|nom)$/.test(k)) return token;
      const part = {
        nachname: ['Name', person?.name],
        vorname: ['Vorname', person?.name],
        prénom: ['Vorname', person?.name],
        geburtsdatum: ['geb', person?.birth],
        anschrift: ['adr', person?.address],
        adresse: ['adr', person?.address],
        telefon: ['tel', person?.contact],
        téléphone: ['tel', person?.contact]
      };
      if (Object.hasOwn(part, k) && part[k][1]) return token + '.' + part[k][0];
      return m;
    });
    return PRChecks.expandTokens(body, people, c);
  }
  function insertTemplate(t, from = ta.selectionStart, to = ta.selectionEnd) {
    const sel = $('tpl-person').value;
    const index = people.findIndex((p) => p.id === sel);
    const text = templateText(t, people[index], index);
    const before = ta.value.slice(0, from);
    const sep = !before.trim() ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    insertAt(sep + text, from, to);
    selectFirstField(from + sep.length, from + sep.length + text.length);
    say('«' + t.title + '» eingefügt.');
  }

  // ---------- Popup (@ und /) ----------
  const pop = $('pop');
  let popItems = [];
  let popIndex = 0;
  let popStart = -1;
  const closePop = () => {
    pop.hidden = true;
    popStart = -1;
    ta.removeAttribute('aria-activedescendant');
  };
  function atItems() {
    const c = ctx();
    const out = [];
    people.forEach((p, i) => {
      if (!p.name.trim()) return;
      out.push({ label: personLabel(p, i), text: p.name.trim() });
      if (p.birth.trim() || p.address.trim() || p.contact.trim())
        out.push({ label: 'SUB' + (i + 1) + ' · Personalien · ' + p.name.trim(), text: personalia(p) });
    });
    if (c.date) out.push({ label: 'Datum · ' + c.date, text: c.date });
    if (c.time) out.push({ label: 'Uhrzeit · ' + c.time, text: c.time });
    if (c.place) out.push({ label: 'Ort · ' + c.place, text: c.place });
    if (c.az) out.push({ label: 'Aktenzeichen · ' + c.az, text: c.az });
    if (c.officer) out.push({ label: 'Amtierende(r) · ' + c.officer, text: c.officer });
    vehicles.forEach((v, i) => v.text.trim() && out.push({ label: 'FZG' + (i + 1) + ' · ' + v.text.trim(), text: v.text.trim() }));
    objects.forEach((o, i) => o.text.trim() && out.push({ label: 'GEG' + (i + 1) + ' · ' + o.text.trim(), text: o.text.trim() }));
    return out;
  }
  function slashItems() {
    return sortedTemplates().map((t) => ({ label: t.title, template: t }));
  }
  function drawPop() {
    pop.replaceChildren();
    if (!popItems.length) {
      pop.append(el('li', { class: 'none', text: popKind === '@' ? 'Nichts gefunden. Personen rechts anlegen.' : 'Kein Baustein gefunden.' }));
    }
    popItems.slice(0, 40).forEach((it, i) => {
      const li = el('li', { role: 'option', id: 'pop-' + i, 'aria-selected': String(i === popIndex), text: it.label });
      li.onmousedown = (e) => {
        e.preventDefault();
        choose(i);
      };
      pop.append(li);
    });
    pop.hidden = false;
    ta.setAttribute('aria-activedescendant', 'pop-' + popIndex);
    pop.children[popIndex]?.scrollIntoView?.({ block: 'nearest' });
  }
  let popKind = '@';
  function updatePop() {
    const pos = ta.selectionStart;
    const before = ta.value.slice(0, pos);
    let m = /(?:^|[\s(])@([^\s@]{0,24})$/.exec(before);
    let kind = '@';
    if (!m) {
      m = /(?:^|\n)\/([^\s/]{0,24})$/.exec(before);
      kind = '/';
    }
    if (!m) return closePop();
    const q = m[1].toLowerCase();
    popKind = kind;
    popStart = pos - q.length - 1;
    const base = kind === '@' ? atItems() : slashItems();
    popItems = base.filter((it) => !q || it.label.toLowerCase().includes(q));
    popIndex = Math.min(popIndex, Math.max(0, popItems.length - 1));
    if (!popItems.length && kind === '@' && !q) popItems = [];
    drawPop();
  }
  function choose(i) {
    const it = popItems[i];
    if (!it) return closePop();
    const from = popStart,
      to = ta.selectionStart;
    closePop();
    if (it.template) {
      // Den Schrägstrich samt Suchtext entfernen und den Baustein dort einfügen.
      insertAt('', from, to);
      insertTemplate(it.template, ta.selectionStart, ta.selectionStart);
    } else insertAt(it.text, from, to);
  }
  ta.addEventListener('input', () => {
    popIndex = 0;
    updatePop();
    refreshInfo();
  });
  ta.addEventListener('click', updatePop);
  ta.addEventListener('blur', () => setTimeout(closePop, 120));
  ta.addEventListener('keydown', (e) => {
    if (!pop.hidden) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const n = Math.min(popItems.length, 40);
        if (n) popIndex = (popIndex + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
        return drawPop();
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && popItems.length) {
        e.preventDefault();
        return choose(popIndex);
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        return closePop();
      }
    }
    if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && /\{\{[^{}]+\}\}/.test(ta.value)) {
      e.preventDefault();
      jumpNextField();
    }
  });
  function jumpNextField() {
    const re = /\{\{[^{}]+\}\}/g;
    const from = ta.selectionEnd;
    let m;
    re.lastIndex = from;
    m = re.exec(ta.value);
    if (!m) {
      re.lastIndex = 0;
      m = re.exec(ta.value);
    }
    if (!m) return;
    ta.focus();
    ta.setSelectionRange(m.index, m.index + m[0].length);
    // sichtbar machen
    const lineHeight = parseFloat(getComputedStyle(ta).lineHeight) || 22;
    const line = ta.value.slice(0, m.index).split('\n').length;
    ta.scrollTop = Math.max(0, (line - 4) * lineHeight);
  }
  $('next-field').onclick = jumpNextField;

  function refreshInfo() {
    const text = ta.value;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const open = (text.match(/\{\{[^{}]+\}\}/g) || []).length;
    $('ed-info').textContent = words + ' Wörter' + (open ? ' · ' + open + (open === 1 ? ' offenes Feld' : ' offene Felder') : '');
    $('next-field').disabled = !open;
  }

  // ---------- Bausteine-Liste ----------
  let activeCat = '';
  let search = '';
  const sortedTemplates = () =>
    [...templates].sort((a, b) => favourites.has(b.id) - favourites.has(a.id) || stringsAlike(a.title, b.title));
  function renderChips() {
    const box = $('tpl-chips');
    box.replaceChildren();
    if (activeCat && !catIds().includes(activeCat)) activeCat = '';
    const chip = (label, value) =>
      box.append(
        el('button', {
          type: 'button',
          class: 'chip' + (activeCat === value ? ' on' : ''),
          'aria-pressed': String(activeCat === value),
          text: label,
          onclick: () => {
            activeCat = value;
            renderLibrary();
          }
        })
      );
    chip('Alle', '');
    for (const id of catIds()) chip(catName(id), id);
    box.append(el('button', { type: 'button', class: 'chip edit', text: '✎ Kategorien', onclick: openCategories }));
  }
  function renderLibrary() {
    renderChips();
    const q = search.toLowerCase();
    const list = sortedTemplates().filter(
      (t) => (!activeCat || t.category === activeCat) && (!q || (t.title + ' ' + t.body).toLowerCase().includes(q))
    );
    const ul = $('tpl-list');
    ul.replaceChildren();
    for (const t of list) {
      const fav = favourites.has(t.id);
      ul.append(
        el(
          'li',
          { class: 'tpl' },
          el('button', {
            type: 'button',
            class: 'tpl-add',
            title: 'In den Text einfügen',
            text: t.title,
            onclick: () => {
              const pos = ta.selectionStart ?? ta.value.length;
              insertTemplate(t, ta.value ? pos : 0, ta.value ? ta.selectionEnd : 0);
            }
          }),
          el('button', {
            type: 'button',
            class: 'icon' + (fav ? ' on' : ''),
            'aria-pressed': String(fav),
            'aria-label': (fav ? 'Favorit entfernen: ' : 'Als Favorit markieren: ') + t.title,
            text: fav ? '★' : '☆',
            onclick: () => {
              fav ? favourites.delete(t.id) : favourites.add(t.id);
              saveFavs();
              renderLibrary();
            }
          }),
          el('button', {
            type: 'button',
            class: 'icon',
            'aria-label': 'Bearbeiten: ' + t.title,
            text: '✎',
            onclick: () => openEditor(t)
          })
        )
      );
    }
    $('tpl-count').textContent = list.length + ' von ' + templates.length + ' Bausteinen';
  }
  $('tpl-search').oninput = (e) => {
    search = e.target.value.trim();
    renderLibrary();
  };
  function renderPersonChoice() {
    const sel = $('tpl-person');
    const prev = sel.value;
    sel.replaceChildren(
      ...people.map((p, i) => new Option(personLabel(p, i), p.id)),
      new Option('später einsetzen', '')
    );
    sel.value = people.some((p) => p.id === prev) ? prev : people.length ? people[0].id : '';
  }

  // ---------- Baustein bearbeiten ----------
  function dialog(id, label) {
    let d = $(id);
    if (!d) {
      d = el('dialog', { id, 'aria-label': label });
      document.body.append(d);
    }
    d.replaceChildren();
    return d;
  }
  function openEditor(t) {
    const isNew = !t;
    const d = dialog('tpl-dialog', 'Baustein bearbeiten');
    const rules = { ...(t?.rules || {}) };
    const title = el('input', { id: 'e-title', maxlength: '100', value: t?.title || '' });
    const category = el('select', { id: 'e-cat' });
    for (const id of catIds()) category.append(new Option(catName(id), id));
    category.value = t ? t.category : activeCat && catIds().includes(activeCat) ? activeCat : 'custom';
    if (!category.value) category.value = catIds()[0];
    const body = el('textarea', {
      id: 'e-body',
      rows: '9',
      spellcheck: 'true',
      placeholder: 'Am {{Datum}} um {{Uhrzeit}} wurde {{Person}} …'
    });
    body.value = t?.body || '';
    const ruleBox = el('div', { class: 'rules' });
    const drawRules = () => {
      ruleBox.replaceChildren();
      const fs = fieldsOf(body.value);
      if (!fs.length) {
        ruleBox.append(el('p', { class: 'muted small', text: 'Noch keine Felder. Mit {{Name}} legst du eine Lücke an.' }));
        return;
      }
      ruleBox.append(el('p', { class: 'muted small', text: 'Felder dieses Bausteins:' }));
      for (const f of fs) {
        const k = K(f);
        const sel = el('select', { 'aria-label': 'Regel für Feld ' + f });
        sel.append(new Option('normal', ''), new Option('Pflichtfeld', 'must'));
        if (CONTEXT.includes(k)) sel.append(new Option('automatisch aus Kopfdaten', 'auto'));
        sel.value = rules[k] || '';
        sel.onchange = () => (sel.value ? (rules[k] = sel.value) : delete rules[k]);
        ruleBox.append(el('label', { class: 'rule' }, el('span', { text: '{{' + f + '}}' }), sel));
      }
    };
    body.oninput = drawRules;
    drawRules();
    const err = el('p', { class: 'err', role: 'alert' });
    const foot = el(
      'div',
      { class: 'dlg-foot' },
      el('button', {
        type: 'button',
        text: 'Speichern',
        onclick: () => {
          const next = { id: t?.id || uid(), title: title.value.trim(), body: body.value.trim(), category: category.value };
          const r = cleanRules(rules);
          const live = new Set(fieldsOf(next.body).map(K));
          for (const k of Object.keys(r)) if (!live.has(k)) delete r[k];
          if (Object.keys(r).length) next.rules = r;
          if (!validT(next)) {
            err.textContent = 'Titel und Text werden gebraucht.';
            return;
          }
          if (isNew) templates.push(next);
          else templates[templates.findIndex((x) => x.id === t.id)] = next;
          d.close();
          saveTemplates();
          say('Baustein gespeichert.');
        }
      })
    );
    if (!isNew)
      foot.append(
        el('button', {
          type: 'button',
          class: 'danger',
          text: 'Löschen',
          onclick: () => {
            if (!confirm('Baustein «' + t.title + '» löschen?')) return;
            templates = templates.filter((x) => x.id !== t.id);
            favourites.delete(t.id);
            saveFavs();
            d.close();
            saveTemplates();
          }
        })
      );
    foot.append(el('button', { type: 'button', class: 'ghost', text: 'Abbrechen', onclick: () => d.close() }));
    d.append(
      el('h2', { text: isNew ? 'Neuer Baustein' : 'Baustein bearbeiten' }),
      el('label', {}, 'Titel', title),
      el('label', {}, 'Kategorie', category),
      el('label', {}, 'Text', body),
      el('p', { class: 'muted small', text: '{{Feld}} ist eine Lücke. Schreibe den Text in der männlichen Form: bei einer weiblichen Person wird er automatisch angepasst. Mit [[?Titel]]…[[/]] machst du Teile optional.' }),
      ruleBox,
      err,
      foot
    );
    d.showModal();
    title.focus();
  }
  $('tpl-new').onclick = () => openEditor(null);

  // ---------- Kategorien verwalten ----------
  function openCategories() {
    const d = dialog('cat-dialog', 'Kategorien verwalten');
    const draw = () => {
      d.replaceChildren(el('h2', { text: 'Kategorien verwalten' }));
      const list = el('ul', { class: 'cat-list' });
      for (const id of catIds()) {
        const input = el('input', { value: catName(id), maxlength: '40', 'aria-label': 'Name der Kategorie ' + catName(id) });
        const rename = () => {
          const n = input.value.trim();
          if (!n || n === catName(id)) return;
          if (ORIG[id]) cat.renamed[id] = n;
          else cat.custom.find((c) => c.id === id).name = n;
          saveCats();
          renderLibrary();
          draw();
        };
        input.onkeydown = (e) => e.key === 'Enter' && (e.preventDefault(), rename());
        const row = el('li', {}, input, el('button', { type: 'button', class: 'ghost', text: 'Umbenennen', onclick: rename }));
        if (id !== 'custom')
          row.append(
            el('button', {
              type: 'button',
              class: 'danger',
              text: 'Löschen',
              onclick: () => {
                const used = templates.filter((t) => t.category === id).length;
                if (!confirm('Kategorie «' + catName(id) + '» löschen?' + (used ? ' ' + used + ' Bausteine wandern nach «' + catName('custom') + '».' : ''))) return;
                for (const t of templates) if (t.category === id) t.category = 'custom';
                if (ORIG[id]) {
                  cat.deleted.push(id);
                  delete cat.renamed[id];
                } else cat.custom = cat.custom.filter((c) => c.id !== id);
                saveCats();
                LS.set(keyFor(lang), templates);
                renderLibrary();
                draw();
              }
            })
          );
        list.append(row);
      }
      const add = el('input', { id: 'cat-new', maxlength: '40', placeholder: 'Neue Kategorie' });
      const addIt = () => {
        const n = add.value.trim();
        if (!n) return;
        cat.custom.push({ id: 'c-' + Math.random().toString(36).slice(2, 8), name: n });
        saveCats();
        renderLibrary();
        draw();
        $('cat-new').focus();
      };
      add.onkeydown = (e) => e.key === 'Enter' && (e.preventDefault(), addIt());
      d.append(
        list,
        el('div', { class: 'cat-add' }, el('label', { class: 'sr', for: 'cat-new' }, 'Neue Kategorie'), add, el('button', { type: 'button', text: 'Hinzufügen', onclick: addIt })),
        el(
          'div',
          { class: 'dlg-foot' },
          el('button', {
            type: 'button',
            class: 'ghost',
            text: 'Standardnamen wiederherstellen',
            onclick: () => {
              cat.renamed = {};
              cat.deleted = [];
              saveCats();
              renderLibrary();
              draw();
            }
          }),
          el('button', { type: 'button', text: 'Schliessen', onclick: () => d.close() })
        )
      );
    };
    draw();
    d.showModal();
  }

  // ---------- Sichern / Laden ----------
  $('tpl-export').onclick = () => {
    download('PoliceReport-Bausteine-' + lang + '.json', JSON.stringify({ lang, categories: cat, templates }, null, 2), 'application/json');
  };
  $('tpl-import').onclick = () => $('tpl-file').click();
  $('tpl-file').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const list = Array.isArray(data) ? data : data.templates;
      if (!Array.isArray(list) || !list.every(validT)) throw new Error('bad');
      for (const x of list) {
        const t = norm({ ...x, id: typeof x.id === 'string' && x.id.length <= 64 ? x.id : uid() });
        const i = templates.findIndex((y) => y.id === t.id);
        if (i < 0) templates.push(t);
        else templates[i] = t;
      }
      saveTemplates();
      say(list.length + ' Bausteine geladen.');
    } catch {
      say('Datei nicht lesbar.');
    }
  };
  function download(name, data, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = el('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- Personen / Fahrzeuge / Gegenstände ----------
  const GENDERS = [['', 'offen'], ['m', 'männlich'], ['f', 'weiblich']];
  function renderPeople() {
    const box = $('people');
    box.replaceChildren();
    if (!people.length) box.append(el('p', { class: 'muted small', text: 'Noch keine Person. Mit «+ Person» anlegen, dann steht sie bei @ und bei den Bausteinen bereit.' }));
    people.forEach((p, i) => {
      const field = (label, key, extra = {}) =>
        el('label', {}, label, el('input', { value: p[key], autocomplete: 'off', ...extra, oninput: (e) => { p[key] = e.target.value; if (key === 'name') renderPersonChoice(); } }));
      const sel = el('select', { 'aria-label': 'Geschlecht von SUB' + (i + 1) });
      for (const [v, l] of GENDERS) sel.append(new Option(l, v));
      sel.value = p.gender;
      sel.onchange = () => (p.gender = sel.value);
      box.append(
        el(
          'div',
          { class: 'person' },
          el(
            'div',
            { class: 'person-head' },
            el('strong', { text: 'SUB' + (i + 1) }),
            el('button', {
              type: 'button',
              class: 'icon',
              'aria-label': 'SUB' + (i + 1) + ' entfernen',
              text: '✕',
              onclick: () => {
                if (p.name.trim() && !confirm('SUB' + (i + 1) + ' (' + p.name + ') entfernen?')) return;
                people.splice(i, 1);
                renderPeople();
                renderPersonChoice();
              }
            })
          ),
          field('Name (Nachname Vorname)', 'name', { id: 'p-name-' + i }),
          el('label', {}, 'Geschlecht', sel),
          field('Rolle', 'role', { placeholder: 'z. B. Beschuldigter, Zeuge, Dolmetscher' }),
          field('Geburtsdatum', 'birth'),
          field('Anschrift', 'address'),
          field('Telefon / Kontakt', 'contact')
        )
      );
    });
  }
  $('p-add').onclick = () => {
    people.push({ id: uid(), name: '', gender: '', role: '', birth: '', address: '', contact: '' });
    renderPeople();
    renderPersonChoice();
    $('p-name-' + (people.length - 1)).focus();
  };
  function renderRecords() {
    const box = $('records');
    box.replaceChildren();
    const mk = (arr, prefix, label) =>
      arr.forEach((r, i) =>
        box.append(
          el(
            'div',
            { class: 'record' },
            el('label', {}, prefix + (i + 1), el('input', { value: r.text, autocomplete: 'off', placeholder: label, oninput: (e) => (r.text = e.target.value) })),
            el('button', {
              type: 'button',
              class: 'icon',
              'aria-label': prefix + (i + 1) + ' entfernen',
              text: '✕',
              onclick: () => {
                arr.splice(i, 1);
                renderRecords();
              }
            })
          )
        )
      );
    mk(vehicles, 'FZG', 'z. B. VW Golf, schwarz, BE 123456');
    mk(objects, 'GEG', 'z. B. Mobiltelefon Samsung (rot)');
  }
  $('v-add').onclick = () => {
    vehicles.push({ text: '' });
    renderRecords();
    box_focus('FZG', vehicles.length);
  };
  $('o-add').onclick = () => {
    objects.push({ text: '' });
    renderRecords();
    box_focus('GEG', objects.length);
  };
  function box_focus(prefix, n) {
    const label = [...$('records').querySelectorAll('label')].find((l) => l.firstChild?.textContent === prefix + n);
    label?.querySelector('input')?.focus();
  }

  // ---------- Kopfdaten-Hilfen ----------
  $('h-year').value = String(new Date().getFullYear());
  $('h-now').onclick = () => {
    const n = new Date();
    const p = (x) => String(x).padStart(2, '0');
    $('h-date').value = p(n.getDate()) + '.' + p(n.getMonth() + 1) + '.' + n.getFullYear();
    $('h-time').value = p(n.getHours()) + ':' + p(n.getMinutes());
  };
  $('h-number').addEventListener('input', (e) => (e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6)));
  $('h-year').addEventListener('input', (e) => (e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4)));

  // ---------- Ausgabe ----------
  function finalText() {
    return PRChecks.expandTokens(ta.value, people, ctx()).replace(/[ \t]+\n/g, '\n').trim();
  }
  function headerLines() {
    const c = ctx();
    const lines = [];
    if (c.az) lines.push([c.az, true]);
    const meta = [c.place, c.date, c.time && c.time + (lang === 'de' ? ' Uhr' : '')].filter(Boolean).join(' · ');
    if (meta) lines.push([meta, false]);
    return lines;
  }
  function problems(text) {
    const open = text.match(/\{\{[^{}]+\}\}/g) || [];
    const mustOpen = open.filter((f) => must.has(K(f.slice(2, -2))));
    const tokens = text.match(/(?:@P|\bSUB)\d{1,2}(?:\.\w+)?|@(?:AZ|D|T|O|N)(?![\w])/gi) || [];
    const msgs = [];
    if (mustOpen.length) msgs.push('Pflichtfelder offen: ' + [...new Set(mustOpen)].join(', '));
    if (open.length > mustOpen.length) msgs.push(open.length - mustOpen.length + ' offene Felder {{…}}');
    if (tokens.length) msgs.push('Nicht aufgelöste Kürzel: ' + [...new Set(tokens)].join(', '));
    return msgs;
  }
  function checkedOutput() {
    const text = finalText();
    if (!text) {
      say('Es gibt noch keinen Text.');
      return null;
    }
    const msgs = problems(text);
    if (msgs.length && !confirm(msgs.join('\n') + '\n\nTrotzdem fortfahren?')) return null;
    return text;
  }
  $('do-print').onclick = () => {
    const text = checkedOutput();
    if (text === null) return;
    const sheet = $('print-sheet');
    sheet.replaceChildren();
    for (const [line, bold] of headerLines()) sheet.append(el(bold ? 'h2' : 'p', { class: bold ? '' : 'meta', text: line }));
    sheet.append(el('div', { class: 'body', text }));
    if (ctx().officer) sheet.append(el('p', { class: 'sign', text: T('Amtierende(r): ', 'Agent(e) : ') + ctx().officer }));
    window.print();
  };
  $('do-copy').onclick = async () => {
    const text = checkedOutput();
    if (text === null) return;
    try {
      await navigator.clipboard.writeText(text);
      say('Text kopiert.');
    } catch {
      say('Kopieren nicht möglich.');
    }
  };
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function para(text, { bold = false, size = 22, color = '', after = 120 } = {}) {
    const rpr = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>' + (bold ? '<w:b/>' : '') + (color ? '<w:color w:val="' + color + '"/>' : '') + '<w:sz w:val="' + size + '"/>';
    return '<w:p><w:pPr><w:spacing w:after="' + after + '"/></w:pPr>' + (text ? '<w:r><w:rPr>' + rpr + '</w:rPr><w:t xml:space="preserve">' + esc(text) + '</w:t></w:r>' : '') + '</w:p>';
  }
  async function buildDocx(text) {
    const zip = new JSZip();
    let body = '';
    for (const [line, bold] of headerLines()) body += bold ? para(line, { bold: true, size: 28 }) : para(line, { color: '555555', after: 240 });
    for (const line of text.split('\n')) body += para(line, { after: line ? 80 : 0 });
    if (ctx().officer) body += para('', {}) + para((lang === 'de' ? 'Amtierende(r): ' : 'Agent(e) : ') + ctx().officer, { color: '555555' });
    body += '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    zip.file('[Content_Types].xml', X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    zip.file('_rels/.rels', X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    zip.file('word/document.xml', X + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '</w:body></w:document>');
    return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
  $('do-word').onclick = async () => {
    const text = checkedOutput();
    if (text === null) return;
    const name = 'Protokoll' + (ctx().az ? ' ' + ctx().az.replace(/[\\/:*?"<>|]/g, '-') : '') + '.docx';
    download(name, await buildDocx(text), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    say('Word-Datei erstellt.');
  };

  // ---------- Neu / Sprache ----------
  $('new-report').onclick = () => {
    if ((ta.value.trim() || people.length) && !confirm('Alles löschen und neu beginnen? Der aktuelle Text geht verloren.')) return;
    ta.value = '';
    people = [];
    vehicles = [];
    objects = [];
    must = new Set();
    for (const id of ['h-number', 'h-date', 'h-time', 'h-place', 'h-officer']) $(id).value = '';
    $('h-year').value = String(new Date().getFullYear());
    renderPeople();
    renderRecords();
    renderPersonChoice();
    refreshInfo();
    say('Neues Protokoll.');
    ta.focus();
  };
  function setLang(l) {
    lang = l;
    try {
      localStorage.setItem('policereport.lang', l);
    } catch {}
    document.documentElement.setAttribute('data-lang', l);
    $('lang-de').setAttribute('aria-pressed', String(l === 'de'));
    $('lang-fr').setAttribute('aria-pressed', String(l === 'fr'));
    ta.setAttribute('lang', l);
    loadTemplates();
    renderLibrary();
  }
  $('lang-de').onclick = () => setLang('de');
  $('lang-fr').onclick = () => setLang('fr');
  window.addEventListener('beforeunload', (e) => {
    if (ta.value.trim()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // ---------- Start ----------
  $('version').textContent = window.PR_RELEASE ? 'v' + window.PR_RELEASE.v : '';
  renderPeople();
  renderRecords();
  setLang(lang);
  renderPersonChoice();
  refreshInfo();

  // Offline-Fähigkeit und Hinweis auf neue Version
  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    if (hadController)
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if ($('update-bar')) return;
        document.body.append(
          el(
            'div',
            { id: 'update-bar', role: 'status' },
            'Neue Version bereit. Kopiere zuerst, was du brauchst. ',
            el('button', { type: 'button', text: 'Jetzt neu laden', onclick: () => location.reload() })
          )
        );
      });
  }
  window.PR = { getText: () => ta.value, people: () => people };
})();
