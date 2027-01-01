const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/page-choices.js'), 'utf8');
const { detect } = vm.runInNewContext(source + '\npageChoices');

// Original pixel fixtures let us test the geometry without bundling exam papers.
function paper(width = 640, height = 240) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  function rect(x, y, w, h, value = 0) {
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) {
        const i = (row * width + col) * 4;
        data[i] = data[i + 1] = data[i + 2] = value;
      }
    }
  }
  function label(x, y, empty = false) {
    for (let j = 0; j < 20; j++) {
      for (let i = 0; i < 20; i++) {
        const radius = Math.hypot(i - 9.5, j - 9.5);
        if (radius > 8.5 && radius < 10) rect(x + i, y + j, 1, 1, 194);
      }
    }
    if (!empty) rect(x + 9, y + 4, 2, 12);
  }
  return { frame: {width, height, data}, rect, label };
}

test('five faint markers in a sloped row keep the adjacent prompt out of each answer', () => {
  const { frame, rect, label } = paper();
  for (let i = 0; i < 5; i++) {
    const x = 10 + 105 * i, y = 40 + 2 * i;
    rect(x, y - 20, 70, 10);
    label(x, y);
    rect(x + 27, y + 3, 15, 14);
  }
  // A red tint can erase the entire outline in a single color channel.
  for (let p = 0; p < frame.data.length; p += 4) frame.data[p] = 255;
  const groups = detect(frame);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].map(e => e.label).join(''), '①②③④⑤');
  groups[0].forEach(({ marker, box }) => {
    assert.equal(box.x0, marker.x1 + 7);
    assert.equal(box.x1 - box.x0, 15);
    assert.equal(box.y0, marker.y0 + 3);
    assert.equal(box.y1 - box.y0, 14);
  });
});

test('3 + 2 choices include fraction bars and stacked digits in the selected column only', () => {
  const { frame, rect, label } = paper(760);
  for (const offset of [0, 380]) {
    for (let i = 0; i < 5; i++) {
      const x = 10 + offset + 115 * (i % 3), y = i < 3 ? 40 : 100;
      label(x, y);
      rect(x + 35, y - 10, i ? 8 : 1, 16);
      rect(x + 30, y + 10, 18, 1);
      rect(x + 35, y + 14, 8, 16);
    }
  }
  const [right] = detect(frame, 380);
  assert.equal(right.length, 5);
  assert.equal(right[3].marker.x0, 390);
  assert.equal(right[3].box.y1, 130);
  assert.equal(right[0].box.y0, 30);
  assert.equal(right[0].box.x0, 420);
  assert.equal(detect(frame, 0, 380).length, 1);
});

test('a light shadow crossing the bottom row does not join a minus sign to the marker', () => {
  const { frame, rect, label } = paper();
  for (let i = 0; i < 5; i++) {
    const x = 15 + 160 * (i % 3), y = i < 3 ? 22 : 60;
    label(x, y);
    rect(x + 31, y + 9, 14, 1);
    rect(x + 47, y + 3, 16, 14);
  }
  rect(35, 81, 80, 10, 202);
  rect(108, 81, 4, 1);
  rect(189, 78, 5, 2, 210); // shadow touching the lower corner of ⑤
  const [items] = detect(frame);
  assert.equal(items[3].box.x0, 46);
  assert.equal(items[3].box.y1, 77);
  assert.equal(items[3].box.x1, 78);
});

test('only complete, distinct sets of Hangul initials receive a text override', () => {
  for (const kind of ['initials', 'number', 'duplicate']) {
    const { frame, rect, label } = paper();
    const answers = ['ㄱ', 'ㄴ', 'ㄴㄷ', 'ㄱㄹ', 'ㄱㄴㄷ'];
    if (kind === 'number') answers[0] = '1';
    if (kind === 'duplicate') answers[0] = 'ㄴ';
    answers.forEach((answer, i) => {
      const x = 15 + 180 * (i % 3), y = i < 3 ? 20 : 60;
      label(x, y);
      for (const [index, letter] of [...answer].entries()) {
        const left = x + 30 + index * 28;
        if (index) rect(left - 13, y + 15, 2, 4);
        if (letter === '1') { rect(left, y + 4, 4, 12); continue; }
        if (letter !== 'ㄴ') rect(left, y + 4, 12, 2);
        if (letter !== 'ㄱ') rect(left, y + 14, 12, 2);
        if (letter === 'ㄱ') rect(left + 10, y + 4, 2, 12);
        if (letter === 'ㄴ' || letter === 'ㄷ') rect(left, y + 4, 2, 12);
        if (letter === 'ㄹ') {
          rect(left + 10, y + 4, 2, 6);
          rect(left, y + 9, 12, 2);
          rect(left, y + 10, 2, 6);
        }
      }
    });
    const [items] = detect(frame);
    if (kind === 'initials') {
      assert.deepEqual(Array.from(items, e => e.jamo), ['ㄱ', 'ㄴ', 'ㄴ, ㄷ', 'ㄱ, ㄹ', 'ㄱ, ㄴ, ㄷ']);
    } else {
      assert.ok(items.every(e => !e.jamo));
    }
  }
});

test('2 + 2 + 1 answers preserve the full width of widely spaced matrices', () => {
  const { frame, rect, label } = paper();
  for (let i = 0; i < 5; i++) {
    const x = i % 2 ? 235 : 50, y = 30 + Math.floor(i / 2) * 60;
    label(x, y);
    rect(x + 30, y - 10, 2, 40);
    rect(x + 48, y - 5, 9, 30);
    rect(x + 86, y - 5, 9, 30);
    rect(x + 110, y - 10, 2, 40);
  }
  const [choices] = detect(frame);
  assert.equal(choices.length, 5);
  assert.equal(choices.every(e => e.box.x1 - e.box.x0 === 82 && !e.diagram), true);
});

test('number line choices are distinguished from math and include labels below each line', () => {
  const { frame, rect, label } = paper(550, 360);
  for (let i = 0; i < 5; i++) {
    const x = i % 2 ? 280 : 40, y = 5 + Math.floor(i / 2) * 110;
    label(x, y);
    rect(x + 45, y + 33, 65, 1);
    rect(x + 45, y + 59, 122, 1);
    rect(x + 76, y + 64, 7, 11);
  }
  const [choices] = detect(frame);
  assert.equal(choices.length, 5);
  assert.equal(choices.every(e => e.diagram && e.box.y1 === e.marker.y0 + 75), true);
});

test('a vertical list with wrapped text preserves hanging indents through to the last line', () => {
  const { frame, rect, label } = paper(450, 360);
  for (const y of [20, 53, 86, 152, 218]) {
    label(20, y);
    rect(50, y + 1, 315, 16);
    if (y >= 86) rect(50, y + 34, 195, 16);
  }
  const [choices] = detect(frame);
  assert.equal(choices.every(e => e.prose), true);
  assert.equal(choices[2].box.y1, 136);
  assert.equal(choices[4].box.y1, 268);
});

test('incomplete sets, blank circles, empty answers and irregular spacing never synthesize a list', () => {
  for (const kind of ['missing', 'hollow', 'blank', 'irregular']) {
    const { frame, rect, label } = paper();
    for (let i = 0; i < 5; i++) {
      const x = 10 + 102 * i + (kind === 'irregular' && i === 2 ? 32 : 0);
      if (kind !== 'missing' || i !== 4) label(x, 40, kind === 'hollow');
      if (kind !== 'blank' || i !== 4) rect(x + 31, 43, 13, 15);
    }
    assert.equal(detect(frame).length, 0, kind);
  }
});
