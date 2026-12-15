'use strict';
// Offence packages (which enclosures, forms and text modules belong to an offence) and a completeness check.
// The packages are generic defaults; nothing here is stored.
(() => {
  const $ = (id) => document.getElementById(id);
  const A = 'Anzeige / Klage',
    EB = 'Einvernahme beschuldigte Person',
    EG = 'Einvernahme geschädigte Person',
    EZ = 'Einvernahme Zeuge / Zeugin',
    BE = 'Beschlagnahmung',
    SI = 'Sicherstellung',
    BI = 'Bildakte';
  const PACKAGES = {
    Ladendiebstahl: {
      docs: [A, EB, EG, BE, BI],
      forms: ['ladendiebstahl', 'personalien'],
      templates: ['ladendiebstahl', 'diebstahl'],
      roles: ['suspect', 'injured'],
      objects: true
    },
    Diebstahl: {
      docs: [A, EG, SI, BI],
      forms: ['diebstahl', 'personalien'],
      templates: ['diebstahl'],
      roles: ['injured'],
      objects: true
    },
    Sachbeschädigung: {
      docs: [A, EG, EB, BI],
      forms: ['sachbeschädigung', 'personalien'],
      templates: ['sachbeschädigung'],
      roles: ['injured']
    },
    'Körperverletzung / Tätlichkeit': {
      docs: [A, EB, EG, EZ, BI],
      forms: ['personalien'],
      templates: ['körperverletzung', 'tätlichkeit'],
      roles: ['suspect', 'injured']
    },
    Hausfriedensbruch: {
      docs: [A, EG, EB],
      forms: ['hausfriedensbruch', 'personalien'],
      templates: ['hausfriedensbruch'],
      roles: ['suspect', 'injured']
    },
    Betäubungsmittel: {
      docs: [SI, EB, BI],
      forms: ['betäubungsmittel', 'personalien'],
      templates: ['betäubungsmittel'],
      roles: ['suspect'],
      objects: true
    },
    Verkehrsunfall: {
      docs: [A, EB, EZ, BI],
      forms: ['unfall', 'personalien'],
      templates: ['unfall', 'verkehr'],
      roles: [],
      vehicles: true
    },
    'Anderes Delikt (nur Grundprüfung)': { docs: [], forms: [], templates: [], roles: [] }
  };
  const ROLE_NAMES = {
    suspect: 'beschuldigte Person',
    injured: 'geschädigte Person',
    witness: 'Zeuge / Zeugin'
  };
  const sel = $('d-select');
  for (const k of Object.keys(PACKAGES)) sel.append(new Option(k, k));
  const say = (m) => ($('d-status').textContent = m || '');

  $('d-apply').onclick = async () => {
    const pkg = PACKAGES[sel.value];
    if (!pkg) return;
    const added = [],
      kept = [];
    for (const type of pkg.docs) (window.PRAkte.addDoc(type) ? added : kept).push(type);
    const formsMissing = [];
    let formsAdded = 0;
    for (const kw of pkg.forms) (await window.PRForms.addByKeyword(kw)) ? formsAdded++ : formsMissing.push(kw);
    let tplAdded = 0;
    if (typeof templates !== 'undefined' && typeof addSection === 'function') {
      for (const kw of pkg.templates) {
        const t = templates.find((x) => x.title.toLowerCase().includes(kw));
        if (t && !sections.some((s) => s.title === t.title)) {
          addSection(t, { stay: true });
          tplAdded++;
          break;
        }
      }
      window.studioRefresh?.();
    }
    say(
      'Paket «' + sel.value + '»: ' + added.length + ' Anlage(n) angelegt' +
        (kept.length ? ' (' + kept.length + ' schon vorhanden)' : '') + ', ' +
        formsAdded + ' Formular(e) hinzugefügt' +
        (formsMissing.length ? ' (nicht im Ordner gefunden: ' + formsMissing.join(', ') + ')' : '') + ', ' +
        tplAdded + ' Textbaustein(e) eingefügt.'
    );
    check();
  };

  function check() {
    const pkg = PACKAGES[sel.value] || PACKAGES['Anderes Delikt (nur Grundprüfung)'];
    const items = []; // [ok, text, optional]
    const add = (ok, text, optional) => items.push([ok, text, optional]);
    const v = (id) => ($(id) ? $(id).value.trim() : '');
    add(/^\d{6}$/.test(window.PRAkte.number()), 'Aktenzeichen mit 6-stelliger Nummer');
    add(!!v('context-date'), 'Datum');
    add(!!v('context-time'), 'Uhrzeit', true);
    add(!!v('context-place'), 'Ort');
    add(!!v('f-officer1'), 'Amtierende(r)', true);
    const ppl = typeof people === 'undefined' ? [] : people;
    add(ppl.length > 0, 'Mindestens eine Person erfasst');
    for (const r of pkg.roles)
      add(ppl.some((p) => p.role === r), 'Person mit Rolle «' + ROLE_NAMES[r] + '»');
    const data = window.studioGetData?.() || { records: {} };
    if (pkg.objects) add((data.records.objects || []).length > 0, 'Gegenstand / Beweismittel erfasst');
    if (pkg.vehicles) add((data.records.vehicles || []).length > 0, 'Fahrzeug erfasst');
    const docs = window.PRAkte.list();
    for (const type of pkg.docs) add(docs.some((d) => d.type === type), 'Anlage «' + type + '»');
    add(docs.every((d) => d.date), 'Alle Anlagen mit Datum', docs.length === 0);
    const sec = typeof sections === 'undefined' ? [] : sections;
    add(sec.length > 0, 'Bericht (Stammprotokoll) hat Abschnitte');
    if (sec.length) add($('checks')?.classList.contains('complete'), 'Bericht ohne offene Felder');
    const empty = window.PRForms.emptyCount();
    add(empty === 0, 'Formulare ohne leere Lücken' + (empty ? ' (' + empty + ' leer)' : ''), !window.PRForms.hasWork());
    const warn = document.querySelectorAll('#audit-list li').length;
    add(warn === 0, 'Prüfliste ohne Warnungen' + (warn ? ' (' + warn + ')' : ''), true);
    const list = $('d-list');
    list.replaceChildren();
    for (const [ok, text, optional] of items) {
      const li = document.createElement('li');
      li.className = ok ? 'ok' : optional ? 'opt' : 'no';
      li.textContent = text;
      list.append(li);
    }
    const required = items.filter((i) => !i[2]),
      done = required.filter((i) => i[0]).length;
    $('d-summary').textContent =
      done + ' von ' + required.length + ' Pflichtpunkten erfüllt' + (done === required.length ? ' – bereit zur Abgabe.' : '.');
    return { done, total: required.length };
  }
  $('d-check').onclick = check;
  sel.onchange = check;
  const prevShown = window.PRAkte.shown;
  window.PRAkte.shown = () => {
    prevShown();
    check();
  };
  window.PRDelikt = { check, packages: PACKAGES };
})();
