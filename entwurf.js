'use strict';
// Verschlüsselter Entwurf (freiwillig): AES-GCM mit einem Schlüssel aus dem Passwort (PBKDF2).
// Nur der verschlüsselte Inhalt liegt im Browser; ohne Passwort ist keine Wiederherstellung möglich.
(function (root) {
  function attach(app) {
    const { $, el, T, dialog, ta, say, dirty } = app;
    let slot = 1;
    const storageKey = n => 'pr.encrypted.' + n;
    let draftKey = storageKey(slot);
    const enc = new TextEncoder();
    let activeKey = null,
      salt = null,
      seq = 0,
      timer,
      baseline = null;
    const snapshot = () => JSON.stringify(app.state());
    async function derive(pass, s) {
      const material = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey(
        { name: 'PBKDF2', iterations: 600000, hash: 'SHA-256', salt: s },
        material,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    }
    function stopDraft() {
      clearTimeout(timer);
      seq++;
      activeKey = null;
      baseline = null;
      $('draft').title = '';
      $('draft').textContent = T('Entwurf', 'Brouillon');
    }
    async function saveDraft(id) {
      if (!activeKey || id !== seq) return;
      try {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, activeKey, enc.encode(snapshot()));
        if (id !== seq) return;
        if (localStorage.getItem(draftKey) !== baseline) throw Error();
        const blob = JSON.stringify({ at: Date.now(), s: [...salt], iv: [...iv], data: [...new Uint8Array(data)] });
        localStorage.setItem(draftKey, blob);
        baseline = blob;
        await app.protect();
        if (id !== seq) return;
        $('draft').textContent = T('Entwurf gesichert', 'Brouillon enregistré');
        $('draft').title = T('Platz ', 'Emplacement ') + slot + ' · ' + new Date().toLocaleTimeString();
      } catch {
        if (id !== seq) return;
        stopDraft();
        $('draft').textContent = T('Sicherung fehlgeschlagen', 'Échec de sauvegarde');
      }
    }
    function schedule() {
      if (!activeKey) return;
      const id = ++seq;
      clearTimeout(timer);
      $('draft').textContent = T('Sichere …', 'Sauvegarde …');
      timer = setTimeout(() => saveDraft(id), 350);
    }
    for (const event of ['input', 'change', 'click'])
      document.addEventListener(event, (e) => {
        if (e.target.closest('.head,.data,#text,#tpl-person,#lang-de,#lang-fr')) schedule();
      });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && activeKey) saveDraft(++seq);
    });
    $('draft').onclick = () => {
      const d = dialog('draft-dialog', T('Entwurf', 'Brouillon'));
      let record;
      const picker = el('select', { id: 'draft-slot' });
      const refreshSlots = () => {
        picker.replaceChildren();
        for (let n = 1; n <= 5; n++) {
          const raw = localStorage.getItem(storageKey(n));
          let at;
          try { at = JSON.parse(raw)?.at; } catch {}
          const label = !raw ? T('frei', 'libre') : at ? new Date(at).toLocaleString(langCode()) : T('belegt', 'occupé');
          picker.append(new Option(n + ' · ' + label, n));
        }
        picker.value = slot;
        picker.disabled = !!activeKey;
      };
      const langCode = () => T('de', 'fr');
      try {
        refreshSlots();
        record = localStorage.getItem(draftKey);
      } catch {
        return say(T('Speicher gesperrt.', 'Stockage bloqué.'));
      }
      const pass = el('input', {
        id: 'password',
        type: 'password',
        autocomplete: 'off',
        'aria-label': T('Passwort', 'Mot de passe')
      });
      const note = el('p', { role: 'status' });
      const action = el('button', {
        id: 'unlock',
        text: record ? T('Wiederherstellen', 'Restaurer') : T('Automatisch sichern', 'Sauvegarde automatique')
      });
      d.append(
        el('h2', { text: T('Lokaler Entwurf', 'Brouillon local') }),
        el('p', {
          text: T(
            'Fünf getrennte, verschlüsselte Entwürfe. Zum Wechseln die aktive Sicherung beenden. Mindestens 12 Zeichen. Ohne Passwort ist keine Wiederherstellung möglich.',
            'Cinq brouillons chiffrés. Arrêtez la sauvegarde active pour changer. Au moins 12 caractères. Restauration impossible sans mot de passe.'
          )
        }),
        el('label', {}, T('Speicherplatz', 'Emplacement'), picker),
        note
      );
      d.append(el('p', {class:'muted small', text:T(
        'Ohne Passwort öffnet dieser Browser die letzte Sitzung automatisch. Nach erfolgreicher Passwortsicherung bleibt diese Wiederherstellung bis zum nächsten neuen Protokoll aus. Nach „Sicherung beenden“ sind weitere Änderungen ungesichert.',
        'Sans mot de passe, ce navigateur rouvre la dernière session. Après une sauvegarde par mot de passe, cette restauration est suspendue jusqu’au prochain nouveau rapport. Après l’arrêt, les changements ne sont plus enregistrés.'
      )}));
      if (!activeKey) d.append(el('label', {}, T('Passwort', 'Mot de passe'), pass), action);
      else
        d.append(
          el('button', {
            text: T('Sicherung beenden', 'Arrêter la sauvegarde'),
            onclick: async () => {
              if (activeKey) await saveDraft(++seq);
              if (!activeKey) return d.close();
              stopDraft();
              d.close();
            }
          })
        );
      picker.onchange = () => {
        if (activeKey || action.disabled) return;
        slot = Number(picker.value);
        draftKey = storageKey(slot);
        record = localStorage.getItem(draftKey);
        pass.value = '';
        note.textContent = '';
        action.textContent = record ? T('Wiederherstellen', 'Restaurer') : T('Automatisch sichern', 'Sauvegarde automatique');
        erase.hidden = !record;
      };
      const erase = 
          el('button', {
            id: 'erase',
            class: 'ghost',
            text: T('Entwurf löschen', 'Supprimer le brouillon'),
            onclick: () => {
              if (
                record === localStorage.getItem(draftKey) &&
                confirm(T('Lokalen Entwurf löschen?', 'Supprimer le brouillon local ?'))
              ) {
                stopDraft();
                localStorage.removeItem(draftKey);
                d.close();
              }
            }
          });
      erase.hidden = !record;
      d.append(erase);
      d.append(el('button', { class: 'ghost', text: T('Schließen', 'Fermer'), onclick: () => d.close() }));
      d.onclose = () => {
        pass.value = '';
        d.replaceChildren();
      };
      action.onclick = async () => {
        if (pass.value.length < 12) {
          note.textContent = T('Mindestens 12 Zeichen', 'Au moins 12 caractères');
          return;
        }
        if (record && dirty() && !confirm(T('Aktuelle Eingaben ersetzen?', 'Remplacer le contenu actuel ?'))) return;
        picker.disabled = erase.disabled = action.disabled = true;
        try {
          const saved = JSON.parse(record);
          const s = saved ? new Uint8Array(saved.s) : crypto.getRandomValues(new Uint8Array(16));
          const key = await derive(pass.value, s);
          const state = saved
            ? JSON.parse(
                new TextDecoder().decode(
                  await crypto.subtle.decrypt(
                    { name: 'AES-GCM', iv: new Uint8Array(saved.iv) },
                    key,
                    new Uint8Array(saved.data)
                  )
                )
              )
            : null;
          if (!d.open || !action.isConnected || record !== localStorage.getItem(draftKey)) throw Error();
          if (state) app.restore(state);
          activeKey = key;
          salt = s;
          baseline = record;
          d.close();
          ta.focus();
          await saveDraft(++seq);
        } catch {
          note.textContent = T('Passwort oder Entwurf prüfen.', 'Vérifiez le mot de passe ou le brouillon.');
          picker.disabled = erase.disabled = action.disabled = false;
        }
      };
      d.showModal();
    };

    return { schedule, stop: stopDraft, active: () => !!activeKey };
  }
  root.PRDraft = { attach };
})(self);
