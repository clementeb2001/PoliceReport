'use strict';
// Consistency checks in the audit list, text size, command palette (Ctrl/Cmd + K).
(() => {
  const $ = (id) => document.getElementById(id);
  const L = (de, fr) => (typeof lang !== 'undefined' && lang === 'fr' ? fr : de);

  // ---------- extra audit entries ----------
  const prevAudit = window.proAudit;
  window.proAudit = () => {
    const out = prevAudit ? prevAudit() : [];
    try {
      const data = window.studioGetData?.();
      for (const sec of sections)
        for (const f of fields(PRFeatures.activeBody(sec)))
          if (sec.rules?.[K(f)] === 'must' && !sectionValue(sec, f).trim())
            out.push(L('Pflichtfeld offen: ', 'Champ obligatoire ouvert : ') + f + ' («' + sec.title + '»)');
      out.push(...PRChecks.textChecks(typeof rawReport === 'string' ? rawReport : '', lang));
      for (const [i, j] of PRChecks.personDuplicates(people))
        out.push(
          L('Mögliche Doppelerfassung: ', 'Doublon possible : ') +
            (people[i].name || 'Person ' + (i + 1)) + ' / ' + (people[j].name || 'Person ' + (j + 1)) +
            L(' (Strg+K → «Doppelte Personen zusammenführen»)', ' (Ctrl+K → « Fusionner les doublons »)')
        );
      out.push(
        ...PRChecks.timelineChecks(
          data?.records?.events,
          window.PRAkte?.list(),
          PRFeatures.parseDate,
          PRFeatures.parseTime,
          Date.now(),
          lang
        )
      );
    } catch {}
    return [...new Set(out)];
  };

  // ---------- grammatical form from the persons' gender ----------
  window.PRAutoGrammar = (s) => {
    const ids = new Set([
      ...Object.values(s.persons || {}),
      ...Object.values(s.entities || {})
        .filter((r) => r && r.kind === 'people')
        .map((r) => r.id)
    ]);
    return PRChecks.autoGrammar([...ids].map((id) => people.find((p) => p.id === id)));
  };

  // ---------- text size (interface preference only) ----------
  const SIZE_KEY = 'policereport.zoom';
  const steps = [0.9, 1, 1.1, 1.25, 1.4];
  let idx = 1;
  try {
    const s = Number(localStorage.getItem(SIZE_KEY));
    if (steps.includes(s)) idx = steps.indexOf(s);
  } catch {}
  const apply = () => {
    document.body.style.zoom = steps[idx] === 1 ? '' : String(steps[idx]);
    try {
      localStorage.setItem(SIZE_KEY, String(steps[idx]));
    } catch {}
    minus.disabled = idx === 0;
    plus.disabled = idx === steps.length - 1;
  };
  const mk = (txt, label, d) => {
    const b = document.createElement('button');
    b.className = 'secondary';
    b.textContent = txt;
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', txt + ' ' + label);
    b.onclick = () => {
      idx = Math.max(0, Math.min(steps.length - 1, idx + d));
      apply();
    };
    return b;
  };
  const minus = mk('A−', 'Schrift kleiner', -1),
    plus = mk('A+', 'Schrift grösser', 1);
  const tools = document.querySelector('.studio-tools');
  if (tools) tools.append(minus, plus);
  apply();

  // ---------- merge duplicate people ----------
  function mergeDuplicates() {
    const dups = PRChecks.personDuplicates(people);
    if (!dups.length) return say('Keine doppelten Personen gefunden.');
    const [i, j] = dups[0];
    const a = people[i],
      b = people[j];
    if (!confirm('«' + (b.name || 'Person ' + (j + 1)) + '» in «' + (a.name || 'Person ' + (i + 1)) + '» zusammenführen?')) return;
    Object.assign(a, PRChecks.mergePersons(a, b));
    for (const s of sections) {
      for (const [k, id] of Object.entries(s.persons || {})) if (id === b.id) s.persons[k] = a.id;
      for (const ref of Object.values(s.entities || {})) if (ref && ref.kind === 'people' && ref.id === b.id) ref.id = a.id;
    }
    const previous = [...people];
    people.splice(j, 1);
    remapReportPeople(previous, { [b.id]: a.id });
    window.PRWriter?.refresh?.();
    if (typeof renderPeople === 'function') renderPeople();
    renderSections();
    window.studioRefresh?.();
    renderPreview();
    window.PRForms?.shown?.();
    say('Personen zusammengeführt.');
  }
  function say(msg) {
    const s = $('status');
    if (s) s.textContent = msg;
  }

  // ---------- quick capture of vehicles / objects ----------
  for (const [kind, parse, title, hint] of [
    ['vehicles', 'parseVehicle', 'Fahrzeug schnell erfassen', 'z. B. «ZH 123456, schwarzer VW Golf, Kratzer links»'],
    ['objects', 'parseObject', 'Gegenstand schnell erfassen', 'z. B. «2x Parfum Dior, Wert CHF 120.50, Asservat 12»']
  ]) {
    const panel = document.querySelector('[data-view="' + kind + '"]');
    const list = $(kind + '-list');
    if (!panel || !list) continue;
    const box = document.createElement('div');
    box.className = 'quick-capture';
    const h = document.createElement('h3');
    h.className = 'group-title';
    h.textContent = title;
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = 'Text einfügen, die Felder füllen sich. ' + hint;
    const ta = document.createElement('textarea');
    ta.rows = 2;
    ta.id = 'q-' + kind;
    ta.setAttribute('aria-label', title);
    ta.spellcheck = false;
    const btn = document.createElement('button');
    btn.className = 'small';
    btn.type = 'button';
    btn.textContent = 'Erfassen';
    btn.onclick = () => {
      const parsed = PRData[parse](ta.value);
      if (!Object.keys(parsed).length) return;
      const data = window.studioGetData();
      data.records[kind].push({ id: crypto.randomUUID(), ...parsed });
      window.studioSetData(data);
      window.studioRefresh();
      ta.value = '';
      say((kind === 'vehicles' ? 'Fahrzeug' : 'Gegenstand') + ' erfasst (erkannt: ' + Object.keys(parsed).join(', ') + ').');
    };
    box.append(h, p, ta, btn);
    list.before(box);
  }

  // ---------- install as an app ----------
  let installEvent = null;
  const installBtn = document.createElement('button');
  installBtn.className = 'secondary';
  installBtn.type = 'button';
  installBtn.textContent = 'App installieren';
  installBtn.hidden = true;
  installBtn.onclick = installApp;
  if (tools) tools.append(installBtn);
  async function installApp() {
    if (!installEvent) {
      say(L('Installation: im Browsermenü «App installieren» oder «Zum Startbildschirm» wählen.', 'Installation : menu du navigateur « Installer l’application ».'));
      return;
    }
    installEvent.prompt();
    await installEvent.userChoice?.catch(() => {});
    installEvent = null;
    installBtn.hidden = true;
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e;
    installBtn.hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    installBtn.hidden = true;
  });

  // ---------- command palette ----------
  const dlg = document.createElement('dialog');
  dlg.id = 'palette';
  dlg.className = 'palette';
  dlg.setAttribute('aria-label', 'Befehle');
  const input = document.createElement('input');
  input.placeholder = 'Befehl suchen … (Pfeile, Enter)';
  input.setAttribute('aria-label', 'Befehl suchen');
  input.autocomplete = 'off';
  const list = document.createElement('ul');
  list.setAttribute('role', 'listbox');
  dlg.append(input, list);
  document.body.append(dlg);
  const click = (id) => () => $(id)?.click();
  const nav = (text) => () =>
    [...document.querySelectorAll('#studio-nav button')].find((b) => b.textContent.includes(text))?.click();
  const commands = () => [
    ...['Übersicht', 'Personen', 'Fahrzeuge', 'Gegenstände', 'Zeitstrahl', 'Schreiben', 'Bericht', 'Word-Formulare', 'Akte & Bildakte'].map(
      (n, i) => ({ name: 'Gehe zu: ' + n, key: 'Alt + ' + (i + 1), run: nav(n) })
    ),
    { name: 'Bericht kopieren', run: click('copy') },
    { name: 'Sprache wechseln (DE/FR)', run: click('language-switch') },
    { name: 'Hell / Dunkel umschalten', run: click('theme-toggle') },
    { name: 'Fokusansicht umschalten', run: click('layout-toggle') },
    { name: 'Vorgangstresor öffnen', run: click('vault-open') },
    { name: 'Neuer Vorgang (alles löschen)', run: click('reset') },
    { name: 'Doppelte Personen zusammenführen', run: mergeDuplicates },
    { name: 'Vollständigkeit prüfen (Akte)', run: () => { nav('Akte')(); setTimeout(() => window.PRDelikt?.check(), 50); } },
    { name: 'App installieren', run: installApp },
    { name: 'Schrift grösser', run: () => plus.click() },
    { name: 'Schrift kleiner', run: () => minus.click() },
    {
      name: 'Formular drucken',
      run: () => {
        nav('Word-Formulare')();
        setTimeout(() => $('print')?.click(), 50);
      }
    },
    {
      name: 'Anlagenverzeichnis in den Bericht einfügen',
      run: () => {
        nav('Akte')();
        setTimeout(() => $('a-insert')?.click(), 50);
      }
    },
    { name: 'Vorlage suchen', key: 'Alt + F', run: () => $('search')?.focus() }
  ];
  let shown = [],
    sel = 0;
  const draw = () => {
    list.replaceChildren();
    shown.forEach((c, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === sel));
      li.textContent = c.name + (c.key ? '  ·  ' + c.key : '');
      li.onclick = () => run(c);
      list.append(li);
    });
  };
  const filter = () => {
    const q = input.value.toLowerCase().trim();
    shown = commands().filter((c) => c.name.toLowerCase().includes(q));
    sel = 0;
    draw();
  };
  const run = (c) => {
    dlg.close();
    c.run();
  };
  input.oninput = filter;
  input.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % Math.max(1, shown.length);
      draw();
    } else if (e.key === 'Enter' && shown[sel]) {
      e.preventDefault();
      run(shown[sel]);
    }
  };
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (document.querySelector('dialog[open]:not(#palette)')) return;
      input.value = '';
      filter();
      if (!dlg.open) dlg.showModal();
      input.focus();
    }
  });
  // Show the real release instead of the hard-coded design version labels.
  const rel = window.PR_RELEASE && window.PR_RELEASE.v;
  if (rel) {
    const ver = document.querySelector('h1 .version');
    if (ver) ver.textContent = ' v' + rel;
    const close = document.getElementById('warning-close');
    if (close) close.onclick = () => close.closest('.warning').remove();
  }
  // A newer release was installed in the background: offer a reload (data is in memory only,
  // so never reload automatically).
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (document.getElementById('update-bar')) return;
      const bar = document.createElement('div');
      bar.id = 'update-bar';
      bar.setAttribute('role', 'status');
      bar.append('Neue Version bereit. Speichere zuerst, was du brauchst. ');
      const go = document.createElement('button');
      go.type = 'button';
      go.textContent = 'Jetzt neu laden';
      go.onclick = () => location.reload();
      bar.append(go);
      document.body.append(bar);
    });
  }
  window.PRExtras = { commands };
})();
