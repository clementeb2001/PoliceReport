'use strict';
// Word-Datei (.docx) aus reinem Text, ohne Vorlage. Braucht JSZip (vendor/jszip.min.js).
(function (root) {
  const esc = (s) =>
    s
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  function para(text, { bold = false, size = 22, color = '', after = 120, face = 'Arial', spacing = 1.5 } = {}) {
    const rpr =
      '<w:rFonts w:ascii="'+face+'" w:hAnsi="'+face+'" w:cs="'+face+'"/>' +
      (bold ? '<w:b/>' : '') +
      (color ? '<w:color w:val="' + color + '"/>' : '') +
      '<w:sz w:val="' +
      size +
      '"/>';
    return (
      '<w:p><w:pPr><w:spacing w:after="' +
      after +
      '" w:line="'+Math.round(spacing*240)+'" w:lineRule="auto"/></w:pPr>' +
      (text ? '<w:r><w:rPr>' + rpr + '</w:rPr><w:t xml:space="preserve">' + esc(text) + '</w:t></w:r>' : '') +
      '</w:p>'
    );
  }
  // lines: [[text, bold], …] Kopfzeilen; sign: Unterschriftszeile oder ''
  async function buildDocx(text, lines, sign, prefs = {}) {
    const face = ['Arial','Calibri','Verdana','Georgia','Courier New'].includes(prefs.face) ? prefs.face : 'Arial';
    const spacing = [1.25,1.5,1.77,2].includes(+prefs.spacing) ? +prefs.spacing : 1.5;
    const zip = new JSZip();
    let body = '';
    for (const [line, bold] of lines)
      body += bold ? para(line, { bold: true, size: 28 }) : para(line, { color: '555555', after: 240 });
    for (const line of text.split('\n')) body += para(line, { face, spacing, after: line ? 80 : 0 });
    if (sign) body += para('', {}) + para(sign, { color: '555555' });
    body +=
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    zip.file(
      '[Content_Types].xml',
      X +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
    );
    zip.file(
      '_rels/.rels',
      X +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
    );
    zip.file(
      'word/document.xml',
      X +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        body +
        '</w:body></w:document>'
    );
    return zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
  }
  const api = { buildDocx };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PRWord = api;
})(typeof self !== 'undefined' ? self : globalThis);
