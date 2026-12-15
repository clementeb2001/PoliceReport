'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const t = (de, fr) => (document.documentElement.lang === 'de' ? de : fr);
  let worker = null,
    sequence = 0,
    checkedText = '',
    ignored = new Set(),
    checking = false,
    lastResult = null;
  async function ready() {
    return (await window.policeReportReleaseReady?.()) === true;
  }
  window.updateProofReady = async () => {
    const ok = await ready();
    $('proof-ready').textContent = ok
      ? t('Sprachpakete DE/FR lokal verfügbar', 'Ressources DE/FR disponibles localement')
      : t(
          'Sprachpakete werden einmalig lokal vorbereitet. Online laden und warten.',
          'Préparation unique des ressources. Charger en ligne et patienter.'
        );
    return ok;
  };
  let probes = 0;
  const probe = setInterval(async () => {
    if ((await window.updateProofReady()) || ++probes > 120) clearInterval(probe);
  }, 1000);
  window.updateProofReady();
  function status(msg) {
    $('proof-progress').textContent = msg;
  }
  function clearResults() {
    lastResult = null;
    checkedText = '';
    $('proof-results').replaceChildren();
    $('proof-count').textContent = '';
  }
  function close(clear = true) {
    sequence++;
    checking = false;
    worker?.terminate();
    worker = null;
    ignored.clear();
    clearResults();
    $('proof-text').value = '';
    status('');
    $('run-proof').disabled = false;
    $('accept-proof').disabled = false;
    if (clear && $('proof-dialog').open) $('proof-dialog').close();
  }
  window.resetProof = () => close();
  $('close-proof').onclick = () => close();
  $('cancel-proof').onclick = () => close();
  $('proof-dialog').addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  $('accept-proof').onclick = () => {
    const value = $('proof-text').value;
    if (!value.trim()) return;
    window.proofAcceptText(value);
    close();
  };
  $('open-proof').onclick = async () => {
    const text = window.proofGetReport();
    if (!text.trim()) return;
    $('proof-text').value = text;
    $('proof-language').value = 'auto';
    ignored.clear();
    clearResults();
    status('');
    $('proof-dialog').showModal();
    await run();
  };
  function renderResult(result) {
    const box = $('proof-results');
    box.replaceChildren();
    // Open fields appear as "[Zu ergänzen: X]" / "[À compléter : X]" placeholders; they are not prose and are never reported.
    const holes = [...checkedText.matchAll(/\[(?:Zu ergänzen|À compléter) ?: [^\]]*\]/g)].map((h) => [
      h.index,
      h.index + h[0].length
    ]);
    const current = result.matches.filter(
      (m) => !ignored.has(m.rule + '|' + m.original) && !holes.some(([a, b]) => m.start < b && m.end > a)
    );
    $('proof-count').textContent =
      current.length +
      ' ' +
      t(current.length === 1 ? 'Hinweis' : 'Hinweise', current.length === 1 ? 'suggestion' : 'suggestions');
    if (!current.length) {
      const msg = document.createElement('div');
      msg.className = 'proof-success';
      msg.textContent = t(
        'Keine weiteren Auffälligkeiten nach den verfügbaren Regeln. Bitte prüfe den Text trotzdem fachlich.',
        'Aucune autre anomalie détectée selon les règles disponibles. Relisez néanmoins le contenu.'
      );
      box.append(msg);
    }
    for (const m of current) {
      const card = document.createElement('article');
      card.className = 'proof-issue';
      const heading = document.createElement('strong');
      heading.textContent = (m.category || t('Sprache', 'Langue')) + ' · ' + m.language.toUpperCase();
      const term = document.createElement('span');
      term.className = 'issue-term';
      term.textContent = m.original || t('An dieser Stelle', 'À cet endroit');
      const message = document.createElement('p');
      message.textContent = m.message.replace(/<\/?[^>]+>/g, '');
      const context = document.createElement('p');
      context.textContent =
        '…' + checkedText.slice(Math.max(0, m.start - 28), Math.min(checkedText.length, m.end + 28)) + '…';
      const suggestions = document.createElement('div');
      suggestions.className = 'suggestions';
      for (const value of m.suggestions) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'secondary';
        b.textContent = value || t('Entfernen', 'Supprimer');
        b.title = t('Vorschlag anwenden', 'Appliquer la suggestion');
        b.onclick = () => {
          if ($('proof-text').value !== checkedText) return;
          const txt = $('proof-text').value;
          $('proof-text').value = txt.slice(0, m.start) + value + txt.slice(m.end);
          $('proof-text').focus();
          $('proof-text').setSelectionRange(m.start, m.start + value.length);
          clearResults();
          run();
        };
        suggestions.append(b);
      }
      const ignore = document.createElement('button');
      ignore.type = 'button';
      ignore.className = 'secondary';
      ignore.textContent = t('Ignorieren', 'Ignorer');
      ignore.onclick = () => {
        ignored.add(m.rule + '|' + m.original);
        renderResult(result);
      };
      const select = document.createElement('button');
      select.type = 'button';
      select.className = 'secondary';
      select.textContent = t('Textstelle', 'Voir le passage');
      select.onclick = () => {
        $('proof-text').focus();
        $('proof-text').setSelectionRange(m.start, m.end);
      };
      suggestions.append(select, ignore);
      card.append(heading, term, message, context, suggestions);
      box.append(card);
    }
    const counts = Object.entries(result.counts)
      .map(
        ([l, n]) =>
          l.toUpperCase() +
          ': ' +
          n.toLocaleString(document.documentElement.lang === 'de' ? 'de-DE' : 'fr-FR')
      )
      .join(' · ');
    status(
      t(
        'Lokale Prüfung abgeschlossen. Aktive Sprachregeln: ',
        'Vérification locale terminée. Règles actives : '
      ) +
        counts +
        (holes.length
          ? ' · ' + t('Offene Felder wurden nicht geprüft.', 'les champs ouverts n’ont pas été vérifiés.')
          : '')
    );
  }
  async function run() {
    const text = $('proof-text').value;
    if (!text.trim()) {
      clearResults();
      status(t('Bitte Text eingeben.', 'Saisissez du texte.'));
      return;
    }
    const id = ++sequence;
    checking = true;
    clearResults();
    $('run-proof').disabled = true;
    $('accept-proof').disabled = true;
    status(
      t(
        'Prüfe Rechtschreibung, Grammatik, Zeichensetzung und Stil lokal…',
        'Vérification locale de l’orthographe, de la grammaire, de la ponctuation et du style…'
      )
    );
    if (!(await ready())) {
      if (id !== sequence) return;
      checking = false;
      $('run-proof').disabled = false;
      $('accept-proof').disabled = false;
      status(
        t(
          'Die Sprachpakete sind noch nicht vollständig gespeichert. Bitte einmal online laden, bis der Offline-Cache bereit ist.',
          'Les ressources ne sont pas encore intégralement stockées. Charger en ligne jusqu’à ce que le cache soit prêt.'
        )
      );
      return;
    }
    if (id !== sequence) return;
    if (!worker) {
      worker = new Worker('./proof-worker.js?v=' + window.PR_RELEASE.v, { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (data.id !== sequence) return;
        checking = false;
        $('run-proof').disabled = false;
        $('accept-proof').disabled = false;
        if (data.error) {
          status(
            t(
              'Lokale Sprachprüfung konnte nicht abgeschlossen werden: ',
              'La correction locale a échoué : '
            ) + data.error
          );
          return;
        }
        checkedText = $('proof-text').value;
        lastResult = data;
        renderResult(data);
      };
      worker.onerror = () => {
        checking = false;
        $('run-proof').disabled = false;
        $('accept-proof').disabled = false;
        status(
          t(
            'Sprachprüfung konnte nicht gestartet werden. Prüfe die Browser-Unterstützung.',
            'Impossible de démarrer la correction locale. Vérifiez le navigateur.'
          )
        );
        worker?.terminate();
        worker = null;
      };
    }
    worker.postMessage({
      type: 'check',
      id,
      text,
      language: $('proof-language').value,
      fallback: document.documentElement.lang === 'fr' ? 'fr' : 'de'
    });
  }
  $('run-proof').onclick = run;
  $('proof-text').oninput = () => {
    sequence++;
    clearResults();
    checking = false;
    $('run-proof').disabled = false;
    $('accept-proof').disabled = false;
    status(t('Text geändert. Erneut prüfen.', 'Texte modifié. Relancer la vérification.'));
  };
  $('proof-language').onchange = () => {
    sequence++;
    clearResults();
    run();
  };
})();

