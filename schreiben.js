'use strict';
// PoliceReport – schlanke Schreibseite. Ein Textfeld, Bausteine links, Personen rechts.
// Falldaten bleiben im Arbeitsspeicher, außer bei ausdrücklich aktivierter Verschlüsselung.
// Vorlagen und Einstellungen liegen unverschlüsselt im Browser.
// Hold the writer lock for the lifetime of the page, including asynchronous saves.
function startPoliceReport() {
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
  let lang = 'de';
  const prefs = { face:'Arial', spacing:'1.77', width:280, size:17, clean:false, rich:false, learn:false, hidden:[], ...LS.get('pr.view3',{}) };
  const usage = new Map();
  for (const pair of [].concat(LS.get('pr.frequency3',[]))) if (Array.isArray(pair) && Number.isSafeInteger(pair[1])) usage.set(pair[0],pair[1]);
  const frequency = t => prefs.learn ? usage.get(lang+'|'+t.id) || 0 : 0;
  const T = (de, fr) => (lang === 'de' ? de : fr);

  // ---------- Zustand (nur Arbeitsspeicher) ----------
  const headers = ['h-year', 'h-number', 'h-date', 'h-time', 'h-place', 'h-officer'];
  let draft = null; // verschlüsselter Entwurf, siehe entwurf.js
  let session = null,
    handover = null; // Selbstsicherung und QR-Übergabe, siehe sitzung.js / uebergabe.js
  const schedule = () => draft?.schedule();
  const stopDraft = () => draft?.stop();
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
    measures: ['Maßnahmen', 'Mesures'],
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
  let backup = null; // Sicherungsdatei, siehe sicherung.js
  const saveCats = () => (LS.set(CAT_KEY, cat), backup?.changed());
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
    t &&
    typeof t.title === 'string' &&
    t.title.trim() &&
    typeof t.body === 'string' &&
    t.body.trim() &&
    t.title.length <= 100 &&
    t.body.length <= 30000;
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
      ...(/^[a-z0-9_-]{1,24}$/.test(t.shortcut || '') ? { shortcut: t.shortcut } : {}),
      body: t.body,
      category: safeCat(t),
      ...(Object.keys(r).length ? { rules: r } : {})
    };
  };
  function loadTemplates() {
    const defaults = [...(lang === 'de' ? deDefaults : frDefaults), ...smartDefaults[lang]];
    const saved = LS.get(keyFor(lang), null);
    templates =
      Array.isArray(saved) && saved.length && saved.every(validT)
        ? saved.map(norm)
        : defaults.map((t) => norm({ ...t }));
    const fav = LS.get(favKey(lang), []);
    favourites = new Set(Array.isArray(fav) ? fav : []);
  }
  const saveTemplates = () => {
    const ok = LS.set(keyFor(lang), templates);
    backup?.changed();
    if (!ok) say(T('Speichern im Browser nicht möglich.', 'Enregistrement impossible dans le navigateur.'));
    renderLibrary();
  };
  const saveFavs = () => (LS.set(favKey(lang), [...favourites]), backup?.changed());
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
  const personLabel = (p, i) => 'SUB' + (i + 1) + ' · ' + (p.name.trim() || T('ohne Namen', 'sans nom'));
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
  function templateText(t, person, index, commit = true) {
    const options = new Proxy({}, { get: () => true });
    const composed=Studio.compose(t,templates,lang);
    const group=/\[\[form:[^|\]]+\|[^|\]]+\|[^\]]+\]\]/.test(composed.body) && $('tpl-person').value==='@all' ? people.filter(p=>p?.name.trim()) : [];
    const grammar = group.length>1 ? (PRText.autoGrammar(group)||'p') : PRText.autoGrammar([person])||'m';
    let body=PRText.activeBody({body:composed.body,options,grammar,language:lang});
    const names=group.map(p=>p.name.trim());
    const joined=names.slice(0,-1).join(', ')+T(' und ',' et ')+names.at(-1);
    const token = 'SUB' + (index + 1);
    const c = ctx();
    body = body.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, f) => {
      const k = K(f);
      if (commit && composed.rules[k] === 'must') must.add(k);
      if (composed.rules[k] === 'auto') {
        if (['datum', 'date'].includes(k)) return c.date ? '@D' : m;
        if (['uhrzeit', 'heure'].includes(k)) return c.time ? '@T' : m;
        if (['ort', 'lieu'].includes(k)) return c.place ? '@O' : m;
      }
      if (['datum', 'date', 'uhrzeit', 'heure', 'zeit', 'ort', 'lieu', 'tatort'].includes(k)) return m;
      if (group.length>1 && /^(person|personen|personne|personnes|name|nom)$/.test(k)) return joined;
      const roleKey={'rolle':'B','rolle-akk':'BA','rolle-dat':'BD','rôle':'B','rôle-à':'BD'}[k];
      if (person && typeof roleKey==='string') return Studio.form(person,roleKey,lang)||m;
      if (person && /^(person|personne|name|nom)$/.test(k)) return token;
      const part = {
        nachname: ['Name', person?.name],
        vorname: ['Vorname', person?.name],
        prénom: ['Vorname', person?.name],
        personalien: ['Personalien', person?.name],
        identité: ['Personalien', person?.name],
        geburtsdatum: ['geb', person?.birth],
        anschrift: ['adr', person?.address],
        adresse: ['adr', person?.address],
        telefon: ['tel', person?.contact],
        téléphone: ['tel', person?.contact]
      };
      if (Object.hasOwn(part, k) && part[k][1]) return token + '.' + part[k][0];
      return m;
    });
    return expand(body);
  }
  function insertTemplate(t, from = ta.selectionStart, to = ta.selectionEnd) {
    const sel = $('tpl-person').value;
    const index = people.findIndex((p) => p?.id === sel);
    usedTemplate(t);
    const text = templateText(t, people[index], index);
    const before = ta.value.slice(0, from);
    const sep = !before.trim() ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    insertAt(sep + text, from, to);
    selectFirstField(from + sep.length, from + sep.length + text.length);
    say('«' + t.title + T('» eingefügt.', '» inséré.'));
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
      if (!p) return;
      if (!p.name.trim()) return;
      out.push({ label: personLabel(p, i), text: p.name.trim() });
      if (p.birth.trim() || p.address.trim() || p.contact.trim())
        out.push({
          label: 'SUB' + (i + 1) + T(' · Personalien · ', ' · Identité · ') + p.name.trim(),
          text: personalia(p)
        });
    });
    if (c.date) out.push({ label: T('Datum · ', 'Date · ') + c.date, text: c.date });
    if (c.time) out.push({ label: T('Uhrzeit · ', 'Heure · ') + c.time, text: c.time });
    if (c.place) out.push({ label: T('Ort · ', 'Lieu · ') + c.place, text: c.place });
    if (c.az) out.push({ label: T('Aktenzeichen · ', 'Référence · ') + c.az, text: c.az });
    if (c.officer) out.push({ label: T('Amtierende(r) · ', 'Agent(e) · ') + c.officer, text: c.officer });
    vehicles.forEach(
      (v, i) => v && v.text.trim() && out.push({ label: 'FZG' + (i + 1) + ' · ' + v.text.trim(), text: v.text.trim() })
    );
    objects.forEach(
      (o, i) => o && o.text.trim() && out.push({ label: 'GEG' + (i + 1) + ' · ' + o.text.trim(), text: o.text.trim() })
    );
    return out;
  }
  const fold = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ß','ss');
  function closePrefix(word, q) {
    if (q.length < 4 || q.length > 40 || word.length < q.length-1) return false;
    let i = 0;
    while (i < q.length && word[i] === q[i]) i++;
    if (i === q.length) return true;
    return word.slice(i+1).startsWith(q.slice(i+1)) || word.slice(i).startsWith(q.slice(i+1)) ||
      word.slice(i+1).startsWith(q.slice(i)) ||
      (word[i] === q[i+1] && word[i+1] === q[i] && word.slice(i+2).startsWith(q.slice(i+2)));
  }
  function searchRank(t, query) {
    if (!query) return 0;
    const q = fold(query.trim()).replace(/^;/,'');
    if (!q) return 0;
    const title = fold(t.title), code = t.shortcut || '';
    if (code === q || title === q) return 0;
    if (title.startsWith(q) || code.startsWith(q)) return 1;
    if (title.includes(q)) return 2;
    if (fold(t.body).includes(q)) return 3;
    return [code,...title.split(/[^\p{L}\d]+/u)].some(w=>closePrefix(w,q)) ? 4 : Infinity;
  }
  function searchItems(items, q, get) {
    return items.map(x=>[x,searchRank(get(x),q)]).filter(x=>Number.isFinite(x[1]))
      .sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
  }
  function slashItems() {
    return relevant().map((t) => ({ label: t.title, template: t }));
  }
  function drawPop() {
    pop.replaceChildren();
    if (!popItems.length) {
      pop.append(
        el('li', {
          class: 'none',
          text:
            popKind === '@'
              ? T(
                  'Nichts gefunden. Personen unter «Falldaten» anlegen.',
                  'Aucun résultat. Ajoutez une personne sous « Données ».'
                )
              : T('Kein Baustein gefunden.', 'Aucun modèle trouvé.')
        })
      );
    }
    popItems.slice(0, 40).forEach((it, i) => {
      const li = el('li', { role: 'option', id: 'pop-' + i, 'aria-selected': String(i === popIndex), text: it.label });
      if (it.template) {
        if (it.template.shortcut) li.append(el('kbd',{text:' ;'+it.template.shortcut}));
        if (i===popIndex) {
          const personIndex=people.findIndex(x=>x?.id===$('tpl-person').value);
          const preview=el('span',{class:'v3-preview',text:templateText(it.template,people[personIndex],personIndex,false)});
          
          li.append(preview);
        }
      }
      li.onmousedown = (e) => {
        e.preventDefault();
        choose(i);
      };
      pop.append(li);
    });
    pop.hidden = false;
    placePop();
    ta.setAttribute('aria-activedescendant', 'pop-' + popIndex);
    pop.children[popIndex]?.scrollIntoView?.({ block: 'nearest' });
  }
  // Vorschlagsliste direkt unter der Schreibmarke (auf dem Handy sonst unter der Tastatur)
  function caretOffset() {
    const cs = getComputedStyle(ta);
    const mirror = document.createElement('div');
    for (const p of [
      'boxSizing',
      'width',
      'paddingTop',
      'paddingRight',
      'paddingBottom',
      'paddingLeft',
      'borderTopWidth',
      'borderRightWidth',
      'borderBottomWidth',
      'borderLeftWidth',
      'fontFamily',
      'fontSize',
      'fontWeight',
      'fontStyle',
      'letterSpacing',
      'lineHeight',
      'textTransform',
      'wordSpacing',
      'textIndent',
      'tabSize'
    ])
      mirror.style[p] = cs[p];
    Object.assign(mirror.style, {
      position: 'absolute',
      visibility: 'hidden',
      whiteSpace: 'pre-wrap',
      overflowWrap: 'break-word',
      top: '0',
      left: '-9999px'
    });
    mirror.textContent = ta.value.slice(0, ta.selectionStart);
    const mark = document.createElement('span');
    mark.textContent = '\u200b';
    mirror.append(mark);
    document.body.append(mirror);
    const top = mark.offsetTop - ta.scrollTop;
    const line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.6;
    mirror.remove();
    return { top, line };
  }
  function placePop() {
    const { top, line } = caretOffset();
    const below = ta.offsetTop + Math.max(0, top) + line + 4;
    pop.style.bottom = 'auto';
    pop.style.top = below + 'px';
    const room = (window.visualViewport?.height ?? innerHeight) + (window.visualViewport?.offsetTop ?? 0);
    if (narrow()) {
      const cursor=ta.getBoundingClientRect().top+Math.max(0,top);
      const spaceBelow=room-cursor-line-6;
      const spaceAbove=cursor-(window.visualViewport?.offsetTop||0)-6;
      pop.style.maxHeight=Math.max(42,Math.min(154,room*0.32,Math.max(spaceBelow,spaceAbove)))+'px';
      if (spaceBelow < pop.offsetHeight && spaceAbove>spaceBelow)
        pop.style.top=(ta.offsetTop+top-pop.offsetHeight-4)+'px';
      return;
    }
    pop.style.maxHeight='';
    const above = ta.offsetTop + top - pop.offsetHeight - 4;
    if (pop.getBoundingClientRect().bottom > room && above >= 0) pop.style.top = above + 'px';
  }
  let popKind = '@';
  function updatePop() {
    const pos = ta.selectionStart;
    const before = ta.value.slice(0, pos);
    let m = /(?:^|[\s(])@([^\s@]{0,24})$/.exec(before);
    let kind = '@';
    if (!m) {
      m = /(?:^|\s)\/([^\s/]{0,40})$/.exec(before);
      kind = '/';
    }
    if (!m) return closePop();
    const q = m[1].toLowerCase();
    popKind = kind;
    popStart = pos - q.length - 1;
    const base = kind === '@' ? atItems() : slashItems();
    popItems = kind === '/' ? searchItems(base,q,it=>it.template) : base.filter((it) => !q || it.label.toLowerCase().includes(q));
    if (kind === '/') popIndex = 0;
    if (q && kind === '@') {
      const rank = (it) => (it.label.toLowerCase().startsWith(q) ? 0 : 1);
      popItems.sort((a, b) => rank(a) - rank(b));
      const key = '@' + q,
        exact = expand(key);
      if (kind === '@' && exact !== key) {
        popItems = popItems.filter((it) => it.text !== exact);
        popItems.unshift({ label: key + ' · ' + exact, text: exact });
      }
    }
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
  ta.addEventListener('input', (e) => {
    const beforeExpansion = ta.value;
    if (!shortcut(e)) expandTyped(e);
    if (beforeExpansion !== ta.value) expandedInputs.add(e);
    popIndex = 0;
    updatePop();
    refreshInfo();
    suggest();
  });
  ta.addEventListener('click', () => {
    updatePop();
    suggest();
  });
  let hideSuggestions;
  ta.addEventListener('focus', () => clearTimeout(hideSuggestions));
  ta.addEventListener('blur', () => {
    strip.hidden = true;
    clearTimeout(hideSuggestions);
    hideSuggestions = setTimeout(() => {
      if (document.activeElement !== ta) closePop();
    }, 120);
  });
  ta.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Tab' && !e.shiftKey && acceptSuggestion()) {
      e.preventDefault();
      return;
    }
    if (['Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))
      strip.hidden = true;
    if ((pop.hidden || !popItems.length) && ['Enter', 'Tab'].includes(e.key) && ta.selectionStart === ta.selectionEnd) {
      const old = ta.value;
      completeTail();
      if (old !== ta.value) {
        e.preventDefault();
        closePop();
        refreshInfo();
        schedule();
        queueCheck();
        return;
      }
    }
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
    $('ed-info').textContent =
      words +
      T(' Wörter', ' mots') +
      (open
        ? ' · ' + open + (open === 1 ? T(' offenes Feld', ' champ vide') : T(' offene Felder', ' champs vides'))
        : '');
    $('next-field').disabled = !open;
  }

  // ---------- Bausteine-Liste ----------
  let activeCat = '';
  let search = '';
  const sortedTemplates = () =>
    [...templates].sort(
      (a, b) =>
        favourites.has(b.id) - favourites.has(a.id) ||
        (counts.get(b.id) || 0) - (counts.get(a.id) || 0) ||
        frequency(b) - frequency(a) || stringsAlike(a.title, b.title)
    );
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
    chip(T('Alle', 'Tous'), '');
    for (const id of catIds()) chip(catName(id), id);
    box.append(
      el('button', {
        type: 'button',
        class: 'chip edit',
        text: T('✎ Kategorien', '✎ Catégories'),
        onclick: openCategories
      })
    );
  }
  function renderLibrary() {
    renderChips();
    const q = search.toLowerCase();
    const list = searchItems(sortedTemplates().filter(t=>!activeCat || t.category===activeCat),q,t=>t);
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
            title: T('In den Text einfügen', 'Insérer dans le texte'),
            text: t.title + (t.shortcut ? '   · ;' + t.shortcut : ''),
            onclick: () => {
              const pos = ta.selectionStart ?? ta.value.length;
              insertTemplate(t, ta.value ? pos : 0, ta.value ? ta.selectionEnd : 0);
            }
          }),
          el('button', {
            type: 'button',
            class: 'icon' + (fav ? ' on' : ''),
            'aria-pressed': String(fav),
            'aria-label':
              (fav
                ? T('Favorit entfernen: ', 'Retirer des favoris : ')
                : T('Als Favorit markieren: ', 'Ajouter aux favoris : ')) + t.title,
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
            'aria-label': T('Bearbeiten: ', 'Modifier : ') + t.title,
            text: '✎',
            onclick: () => openEditor(t)
          })
        )
      );
    }
    $('tpl-count').textContent = list.length + T(' von ', ' sur ') + templates.length + T(' Bausteinen', ' modèles');
  }
  $('tpl-search').oninput = (e) => {
    search = e.target.value.trim();
    renderLibrary();
  };
  function renderPersonChoice() {
    const sel = $('tpl-person');
    const prev = sel.value;
    sel.replaceChildren(
      ...people.flatMap((p, i) => (p ? [new Option(personLabel(p, i), p.id)] : [])),
      ...(people.filter(p=>p?.name.trim()).length>1 ? [new Option(T('Alle benannten Personen','Toutes les personnes nommées'),'@all')] : []),
      new Option(T('später einsetzen', 'insérer plus tard'), '')
    );
    sel.value = [...sel.options].some(o=>o.value===prev && prev) ? prev : people.find(Boolean)?.id || '';
  }

  // ---------- Baustein bearbeiten ----------
  function dialog(id, label) {
    let d = $(id);
    if (!d) {
      d = el('dialog', { id, 'aria-label': label });
      document.body.append(d);
    }
    d.setAttribute('aria-label', label);
    d.replaceChildren();
    return d;
  }
  function openEditor(t, draft) {
    const isNew = !t;
    const d = dialog('tpl-dialog', T('Baustein bearbeiten', 'Modifier le modèle'));
    d.onclose = () => {
      if (!d.open) d.replaceChildren();
    };
    const rules = { ...(t?.rules || {}) };
    const title = el('input', { id: 'e-title', maxlength: '100', value: t?.title || draft?.title || '' });
    const shortcutBox = el('input', {
      id: 'e-code',
      placeholder: ';anf',
      value: t?.shortcut ? ';' + t.shortcut : '',
      maxlength: 25
    });
    const category = el('select', { id: 'e-cat' });
    for (const id of catIds()) category.append(new Option(catName(id), id));
    category.value = t ? t.category : activeCat && catIds().includes(activeCat) ? activeCat : 'custom';
    if (!category.value) category.value = catIds()[0];
    const body = el('textarea', {
      id: 'e-body',
      rows: '9',
      spellcheck: 'false',
      placeholder: T('Am {{Datum}} um {{Uhrzeit}} wurde {{Person}} …', 'Le {{Date}} à {{Heure}}, {{Personne}} …')
    });
    body.value = t?.body || draft?.body || '';
    const ruleBox = el('div', { class: 'rules' });
    const drawRules = () => {
      ruleBox.replaceChildren();
      const fs = fieldsOf(body.value);
      if (!fs.length) {
        ruleBox.append(
          el('p', {
            class: 'muted small',
            text: T(
              'Noch keine Felder. Mit {{Name}} legst du eine Lücke an.',
              'Aucun champ. Utilisez {{Nom}} pour en ajouter un.'
            )
          })
        );
        return;
      }
      ruleBox.append(el('p', { class: 'muted small', text: T('Felder dieses Bausteins:', 'Champs de ce modèle :') }));
      for (const f of fs) {
        const k = K(f);
        const sel = el('select', { 'aria-label': T('Regel für Feld ', 'Règle du champ ') + f });
        sel.append(new Option('normal', ''), new Option(T('Pflichtfeld', 'Obligatoire'), 'must'));
        if (CONTEXT.includes(k))
          sel.append(new Option(T('automatisch aus Kopfdaten', 'Remplir depuis l’en-tête'), 'auto'));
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
        text: T('Speichern', 'Enregistrer'),
        onclick: () => {
          const next = {
            id: t?.id || uid(),
            title: title.value.trim(),
            body: body.value.trim(),
            category: category.value
          };
          const r = cleanRules(rules);
          const live = new Set(fieldsOf(next.body).map(K));
          for (const k of Object.keys(r)) if (!live.has(k)) delete r[k];
          if (Object.keys(r).length) next.rules = r;
          if (!validT(next)) {
            err.textContent = T('Titel und Text werden gebraucht.', 'Titre et texte obligatoires.');
            return;
          }
          const code = shortcutBox.value.trim().replace(/^;/, '').toLowerCase();
          if (code) {
            if (!/^[a-z0-9_-]{1,24}$/.test(code) || templates.some((x) => x.id !== next.id && x.shortcut === code)) {
              err.textContent = T('Ungültiges oder belegtes Kürzel.', 'Raccourci incorrect ou déjà utilisé.');
              return;
            }
            next.shortcut = code;
          }
          if ([next.title, next.body, code].some(sensitive)) {
            err.textContent = T(
              'Mögliche Falldaten. Bitte durch neutrale Felder ersetzen.',
              'Données possibles du dossier. Remplacez-les par des champs neutres.'
            );
            return;
          }
          if (isNew) templates.push(next);
          else templates[templates.findIndex((x) => x.id === t.id)] = next;
          d.close();
          saveTemplates();
          say(T('Baustein gespeichert.', 'Modèle enregistré.'));
        }
      })
    );
    if (!isNew)
      foot.append(
        el('button', {
          type: 'button',
          class: 'danger',
          text: T('Löschen', 'Supprimer'),
          onclick: () => {
            if (!confirm(T('Baustein «', 'Modèle «') + t.title + T('» löschen?', '» supprimer ?'))) return;
            templates = templates.filter((x) => x.id !== t.id);
            favourites.delete(t.id);
            saveFavs();
            d.close();
            saveTemplates();
          }
        })
      );
    foot.append(
      el('button', { type: 'button', class: 'ghost', text: T('Abbrechen', 'Annuler'), onclick: () => d.close() })
    );
    d.append(
      el('h2', {
        text: isNew ? T('Neuer Baustein', 'Nouveau modèle') : T('Baustein bearbeiten', 'Modifier le modèle')
      }),
      el('label', {}, T('Titel', 'Titre'), title),
      el('label', {}, T('Kürzel + Leertaste (optional)', 'Raccourci + espace (facultatif)'), shortcutBox),
      el('label', {}, T('Kategorie', 'Catégorie'), category),
      el('label', {}, T('Text', 'Texte'), body),
      el('p', {
        class: 'muted small',
        text: T(
          '{{Feld}} ist eine Lücke. Schreibe den Text in der männlichen Form: bei einer weiblichen Person wird er automatisch angepasst. Mit [[?Titel]]…[[/]] machst du Teile optional.',
          '{{Champ}} marque un espace à remplir. Rédigez au masculin pour permettre l’adaptation au féminin. [[?Titre]]…[[/]] délimite une partie facultative.'
        )
      }),
      el('details',{},el('summary',{text:T('Verknüpfungen und Varianten','Liens et variantes')}),
        el('p',{text:T('[[;anf]] fügt den Baustein mit Kürzel ;anf ein. {{vor Ort|telefonisch}} bietet eine Auswahl. {{Rolle}}, {{Rolle-akk}} und {{Rolle-dat}} verwenden die gewählte Person. [[form:er|sie|sie]] schaltet zwischen Einzahl und Mehrzahl um.',
        '[[;deb]] insère le modèle ;deb. {{sur place|par téléphone}} propose un choix. {{rôle}} et {{rôle-à}} utilisent la personne sélectionnée. [[form:il|elle|ils|elles]] adapte le nombre et le genre.')})),
      ...(draft?.notes?.length
        ? [el('div', { class: 'draft-notes' }, ...draft.notes.map((n) => el('p', { class: 'muted small', text: n })))]
        : []),
      ruleBox,
      err,
      foot
    );
    d.showModal();
    title.focus();
  }
  $('tpl-new').onclick = () => openEditor(null);

  // ---------- Baustein aus eigenem Text ----------
  // Falldaten (Namen, Datum, Ort …) werden zu Lücken, damit im Baustein keine Falldaten bleiben.
  function makeTemplate(source) {
    const c = ctx();
    const pairs = [];
    const add = (value, field) => {
      value = (value || '').trim();
      if (value.length >= 2) pairs.push([value, field]);
    };
    let n = 0;
    const persons = people.filter(Boolean);
    for (const p of persons) {
      const nameParts = p.name.trim().split(/[,\s]+/);
      n++;
      const suffix = n > 1 ? ' ' + n : '';
      if (personalia(p) !== p.name.trim()) add(personalia(p), T('Personalien', 'Identité') + suffix);
      add(p.name, T('Person', 'Personne') + suffix);
      for (const x of nameParts) if (x.length >= 2) add(x, T('Person', 'Personne') + suffix);
      add(p.birth, T('Geburtsdatum', 'Date de naissance') + suffix);
      add(p.address, T('Anschrift', 'Adresse') + suffix);
      add(p.contact, T('Telefon', 'Téléphone') + suffix);
    }
    for (const { old } of previousNames)
      for (const part of [old, ...old.split(/\s+/)]) add(part, T('Früherer Name', 'Ancien nom'));
    add(val('h-number'), T('Aktenzeichen', 'Référence'));
    add(c.az, T('Aktenzeichen', 'Référence'));
    add(c.date, T('Datum', 'Date'));
    add(c.time, T('Uhrzeit', 'Heure'));
    add(c.place, T('Ort', 'Lieu'));
    add(c.officer, T('Amtierende(r)', 'Agent(e)'));
    for (const token of c.officer.split(/[,\s]+/)) if (token.length > 2) add(token, T('Amtierende(r)', 'Agent(e)'));
    vehicles.filter(Boolean).forEach((v, i) => add(v.text, T('Fahrzeug', 'Véhicule') + (i ? ' ' + (i + 1) : '')));
    objects.filter(Boolean).forEach((o, i) => add(o.text, T('Gegenstand', 'Objet') + (i ? ' ' + (i + 1) : '')));
    pairs.sort((a, b) => b[0].length - a[0].length);
    let body = expand(source);
    const done = [];
    for (const [value, field] of pairs) {
      const rx = new RegExp('(?<![\\p{L}\\p{N}])' + escRx(value) + '(?![\\p{L}\\p{N}])', 'giu');
      if (!rx.test(body)) continue;
      body = body
        .split(/(\{\{[^{}]+\}\})/g)
        .map((s, i) => (i % 2 ? s : s.replace(rx, '{{' + field + '}}')))
        .join('');
      // a full name followed by its own name part ("{{Person}} {{Person}}") collapses to one field
      body = body.split('{{' + field + '}} {{' + field + '}}').join('{{' + field + '}}');
      done.push('«' + value + '» → {{' + field + '}}');
    }
    const notes = [];
    if (done.length) notes.push(T('Ersetzt: ', 'Remplacé : ') + done.join(', '));
    else
      notes.push(
        T(
          'Keine Falldaten im Text gefunden. Lücken bei Bedarf mit {{Name}} von Hand einfügen.',
          'Aucune donnée du dossier trouvée. Ajoutez des champs avec {{Nom}} si nécessaire.'
        )
      );
    if (persons.some((p) => p.gender === 'f'))
      notes.push(
        T(
          'Hinweis: Bausteine in der männlichen Form speichern. Bei weiblichen Personen passt die App den Text beim Einfügen selbst an.',
          'Remarque : enregistrez le modèle au masculin ; l’adaptation au féminin se fait à l’insertion.'
        )
      );
    notes.push(
      T(
        'Bitte prüfen, ob noch Namen oder andere Falldaten im Text stehen.',
        'Vérifiez qu’aucune autre donnée du dossier ne reste dans le texte.'
      )
    );
    return { body, notes };
  }
  const escRx = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  $('to-template').onclick = () => {
    const text = ta.value;
    let a = ta.selectionStart,
      b = ta.selectionEnd;
    if (a === b) {
      a = a ? text.lastIndexOf('\n', a - 1) + 1 : 0;
      b = text.indexOf('\n', b);
      if (b < 0) b = text.length;
    }
    const source = text.slice(a, b).trim();
    if (!source)
      return say(
        T(
          'Zuerst Text markieren oder in einen Absatz klicken.',
          'Sélectionnez d’abord un texte ou cliquez dans un paragraphe.'
        )
      );
    const { body, notes } = makeTemplate(source);
    openEditor(null, { title: '', body, notes });
  };

  // ---------- Kategorien verwalten ----------
  function openCategories() {
    const d = dialog('cat-dialog', T('Kategorien verwalten', 'Gérer les catégories'));
    const draw = () => {
      d.replaceChildren(el('h2', { text: T('Kategorien verwalten', 'Gérer les catégories') }));
      const list = el('ul', { class: 'cat-list' });
      for (const id of catIds()) {
        const input = el('input', {
          value: catName(id),
          maxlength: '40',
          'aria-label': T('Name der Kategorie ', 'Nom de la catégorie ') + catName(id)
        });
        const rename = () => {
          const n = input.value.trim();
          if (!n || n === catName(id)) return;
          if (sensitive(n)) return alert(T('Bitte ohne Falldaten.', 'Sans données de dossier.'));
          if (ORIG[id]) cat.renamed[id] = n;
          else cat.custom.find((c) => c.id === id).name = n;
          saveCats();
          renderLibrary();
          draw();
        };
        input.onkeydown = (e) => e.key === 'Enter' && (e.preventDefault(), rename());
        const row = el(
          'li',
          {},
          input,
          el('button', { type: 'button', class: 'ghost', text: T('Umbenennen', 'Renommer'), onclick: rename })
        );
        if (id !== 'custom')
          row.append(
            el('button', {
              type: 'button',
              class: 'danger',
              text: T('Löschen', 'Supprimer'),
              onclick: () => {
                const used = templates.filter((t) => t.category === id).length;
                if (
                  !confirm(
                    T('Kategorie «', 'Catégorie «') +
                      catName(id) +
                      T('» löschen?', '» supprimer ?') +
                      (used
                        ? ' ' +
                          used +
                          T(' Bausteine wandern nach «', ' modèles déplacés vers «') +
                          catName('custom') +
                          '».'
                        : '')
                  )
                )
                  return;
                for (const t of templates) if (t.category === id) t.category = 'custom';
                if (ORIG[id]) {
                  cat.deleted.push(id);
                  delete cat.renamed[id];
                } else cat.custom = cat.custom.filter((c) => c.id !== id);
                saveCats();
                LS.set(keyFor(lang), templates);
                backup?.changed();
                renderLibrary();
                draw();
              }
            })
          );
        list.append(row);
      }
      const add = el('input', {
        id: 'cat-new',
        maxlength: '40',
        placeholder: T('Neue Kategorie', 'Nouvelle catégorie')
      });
      const addIt = () => {
        const n = add.value.trim();
        if (!n) return;
        if (sensitive(n)) return alert(T('Bitte ohne Falldaten.', 'Sans données de dossier.'));
        cat.custom.push({ id: 'c-' + Math.random().toString(36).slice(2, 8), name: n });
        saveCats();
        renderLibrary();
        draw();
        $('cat-new').focus();
      };
      add.onkeydown = (e) => e.key === 'Enter' && (e.preventDefault(), addIt());
      d.append(
        list,
        el(
          'div',
          { class: 'cat-add' },
          el('label', { class: 'sr', for: 'cat-new' }, T('Neue Kategorie', 'Nouvelle catégorie')),
          add,
          el('button', { type: 'button', text: T('Hinzufügen', 'Ajouter'), onclick: addIt })
        ),
        el(
          'div',
          { class: 'dlg-foot' },
          el('button', {
            type: 'button',
            class: 'ghost',
            text: T('Standardnamen wiederherstellen', 'Rétablir les noms par défaut'),
            onclick: () => {
              cat.renamed = {};
              cat.deleted = [];
              saveCats();
              renderLibrary();
              draw();
            }
          }),
          el('button', { type: 'button', text: 'Schließen', onclick: () => d.close() })
        )
      );
    };
    draw();
    d.showModal();
  }

  // ---------- Sichern / Laden ----------
  const defaultsFor = (l) =>
    [...(l === 'de' ? deDefaults : frDefaults), ...smartDefaults[l]].map((t) => norm({ ...t }));
  const storedTemplates = (l) => {
    const saved = LS.get(keyFor(l), null);
    return Array.isArray(saved) && saved.length && saved.every(validT) ? saved : null;
  };
  // backup format 2: both languages, favourites and categories
  function backupData() {
    const t = {},
      f = {};
    for (const l of ['de', 'fr']) {
      t[l] = l === lang ? templates : storedTemplates(l) || defaultsFor(l);
      f[l] = l === lang ? [...favourites] : LS.get(favKey(l), []);
    }
    return {
      app: 'PoliceReport',
      format: 2,
      saved: new Date().toISOString(),
      categories: cat,
      templates: t,
      favourites: f
    };
  }
  // Accepts format 2 and the older one-language files. Merges by id; returns the number of templates.
  function applyBackup(data) {
    const byLang = Array.isArray(data)
      ? { [lang]: data }
      : Array.isArray(data?.templates)
        ? { [['de', 'fr'].includes(data.lang) ? data.lang : lang]: data.templates }
        : data?.templates && typeof data.templates === 'object'
          ? data.templates
          : null;
    if (!byLang) throw new Error('bad');
    const langs = Object.keys(byLang).filter((l) => ['de', 'fr'].includes(l) && Array.isArray(byLang[l]));
    if (!langs.length || !langs.every((l) => byLang[l].every(validT))) throw new Error('bad');
    const c = !Array.isArray(data) && data.categories;
    if (
      langs.some((l) =>
        byLang[l].some((x) => [x.title, x.body, x.shortcut].some((v) => typeof v === 'string' && sensitive(v)))
      ) ||
      (Array.isArray(c?.custom) && c.custom.some((x) => typeof x?.name === 'string' && sensitive(x.name))) ||
      Object.values(c?.renamed || {}).some((v) => typeof v === 'string' && sensitive(v))
    )
      throw Error('privacy');
    if (c && typeof c === 'object') {
      for (const x of Array.isArray(c.custom) ? c.custom : [])
        if (
          x &&
          /^c-[a-z0-9]{4,12}$/.test(x.id) &&
          typeof x.name === 'string' &&
          x.name.trim() &&
          !cat.custom.some((y) => y.id === x.id)
        )
          cat.custom.push({ id: x.id, name: x.name.trim().slice(0, 40) });
      for (const [k, n] of Object.entries(c.renamed || {}))
        if (ORIG[k] && typeof n === 'string' && n.trim() && !cat.renamed[k]) cat.renamed[k] = n.trim().slice(0, 40);
      LS.set(CAT_KEY, cat);
    }
    let count = 0;
    for (const l of langs) {
      const list = l === lang ? templates : (storedTemplates(l) || defaultsFor(l)).map(norm);
      for (const x of byLang[l]) {
        const t = norm({ ...x, id: typeof x.id === 'string' && x.id.length <= 64 ? x.id : uid() });
        const i = list.findIndex((y) => y.id === t.id);
        if (i < 0) list.push(t);
        else list[i] = t;
        count++;
      }
      LS.set(keyFor(l), list);
      const fav = data?.favourites?.[l];
      if (Array.isArray(fav))
        LS.set(favKey(l), [...new Set([...LS.get(favKey(l), []), ...fav.filter((x) => typeof x === 'string')])]);
    }
    loadTemplates();
    renderLibrary();
    return count;
  }
  const downloadBackup = () =>
    download(
      'PoliceReport-Bausteine-' + new Date().toISOString().slice(0, 10) + '.json',
      JSON.stringify(backupData(), null, 2),
      'application/json'
    );
  $('tpl-export').onclick = downloadBackup;
  function download(name, data, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = el('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  backup = PRBackup.attach({
    $,
    el,
    T,
    say,
    data: backupData,
    apply: applyBackup,
    download: downloadBackup,
    hasOwn: () => !!(storedTemplates('de') || storedTemplates('fr'))
  });

  // ---------- Personen / Fahrzeuge / Gegenstände ----------
  const GENDERS = [
    ['', 'offen'],
    ['m', 'männlich'],
    ['f', 'weiblich']
  ];
  function renderPeople() {
    const box = $('people');
    box.replaceChildren();
    if (!people.some(Boolean))
      box.append(
        el('p', {
          class: 'muted small',
          text: T(
            'Noch keine Person. Mit «+ Person» anlegen, dann steht sie bei @ und bei den Bausteinen bereit.',
            'Ajoutez une personne avec «+ Personne» pour l’utiliser avec @ et les modèles.'
          )
        })
      );
    people.forEach((p, i) => {
      if (!p) return;
      const field = (label, key, extra = {}) =>
        el(
          'label',
          {},
          label,
          el('input', {
            value: p[key],
            onfocus: (e) => {
              e.target.dataset.old = p[key].trim();
            },
            onchange: (e) => {
              if (key === 'name') nameChanged(p, e.target.dataset.old);
            },
            autocomplete: 'off',
            ...extra,
            oninput: (e) => {
              p[key] = e.target.value;
              if (key === 'name') renderPersonChoice();
            }
          })
        );
      const sel = el('select', { 'aria-label': T('Geschlecht von SUB', 'Sexe de SUB') + (i + 1) });
      for (const [v, l] of lang === 'fr'
        ? [
            ['', 'non précisé'],
            ['m', 'masculin'],
            ['f', 'féminin']
          ]
        : GENDERS)
        sel.append(new Option(l, v));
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
              'aria-label': 'SUB' + (i + 1) + T(' entfernen', ' retirer'),
              text: '✕',
              onclick: () => {
                if (p.name.trim() && !confirm('SUB' + (i + 1) + ' (' + p.name + T(') entfernen?', ') retirer ?')))
                  return;
                if (p.name.trim()) previousNames.push({ id: p.id, old: p.name.trim(), next: '' });
                people[i] = null;
                renderPeople();
                renderPersonChoice();
              }
            })
          ),
          field(T('Name (Nachname Vorname)', 'Nom et prénom'), 'name', { id: 'p-name-' + i }),
          el('label', {}, T('Geschlecht', 'Sexe'), sel),
          field(T('Rolle', 'Rôle'), 'role', {
            placeholder: T('z. B. Beschuldigter, Zeuge, Dolmetscher', 'Ex. prévenu, témoin, interprète')
          }),
          field(T('Geburtsdatum', 'Date de naissance'), 'birth', { id: 'p-birth-' + i }),
          field(T('Anschrift', 'Adresse'), 'address'),
          field(T('Telefon / Kontakt', 'Téléphone / contact'), 'contact')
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
      arr.forEach(
        (r, i) =>
          r &&
          box.append(
            el(
              'div',
              { class: 'record' },
              el(
                'label',
                {},
                prefix + (i + 1),
                el('input', {
                  value: r.text,
                  autocomplete: 'off',
                  placeholder: label,
                  oninput: (e) => (r.text = e.target.value)
                })
              ),
              el('button', {
                type: 'button',
                class: 'icon',
                'aria-label': prefix + (i + 1) + T(' entfernen', ' retirer'),
                text: '✕',
                onclick: () => {
                  arr[i] = null;
                  renderRecords();
                }
              })
            )
          )
      );
    mk(vehicles, 'FZG', T('z. B. VW Golf, schwarz, BE 123456', 'Ex. VW Golf noire, BE 123456'));
    mk(objects, 'GEG', T('z. B. Mobiltelefon Samsung (rot)', 'Ex. téléphone Samsung (rouge)'));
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
    return expand(ta.value)
      .replace(/[ \t]+\n/g, '\n')
      .trim();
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
    const tokens = text.match(tokenRx) || [];
    const msgs = [];
    if (mustOpen.length)
      msgs.push(T('Pflichtfelder offen: ', 'Champs obligatoires vides : ') + [...new Set(mustOpen)].join(', '));
    if (open.length > mustOpen.length)
      msgs.push(open.length - mustOpen.length + T(' offene Felder {{…}}', ' champs vides {{…}}'));
    if (tokens.length)
      msgs.push(T('Nicht aufgelöste Kürzel: ', 'Raccourcis non résolus : ') + [...new Set(tokens)].join(', '));
    return msgs;
  }
  function checkedOutput() {
    if (invalidHeader().length) {
      reviewReport();
      return null;
    }
    const text = finalText();
    if (!text) {
      say(T('Es gibt noch keinen Text.', 'Le texte est vide.'));
      return null;
    }
    const msgs = problems(text);
    if (msgs.length && !confirm(msgs.join('\n') + T('\n\nTrotzdem fortfahren?', '\n\nContinuer malgré tout ?')))
      return null;
    return text;
  }
  $('do-print').onclick = () => {
    const text = checkedOutput();
    if (text === null) return;
    const sheet = $('print-sheet');
    sheet.replaceChildren();
    for (const [line, bold] of headerLines())
      sheet.append(el(bold ? 'h2' : 'p', { class: bold ? '' : 'meta', text: line }));
    sheet.append(el('div', { class: 'body', text }));
    if (signLine()) sheet.append(el('p', { class: 'sign', text: signLine() }));
    window.print();
  };
  $('do-copy').onclick = async () => {
    const text = checkedOutput();
    if (text === null) return;
    try {
      const plain = prefs.clean ? text.replace(/[ \t]+$/gm,'').replace(/\n{3,}/g,'\n\n') : text;
      if (prefs.rich && navigator.clipboard.write && window.ClipboardItem) {
        const node=el('div',{text:plain});
        Object.assign(node.style,{whiteSpace:'pre-wrap',fontFamily:prefs.face,lineHeight:prefs.spacing});
        await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([plain],{type:'text/plain'}),
          'text/html':new Blob([node.outerHTML],{type:'text/html'})})]);
      } else await navigator.clipboard.writeText(plain);
      say(T('Text kopiert.', 'Texte copié.'));
    } catch {
      say(T('Kopieren nicht möglich.', 'Copie impossible.'));
    }
  };
  const reportHints = (s, l) => [...PRHints.reportHints(s, l), ...Studio.checks(s, l, people, vehicles)];
  const { wordPattern, uppercaseWords, keepCase, quoteSpans } = PRGuard;
  const changedFacts = (before, after) =>
    PRGuard.changedFacts(before, after, {
      lang,
      names: [
        ...people.filter(Boolean).flatMap((p) => [p.name, p.address, p.contact]),
        ctx().officer,
        ...vehicles.filter(Boolean).map((v) => v.text)
      ],
      place: ctx().place
    });
  const signLine = () => (ctx().officer ? T('Amtierende(r): ', 'Agent(e) : ') + ctx().officer : '');
  const buildDocx = (text) => PRWord.buildDocx(text, headerLines(), signLine(), prefs);
  $('do-word').onclick = async () => {
    const text = checkedOutput();
    if (text === null) return;
    const name = T('Protokoll.docx', 'Rapport.docx');
    download(name, await buildDocx(text), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    say(T('Word-Datei erstellt.', 'Fichier Word créé.'));
  };

  // ---------- Neu / Sprache ----------
  $('new-report').onclick = () => resetReport(false);
  function resetReport(saved) {
    if (
      !saved && dirty() &&
      !confirm(
        T(
          'Alles löschen und neu beginnen? Der aktuelle Text geht verloren.',
          'Tout effacer et recommencer ? Le texte actuel sera perdu.'
        )
      )
    )
      return;
    resetAuto();
    closeAssistant(true);
    stopDraft();
    session?.clear();
    resetWorkspace();
    closePop();
    popItems = [];
    pop.replaceChildren();
    $('print-sheet').replaceChildren();
    ta.value = '';
    stack().text = '';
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
    draft?.notify();
    say(T('Neues Protokoll.', 'Nouveau rapport.'));
    ta.focus();
  };
  const captions = {
    '● nicht gesichert': '● non sauvegardé',
    'Jetzt sichern': 'Sauvegarder',
    'Sicherung laden': 'Charger une sauvegarde',
    'Kopie herunterladen': 'Télécharger une copie',
    'Gesichert werden nur Bausteine, Favoriten und Kategorien, nie Falldaten.':
      'Seuls les modèles, favoris et catégories sont sauvegardés, jamais les données du dossier.',
    'Bausteine wiederherstellen': 'Restaurer les modèles',
    'Als Baustein': 'Comme modèle',
    'Markierten Text oder aktuellen Absatz als Baustein speichern':
      'Enregistrer la sélection ou le paragraphe comme modèle',
    'Auto-Ersetzungen löschen': 'Effacer les remplacements',
    Korrekturvorschläge: 'Propositions de correction',
    'KI umformulieren': 'Reformuler IA',
    'Letzte Korrektur zurücknehmen': 'Annuler la dernière correction',
    'Schrift verkleinern': 'Réduire le texte',
    'Schrift vergrößern': 'Agrandir le texte',
    'Text suchen': 'Rechercher',
    Zurück: 'Précédent',
    Weiter: 'Suivant',
    Rückgängig: 'Annuler',
    'Alle anzeigen': 'Tout afficher',
    'Nächstes Feld': 'Champ suivant',
    Schreibassistent: 'Assistant de rédaction',
    Schließen: 'Fermer',
    'Kopfdaten anzeigen': 'Afficher l’en-tête',
    'Sprache des Protokolls': 'Langue du rapport',
    'Neues Protokoll': 'Nouveau rapport',
    Ansicht: 'Affichage',
    Bausteine: 'Modèles',
    Falldaten: 'Données',
    Fokus: 'Concentration',
    Sprachprüfung: 'Correction',
    Kopfdaten: 'En-tête',
    Aktenzeichen: 'Référence',
    'Aktenzeichen Jahr': 'Année du dossier',
    'Aktenzeichen Nummer (6 Ziffern)': 'Numéro du dossier (6 chiffres)',
    Datum: 'Date',
    Uhrzeit: 'Heure',
    Ort: 'Lieu',
    'Amtierende(r)': 'Agent(e)',
    Jetzt: 'Maintenant',
    'Heutiges Datum und aktuelle Uhrzeit einsetzen': 'Insérer la date et l’heure actuelles',
    '+ Neu': '+ Nouveau',
    'Bausteine suchen': 'Rechercher un modèle',
    'Bausteine suchen …': 'Rechercher un modèle …',
    Kategorien: 'Catégories',
    'Für Person': 'Pour',
    'Sichern & Laden': 'Sauvegarde et import',
    'Vorlagen als Datei sichern oder wieder einlesen. Keine Falldaten in Vorlagen speichern.':
      'Exporter ou importer des modèles. Ne pas y enregistrer de données de dossier.',
    'Vorlagen sichern': 'Exporter',
    'Vorlagen laden': 'Importer',
    Protokolltext: 'Texte du rapport',
    'Nächstes offenes Feld': 'Champ suivant',
    Vorschläge: 'Suggestions',
    Drucken: 'Imprimer',
    'Word-Datei': 'Fichier Word',
    Kopieren: 'Copier',
    Personen: 'Personnes',
    '+ Person': '+ Personne',
    'Fahrzeuge & Gegenstände': 'Véhicules et objets',
    '+ Fahrzeug': '+ Véhicule',
    '+ Gegenstand': '+ Objet',
    Mit: 'Utiliser',
    'im Text einfügen. Die letzte Sitzung wird ohne Passwort automatisch wieder geöffnet, sofern kein Passwortmodus aktiv ist.':
      'pour insérer des données. La dernière session se rouvre automatiquement sauf en mode avec mot de passe.',
    'Protokolle schreiben · persönliches Hilfsmittel, nicht für den dienstlichen Einsatz ·':
      'Rédaction · outil personnel, hors usage professionnel ·',
    'TT.MM.JJJJ': 'JJ.MM.AAAA'
  };
  const translateUI = [];
  for (const node of document.querySelectorAll('body *:not(script)')) {
    for (const child of node.childNodes) {
      if (child.nodeType !== 3) continue;
      const orig = child.data,
        key = orig.trim();
      if (captions[key]) translateUI.push(() => (child.data = T(orig, orig.replace(key, captions[key]))));
    }
    for (const key of ['placeholder', 'title', 'aria-label']) {
      const orig = node.getAttribute(key);
      if (captions[orig]) translateUI.push(() => node.setAttribute(key, T(orig, captions[orig])));
    }
  }
  function setLang(l) {
    closeAssistant(true);
    lang = l;

    document.documentElement.setAttribute('data-lang', l);
    $('lang-de').setAttribute('aria-pressed', String(l === 'de'));
    $('lang-fr').setAttribute('aria-pressed', String(l === 'fr'));
    ta.setAttribute('lang', l);
    document.documentElement.lang = l;
    document.title = T('PoliceReport 4.0 · Protokoll schreiben', 'PoliceReport 4.0 · Rédiger un rapport');
    translateUI.forEach((fn) => fn());
    ta.placeholder = T(
      'Hier losschreiben …\n\n@ Falldaten   ·   / Bausteine   ·   Tab Ergänzung   ·   F7 Prüfung',
      'Commencez à écrire …\n\n@ pour les données  ·  / pour les modèles  ·  Tab pour compléter   ·   F7 Correction'
    );
    if (matchMedia('(pointer: coarse)').matches || narrow())
      ta.placeholder = T('Hier losschreiben …\n\n@ Falldaten  ·  / Bausteine', 'Commencez à écrire …\n\n@ Données  ·  / Modèles');
    handover?.relabel();
    $('draft').textContent = draft?.active() ? T('Entwurf aktiv', 'Sauvegarde active') : T('Entwurf', 'Brouillon');
    draft?.notify();
    queueCheck(0);
    updateReady();
    refreshInfo();
    renderPeople();
    renderRecords();
    renderPersonChoice();
    closePop();
    loadTemplates();
    strip.hidden = true;
    renderDesk();
    renderLibrary();
    backup?.refresh();
  }
  $('lang-de').onclick = () => setLang('de');
  $('lang-fr').onclick = () => setLang('fr');
  window.addEventListener('beforeunload', (e) => {
    if (dirty()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // Numbered slots are never reassigned during a report.
  const tokenRx =
    /(?<![\p{L}\p{N}_@])(?:@?(?:SUB|FZG|GEG)\d+|@P\d+|@(?:AZ|D|T|O|N))(?:(?:\.(?:Name|Vorname|geb|adr|tel|Anrede|er|Personalien|N|V|P|R|A|G|BA|BD|B|IHM|IHN|SEIN)))?(?![\p{L}\p{N}_])/giu;
  function resolveToken(raw) {
    let [key, part] = raw.toUpperCase().replace(/^@/, '').split('.');
    const n = Number(key.match(/\d+$/)?.[0]) - 1;
    if (!Number.isInteger(n))
      return part ? raw : ctx()[{ AZ: 'az', D: 'date', T: 'time', O: 'place', N: 'officer' }[key]] || raw;
    if (/^(FZG|GEG)/.test(key)) return part ? raw : (key.startsWith('FZG') ? vehicles : objects)[n]?.text.trim() || raw;
    const p = people[n];
    if (!p) return raw;
    part = { N: 'NAME', V: 'VORNAME', P: 'PERSONALIEN', A: 'ADR', G: 'GEB' }[part] || part;
    if (['B', 'BA', 'BD', 'ER', 'IHN', 'IHM', 'SEIN'].includes(part)) return Studio.form(p, part, lang) || raw;
    if (part === 'R') return p.role || raw;
    if (part === 'NAME' || part === 'VORNAME') {
      const name = p.name.trim(),
        i = name.includes(',') ? name.indexOf(',') : name.search(/\s/);
      return (part === 'NAME' ? (i < 0 ? name : name.slice(0, i)) : i < 0 ? '' : name.slice(i + 1).trim()) || raw;
    }
    if (part === 'PERSONALIEN') return personalia(p) || raw;
    if (lang === 'fr' && p.gender && ['ER', 'ANREDE'].includes(part))
      return part === 'ER' ? (p.gender === 'f' ? 'elle' : 'il') : p.gender === 'f' ? 'Madame' : 'Monsieur';
    const norm = 'SUB' + (n + 1) + (part ? '.' + part : '');
    const value = PRText.expandTokens(norm, people, ctx());
    return value === norm ? raw : value;
  }
  function expand(text) {
    return text.replace(tokenRx, resolveToken);
  }
  function expandTyped(e) {
    if (applying) return;
    if (e.isComposing || ta.selectionStart !== ta.selectionEnd || e.inputType?.startsWith('delete')) return;
    const end = ta.selectionStart,
      left = ta.value.slice(0, end);
    if (!e.inputType || e.data?.length > 1 || e.inputType === 'insertFromPaste') {
      const start = e.data ? Math.max(0, end - e.data.length) : 0;
      const result = expand(left.slice(start));
      if (result !== left.slice(start)) ta.setRangeText(result, start, end, 'end');
      return;
    }
    const match = left.match(/(?<![\p{L}\p{N}_@])(@?[a-zA-Z]+\d*(?:\.[a-zA-Z]+)?)([\s,;:!?)»"…]|\. )$/u);
    if (!match) return;
    const value = expand(match[1]);
    if (value !== match[1]) ta.setRangeText(value + match[2], match.index, end, 'end');
  }
  function completeTail() {
    const pos = ta.selectionStart;
    if (ta.selectionEnd !== pos) return;
    const m = ta.value.slice(0, pos).match(/(?<![\p{L}\p{N}_@])(@?[a-zA-Z]+\d*(?:\.[a-zA-Z]+)?)(\.?)$/u);
    if (m && !/[\p{L}\p{N}_]/u.test(ta.value[pos] || '')) {
      const v = expand(m[1]);
      if (v !== m[1]) ta.setRangeText(v + m[2], m.index, pos, 'end');
    }
  }
  ta.addEventListener('blur', () => {
    const old = ta.value;
    completeTail();
    if (old !== ta.value) {
      refreshInfo();
      schedule();
      queueCheck();
    }
  });
  // Ansichtsknöpfe: «gedrückt» heißt sichtbar (Kopfdaten, Bausteine, Falldaten) bzw. Fokus an
  const narrow = () => matchMedia('(max-width: 640px)').matches;
  function syncModes() {
    const c = document.body.classList;
    $('toggle-head').setAttribute('aria-pressed', String(!c.contains('compact-head')));
    $('toggle-lib').setAttribute('aria-pressed', String(!c.contains('hide-lib') && !c.contains('hide-focus')));
    $('toggle-data').setAttribute('aria-pressed', String(!c.contains('hide-data') && !c.contains('hide-focus')));
    $('toggle-focus').setAttribute('aria-pressed', String(c.contains('hide-focus')));
  }
  // Auf dem Handy: nur das gewählte Fenster zeigen und dorthin scrollen, ohne die Tastatur zu öffnen
  function showPanel(name) {
    const panel = document.querySelector(name === 'lib' ? '.lib' : '.data');
    if (narrow() && panel && !document.body.classList.contains('hide-' + name))
      requestAnimationFrame(() => panel.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    else ta.focus({ preventScroll: narrow() });
  }
  for (const name of ['lib', 'data', 'focus']) {
    const b = $('toggle-' + name);
    b.onclick = () => {
      if (name !== 'focus' && (!assistant.hidden || document.body.classList.contains('hide-focus'))) {
        closeAssistant();
        document.body.classList.remove('hide-focus', 'hide-' + name);
        syncModes();
        showPanel(name);
        return;
      }
      if (name !== 'focus' && narrow()) document.body.classList.add('hide-' + (name === 'lib' ? 'data' : 'lib'));
      document.body.classList.toggle('hide-' + name);
      syncModes();
      if (name === 'focus') ta.focus();
      else showPanel(name);
    };
  }
  document.addEventListener('keydown', (e) => {
    if (
      e.key === 'Escape' &&
      !document.querySelector('dialog[open]') &&
      !e.defaultPrevented &&
      assistant.hidden &&
      document.body.classList.contains('hide-focus')
    )
      $('toggle-focus').click();
  });
  const assistant = $('assistant'),
    results = $('results');
  let worker,
    serial = 0,
    delay,
    filter = 'all',
    ignored = new Set(),
    busy = false,
    pending = false;

  const marks = $('marks'),
    undoStack = [];

  const quick = el('div', { id: 'corrections', role: 'group' });
  quick.hidden = true;
  document.body.append(quick);
  let liveHits = [],
    liveSource = '';
  const autoWords = new Map();
  function personalFix(word) {
    const rules = LS.get('pr.rules.' + lang, []);
    const rule = Array.isArray(rules) && rules.find((x) => Array.isArray(x) && x[0] === word);
    if (
      rule &&
      canLearn(word) &&
      typeof rule[1] === 'string' &&
      canLearn(rule[1]) &&
      !protectedAt(ta.selectionStart, rule[1])
    )
      return rule[1];
  }
  function hideQuick() {
    if (!quick.hidden) {
      quick.hidden = true;
      quick.replaceChildren();
    }
  }
  function resetAuto() {
    autoWords.clear();
    $('auto-clear').hidden = true;
  }
  $('auto-clear').onclick = () => {
    resetAuto();
    ta.focus();
  };
  function canLearn(word) {
    return /^\p{L}[\p{L}\p{M}]+$/u.test(word) && !uppercaseWords(word).length;
  }

  // Apply only explicit word boundaries typed in this editor, never a pasted report.
  const expandedInputs = new WeakSet();
  const waiting = new Map();
  const common = {
    de: new Map(
      Object.entries({
        nciht: 'nicht',
        nichr: 'nicht',
        nihct: 'nicht',
        udn: 'und',
        dsa: 'das',
        dei: 'die',
        wurdee: 'wurde',
        fharzeug: 'Fahrzeug',
        fahrzueg: 'Fahrzeug',
        fahrzeugg: 'Fahrzeug',
        polzei: 'Polizei',
        poliziei: 'Polizei',
        protokol: 'Protokoll',
        geschriben: 'geschrieben',
        geschriebn: 'geschrieben',
        geruffen: 'gerufen',
        iergendwie: 'irgendwie',
        ungefair: 'ungefähr',
        wahrscheindlich: 'wahrscheinlich',
        nähmlich: 'nämlich',
        anschliesssend: 'anschließend',
        anschliessend: 'anschließend'
      })
    ),
    fr: new Map(
      Object.entries({
        véhiculle: 'véhicule',
        vehicule: 'véhicule',
        pollice: 'police',
        temoin: 'témoin',
        témion: 'témoin',
        temoins: 'témoins',
        apres: 'après',
        arrivee: 'arrivée',
        probléme: 'problème',
        beacoup: 'beaucoup',
        toujour: 'toujours',
        aujourdhui: 'aujourd’hui',
        documment: 'document',
        personnne: 'personne'
      })
    )
  };
  function spellingChoice(hit) {
    if (!hit || !['GERMAN_SPELLER_RULE', 'FR_SPELLING_RULE'].includes(hit.rule)) return;
    const word = hit.original;
    // Capitalised words may be names: only suggest them, never replace them automatically.
    if (word.length < 4 || word.length > 48 || !canLearn(word) || /^\p{Lu}/u.test(word)) return;
    const lower = word.toLowerCase();
    // Exactly one edit, including adjacent transposition.
    function near(value) {
      if (!canLearn(value)) return false;
      const v = value.toLowerCase();
      if (Math.abs(v.length - lower.length) > 1) return false;
      let i = 0;
      while (i < lower.length && lower[i] === v[i]) i++;
      if (i === lower.length && v === lower) return true;
      if (v.length !== lower.length)
        return v.slice(i + Number(v.length > lower.length)) === lower.slice(i + Number(v.length < lower.length));
      return (
        v.slice(i + 1) === lower.slice(i + 1) ||
        (lower[i] === v[i + 1] && lower[i + 1] === v[i] && lower.slice(i + 2) === v.slice(i + 2))
      );
    }
    const candidates = [...new Set(hit.suggestions)].filter(near);
    const exact = candidates.find((v) => v.toLowerCase() === lower);
    if (exact) return exact;
    if (candidates.length === 1) return candidates[0];
  }
  function protectedAt(index, word) {
    if (knownWord(word) || !canLearn(word) || word.slice(1) !== word.slice(1).toLowerCase()) return true;
    const left = ta.value.slice(0, index);
    if (
      /(?:\S*[@/:\\]|\{\{[^{}]*|\b(?:Herr|Frau|Monsieur|Madame|Firma|Société)\s+)$/iu.test(left) ||
      /\S*[@/\\]\S*$/u.test(left)
    )
      return true;
    if (quoteSpans(ta.value).some(([a, b]) => index >= a && index < b)) return true;
    const known = [...people.filter(Boolean).flatMap((p) => [p.name, p.address]), ctx().officer, ctx().place];
    return known.some((s) => s && s.toLowerCase().split(/\s+/).includes(word.toLowerCase()));
  }
  function correctAt(index, word, replacement) {
    if (
      !replacement ||
      word === replacement ||
      ta.value.slice(index, index + word.length) !== word ||
      protectedAt(index, word)
    )
      return false;
    const cursor = ta.selectionStart,
      delta = replacement.length - word.length;
    track(true);
    ta.setRangeText(replacement, index, index + word.length, 'preserve');
    if (cursor >= index + word.length) ta.setSelectionRange(cursor + delta, cursor + delta);
    track();
    rememberFix(index, word, replacement);
    undoStack.at(-1).automatic = true;
    refreshInfo();
    schedule();
    return true;
  }
  function onBoundary(e) {
    if (
      applying ||
      expandedInputs.has(e) ||
      e.isComposing ||
      !e.isTrusted ||
      ta.selectionStart !== ta.selectionEnd ||
      !['insertText', 'insertLineBreak', 'insertParagraph'].includes(e.inputType) ||
      e.data?.length > 1
    )
      return;
    const end = ta.selectionStart;
    if (e.data !== ' ') {
      const typed = ta.value.slice(0, end).match(/(?<![\p{L}\p{M}\d@/’'‐‑&-])([\p{L}\p{M}]+)[.,;:!?\n]$/u);
      if (typed) correctAt(typed.index, typed[1], autoWords.get(lang + '|' + typed[1]));
      return;
    }
    const match = ta.value.slice(0, end).match(/(?<![\p{L}\p{M}\d@/’'‐‑&-])([\p{L}\p{M}]+)([.,;:!?]? )$/u);
    if (!match || /[\p{L}\p{M}\d]/u.test(ta.value[end] || '')) return;
    const word = match[1],
      index = match.index;
    if (protectedAt(index, word)) return;
    const known = autoWords.get(lang + '|' + word) || personalFix(word);
    let commonFix = common[lang].get(word.toLowerCase());
    if (commonFix && /^\p{Lu}/u.test(word)) commonFix = commonFix[0].toUpperCase() + commonFix.slice(1);
    const live = liveHits.find((h) => h.start === index && h.original === word);
    const replacement = known || commonFix || spellingChoice(live);
    if (!correctAt(index, word, replacement) && word.length >= 4 && $('ready').dataset.ok === 'true') {
      waiting.set(index, { word, end });
      if (waiting.size > 100) waiting.delete(waiting.keys().next().value);
    }
  }
  function completeWaiting(matches, source) {
    if (!waiting.size || document.activeElement !== ta || ta.selectionStart !== ta.selectionEnd) return false;
    let changed = false;
    for (const [index, { word, end }] of [...waiting].sort((a, b) => b[0] - a[0])) {
      if (end > source.length || source.slice(0, end) !== ta.value.slice(0, end)) continue;
      waiting.delete(index);
      const hit = matches.find((h) => h.start === index && h.original === word);
      if (correctAt(index, word, spellingChoice(hit))) changed = true;
    }
    if (changed) waiting.clear();
    return changed;
  }
  ta.addEventListener('beforeinput', (e) => {
    if (
      e.isComposing ||
      ta.selectionStart !== ta.selectionEnd ||
      ta.selectionEnd !== ta.value.length ||
      e.inputType !== 'insertText'
    )
      waiting.clear();
  });
  ta.addEventListener('blur', () => waiting.clear());
  ta.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && undoStack.length) {
      e.preventDefault();
      waiting.clear();
      $('undo-fix').click();
    }
  });
  function rememberFix(start, original, replacement) {
    undoStack.push({ start, end: start + replacement.length, original: replacement, restore: original });
    if (undoStack.length > 40) undoStack.shift();
    $('undo-fix').disabled = false;
    $('undo-ai').hidden = false;
  }
  function openQuick(e, keyboard = false) {
    if (!pop.hidden || liveSource !== ta.value || !liveHits.length) return;
    const pos = ta.selectionStart;
    const marksList = Array.from(marks.querySelectorAll('mark'));
    const target = marksList.find((n) => {
      if (keyboard) return pos >= +n.dataset.start && pos <= +n.dataset.end;
      return Array.from(n.getClientRects()).some(
        (r) =>
          e.clientX >= r.left - 1 && e.clientX <= r.right + 1 && e.clientY >= r.top - 3 && e.clientY <= r.bottom + 5
      );
    });
    if (
      !target &&
      !keyboard &&
      ta.selectionStart === ta.selectionEnd &&
      marksList.some((n) => pos > +n.dataset.start && pos < +n.dataset.end)
    ) {
      return openQuick(e, true);
    }
    if (!target) {
      hideQuick();
      return;
    }
    const m = liveHits.find((h) => h.start === +target.dataset.start && h.end === +target.dataset.end);
    if (!m) return;
    e.preventDefault();
    const source = ta.value;
    const quoted = !m.allowQuote && quoteSpans(source).some(([a, b]) => m.start < b && m.end > a);
    const choices = quoted
      ? []
      : [
          ...new Set([
            ...rankedSuggestions(m).slice(0, 5),
            ...(!protectedAt(m.start, m.original) ? Studio.alternatives(m.original, lang) : [])
          ])
        ];
    quick.setAttribute('aria-label', T('Korrekturvorschläge', 'Propositions de correction'));
    quick.replaceChildren(
      el('strong', { text: m.original.slice(0, 80) || T('Textstelle', 'Passage') }),
      el('p', { text: quoted ? T('Zitat geschützt.', 'Citation protégée.') : m.message })
    );
    function replace(value, learn = false) {
      if (ta.value !== source) return hideQuick();
      if (learn) {
        autoWords.set(lang + '|' + m.original, value);
        $('auto-clear').hidden = false;
      }
      hideQuick();
      rememberFix(m.start, m.original, value);
      fix(m, value);
      ta.focus();
    }
    for (const value of choices)
      quick.append(
        el('button', { class: 'choice', text: value || T('Entfernen', 'Supprimer'), onclick: () => replace(value) })
      );
    if (canLearn(m.original) && choices[0] && canLearn(choices[0])) {
      quick.append(
        el('button', {
          class: 'learn',
          text: T('Immer ersetzen → ', 'Toujours remplacer → ') + choices[0],
          title: T('Nur in diesem Protokoll', 'Pour ce rapport uniquement'),
          onclick: () => replace(choices[0], true)
        })
      );
    }
    quick.append(
      el('button', {
        class: 'ignore',
        text: T('Ignorieren', 'Ignorer'),
        onclick: () => {
          ignored.add([m.start, m.original, m.message].join('|'));
          hideQuick();
          queueCheck(0);
          ta.focus();
        }
      })
    );
    quick.hidden = false;
    const rect = target.getBoundingClientRect();
    const x = keyboard ? rect.left : e.clientX,
      y = keyboard ? rect.bottom : e.clientY;
    quick.style.left = Math.max(6, Math.min(x - 12, innerWidth - quick.offsetWidth - 8)) + 'px';
    quick.style.top =
      Math.max(6, y + 16 + quick.offsetHeight < innerHeight ? y + 16 : y - quick.offsetHeight - 18) + 'px';
    if (keyboard) quick.querySelector('button').focus();
  }
  ta.addEventListener('click', (e) => openQuick(e));
  ta.addEventListener('contextmenu', (e) => openQuick(e));
  ta.addEventListener('keydown', (e) => {
    if (e.altKey && e.key === 'ArrowDown' && !e.defaultPrevented) openQuick(e, true);
    else {
      if (!quick.hidden && e.key === 'Escape') e.preventDefault();
      hideQuick();
    }
  });
  quick.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      hideQuick();
      ta.focus();
    }
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const buttons = Array.from(quick.querySelectorAll('button'));
      buttons[
        (buttons.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
      ].focus();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!quick.contains(e.target)) hideQuick();
  });
  document.addEventListener(
    'scroll',
    (e) => {
      if (e.target === ta) hideQuick();
    },
    true
  );
  window.addEventListener('resize', hideQuick);
  window.addEventListener(
    'wheel',
    (e) => {
      if (!quick.contains(e.target)) hideQuick();
    },
    { passive: true }
  );
  window.addEventListener(
    'touchmove',
    (e) => {
      if (!quick.contains(e.target)) hideQuick();
    },
    { passive: true }
  );

  function clearFixes() {
    $('undo-ai').hidden = true;
    undoStack.length = 0;
    $('undo-fix').disabled = true;
  }
  function syncMarks() {
    marks.style.width = ta.clientWidth + 'px';
    marks.scrollTop = ta.scrollTop;
  }
  new ResizeObserver(syncMarks).observe(ta);
  ta.addEventListener('scroll', syncMarks);
  function paint(source, hits) {
    const fragment = document.createDocumentFragment();
    let last = 0;
    for (const h of hits) {
      if (h.start < last || h.start === h.end) continue;
      fragment.append(
        source.slice(last, h.start),
        el('mark', { class: bucket(h), 'data-start': h.start, 'data-end': h.end, text: h.original })
      );
      last = h.end;
    }
    fragment.append(source.slice(last) + '\n');
    marks.replaceChildren(fragment);
    syncMarks();
  }
  let fontSize = prefs.size,
    applying = false;
  for (const [id, diff] of [
    ['larger', 1],
    ['smaller', -1]
  ]) {
    $(id).onclick = () => {
      fontSize = Math.max(14, Math.min(26, fontSize + diff));
      prefs.size=fontSize; LS.set('pr.view3',prefs);
      document.body.style.setProperty('--size', fontSize + 'px');
      $('smaller').disabled = fontSize === 14;
      $('larger').disabled = fontSize === 26;
      updateMeter();
      ta.focus();
      syncMarks();
    };
  }
  function reveal(start, end) {
    ta.focus();
    ta.setSelectionRange(start, end);
    const mirror = ta.cloneNode(false);
    mirror.removeAttribute('id');
    mirror.removeAttribute('autofocus');
    const style = getComputedStyle(ta);
    Object.assign(mirror.style, {
      position: 'fixed',
      visibility: 'hidden',
      height: '1px',
      minHeight: '0',
      width: ta.clientWidth + 'px',
      font: style.font,
      padding: style.padding,
      lineHeight: style.lineHeight,
      border: 'none',
      overflow: 'hidden'
    });
    mirror.value = ta.value.slice(0, start) + '|';
    document.body.append(mirror);
    ta.scrollTop = mirror.scrollHeight - ta.clientHeight / 2;
    mirror.remove();
  }
  const query = $('query');
  function searchText(direction) {
    if (!query.value) {
      $('found').textContent = '';
      return;
    }
    const rx = new RegExp(query.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
    const matches = Array.from(ta.value.matchAll(rx));
    if (!matches.length) {
      $('found').textContent = '0';
      return;
    }
    let i =
      direction < 0
        ? matches.findLastIndex((m) => m.index < ta.selectionStart)
        : matches.findIndex((m) => m.index >= (direction ? ta.selectionEnd : 0));
    if (i < 0) i = direction < 0 ? matches.length - 1 : 0;
    const pos = matches[i].index;
    reveal(pos, pos + matches[i][0].length);
    $('found').textContent = i + 1 + ' / ' + matches.length;
    query.focus();
  }
  $('find').onclick = () => {
    $('findbar').hidden = false;
    query.focus();
    query.select();
  };
  function endSearch() {
    query.value = '';
    if ($('replace-with')) $('replace-with').value = '';
    $('found').textContent = '';
    $('findbar').hidden = true;
  }
  $('end-find').onclick = () => {
    endSearch();
    ta.focus();
  };
  query.oninput = () => searchText(0);
  ta.addEventListener('input', () => {
    if (!applying && !$('findbar').hidden) endSearch();
  });
  query.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      $('end-find').click();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      searchText(e.shiftKey ? -1 : 1);
    }
  };
  $('next').onclick = () => searchText(1);
  $('prev').onclick = () => searchText(-1);
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      $('find').click();
    }
    if (e.key === 'F7') {
      e.preventDefault();
      $('proof').click();
    }
  });
  function fix(m, value) {
    if (ta.value.slice(m.start, m.end) !== m.original) return;
    applying = true;
    try {
      ta.setRangeText(value, m.start, m.end, 'end');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      refreshInfo();
      schedule();
      queueCheck(0);
    } finally {
      applying = false;
    }
  }
  $('undo-fix').onclick = () => {
    const m = undoStack.pop();
    if (m) {
      const pos = ta.selectionEnd;
      fix(m, m.restore);
      if (m.automatic) {
        ta.focus();
        const restored = pos >= m.end ? pos + m.restore.length - m.original.length : pos;
        ta.setSelectionRange(restored, restored);
      } else reveal(m.start, m.start + m.restore.length);
    }
    $('undo-fix').disabled = !undoStack.length;
    $('undo-ai').hidden = !undoStack.length;
  };
  $('reset-ignore').onclick = () => {
    ignored.clear();
    filter = 'all';
    queueCheck(0);
  };

  function closeAssistant(reset = false, reuse = false) {
    const filtered = filter !== 'all';
    assistant.hidden = true;
    filter = 'all';
    results.replaceChildren();
    hideQuick();
    document.body.classList.remove('reviewing');
    $('proof').setAttribute('aria-expanded', 'false');
    if (!reset) {
      if (filtered || liveSource !== ta.value) queueCheck(0);
      return;
    }
    waiting.clear();
    liveHits = [];
    liveSource = '';
    marks.replaceChildren();
    clearFixes();
    endSearch();
    $('reset-ignore').disabled = true;
    clearTimeout(delay);
    serial++;
    if (!reuse) {
      worker?.terminate();
      worker = null;
    }
    busy = pending = false;
    ignored.clear();
  }
  function rankedSuggestions(m) {
    const choices = [...new Set(m.suggestions)].filter((x) => x !== m.original);
    if (m.kind === 'formal' || !/^\p{L}{2,48}$/u.test(m.original)) return choices;
    const a = Array.from(m.original.toLowerCase());
    function score(word) {
      if (word.length > 64) return 100;
      let row = Array.from({ length: a.length + 1 }, (_, i) => i);
      for (const ch of word.toLowerCase()) {
        const next = [row[0] + 1];
        for (let i = 1; i <= a.length; i++)
          next.push(Math.min(next[i - 1] + 1, row[i] + 1, row[i - 1] + Number(a[i - 1] !== ch)));
        row = next;
      }
      return row[a.length];
    }
    return choices.sort((x, y) => score(x) - score(y));
  }
  function bucket(h) {
    if (h.kind === 'length') return 'style';
    if (h.kind) return h.kind;
    return /spell|typo|orthograph|rechtschreib|morfologik|tippfehler/i.test(h.rule + ' ' + h.category + ' ' + h.message)
      ? 'spelling'
      : 'grammar';
  }
  function drawHints(source, items) {
    const labels = {
      all: T('Alle', 'Tout'),
      spelling: T('Rechtschreibung', 'Orthographe'),
      grammar: T('Grammatik', 'Grammaire'),
      style: T('Lesbarkeit', 'Lisibilité'),
      formal: T('Amtsstil', 'Style administratif'),
      facts: T('Daten', 'Données')
    };
    const key = (h) => [h.start, h.original, h.message].join('|');
    const quotes = quoteSpans(source);
    const unique = new Set();
    const names = new Set(
      people
        .filter(Boolean)
        .flatMap((p) => p.name.toLocaleLowerCase(lang).split(/\s+/))
        .filter((n) => n.length > 2)
    );
    const protectedWords = uppercaseWords(source);
    const hits = items
      .filter((h) => {
        if (h.kind !== 'facts' && protectedWords.some((w) => h.start < w.index + w[0].length && h.end > w.index))
          return false;
        if (
          !h.kind &&
          (knownWord(h.original) || names.has(h.original.toLocaleLowerCase(lang))) &&
          /spell|typo|orthograph|rechtschreib|morfologik/i.test(h.rule + ' ' + h.category)
        )
          return false;
        const range = h.start + '-' + h.end;
        if (unique.has(range) || ignored.has(key(h))) return false;
        unique.add(range);
        return true;
      })
      .sort((a, b) => a.start - b.start);
    $('reset-ignore').disabled = ignored.size === 0;
    const group = bucket;
    const issuesOnly = hits.filter(h=>!isFieldHint(h));
    liveSource = source;
    liveHits = hits.filter((h) => filter === 'all' || group(h) === filter);
    paint(source, liveHits);
    updateMeter();
    if (assistant.hidden) return;
    const tabs = el('div', { class: 'chips' });
    for (const [id, title] of Object.entries(labels)) {
      const count = issuesOnly.filter((m) => id === 'all' || group(m) === id).length;
      tabs.append(
        el('button', {
          class: 'chip' + (id === filter ? ' on' : ''),
          text: title + ' ' + count,
          'aria-pressed': String(id === filter),
          onclick: () => {
            filter = id;
            drawHints(source, items);
          }
        })
      );
    }
    results.replaceChildren(tabs);
    const fieldCount=hits.length-issuesOnly.length;
    if (fieldCount && (filter==='all'||filter==='facts'))
      results.append(button('jump-fields',fieldCount+T(' offene Felder · Weiter',' champs ouverts · Suivant'),jumpNextField));
    const visible = issuesOnly.filter((h) => filter === 'all' || group(h) === filter);

    if (!visible.length && !$('jump-fields'))
      results.append(
        el('span', {
          class: 'muted',
          text: T('Keine weiteren Hinweise in dieser Ansicht.', 'Aucune autre remarque dans cette vue.')
        })
      );
    for (const m of visible) {
      const show = () => {
        if (ta.value !== source) return false;
        reveal(m.start, m.end);
        return true;
      };
      const card = el(
        'article',
        { class: 'hint', 'data-kind': group(m) },
        el('small', {
          text: labels[group(m)] + ' · ' + T('Zeile ', 'Ligne ') + source.slice(0, m.start).split('\n').length
        }),
        el('button', {
          class: 'excerpt',
          text: m.original.trim().slice(0, 100) || T('Textstelle', 'Passage'),
          onclick: show
        }),
        el('p', { text: m.message })
      );
      const quoted = !m.allowQuote && quotes.some(([a, b]) => m.start < b && m.end >= a);
      const context = el('div', { class: 'example' });
      const prev = source.slice(Math.max(0, m.start - 35), m.start),
        next = source.slice(m.end, m.end + 35);
      if (m.original.length < 100) {
        context.append(
          m.start > 35 ? '…' + prev : prev,
          el('mark', { text: m.original }),
          m.end + 35 < source.length ? next + '…' : next
        );
        card.append(context);
      }
      if (quoted && m.suggestions.length)
        card.append(
          el('small', {
            text: T(
              'Zitat geschützt. Wortlaut mit der Quelle abgleichen.',
              'Citation protégée. Vérifiez le texte original.'
            )
          })
        );
      for (const replacement of quoted ? [] : rankedSuggestions(m).slice(0, 3)) {
        card.append(
          el('button', {
            class: 'suggest',
            text: replacement || T('Entfernen', 'Supprimer'),
            onclick: () => {
              if (show()) {
                undoStack.push({
                  start: m.start,
                  end: m.start + replacement.length,
                  original: replacement,
                  restore: m.original
                });
                if (undoStack.length > 40) undoStack.shift();
                $('undo-fix').disabled = false;
                fix(m, replacement);
              }
            }
          })
        );
      }
      card.append(
        el('button', {
          class: 'skip',
          text: T('Ignorieren', 'Ignorer'),
          onclick: () => {
            ignored.add(key(m));
            drawHints(source, items);
          }
        })
      );
      card.dataset.start = m.start;
      card.dataset.end = m.end;
      results.append(card);
    }
  }
  ta.addEventListener('click', () => {
    if (assistant.hidden) return;
    const pos = ta.selectionStart;
    let selected = false;
    for (const card of results.querySelectorAll('.hint')) {
      const active = !selected && pos >= Number(card.dataset.start) && pos <= Number(card.dataset.end);
      card.classList.toggle('selected', active);
      if (active) {
        selected = true;
        const top = card.getBoundingClientRect().top - assistant.getBoundingClientRect().top;
        assistant.scrollTop += top - 12;
      }
    }
  });
  function queueCheck(ms = 260) {
    hideQuick();
    const id = ++serial;
    clearTimeout(delay);
    pending = false;
    const source = ta.value;
    if (source !== liveSource) {
      let same = 0;
      while (same < source.length && source[same] === liveSource[same]) same++;
      let tail = 0;
      while (
        tail < Math.min(source.length, liveSource.length) - same &&
        source.at(-1 - tail) === liveSource.at(-1 - tail)
      )
        tail++;
      const delta = source.length - liveSource.length;
      liveHits = liveHits.flatMap((h) =>
        h.end < same
          ? [h]
          : h.start > liveSource.length - tail
            ? [{ ...h, start: h.start + delta, end: h.end + delta }]
            : []
      );
      liveSource = source;
      if (liveHits.length) paint(source, liveHits);
      else marks.replaceChildren();
    }
    results.textContent = source.trim()
      ? T('Lokale Prüfung läuft …', 'Vérification locale …')
      : T('Schreibe im Textfeld. Hinweise erscheinen hier.', 'Écrivez dans le rapport pour obtenir des conseils.');
    updateMeter();
    if (!source.trim() || ($('ready').dataset.ok !== 'true' && assistant.hidden)) return;
    delay = setTimeout(() => {
      if (busy) {
        pending = true;
        return;
      }
      const fail = () => {
        worker?.terminate();
        worker = null;
        busy = false;
        results.textContent = T(
          'Prüfung nicht verfügbar. Offline-Dateien prüfen.',
          'Correction indisponible. Vérifiez les fichiers hors ligne.'
        );
        // Ohne Sprachprüfung bleiben Amtsstil-, Stil- und Datenhinweise trotzdem verfügbar
        if (id !== serial || source !== ta.value) return;
        const hints = reportHints(source, lang);
        if (!hints.length) return;
        drawHints(source, hints);
        results.prepend(
          el('p', {
            class: 'muted',
            text: T(
              'Rechtschreibprüfung nicht verfügbar (Offline-Dateien fehlen). Amtsstil- und Datenhinweise:',
              'Correction orthographique indisponible (fichiers hors ligne manquants). Conseils de style et de données :'
            )
          })
        );
      };
      try {
        worker ??= new Worker('./proof-worker.js', { type: 'module' });
        busy = true;
        worker.onerror = fail;
        worker.onmessage = ({ data }) => {
          if (data.id !== id) return;
          busy = false;
          if (!data.error && completeWaiting(data.matches, source)) return queueCheck(0);
          if (pending) return queueCheck(0);
          if (id !== serial || source !== ta.value) return;
          if (data.error) return fail();
          const hints = reportHints(source, lang);
          drawHints(source, [
            ...hints.filter((h) => h.kind === 'facts'),
            ...data.matches,
            ...hints.filter((h) => h.kind !== 'facts')
          ]);
        };
        worker.postMessage({ type: 'check', language: lang, text: source, id });
      } catch {
        fail();
      }
    }, ms);
  }
  ta.addEventListener('input', (e) => {
    if (!applying) {
      clearFixes();
      onBoundary(e);
    }
    queueCheck(e.isComposing ? 900 : /[\s.,;:!?]$/u.test(e.data || '') ? 0 : 260);
  });
  $('toggle-head').onclick = () => {
    headerPinned = true;
    const hidden = document.body.classList.toggle('compact-head');
    syncModes();
    if (!hidden && narrow()) scrollTo({ top: 0, behavior: 'smooth' });
  };
  $('proof').onclick = () => {
    if (!assistant.hidden) return closeAssistant();
    assistant.hidden = false;
    filter = 'all';
    document.body.classList.add('reviewing');
    $('proof').setAttribute('aria-expanded', 'true');
    queueCheck(0);
    if (matchMedia('(max-width:1050px)').matches) assistant.scrollIntoView({ block: 'nearest' });
  };
  $('close-assistant').onclick = () => closeAssistant();
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !assistant.hidden && !document.querySelector('dialog[open]') && !e.defaultPrevented)
      closeAssistant();
  });

  PRKI.attach({
    $,
    el,
    T,
    dialog,
    ta,
    lang: () => lang,
    keepCase,
    uppercaseWords,
    changedFacts,
    undoStack,
    fix,
    reveal
  });
  $('undo-ai').onclick = () => $('undo-fix').click();

  // Documents share case data. No document text goes into template storage.
  const blankDoc = (title = '') => ({ title, text: '', fields: [], pos: 0, versions: [], language: lang });
  let docs = [blankDoc()],
    current = 0,
    previousNames = [],
    historyTimer,
    headerPinned = false;
  const counts = new Map();
  const bar = el('section', { class: 'desk', id: 'desk' });
  const tabs = el('div', { class: 'docs', id: 'docs' });
  const tools = el('div', { class: 'actions' });
  const strip = el('div', { id: 'completion', hidden: '', role: 'status' });

  document.querySelector('.main').before(bar);
  bar.append(tabs, tools);
  document.querySelector('.ed-wrap').append(strip);
  function button(id, label, fn) {
    return el('button', { id, type: 'button', text: label, onclick: fn });
  }
  function panel(id, title) {
    const d = dialog(id, title);
    d.append(el('h2', { text: title }));
    d.onclose = () => {
      if (!d.open) d.replaceChildren();
    };
    return d;
  }
  function finishPanel(d) {
    d.append(button('dismiss-' + d.id, T('Schließen', 'Fermer'), () => d.close()));
    d.showModal();
  }
  function capture() {
    const doc = docs[current];
    Object.assign(doc, { text: ta.value, fields: [...must], pos: ta.selectionStart, language: lang });
    return doc;
  }
  function checkpoint(force = false) {
    const doc = capture(),
      list = doc.versions;
    if (!doc.text.trim() || list[0]?.text === doc.text) return;
    if (!force && list.length && Date.now() - list[0].at < 30000) return;
    list.unshift({ text: doc.text, at: Date.now(), fields: doc.fields });
    if (list.length > 12) list.length = 12;
    schedule();
  }
  function loadDoc(n) {
    clearTimeout(historyTimer);
    current = n;
    const doc = docs[n];
    closePop();
    strip.hidden = true;
    proposed = null;
    $('print-sheet').replaceChildren();
    ta.value = doc.text;
    stack().text = ta.value;
    must = new Set(doc.fields);
    ta.setSelectionRange(doc.pos, doc.pos);
    if (doc.language !== lang) setLang(doc.language);
    else {
      closeAssistant(true, true);
      refreshInfo();
      queueCheck(0);
    }
    renderDesk();
    ta.focus();
    schedule();
  }
  function historyPanel() {
    const d = panel('versions', T('Textverlauf', 'Historique du texte'));
    d.append(
      el('p', {
        class: 'muted',
        text: T(
          'Bis zu 12 Textstände. Dauerhaft nur im verschlüsselten Entwurf. Falldaten bleiben aktuell.',
          '12 versions maximum. Persistance uniquement dans le brouillon chiffré. Les données restent actuelles.'
        )
      })
    );
    d.append(
      button('checkpoint', T('Stand sichern', 'Conserver cette version'), () => {
        checkpoint(true);
        d.close();
      })
    );
    for (const v of docs[current].versions) {
      if (v.text === ta.value) continue;
      const item = el(
        'details',
        {},
        el('summary', { text: new Date(v.at).toLocaleString(lang) + ' · ' + v.text.slice(0, 55) }),
        el('pre', { text: v.text })
      );
      item.append(
        el('button', {
          text: T('Wiederherstellen', 'Restaurer'),
          onclick: () => {
            checkpoint(true);
            Object.assign(docs[current], { text: v.text, fields: v.fields, pos: v.text.length });
            d.close();
            loadDoc(current);
          }
        })
      );
      d.append(item);
    }
    finishPanel(d);
  }
  function manageDocument(add) {
    const d = panel(
      'document',
      add ? T('Dokument im selben Fall', 'Document du même dossier') : T('Dokument bearbeiten', 'Modifier le document')
    );
    const title = el('input', {
      id: 'doc-title',
      maxlength: 60,
      autocomplete: 'off',
      value: add ? '' : docs[current].title
    });
    title.oninput = () => title.setCustomValidity('');
    d.append(el('label', {}, T('Dokumentname', 'Nom du document'), title));
    for (const name of lang === 'de'
      ? ['Protokoll', 'Zeugenvernehmung', 'Beschuldigtenvernehmung', 'Ergänzungsbericht']
      : ['Rapport', 'Audition de témoin', 'Audition du suspect', 'Rapport complémentaire'])
      d.append(
        el('button', {
          class: 'ghost',
          text: name,
          onclick: () => {
            title.value = name;
          }
        })
      );
    d.append(
      el('p', {
        class: 'muted',
        text: T(
          'Gemeinsame Kopfdaten und Personen. Die Ausgabe enthält das aktive Dokument.',
          'En-tête et personnes partagés. Export du document actif.'
        )
      })
    );
    d.append(
      button('doc-ok', add ? T('Anlegen', 'Créer') : T('Umbenennen', 'Renommer'), () => {
        if (
          !title.value.trim() ||
          docs.some(
            (d, i) =>
              (add || i !== current) &&
              (d.title || T('Protokoll', 'Rapport')).toLowerCase() === title.value.trim().toLowerCase()
          )
        ) {
          title.setCustomValidity(T('Bitte einen eindeutigen Namen wählen.', 'Choisissez un nom unique.'));
          title.reportValidity();
          return;
        }
        checkpoint(true);
        if (add) docs.push(blankDoc(title.value.trim()));
        else docs[current].title = title.value.trim();
        d.close();
        loadDoc(add ? docs.length - 1 : current);
      })
    );
    if (!add && docs.length > 1)
      d.append(
        button('doc-remove', T('Dokument löschen', 'Supprimer le document'), () => {
          if (!confirm(T('Dokument samt Verlauf löschen?', 'Supprimer le document et son historique ?'))) return;
          docs.splice(current, 1);
          d.close();
          loadDoc(Math.max(0, current - 1));
        })
      );
    finishPanel(d);
    title.focus();
  }
  function renderDesk() {
    renderCommands();
    stack();
    bar.setAttribute('aria-label', T('Dokumente und Prüfung', 'Documents et vérification'));
    tabs.replaceChildren(
      ...docs.map((doc, n) =>
        el('button', {
          text: doc.title || T('Protokoll', 'Rapport'),
          'aria-pressed': String(n === current),
          title: n === current ? T('Umbenennen oder löschen', 'Renommer ou supprimer') : doc.title,
          onclick: () => {
            if (n === current) return manageDocument(false);
            checkpoint(true);
            loadDoc(n);
          }
        })
      ),
      button('doc-add', T('+ Dokument', '+ Document'), () => manageDocument(true))
    );
    tools.replaceChildren(
      button('history', T('Verlauf', 'Historique'), historyPanel),
      button('lexicon', T('Wörterbuch', 'Lexique'), dictionaryPanel),
      button('check-report', T('Abschlusskontrolle', 'Vérification'), reviewReport)
    );
    if (previousNames.some((link) => docs.some((d) => namePattern(link.old).test(d.text))))
      tools.prepend(button('links', T('Namen prüfen', 'Vérifier les noms'), linksPanel));
  }
  function resetWorkspace() {
    for (const id of ['tpl-dialog', 'review', 'versions', 'rename-links', 'document', 'dictionary', 'cat-dialog'])
      $(id)?.replaceChildren();
    strip.textContent = '';
    proposed = null;
    clearTimeout(historyTimer);
    window.dispatchEvent(new Event('pr-reset'));
    docs = [blankDoc()];
    current = 0;
    previousNames = [];
    counts.clear();
    strip.hidden = true;
    renderDesk();
    headerPinned = false;
  }
  ta.addEventListener('input', () => {
    clearTimeout(historyTimer);
    historyTimer = setTimeout(() => checkpoint(false), 1600);
  });
  const dictionary = new Set(
    [
      'Lëtzebuerg',
      'Esch-sur-Alzette',
      'Dudelange',
      'Differdange',
      'Schifflange',
      'Gasperich',
      'Kirchberg',
      'Mersch',
      'Luxembourg',
      'Howald',
      'Bonnevoie',
      'Ettelbruck',
      'Grevenmacher',
      'Düdelingen',
      'Bettembourg',
      'CITA',
      'CGDIS',
      'JDA',
      'Procès-verbal',
      'Dienststelle',
      'Einsatzort',
      'Personalien',
      'Streifenwagen',
      'Tatörtlichkeit',
      'Alkoholtest',
      'Sachverhaltsaufnahme',
      'Verkehrskontrolle',
      'Personenkontrolle',
      'Polizeikommissariat',
      'Atemalkoholtest',
      'Dienstfahrzeug',
      'commissariat',
      'patrouille',
      'Spurensicherung','Asservatenkammer','Vernehmungsprotokoll','Identitätsfeststellung','Sicherstellungsprotokoll',
      'Atemalkoholkonzentration','Tatzeitraum','Schadenshöhe','Zeugenvernehmung','Ermittlungsverfahren','Dienstgruppenleiter',
      'procès-verbaux','audition','perquisition','saisies','scellés','assermenté','rétention','verbalisateurs','interpellation',
      'éthylotest'
    ].map((v) => v.toLowerCase())
  );
  let ownWords = LS.get('pr.lexicon', []);
  if (!Array.isArray(ownWords)) ownWords = [];
  const knownWord = (s) => dictionary.has(s.toLowerCase()) || ownWords.includes(s.toLowerCase());
  function dictionaryPanel() {
    const d = panel('dictionary', T('Polizeiwörterbuch', 'Lexique de police'));
    const box = el('textarea', { id: 'terms', rows: 8, spellcheck: 'false' });
    box.value = ownWords.join('\n');
    const custom = el('textarea', {
      id: 'correction-rules',
      rows: 4,
      spellcheck: 'false',
      placeholder: 'Beipsiel = Beispiel'
    });
    const rules = LS.get('pr.rules.' + lang, []);
    if (Array.isArray(rules))
      custom.value = rules
        .filter(Array.isArray)
        .map((x) => x.join(' = '))
        .join('\n');
    d.append(
      el('p', {
        text: T(
          'Eigene Fachbegriffe, ein Wort pro Zeile. Lokal unverschlüsselt, keine Namen oder Falldaten eintragen.',
          'Un terme par ligne. Stockage local non chiffré. Aucun nom ni donnée de dossier.'
        )
      }),
      el('label', {}, T('Eigene Begriffe', 'Termes personnels'), box),
      el(
        'details',
        {},
        el('summary', { text: T('Grundwortschatz', 'Termes inclus') }),
        el('p', { text: [...dictionary].sort().join(', ') })
      ),
      el('label', {}, T('Dauerhafte Wortkorrekturen', 'Corrections persistantes') + ' · ' + lang.toUpperCase(), custom),
      button('save-words', T('Übernehmen', 'Appliquer'), () => {
        const list = [...new Set(box.value.toLowerCase().split(/\s+/).filter(Boolean))];
        if (list.some((x) => !/^[\p{L}’'-]{2,60}$/u.test(x) || sensitive(x)))
          return alert(
            T('Bitte nur Fachwörter ohne Falldaten eingeben.', 'Termes sans données de dossier uniquement.')
          );
        const pairs = custom.value
          .split('\n')
          .filter((s) => s.trim())
          .map((s) => s.split('=').map((x) => x.trim()));
        if (
          pairs.some((pair) => pair.length !== 2 || pair.some((x) => x.length > 48 || !canLearn(x) || sensitive(x))) ||
          new Set(pairs.map((x) => x[0])).size !== pairs.length
        )
          return alert(
            T(
              'Pro Zeile ein eindeutiges Wortpaar ohne Falldaten, z. B. Beipsiel = Beispiel.',
              'Une paire unique par ligne, sans données personnelles, par ex. exemlpe = exemple.'
            )
          );
        if (!LS.set('pr.rules.' + lang, pairs) || !LS.set('pr.lexicon', list))
          return say(T('Speichern fehlgeschlagen', 'Échec de sauvegarde'));
        ownWords = list;
        d.close();
        queueCheck(0);
      })
    );
    finishPanel(d);
  }
  function sensitive(value) {
    const plain = value.replace(tokenRx, ' ');
    return (
      makeTemplate(plain.replace(/[{}]/g, ' ')).body !== plain.replace(/[{}]/g, ' ') ||
      /\b(?:\d{2}[./-]\d{2}[./-]\d{4}|\d{6,})\b|[^\s@]+@[^\s@]+\.[^\s@]+/u.test(plain)
    );
  }
  function nameChanged(p, old) {
    const next = p.name.trim();
    if (!old || old === next) return;
    capture();
    previousNames = previousNames.filter((x) => x.id !== p.id || (x.old !== next && x.old !== old));
    for (const link of previousNames) if (link.id === p.id) link.next = next;
    previousNames.push({ id: p.id, old, next });
    renderDesk();
    schedule();
    if (docs.some((doc) => namePattern(old).test(doc.text)) && !document.querySelector('dialog[open]')) linksPanel();
  }
  const namePattern = (name) => new RegExp('(?<![\\p{L}\\p{N}])' + escRx(name) + '(?![\\p{L}\\p{N}])', 'giu');
  function linksPanel() {
    capture();
    const d = panel('rename-links', T('Geänderte Namen', 'Noms modifiés'));
    const choices = [];
    d.append(
      el('p', {
        class: 'muted',
        text: T(
          'Nur markierte Stellen werden geändert. Zitate bleiben unverändert.',
          'Seules les occurrences cochées seront modifiées. Les citations sont protégées.'
        )
      })
    );
    for (const link of previousNames) {
      docs.forEach((doc, i) => {
        const quotes = quoteSpans(doc.text);
        for (const m of doc.text.matchAll(namePattern(link.old))) {
          const check = el('input', { type: 'checkbox' });
          check.disabled = !link.next || quotes.some(([a, b]) => m.index >= a && m.index < b);
          check.checked =
            !check.disabled &&
            !people.some((p) => p && p.id !== link.id && p.name.trim().toLowerCase() === link.old.toLowerCase());
          const detail = doc.text.slice(Math.max(0, m.index - 24), m.index + m[0].length + 24);
          d.append(
            el(
              'label',
              { class: 'change-line' },
              check,
              (doc.title || T('Protokoll', 'Rapport')) + ' · ' + detail + ' → ' + link.next
            )
          );
          choices.push({ i, at: m.index, old: m[0], value: link.next, check });
        }
      });
    }
    d.append(
      button('apply-links', T('Auswahl aktualisieren', 'Actualiser la sélection'), () => {
        checkpoint(true);
        const saved = new Set();
        for (const x of choices.sort((a, b) => b.at - a.at)) {
          if (x.check.checked && !x.check.disabled) {
            const doc = docs[x.i];
            if (doc.text.slice(x.at, x.at + x.old.length) !== x.old) continue;
            if (x.i !== current && !saved.has(x.i) && doc.versions[0]?.text !== doc.text) {
              saved.add(x.i);
              doc.versions.unshift({ text: doc.text, fields: doc.fields, at: Date.now() });
              doc.versions.length = Math.min(12, doc.versions.length);
            }
            doc.text = doc.text.slice(0, x.at) + x.value + doc.text.slice(x.at + x.old.length);
          }
        }
        previousNames = previousNames.filter((x) => x.old !== x.next);
        d.close();
        loadDoc(current);
      })
    );
    finishPanel(d);
  }

  function invalidHeader() {
    const errors = [];
    const d = val('h-date'),
      t = val('h-time'),
      n = val('h-number'),
      y = val('h-year');
    if (n && !azNumberOk())
      errors.push(['h-number', T('Aktenzeichen: sechs Ziffern erforderlich', 'Référence : six chiffres requis')]);
    if ((n || y) && !/^[12]\d{3}$/.test(y)) errors.push(['h-year', T('Jahr prüfen', 'Vérifier l’année')]);
    if (d) {
      const m = /^(\d{1,2})([./])(\d{1,2})\2(\d{4})$/.exec(d);
      const date = m && new Date(Date.UTC(+m[4], m[3] - 1, +m[1]));
      if (!m || date.getUTCDate() !== +m[1] || date.getUTCMonth() + 1 !== +m[3] || date.getUTCFullYear() !== +m[4])
        errors.push(['h-date', T('Ungültiges Datum', 'Date invalide')]);
    }
    if (t && !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(t)) errors.push(['h-time', T('Ungültige Uhrzeit', 'Heure invalide')]);
    return errors;
  }
  function reviewReport() {
    const d = panel('review', T('Abschlusskontrolle', 'Vérification finale'));
    capture();
    const issues = invalidHeader(),
      text = finalText();
    const jump = (title, fn) =>
      d.append(
        el('button', {
          class: 'issue',
          text: title,
          onclick: () => {
            d.close();
            fn();
          }
        })
      );
    for (const [id, message] of issues)
      jump(message, () => {
        document.body.classList.remove('hide-focus', 'compact-head');
        syncModes();
        $(id).focus();
      });
    let count = issues.length;
    const differences=Studio.across(docs,lang);
    if(differences.length) d.append(el('h3',{text:T('Abweichungen zwischen Dokumenten','Écarts entre documents')}));
    for (const {label,prior,item} of differences) {
      count++;
      d.append(el('strong',{text:label+T(' prüfen',' à vérifier')}));
      for (const spot of [prior,item]) {
        const name=docs[spot.index].title || T('Dokument ','Document ')+(spot.index+1);
        jump(name+' · '+spot.excerpt,()=>{
          if (current!==spot.index) loadDoc(spot.index);
          reveal(spot.start,spot.end);
        });
      }
    }
    const here = (title, start, end) => {
      count++;
      jump(title, () => reveal(start, end));
    };
    people.forEach((p, i) => {
      if (p?.birth && reportHints(p.birth, lang).some((h) => h.kind === 'facts')) {
        count++;
        jump('SUB' + (i + 1) + T(' · Geburtsdatum prüfen', ' · Vérifier la date de naissance'), () => {
          closeAssistant();
          document.body.classList.remove('hide-focus', 'hide-data');
          syncModes();
          $('p-birth-' + i).focus();
        });
      }
      if (
        p &&
        people.some(
          (q, k) => k < i && q && q.name.trim() && q.name.trim().toLowerCase() === p.name.trim().toLowerCase()
        )
      ) {
        count++;
        jump('SUB' + (i + 1) + T(' · Gleicher Name, Identität prüfen', ' · Homonyme, vérifier l’identité'), () => {
          closeAssistant();
          document.body.classList.remove('hide-focus', 'hide-data');
          syncModes();
          $('p-name-' + i).focus();
        });
      }
      if (p && !p.name.trim()) {
        count++;
        jump('SUB' + (i + 1) + T(' · Name fehlt', ' · Nom manquant'), () => {
          closeAssistant();
          document.body.classList.remove('hide-focus', 'hide-data');
          syncModes();
          $('p-name-' + i).focus();
        });
      }
    });
    for (const x of previousNames) {
      const m = namePattern(x.old).exec(ta.value);
      if (m) {
        count++;
        jump(T('Früherer Name: ', 'Ancien nom : ') + x.old, linksPanel);
      }
    }
    for (const m of ta.value.matchAll(/\{\{[^{}]+\}\}/g))
      here(
        (must.has(K(m[0].slice(2, -2))) ? T('Pflichtfeld · ', 'Obligatoire · ') : '') + m[0],
        m.index,
        m.index + m[0].length
      );
    for (const m of ta.value.matchAll(tokenRx))
      if (resolveToken(m[0]) === m[0]) here(m[0], m.index, m.index + m[0].length);
    for (const h of reportHints(ta.value, lang).filter((h) => h.kind === 'facts' && !ignored.has([h.start,h.original,h.message].join('|')) && !h.original.startsWith('{{')))
      here(h.message, h.start, h.end);
    if (!count && text)
      d.append(
        el('p', {
          text: T(
            'Keine offenen Felder oder erkannten Datenfehler.',
            'Aucun champ ouvert ou problème de données détecté.'
          )
        })
      );
    if (!ta.value.trim()) d.append(el('p', { text: T('Der Text ist noch leer.', 'Le texte est encore vide.') }));
    d.append(
      button('review-language', T('Sprachhinweise öffnen', 'Voir les remarques') + ' · ' + liveHits.filter(h=>!isFieldHint(h)).length, () => {
        d.close();
        if (assistant.hidden) $('proof').click();
      }),
      el('h3', { text: T('Druckvorschau', 'Aperçu avant impression') }),
      el('pre', { id: 'preview', text: [...headerLines().map((row) => row[0]), '', text, '', signLine()].join('\n') })
    );
    if (text && !issues.length)
      for (const id of ['do-word', 'do-print', 'do-copy'])
        d.append(
          button('review-' + id, $(id).textContent.trim(), () => {
            d.close();
            $(id).click();
          })
        );
    finishPanel(d);
  }

  // Completion is derived from local templates. Do not change mandatory fields before acceptance.
  let proposed = null;
  function suggest() {
    proposed = null;
    strip.hidden = true;
    if (ta.selectionStart !== ta.selectionEnd || !pop.hidden) return;
    const before = ta.value.slice(0, ta.selectionStart),
      prefix = before.split(/\n|(?<=[.!?])\s+/).pop();
    if (quoteSpans(before).some(([a, b]) => b === before.length)) return;
    if (prefix.length > 500 || prefix.trim().length < 5 || ta.value.slice(ta.selectionStart).split('\n')[0].trim())
      return;
    const p = people.findIndex((x) => x?.id === $('tpl-person').value);
    const starters = (
      lang === 'de'
        ? [
            'Auf Nachfrage gab {{Person}} an, {{Aussage}}.',
            'Im Rahmen der Kontrolle wurde {{Feststellung}} festgestellt.',
            'Beim Eintreffen vor Ort {{Feststellung}}.',
            'Nach Rücksprache mit {{Stelle}} wurde {{Maßnahme}}.',
            'Die anwesenden Personen wurden {{Maßnahme}}.'
          ]
        : [
            'À notre arrivée sur les lieux, {{constatation}}.',
            'À notre demande, {{Personne}} a déclaré {{déclaration}}.',
            'Lors du contrôle, {{constatation}}.',
            'Après consultation de {{service}}, {{mesure}}.'
          ]
    ).map((body) => ({ body, starter: true }));
    for (const t of [...relevant(), ...starters]) {
      if (!t.body.includes('{{') && !t.body.includes('[[') && !t.body.toLowerCase().startsWith(prefix.toLowerCase()))
        continue;
      const candidate = templateText(t, people[p], p, false);
      if (candidate.length <= prefix.length || !candidate.toLowerCase().startsWith(prefix.toLowerCase())) continue;
      proposed = { t, prefix, candidate, at: ta.selectionStart };
      strip.textContent = 'Tab  →  ' + candidate.slice(prefix.length, prefix.length + 110);
      strip.hidden = false;
      break;
    }
  }
  function acceptSuggestion() {
    if (!proposed || strip.hidden || ta.selectionStart !== proposed.at || ta.selectionStart !== ta.selectionEnd)
      return false;
    const { t, prefix, at } = proposed;
    if ((!t.starter && !templates.includes(t)) || !ta.value.slice(0, at).endsWith(prefix)) return false;
    const p = people.findIndex((x) => x?.id === $('tpl-person').value);
    if (templateText(t, people[p], p, false) !== proposed.candidate) return false;
    const rest = templateText(t, people[p], p).slice(prefix.length);
    proposed = null;
    strip.hidden = true;
    if (!t.starter) usedTemplate(t);
    insertAt(rest, at, at);
    selectFirstField(at, at + rest.length);
    return true;
  }
  strip.onmousedown = (e) => {
    e.preventDefault();
    acceptSuggestion();
  };
  function usedTemplate(t) {
    if (prefs.learn) {
      usage.set(lang+'|'+t.id,frequency(t)+1);
      LS.set('pr.frequency3',[...usage]);
    }
    counts.set(t.id, (counts.get(t.id) || 0) + 1);
    renderLibrary();
  }
  function shortcut(e) {
    if (e.data !== ' ' || e.isComposing || e.inputType !== 'insertText' || applying) return false;
    const pos = ta.selectionStart;
    const m = ta.value.slice(0, pos).match(/(?<!\S);([a-z0-9_-]{1,24}) $/i);
    if (!m || quoteSpans(ta.value).some(([a, b]) => m.index >= a && m.index < b)) return false;
    const found = templates.filter((t) => t.shortcut === m[1].toLowerCase());
    const value = Studio.timeCode(m[1].toLowerCase(), ctx());
    if (!found.length && value) {
      ta.setRangeText(value + ' ', m.index, pos, 'end');
      return true;
    }
    if (found.length !== 1) return false;
    const p = people.findIndex((x) => x?.id === $('tpl-person').value);
    const body = templateText(found[0], people[p], p);
    usedTemplate(found[0]);
    ta.setRangeText(body + ' ', m.index, pos, 'end');
    selectFirstField(m.index, m.index + body.length);
    return true;
  }
  document.querySelector('.head').addEventListener('focusout', () => {
    setTimeout(() => {
      if (
        headerPinned ||
        narrow() ||
        !val('h-number') ||
        !val('h-date') ||
        !val('h-time') ||
        !val('h-place') ||
        invalidHeader().length
      )
        return;
      if (document.activeElement === ta) {
        document.body.classList.add('compact-head');
        syncModes();
      }
    }, 0);
  });

  // Writing commands. Clips and edit stacks belong only to this case in memory.
  const clips = [],
    stacks = new WeakMap();
  const palette = el('div', { class: 'commandbar' });
  const meter = button('meter', '', () => {
    if (assistant.hidden) $('proof').click();
  });
  const zoom = el('span', { id: 'zoom' });
  $('ed-info').after(meter, zoom);
  const theme = button('theme', '', () => {
    const dark = getComputedStyle(document.documentElement).colorScheme === 'dark';
    document.documentElement.dataset.skin = dark ? 'light' : 'dark';
    LS.set('pr.skin', document.documentElement.dataset.skin);
    themeLabel();
  });
  document.documentElement.dataset.skin = LS.get('pr.skin', 'auto');
  document.querySelector('.top-actions').prepend($('draft'), theme);
  function themeLabel() {
    const dark = getComputedStyle(document.documentElement).colorScheme === 'dark';
    theme.textContent = dark ? '☀' : '☾';
    theme.title = dark ? T('Helle Ansicht', 'Mode clair') : T('Dunkle Ansicht', 'Mode sombre');
    theme.setAttribute('aria-label', theme.title);
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeLabel);
  function isFieldHint(h) { return h.kind==='facts' && h.original.startsWith('{{'); }
  function updateMeter() {
    meter.textContent = liveHits.filter(h=>!isFieldHint(h)).length + T(' Hinweise', ' remarques');
    zoom.textContent = Math.round((fontSize / 17) * 100) + ' %';
  }
  const glyphs = {
    undo: 'M9 5 4 10l5 5 M4 10h10a6 6 0 0 1 6 6v3',
    redo: 'M15 5l5 5-5 5 M20 10H10a6 6 0 0 0-6 6v3',
    format: 'M4 6h16M4 10h12M4 14h16M4 18h9',
    insert: 'M12 4v16M4 12h16',
    clips: 'M9 5H5v16h14V5h-4M9 3h6v5H9zM9 12h6M9 16h4',
    changes: 'M14 4H4v16h16V11M10 14l1-4 8-8 3 3-8 8z',
    keys: 'M2 5h20v14H2zM6 9h1m4 0h1m4 0h1M7 15h10'
  };
  function tool(id, title, fn, iconOnly = false) {
    const b = button(id, iconOnly ? '' : title, fn);
    b.title = title;
    b.setAttribute('aria-label', title);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', glyphs[id]);
    svg.append(path);
    b.prepend(svg);
    return b;
  }
  document.querySelector('.ed-head').prepend(palette);
  function applyView() {
    const css = document.body.style;
    css.setProperty('--size',fontSize+'px');
    css.setProperty('--face',prefs.face);
    css.setProperty('--spacing',prefs.spacing);
    css.setProperty('--rail',prefs.width+'px');
    for (const b of palette.children) b.hidden = !['view3','mobile-more'].includes(b.id) && prefs.hidden.includes(b.id);
    syncMarks();
  }
  function viewSettings() {
    const d = panel('options3',T('Schreibplatz und Ausgabe','Rédaction et export'));
    const save = () => {
      if (!LS.set('pr.view3',prefs)) say(T('Ansicht nur für diese Sitzung geändert.', 'Réglages temporaires.'));
      applyView();
    };
    function choice(key,label,values) {
      const field=el('select',{id:'opt-'+key});
      for (const v of values) field.append(new Option(v,v));
      field.value=prefs[key];
      field.onchange=()=>{prefs[key]=field.value; save();};
      d.append(el('label',{},label,field));
    }
    function toggle(label,checked,change) {
      const input=el('input',{type:'checkbox'});
      input.checked=checked;
      input.onchange=()=>{change(input.checked);save();};
      d.append(el('label',{class:'v3-toggle'},input,label));
    }
    choice('face',T('Schrift · Editor und Word','Police · rédaction et Word'),['Arial','Calibri','Georgia','Verdana','Courier New']);
    choice('spacing',T('Zeilenabstand','Interligne'),['1.25','1.5','1.77','2']);
    choice('width',T('Breite der Seitenleisten (Pixel)','Largeur des panneaux (pixels)'),[240,280,320,360]);
    toggle(T('Leere Zeilen beim Kopieren begrenzen','Limiter les lignes vides à la copie'), prefs.clean,v=>prefs.clean=v);
    toggle(T('Mit Schriftformat kopieren','Copier avec mise en forme'),prefs.rich,v=>prefs.rich=v);
    toggle(T('Bausteinhäufigkeit lokal merken','Mémoriser la fréquence des modèles'),prefs.learn,v=>{
      prefs.learn=v;
      if (!v) {usage.clear(); LS.set('pr.frequency3',[]);}
      renderLibrary();
    });
    d.append(el('h3',{text:T('Werkzeugleiste','Barre d’outils')}));
    for (const b of [...palette.children].filter(b=>!['view3','mobile-more'].includes(b.id))) {
      toggle(b.title||b.textContent,!b.hidden,v=>{
        prefs.hidden=prefs.hidden.filter(id=>id!==b.id);
        if (!v) prefs.hidden.push(b.id);
      });
    }
    finishPanel(d);
  }
  const wordPicker = el('input',{type:'file',accept:'.docx,.dotx,.dotm',hidden:''});
  $('tpl-file').after(wordPicker,button('word-import','Word QuickParts',()=>wordPicker.click()));
  wordPicker.onchange=async()=>{
    const file=wordPicker.files[0];
    wordPicker.value='';
    if(!file) return;
    try {
      if (file.size>12*1024*1024) throw Error();
      const zip=await JSZip.loadAsync(file);
      const entry=zip.file('word/glossary/document.xml');
      if(!entry) return say(T('Keine eingebetteten Word-Bausteine gefunden.', 'Aucun bloc Word intégré.'));
      // Read only glossary XML. Never execute macros or follow document links.
      const xml=await new Promise((resolve,reject)=>{
        let size=0, parts=[];
        const stream=entry.internalStream('uint8array');
        stream.on('data',chunk=>{
          size+=chunk.length;
          if(size>4*1024*1024){stream.pause(); reject(Error());return;}
          parts.push(chunk);
        }).on('error',reject).on('end',()=>resolve(new Blob(parts).text())).resume();
      });
      if (/<!DOCTYPE/i.test(xml)) throw Error();
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      if(doc.querySelector('parsererror')) throw Error();
      const all=(n,tag)=>[...n.getElementsByTagNameNS('*',tag)];
      const parts=all(doc,'docPart');
      if(parts.length>500) throw Error();
      const list=parts.map(part=>{
        const title=Array.from(all(part,'name')[0]?.attributes || []).find(a=>a.localName==='val')?.value || '';
        const body=all(part,'p').map(p=>all(p,'t').map(n=>n.textContent).join('')).join('\n').trim();
        return {id:uid(),title,body,category:'custom'};
      }).filter(validT);
      if(!list.length) throw Error();
      const d=panel('word-parts',T('Word-Bausteine prüfen','Vérifier les blocs Word'));
      d.append(el('p',{text:T('Nur allgemeine Texte auswählen. Speicherung unverschlüsselt im Browser. Felder und Formatierung werden nicht übernommen.','Choisir uniquement des textes généraux. Stockage local non chiffré, sans champs ni mise en forme.')}));
      const items=list.map(t=>{
        const check=el('input',{type:'checkbox'});
        check.disabled=sensitive(t.body)||sensitive(t.title)||templates.some(x=>x.body===t.body);
        d.append(el('label',{class:'v3-toggle'},check,t.title+(check.disabled?T(' · Dublette oder mögliche Falldaten',' · doublon ou données possibles'):'')),el('pre',{class:'v3-preview',text:t.body}));
        return check;
      });
      d.append(button('accept-parts',T('Auswahl importieren','Importer la sélection'),()=>{
        const chosen=list.filter((t,i)=>items[i].checked&&!items[i].disabled);
        if (!chosen.length) return;
        templates.push(...chosen);
        saveTemplates();
        d.close();
      }));
      finishPanel(d);
    } catch {say(T('Word-Bausteine nicht lesbar oder Datei zu groß.', 'Blocs Word illisibles ou fichier trop volumineux.'));}
  };
  function renderCommands() {
    $('proof').lastChild.textContent = T('Prüfung', 'Correction');
    $('proof').title = T('Schreibassistent · F7', 'Assistant de rédaction · F7');
    $('proof').setAttribute('aria-label', T('Schreibassistent', 'Assistant de rédaction'));
    themeLabel();
    updateMeter();
    document.querySelector('.top').dataset.section = T('Schreibplatz', 'Rédaction');
    palette.replaceChildren(
      tool('undo', T('Rückgängig', 'Annuler'), () => travel(-1), true),
      tool('redo', T('Wiederholen', 'Rétablir'), () => travel(1), true),
      tool('format', T('Format', 'Format'), formats),
      tool('insert', T('Einfügen', 'Insérer'), inserts),
      tool('clips', T('Ablage', 'Extraits'), clipPanel),
      tool('changes', T('Änderungen', 'Modifications'), changes),
      tool('keys', T('Tastenkürzel', 'Raccourcis'), help, true)
    );
    const settings = button('view3',T('Ansicht','Affichage'),viewSettings);
    palette.append(settings,button('mobile-more',T('⋯ Mehr','⋯ Plus'),()=>{
      const d=panel('more-panel',T('Weitere Werkzeuge','Autres outils'));
      d.append(button('phrase-library',T('Wiederkehrende Sätze','Phrases récurrentes'),()=>{
        d.close();
        capture();
        const choices=panel('phrases',T('Wiederkehrende Sätze','Phrases récurrentes'));
        const phrases=Studio.recurring(docs.filter(x=>x.language===lang));
        choices.append(el('p',{text:phrases.length?T('Vor dem Speichern alle Falldaten entfernen. Vorlagen sind lokal unverschlüsselt.','Retirez les données du dossier. Les modèles ne sont pas chiffrés.'):T('Noch keine wiederholten Sätze erkannt.','Aucune phrase récurrente détectée.')}));
        phrases.forEach(([phrase,n],i)=>choices.append(button('phrase-'+i,n+' × '+phrase,()=>{
          const clean=makeTemplate(phrase);
          choices.close();
          openEditor(null,{...clean,title:''});
        })));
        finishPanel(choices);
      }));
      for (const id of ['next-field','find','to-template','rewrite','smaller','larger','view3','keys','clips','changes','history','lexicon','auto-clear','undo-ai','links']) {
        if (!narrow() && ['find','rewrite','next-field','to-template','auto-clear','undo-ai','links'].includes(id)) continue;
        const original=$(id);
        if (!original || original.hidden || original.disabled) continue;
        const label=original.getAttribute('aria-label')||original.textContent.trim()||original.title;
        d.append(button('more-'+id,label,()=>{d.close(); original.click();}));
      }
      finishPanel(d);
    }));
    applyView();
    $('replace-with').placeholder = T('Ersetzen durch', 'Remplacer par');
    $('replace-with').setAttribute('aria-label', $('replace-with').placeholder);
    $('one').textContent = T('Ersetzen', 'Remplacer');
    $('every').textContent = T('Alle ersetzen', 'Tout remplacer');
    $('ed-title').textContent = docs[current].title || T('Protokolltext', 'Texte du rapport');
  }
  const contextBar=el('div',{id:'selection-tools',role:'group','aria-label':'Textauswahl / Sélection'});
  contextBar.hidden=true;
  document.querySelector('.ed-head').after(contextBar);
  let picked='';
  function contextTools() {
    const value=ta.value.slice(ta.selectionStart,ta.selectionEnd);
    if (contextBar.contains(document.activeElement)) return;
    if (!value || document.activeElement!==ta) {
      contextBar.hidden=true;
      contextBar.replaceChildren();
      picked='';
      return;
    }
    if (picked===value && !contextBar.hidden) return;
    picked=value;
    contextBar.replaceChildren();
    const options=/^\{\{([^{}\n]+\|[^{}\n]+)\}\}$/.exec(value);
    if(options) {
      for(const [i,choice] of options[1].split('|').map(x=>x.trim()).filter(Boolean).slice(0,10).entries())
        contextBar.append(button('variant-'+i,choice,()=>{
          if(selection()===value) put(choice);
          contextBar.hidden=true;
        }));
    } else {
      contextBar.append(el('span',{text:value.trim().split(/\s+/).length+T(' Wörter',' mots')}));
      for (const id of ['to-template','clips','changes']) {
        const target=$(id);
        contextBar.append(button('selection-'+id,target.getAttribute('aria-label')||target.textContent.trim(),()=>target.click()));
      }
    }
    contextBar.hidden=false;
  }
  contextBar.onmousedown=e=>e.preventDefault();
  ta.addEventListener('select',contextTools);
  document.addEventListener('selectionchange',contextTools);
  ta.addEventListener('input',()=>{contextBar.hidden=true;});
  window.addEventListener('pr-reset',()=>{contextBar.replaceChildren();contextBar.hidden=true;picked='';});
  function stack() {
    const doc = docs[current];
    if (!stacks.has(doc)) stacks.set(doc, { past: [], future: [], text: ta.value, at: 0 });
    return stacks.get(doc);
  }
  function track(group = false) {
    const s = stack(),
      now = Date.now();
    if (s.text === ta.value) return;
    if (!group || now - s.at > 750 || !s.past.length) {
      s.past.push(s.text);
      if (s.past.length > 60) s.past.shift();
    }
    s.at = group ? now : 0;
    s.future.length = 0;
    s.text = ta.value;
  }
  function travel(dir) {
    const s = stack(),
      from = dir < 0 ? s.past : s.future,
      to = dir < 0 ? s.future : s.past;
    if (!from.length) return ta.focus();
    to.push(ta.value);
    const next = from.pop();
    let i = 0;
    while (i < next.length && next[i] === ta.value[i]) i++;
    let tail = 0;
    while (tail < Math.min(next.length, ta.value.length) - i && next.at(-tail - 1) === ta.value.at(-tail - 1)) tail++;
    const pos =
      ta.selectionEnd >= ta.value.length - tail ? ta.selectionEnd + next.length - ta.value.length : next.length - tail;
    s.text = next;
    s.at = 0;
    clearFixes();
    waiting.clear();
    ta.value = next;
    ta.focus();
    ta.setSelectionRange(pos, pos);
    refreshInfo();
    queueCheck(0);
    schedule();
    strip.hidden = true;
    closePop();
  }
  ta.addEventListener('input', (e) =>
    track(e.inputType === 'insertText' && e.data?.length === 1 && !expandedInputs.has(e))
  );
  function edit(a, b, text) {
    if (ta.value.slice(a, b) === text) return;
    checkpoint(true);
    clearFixes();
    waiting.clear();
    fix({ start: a, end: b, original: ta.value.slice(a, b) }, text);
    ta.focus();
    ta.setSelectionRange(a + text.length, a + text.length);
  }
  const selection = () => ta.value.slice(ta.selectionStart, ta.selectionEnd);
  function put(text) {
    const a = ta.selectionStart;
    edit(a, ta.selectionEnd, text);
    selectFirstField(a, a + text.length);
  }
  function changes() {
    const d = panel('diff', T('Änderungen vergleichen', 'Comparer les modifications'));
    const versions = docs[current].versions.filter((v) => v.text !== ta.value);
    const last = stack().past.at(-1);
    if (last !== undefined) versions.unshift({ text: last, at: 0 });
    if (!versions.length) d.append(el('p', { text: T('Noch keine frühere Fassung.', 'Aucune version antérieure.') }));
    else {
      const select = el('select', { 'aria-label': T('Vergleichsstand', 'Version à comparer') });
      versions.forEach((v, i) =>
        select.add(
          new Option(v.at ? new Date(v.at).toLocaleString(lang) : T('Letzte Änderung', 'Dernière modification'), i)
        )
      );
      const view = el('div', { class: 'compare' });
      select.onchange = () => {
        const a = versions[+select.value].text,
          b = ta.value;
        let l = 0,
          r = 0;
        while (l < a.length && a[l] === b[l]) l++;
        while (r < Math.min(a.length, b.length) - l && a.at(-1 - r) === b.at(-1 - r)) r++;
        view.replaceChildren(
          ...[a, b].map((s, i) =>
            el(
              'section',
              {},
              el('h3', { text: i ? T('Aktuell', 'Actuel') : T('Vorher', 'Avant') }),
              el(
                'pre',
                {},
                s.slice(0, l),
                el(i ? 'ins' : 'del', { text: s.slice(l, s.length - r) }),
                s.slice(s.length - r)
              )
            )
          )
        );
      };
      select.onchange();
      d.append(
        select,
        view,
        button('revert', T('Frühere Fassung übernehmen', 'Reprendre la version précédente'), () => {
          d.close();
          edit(0, ta.value.length, versions[+select.value].text);
        })
      );
    }
    finishPanel(d);
  }
  function clipPanel() {
    const d = panel('clippings', T('Ablage im aktuellen Fall', 'Extraits du dossier'));
    d.append(
      el('p', {
        text: T(
          'Bis zu 12 markierte Passagen, nur im Arbeitsspeicher.',
          '12 sélections maximum, uniquement en mémoire.'
        )
      })
    );
    const add = button('clip-add', T('Auswahl merken', 'Retenir la sélection'), () => {
      clips.unshift(selection());
      clips.length = Math.min(12, clips.length);
      d.close();
      ta.focus();
    });
    add.disabled = !selection().trim();
    d.append(add);
    clips.forEach((v, i) => {
      const row = el('div', { class: 'clip' });
      row.append(
        button('paste-' + i, v.slice(0, 100), () => {
          d.close();
          put(v);
        }),
        button('delete-' + i, '×', () => {
          clips.splice(clips.indexOf(v), 1);
          row.remove();
        })
      );
      d.append(row);
    });
    finishPanel(d);
  }
  function format(mode) {
    const a = ta.selectionStart ? ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1 : 0;
    let b = ta.value.indexOf('\n', Math.max(ta.selectionStart, ta.selectionEnd - 1));
    if (b < 0) b = ta.value.length;
    const lines = ta.value.slice(a, b).split('\n');
    let n = 0;
    const out = lines
      .map((s) => {
        if (!s.trim() && lines.length > 1) return '';
        if (mode === 'clean') return s.trim().replace(/[ \t]+/g, ' ');
        const raw = s.replace(/^\s*(?:\d+[.)]|[•-])\s+/, '');
        if (mode === 'heading') return ++n + '. ' + raw.toLocaleUpperCase(lang);
        return (mode === 'list' ? ++n + '. ' : mode === 'bullet' ? '• ' : '') + raw;
      })
      .join(mode === 'heading' ? '\n\n' : '\n');
    if (quoteSpans(ta.value).some(([x, y]) => x < b && y > a)) return say(T('Zitat geschützt.', 'Citation protégée.'));
    edit(a, b, out);
  }
  function formats() {
    const d = panel('formatting', T('Absätze formatieren', 'Mise en forme'));
    d.append(
      el('p', {
        text: T(
          'Gilt für die Auswahl oder den aktuellen Absatz. Enter setzt Listen fort.',
          'Sélection ou paragraphe actuel. Entrée continue la liste.'
        )
      })
    );
    for (const [id, de, fr] of [
      ['heading', '1. ÜBERSCHRIFT', '1. TITRE'],
      ['list', '1. Nummerieren', '1. Numéroter'],
      ['bullet', '• Aufzählung', '• Liste'],
      ['plain', 'Listenzeichen entfernen', 'Retirer la numérotation'],
      ['clean', 'Abstände bereinigen', 'Nettoyer les espaces']
    ])
      d.append(
        button('fmt-' + id, T(de, fr), () => {
          d.close();
          format(id);
        })
      );
    finishPanel(d);
  }
  function inserts() {
    const d = panel('insertion', T('Einfügen', 'Insérer'));
    for (const [code, label] of [
      ['jetzt', T('Uhrzeit', 'Heure')],
      ['heute', T('Heute', 'Aujourd’hui')],
      ['gestern', T('Gestern', 'Hier')],
      ['az', T('Aktenzeichen', 'Référence')],
      ['ort', T('Ort', 'Lieu')]
    ]) {
      const value = Studio.timeCode(code, ctx());
      const b = button('ins-' + code, label + ' · ' + (value || '—'), () => {
        d.close();
        put(value);
      });
      b.disabled = !value;
      d.append(b);
    }
    for (const x of atItems())
      d.append(
        el('button', {
          class: 'issue',
          text: x.label,
          onclick: () => {
            d.close();
            put(x.text);
          }
        })
      );
    d.append(el('h3', { text: T('Passende Bausteine', 'Modèles suggérés') }));
    for (const t of relevant())
      d.append(
        el('button', {
          class: 'issue',
          text: t.title,
          onclick: () => {
            d.close();
            insertTemplate(t);
          }
        })
      );
    finishPanel(d);
  }
  function help() {
    const d = panel('shortcuts', T('Schreiben per Tastatur', 'Raccourcis de rédaction'));
    for (const [key, de, fr] of [
      ['@  /', 'Falldaten oder Bausteine am Zeilenanfang', 'Données ou modèles en début de ligne'],
      ['Tab', 'Vorschlag übernehmen oder Feld wechseln', 'Accepter ou passer au champ suivant'],
      [
        ';jetzt  ;heute  ;gestern  ;az  ;ort',
        'Mit Leertaste einsetzen',
        ';maintenant  ;aujourdhui  ;hier  ;ref  ;lieu'
      ],
      [
        'SUB1.N  .V  .P  .G  .R  .A',
        'Nachname, Vorname, Personalien, Geburt, Rolle, Adresse',
        'Nom, prénom, identité, naissance, rôle, adresse'
      ],
      ['SUB1.B  .BA  .BD', 'Rolle im Nominativ, Akkusativ, Dativ', 'Rôle, complément direct et indirect'],
      ['SUB1.ER  .IHN  .IHM  .SEIN', 'Pronomen nach Geschlecht', 'Pronoms selon le sexe'],
      ['Alt + 1 / 2 / 3', 'Bausteine, Falldaten, Fokus', 'Modèles, données, concentration'],
      ['Alt + I / C / M', 'Einfügen, Ablage, Format', 'Insertion, extraits, format'],
      ['Alt + S / H', 'Synonyme, Suchen und Ersetzen', 'Synonymes, rechercher et remplacer'],
      ['F7  ·  Alt + Enter', 'Sprachprüfung, Abschlusskontrolle', 'Correction, vérification finale'],
      ['Ctrl / ⌘ + Z · ⇧ Z', 'Rückgängig, Wiederholen', 'Annuler, rétablir']
    ])
      d.append(el('p', {}, el('kbd', { text: key }), '  ' + T(de, fr)));
    finishPanel(d);
  }
  function synonyms(e) {
    let pos = ta.selectionStart;
    if (e.type === 'contextmenu' && !selection()) {
      // Locate the word under the pointer using the editor's aligned text layer.
      if (marks.textContent !== ta.value + '\n') paint(ta.value, liveHits);
      const walker = document.createTreeWalker(marks, NodeFilter.SHOW_TEXT);
      let node,
        base = 0;
      pos = -1;
      while ((node = walker.nextNode())) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const box = range.getBoundingClientRect();
        if (e.clientY >= box.top && e.clientY <= box.bottom) {
          for (const m of node.data.matchAll(/\p{L}+/gu)) {
            range.setStart(node, m.index);
            range.setEnd(node, m.index + m[0].length);
            if (
              [...range.getClientRects()].some(
                (r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
              )
            ) {
              pos = base + m.index;
              break;
            }
          }
        }
        if (pos !== -1) break;
        base += node.length;
      }
    }
    const word = [...ta.value.matchAll(/\p{L}+/gu)].find((m) => m.index <= pos && pos <= m.index + m[0].length);
    if (!word || protectedAt(word.index, word[0]) || (selection() && ta.selectionEnd > word.index + word[0].length))
      return;
    const options = Studio.alternatives(word[0], lang);
    if (!options.length) return;
    e.preventDefault();
    const d = panel('synonyms', T('Wortalternativen', 'Synonymes') + ' · ' + word[0]);
    d.append(el('p', { text: T('Bedeutung im Kontext prüfen.', 'Vérifiez le sens en contexte.') }));
    for (const option of options)
      d.append(
        el('button', {
          text: option,
          onclick: () => {
            d.close();
            edit(word.index, word.index + word[0].length, option);
          }
        })
      );
    finishPanel(d);
  }
  ta.addEventListener('contextmenu', (e) => {
    if (!e.defaultPrevented) synonyms(e);
  });
  $('findbar').append(
    el('input', { id: 'replace-with', autocomplete: 'off' }),
    button('one', '', () => replaceMatches(false)),
    button('every', '', () => replaceMatches(true))
  );
  function replaceMatches(all) {
    if (!query.value) return;
    const matches = [...ta.value.matchAll(new RegExp(escRx(query.value), 'giu'))];
    const spans = quoteSpans(ta.value);
    const free = matches.filter((m) => !spans.some(([a, b]) => m.index < b && m.index + m[0].length > a));
    const replacement = $('replace-with').value;
    if (!free.length) return ($('found').textContent = T('Keine freien Treffer', 'Aucun résultat libre'));
    if (all) {
      if (
        !confirm(
          free.length + T(' Treffer außerhalb von Zitaten ersetzen?', ' occurrences hors citations à remplacer ?')
        )
      )
        return;
      let text = ta.value;
      for (const m of free.reverse()) text = text.slice(0, m.index) + replacement + text.slice(m.index + m[0].length);
      edit(0, ta.value.length, text);
    } else {
      const m = free.find((m) => m.index >= ta.selectionStart) || free[0];
      edit(m.index, m.index + m[0].length, replacement);
    }
    searchText(1);
  }
  document.addEventListener('keydown', (e) => {
    if (e.isComposing || document.querySelector('dialog[open]')) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const key = e.key.toLowerCase(),
        id = {
          1: 'toggle-lib',
          2: 'toggle-data',
          3: 'toggle-focus',
          i: 'insert',
          c: 'clips',
          m: 'format',
          h: 'find',
          enter: 'check-report'
        }[key];
      if (id) {
        e.preventDefault();
        $(id).click();
      }
      if (key === 's' && e.target === ta) synonyms(e);
    }
  });
  ta.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing) return;
      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && ['z', 'y'].includes(key)) {
        const redo = e.shiftKey || key === 'y';
        if (!redo && undoStack.length && !stack().past.length) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        travel(redo ? 1 : -1);
        return;
      }
      if (key !== 'enter' || e.shiftKey || !pop.hidden || ta.selectionStart !== ta.selectionEnd) return;
      const a = ta.selectionStart;
      if (ta.value[a] && ta.value[a] !== '\n') return;
      const line = ta.value.slice(0, a).split('\n').pop(),
        m = /^( *)(?:(\d{1,5})([.)])|([•-])) (.*)$/.exec(line);
      if (!m || quoteSpans(ta.value).some(([x, y]) => a > x && a < y)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!m[5].trim()) edit(a - line.length, a, '');
      else put('\n' + m[1] + (m[4] || +m[2] + 1 + m[3]) + ' ');
    },
    true
  );
  function relevant() {
    const words =
      ta.value
        .slice(Math.max(0, ta.selectionStart - 500), ta.selectionStart)
        .toLowerCase()
        .match(/\p{L}{4,}/gu) || [];
    const context = new Set(words.map((s) => s.slice(0, 5)));
    const score = (t) =>
      (t.title + ' ' + t.body.slice(0, 250))
        .toLowerCase()
        .match(/\p{L}{4,}/gu)
        ?.filter((w) => context.has(w.slice(0, 5))).length || 0;
    return sortedTemplates().sort((a, b) => score(b) - score(a));
  }
  // Briefly open a closed rail on hover. Clicking pins it, leaving dismisses it.
  for (const name of ['lib', 'data']) {
    const b = $('toggle-' + name),
      pane = document.querySelector('.' + name);
    let timer;
    function leave() {
      clearTimeout(timer);
      timer = setTimeout(() => pane.classList.remove('peek'), 250);
    }
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || innerWidth < 1051) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (
          document.body.classList.contains('hide-' + name) &&
          assistant.hidden &&
          !document.body.classList.contains('hide-focus')
        )
          pane.classList.add('peek');
      }, 500);
    });
    b.addEventListener('pointerleave', leave);
    pane.addEventListener('pointerenter', () => clearTimeout(timer));
    pane.addEventListener('pointerleave', leave);
    b.addEventListener('click', () => {
      clearTimeout(timer);
      pane.classList.remove('peek');
    });
    pane.addEventListener('click', () => {
      if (!pane.classList.contains('peek')) return;
      document.body.classList.remove('hide-' + name);
      pane.classList.remove('peek');
      syncModes();
    });
  }
  window.addEventListener('pr-reset', () => {
    clips.length = 0;
    $('replace-with').value = '';
  });

  document.querySelectorAll('.data,.head').forEach((node) => node.addEventListener('change', () => queueCheck(0)));
  const dirty = () =>
    !!(
      ta.value.trim() ||
      docs.some((doc, i) => i !== current && doc.text.trim()) ||
      people.some(Boolean) ||
      vehicles.some(Boolean) ||
      objects.some(Boolean) ||
      headers.slice(1).some(val)
    );
  const snapshot = () => ({
    workspace: {
      docs: docs.map((d, i) =>
        i === current ? { ...d, text: ta.value, fields: [...must], language: lang, pos: ta.selectionStart } : d
      ),
      current,
      previousNames
    },
    text: ta.value,
    people,
    vehicles,
    objects,
    lang,
    fields: [...must],
    header: headers.map(val),
    selected: $('tpl-person').value
  });
  function restoreState(state) {
    resetAuto();
    resetWorkspace();
    if (state.workspace) ({ docs, current, previousNames } = state.workspace);
    ta.value = state.text;
    stack().text = ta.value;
    people = state.people;
    vehicles = state.vehicles;
    objects = state.objects;
    must = new Set(state.fields);
    headers.forEach((h, i) => ($(h).value = state.header[i]));
    setLang(state.lang);
    renderPeople();
    renderRecords();
    renderPersonChoice();
    $('tpl-person').value = state.selected;
    refreshInfo();
  }
  draft = PRDraft.attach({ finish:()=>resetReport(true), resume:()=>session.resume(), protect: () => session.protect(), $, el, T, dialog, ta, say, dirty, state: snapshot, restore: restoreState });
  const autosave = el('span', { id: 'autosave', class: 'muted small', role: 'status' });
  $('ed-info').parentNode.append(autosave);
  session = PRSession.attach({
    notifyDraft:()=>draft.notify(true),
    T,
    say,
    dirty,
    state: snapshot,
    restore: restoreState,
    status: autosave,
    lang: () => lang
  });
  handover = PRHandover.attach({
    $,
    el,
    T,
    dialog,
    say,
    dirty,
    state: snapshot,
    restore: state => {
      stopDraft();
      restoreState(state);
    },
    saved: async () => { await session.clear(); await session.save(true); }
  });
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.ready
      .then(async () => {
        const c = await caches.open(PR_RELEASE.cache);
        const ok = (await Promise.all(PR_RELEASE.assets.map((path) => c.match(path)))).every(Boolean);
        $('ready').dataset.ok = String(ok);
        updateReady();
        if (ok) {
          if (!ta.value.trim() && !worker) {
            worker = new Worker('./proof-worker.js', { type: 'module' });
            worker.postMessage({ type: 'check', language: lang, text: ' ', id: -1 });
          }
          queueCheck(0);
        }
      })
      .catch(() => {});
  function updateReady() {
    $('ready').textContent =
      $('ready').dataset.ok === 'true'
        ? T('Offline bereit · DE / FR', 'Hors ligne · DE / FR')
        : T('Offline-Dateien werden geprüft …', 'Vérification des fichiers …');
  }
  setTimeout(() => {
    if (!$('ready').dataset.ok || $('ready').dataset.ok !== 'true')
      $('ready').textContent = T('Offline-Schutz noch nicht bereit', 'Mode hors ligne indisponible');
  }, 60000);
  // ---------- Start ----------
  $('version').textContent = window.PR_RELEASE ? 'v' + window.PR_RELEASE.v : '';
  renderPeople();
  renderRecords();
  setLang(lang);
  // Handy: der Text bekommt den ganzen Bildschirm, Kopfdaten/Bausteine/Falldaten auf Abruf
  if (narrow()) document.body.classList.add('compact-head', 'hide-lib', 'hide-data');
  else {
    document.body.classList.add('hide-data');
    ta.focus();
  }
  syncModes();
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
            T(
              'Neue Version bereit. Kopiere zuerst, was du brauchst. ',
              'Mise à jour prête. Copiez votre texte avant de recharger. '
            ),
            el('button', { type: 'button', text: T('Jetzt neu laden', 'Recharger'), onclick: async () => {
              if (dirty()) {
                const before=JSON.stringify(snapshot());
                const ok=draft.active()?await draft.flush():await session.save(true);
                if (!ok || before!==JSON.stringify(snapshot())) {
                  say(T('Neu laden gestoppt. Sicherung prüfen.','Rechargement arrêté. Vérifiez la sauvegarde.'));
                  return;
                }
              }
              location.reload();
            } })
          )
        );
      });
  }

}
function blockedTab() {
  const panel = document.createElement('main');
  panel.className='writer-blocked';
  const heading=document.createElement('h1'), note=document.createElement('p'), retry=document.createElement('button');
  heading.textContent='PoliceReport ist bereits geöffnet';
  note.textContent='Schließe den anderen Tab nach dem Speichern und versuche es erneut. / Fermez l’autre onglet après enregistrement et réessayez.';
  retry.textContent='Erneut öffnen / Réessayer';
  retry.onclick=()=>location.reload();
  panel.append(heading,note,retry);
  document.body.replaceChildren(panel);
  document.body.inert=false;
}
if (navigator.locks?.request) {
  document.body.inert=true;
  navigator.locks.request('policereport-session-writer',{ifAvailable:true},lock=>{
    if (!lock) return blockedTab();
    document.body.inert=false;
    startPoliceReport();
    return new Promise(resolve=>window.addEventListener('pagehide',resolve,{once:true}));
  });
  window.addEventListener('pageshow',e=>{if(e.persisted) location.reload();});
} else {
  startPoliceReport();
  const notice=document.createElement('p');
  notice.className='writer-notice';
  notice.textContent='Tab-Schutz nicht verfügbar. Nur einen Tab verwenden. / Utilisez un seul onglet.';
  document.querySelector('.main').before(notice);
}
