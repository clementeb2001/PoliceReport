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
    function notify(announce=false) {
      if (activeKey) return;
      let first=0;
      try { first=[1,2,3,4,5].find(n=>localStorage.getItem(storageKey(n))); } catch {}
      const available=first && !dirty();
      $('draft').textContent=available ? T('Entwurf öffnen','Ouvrir brouillon') : T('Entwurf','Brouillon');
      if (available && announce) {
        slot=first;
        draftKey=storageKey(slot);
        say(T('Passwortgeschützter Entwurf verfügbar.', 'Brouillon protégé disponible.'));
      }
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
        return true;
      } catch {
        if (id !== seq) return;
        say(T('Nicht gesichert. Text vor dem Schließen sichern.', 'Non enregistré. Sauvegardez avant de fermer.'));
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
          text: activeKey
            ? T('Speichern und schließen behält den Passwortschutz.', 'Enregistrer et fermer conserve la protection.')
            : T('Passwort mit mindestens 12 Zeichen. Ohne Passwortsicherung öffnet der Browser die letzte Sitzung automatisch.', 'Mot de passe de 12 caractères minimum. Sans protection, le navigateur rouvre la dernière session.')
        }),
        el('label', {}, T('Speicherplatz', 'Emplacement'), picker), note
      );
      if (!activeKey) d.append(el('label', {}, T('Passwort', 'Mot de passe'), pass), action);
      else {
        const finish = async resume => {
          if (resume && !confirm(T('Der Bericht öffnet sich danach in diesem Browser ohne Passwort. Fortfahren?', 'Le rapport se rouvrira sans mot de passe dans ce navigateur. Continuer ?'))) return;
          closeCase.disabled = useDevice.disabled = erase.disabled = cancel.disabled = true;
          d.oncancel = e=>e.preventDefault();
          try {
            clearTimeout(timer);
            if (!await saveDraft(++seq) || (resume && !await app.resume())) {
              note.textContent=T('Speichern fehlgeschlagen. Bericht bleibt offen.', 'Échec de sauvegarde. Le rapport reste ouvert.');
              return;
            }
            stopDraft();
            d.close();
            if (resume) say(T('Gerätesicherung aktiv. Öffnen ohne Passwort.', 'Sauvegarde locale sans mot de passe.'));
            else app.finish();
          } finally {
            d.oncancel=null;
            closeCase.disabled = useDevice.disabled = erase.disabled = cancel.disabled = false;
          }
        };
        const closeCase=el('button',{id:'save-close',text:T('Speichern und schließen','Enregistrer et fermer'),onclick:()=>finish(false)});
        const useDevice=el('button',{id:'use-device',class:'ghost',text:T('Ohne Passwort weiterarbeiten','Continuer sans mot de passe'),onclick:()=>finish(true)});
        d.append(closeCase,useDevice);
      }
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
                (activeKey ? baseline : record) === localStorage.getItem(draftKey) &&
                confirm(activeKey ? T('Entwurf löschen und den aktuellen Bericht schließen?', 'Supprimer le brouillon et fermer le rapport ?') : T('Lokalen Entwurf löschen?', 'Supprimer le brouillon local ?'))
              ) {
                const wasActive=!!activeKey;
                localStorage.removeItem(draftKey);
                stopDraft();
                d.close();
                if (wasActive) app.finish(); else notify();
              }
            }
          });
      erase.hidden = !record;
      d.append(erase);
      const cancel=el('button', { class:'ghost',text:T('Abbrechen','Annuler'),onclick:()=>d.close() });
      d.append(cancel);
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
          if (state) { await app.protect(); app.restore(state); }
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

    return { notify, schedule, flush:()=>saveDraft(++seq), stop: stopDraft, active: () => !!activeKey };
  }
  root.PRDraft = { attach };
})(self);
