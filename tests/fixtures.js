// Builds small but realistic .docx forms for tests (no binary files committed).
const JSZip = require('jszip');
const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"';
const r = (t, extra = '') => `<w:r>${extra}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const p = (...runs) => `<w:p>${runs.join('')}</w:p>`;
const cell = (...ps) => `<w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>${ps.join('')}</w:tc>`;
const row = (...cells) => `<w:tr>${cells.join('')}</w:tr>`;

const legacyText = (name, result = '          ') =>
  `<w:r><w:fldChar w:fldCharType="begin"><w:ffData><w:name w:val="${name}"/><w:enabled/><w:textInput/></w:ffData></w:fldChar></w:r>` +
  `<w:r><w:instrText xml:space="preserve"> FORMTEXT </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>` +
  `<w:r><w:t xml:space="preserve">${result}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
const legacyCheck = (name) =>
  `<w:r><w:fldChar w:fldCharType="begin"><w:ffData><w:name w:val="${name}"/><w:enabled/><w:checkBox><w:sizeAuto/><w:default w:val="0"/></w:checkBox></w:ffData></w:fldChar></w:r>` +
  `<w:r><w:instrText xml:space="preserve"> FORMCHECKBOX </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
const legacyDrop = (name, entries) =>
  `<w:r><w:fldChar w:fldCharType="begin"><w:ffData><w:name w:val="${name}"/><w:enabled/><w:ddList><w:result w:val="0"/>${entries.map((e) => `<w:listEntry w:val="${e}"/>`).join('')}</w:ddList></w:ffData></w:fldChar></w:r>` +
  `<w:r><w:instrText xml:space="preserve"> FORMDROPDOWN </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${entries[0]}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;

const sdtText = (alias) =>
  `<w:sdt><w:sdtPr><w:alias w:val="${alias}"/><w:showingPlcHdr/></w:sdtPr><w:sdtContent><w:r><w:rPr><w:rStyle w:val="PlaceholderText"/></w:rPr><w:t>Klicken Sie hier</w:t></w:r></w:sdtContent></w:sdt>`;
const sdtCheck = (alias) =>
  `<w:sdt><w:sdtPr><w:alias w:val="${alias}"/><w14:checkbox><w14:checked w14:val="0"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:t>☐</w:t></w:r></w:sdtContent></w:sdt>`;
const sdtDrop = (alias, items) =>
  `<w:sdt><w:sdtPr><w:alias w:val="${alias}"/><w:dropDownList>${items.map((i) => `<w:listItem w:displayText="${i}" w:value="${i}"/>`).join('')}</w:dropDownList></w:sdtPr><w:sdtContent><w:r><w:t>${items[0]}</w:t></w:r></w:sdtContent></w:sdt>`;

async function docx(body) {
  const z = new JSZip();
  z.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  z.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  z.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`
  );
  return z.generateAsync({ type: 'nodebuffer' });
}

// 1. classic paper-style form: dotted lines in paragraphs, a table and a line split over several runs
const dotsForm = () =>
  docx(
    p(r('PERSONALIEN', '<w:rPr><w:b/></w:rPr>')) +
      p(r('Name: ............................ Vorname: ............................')) +
      p(r('Geburtsdatum: '), r('.........'), r('.......'), r(' in .....................')) +
      `<w:tbl>${row(cell(p(r('Wohnort'))), cell(p(r('..............................'))))}${row(cell(p(r('Telefon'))), cell(p(r('................'))))}</w:tbl>` +
      p(r('Datum: ................  Uhrzeit: ........'))
  );
// 2. Word legacy form fields (text, checkbox, dropdown)
const fieldForm = () =>
  docx(
    p(r('Name: '), legacyText('Text1')) +
      p(r('Geschlecht: '), legacyDrop('Dropdown1', ['männlich', 'weiblich', 'divers'])) +
      p(legacyCheck('Check1'), r(' Rechtsbelehrung erfolgt'))
  );
// 3. content controls
const sdtForm = () =>
  docx(
    p(r('Ort: '), sdtText('Tatort')) +
      p(sdtCheck('Anzeige erstattet'), r(' Anzeige erstattet')) +
      p(r('Status: '), sdtDrop('Status', ['offen', 'erledigt']))
  );
module.exports = { docx, dotsForm, fieldForm, sdtForm };
