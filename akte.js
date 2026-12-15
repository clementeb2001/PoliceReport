'use strict';
// "Akte & Bildakte": file reference numbers (JDA 2026/123456-1 = Stammprotokoll, -2, -3 … = further
// documents), a list of enclosures (Anlagenverzeichnis) and a photo file (Bildakte, one photo per page).
// Everything stays in memory; photos are re-encoded (EXIF orientation applied, metadata dropped).
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const TYPES = [
    'Anzeige / Klage',
    'Einvernahme beschuldigte Person',
    'Einvernahme geschädigte Person',
    'Einvernahme Zeuge / Zeugin',
    'Beschlagnahmung',
    'Sicherstellung',
    'Bildakte',
    'Anderes Dokument'
  ];
  const state = {
    year: String(new Date().getFullYear()),
    number: '',
    docs: [], // { id, type, title, date }
    photos: [], // { id, url, blob, w, h, caption, name }
    bildDoc: '' // id of the doc that carries the Bildakte
  };
  const uid = () => crypto.randomUUID();
  const status = (m) => ($('a-status').textContent = m || '');

  // ---------- reference numbers ----------
  const validNumber = () => /^\d{6}$/.test(state.number);
  const base = () => 'JDA ' + (state.year || '____') + '/' + (state.number || '______');
  const refOf = (n) => base() + '-' + n; // n = 1 is the Stammprotokoll
  const docRef = (i) => refOf(i + 2);
  window.PRAkte = {
    base,
    refOf,
    stamm: () => refOf(1),
    hasWork: () => !!(state.number || state.docs.length || state.photos.length),
    reset() {
      for (const p of state.photos) URL.revokeObjectURL(p.url);
      state.number = '';
      state.docs = [];
      state.photos = [];
      state.bildDoc = '';
      $('a-year').value = state.year = String(new Date().getFullYear());
      $('a-number').value = '';
      render();
      status('');
    },
    shown: () => render(),
    number: () => state.number,
    addDoc(type, title) {
      if (state.docs.some((d) => d.type === type && type !== 'Anderes Dokument')) return false;
      state.docs.push({ id: uid(), type, title: title || type, date: '' });
      render();
      return true;
    },
    list: () => state.docs.map((d, i) => ({ ref: docRef(i), ...d }))
  };

  // ---------- enclosures ----------
  function listText() {
    const lines = ['Aktenzeichen: ' + refOf(1) + ' (Stammprotokoll)', '', 'Anlagenverzeichnis'];
    if (!state.docs.length) lines.push('(keine Anlagen)');
    state.docs.forEach((d, i) => {
      lines.push(
        'Anlage ' +
          (i + 1) +
          ' · ' +
          docRef(i) +
          ' · ' +
          (d.title || d.type) +
          (d.title && d.title !== d.type ? ' (' + d.type + ')' : '') +
          (d.date ? ' · ' + d.date : '')
      );
    });
    return lines.join('\n');
  }
  function renderDocs() {
    const box = $('a-docs');
    box.replaceChildren();
    if (!state.docs.length) box.append(el('p', 'Noch keine Anlagen.', 'empty'));
    state.docs.forEach((d, i) => {
      const card = el('div', undefined, 'person-card');
      const head = el('header'),
        title = el('span', 'Anlage ' + (i + 1) + ' · ' + docRef(i));
      const tools = el('span');
      for (const [txt, label, fn] of [
        ['↑', 'Nach oben', () => move(i, -1)],
        ['↓', 'Nach unten', () => move(i, 1)],
        [
          'Entfernen',
          'Anlage entfernen',
          () => {
            state.docs.splice(i, 1);
            if (state.bildDoc === d.id) state.bildDoc = '';
            render();
          }
        ]
      ]) {
        const b = el('button', txt, txt === 'Entfernen' ? 'danger small' : 'secondary small');
        b.type = 'button';
        b.setAttribute('aria-label', label + ': Anlage ' + (i + 1));
        b.onclick = fn;
        tools.append(b);
      }
      head.append(title, tools);
      card.append(head);
      const typeLabel = el('label', 'Art'),
        sel = el('select');
      for (const t of TYPES) sel.append(new Option(t, t));
      sel.value = d.type;
      sel.onchange = () => {
        d.type = sel.value;
        renderOut();
      };
      typeLabel.append(sel);
      const tLabel = el('label', 'Bezeichnung'),
        ti = el('input');
      ti.value = d.title;
      ti.placeholder = 'z. B. Einvernahme Max Muster';
      ti.autocomplete = 'off';
      ti.oninput = () => {
        d.title = ti.value;
        renderOut();
      };
      tLabel.append(ti);
      const dLabel = el('label', 'Datum'),
        di = el('input');
      di.value = d.date;
      di.placeholder = 'TT.MM.JJJJ';
      di.autocomplete = 'off';
      di.oninput = () => {
        d.date = di.value;
        renderOut();
      };
      dLabel.append(di);
      card.append(typeLabel, tLabel, dLabel);
      box.append(card);
    });
  }
  function move(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= state.docs.length) return;
    [state.docs[i], state.docs[j]] = [state.docs[j], state.docs[i]];
    render();
  }
  function renderOut() {
    $('a-out').textContent = listText();
    $('a-warn').textContent =
      state.number && !validNumber() ? 'Die Nummer sollte 6 Ziffern haben (z. B. 123456).' : '';
    renderBildSelect();
  }
  $('a-add-doc').onclick = () => {
    state.docs.push({ id: uid(), type: $('a-new-type').value, title: '', date: '' });
    render();
    status('Anlage ' + state.docs.length + ' hinzugefügt: ' + docRef(state.docs.length - 1));
  };
  $('a-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(listText());
      status('Anlagenverzeichnis kopiert.');
    } catch {
      status('Kopieren nicht möglich. Text markieren und von Hand kopieren.');
    }
  };
  $('a-insert').onclick = () => {
    if (typeof addSection !== 'function') return status('Bericht nicht verfügbar.');
    addSection({ title: 'Anlagenverzeichnis', body: listText() });
    window.studioRefresh?.();
    window.studioOpenReport?.();
  };
  for (const [id, key] of [
    ['a-year', 'year'],
    ['a-number', 'number']
  ])
    $(id).addEventListener('input', () => {
      state[key] = $(id).value.trim();
      render();
    });

  // ---------- photos (Bildakte) ----------
  function renderBildSelect() {
    const sel = $('a-bild-doc');
    sel.replaceChildren(new Option('(ohne Aktenzeichen)', ''));
    state.docs.forEach((d, i) => {
      if (d.type === 'Bildakte') sel.append(new Option(docRef(i), d.id));
    });
    sel.value = state.bildDoc && [...sel.options].some((o) => o.value === state.bildDoc) ? state.bildDoc : '';
    if (!sel.value) state.bildDoc = '';
  }
  $('a-bild-doc').onchange = () => (state.bildDoc = $('a-bild-doc').value);
  const bildRef = () => {
    const i = state.docs.findIndex((d) => d.id === state.bildDoc);
    return i < 0 ? base() : docRef(i);
  };
  async function addPhotos(files) {
    const imgs = [...files].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name));
    if (!imgs.length) return status('Bitte Bilddateien (JPG, PNG, WebP) wählen. HEIC wird vom Browser nicht gelesen.');
    status('Fotos werden verarbeitet…');
    let failed = 0;
    for (const f of imgs) {
      try {
        const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
        const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)),
          w = Math.round(bmp.width * scale),
          h = Math.round(bmp.height * scale);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(bmp, 0, 0, w, h);
        bmp.close?.();
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
        if (!blob) throw new Error('encode');
        state.photos.push({ id: uid(), blob, url: URL.createObjectURL(blob), w, h, caption: '', name: f.name });
      } catch {
        failed++;
      }
    }
    if (state.photos.length && !state.docs.some((d) => d.type === 'Bildakte')) {
      state.docs.push({ id: uid(), type: 'Bildakte', title: 'Bildakte', date: '' });
      state.bildDoc = state.docs.at(-1).id;
    }
    render();
    status(
      imgs.length - failed + ' Foto(s) hinzugefügt' + (failed ? ', ' + failed + ' nicht lesbar.' : '.')
    );
  }
  $('a-photo-pick').onclick = () => $('a-photo-file').click();
  $('a-photo-file').onchange = () => {
    addPhotos($('a-photo-file').files);
    $('a-photo-file').value = '';
  };
  function renderPhotos() {
    const box = $('a-photos');
    box.replaceChildren();
    if (!state.photos.length) box.append(el('p', 'Noch keine Fotos. Wähle Bilddateien aus.', 'empty'));
    state.photos.forEach((p, i) => {
      const card = el('div', undefined, 'photo-card');
      const img = el('img');
      img.src = p.url;
      img.alt = 'Foto ' + (i + 1);
      const side = el('div');
      const head = el('header');
      head.append(el('strong', 'Bild ' + (i + 1)));
      const tools = el('span');
      for (const [txt, label, fn] of [
        ['↑', 'Nach oben', () => movePhoto(i, -1)],
        ['↓', 'Nach unten', () => movePhoto(i, 1)],
        [
          'Entfernen',
          'Foto entfernen',
          () => {
            URL.revokeObjectURL(p.url);
            state.photos.splice(i, 1);
            render();
          }
        ]
      ]) {
        const b = el('button', txt, txt === 'Entfernen' ? 'danger small' : 'secondary small');
        b.type = 'button';
        b.setAttribute('aria-label', label + ': Bild ' + (i + 1));
        b.onclick = fn;
        tools.append(b);
      }
      head.append(tools);
      const l = el('label', 'Beschriftung (Was, Wo, Wann)'),
        ta = el('textarea');
      ta.rows = 2;
      ta.value = p.caption;
      ta.oninput = () => (p.caption = ta.value);
      l.append(ta);
      side.append(head, l);
      card.append(img, side);
      box.append(card);
    });
    $('a-photo-actions').hidden = !state.photos.length;
  }
  function movePhoto(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= state.photos.length) return;
    [state.photos[i], state.photos[j]] = [state.photos[j], state.photos[i]];
    render();
  }
  const pageTitle = () => 'Bildakte · ' + bildRef();

  // ---------- print ----------
  $('a-print').onclick = async () => {
    if (!state.photos.length) return status('Keine Fotos.');
    const root = $('print-root');
    root.replaceChildren();
    const wrap = el('div');
    state.photos.forEach((p, i) => {
      const page = el('section', undefined, 'bild-page');
      page.append(el('h2', pageTitle()), el('p', 'Bild ' + (i + 1) + ' von ' + state.photos.length, 'bild-no'));
      const img = el('img');
      img.src = p.url;
      img.alt = '';
      page.append(img, el('p', p.caption || '', 'bild-caption'));
      wrap.append(page);
    });
    root.append(wrap);
    await Promise.all([...root.querySelectorAll('img')].map((im) => im.decode().catch(() => {})));
    window.print();
  };
  window.addEventListener('afterprint', () => {
    if ($('print-root').querySelector('.bild-page')) $('print-root').replaceChildren();
  });

  // ---------- Word export ----------
  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const run = (text, props = '') => '<w:r>' + (props ? '<w:rPr>' + props + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + esc(text) + '</w:t></w:r>';
  const para = (inner, ppr = '') => '<w:p>' + (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + inner + '</w:p>';
  function drawing(p, n) {
    const maxW = 6120000, // 17 cm
      maxH = 7200000; // 20 cm
    const k = Math.min(maxW / p.w, maxH / p.h);
    const cx = Math.round(p.w * k),
      cy = Math.round(p.h * k);
    return (
      '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/>' +
      '<wp:docPr id="' + n + '" name="Bild ' + n + '" descr="Bild ' + n + '"/>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="' + n + '" name="image' + n + '.jpg"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="rIdImg' + n + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>' +
      '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
    );
  }
  async function buildDocx() {
    const zip = new JSZip();
    let body = '';
    state.photos.forEach((p, i) => {
      const n = i + 1;
      body += para(run(pageTitle(), '<w:b/><w:sz w:val="30"/>'));
      body += para(run('Bild ' + n + ' von ' + state.photos.length, '<w:color w:val="555555"/>'));
      body += para(drawing(p, n), '<w:jc w:val="center"/>');
      body += para(run(p.caption || ''), '<w:jc w:val="center"/>');
      if (n < state.photos.length) body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    });
    body +=
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1134" w:bottom="1000" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
    zip.file(
      '[Content_Types].xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
    );
    zip.file(
      '_rels/.rels',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
    );
    zip.file(
      'word/_rels/document.xml.rels',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        state.photos
          .map(
            (_, i) =>
              '<Relationship Id="rIdImg' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image' + (i + 1) + '.jpg"/>'
          )
          .join('') +
        '</Relationships>'
    );
    zip.file(
      'word/document.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>' +
        body +
        '</w:body></w:document>'
    );
    for (let i = 0; i < state.photos.length; i++)
      zip.file('word/media/image' + (i + 1) + '.jpg', await state.photos[i].blob.arrayBuffer());
    return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
  $('a-word').onclick = async () => {
    if (!state.photos.length) return status('Keine Fotos.');
    const blob = await buildDocx();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Bildakte ' + bildRef().replace(/[\\/:*?"<>|]/g, '-') + '.docx';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    status('Word-Datei erstellt.');
  };

  function render() {
    renderDocs();
    renderOut();
    renderPhotos();
  }
  const sel = $('a-new-type');
  for (const t of TYPES) sel.append(new Option(t, t));
  $('a-year').value = state.year;
  render();
  $('a-year').dispatchEvent(new Event('input')); // let the overview show the default year
})();
