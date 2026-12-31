const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const katex = require("../vendor/katex/katex.min.js");
const { recognizePreparedFormula, convertLatexToHwp } = require("./load-converter");

const source = fs.readFileSync(path.join(__dirname, "../js/ocr-photo.js"), "utf8");
const { formulaPaper, flattenFormulaPaper, formulaSkew, photoColumnGap } = vm.runInNewContext(
  source + "\n({ formulaPaper, flattenFormulaPaper, formulaSkew, photoColumnGap })"
);

function frame(width, height, pixel) {
  const data = new Uint8ClampedArray(4 * width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = pixel(x, y);
      data[i + 3] = 255;
    }
  }
  return { data, width, height };
}

test("flat backgrounds bypass photo cleanup, with an explicit option for scanned handwriting", () => {
  for (const paper of [0, 235, 255]) {
    const { data } = frame(120, 48, (x, y) => (x > 30 && x < 80 && y === 22) ? 255 - paper : paper);
    assert.equal(formulaPaper(data, 120, 48), null);
    const forced = formulaPaper(data, 120, 48, true);
    assert.ok(forced[22 * 120 + 40] < forced[0]);
  }
});

test("local illumination correction keeps pencil, a minus and a decimal point across a shadow", () => {
  const w = 360, h = 100;
  const { data } = frame(w, h, (x, y) => {
    const paper = 100 + x / 3;
    if (y === 8 || y === 80) return paper - 5;
    if (x === 8 && y === 12) return 0;
    if ((y >= 48 && y <= 50 && x >= 20 && x < 100) ||
        (y >= 22 && y <= 70 && x >= 136 && x < 139) ||
        (y >= 68 && y <= 70 && x >= 290 && x <= 292)) return paper * .72;
    return paper;
  });
  const before = data.slice();
  const clean = flattenFormulaPaper(formulaPaper(data, w, h), w, h);
  for (const [x, y] of [[20, 48], [80, 49], [137, 31], [291, 69]]) assert.ok(clean[y * w + x] > 200);
  for (const [x, y] of [[18, 8], [80, 80], [8, 12], [14, 90]]) assert.equal(clean[y * w + x], 0);
  assert.deepEqual(data, before);
  const blank = frame(w, h, x => 120 + x / 4);
  assert.equal(flattenFormulaPaper(formulaPaper(blank.data, w, h), w, h), null);
});

test("deskew handles both signs of tilt and leaves level ink alone", () => {
  for (const angle of [-10, 0, 7.5]) {
    const ink = new Uint8Array(400 * 140);
    for (let x = 30; x < 370; x++) {
      const y = Math.round(70 + (x - 200) * Math.tan(angle * Math.PI / 180));
      ink.fill(255, y * 400 + x, y * 400 + x + 2);
    }
    assert.ok(Math.abs(formulaSkew(ink, 400, 140) - angle) <= .5);
  }
});

test("an extra matrix gutter requires separated rows and a mark in every cell", () => {
  const gap = (bottom, bridge) => {
    const input = frame(140, 120, (x, y) => {
      if (x === 12 || x === 125) return 0;
      if (bridge && y === 29 && x >= 45 && x <= 80) return 0;
      if ((y > 20 && y < 50) || (y > 70 && y < 99)) {
        if (x >= 36 && x < 50) return 0;
        if (x >= 80 && x < 100 && (y < 50 || bottom)) return 0;
      }
      return 255;
    });
    return photoColumnGap(input, { left: 10, top: 10, width: 120, height: 100 }, 2);
  };
  assert.equal(gap(true, false), 65);
  assert.equal(gap(false, false), null);
  assert.equal(gap(true, true), null);
});

async function recognize(results, options = {}) {
  const calls = [];
  const prepared = {
    photo: true, pixels: "clean", original: () => ({ pixels: "raw" }), retry: () => "retry",
    handwriting: () => "pen", separatedColumns: () => null, roots: () => [], ...options
  };
  const result = await recognizePreparedFormula(prepared, new AbortController().signal, () => {}, async key => {
    calls.push(key);
    return results[key];
  }, katex);
  return { result, calls };
}

test("a confident photo takes one pass, and handwriting mode checks a distinct aspect ratio", async () => {
  const readings = { clean: { latex: "x^2" }, raw: { latex: "x^2" }, pen: { latex: "x^2" } };
  assert.deepEqual((await recognize(readings)).calls, ["clean"]);
  const { calls, result } = await recognize(readings, { forcePhoto: true });
  assert.deepEqual(calls, ["clean", "raw", "pen"]);
  assert.equal(result.alternative, undefined);
});

test("two uncertain resizes cannot outvote a substantially clearer subscript in the original", async () => {
  const clean = { latex: "a_{n}-1", loss: 1.5, worst: .6, tokenCount: 8 };
  const raw = { latex: "a_{n-1}", loss: .35, worst: .2, tokenCount: 8 };
  const { result } = await recognize({ clean, raw, retry: clean });
  assert.equal(result.latex, raw.latex);
  assert.equal(result.alternative.latex, clean.latex);
});

test("agreement after deskew outweighs a confident reading of the rotated original", async () => {
  const { result } = await recognize({
    clean: { latex: "1+1", loss: .9, worst: .6, tokenCount: 5 },
    raw: { latex: "7+7", loss: .01, worst: .01, tokenCount: 5 },
    retry: { latex: "1+1", loss: .35, worst: .2, tokenCount: 5 }
  }, { angle: 9 });
  assert.equal(result.latex, "1 + 1");
  assert.equal(result.alternative.latex, "7 + 7");
});

test("when two readings are invalid the last valid retry is used without an invalid alternative", async () => {
  const bad = { latex: "\\frac{" };
  const { result, calls } = await recognize({ clean: bad, raw: bad, retry: { latex: "z" } });
  assert.deepEqual(calls, ["clean", "raw", "retry"]);
  assert.equal(result.latex, "z");
  assert.equal(result.alternative, undefined);
});

test("wide gutter retry restores minus signs and column structure, rejecting a changed value or bracket", async () => {
  const clean = { latex: "\\begin{pmatrix}4-1\\\\5-8\\end{pmatrix}" };
  const retry = latex => recognize({ clean, separated: { latex } }, {
    separatedColumns: rows => rows === 2 ? "separated" : null
  });
  const matrix = "\\left(\\begin{matrix}4&-1\\\\5&8\\end{matrix}\\right)";
  const { result, calls } = await retry(matrix);
  assert.deepEqual(calls, ["clean", "separated"]);
  assert.equal(convertLatexToHwp(result.latex), "pmatrix{4 & -1 # 5 & 8}");
  assert.equal(result.alternative.latex, clean.latex);
  for (const changed of [matrix.replace("8", "9"), matrix.replace("(", "[").replace(")", "]")]) {
    assert.equal((await retry(changed)).result.latex, clean.latex);
  }
});
