'use strict';
// Detects fill-in gaps in a Word (.docx) form and fills them, keeping the original layout.
// Gaps: dotted/underscored lines (text), legacy form fields (text, checkbox, dropdown),
// content controls (text, date, checkbox, dropdown) and, optionally, [bracketed] placeholders.
// Pure logic: works in the browser (DOMParser, JSZip global) and in Node (tests inject both).
(function (root) {
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const DOTS = /(?:\.{4,}|…{2,}|(?:\. ){4,}\.?|_{4,})/g;
  const BRACKET = /\[[^[\]]{0,80}\]/g;
  const CHECKED = '☒',
    UNCHECKED = '☐';

  const arr = (list) => Array.from(list || []);
  const desc = (n, name) => arr(n.getElementsByTagName(name));
  const kids = (n, name) => arr(n.childNodes).filter((c) => c.nodeName === name);
  const first = (n, name) => desc(n, name)[0] || null;
  const textOf = (n) =>
    desc(n, 'w:t')
      .map((t) => t.textContent)
      .join('');
  const clean = (s) =>
    s
      .replace(/\s+/g, ' ')
      .replace(/[\s:–\-.…_]+$/, '')
      .trim();
  const val = (n, a = 'w:val') => (n ? n.getAttribute(a) : null);
  function ancestor(n, name) {
    for (let p = n.parentNode; p; p = p.parentNode) if (p.nodeName === name) return p;
    return null;
  }

  // ---- label heuristics -------------------------------------------------
  function prevParagraphText(node) {
    for (let s = node.previousSibling; s; s = s.previousSibling) {
      if (s.nodeName === 'w:p' || s.nodeName === 'w:sdt') {
        const t = clean(textOf(s));
        if (t) return t;
      }
    }
    return '';
  }
  function cellLabel(node) {
    const tc = ancestor(node, 'w:tc');
    if (!tc) return '';
    const own = prevParagraphText(node.nodeName === 'w:p' ? node : ancestor(node, 'w:p') || node);
    if (own) return own;
    for (let s = tc.previousSibling; s; s = s.previousSibling) {
      if (s.nodeName === 'w:tc') {
        const t = clean(textOf(s));
        if (t) return t;
      }
    }
    // label in the row above (column header)
    const tr = ancestor(tc, 'w:tr');
    if (tr) {
      const idx = kids(tr, 'w:tc').indexOf(tc);
      for (let r = tr.previousSibling; r; r = r.previousSibling) {
        if (r.nodeName === 'w:tr') {
          const t = clean(textOf(kids(r, 'w:tc')[idx] || r));
          if (t) return t;
          break;
        }
      }
    }
    return '';
  }
  const tail = (s, n = 60) => (s.length > n ? '…' + s.slice(s.length - n + 1) : s);

  // ---- detection ---------------------------------------------------------
  // Returns internal gap objects (with node references) in document order.
  function detect(dom, opts = {}) {
    const gaps = [],
      consumed = new Set(), // w:t nodes that belong to a field / content control
      doneSdt = new Set();
    const add = (g) => {
      g.id = 'g' + gaps.length;
      gaps.push(g);
      return g;
    };
    const markRuns = (runs) => runs.forEach((r) => desc(r, 'w:t').forEach((t) => consumed.add(t)));

    const paragraphs = desc(dom, 'w:p');
    for (const p of paragraphs) {
      const ptext = textOf(p);
      const hintBase = clean(ptext).slice(0, 140);

      // 1. legacy form fields (FORMTEXT / FORMCHECKBOX / FORMDROPDOWN)
      const stack = [];
      for (const r of desc(p, 'w:r')) {
        const fc = kids(r, 'w:fldChar')[0];
        if (fc) {
          const type = val(fc, 'w:fldCharType');
          if (type === 'begin') {
            stack.push({ runs: [r], ff: first(fc, 'w:ffData'), instr: '', sep: false, result: [] });
            continue;
          }
          const top = stack[stack.length - 1];
          if (!top) continue;
          top.runs.push(r);
          if (type === 'separate') top.sep = true;
          if (type === 'end') {
            stack.pop();
            const ff = top.ff;
            const instr = top.instr.toUpperCase();
            if (ff || /FORMTEXT|FORMCHECKBOX|FORMDROPDOWN/.test(instr)) {
              markRuns(top.runs);
              const name = ff ? val(first(ff, 'w:name')) : '',
                help = ff ? val(first(ff, 'w:statusText')) || val(first(ff, 'w:helpText')) : '';
              let kind = 'text',
                options;
              if (ff && first(ff, 'w:checkBox')) kind = 'check';
              else if (ff && first(ff, 'w:ddList')) {
                kind = 'select';
                options = desc(ff, 'w:listEntry').map((e) => val(e));
              }
              const generic = !name || /^(text|dropdown|kontrollkästchen|check)\d*$/i.test(name);
              const before = textBefore(p, top.runs[0], consumed);
              const label =
                clean(help || '') ||
                (kind === 'check'
                  ? tail(clean(textAfter(p, top.runs[top.runs.length - 1], consumed)))
                  : '') ||
                tail(clean(before)) ||
                prevParagraphText(p) ||
                cellLabel(p) ||
                (generic ? '' : name) ||
                'Feld';
              add({
                source: 'field',
                kind,
                label,
                hint: hintBase,
                options,
                runs: top.runs,
                ff,
                para: p,
                resultRuns: top.result
              });
            }
          }
          continue;
        }
        const top = stack[stack.length - 1];
        if (top) {
          top.runs.push(r);
          const it = kids(r, 'w:instrText')[0];
          if (it) top.instr += it.textContent;
          else if (top.sep) top.result.push(r);
        }
      }

      // 2. content controls (inline in this paragraph, or the block control wrapping it)
      const sdts = desc(p, 'w:sdt');
      const wrap = p.parentNode && p.parentNode.nodeName === 'w:sdtContent' ? p.parentNode.parentNode : null;
      if (wrap) sdts.unshift(wrap);
      for (const sdt of sdts) {
        if (doneSdt.has(sdt)) continue;
        doneSdt.add(sdt);
        const pr = kids(sdt, 'w:sdtPr')[0],
          content = kids(sdt, 'w:sdtContent')[0];
        if (!pr || !content) continue;
        if (first(pr, 'w:docPartObj') || first(pr, 'w:bibliography') || first(pr, 'w:citation')) continue;
        if (desc(content, 'w:p').length > 3 && !first(pr, 'w:showingPlcHdr')) continue; // big wrapper, not a field
        let kind = 'text',
          options;
        if (first(pr, 'w14:checkbox')) kind = 'check';
        else if (first(pr, 'w:dropDownList') || first(pr, 'w:comboBox')) {
          kind = 'select';
          options = desc(pr, 'w:listItem').map((e) => val(e, 'w:displayText') || val(e, 'w:value'));
        }
        desc(content, 'w:t').forEach((t) => consumed.add(t));
        const alias = val(first(pr, 'w:alias')) || val(first(pr, 'w:tag'));
        const before = textBefore(p, sdt, consumed);
        const label =
          clean(alias || '') ||
          (kind === 'check' ? tail(clean(textAfter(p, sdt, consumed))) : '') ||
          tail(clean(before)) ||
          prevParagraphText(p) ||
          cellLabel(p) ||
          'Feld';
        add({ source: 'sdt', kind, label, hint: hintBase, options, sdt, pr, content, para: p });
      }

      // 3. dotted / underscored lines (and optional [brackets]) in the remaining text
      const segs = [];
      let full = '';
      for (const t of desc(p, 'w:t')) {
        if (consumed.has(t)) continue;
        segs.push({ t, start: full.length, end: full.length + t.textContent.length });
        full += t.textContent;
      }
      const found = [];
      for (const re of opts.brackets ? [DOTS, BRACKET] : [DOTS]) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(full)))
          found.push({
            start: m.index,
            end: m.index + m[0].length,
            src: re === DOTS ? 'dots' : 'bracket',
            raw: m[0]
          });
      }
      found.sort((a, b) => a.start - b.start);
      let lastEnd = 0;
      for (const f of found) {
        if (f.start < lastEnd) continue;
        const between = full.slice(lastEnd, f.start);
        const label =
          tail(clean(between)) || (lastEnd === 0 ? prevParagraphText(p) || cellLabel(p) : '') || 'Feld';
        const hint = clean(full.slice(0, f.start) + ' ▁▁▁ ' + full.slice(f.end)).slice(0, 140);
        add({
          source: f.src,
          kind: 'text',
          label: f.src === 'bracket' ? clean(f.raw.slice(1, -1)) || label : label,
          hint,
          para: p,
          segs: segs.filter((s) => s.end > f.start && s.start < f.end),
          start: f.start,
          end: f.end
        });
        lastEnd = f.end;
      }
    }
    return gaps;
  }

  // text of the paragraph before `node` (a run or sdt), ignoring consumed runs
  function textBefore(p, node, consumed) {
    let out = '';
    for (const t of desc(p, 'w:t')) {
      if (consumed.has(t)) continue;
      // stop once we reach the node: a t that follows node in document order
      if (isAfter(t, node)) break;
      out += t.textContent;
    }
    return out;
  }
  // text following `node` in its paragraph (labels of checkboxes usually come after the box)
  function textAfter(p, node, consumed) {
    let out = '';
    for (const t of desc(p, 'w:t')) if (!consumed.has(t) && isAfter(t, node)) out += t.textContent;
    return out;
  }
  function isAfter(a, b) {
    // is node a located after node b in document order (b not an ancestor of a)?
    if (b.contains && b.contains(a)) return false;
    const pa = path(a),
      pb = path(b);
    for (let i = 0; i < Math.min(pa.length, pb.length); i++) if (pa[i] !== pb[i]) return pa[i] > pb[i];
    return pa.length > pb.length;
  }
  function path(n) {
    const p = [];
    for (; n && n.parentNode; n = n.parentNode) p.unshift(arr(n.parentNode.childNodes).indexOf(n));
    return p;
  }

  // ---- filling -----------------------------------------------------------
  const preserve = (t) => t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
  function setText(t, value) {
    const parts = String(value).split(/\r?\n/);
    preserve(t);
    t.textContent = parts[0];
    let prev = t;
    for (let i = 1; i < parts.length; i++) {
      const run = prev.parentNode,
        doc = t.ownerDocument;
      const br = doc.createElementNS(W, 'w:br'),
        nt = doc.createElementNS(W, 'w:t');
      preserve(nt);
      nt.textContent = parts[i];
      run.insertBefore(br, prev.nextSibling);
      run.insertBefore(nt, br.nextSibling);
      prev = nt;
    }
  }
  function setRunsText(runs, value, doc) {
    let target = null;
    for (const r of runs) {
      for (const t of kids(r, 'w:t')) {
        if (!target) target = t;
        else t.textContent = '';
      }
    }
    if (!target) {
      const r = runs[0] || null;
      const run = r || doc.createElementNS(W, 'w:r');
      target = doc.createElementNS(W, 'w:t');
      run.appendChild(target);
    }
    setText(target, value);
  }
  function setBoolChild(parent, name, on) {
    for (const c of kids(parent, name)) parent.removeChild(c);
    if (on) parent.appendChild(parent.ownerDocument.createElementNS(W, name));
  }

  function applyGap(g, v, forRender, doc) {
    if (g.source === 'dots' || g.source === 'bracket') {
      // first segment gets "text before gap + value"; the following ones keep only what comes after the gap
      g.segs.forEach((s, i) => {
        const old = s.t.textContent,
          from = Math.max(0, g.start - s.start),
          to = Math.min(old.length, g.end - s.start);
        if (i === 0) {
          setText(s.t, old.slice(0, from) + String(v));
          if (g.segs.length === 1) setTextTail(s.t, old.slice(to));
        } else s.t.textContent = i === g.segs.length - 1 ? old.slice(to) : '';
      });
      return;
    }
    if (g.source === 'field') {
      if (g.kind === 'check') {
        const on = v === true || v === 'true';
        if (forRender) {
          const [r0, ...rest] = g.runs;
          rest.forEach((r) => r.parentNode && r.parentNode.removeChild(r));
          arr(r0.childNodes)
            .filter((c) => c.nodeName !== 'w:rPr')
            .forEach((c) => r0.removeChild(c));
          const t = doc.createElementNS(W, 'w:t');
          t.textContent = on ? CHECKED : UNCHECKED;
          r0.appendChild(t);
        } else {
          const cb = first(g.ff, 'w:checkBox');
          setBoolChild(cb, 'w:checked', on);
        }
        return;
      }
      if (g.kind === 'select') {
        const idx = g.options.indexOf(String(v));
        const dd = first(g.ff, 'w:ddList');
        if (dd && idx >= 0) {
          for (const c of kids(dd, 'w:result')) dd.removeChild(c);
          const res = doc.createElementNS(W, 'w:result');
          res.setAttribute('w:val', String(idx));
          dd.insertBefore(res, dd.firstChild);
        }
      }
      setRunsText(g.resultRuns, String(v), doc);
      return;
    }
    if (g.source === 'sdt') {
      for (const c of kids(g.pr, 'w:showingPlcHdr')) g.pr.removeChild(c);
      desc(g.content, 'w:rStyle').forEach((rs) => {
        if (val(rs) === 'PlaceholderText' && rs.parentNode) rs.parentNode.removeChild(rs);
      });
      const runs = desc(g.content, 'w:r');
      if (g.kind === 'check') {
        const on = v === true || v === 'true';
        const c14 = first(g.pr, 'w14:checked');
        if (c14) c14.setAttribute('w14:val', on ? '1' : '0');
        setRunsText(runs, on ? CHECKED : UNCHECKED, doc);
        return;
      }
      if (!runs.length) {
        const holder = kids(g.content, 'w:p')[0] || g.content;
        const r = doc.createElementNS(W, 'w:r');
        holder.appendChild(r);
        runs.push(r);
      }
      setRunsText(runs, String(v), doc);
    }
  }
  // after writing a value into the first segment, restore the text that followed the gap
  function setTextTail(t, keepR) {
    if (!keepR) return;
    const last = arr(t.parentNode.childNodes)
      .filter((c) => c.nodeName === 'w:t')
      .pop();
    last.textContent += keepR;
  }

  // ---- public API --------------------------------------------------------
  const publicGap = (g) => ({
    id: g.id,
    source: g.source,
    kind: g.kind,
    label: g.label,
    hint: g.hint,
    options: g.options,
    len: g.end !== undefined ? g.end - g.start : 0
  });
  function parse(xml) {
    const dom = new root.DOMParser().parseFromString(xml, 'application/xml');
    if (dom.getElementsByTagName('parsererror').length) throw new Error('Invalid Word document');
    return dom;
  }
  async function load(buffer, JSZip, opts = {}) {
    const zip = await JSZip.loadAsync(buffer);
    const file = zip.file('word/document.xml');
    if (!file) throw new Error('Not a Word document');
    const xml = await file.async('string');
    const gaps = detect(parse(xml), opts).map(publicGap);
    return { zip, xml, gaps, opts };
  }
  // values: { gapId: string | boolean }. Empty / missing values leave the gap untouched.
  async function build(docObj, values, { forRender = false } = {}) {
    const dom = parse(docObj.xml);
    const gaps = detect(dom, docObj.opts);
    // right-to-left so edits never shift the offsets of gaps that are still to be applied
    for (const g of gaps.slice().reverse()) {
      const v = values[g.id];
      if (v === undefined || v === '' || v === null) {
        if (forRender && g.kind === 'check') applyGap(g, false, true, dom);
        continue;
      }
      applyGap(g, v, forRender, dom);
    }
    const xml = new root.XMLSerializer().serializeToString(dom);
    docObj.zip.file('word/document.xml', xml);
    const out = await docObj.zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    docObj.zip.file('word/document.xml', docObj.xml); // keep the pristine source for the next build
    return out;
  }
  const api = { load, build, detect, parse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PRDocx = api;
})(typeof self !== 'undefined' ? self : globalThis);
