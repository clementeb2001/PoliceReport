'use strict';
// "Bildakte": photo file with one photo per A4 page (cover page and photo list optional), printed or
// saved as Word. The file number (JDA 2026/123456-1 = Stammprotokoll) comes from the overview; the
// Bildakte carries its own ending (-2 by default). Everything stays in memory; photos are re-encoded
// (EXIF orientation applied, metadata dropped).
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const state = {
    year: String(new Date().getFullYear()),
    number: '',
    suffix: '2', // ending of the Bildakte file number (-1 is the Stammprotokoll)
    title: '',
    cover: false,
    photos: [] // { id, url, blob, w, h, caption, name }
  };
  const uid = () => crypto.randomUUID();
  const status = (m) => ($('a-status').textContent = m || '');

  // ---------- reference numbers ----------
  const validNumber = () => /^\d{6}$/.test(state.number);
  const base = () => 'JDA ' + (state.year || '____') + '/' + (state.number || '______');
  const refOf = (n) => base() + '-' + n; // n = 1 is the Stammprotokoll
  const bildRef = () => refOf(state.suffix || '2');
  window.PRAkte = {
    base,
    refOf,
    stamm: () => refOf(1),
    hasWork: () => !!(state.number || state.photos.length),
    reset() {
      for (const p of state.photos) URL.revokeObjectURL(p.url);
      state.number = '';
      state.photos = [];
      state.suffix = '2';
      state.title = '';
      state.cover = false;
      state.year = String(new Date().getFullYear());
      $('a-suffix').value = '2';
      $('a-title').value = '';
      $('a-cover').checked = false;
      render();
      status('');
    },
    shown: () => render(),
    number: () => state.number,
    year: () => state.year,
    setRef(year, number) {
      state.year = String(year || '').trim();
      state.number = String(number || '').trim();
      render();
    },
    list: () => []
  };
  $('a-suffix').addEventListener('input', () => {
    state.suffix = $('a-suffix').value.replace(/\D/g, '').slice(0, 3);
    render();
  });
  $('a-title').addEventListener('input', () => (state.title = $('a-title').value));
  $('a-cover').addEventListener('change', () => (state.cover = $('a-cover').checked));

  // ---------- photos (Bildakte) ----------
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
        ['⟲', 'Nach links drehen', () => rotatePhoto(i, -1)],
        ['⟳', 'Nach rechts drehen', () => rotatePhoto(i, 1)],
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
  async function rotatePhoto(i, dir) {
    const p = state.photos[i];
    try {
      const bmp = await createImageBitmap(p.blob);
      const c = document.createElement('canvas');
      c.width = bmp.height;
      c.height = bmp.width;
      const ctx = c.getContext('2d');
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate((dir * Math.PI) / 2);
      ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
      bmp.close?.();
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
      if (!blob) throw new Error('encode');
      URL.revokeObjectURL(p.url);
      Object.assign(p, { blob, url: URL.createObjectURL(blob), w: c.width, h: c.height });
      render();
    } catch {
      status('Drehen nicht möglich.');
    }
  }
  function movePhoto(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= state.photos.length) return;
    [state.photos[i], state.photos[j]] = [state.photos[j], state.photos[i]];
    render();
  }
  const pageTitle = () => 'Bildakte · ' + bildRef();
  // optional second line: title, place and date from the basic data
  const subLine = () => {
    const c = window.PRCtx?.() || {};
    return [state.title.trim(), [c.place, c.date].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
  };
  const coverLines = () => [
    pageTitle(),
    subLine(),
    state.photos.length + ' Bild(er)',
    '',
    ...state.photos.map((p, i) => 'Bild ' + (i + 1) + (p.caption.trim() ? ': ' + p.caption.trim().replace(/\s+/g, ' ') : ''))
  ];

  // ---------- print ----------
  $('a-print').onclick = async () => {
    if (!state.photos.length) return status('Keine Fotos.');
    const root = $('print-root');
    root.replaceChildren();
    const wrap = el('div');
    if (state.cover) {
      const cv = el('section', undefined, 'bild-page bild-cover');
      const [t, sub, count, , ...rows] = coverLines();
      cv.append(el('h2', t));
      if (sub) cv.append(el('p', sub, 'bild-no'));
      cv.append(el('p', count, 'bild-no'));
      const ul = el('ol', undefined, 'bild-list');
      rows.forEach((r) => ul.append(el('li', r.replace(/^Bild \d+:? ?/, '') || '–')));
      cv.append(ul);
      wrap.append(cv);
    }
    state.photos.forEach((p, i) => {
      const page = el('section', undefined, 'bild-page');
      page.append(el('h2', pageTitle()), el('p', 'Bild ' + (i + 1) + ' von ' + state.photos.length, 'bild-no'));
      if (subLine()) page.append(el('p', subLine(), 'bild-no'));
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
    if (state.cover) {
      const [t, sub, count, , ...rows] = coverLines();
      body += para(run(t, '<w:b/><w:sz w:val="36"/>'));
      if (sub) body += para(run(sub, '<w:color w:val="555555"/>'));
      body += para(run(count, '<w:color w:val="555555"/>'));
      rows.forEach((r) => (body += para(run(r))));
      if (state.photos.length) body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    }
    state.photos.forEach((p, i) => {
      const n = i + 1;
      body += para(run(pageTitle(), '<w:b/><w:sz w:val="30"/>'));
      body += para(run('Bild ' + n + ' von ' + state.photos.length, '<w:color w:val="555555"/>'));
      if (subLine()) body += para(run(subLine(), '<w:color w:val="555555"/>'));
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
    renderPhotos();
    $('a-ref').textContent = bildRef();
    $('a-warn').textContent = validNumber()
      ? ''
      : 'Aktenzeichen in der Übersicht eintragen (Jahr und 6-stellige Nummer).';
    $('a-suffix').value = state.suffix;
  }
  // drag and drop of photos onto the page
  const view = document.querySelector('.akte-view');
  view.addEventListener('dragover', (e) => {
    if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault();
  });
  view.addEventListener('drop', (e) => {
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    addPhotos(e.dataTransfer.files);
  });
  render();
  document.dispatchEvent(new Event('pr-akte-ready')); // let the overview show the default year
})();
