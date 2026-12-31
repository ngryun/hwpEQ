const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../js/ocr-layout.js"), "utf8");
const detect = vm.runInNewContext(source + "\ndetectMatrixLayout");

// Draw an isolated 96 x 60 formula within a larger image, as after cropping.
function raster(dark = false) {
  const width = 104, height = 66;
  const box = { left: 4, top: 3, width: 96, height: 60, dark };
  const pixels = new Uint8ClampedArray(width * height * 4).fill(dark ? 0 : 255);
  function rect(x, y, w, h, shade = dark ? 255 : 0) {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const offset = ((box.top + y + j) * width + box.left + x + i) * 4;
        pixels.fill(shade, offset, offset + 3);
        pixels[offset + 3] = 255;
      }
    }
  }
  function brackets() {
    for (const x of [0, 94]) rect(x, 0, 2, 60);
    for (const x of [0, 90]) for (const y of [0, 58]) rect(x, y, 6, 2);
  }
  return { rect, brackets, read: () => structuredClone(detect(pixels, width, height, box)) };
}

test("recovers double bars, alignment and source coordinates on light and dark backgrounds", () => {
  for (const dark of [true, false]) {
    const { rect, read } = raster(dark);
    for (const x of [0, 95]) rect(x, 0, 1, 60);
    for (const x of [4, 91]) rect(x, 0, 1, 60, dark ? 90 : 165);
    for (const [i, w] of [6, 12, 8].entries()) {
      for (const x of [12, 48 - w / 2, 82 - w]) rect(x, i * 20 + 4, w, 12);
    }
    assert.deepEqual(read(), {
      rows: 3, cols: 3, align: "lcr", left: "\\|", right: "\\|",
      rowBands: [[7, 19], [27, 39], [47, 59]],
      colBands: [[16, 28], [46, 58], [74, 86]]
    });
  }
});

test("a fraction occupies one row, and a bracketed fraction alone is not a matrix", () => {
  const { rect, brackets, read } = raster();
  brackets();
  for (const x of [18, 66]) {
    rect(x, 4, 12, 8);
    rect(x - 2, 14, 16, 1);
    rect(x, 17, 12, 8);
  }
  assert.equal(read(), null);
  for (const x of [18, 66]) rect(x, 36, 12, 18);
  const result = read();
  assert.deepEqual(result.rowBands, [[7, 28], [39, 57]]);
  assert.deepEqual([result.left, result.right, result.align], ["[", "]", "cc"]);
});

test("a one-sided brace separates conditions at a wide gutter, keeping operators inside cells", () => {
  const { rect, read } = raster();
  for (let y = 0; y < 60; y++) {
    const x = y < 3 || y >= 57 ? 4 : Math.abs(y - 29) < 3 ? 0 : 2;
    rect(x, y, 2, 1);
  }
  for (const y of [5, 35]) {
    rect(16, y, y === 5 ? 20 : 8, 18);
    for (const x of [56, 70, 87]) rect(x, y, 9, 18);
  }
  const result = read();
  assert.deepEqual([result.rows, result.cols, result.align, result.left, result.right],
    [2, 2, "lc", "\\{", "."]);
});

test("a wider interval in the last row does not split a column vector", () => {
  const { rect, brackets, read } = raster();
  brackets();
  for (const y of [4, 24]) rect(44, y, 8, 12);
  for (const x of [14, 44, 74]) rect(x, 44, 8, 12);
  const result = read();
  assert.deepEqual([result.rows, result.cols, result.align], [3, 1, "c"]);
});

test("an augmented matrix rule separates two columns without joining the rows", () => {
  const { rect, brackets, read } = raster();
  brackets();
  rect(62, 0, 1, 60);
  for (const x of [14, 39, 73]) for (const y of [4, 24, 44]) rect(x, y, 9, 12);
  const layout = read();
  assert.deepEqual([layout.rows, layout.cols, layout.separator], [3, 3, 2]);
});

test("narrow cells with one stable edge keep the column alignment", () => {
  const { rect, brackets, read } = raster();
  brackets();
  for (const [i, size] of [14, 17].entries()) {
    rect(15, 5 + i * 30, size, 20);
    rect(80 - size, 5 + i * 30, size, 20);
  }
  assert.equal(read().align, "lr");
});

test("partially covered pixels distinguish right-aligned italics from centered ones", () => {
  // Both columns have the same glyph widths. The wider glyph extends 1.4 px
  // farther right in column two, which rounds to two pixels in a binary mask.
  for (const dark of [false, true]) {
    const { rect, brackets, read } = raster(dark);
    brackets();
    const shade = coverage => dark ? coverage : 255 - coverage;
    for (const [x, shift] of [[18, 2], [63, 4]]) {
      rect(x, 5, 15, 20);
      rect(x + 15, 5, 1, 20, shade(42));
      rect(x - shift, 35, 20, 20);
      rect(x - shift + 20, 35, 1, 20, shade(144));
    }
    const layout = read();
    assert.equal(layout.align, "cr");
    assert.equal(layout.uncertainColumns, undefined);
  }
});

test("a one-sided brace can have a column touching the crop's right edge", () => {
  const { rect, read } = raster();
  for (let y = 0; y < 60; y++) {
    const x = y < 3 || y >= 57 ? 4 : Math.abs(y - 29) < 3 ? 0 : 2;
    rect(x, y, 2, 1);
  }
  rect(76, 5, 20, 18);
  rect(84, 35, 12, 18);
  assert.equal(read().align, "r");
});

test("faint bracket caps aligned with the outer digits do not swallow the first and last columns", () => {
  const { rect, brackets, read } = raster();
  brackets();
  for (const x of [5, 90]) for (const y of [0, 58]) rect(x, y, 1, 2, 105);
  for (const x of [6, 32, 56, 82]) {
    for (const y of [4, 24, 44]) rect(x, y, 8, 12);
  }
  const result = read();
  assert.deepEqual([result.rows, result.cols, result.align], [3, 4, "cccc"]);
});

test("ignores inline equations and adjacent matrices", () => {
  const { rect, read } = raster();
  rect(0, 25, 8, 8);
  for (const x of [12, 95]) rect(x, 0, 1, 60);
  for (const x of [24, 72]) for (const y of [5, 35]) rect(x, y, 12, 18);
  assert.equal(read(), null);
  const pair = raster();
  for (const x of [0, 40, 55, 95]) pair.rect(x, 0, 1, 60);
  for (const x of [15, 70]) for (const y of [5, 35]) pair.rect(x, y, 10, 18);
  assert.equal(pair.read(), null);
});
