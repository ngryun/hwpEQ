const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = ['page-ocr', 'page-layout', 'page-models']
  .map(name => fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const { examLayout, createPageModels } = vm.runInNewContext(
  script + '\n({ examLayout, createPageModels })', { window: {}, TextDecoder });

function paper() {
  const width = 400, height = 240;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  function ink(x0, y0, w, h) {
    for (let y = y0; y < y0 + h; y++) {
      const start = 4 * (width * y + x0);
      data.fill(0, start, start + 4 * w);
    }
    return { x0, y0, x1: x0 + w, y1: y0 + h };
  }
  return { frame: { width, height, data }, ink };
}

test('off-center page rule divides columns without erasing pixels from the photo', () => {
  const { frame, ink } = paper();
  ink(50, 30, 32, 14);
  ink(260, 80, 32, 14);
  assert.equal(examLayout.divider(frame), 0);
  ink(219, 6, 2, 226);
  ink(45, 120, 140, 2);
  const cut = examLayout.divider(frame);
  assert.ok(Math.abs(cut - 219) <= 3);
  const mask = examLayout.pageMask(frame, [0, cut]);
  assert.equal(frame.data[4 * (120 * frame.width + 219)], 0);
  const left = examLayout.plan(mask, 0, cut, [], []);
  const right = examLayout.plan(mask, cut, frame.width, [], []);
  assert.equal(left.length, 1);
  assert.equal(right.length, 1);
  assert.equal(left[0].box.x0, 50);
  assert.equal(right[0].box.x0, 260);
});

test('choice groups replace their ordinary text and formula rows only once', () => {
  const { frame, ink } = paper();
  ink(40, 20, 36, 16);
  const equation = ink(83, 20, 30, 16);
  const choices = Array.from('①②③④⑤', (label, i) => ({
    label, marker: ink(40 + i * 60, 60, 13, 13), box: ink(58 + i * 60, 60, 22, 13)
  }));
  ink(40, 100, 24, 16);
  const detections = [equation, ...choices.map(c => c.box)].map(b => ({ ...b, score: .95 }));
  const rows = examLayout.plan(frame, 0, frame.width, detections, [choices]);
  assert.equal(rows.length, 3);
  assert.deepEqual(Array.from(rows[0].parts, p => p.math), [false, true]);
  assert.equal(rows[1].items, choices);
  assert.equal(rows[2].box.y0, 100);
});

test('confident Korean particles separate adjacent formulas, uncertain ones stay for recognition', () => {
  const { frame, ink } = paper();
  const box = { x0: 40, x1: 94, y0: 20, y1: 36 };
  const row = { box, parts: [{ box, math: true }] };
  for (const x of [40, 59, 78]) ink(x, 20, 16, 16);
  const letters = Array.from('2의x', (text, i) => ({ text, x: 48 + i * 19, score: .97 }));
  const parts = examLayout.refine(frame, row, letters);
  assert.deepEqual(Array.from(parts, p => [p.math, p.box.x0, p.box.x1]),
    [[true, 40, 56], [false, 59, 75], [true, 78, 94]]);
  letters[1].score = .25;
  assert.equal(examLayout.refine(frame, row, letters).length, 1);
});

test('inline symbols become editable math while words and choice labels stay as text', () => {
  assert.equal(examLayout.prose('① 점 x와 θ를 표시하시오.'), '① 점 $x$와 $\\theta$를 표시하시오.');
  assert.equal(examLayout.prose('△ABC의 넓이'), '$\\triangle ABC$의 넓이');
  assert.equal(examLayout.prose('sin과 cos'), 'sin과 cos');
});

test('space recovery uses printed gaps and aligns uncertain Hangul with the same neighbors', () => {
  const { frame, ink } = paper();
  const box = { x0: 43, x1: 146, y0: 40, y1: 56 };
  const letters = Array.from('두도형으값', (text, i) => {
    const x = [51, 75, 93, 111, 138][i];
    ink(x - 7, 40, 14, 16);
    return { x, text, score: i === 3 ? .45 : .97 };
  });
  const context = letters.map((c, i) => i === 3 ? { ...c, text: '의', score: .95 } : c);
  assert.equal(examLayout.spaced(frame, box, { letters }, context), '두 도형의 값');
  assert.equal(examLayout.spaced(frame, box, { letters }, context.slice(1)), '두 도형으 값');
  letters[3].score = .99;
  assert.equal(examLayout.spaced(frame, box, { letters }, context), '두 도형으 값');
});

test('a narrow inline fraction keeps both limits even when light ink joins prose lines', () => {
  const { frame, ink } = paper();
  ink(50, 10, 80, 14);
  ink(50, 52, 80, 14);
  ink(50, 95, 80, 14);
  ink(200, 10, 3, 99);
  ink(157, 36, 7, 7);
  ink(151, 58, 19, 2);
  ink(157, 74, 7, 7);
  const fraction = { x0: 150, x1: 171, y0: 35, y1: 82, score: .93 };
  const rows = examLayout.plan(frame, 0, frame.width, [fraction], []);
  assert.equal(rows.length, 3);
  const parts = examLayout.refine(frame, rows[1], []);
  const math = parts.find(p => p.math);
  assert.equal(math.box.y0, 36);
  assert.equal(math.box.y1, 81);
  assert.equal(parts[0].box.y0, 52);
});

test('a separate minus can be verified without treating a plus or a fraction bar as a sign', () => {
  const { frame, ink } = paper();
  const box = { x0: 25, x1: 53, y0: 24, y1: 38 };
  const digit = ink(45, 24, 8, 14);
  ink(25, 30, 14, 2);
  assert.deepEqual({ ...examLayout.afterMinus(frame, box) }, digit);
  ink(31, 25, 2, 12);
  assert.equal(examLayout.afterMinus(frame, box), undefined);
  ink(80, 30, 27, 2);
  ink(89, 24, 6, 5);
  ink(89, 33, 6, 5);
  assert.equal(examLayout.afterMinus(frame, { ...box, x0: 80, x1: 107 }), undefined);
});

// Exercise the worker decoders without downloading models or starting a browser.
function reader(output) {
  const ort = {
    InferenceSession: {
      create: async () => ({ outputNames: ['output0'], run: async () => ({ output0: output }) })
    },
    Tensor: class {}
  };
  const alphabet = new TextEncoder().encode("  character_dict:\n  - 가\n  - '1'\n");
  return createPageModels(ort, async () => [new ArrayBuffer(0), alphabet]);
}

test('CTC merges consecutive predictions but keeps repeated digits separated by a blank', async () => {
  const ids = [1, 1, 3, 2, 0, 2, 2, 0];
  const data = new Float32Array(ids.length * 4);
  ids.forEach((id, i) => { data[i * 4 + id] = .875; });
  const read = reader({ dims: [1, ids.length, 4], data });
  const crop = { page: 'kor', pixels: new Uint8Array(48 * 32), width: 32 };
  const chars = await read(crop);
  assert.equal(chars.map(c => c.text).join(''), '가 11');
  assert.deepEqual(Array.from(chars, c => c.x), [.5 / 8, 2.5 / 8, 3.5 / 8, 5.5 / 8]);
  assert.ok(chars.every(c => c.score === .875));
  await assert.rejects(reader({ dims: [1, ids.length, 5], data })(crop), /character set/);
});

test('overlapping math detections keep the stronger box and preserve a separate formula', async () => {
  const read = reader({ dims: [1, 6, 4], data: [
    20, 21, 50, 70,  // center x
    15, 15, 15, 15,  // center y
    16, 16, 20, 10,
    12, 12, 14, 10,
    .6, 0, .7, .1,
    0, .9, 0, 0
  ] });
  const boxes = await read({ page: 'detect', pixels: new Uint8Array(96 * 32), width: 96, height: 32 });
  assert.deepEqual(Array.from(boxes, b => [b.x0, b.y0, b.x1, b.y1]), [[13, 9, 29, 21], [40, 8, 60, 22]]);
});
