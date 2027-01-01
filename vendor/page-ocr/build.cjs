// Rebuild the file://-compatible, lazy-loaded text recognizer from npm tarballs.
const fs = require('node:fs');
const zlib = require('node:zlib');
const path = require('node:path');
const read = file => fs.readFileSync(file);
const core = 'tesseract.js-core-6.0.0/';
const data = {
  core: read(core + 'tesseract-core-lstm.js').toString('utf8'),
  wasm: zlib.gzipSync(read(core + 'tesseract-core-lstm.wasm'), { level: 9 }).toString('base64')
};
for (const lang of ['kor', 'eng']) {
  data[lang] = read('tesseract.js-data-' + lang + '-1.0.0/4.0.0_best_int/' + lang + '.traineddata.gz').toString('base64');
}
fs.copyFileSync(core + 'LICENSE', path.join(__dirname, 'LICENSE'));
fs.writeFileSync(path.join(__dirname, 'ocr-data.js'),
  '/*! Tesseract.js Core 6.0.0 + Korean/English traineddata | see LICENSE and README.md */\nwindow.pageOcrData=' +
  JSON.stringify(data).replaceAll('<', '\\u003c') + ';\n');
