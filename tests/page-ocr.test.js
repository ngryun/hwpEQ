const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../js/page-ocr.js'), 'utf8');
const { bands, parse, combine } = vm.runInNewContext(script + '\npageOcrLayout', { window: {} });

test('projection groups a stacked fraction, isolates the second column and excludes horizontal rules', () => {
  const frame = { width: 200, height: 160, data: new Uint8ClampedArray(200 * 160 * 4).fill(255) };
  function ink(x, y, w, h) {
    for (let j = y; j < y + h; j++) {
      frame.data.fill(0, 4 * (200 * j + x), 4 * (200 * j + x + w));
    }
  }
  ink(0, 2, 200, 2);
  ink(10, 10, 60, 16);
  ink(40, 45, 16, 14);
  ink(34, 64, 28, 2);
  ink(40, 71, 16, 14);
  ink(130, 32, 45, 11);
  const left = bands(frame, 0, 100);
  assert.equal(left.length, 2);
  assert.equal(left[1].y0, 45);
  assert.equal(left[1].y1, 85);
  assert.equal(bands(frame, 100, 200)[0].x0, 130);
  const rows = combine(left, []);
  assert.equal(rows[1].regions.length, 1);
  assert.equal(rows[1].low, true);
});

function line(text, words, offset = 0) {
  const tsv = ['4\t1\t1\t1\t1\t0\t0\t10\t300\t15\t-1\t'];
  words.forEach(([word, x, w], i) =>
    tsv.push([5, 1, 1, 1, 1, i, x, 10, w, 15, 95, word].join('\t')));
  return parse(tsv.join('\n'), text, offset);
}

test('inline equations retain question numbering, surrounding Korean and second-column offsets', () => {
  const text = '2. 식 x2 + 3 = 7 의 해';
  const lines = line(text, [['2.', 0, 10], ['식', 15, 14], ['x2', 40, 21], ['+', 66, 7],
    ['3', 80, 10], ['=', 98, 7], ['7', 113, 10], ['의', 134, 15], ['해', 157, 15]], 200);
  const [row] = combine([], lines);
  assert.equal(row.original, text);
  assert.equal(row.regions.length, 1);
  const { start, end, x0, x1 } = row.regions[0];
  assert.equal(text.slice(start, end), 'x2 + 3 = 7');
  assert.ok(x0 >= 229 && x0 <= 240 && x1 >= 323 && x1 <= 334);
});

test('ambiguous choice labels need review and the raw reading remains recoverable', () => {
  const raw = '®2    @3    34    @5    ®6';
  const [row] = combine([], line(raw, raw.split(/\s+/).map((t, i) => [t, 40 * i, 18])));
  assert.equal(row.text, '① 2   ② 3   ③ 4   ④ 5   ⑤ 6');
  assert.equal(row.original, raw);
  assert.equal(row.low, true);
  assert.equal(row.regions.length, 0);
});

test('two prose rows cannot become one large formula when a vertical margin line spans them', () => {
  const lines = [...line('첫 번째 문장', [['첫 번째 문장', 5, 80]]),
    ...line('두 번째 문장', [['두 번째 문장', 5, 80]])];
  lines[1].y0 += 30;
  lines[1].y1 += 30;
  const rows = combine([{ x0: 0, x1: 80, y0: 0, y1: 90 }], lines);
  assert.equal(rows.every(row => !row.regions.length), true);
});

test('the offline text engine ships a valid WASM module and both language files', () => {
  const { gunzipSync } = require('node:zlib');
  const assets = fs.readFileSync(path.join(__dirname, '../vendor/page-ocr/ocr-data.js'), 'utf8');
  const { core, wasm, kor, eng } = vm.runInNewContext(assets, { window: {} });
  const unpack = file => gunzipSync(Buffer.from(file, 'base64'));
  assert.match(core, /TesseractCore/);
  assert.equal(WebAssembly.validate(unpack(wasm)), true);
  for (const locale of [kor, eng]) assert.ok(unpack(locale).length > 100000);
});
