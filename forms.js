'use strict';
// Forms mode: load Word blank forms from a folder, detect the gaps, fill them from data typed once,
// show the result in the original layout and print / export it. Nothing is uploaded or stored.
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const state = {
    library: [], // { name, path, load: async () => ArrayBuffer }
    vorgang: [], // open forms { name, buffer, doc, gaps, manual, personFor, brackets }
    active: -1,
    defaultPerson: 0,
    data: { general: {}, people: [] } // rebuilt from the case data on every refresh
  };
  const status = (msg) => ($('f-status').textContent = msg || '');

  // ---------- remembered folder (only the handle, never file contents) ----------
  const idb = () =>
    new Promise((resolve, reject) => {
      const r = indexedDB.open('policereport-forms', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  async function kv(mode, fn) {
    const db = await idb();
    try {
      return await new Promise((resolve, reject) => {
        const req = fn(db.transaction('kv', mode).objectStore('kv'));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  }

  // ---------- library ----------
  async function scanDir(handle, prefix = '', depth = 0) {
    const found = [];
    for await (const [name, h] of handle.entries()) {
      if (h.kind === 'file' && /\.docx$/i.test(name) && !name.startsWith('~$')) {
        found.push({
          name: name.replace(/\.docx$/i, ''),
          path: prefix,
          load: async () => (await h.getFile()).arrayBuffer()
        });
      } else if (h.kind === 'directory' && depth < 3 && !name.startsWith('.')) {
        found.push(...(await scanDir(h, prefix + name + ' / ', depth + 1)));
      }
    }
    return found;
  }
  async function useFolder(handle) {
    status('Ordner wird gelesen…');
    state.library = (await scanDir(handle)).sort((a, b) =>
      (a.path + a.name).localeCompare(b.path + b.name, 'de')
    );
    $('reconnect').hidden = true;
    $('lib-note').textContent =
      'Ordner «' +
      handle.name +
      '»: ' +
      state.library.length +
      ' Formulare. Nur der Verweis auf den Ordner wird gemerkt, nicht der Inhalt.';
    status('');
    renderLibrary();
  }
  const FAV_KEY = 'policereport.forms.favorites'; // only form file names, never case data
  const loadFavs = () => {
    try {
      const v = JSON.parse(localStorage.getItem(FAV_KEY));
      return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
    } catch {
      return new Set();
    }
  };
  const favs = loadFavs();
  const recent = []; // names used in this session, most recent first
  function toggleFav(name) {
    favs.has(name) ? favs.delete(name) : favs.add(name);
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify([...favs]));
    } catch {}
    renderLibrary();
  }
  function renderLibrary() {
    const box = $('library'),
      q = $('f-search').value.toLowerCase().trim();
    box.replaceChildren();
    const rank = (i) => (favs.has(i.name) ? 0 : recent.includes(i.name) ? 1 : 2);
    const items = state.library
      .filter((i) => (i.path + i.name).toLowerCase().includes(q))
      .map((i, n) => ({ i, n }))
      .sort(
        (a, b) =>
          rank(a.i) - rank(b.i) ||
          (rank(a.i) === 1 ? recent.indexOf(a.i.name) - recent.indexOf(b.i.name) : a.n - b.n)
      )
      .map((x) => x.i);
    if (!state.library.length)
      box.append(el('p', 'Noch keine Formulare. Verbinde einen Ordner oder wähle Dateien.', 'empty'));
    else if (!items.length) box.append(el('p', 'Keine Treffer.', 'empty'));
    for (const item of items) {
      const row = el('div', undefined, 'lib-row');
      const b = el('button', undefined, 'lib-item');
      b.type = 'button';
      const label = el('span', item.name);
      if (item.path) label.append(el('br'), el('small', item.path.replace(/ \/ $/, '')));
      b.append(label, el('span', '+', 'plus'));
      b.title = 'Zum Vorgang hinzufügen';
      b.onclick = () => addForm(item);
      const star = el('button', favs.has(item.name) ? '★' : '☆', 'fav-btn');
      star.type = 'button';
      star.title = favs.has(item.name) ? 'Favorit entfernen' : 'Als Favorit markieren';
      star.setAttribute('aria-label', star.title + ': ' + item.name);
      star.onclick = () => toggleFav(item.name);
      row.append(b, star);
      box.append(row);
    }
  }
  async function addForm(item) {
    try {
      status('Formular wird geladen…');
      const buffer = await item.load();
      const ri = recent.indexOf(item.name);
      if (ri >= 0) recent.splice(ri, 1);
      recent.unshift(item.name);
      const form = { name: item.name, buffer, manual: {}, personFor: {}, brackets: false };
      await analyse(form);
      const same = state.vorgang.filter((f) => f.baseName === item.name).length;
      form.baseName = item.name;
      form.name = same ? item.name + ' (' + (same + 1) + ')' : item.name;
      state.vorgang.push(form);
      state.active = state.vorgang.length - 1;
      status('');
      renderLibrary();
      renderTabs();
      renderFill();
      schedulePreview();
    } catch (e) {
      status('«' + item.name + '» konnte nicht gelesen werden: ' + (e && e.message ? e.message : e));
    }
  }
  async function analyse(form) {
    form.doc = await PRDocx.load(form.buffer, JSZip, { brackets: form.brackets });
    form.gaps = form.doc.gaps;
    form.manual = {};
  }

  // ---------- values ----------
  // ---------- remembered gap assignments (labels -> meaning, per form; no case data) ----------
  const MAP_KEY = 'policereport.forms.mapping';
  const loadMap = () => {
    try {
      const v = JSON.parse(localStorage.getItem(MAP_KEY));
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch {
      return {};
    }
  };
  const normLabel = (l) => String(l || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const mapOf = (form, g) => {
    const m = loadMap();
    const e = m[form.baseName || form.name];
    const k = e && Object.hasOwn(e, normLabel(g.label)) ? e[normLabel(g.label)] : '';
    return k === 'none' || Object.hasOwn(PRData.KEY_LABELS, k) ? k : '';
  };
  function setMap(form, g, key) {
    const m = loadMap(),
      n = form.baseName || form.name;
    m[n] = Object.assign(Object.create(null), m[n] || {});
    if (key) m[n][normLabel(g.label)] = key;
    else delete m[n][normLabel(g.label)];
    try {
      localStorage.setItem(MAP_KEY, JSON.stringify(m));
    } catch {}
  }
  // person for a gap: explicit choice > person whose role matches the label ("geschädigte Person") > default
  function personIdx(form, g) {
    if (g.id in form.personFor) return form.personFor[g.id];
    const role = PRData.roleOf(g.label, g.hint);
    if (role) {
      const i = state.data.people.findIndex((p) => p.role === role);
      if (i >= 0) return i;
    }
    return state.defaultPerson;
  }
  function autoFor(form, g) {
    if (g.kind === 'check') {
      // checkboxes labelled männlich / weiblich follow the person's gender
      const want = /^(männlich|homme|m)$/i.test(g.label.trim()) ? 'männlich' : /^(weiblich|femme|w|f)$/i.test(g.label.trim()) ? 'weiblich' : '';
      return !!want && PRData.valueForKey('gender', state.data, personIdx(form, g)) === want;
    }
    const idx = personIdx(form, g);
    const mapped = mapOf(form, g);
    let value;
    if (mapped === 'none') value = '';
    else if (mapped) value = PRData.valueForKey(mapped, state.data, idx);
    else value = PRData.autoValue(g.label, state.data, idx, g.hint).value;
    if (g.kind === 'select') return g.options.includes(value) ? value : '';
    return value;
  }
  const valueFor = (form, g) => (g.id in form.manual ? form.manual[g.id] : autoFor(form, g));
  function valuesOf(form) {
    const v = {};
    for (const g of form.gaps) v[g.id] = valueFor(form, g);
    return v;
  }

  // ---------- case data (typed once in the overview / people workspaces) ----------
  const val = (id) => ($(id) ? $(id).value.trim() : '');
  function splitName(name) {
    name = (name || '').trim();
    if (name.includes(',')) {
      const [last, ...rest] = name.split(',');
      return { lastname: last.trim(), firstname: rest.join(',').trim() };
    }
    const i = name.lastIndexOf(' ');
    return i < 0 ? { lastname: name, firstname: '' } : { firstname: name.slice(0, i), lastname: name.slice(i + 1) };
  }
  function syncData() {
    const g = state.data.general;
    g.date = val('context-date');
    g.time = val('context-time');
    g.place = val('context-place');
    g.unit = val('f-unit');
    g.reportNo = val('f-reportNo') || (window.PRAkte?.hasWork() ? window.PRAkte.stamm() : '');
    g.officer1 = val('f-officer1');
    const list = typeof people === 'undefined' ? [] : people;
    state.data.people = list.map((p) => ({
      ...splitName(p.name),
      birthdate: p.birth || '',
      birthplace: p.birthplace || '',
      nationality: p.nationality || '',
      address: p.address || '',
      phone: p.contact || '',
      role: p.role || '',
      gender: p.gender || '',
      profession: p.profession || '',
      idDocument: p.idDocument || ''
    }));
    state.defaultPerson = Math.min(state.defaultPerson, Math.max(0, state.data.people.length - 1));
  }
  const personName = (p, i) => 'Person ' + (i + 1) + (p.lastname || p.firstname ? ': ' + PRData.personValue('fullname', p) : '');
  for (const id of ['f-unit', 'f-reportNo', 'f-officer1']) $(id).addEventListener('input', () => {
      syncData();
      refresh();
    });

  // ---------- quick capture of a person ----------
  const FIELD_NAMES = {
    birth: 'Geburtsdatum',
    birthplace: 'Geburtsort',
    nationality: 'Staatsangehörigkeit',
    address: 'Adresse',
    contact: 'Telefon',
    profession: 'Beruf',
    idDocument: 'Ausweis'
  };
  $('f-paste-add').onclick = () => {
    const p = PRData.parsePerson($('f-paste').value, { lastFirst: $('f-order').value === 'last' });
    if (!p.name && !Object.keys(p).length) return status('Nichts erkannt. Bitte Personalien einfügen.');
    people.push({
      id: crypto.randomUUID(),
      name: p.name || '',
      role: $('f-role').value,
      birth: p.birth || '',
      address: p.address || '',
      contact: p.contact || '',
      birthplace: p.birthplace || '',
      nationality: p.nationality || '',
      profession: p.profession || '',
      idDocument: p.idDocument || '',
      gender: p.gender || ''
    });
    if (typeof renderPeople === 'function') renderPeople();
    if (typeof renderSections === 'function') renderSections();
    window.studioRefresh?.();
    $('f-paste').value = '';
    syncData();
    state.defaultPerson = Math.max(0, Math.min(state.defaultPerson, state.data.people.length - 1));
    renderFill();
    schedulePreview();
    const found = Object.keys(FIELD_NAMES).filter((k) => p[k]).map((k) => FIELD_NAMES[k]);
    status('Person erfasst: ' + (p.name || 'ohne Namen') + (found.length ? ' (erkannt: ' + found.join(', ') + ')' : '') + '.');
  };

  // ---------- fill panel ----------
  function renderTabs() {
    const box = $('tabs');
    box.replaceChildren();
    state.vorgang.forEach((f, i) => {
      const t = el('div', undefined, 'tab');
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-selected', String(i === state.active));
      t.tabIndex = 0;
      t.append(el('span', f.name));
      const x = el('span', '×', 'x');
      x.title = 'Aus dem Vorgang entfernen';
      x.onclick = (e) => {
        e.stopPropagation();
        state.vorgang.splice(i, 1);
        state.active = Math.min(state.active, state.vorgang.length - 1);
        renderTabs();
        renderFill();
        schedulePreview();
      };
      t.append(x);
      const go = () => {
        state.active = i;
        renderTabs();
        renderFill();
        schedulePreview();
      };
      t.onclick = go;
      t.onkeydown = (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), go());
      box.append(t);
    });
  }
  const LONG =
    /beschreibung|sachverhalt|bemerkung|feststellung|aussage|schilderung|verlauf|hergang|erkl[äa]rung/i;
  let gapInputs = []; // { g, input, row, personSelect }
  function renderFill() {
    const body = $('fill-body');
    body.replaceChildren();
    gapInputs = [];
    const form = state.vorgang[state.active];
    if (!form) {
      body.append(el('p', 'Noch kein Formular im Vorgang. Klicke links auf ein Formular.', 'empty'));
      return;
    }
    const bar = el('div', undefined, 'fill-toolbar');
    if (state.data.people.length > 1) {
      const l = el('label', 'Standard-Person für dieses Formular'),
        sel = el('select');
      state.data.people.forEach((p, i) => sel.append(new Option(personName(p, i), String(i))));
      sel.value = String(state.defaultPerson);
      sel.onchange = () => {
        state.defaultPerson = Number(sel.value);
        refresh();
      };
      l.append(sel);
      bar.append(l);
    }
    const br = el('label', undefined, 'check');
    const brBox = el('input');
    brBox.type = 'checkbox';
    brBox.checked = form.brackets;
    brBox.onchange = async () => {
      form.brackets = brBox.checked;
      await analyse(form);
      renderFill();
      schedulePreview();
    };
    br.append(brBox, document.createTextNode(' Auch [eckige Klammern] als Lücken'));
    bar.append(br);
    body.append(bar);
    const auto = form.gaps.filter((g) => autoFor(form, g)).length;
    body.append(el('p', form.gaps.length + ' Lücken erkannt, ' + auto + ' automatisch gefüllt' + (emptyGaps(form).length ? ', ' + emptyGaps(form).length + ' noch leer' : '') + '.', 'muted'));
    if (!form.gaps.length) {
      body.append(
        el(
          'p',
          'Keine Lücken erkannt (Punktzeilen, Formularfelder). Das Formular wird unverändert gedruckt.',
          'empty'
        )
      );
      return;
    }
    for (const g of form.gaps) body.append(gapRow(form, g));
  }
  function gapRow(form, g) {
    const row = el('div', undefined, 'gap-row'),
      id = 'gap-' + g.id;
    let input;
    const onChange = (v) => {
      if (v === '' || v === undefined) delete form.manual[g.id];
      else form.manual[g.id] = v;
      input.classList.toggle('auto', !(g.id in form.manual) && !!autoFor(form, g));
      schedulePreview();
    };
    if (g.kind === 'check') {
      const l = el('label', undefined, 'check');
      input = el('input');
      input.type = 'checkbox';
      input.id = id;
      input.checked = !!valueFor(form, g);
      input.onchange = () => {
        form.manual[g.id] = input.checked;
        schedulePreview();
      };
      l.append(input, document.createTextNode(g.label));
      row.append(l);
      gapInputs.push({ g, input, form });
      return row;
    }
    const label = el('label', g.label);
    label.htmlFor = id;
    if (g.hint) label.append(el('span', g.hint, 'hint'));
    row.append(label);
    const inline = el('div', undefined, 'row-inline');
    if (g.kind === 'select') {
      input = el('select');
      input.append(new Option('—', ''));
      for (const o of g.options) input.append(new Option(o, o));
      input.onchange = () => onChange(input.value);
    } else {
      input = g.len >= 60 || LONG.test(g.label) ? el('textarea') : el('input');
      if (input.tagName === 'TEXTAREA') input.rows = 3;
      input.autocomplete = 'off';
      input.oninput = () => onChange(input.value);
    }
    input.id = id;
    input.value = valueFor(form, g) || '';
    input.classList.toggle('auto', !(g.id in form.manual) && !!autoFor(form, g));
    inline.append(input);
    let personSelect = null;
    const mappedKey = mapOf(form, g);
    const key = mappedKey && mappedKey !== 'none' ? mappedKey : PRData.semanticKey(g.label, g.hint);
    if (state.data.people.length > 1 && key && PRData.isPersonKey(key)) {
      personSelect = el('select');
      personSelect.setAttribute('aria-label', 'Person für ' + g.label);
      state.data.people.forEach((p, i) => personSelect.append(new Option(personName(p, i), String(i))));
      personSelect.value = String(personIdx(form, g));
      personSelect.onchange = () => {
        form.personFor[g.id] = Number(personSelect.value);
        delete form.manual[g.id];
        refresh();
      };
      inline.append(personSelect);
    }
    row.append(inline);
    const det = el('details', undefined, 'map');
    det.append(el('summary', 'Zuordnung' + (mappedKey ? ': ' + (PRData.KEY_LABELS[mappedKey] || 'nicht ausfüllen') : '')));
    const ms = el('select');
    ms.setAttribute('aria-label', 'Zuordnung für ' + g.label);
    ms.append(new Option('Automatisch erkennen', ''), new Option('Nicht ausfüllen', 'none'));
    for (const [k, name] of Object.entries(PRData.KEY_LABELS)) ms.append(new Option(name, k));
    ms.value = mappedKey;
    ms.onchange = () => {
      setMap(form, g, ms.value);
      delete form.manual[g.id];
      renderFill();
      schedulePreview();
    };
    det.append(ms, el('p', 'Gilt für dieses Formular, auch beim nächsten Mal.', 'hint'));
    row.append(det);
    gapInputs.push({ g, input, form, personSelect });
    return row;
  }
  function updatePersonOptions() {
    for (const gi of gapInputs) {
      if (!gi.personSelect) continue;
      [...gi.personSelect.options].forEach((o, i) => (o.textContent = personName(state.data.people[i], i)));
    }
  }
  // push new auto values into the inputs without rebuilding the panel (keeps focus)
  function refresh() {
    const form = state.vorgang[state.active];
    for (const gi of gapInputs) {
      if (gi.g.kind === 'check' && !(gi.g.id in gi.form.manual)) gi.input.checked = !!autoFor(gi.form, gi.g);
      if (gi.g.id in gi.form.manual || gi.g.kind === 'check') continue;
      if (document.activeElement === gi.input) continue;
      gi.input.value = autoFor(gi.form, gi.g) || '';
      gi.input.classList.toggle('auto', !!gi.input.value);
      if (gi.personSelect) gi.personSelect.value = String(personIdx(gi.form, gi.g));
    }
    if (form) schedulePreview();
  }

  // ---------- preview / print / export ----------
  const RENDER_OPTS = {
    inWrapper: true,
    breakPages: true,
    ignoreLastRenderedPageBreak: true,
    useBase64URL: true
  };
  async function renderInto(container, form) {
    const bytes = await PRDocx.build(form.doc, valuesOf(form), { forRender: true });
    container.replaceChildren();
    await docx.renderAsync(new Blob([bytes]), container, null, RENDER_OPTS);
  }
  let timer = null,
    token = 0;
  function schedulePreview() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const my = ++token,
        form = state.vorgang[state.active],
        box = $('f-preview');
      if (!form) {
        box.replaceChildren(el('p', 'Wähle links ein Formular aus.', 'empty'));
        return;
      }
      try {
        const holder = el('div');
        await renderInto(holder, form);
        if (my === token) {
          box.replaceChildren(holder);
          fitPreview();
        }
      } catch (e) {
        if (my === token)
          box.replaceChildren(
            el('p', 'Vorschau nicht möglich: ' + (e && e.message ? e.message : e), 'empty')
          );
      }
    }, 220);
  }
  // scale the pages so a whole page width always fits into the preview panel
  function fitPreview() {
    const box = $('f-preview'),
      avail = box.clientWidth - 26;
    for (const page of box.querySelectorAll('section.docx')) {
      page.style.zoom = '';
      if (page.offsetWidth > avail && avail > 100) page.style.zoom = String(avail / page.offsetWidth);
    }
  }
  window.addEventListener('resize', fitPreview);
  const safeName = (n) => n.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'Formular';
  function download(name, blob) {
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a); // Firefox ignores clicks on detached links
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  async function exportOne(form) {
    return new Blob([await PRDocx.build(form.doc, valuesOf(form))], { type: DOCX_TYPE });
  }
  // Print each page at exactly the size the Word document defines (A4, Letter, …) and without margins of
  // its own: named @page rules, one per distinct page size.
  function setupPrintPages(root) {
    const toPx = (v) => (/pt$/.test(v) ? (parseFloat(v) * 96) / 72 : parseFloat(v));
    const names = new Map();
    let css = '';
    for (const s of root.querySelectorAll('section.docx')) {
      const w = Math.round(toPx(s.style.width)),
        h = Math.round(toPx(s.style.minHeight));
      if (!(w > 100 && h > 100)) continue;
      const key = w + 'x' + h;
      if (!names.has(key)) {
        names.set(key, 'pr' + names.size);
        css += '@page ' + names.get(key) + ' { size: ' + w + 'px ' + h + 'px; margin: 0; }\n';
      }
      s.style.page = names.get(key);
      s.style.height = h + 'px';
      s.style.minHeight = '0';
      s.style.overflow = 'hidden';
    }
    let style = $('print-page-style');
    if (!style) {
      style = el('style');
      style.id = 'print-page-style';
      document.head.append(style);
    }
    style.textContent = css;
  }
  const emptyGaps = (form) => form.gaps.filter((g) => g.kind !== 'check' && !String(valueFor(form, g) || '').trim());
  function confirmEmpty(forms) {
    const lines = forms.map((f) => [f.name, emptyGaps(f).length]).filter(([, n]) => n);
    if (!lines.length) return true;
    return confirm(
      'Diese Lücken sind noch leer:\n\n' +
        lines.map(([n, c]) => '• ' + n + ': ' + c).join('\n') +
        '\n\nTrotzdem fortfahren?'
    );
  }
  async function printForms(forms) {
    if (!forms.length) return status('Kein Formular im Vorgang.');
    if (!confirmEmpty(forms)) return status('Abgebrochen. Die leeren Lücken sind im Reiter «Ausfüllen» sichtbar.');
    status('Druck wird vorbereitet…');
    const root = $('print-root');
    root.replaceChildren();
    try {
      for (const f of forms) {
        const holder = el('div');
        root.append(holder);
        await renderInto(holder, f);
      }
      setupPrintPages(root);
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 60)));
      status('');
      window.print();
    } catch (e) {
      status('Drucken nicht möglich: ' + (e && e.message ? e.message : e));
    }
  }
  window.addEventListener('afterprint', () => {
    $('print-root').replaceChildren();
    const s = $('print-page-style');
    if (s) s.textContent = '';
  });
  $('print').onclick = () => printForms(state.vorgang.slice(state.active, state.active + 1).filter(Boolean));
  $('print-all').onclick = () => printForms(state.vorgang);
  $('save').onclick = async () => {
    const f = state.vorgang[state.active];
    if (!f) return status('Kein Formular im Vorgang.');
    if (!confirmEmpty([f])) return status('Abgebrochen.');
    download(safeName(f.name) + ' (ausgefüllt).docx', await exportOne(f));
    status('Word-Datei erstellt.');
  };
  $('save-all').onclick = async () => {
    if (!state.vorgang.length) return status('Kein Formular im Vorgang.');
    if (!confirmEmpty(state.vorgang)) return status('Abgebrochen.');
    const zip = new JSZip(),
      used = new Set();
    for (const f of state.vorgang) {
      let n = safeName(f.name) + ' (ausgefüllt).docx';
      while (used.has(n)) n = n.replace('.docx', ' (2).docx');
      used.add(n);
      zip.file(n, await exportOne(f));
    }
    download('Formulare.zip', await zip.generateAsync({ type: 'blob' }));
    status('ZIP-Datei erstellt.');
  };

  // ---------- connecting forms ----------
  const hasFolderPicker = 'showDirectoryPicker' in window;
  if (!hasFolderPicker) {
    $('connect').hidden = true;
    $('lib-note').textContent =
      'Dieser Browser kann keinen Ordner verbinden (Chrome oder Edge können das). Wähle die Formulare als Dateien aus.';
  }
  $('connect').onclick = async () => {
    try {
      const handle = await window.showDirectoryPicker({ id: 'policereport-forms', mode: 'read' });
      await kv('readwrite', (s) => s.put(handle, 'dir')).catch(() => {}); // remembering the folder is optional
      await useFolder(handle);
    } catch (e) {
      if (e && e.name !== 'AbortError') status('Ordner konnte nicht geöffnet werden: ' + e.message);
    }
  };
  $('pick').onclick = () => $('f-file').click();
  function addFiles(files) {
    const docs = [...files].filter((f) => /\.docx$/i.test(f.name));
    if (!docs.length) return status('Bitte Word-Dateien (.docx) wählen.');
    for (const f of docs) {
      const item = { name: f.name.replace(/\.docx$/i, ''), path: 'Dateien / ', load: () => f.arrayBuffer() };
      state.library.push(item);
    }
    renderLibrary();
    status(docs.length + ' Datei(en) geladen (nur für diese Sitzung).');
  }
  $('f-file').onchange = () => {
    addFiles($('f-file').files);
    $('f-file').value = '';
  };
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  });
  $('f-search').oninput = renderLibrary;
  (async () => {
    if (!hasFolderPicker) return;
    try {
      const handle = await kv('readonly', (s) => s.get('dir'));
      if (!handle) return;
      if ((await handle.queryPermission({ mode: 'read' })) === 'granted') return useFolder(handle);
      const b = $('reconnect');
      b.hidden = false;
      b.textContent = 'Ordner «' + handle.name + '» wieder verbinden';
      b.onclick = async () => {
        if ((await handle.requestPermission({ mode: 'read' })) === 'granted') await useFolder(handle);
      };
    } catch {}
  })();

  // ---------- reset, leaving ----------
  window.PRForms = {
    hasWork: () => state.vorgang.length > 0,
    emptyCount: () => state.vorgang.reduce((n, f) => n + emptyGaps(f).length, 0),
    async addByKeyword(kw) {
      const it = state.library.find((i) => (i.path + i.name).toLowerCase().includes(kw.toLowerCase()));
      if (!it) return false;
      if (!state.vorgang.some((x) => x.baseName === it.name)) await addForm(it);
      return true;
    },
    shown() {
      syncData();
      renderFill();
      schedulePreview();
    },
    reset() {
      state.vorgang = [];
      state.active = -1;
      state.defaultPerson = 0;
      for (const id of ['f-unit', 'f-reportNo', 'f-officer1']) $(id).value = '';
      renderTabs();
      renderFill();
      schedulePreview();
      status('');
    }
  };
  window.addEventListener('pagehide', () => $('print-root').replaceChildren());
  renderLibrary();
  renderTabs();
  renderFill();
})();
