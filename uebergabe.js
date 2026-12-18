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
    function menu() {
      const d = dialog('handover-dialog', T('Übergabe', 'Transfert'));
      d.onclose = () => {
        stop();
        d.replaceChildren();
      };
      d.append(
        el('h2', { text: T('Übergabe an ein anderes Gerät', 'Transfert vers un autre appareil') }),
        el('p', {
          class: 'muted',
          text: T(
            'Ohne Internet und ohne Datei: Ein Gerät zeigt QR-Codes, das andere liest sie mit der Kamera. Übertragen werden Text, Dokumente, Kopfdaten und Falldaten. Bausteine bleiben auf jedem Gerät.',
            'Sans internet ni fichier : un appareil affiche des codes QR, l’autre les lit avec sa caméra. Texte, documents, en-tête et données du dossier sont transférés. Les modèles restent sur chaque appareil.'
          )
        }),
        el('button', {
          id: 'handover-send',
          text: T('Senden · QR-Code zeigen', 'Envoyer · afficher le code QR'),
          onclick: () => send(d)
        }),
        el('button', {
          id: 'handover-receive',
          text: T('Empfangen · Kamera öffnen', 'Recevoir · ouvrir la caméra'),
          onclick: () => receive(d)
        }),
        el('button', { class: 'ghost', text: T('Schließen', 'Fermer'), onclick: () => d.close() })
      );
      $('handover-send').disabled = !dirty();
      d.showModal();
    }
    open.onclick = menu;
    function relabel() {
      const t = T('Übergabe an ein anderes Gerät', 'Transfert vers un autre appareil');
      open.title = t;
      open.setAttribute('aria-label', t);
      open.querySelector('.label').textContent = T('Übergabe', 'Transfert');
    }

    async function send(d) {
      const frames = await pack(app.state());
      const canvas = el('canvas', { id: 'handover-qr', width: 560, height: 560, role: 'img' });
      canvas.setAttribute('aria-label', T('QR-Code für die Übergabe', 'Code QR de transfert'));
      const info = el('p', { id: 'handover-info', role: 'status' });
      d.replaceChildren(
        el('h2', { text: T('Senden', 'Envoyer') }),
        el('p', {
          text: T(
            'Auf dem anderen Gerät «Übergabe → Empfangen» wählen und die Kamera auf diesen Code richten. Bildschirm hell stellen.',
            'Sur l’autre appareil, choisir « Transfert → Recevoir » et viser ce code. Augmentez la luminosité.'
          )
        }),
        canvas,
        info,
        el('button', { class: 'ghost', text: T('Fertig', 'Terminé'), onclick: () => d.close() })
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

    async function receive(d) {
      const video = el('video', { id: 'handover-video', muted: '', playsinline: '', autoplay: '' });
      video.muted = true;
      const info = el('p', {
        id: 'handover-info',
        role: 'status',
        text: T('Kamera wird geöffnet …', 'Ouverture de la caméra …')
      });
      d.replaceChildren(
        el('h2', { text: T('Empfangen', 'Recevoir') }),
        video,
        info,
        el('button', { class: 'ghost', text: T('Abbrechen', 'Annuler'), onclick: () => d.close() })
      );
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
      if (!d.open) return stream.getTracks().forEach((t) => t.stop());
      video.srcObject = stream;
      await video.play().catch(() => {});
      info.textContent = T('Kamera auf den QR-Code richten …', 'Visez le code QR …');
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const got = new Map();
      let sid = '',
        running = true,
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
          const f = frame(hit?.data);
          if (f) {
            if (f.sid !== sid) {
              sid = f.sid;
              got.clear();
            }
            got.set(f.i, f);
            info.textContent = T('Gelesen: ', 'Lus : ') + got.size + T(' von ', ' sur ') + f.n;
            if (got.size === f.n) {
              stop();
              try {
                const state = await unpack(got.values());
                if (
                  dirty() &&
                  !confirm(
                    T(
                      'Den Bericht auf diesem Gerät durch den empfangenen ersetzen?',
                      'Remplacer le rapport de cet appareil par celui reçu ?'
                    )
                  )
                )
                  return d.close();
                app.restore(state);
                app.saved?.();
                d.close();
                say(T('Bericht übernommen. Hier weiterschreiben.', 'Rapport repris. Continuez ici.'));
              } catch {
                info.textContent = T('Code ungültig. Bitte erneut versuchen.', 'Code invalide. Réessayez.');
              }
              return;
            }
          }
        }
        raf = requestAnimationFrame(tick);
      };
      tick();
    }
    return { open: menu, relabel };
  }
  root.PRHandover = { attach, pack, unpack, frame, valid, draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PRHandover;
})(typeof self !== 'undefined' ? self : globalThis);
