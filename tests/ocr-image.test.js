const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../js/ocr-image.js"), "utf8");
const { formulaBounds, formulaPixels, prepareFormulaImage, improveFormulaContrast } = vm.runInNewContext(
  source + "\n({ formulaBounds, formulaPixels, prepareFormulaImage, improveFormulaContrast })"
);

function raster(lines, paper, ink) {
  const pixels = Array.from(lines.join(""), char => char === "#" ? ink : paper);
  const data = Uint8ClampedArray.from(pixels.flatMap(n => [n, n, n, 255]));
  return [data, lines[0].length, lines.length];
}

test("trims light and dark margins without losing strokes touching the edge", () => {
  const lines = [".......", "#####..", "....#..", "..###..", "......."];
  for (const [paper, ink] of [[251, 35], [22, 235]]) {
    const box = formulaBounds(...raster(lines, paper, ink));
    assert.deepEqual({ ...box }, { left: 0, top: 1, width: 5, height: 3, dark: paper < ink });
  }
});

test("blank images, small variations and isolated noise do not replace a draft", () => {
  const lines = [".....", "..#..", "....."];
  for (const [paper, ink] of [[255, 255], [0, 0], [248, 235], [255, 0]]) {
    assert.throws(() => formulaBounds(...raster(lines, paper, ink)), /수식이 보이지/);
  }
});

test("faint strokes participate in the crop on both light and dark backgrounds", () => {
  const lines = ["........", ".######.", "..#..#..", "........"];
  for (const [paper, ink] of [[246, 218], [20, 48]]) {
    const input = raster(lines, paper, ink);
    assert.throws(() => formulaBounds(...input), /수식이 보이지/);
    assert.equal(improveFormulaContrast(input[0]), true);
    assert.deepEqual({ ...formulaBounds(...input) }, {
      left: 1, top: 1, width: 6, height: 2, dark: paper < ink
    });
  }
  for (const [paper, ink] of [[255, 255], [254, 243], [255, 0]]) {
    const [pixels] = raster(lines, paper, ink);
    const original = pixels.slice();
    assert.equal(improveFormulaContrast(pixels), false);
    assert.deepEqual(pixels, original);
  }
});

test("normalizes RGB planes in order and reverses the polarity of dark images", () => {
  const rgba = Uint8ClampedArray.from([255, 0, 85, 255, 0, 255, 170, 255]);
  const expected = [1, -1, -1, 1, -1 / 3, 1 / 3];
  for (const dark of [false, true]) {
    const input = formulaPixels(rgba, dark);
    assert.deepEqual([...input], expected.map(n => Math.fround(dark ? -n : n)));
  }
});

test("invalid or oversized image dimensions fail before allocating any canvas", () => {
  for (const image of [null, {}, { naturalWidth: 100, naturalHeight: 0 }]) {
    assert.throws(() => prepareFormulaImage(image), /읽지 못했/);
  }
  for (const [naturalWidth, naturalHeight] of [[10000, 6000], [18000, 100]]) {
    assert.throws(() => prepareFormulaImage({ naturalWidth, naturalHeight }), /너무 큽니다/);
  }
});

const { cleanFormula, convertLatexToHwp } = require("./load-converter");

test("normalize the spaced operator names returned by Pix2Text before HWP conversion", () => {
  const text = "\\operatorname* { l i m } _ { x \\to 0 } \\frac { \\operatorname { s i n } x } { x }";
  assert.equal(convertLatexToHwp(cleanFormula(text)), "lim_{x -> 0} {sinx} over {x}");
  assert.equal(convertLatexToHwp(cleanFormula("a \\mathrm { s i n } x")), "a sinx");
  assert.equal(convertLatexToHwp(cleanFormula("\\int _ {1} ^ {2} x ^ {3} \\, d x")), "int_{1}^{2} x^{3} ` dx");
});

test("keep text spaces, command boundaries and rows in recognized LaTeX", () => {
  assert.equal(cleanFormula("\\text{if x is} \\alpha t"), "\\text{if x is}\\alpha t");
  assert.equal(cleanFormula("\\left[ \\begin{array} { c c } a & b \\\\ c & d \\end{array} \\right]"),
    "\\left[\\begin{array}{cc}a & b\\\\c & d\\end{array}\\right]");
});

test("handle limits and layout commands seen in screenshots of Hancom equations", () => {
  const limit = "\\underset { x \\to 0 } { \\operatorname* { l i m } } \\frac { \\sin x } { x }";
  assert.equal(convertLatexToHwp(cleanFormula(limit)), "lim_{x -> 0} {sinx} over {x}");
  assert.equal(cleanFormula("x \\medskip & x > 0"), "x & x>0");
  assert.equal(cleanFormula("\\left\\{a\\,b\\atop c\\,d\\right\\}"), "\\left\\{{a\\,b}\\atop{c\\,d}\\right\\}");
  assert.equal(cleanFormula("\\underset{x}{=}"), "\\underset{x}{=}");
});
