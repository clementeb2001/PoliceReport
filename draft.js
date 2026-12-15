'use strict';
// Optional local draft. OFF by default. When enabled, the report in progress is encrypted
// (AES-GCM, non-extractable key kept in IndexedDB) and stored in this browser for at most 24 hours.
// This protects against casual reading of the stored data only, not against someone using this
// browser profile. Disabling the option, or "New report", deletes the draft and the key.
(() => {
  const $ = (id) => document.getElementById(id);
  const t = (de, fr) => (document.documentElement.lang === 'de' ? de : fr);
  const FLAG = 'policereport.draft.enabled',
    ITEM = 'policereport.draft.v1',
    MAX_AGE = 24 * 3600 * 1000;
  let enabled = false,
    suppressed = false,
    restoring = false,
    timer = null;

  const idb = () =>
    new Promise((resolve, reject) => {
      const r = indexedDB.open('policereport-draft', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('keys');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  const tx = async (mode, fn) => {
    const db = await idb();
    try {
      return await new Promise((resolve, reject) => {
        const req = fn(db.transaction('keys', mode).objectStore('keys'));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  };
  async function key(create) {
    let k = await tx('readonly', (s) => s.get('k'));
    if (!k && create) {
      k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      await tx('readwrite', (s) => s.put(k, 'k'));
    }
    return k;
  }
  const b64 = (u8) => {let s="";for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode(...u8.subarray(i,i+8192));return btoa(s)};
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function write(state) {
    const k = await key(true),
      iv = crypto.getRandomValues(new Uint8Array(12)),
      data = new TextEncoder().encode(JSON.stringify({ at: Date.now(), state })),
      enc = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, data));
    localStorage.setItem(ITEM, JSON.stringify({ iv: b64(iv), data: b64(enc) }));
  }
  async function read() {
    const raw = localStorage.getItem(ITEM);
    if (!raw) return null;
    try {
      const { iv, data } = JSON.parse(raw),
        k = await key(false);
      if (!k) return null;
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, k, unb64(data)),
        { at, state } = JSON.parse(new TextDecoder().decode(plain));
      if(Date.now()-at>MAX_AGE){await wipe();return null}return state;
    } catch {
      return null;
    }
  }
  async function wipe() {
    clearTimeout(timer);
    try {
      localStorage.removeItem(ITEM);
    } catch {}
    try {
      await tx('readwrite', (s) => s.delete('k'));
    } catch {}
  }
  const isEmpty = (s) =>
    !s.sections.length && !s.people.length && !s.context.date && !s.context.time && !s.context.place && !window.studioHasData?.();

  async function save() {
    if (!enabled || suppressed || restoring) return;
    const state = window.PRApp.getState();
    // Attachments are saved only in the explicit password-protected vault.
    delete state.pro;
    try {
      if (isEmpty(state)) await wipe();
      else await write(state);
    } catch {
      $('status').textContent = t(
        'Entwurf konnte nicht gespeichert werden.',
        'Le brouillon n’a pas pu être enregistré.'
      );
    }
  }
  window.draftChanged = () => {
    if (!enabled || suppressed || restoring) return;
    clearTimeout(timer);
    timer = setTimeout(save, 800);
  };
  window.draftActive = () => enabled;
  window.draftSuppress = () => {
    clearTimeout(timer);
    suppressed = true;
  };
  window.draftRestore = async () => {
    suppressed = false;
    if (!enabled) return;
    const state = await read();
    if (!state) return;
    restoring = true;
    const ok = window.PRApp.setState(state);
    restoring = false;
    if (ok) $('status').textContent = t('Entwurf wiederhergestellt.', 'Brouillon rétabli.');
  };
  // Flush before the page is hidden so a quick close never loses the last edit.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && enabled && !suppressed) {
      clearTimeout(timer);
      save();
    }
  });
  for (const id of ['context-date', 'context-time', 'context-place'])
    $(id).addEventListener('input', window.draftChanged);

  const toggle = $('draft-toggle');
  try {
    enabled = localStorage.getItem(FLAG) === '1';
  } catch {}
  toggle.checked = enabled;
  toggle.onchange = async () => {
    if (toggle.checked) {
      const ok = confirm(
        t(
          'Entwurf lokal speichern? Der Inhalt wird verschlüsselt in diesem Browser abgelegt (max. 24 Stunden). Nutze das nur auf einem Gerät, das nur du verwendest, und nur mit Daten, die dort liegen dürfen.',
          'Enregistrer le brouillon localement ? Le contenu est chiffré dans ce navigateur (24 heures max.). À utiliser uniquement sur un appareil personnel et avec des données autorisées.'
        )
      );
      if (!ok) {
        toggle.checked = false;
        return;
      }
      enabled = true;
      try {
        localStorage.setItem(FLAG, '1');
      } catch {}
      await save();
    } else {
      enabled = false;
      try {
        localStorage.removeItem(FLAG);
      } catch {}
      await wipe();
    }
  };
  if (enabled) window.draftRestore();
})();

