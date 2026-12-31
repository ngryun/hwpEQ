const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const katex = require("../vendor/katex/katex.min.js");
const { recognizePreparedFormula, convertLatexToHwp } = require("./load-converter");

const source = fs.readFileSync(path.join(__dirname, "../js/ocr-roots.js"), "utf8");
const detect = vm.runInNewContext(source + "\nfindFormulaRoots");
const tex = String.raw;

test("only a separate glyph above the tip of a radical is a possible index", () => {
  for (const dark of [false, true]) {
    const w = 116, h = 50;
    const data = new Uint8ClampedArray(w * h * 4).fill(dark ? 0 : 255);
    const dot = (x, y) => data.fill(dark ? 255 : 0, (y*w+x)*4, (y*w+x)*4+3);
    for (const left of [4, 60]) {
      for (let y = 0; y <= 35; y++) dot(left + 20 - Math.floor(y*0.4), y + 5);
      for (let y = 0; y <= 15; y++) dot(left + Math.round(y*0.4), y + 25);
      for (let x = 20; x <= 50; x++) dot(x + left, 5);
    }
    for (let x = 9; x <= 14; x++) for (let y = 11; y <= 20; y++) dot(x, y);
    const boxes = detect(data, w, h, { left: 3, top: 3, width: 110, height: 42, dark });
    assert.deepEqual(structuredClone(boxes), [{ left: 9, top: 11, width: 6, height: 10 }, null]);
  }
});

function recognize(latex, roots) {
  const prepared = { pixels: { latex }, roots: () => roots, indexPixels: box => box, retry: () => ({ latex }) };
  return recognizePreparedFormula(prepared, new AbortController().signal, () => {}, async result => result, katex);
}

test("isolated indices restore mixed cube and fourth roots in the right order", async () => {
  const result = await recognize(tex`\root 3 \sqrt {1+x} + \of {1-x}`, [
    { latex: "3", loss: .04 }, { latex: "4", loss: .12 }
  ]);
  assert.equal(result.valid, true);
  assert.equal(result.latex, tex`\sqrt[3]{1 + x} + \sqrt[4]{1-x}`);
  assert.equal(convertLatexToHwp(result.latex), "root {3} of {1 + x} + root {4} of {1 - x}");
});

test("an uncertain, non-numeric or mismatched index never changes a square root", async () => {
  const latex = tex`\sqrt{x}`;
  for (const roots of [[{ latex: "3", loss: .8 }], [{ latex: "n", loss: 0 }], [{ latex: "3", loss: 0 }, null]]) {
    assert.equal((await recognize(latex, roots)).latex, latex);
  }
  const indexed = await recognize(tex`\sqrt[5]{x}+\sqrt{y}`, [{ latex: "3", loss: 0 }, null]);
  assert.equal(indexed.latex, tex`\sqrt[5]{x} + \sqrt{y}`);
  assert.equal((await recognize(tex`\root { 3 } \! \of {x}`, [])).latex, tex`\sqrt[3]{x}`);
});

test("an uncertain isolated index gets a second reading at a different width", async () => {
  const attempts = [];
  const prepared = {
    pixels: { latex: tex`\sqrt{x}` },
    roots: () => [{}],
    indexPixels(area, wide) {
      attempts.push(wide);
      return wide ? { latex: "4", loss: .1 } : { latex: "3", loss: .75 };
    }
  };
  const result = await recognizePreparedFormula(prepared, new AbortController().signal,
    () => {}, async value => value, katex);
  assert.deepEqual(attempts, [false, true]);
  assert.equal(result.latex, tex`\sqrt[4]{x}`);
});
