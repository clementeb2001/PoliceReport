'use strict';
// File export helpers: local download and Word-compatible RTF encoding.
function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function rtf(text) {
  let escaped = '';
  for (const ch of text) {
    if (ch === '\n') escaped += '\\par\n';
    else if (ch === '\\' || ch === '{' || ch === '}') escaped += '\\' + ch;
    else if (ch.charCodeAt(0) > 127) {
      for (let i = 0; i < ch.length; i++) {
        let n = ch.charCodeAt(i);
        escaped += '\\u' + (n > 32767 ? n - 65536 : n) + '?';
      }
    } else escaped += ch;
  }
  return '{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Calibri;}}\\fs24 ' + escaped + '}';
}
