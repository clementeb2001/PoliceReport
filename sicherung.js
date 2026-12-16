'use strict';
// Sicherung der Bausteine in eine Datei auf dem Gerät.
// Chrome/Edge: Einmal eine Datei festlegen, danach wird jede Änderung automatisch dorthin geschrieben.
// Andere Browser: Hinweis auf ungesicherte Änderungen und Sicherung per Download.
// Gesichert werden nur Bausteine, Favoriten und Kategorien, nie Falldaten.
(function (root) {
  function attach(app) {
    const { $, el, T, say } = app;
    const supported = typeof root.showSaveFilePicker === 'function';
    const LAST = 'policereport.backup.last',
      CHANGED = 'policereport.backup.changed';
    const get = (k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    };
    const put = (k, v) => {
      try {
        if (v === null) localStorage.removeItem(k);
        else localStorage.setItem(k, v);
      } catch {}
    };
    // The file handle lives in IndexedDB (it cannot be stored in localStorage).
    const db = () =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open('policereport-backup', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('h');
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    async function store(mode, fn) {
      const d = await db();
      try {
        return await new Promise((resolve, reject) => {
          const q = fn(d.transaction('h', mode).objectStore('h'));
          q.onsuccess = () => resolve(q.result);
          q.onerror = () => reject(q.error);
        });
      } finally {
        d.close();
      }
    }
    let handle = null,
      timer = 0,
      state = 'none';
    const time = (iso) => {
      const d = new Date(iso);
      return isNaN(d)
        ? ''
        : d.toLocaleDateString('de-CH') + ' ' + d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
    };
    function show(next) {
      if (next) state = next;
      const last = get(LAST);
      const name = handle?.name || '';
      const texts = {
        ok: T('Automatisch gesichert in «', 'Sauvegardé automatiquement dans «') + name + '» · ' + time(last),
        needs: T(
          'Änderungen noch nicht in «' +
            name +
            '» gesichert. Einmal «Jetzt sichern» klicken, um die Sicherung zu erlauben.',
          'Modifications non sauvegardées dans «' + name + '». Cliquez sur «Sauvegarder» pour l’autoriser.'
        ),
        error: T(
          'Sicherung fehlgeschlagen. Datei neu festlegen.',
          'Échec de la sauvegarde. Choisissez à nouveau le fichier.'
        ),
        pending: T(
          'Bausteine geändert, aber noch nicht gesichert' +
            (last ? ' (letzte Sicherung ' + time(last) + ')' : '') +
            '.',
          'Modèles modifiés, non sauvegardés' + (last ? ' (dernière sauvegarde ' + time(last) + ')' : '') + '.'
        ),
        none: supported
          ? T(
              'Lege einmal eine Sicherungsdatei fest. Danach sichert die App jede Änderung an den Bausteinen automatisch.',
              'Choisissez un fichier de sauvegarde ; chaque modification y sera ensuite enregistrée.'
            )
          : T(
              'Dieser Browser kann nicht automatisch in eine Datei sichern. Nach Änderungen «Jetzt sichern» klicken.',
              'Ce navigateur ne peut pas sauvegarder automatiquement. Cliquez sur «Sauvegarder» après chaque modification.'
            ),
        saved: T('Gesichert · ', 'Sauvegardé · ') + time(last)
      };
      $('backup-state').textContent = texts[state];
      const warn = ['needs', 'error', 'pending'].includes(state) || (state === 'none' && !!get(CHANGED));
      $('backup').classList.toggle('warn', warn);
      $('backup-flag').hidden = !warn;
      $('backup-now').hidden = supported ? !handle || state === 'ok' : false;
      $('backup-file').hidden = !supported;
      $('backup-file').textContent = handle
        ? T('Andere Datei wählen', 'Choisir un autre fichier')
        : T('Sicherungsdatei festlegen', 'Choisir le fichier de sauvegarde');
    }
    async function write(interactive) {
      if (!handle) return false;
      try {
        let p = await handle.queryPermission({ mode: 'readwrite' });
        if (p !== 'granted' && interactive) p = await handle.requestPermission({ mode: 'readwrite' });
        if (p !== 'granted') {
          show('needs');
          return false;
        }
        const w = await handle.createWritable();
        await w.write(JSON.stringify(app.data(), null, 2));
        await w.close();
        put(LAST, new Date().toISOString());
        put(CHANGED, null);
        show('ok');
        return true;
      } catch {
        show('error');
        return false;
      }
    }
    function changed() {
      put(CHANGED, new Date().toISOString());
      clearTimeout(timer);
      if (handle) timer = setTimeout(() => write(false), 600);
      else show('pending');
    }
    async function remember(h) {
      handle = h;
      try {
        await store('readwrite', (s) => s.put(h, 'file'));
      } catch {}
    }
    $('backup-file').onclick = async () => {
      try {
        const h = await root.showSaveFilePicker({
          suggestedName: 'PoliceReport-Bausteine.json',
          types: [{ description: 'PoliceReport-Bausteine', accept: { 'application/json': ['.json'] } }]
        });
        await remember(h);
        if (await write(true)) say(T('Sicherungsdatei festgelegt.', 'Fichier de sauvegarde défini.'));
      } catch {
        /* dialog cancelled */
      }
    };
    $('backup-now').onclick = async () => {
      if (supported && handle) return write(true);
      app.download();
      put(LAST, new Date().toISOString());
      put(CHANGED, null);
      show('saved');
    };
    async function loadFrom(file) {
      const n = app.apply(JSON.parse(await file.text()));
      say(n + T(' Bausteine aus der Sicherung geladen.', ' modèles restaurés.'));
      hint();
      return n;
    }
    // Load a backup: Chrome/Edge open the file and keep it as the automatic backup target.
    $('tpl-import').onclick = async () => {
      if (!supported || typeof root.showOpenFilePicker !== 'function') return $('tpl-file').click();
      try {
        const [h] = await root.showOpenFilePicker({
          types: [{ description: 'PoliceReport-Bausteine', accept: { 'application/json': ['.json'] } }]
        });
        await loadFrom(await h.getFile());
        if ((await h.requestPermission({ mode: 'readwrite' }).catch(() => 'denied')) === 'granted') {
          await remember(h);
          await write(true);
        }
      } catch (e) {
        if (e?.name !== 'AbortError') say(T('Datei nicht lesbar.', 'Fichier illisible.'));
      }
    };
    $('tpl-file').onchange = async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        await loadFrom(f);
        changed();
      } catch {
        say(T('Datei nicht lesbar.', 'Fichier illisible.'));
      }
    };
    // After the browser data was cleared: offer to restore instead of silently starting with the defaults.
    function hint() {
      const box = $('restore-hint');
      if (app.hasOwn()) {
        box.hidden = true;
        return;
      }
      box.replaceChildren(
        el('p', {
          text: T(
            'Noch keine eigenen Bausteine in diesem Browser. Hast du eine Sicherungsdatei?',
            'Aucun modèle personnel dans ce navigateur. Avez-vous un fichier de sauvegarde ?'
          )
        }),
        el(
          'div',
          { class: 'row' },
          ...(handle
            ? [
                el('button', {
                  type: 'button',
                  text: T('Aus «', 'Restaurer «') + handle.name + T('» wiederherstellen', '»'),
                  onclick: async () => {
                    try {
                      if ((await handle.requestPermission({ mode: 'read' })) !== 'granted') return;
                      await loadFrom(await handle.getFile());
                    } catch {
                      say(T('Datei nicht lesbar.', 'Fichier illisible.'));
                    }
                  }
                })
              ]
            : []),
          el('button', {
            type: 'button',
            class: handle ? 'ghost' : '',
            text: T('Sicherung laden', 'Charger une sauvegarde'),
            onclick: () => $('tpl-import').click()
          }),
          el('button', {
            type: 'button',
            class: 'ghost',
            text: T('Ausblenden', 'Masquer'),
            onclick: () => (box.hidden = true)
          })
        )
      );
      box.hidden = false;
    }
    (async () => {
      try {
        await navigator.storage?.persist?.();
      } catch {}
      try {
        handle = (await store('readonly', (s) => s.get('file'))) || null;
      } catch {}
      if (handle) show(get(CHANGED) ? 'needs' : 'ok');
      else show(get(CHANGED) ? 'pending' : 'none');
      hint();
    })();
    return { changed, refresh: () => (show(), hint()) };
  }
  root.PRBackup = { attach };
})(self);
