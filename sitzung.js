'use strict';
// Automatische Sicherung des laufenden Berichts auf diesem Gerät.
// Verschlüsselt mit einem Geräteschlüssel (AES-GCM, nicht exportierbar, im IndexedDB des Browsers).
// Wer Gerät und Browser entsperrt bedienen kann, sieht den Bericht; die Speicherdateien allein sind
// unlesbar. Nach 14 Tagen ohne Änderung wird der Stand gelöscht, «＋ Neu» löscht ihn sofort.
(function (root) {
  const DB = 'policereport-session',
    STORE = 'kv',
    MAX_AGE = 14 * 24 * 3600 * 1000;
  function idb(mode, fn) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(STORE, mode);
        const result = fn(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(result?.result);
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      };
    });
  }
  const get = (k) => idb('readonly', (s) => s.get(k));
  const put = (k, v) => idb('readwrite', (s) => s.put(v, k));
  const del = (k) => idb('readwrite', (s) => s.delete(k));

  function attach(app) {
    const { T, say, dirty } = app;
    const enc = new TextEncoder();
    let key = null,
      last = '',
      timer,
      busy = Promise.resolve(),
      protectedCase = false,
      ready = false;
    const status = app.status;
    const recovery = document.createElement('div');
    recovery.id = 'recovery';
    recovery.setAttribute('role','alert');
    recovery.hidden = true;
    document.querySelector('.main').before(recovery);
    function warn(message) {
      status.dataset.error = 'true';
      status.textContent = message;
      say(message);
    }
    const stamp = (at) =>
      new Date(at).toLocaleTimeString(app.lang() === 'fr' ? 'fr' : 'de', { hour: '2-digit', minute: '2-digit' });
    async function deviceKey() {
      if (key) return key;
      key = await get('key');
      if (!key) {
        key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        await put('key', key);
      }
      return key;
    }
    async function write(force = false) {
      if (!ready || protectedCase) return;
      const text = JSON.stringify(app.state());
      if (!force && text === last) return;
      if (!dirty()) {
        await del('state');
        last = text;
        status.textContent = '';
        return;
      }
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deviceKey(), enc.encode(text));
      const at = Date.now();
      await put('state', { iv, data, at });
      delete status.dataset.error;
      last = text;
      status.textContent = T('✓ Gesichert ', '✓ Enregistré ') + stamp(at);
    }
    function save(force = false) {
      busy = busy
        .then(async () => { if (!ready || protectedCase) return false; await write(force); return true; })
        .catch(() => {
          warn(T('Nicht gesichert. Speicher prüfen.', 'Non enregistré. Vérifier le stockage.'));
        });
      return busy;
    }
    function soon() {
      clearTimeout(timer);
      timer = setTimeout(save, 700);
    }
    for (const type of ['input', 'change']) document.addEventListener(type, soon, true);
    document.addEventListener('click', soon, true);
    // Einsatz: App geht in den Hintergrund, Bildschirm aus, Tab wird geschlossen
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && save());
    addEventListener('pagehide', () => save());
    setInterval(save, 4000);

    async function decode(saved) {
      const plain = await crypto.subtle.decrypt({ name:'AES-GCM', iv:saved.iv }, await deviceKey(), saved.data);
      const state = JSON.parse(new TextDecoder().decode(plain));
      if (!state || typeof state.text !== 'string' || !['header','people','vehicles','objects','fields'].every(k=>Array.isArray(state[k])) ||
          !['de','fr'].includes(state.lang) || (state.workspace && !state.workspace.docs?.[state.workspace.current])) throw Error();
      return state;
    }
    async function showRecovery() {
      const keys = await idb('readonly', s=>s.getAllKeys());
      recovery.replaceChildren();
      for (const k of keys.filter(k=>String(k).startsWith('recovery-'))) {
        const saved = await get(k);
        if (!saved) continue;
        if (Date.now()-saved.at > MAX_AGE) { await del(k); continue; }
        const retry = document.createElement('button');
        retry.textContent = T('Erneut öffnen','Réessayer');
        const row = document.createElement('div');
        row.append(T('Ältere Sitzung separat behalten · ','Session conservée à part · ') + new Date(saved.at).toLocaleString() + ' ', retry);
        recovery.append(row);
        retry.onclick = async () => {
          try {
            const state = await decode(saved);
            if (dirty() || protectedCase) return alert(T('Bitte zuerst die aktuelle Arbeit sichern und ein neues Protokoll öffnen.', 'Enregistrez le travail et ouvrez un nouveau rapport.'));
            app.restore(state);
            await save(true);
            if (last !== JSON.stringify(app.state()) || protectedCase) throw Error();
            await del(k);
            row.remove();
            recovery.hidden = !recovery.childElementCount;
          } catch { alert(T('Wiederherstellung fehlgeschlagen. Die Kopie bleibt erhalten.', 'Échec de restauration. La copie est conservée.')); }
        };
      }
      recovery.hidden = !recovery.childElementCount;
    }
    async function restore() {
      try {
        const saved = await get('state');
        if (saved && Date.now()-saved.at > MAX_AGE) await del('state');
        else if (saved) {
          try {
            const state = await decode(saved);
            if (dirty() || protectedCase) throw Error('conflict');
            app.restore(state);
            last = JSON.stringify(app.state());
            status.textContent = T('✓ Gesichert ', '✓ Enregistré ') + stamp(saved.at);
            say(T('Letzter Stand wiederhergestellt.', 'Dernier état restauré.'));
          } catch {
            // Commit the original ciphertext to a separate slot before permitting new writes.
            await put('recovery-'+crypto.randomUUID(),saved);
            await del('state');
            say(T('Älterer Stand separat gesichert.', 'Session précédente conservée à part.'));
          }
        }
        ready = true;
        await save();
        await showRecovery();
        if (!dirty() && !protectedCase) app.notifyDraft();
      } catch {
        warn(T('Speicherfehler. Vor dem Schließen Sicherung prüfen.', 'Erreur de stockage. Vérifier la sauvegarde avant de fermer.'));
      }
    }
    async function resume() {
      await busy;
      if (!ready) return false;
      protectedCase=false;
      try {
        await write(true);
        return true;
      } catch {
        protectedCase=true;
        warn(T('Wechsel fehlgeschlagen. Passwortschutz bleibt aktiv.', 'Échec du changement. Protection maintenue.'));
        return false;
      }
    }
    async function protect() {
      protectedCase = true;
      clearTimeout(timer);
      await busy;
      await del('state');
      last = '';
      delete status.dataset.error;
      status.textContent = T('Passwortmodus', 'Mode avec mot de passe');
    }
    async function clear() {
      protectedCase = false;
      clearTimeout(timer);
      last = '';
      status.textContent = '';
      await busy;
      try { await del('state'); ready = true; } catch { status.textContent = T('Löschen fehlgeschlagen', 'Suppression impossible'); }
    }
    restore();
    return { save, protect, resume, clear, restored: () => ready };
  }
  root.PRSession = { attach };
})(self);
