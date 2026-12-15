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
      out.push(...PRChecks.textChecks(typeof rawReport === 'string' ? rawReport : '', lang));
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
    ...['Übersicht', 'Personen', 'Fahrzeuge', 'Gegenstände', 'Zeitstrahl', 'Bericht', 'Word-Formulare', 'Akte & Bildakte'].map(
      (n, i) => ({ name: 'Gehe zu: ' + n, key: 'Alt + ' + (i + 1), run: nav(n) })
    ),
    { name: 'Bericht kopieren', run: click('copy') },
    { name: 'Sprache wechseln (DE/FR)', run: click('language-switch') },
    { name: 'Hell / Dunkel umschalten', run: click('theme-toggle') },
    { name: 'Fokusansicht umschalten', run: click('layout-toggle') },
    { name: 'Vorgangstresor öffnen', run: click('vault-open') },
    { name: 'Neuer Vorgang (alles löschen)', run: click('reset') },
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
  window.PRExtras = { commands };
})();
