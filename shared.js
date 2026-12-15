'use strict';
// Shared case data ("Angaben"): typed once, used by the report editor and by the Word forms.
// Everything lives in memory only.
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const T = {
    title: ['Angaben', 'Données'],
    sub: ['Einmal eingeben, überall eingesetzt', 'Saisie unique, utilisée partout'],
    case: ['Vorgang', 'Affaire'],
    now: ['Heute und jetzt', 'Maintenant'],
    persons: ['Personen', 'Personnes'],
    add: ['+ Person', '+ Personne'],
    none: ['Keine Personen erfasst.', 'Aucune personne renseignée.'],
    remove: ['Entfernen', 'Supprimer'],
    person: ['Person', 'Personne']
  };
  const GENERAL = [
    ['date', ['Datum', 'Date'], ['TT.MM.JJJJ', 'JJ.MM.AAAA']],
    ['time', ['Uhrzeit', 'Heure'], ['HH:MM', 'HH:MM']],
    ['place', ['Ort', 'Lieu'], ['', ''], true],
    ['unit', ['Dienststelle', 'Service'], ['', '']],
    ['reportNo', ['Protokollnummer', 'N° de rapport'], ['', '']],
    ['officer1', ['Amtierende(r)', 'Agent(e)'], ['', ''], true]
  ];
  const PERSON = [
    ['lastname', ['Name', 'Nom']],
    ['firstname', ['Vorname', 'Prénom']],
    ['birthdate', ['Geburtsdatum', 'Date de naissance']],
    ['birthplace', ['Geburtsort', 'Lieu de naissance']],
    ['nationality', ['Staatsangehörigkeit', 'Nationalité']],
    ['address', ['Adresse', 'Adresse']],
    ['phone', ['Telefon', 'Téléphone']],
    ['profession', ['Beruf', 'Profession']],
    ['idDocument', ['Ausweisdokument', 'Pièce d’identité']]
  ];
  // context-date / context-time / context-place keep their old ids (draft.js and tests use them)
  const inputId = (k) => 'context-' + k;
  let li = 0; // 0 = German, 1 = French
  const t = (k) => T[k][li];
  const people = []; // shared array: never reassigned
  const listeners = [];
  const emit = (kind, info) => listeners.forEach((f) => f(kind, info));
  const general = {};
  for (const [k] of GENERAL)
    Object.defineProperty(general, k, {
      enumerable: true,
      get: () => ($(inputId(k)) ? $(inputId(k)).value : ''),
      set: (v) => {
        if ($(inputId(k))) $(inputId(k)).value = v;
      }
    });
  function newPerson(init) {
    const p = { id: crypto.randomUUID() };
    for (const [k] of PERSON) p[k] = '';
    Object.defineProperty(p, 'name', {
      enumerable: false,
      get() {
        return [this.firstname, this.lastname]
          .map((x) => (x || '').trim())
          .filter(Boolean)
          .join(' ');
      }
    });
    return Object.assign(p, init || {});
  }
  const label = (p, i) => t('person') + ' ' + (i + 1) + (p.name ? ': ' + p.name : '');

  let panel,
    peopleBox,
    titles = [];
  function renderPeople() {
    peopleBox.replaceChildren();
    titles = [];
    if (!people.length) peopleBox.append(el('p', t('none'), 'empty'));
    people.forEach((p, i) => {
      const card = el('div', undefined, 'person-card'),
        head = el('header'),
        title = el('span', label(p, i));
      titles.push(title);
      const del = el('button', t('remove'), 'danger small');
      del.type = 'button';
      del.onclick = () => {
        people.splice(i, 1);
        renderPeople();
        emit('person-removed', { id: p.id, index: i });
      };
      head.append(title, del);
      card.append(head);
      for (const [key, names] of PERSON) {
        const l = el('label', names[li]),
          inp = el('input');
        inp.value = p[key] || '';
        inp.autocomplete = 'off';
        inp.spellcheck = false;
        inp.dataset.personField = key;
        inp.oninput = () => {
          p[key] = inp.value;
          titles.forEach((tt, j) => (tt.textContent = label(people[j], j)));
          emit('person-changed', { id: p.id, index: i });
        };
        l.append(inp);
        card.append(l);
      }
      peopleBox.append(card);
    });
  }
  function build() {
    panel = el('section', undefined, 'panel shared-panel');
    panel.id = 'shared-panel';
    panel.setAttribute('aria-labelledby', 'shared-title');
    const top = el('div', undefined, 'panel-top');
    top.append(el('span', '02', 'step'));
    const pt = el('div', undefined, 'panel-title'),
      h = el('h2', t('title')),
      sub = el('p', t('sub'));
    h.id = 'shared-title';
    pt.append(h, sub);
    top.append(pt);
    const grid = el('div', undefined, 'data-grid');
    grid.id = 'shared-general';
    const nowBtn = el('button', t('now'), 'secondary small');
    nowBtn.id = 'now';
    nowBtn.type = 'button';
    const ph = el('h3', undefined, 'group-title'),
      phText = el('span', t('persons')),
      add = el('button', t('add'), 'small');
    add.id = 'add-person';
    add.type = 'button';
    ph.append(phText, add);
    peopleBox = el('div');
    peopleBox.id = 'people';
    const gh = el('h3', t('case'), 'group-title');
    panel.append(top, gh, grid, nowBtn, ph, peopleBox);
    function fillLabels() {
      h.textContent = t('title');
      sub.textContent = t('sub');
      gh.textContent = t('case');
      nowBtn.textContent = t('now');
      phText.textContent = t('persons');
      add.textContent = t('add');
      for (const [k, names, ph2, wide] of GENERAL) {
        let l = grid.querySelector('[data-k="' + k + '"]');
        if (!l) {
          l = el('label', undefined, wide ? 'wide' : '');
          l.dataset.k = k;
          l.append(document.createTextNode(''));
          const inp = el('input');
          inp.id = inputId(k);
          inp.autocomplete = 'off';
          inp.spellcheck = false;
          inp.oninput = () => emit('general', { key: k });
          l.append(inp);
          grid.append(l);
        }
        l.firstChild.nodeValue = names[li];
        l.querySelector('input').placeholder = ph2[li];
      }
    }
    fillLabels();
    nowBtn.onclick = () => {
      const d = new Date(),
        p = (n) => String(n).padStart(2, '0');
      general.date = p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear();
      general.time = p(d.getHours()) + ':' + p(d.getMinutes());
      emit('general', { key: 'date' });
    };
    add.onclick = () => {
      const p = newPerson();
      people.push(p);
      renderPeople();
      emit('person-added', { id: p.id });
    };
    build.fillLabels = fillLabels;
    renderPeople();
  }
  build();
  const slot = $('report-shared-slot');
  if (slot) slot.append(panel);

  window.PRShared = {
    panel,
    people,
    general,
    data: { general, people },
    newPerson,
    onChange: (f) => listeners.push(f),
    setLanguage(lang) {
      li = lang === 'fr' ? 1 : 0;
      build.fillLabels();
      renderPeople();
    },
    setPeople(list) {
      people.length = 0;
      for (const x of list) people.push(newPerson(x));
      renderPeople();
      emit('people-set');
    },
    reset() {
      for (const [k] of GENERAL) general[k] = '';
      people.length = 0;
      renderPeople();
      emit('reset');
    },
    isEmpty: () => !people.length && !GENERAL.some(([k]) => general[k])
  };
})();
