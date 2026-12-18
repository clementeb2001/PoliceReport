'use strict';
// Übergabe zwischen zwei Geräten ohne Netz: das eine zeigt eine Folge von QR-Codes, das andere
// liest sie mit der Kamera. Es wird nichts gesendet oder hochgeladen; Bilder der Kamera bleiben
// im Arbeitsspeicher. Rahmenformat: PR1|Sitzung|Nr|Anzahl|Prüfsumme|Datenstück
(function (root) {
  const CHUNK = 600;
  const b64 = (bytes) => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function pipe(bytes, stream) {
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  }
  async function digest(text) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(hash).slice(0, 4), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Bericht → Liste von QR-Texten
  async function pack(state) {
    const data = b64(await pipe(new TextEncoder().encode(JSON.stringify(state)), new CompressionStream('deflate-raw')));
    const parts = data.match(new RegExp('.{1,' + CHUNK + '}', 'g')) || [''];
    const sid = Math.random().toString(36).slice(2, 6);
    const sum = await digest(data);
    return parts.map((p, i) => ['PR1', sid, i + 1, parts.length, sum, p].join('|'));
  }
  function frame(text) {
    const m = /^PR1\|([a-z0-9]{1,8})\|(\d{1,3})\|(\d{1,3})\|([0-9a-f]{8})\|([A-Za-z0-9+/=]*)$/.exec(text || '');
    if (!m || +m[2] < 1 || +m[2] > +m[3]) return null;
    return { sid: m[1], i: +m[2], n: +m[3], sum: m[4], data: m[5] };
  }
  // gesammelte Rahmen → Bericht (prüft Vollständigkeit, Prüfsumme und Aufbau)
  async function unpack(frames) {
    const list = [...frames].sort((a, b) => a.i - b.i);
    if (!list.length || list.length !== list[0].n) throw Error('incomplete');
    const data = list.map((f) => f.data).join('');
    if ((await digest(data)) !== list[0].sum) throw Error('checksum');
    const state = JSON.parse(new TextDecoder().decode(await pipe(unb64(data), new DecompressionStream('deflate-raw'))));
    if (!valid(state)) throw Error('shape');
    return state;
  }
  const str = (v) => typeof v === 'string';
  const rec = (x) =>
    x === null || (x && typeof x === 'object' && Object.values(x).every((v) => str(v) || v === undefined));
  function valid(s) {
    return (
      s &&
      typeof s === 'object' &&
      str(s.text) &&
      ['de', 'fr'].includes(s.lang) &&
      [s.people, s.vehicles, s.objects].every((a) => Array.isArray(a) && a.every(rec)) &&
      Array.isArray(s.fields) &&
      s.fields.every(str) &&
      Array.isArray(s.header) &&
      s.header.every(str) &&
      (s.selected === undefined || str(s.selected)) &&
      (!s.workspace ||
        (Array.isArray(s.workspace.docs) &&
          s.workspace.docs.every((d) => d && str(d.text) && str(d.title || '') && Array.isArray(d.versions)) &&
          Number.isInteger(s.workspace.current) &&
          s.workspace.current >= 0 &&
          s.workspace.current < s.workspace.docs.length &&
          Array.isArray(s.workspace.previousNames)))
    );
  }
  // QR-Code mit Ruhezone, immer schwarz auf weiß (auch im Dunkelmodus lesbar)
  function draw(canvas, text) {
    const qr = root.qrcode(0, 'L');
    qr.addData(text, 'Byte');
    qr.make();
    const n = qr.getModuleCount(),
      size = n + 8,
      scale = Math.max(2, Math.floor(Math.min(canvas.width, canvas.height) / size));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const off = Math.floor((canvas.width - n * scale) / 2);
    ctx.fillStyle = '#000';
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(off + c * scale, off + r * scale, scale, scale);
  }

  // ---------- Kopplung und Übergabedatei ----------
  // Einmal koppeln: ein Gerät zeigt einen Schlüssel als QR-Code, das andere scannt ihn. Danach
  // reisen Berichte als verschlüsselte Textdatei (Dienstmail, Bluetooth, USB); öffnen kann sie
  // nur ein gekoppeltes Gerät. Der Schlüssel liegt nicht exportierbar in IndexedDB.
  const enc = (s) => new TextEncoder().encode(s);
  const rid = (n) =>
    Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
  function pairCode(text) {
    const m = /^PRK1\|([a-z0-9]{8})\|([A-Za-z0-9+/]{43}=)$/.exec(text || '');
    return m && { id: m[1], raw: unb64(m[2]) };
  }
  function newPair() {
    const raw = crypto.getRandomValues(new Uint8Array(32)),
      id = rid(8);
    return { id, raw, code: 'PRK1|' + id + '|' + b64(raw) };
  }
  async function pairKey(id, raw) {
    return {
      id,
      key: await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']),
      at: Date.now()
    };
  }
  async function seal(state, pair) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = await pipe(enc(JSON.stringify(state)), new CompressionStream('deflate-raw'));
    const data = new Uint8Array(
      await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc(pair.id) }, pair.key, plain)
    );
    return (
      'PoliceReport – verschlüsselte Übergabe. Nur in PoliceReport auf dem gekoppelten Gerät zu öffnen.\n' +
      ['PRF1', pair.id, b64(iv), b64(data)].join('|') +
      '\n'
    );
  }
  async function unseal(text, pair) {
    const m = /^PRF1\|([a-z0-9]{8})\|([A-Za-z0-9+/=]{16})\|([A-Za-z0-9+/=]+)\s*$/m.exec(text || '');
    if (!m) throw Error('format');
    if (!pair || pair.id !== m[1]) throw Error('pair');
    let state;
    try {
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: unb64(m[2]), additionalData: enc(m[1]) },
        pair.key,
        unb64(m[3])
      );
      state = JSON.parse(
        new TextDecoder().decode(await pipe(new Uint8Array(plain), new DecompressionStream('deflate-raw')))
      );
    } catch {
      throw Error('broken');
    }
    if (!valid(state)) throw Error('broken');
    return state;
  }
  function kv(mode, fn) {
    return new Promise((resolve, reject) => {
      const r = indexedDB.open('policereport-pair', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onerror = () => reject(r.error);
      r.onsuccess = () => {
        const tx = r.result.transaction('kv', mode),
          q = fn(tx.objectStore('kv'));
        tx.oncomplete = () => {
          r.result.close();
          resolve(q.result);
        };
        tx.onerror = () => {
          r.result.close();
          reject(tx.error);
        };
      };
    });
  }
  const getPair = () => kv('readonly', (s) => s.get('pair')).catch(() => null);
  const setPair = (pair) => kv('readwrite', (s) => s.put(pair, 'pair'));
  const fileName = () => {
    const d = new Date(),
      p = (n) => String(n).padStart(2, '0');
    return `PoliceReport-Uebergabe-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.txt`;
  };

  function attach(app) {
    const { $, el, T, dialog, say, dirty } = app;
    const open = el('button', {
      id: 'handover',
      type: 'button',
      title: T('Übergabe an ein anderes Gerät', 'Transfert vers un autre appareil'),
      'aria-label': T('Übergabe an ein anderes Gerät', 'Transfert vers un autre appareil')
    });
    open.append(
      el('span', { class: 'icon', 'aria-hidden': 'true', text: '⇄' }),
      el('span', { class: 'label', text: T('Übergabe', 'Transfert') })
    );
    $('draft').after(open);
    let stop = () => {};
    let d = null;
    const view = (...kids) => {
      stop();
      d = dialog('handover-dialog', T('Übergabe', 'Transfert'));
      d.onclose = () => {
        stop();
        d.replaceChildren();
      };
      d.append(...kids);
      if (!d.open) d.showModal();
      return d;
    };
    const btn = (id, text, onclick, cls) =>
      el('button', { ...(id ? { id } : {}), type: 'button', text, onclick, ...(cls ? { class: cls } : {}) });
    const close = () => btn('', T('Schließen', 'Fermer'), () => d.close(), 'ghost');
    const back = () => btn('', T('Zurück', 'Retour'), menu, 'ghost');
    const when = (at) => new Date(at).toLocaleDateString(T('de', 'fr'));

    function menu() {
      const status = el('p', { id: 'handover-pair-status', class: 'muted small' });
      view(
        el('h2', { text: T('Übergabe an ein anderes Gerät', 'Transfert vers un autre appareil') }),
        el('p', {
          class: 'muted',
          text: T(
            'Ohne Internet-Dienst und ohne Cloud. Übertragen werden Text, Dokumente, Kopfdaten und Falldaten; Bausteine bleiben auf jedem Gerät.',
            'Sans service internet ni cloud. Texte, documents, en-tête et données du dossier sont transférés ; les modèles restent sur chaque appareil.'
          )
        }),
        el('h3', { text: T('Als Datei · Dienstmail, Bluetooth, USB', 'Par fichier · courriel, Bluetooth, USB') }),
        status,
        el(
          'div',
          { class: 'handover-row' },
          btn('handover-file-send', T('Datei senden', 'Envoyer le fichier'), sendFile),
          btn('handover-file-open', T('Datei öffnen', 'Ouvrir le fichier'), pickFile),
          btn('handover-pair', T('Geräte koppeln', 'Coupler les appareils'), pairMenu, 'ghost')
        ),
        el('h3', { text: T('Mit QR-Code · Kamera', 'Par code QR · caméra') }),
        el(
          'div',
          { class: 'handover-row' },
          btn('handover-send', T('Senden · QR-Code zeigen', 'Envoyer · afficher le code QR'), send),
          btn('handover-receive', T('Empfangen · Kamera öffnen', 'Recevoir · ouvrir la caméra'), receive)
        ),
        close()
      );
      $('handover-send').disabled = !dirty();
      $('handover-file-send').disabled = !dirty();
      getPair().then((pair) => {
        status.textContent = pair
          ? T('Gekoppelt seit ', 'Couplé depuis le ') + when(pair.at) + '.'
          : T(
              'Einmalig nötig: beide Geräte koppeln (ein QR-Code). Danach ohne Kamera.',
              'Une seule fois : coupler les deux appareils (un code QR). Ensuite sans caméra.'
            );
      });
    }
    open.onclick = menu;
    function relabel() {
      const t = T('Übergabe an ein anderes Gerät', 'Transfert vers un autre appareil');
      open.title = t;
      open.setAttribute('aria-label', t);
      open.querySelector('.label').textContent = T('Übergabe', 'Transfert');
    }
    function take(state) {
      if (
        dirty() &&
        !confirm(
          T(
            'Den Bericht auf diesem Gerät durch den empfangenen ersetzen?',
            'Remplacer le rapport de cet appareil par celui reçu ?'
          )
        )
      )
        return false;
      app.restore(state);
      app.saved?.();
      if (d?.open) d.close();
      say(T('Bericht übernommen. Hier weiterschreiben.', 'Rapport repris. Continuez ici.'));
      return true;
    }

    // --- Kopplung ---
    async function pairMenu() {
      const pair = await getPair();
      view(
        el('h2', { text: T('Geräte koppeln', 'Coupler les appareils') }),
        el('p', {
          text: T(
            'Nur einmal nötig. Auf einem Gerät «Kopplungscode zeigen», auf dem anderen «Kopplungscode scannen». Danach öffnet nur das gekoppelte Gerät Ihre Übergabedateien.',
            'Une seule fois. Sur un appareil « Afficher le code », sur l’autre « Scanner le code ». Ensuite, seul l’appareil couplé peut ouvrir vos fichiers de transfert.'
          )
        }),
        el('p', {
          class: 'muted small',
          text: pair
            ? T('Dieses Gerät ist gekoppelt seit ', 'Cet appareil est couplé depuis le ') +
              when(pair.at) +
              T('. Eine neue Kopplung ersetzt die bisherige.', '. Un nouveau couplage remplace l’ancien.')
            : T('Dieses Gerät ist noch nicht gekoppelt.', 'Cet appareil n’est pas encore couplé.')
        }),
        el(
          'div',
          { class: 'handover-row' },
          btn('handover-pair-show', T('Kopplungscode zeigen', 'Afficher le code'), showPair),
          btn('handover-pair-scan', T('Kopplungscode scannen', 'Scanner le code'), scanPair)
        ),
        back()
      );
    }
    async function showPair() {
      const p = newPair();
      await setPair(await pairKey(p.id, p.raw));
      const canvas = el('canvas', { id: 'handover-qr', width: 480, height: 480, role: 'img' });
      canvas.setAttribute('aria-label', T('Kopplungscode', 'Code de couplage'));
      view(
        el('h2', { text: T('Kopplungscode', 'Code de couplage') }),
        el('p', {
          text: T(
            'Auf dem anderen Gerät «⇄ Übergabe → Geräte koppeln → Kopplungscode scannen» wählen und diesen Code scannen. Code niemandem sonst zeigen.',
            'Sur l’autre appareil, choisir « ⇄ Transfert → Coupler → Scanner le code » et scanner ce code. Ne le montrez à personne d’autre.'
          )
        }),
        canvas,
        el('p', {
          id: 'handover-info',
          role: 'status',
          text: T('Dieses Gerät ist gekoppelt.', 'Cet appareil est couplé.')
        }),
        btn('', T('Fertig', 'Terminé'), menu)
      );
      draw(canvas, p.code);
    }
    function scanPair() {
      scan(T('Kopplungscode scannen', 'Scanner le code'), async (text, info) => {
        const p = pairCode(text);
        if (!p) return false;
        await setPair(await pairKey(p.id, p.raw));
        info.textContent = '';
        view(
          el('h2', { text: T('Gekoppelt', 'Couplé') }),
          el('p', {
            id: 'handover-info',
            role: 'status',
            text: T(
              'Die Geräte sind gekoppelt. Übergabedateien können jetzt mit «Datei senden» verschickt werden.',
              'Les appareils sont couplés. Les fichiers de transfert peuvent maintenant être envoyés.'
            )
          }),
          btn('', T('Weiter', 'Continuer'), menu)
        );
        return true;
      });
    }

    // --- Datei ---
    async function sendFile() {
      const pair = await getPair();
      if (!pair) return pairMenu();
      const file = new File([await seal(app.state(), pair)], fileName(), { type: 'text/plain' });
      const canShare = !!navigator.canShare?.({ files: [file] });
      const save = () => {
        const url = URL.createObjectURL(file);
        el('a', { href: url, download: file.name }).click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        d.close();
        say(
          T(
            'Übergabedatei gespeichert (Downloads). Per USB, Mail oder Bluetooth auf das gekoppelte Gerät bringen und dort mit «Datei öffnen» laden.',
            'Fichier de transfert enregistré (Téléchargements). Le transférer par USB, courriel ou Bluetooth et l’ouvrir sur l’appareil couplé.'
          )
        );
      };
      view(
        el('h2', { text: T('Datei senden', 'Envoyer le fichier') }),
        el('p', {
          text: canShare
            ? T(
                '«Teilen» öffnet das Teilen-Menü: Mail-App (an die eigene Dienstadresse), Bluetooth oder Nahübertragung wählen.',
                '« Partager » ouvre le menu de partage : choisir la messagerie (vers votre adresse), Bluetooth ou le partage à proximité.'
              )
            : T(
                'Die Datei wird gespeichert. Danach per USB, Mail oder Bluetooth auf das gekoppelte Gerät bringen.',
                'Le fichier sera enregistré. Transférez-le ensuite par USB, courriel ou Bluetooth.'
              )
        }),
        el('p', {
          class: 'muted small',
          text: T(
            'Die Datei ist verschlüsselt; nur das gekoppelte Gerät kann sie öffnen. Nach der Übernahme löschen.',
            'Le fichier est chiffré ; seul l’appareil couplé peut l’ouvrir. Supprimez-le après reprise.'
          )
        }),
        el(
          'div',
          { class: 'handover-row' },
          ...(canShare
            ? [
                btn('handover-share', T('Teilen …', 'Partager …'), () =>
                  navigator
                    .share({ files: [file], title: 'PoliceReport' })
                    .then(() => {
                      d.close();
                      say(T('Übergabedatei geteilt.', 'Fichier de transfert partagé.'));
                    })
                    .catch(() => {})
                )
              ]
            : []),
          btn('handover-save', T('Speichern', 'Enregistrer'), save, canShare ? 'ghost' : '')
        ),
        back()
      );
    }
    function pickFile() {
      const input = el('input', { type: 'file', accept: '.txt,text/plain' });
      input.onchange = () => input.files[0] && openFile(input.files[0]);
      input.click();
    }
    async function openFile(file) {
      const fail = (msg) => {
        say(msg);
        const info = d?.open && $('handover-pair-status');
        if (info) info.textContent = msg;
      };
      if (file.size > 20e6)
        return fail(T('Keine Übergabedatei von PoliceReport.', 'Pas un fichier de transfert PoliceReport.'));
      const text = await file.text();
      try {
        take(await unseal(text, await getPair()));
      } catch (e) {
        fail(
          e.message === 'format'
            ? T('Keine Übergabedatei von PoliceReport.', 'Pas un fichier de transfert PoliceReport.')
            : e.message === 'pair'
              ? T(
                  'Diese Datei stammt nicht von einem gekoppelten Gerät. Zuerst «Geräte koppeln».',
                  'Ce fichier ne provient pas d’un appareil couplé. Couplez d’abord les appareils.'
                )
              : T('Datei beschädigt oder nicht lesbar.', 'Fichier endommagé ou illisible.')
        );
      }
    }
    // Übergabedatei einfach ins Fenster ziehen
    addEventListener('dragover', (e) => {
      if ([...(e.dataTransfer?.items || [])].some((i) => i.kind === 'file')) e.preventDefault();
    });
    addEventListener('drop', (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      e.preventDefault();
      openFile(file);
    });

    // --- QR-Folge ---
    async function send() {
      const frames = await pack(app.state());
      const canvas = el('canvas', { id: 'handover-qr', width: 560, height: 560, role: 'img' });
      canvas.setAttribute('aria-label', T('QR-Code für die Übergabe', 'Code QR de transfert'));
      const info = el('p', { id: 'handover-info', role: 'status' });
      view(
        el('h2', { text: T('Senden', 'Envoyer') }),
        el('p', {
          text: T(
            'Auf dem anderen Gerät «Übergabe → Empfangen» wählen und die Kamera auf diesen Code richten. Bildschirm hell stellen.',
            'Sur l’autre appareil, choisir « Transfert → Recevoir » et viser ce code. Augmentez la luminosité.'
          )
        }),
        canvas,
        info,
        btn('', T('Fertig', 'Terminé'), () => d.close(), 'ghost')
      );
      let i = 0,
        lock = null;
      const show = () => {
        draw(canvas, frames[i]);
        info.textContent = frames.length > 1 ? T('Code ', 'Code ') + (i + 1) + T(' von ', ' sur ') + frames.length : '';
        i = (i + 1) % frames.length;
      };
      show();
      const timer = frames.length > 1 ? setInterval(show, 450) : 0;
      navigator.wakeLock
        ?.request('screen')
        .then((l) => (lock = l))
        .catch(() => {});
      stop = () => {
        clearInterval(timer);
        lock?.release().catch(() => {});
        stop = () => {};
      };
    }
    function receive() {
      const got = new Map();
      let sid = '';
      scan(T('Empfangen', 'Recevoir'), async (text, info) => {
        const f = frame(text);
        if (!f) return false;
        if (f.sid !== sid) {
          sid = f.sid;
          got.clear();
        }
        got.set(f.i, f);
        info.textContent = T('Gelesen: ', 'Lus : ') + got.size + T(' von ', ' sur ') + f.n;
        if (got.size !== f.n) return false;
        try {
          if (!take(await unpack(got.values()))) d.close();
        } catch {
          info.textContent = T('Code ungültig. Bitte erneut versuchen.', 'Code invalide. Réessayez.');
        }
        return true;
      });
    }
    // Kamera öffnen und QR-Codes lesen, bis onText true liefert
    async function scan(title, onText) {
      const video = el('video', { id: 'handover-video', muted: '', playsinline: '', autoplay: '' });
      video.muted = true;
      const info = el('p', {
        id: 'handover-info',
        role: 'status',
        text: T('Kamera wird geöffnet …', 'Ouverture de la caméra …')
      });
      const here = view(el('h2', { text: title }), video, info, back());
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        info.textContent = T(
          'Kamera nicht verfügbar. Bitte den Kamerazugriff für diese Seite erlauben.',
          'Caméra indisponible. Autorisez l’accès à la caméra pour cette page.'
        );
        return;
      }
      if (!here.open || !here.contains(video)) return stream.getTracks().forEach((t) => t.stop());
      video.srcObject = stream;
      await video.play().catch(() => {});
      info.textContent = T('Kamera auf den QR-Code richten …', 'Visez le code QR …');
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      let running = true,
        raf;
      stop = () => {
        running = false;
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        stop = () => {};
      };
      const tick = async () => {
        if (!running) return;
        if (video.videoWidth) {
          const scale = Math.min(1, 800 / video.videoWidth);
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const hit = root.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
          if (hit?.data) {
            const s = stop;
            if (await onText(hit.data, info)) return s();
          }
        }
        if (running) raf = requestAnimationFrame(tick);
      };
      tick();
    }
    return { open: menu, relabel, openFile };
  }
  root.PRHandover = { attach, pack, unpack, frame, valid, draw, seal, unseal, pairCode, newPair, pairKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PRHandover;
})(typeof self !== 'undefined' ? self : globalThis);
