'use strict';
// Free-writing workspace: type the protocol yourself; "@" inserts persons / data tokens, "/" inserts a
// template (with the data already entered), Tab jumps between {{fields}}. The text lives in an ordinary
// report passage, so preview, checks, proofreading and export work as usual.
(() => {
  const $ = (id) => document.getElementById(id);
  const ta = $('w-text'),
    pop = $('w-pop');
  const WRITER_TITLE = 'Stammprotokoll (Text)';
  const T = (de, fr) => lang === 'de' ? de : fr;
  const fieldName = () => (lang === 'de' ? 'Text' : 'Texte');
  const say = (m) => ($('w-status').textContent = m || '');
  const ctx = () => {
    const v = (id) => ($(id) ? $(id).value.trim() : '');
    const az = window.PRAkte?.number() && /^\d{6}$/.test(window.PRAkte.number()) ? window.PRAkte.stamm() : '';
    return { date: v('context-date'), time: v('context-time'), place: v('context-place'), az, officer: v('f-officer1') };
  };
  window.PRCtx = ctx;

  // ---------- text <-> report passage ----------
  const findSection = () => sections.find((s) => s.title === WRITER_TITLE);
  function ensureSection() {
    let s = findSection();
    if (!s) {
      addSection({ title: WRITER_TITLE, body: '{{' + fieldName() + '}}' }, { stay: true });
      s = sections.at(-1);
    }
    return s;
  }
  const fieldKey = (s) => K((s.body.match(/\{\{\s*([^{}]+?)\s*\}\}/) || [])[1] || fieldName());
  let busy = false; // re-renders triggered by our own edits must not reload the textarea
  function sync() {
    busy = true;
    const focused = document.activeElement === ta,
      [a, b] = [ta.selectionStart, ta.selectionEnd];
    try {
      syncNow();
    } finally {
      busy = false;
      if (focused && document.activeElement !== ta) {
        ta.focus(); // re-rendering the workspace may have dropped the focus
        ta.setSelectionRange(a, b);
      }
    }
  }
  function syncNow() {
    const text = ta.value;
    let s = findSection();
    if (!s && text.trim()) s = ensureSection();
    if (s) s.values[fieldKey(s)] = text;
    renderPreview();
    window.studioCounts?.();
    drawPreview();
  }
  function load() {
    const s = findSection();
    ta.value = s ? s.values[fieldKey(s)] || '' : '';
    drawPreview();
  }
  const drawPreview = () => {
    const expanded = PRChecks.expandTokens(ta.value, people, ctx());
    $('w-preview').textContent = expanded || '—';
    const words = expanded.trim() ? expanded.trim().split(/\s+/).length : 0;
    const pending = (expanded.match(/\{\{[^{}]+\}\}/g) || []).length;
    $('w-count').textContent = words + T(' Wörter', ' mots') +
      (pending ? ' · ' + pending + T(' offene Felder', ' champs ouverts') : '');
  };

  // ---------- token list ----------
  // vehicles and objects recorded in their own workspaces, as insertable text
  const recordItems = () => {
    const rec = window.studioGetData?.().records || {};
    const out = [];
    (rec.vehicles || []).forEach((v, i) => {
      const model = [v.make, v.color].filter(Boolean).join(', ');
      const full = [model, v.plate && '(' + v.plate + ')'].filter(Boolean).join(' ');
      if (full) out.push({ label: 'FZG' + (i + 1) + ' · ' + full, text: full });
      if (v.plate) out.push({ label: 'FZG' + (i + 1) + ' · Kennzeichen · ' + v.plate, text: v.plate });
    });
    (rec.objects || []).forEach((o, i) => {
      const full = [o.name, o.description && '(' + o.description + ')'].filter(Boolean).join(' ');
      if (full) out.push({ label: 'GEG' + (i + 1) + ' · ' + full, text: full });
    });
    return out;
  };
  function renderTokens() {
    const box = $('w-tokens');
    box.replaceChildren();
    const add = (label, token) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'secondary small';
      b.textContent = label;
      b.onclick = () => {
        insert(token, ta.selectionStart, ta.selectionEnd);
        ta.focus();
      };
      box.append(b);
    };
    people.forEach((person, i) => {
      if (person.name.trim()) add('SUB' + (i + 1) + ' · ' + person.name, person.name);
    });
    for (const [l, t] of [
      ['Datum', '@D'],
      ['Uhrzeit', '@T'],
      ['Ort', '@O'],
      ['Aktenzeichen', '@AZ'],
      ['Amtierende(r)', '@N']
    ])
      add(l + ' · ' + t, PRChecks.expandTokens(t, people, ctx()));
    for (const item of recordItems()) add(item.label, item.text);
    if (!people.length) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'Personen im Bereich «Personen» erfassen, dann stehen SUB1, SUB2 … hier bereit.';
      box.prepend(p);
    }
  }

  // ---------- inserting ----------
  function insert(text, from, to, selectField) {
    ta.focus();
    ta.setSelectionRange(from, to);
    if (!document.execCommand('insertText', false, text)) ta.setRangeText(text, from, to, 'end');
    if (selectField) {
      const m = /\{\{[^{}]+\}\}/.exec(text);
      if (m) ta.setSelectionRange(from + m.index, from + m.index + m[0].length);
    }
    sync();
  }
  // template text with known data filled in; person-like fields become SUB1
  function templateText(t) {
    const options = new Proxy({}, { get: () => true });
    const selected = people.findIndex((person) => person.id === $('w-template-person').value);
    const person = people[selected];
    const token = 'SUB' + (selected + 1);
    let body = PRFeatures.activeBody({ body: t.body, options, grammar: PRChecks.autoGrammar([person]) || 'm' });
    const keyOf = (f) => f.toLowerCase().trim();
    body = body.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, f) => {
      const k = keyOf(f);
      // date/time/place only when the template marks the field as automatic
      if (t.rules?.[k] === 'auto') {
        if (['datum', 'date'].includes(k)) return ctx().date ? '@D' : m;
        if (['uhrzeit', 'heure'].includes(k)) return ctx().time ? '@T' : m;
        if (['ort', 'lieu'].includes(k)) return ctx().place ? '@O' : m;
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
    return PRChecks.expandTokens(body, people, ctx());
  }

  const templateSearch = $('w-template-search');
  const templatePerson = $('w-template-person');
  function renderPersonChoice() {
    const previous = templatePerson.value;
    templatePerson.replaceChildren(...people.map((person, index) =>
      new Option('SUB' + (index + 1) + ' · ' + (person.name || T('Ohne Namen', 'Sans nom')), person.id)));
    templatePerson.append(new Option(T('Person später einsetzen', 'Choisir plus tard'), ''));
    if (previous && people.some((person) => person.id === previous)) templatePerson.value = previous;
    else if (!people.length) templatePerson.value = '';
  }
  let wCat = '';
  function renderChips() {
    const box = $('w-chips');
    box.replaceChildren();
    if (wCat && !Object.hasOwn(groups, wCat)) wCat = '';
    const make = (label, value) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'filter' + (wCat === value ? ' active' : '');
      b.textContent = label;
      b.setAttribute('aria-pressed', String(wCat === value));
      b.onclick = () => {
        wCat = value;
        renderTemplateList();
      };
      box.append(b);
    };
    make(T('Alle', 'Toutes'), '');
    for (const [key, name] of Object.entries(groups)) make(tr(name), key);
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'filter';
    edit.textContent = T('✎ Kategorien', '✎ Catégories');
    edit.onclick = () => openCategoryDialog();
    box.append(edit);
  }
  function renderTemplateList() {
    const list = $('w-template-list');
    const query = templateSearch.value.trim().toLocaleLowerCase();
    renderChips();
    const matches = templates.filter(
      (template) =>
        template.title.toLocaleLowerCase().includes(query) && (!wCat || safeCategory(template) === wCat)
    
    ).sort((a, b) => a.title.localeCompare(b.title, lang, { sensitivity: 'base', numeric: true }));
    list.replaceChildren();
    for (const template of matches) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'writer-template';
      const title = document.createElement('strong');
      title.textContent = template.title;
      const action = document.createElement('span');
      action.textContent = T('Einfügen', 'Insérer');
      row.append(title, action);
      row.onclick = () => {
        closePop();
        insert(templateText(template), ta.selectionStart, ta.selectionEnd, true);
        say(T('Vorlage eingefügt: ', 'Modèle inséré : ') + template.title);
      };
      const item = document.createElement('article');
      item.className = 'writer-template-item';
      const actions = document.createElement('details');
      actions.className = 'tpl-menu';
      const summary = document.createElement('summary');
      summary.textContent = '⋯';
      summary.setAttribute('aria-label', T('Mehr', 'Plus') + ' · ' + template.title);
      actions.append(summary);
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'secondary small';
      edit.textContent = T('Bearbeiten', 'Modifier');
      edit.setAttribute('aria-label', edit.textContent + ' · ' + template.title);
      edit.onclick = () => openEditor(template);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'danger small';
      remove.textContent = T('Löschen', 'Supprimer');
      remove.setAttribute('aria-label', remove.textContent + ' · ' + template.title);
      remove.onclick = () => {
        if (deleteTemplate(template)) {
          renderTemplateList();
          templateSearch.focus();
        }
      };
      actions.append(edit, remove);
      item.append(row, actions);
      list.append(item);
    }
    if (!matches.length) list.append(T('Keine passenden Vorlagen.', 'Aucun modèle correspondant.'));
  }
  templateSearch.addEventListener('input', renderTemplateList);
  $('editor').addEventListener('close', renderTemplateList);
  $('w-new-template').onclick = () => {
    openEditor(null);
    if (wCat) $('template-category').value = wCat;
  };
  $('w-finish').onclick = () => {
    expandBeforeCaret(true);
    sync();
    window.studioOpenReport?.();
  };

  // ---------- suggestion popup ----------
  let pop_ = null; // { kind, start, items, sel }
  const tokenItems = () => {
    const items = [];
    people.forEach((p, i) => {
      const n = 'SUB' + (i + 1);
      if (p.name.trim()) items.push({ label: n + ' · ' + p.name, text: p.name });
      for (const [part, label] of [['Name', 'Nachname'], ['Vorname', 'Vorname'], ['geb', 'Geburtsdatum'], ['adr', 'Adresse'], ['tel', 'Telefon']]) {
        const token = n + '.' + part;
        const value = PRChecks.expandTokens(token, people);
        if (value !== token) items.push({ label: token + ' · ' + label + ' · ' + value, text: value });
      }
    });
    for (const [l, t] of [['Datum', '@D'], ['Uhrzeit', '@T'], ['Ort', '@O'], ['Aktenzeichen', '@AZ'], ['Amtierende(r)', '@N']])
      items.push({ label: t + ' · ' + l, text: PRChecks.expandTokens(t, people, ctx()) });
    return items.concat(recordItems());
  };
  const templateItems = () =>
    templates.map((t) => ({ label: t.title, text: templateText(t), field: true }));
  function openPop(kind, start, filter) {
    const all = kind === '@' ? tokenItems() : templateItems();
    const q = (filter || '').toLowerCase();
    const items = all.filter((i) => i.label.toLowerCase().includes(q)).slice(0, 40);
    if (!items.length) return closePop();
    pop_ = { kind, start, items, sel: Math.min(pop_?.sel || 0, items.length - 1) };
    drawPop();
  }
  function drawPop() {
    pop.replaceChildren();
    pop_.items.forEach((it, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === pop_.sel));
      li.textContent = it.label;
      li.onmousedown = (e) => {
        e.preventDefault();
        choose(i);
      };
      pop.append(li);
    });
    pop.hidden = false;
    pop.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }
  function closePop() {
    pop_ = null;
    pop.hidden = true;
  }
  function choose(i) {
    const it = pop_.items[i],
      start = pop_.start,
      caret = ta.selectionStart;
    closePop();
    insert(it.text, start, caret, it.field);
  }
  function detectTrigger() {
    const caret = ta.selectionStart;
    const before = ta.value.slice(0, caret);
    const mention = /(?:^|[\s(])(@[^\s@]*)$/.exec(before);
    if (mention) return openPop('@', caret - mention[1].length, mention[1].slice(1));
    const slash = /(?:^|\n)(\/[^\n]*)$/.exec(before);
    if (slash) return openPop('/', caret - slash[1].length, slash[1].slice(1));
    if (pop_ && pop_.kind === 'ctrl') return;
    closePop();
  }
  // Wait for a delimiter so SUB1 can still become SUB10 or SUB1.Name.
  const shortcutPattern = /(^|[\s(\[“«])(@?SUB\d{1,2}(?:\.(?:Name|Vorname|geb|adr|tel|Anrede|er))?|@P\d{1,2}(?:\.(?:Name|Vorname|geb|adr|tel|Anrede|er))?|@(?:AZ|D|T|O|N))(?=$|[\s,;:!?\])”»]|\.(?=\s|$))/gi;
  function expandEditorShortcuts(text) {
    return text.replace(shortcutPattern, (match, prefix, shortcut) => {
      const normalized = /^@SUB/i.test(shortcut) ? shortcut.slice(1) :
        /^@(AZ|D|T|O|N)$/i.test(shortcut) ? shortcut.toUpperCase() : shortcut;
      const value = PRChecks.expandTokens(normalized, people, ctx());
      return value === normalized ? match : prefix + value;
    });
  }
  function expandBeforeCaret(force = false) {
    if (ta.selectionStart !== ta.selectionEnd) return;
    const caret = ta.selectionStart;
    const before = ta.value.slice(0, caret);
    if (!force && !/[\s,;:!?\])”»]$/.test(before)) return;
    const expanded = expandEditorShortcuts(before);
    if (expanded !== before) ta.setRangeText(expanded, 0, caret, 'end');
  }
  ta.addEventListener('input', (event) => {
    if (event.isComposing) return;
    if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') {
      expandBeforeCaret(event.inputType === 'insertFromPaste');
    }
    sync();
    detectTrigger();
  });
  ta.addEventListener('blur', () => setTimeout(closePop, 120));
  ta.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
      e.preventDefault();
      pop_ = null;
      return openPop('/', ta.selectionStart, '');
    }
    if (pop_ && !pop.hidden) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        pop_.sel = (pop_.sel + (e.key === 'ArrowDown' ? 1 : -1) + pop_.items.length) % pop_.items.length;
        return drawPop();
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        return choose(pop_.sel);
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        return closePop();
      }
    }
    if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      expandBeforeCaret(true);
      sync();
      if (jump(e.shiftKey ? -1 : 1)) e.preventDefault();
    }
  });
  ta.addEventListener('keyup', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) detectTrigger();
  });
  // jump to the next / previous {{field}}
  function jump(dir) {
    const text = ta.value;
    const re = /\{\{[^{}]+\}\}/g;
    const all = [...text.matchAll(re)];
    if (!all.length) return false;
    const pos = dir > 0 ? ta.selectionEnd : ta.selectionStart;
    const next =
      dir > 0
        ? all.find((m) => m.index >= pos && !(m.index === ta.selectionStart && m.index + m[0].length === ta.selectionEnd))
        : [...all].reverse().find((m) => m.index + m[0].length <= pos - (ta.selectionStart === ta.selectionEnd ? 0 : 1) && m.index < pos);
    if (!next) return false;
    ta.setSelectionRange(next.index, next.index + next[0].length);
    return true;
  }
  $('w-next').onclick = () => {
    ta.focus();
    if (!jump(1)) say('Keine offenen Felder {{…}} im Text.');
  };
  $('w-tpl').onclick = () => {
    ta.focus();
    pop_ = null;
    openPop('/', ta.selectionStart, '');
  };
  $('w-expand').onclick = () => {
    const out = expandEditorShortcuts(ta.value);
    if (out === ta.value) return say('Keine Kürzel zum Ersetzen.');
    if (!confirm('Kürzel (SUB1, @D …) im Text durch die aktuellen Angaben ersetzen? Danach folgen sie Änderungen nicht mehr.')) return;
    ta.value = out;
    sync();
    say('Kürzel ersetzt.');
  };

  // ---------- selection -> template ----------
  function abstractText(text) {
    let t = text;
    const c = ctx();
    people.forEach((p, i) => {
      const n = 'SUB' + (i + 1);
      const s = PRChecks.splitName(p.name);
      const rep = (v, token) => {
        if (v && v.length > 1) t = t.split(v).join(token);
      };
      rep(p.name, n);
      rep(p.birth, n + '.geb');
      rep(p.address, n + '.adr');
      rep(p.contact, n + '.tel');
      rep(s.lastname, n + '.Name');
      rep(s.firstname, n + '.Vorname');
    });
    for (const [v, token] of [[c.date, '@D'], [c.time, '@T'], [c.place, '@O'], [c.az, '@AZ'], [c.officer, '@N']])
      if (v && v.length > 1) t = t.split(v).join(token);
    return t;
  }
  $('w-save-tpl').onclick = () => {
    const title = $('w-tpl-title').value.trim();
    const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd) || ta.value;
    if (!title) return say('Bitte einen Titel für die Vorlage eingeben.');
    if (!sel.trim()) return say('Kein Text zum Speichern.');
    const t = { id: crypto.randomUUID(), title, body: abstractText(sel).trim(), category: 'custom', session: true, reportDerived: true };
    if (!valid(t)) return say('Vorlage zu lang oder leer (Titel max. 100 Zeichen).');
    templates = [...templates, t];
    renderTemplates();
    renderTemplateList();
    $('w-tpl-title').value = '';
    say(lang === 'de' ? 'Vorlage nur für diese Sitzung verfügbar.' : 'Modèle disponible uniquement pour cette session.');
  };

  window.PRWriter = {
    shown() {
      if (busy) return;
      load();
      renderTokens();
      renderPersonChoice();
      renderTemplateList();
      ta.placeholder = T('Hier kannst du direkt schreiben …', 'Rédigez directement ici…');
      ta.focus();
    },
    reset() {
      ta.value = '';
      drawPreview();
      closePop();
      say('');
    },
    unfilledFields() {
      const section = findSection();
      const text = section?.values[fieldKey(section)] || '';
      return new Set(text.match(/\{\{[^{}]+\}\}/g) || []).size;
    },
    refresh: load,
    abstractText,
    templateText
  };
  load();
})();
