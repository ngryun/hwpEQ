const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const katex = require("../vendor/katex/katex.min.js");
const { recognizePreparedFormula } = require("./load-converter");

const source = fs.readFileSync(path.join(__dirname, "../js/ocr-handwriting.js"), "utf8");
const document = {
  createElement() {
    return { getContext: () => ({
      fillRect() {}, drawImage() {},
      getImageData: (_, __, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) })
    }) };
  }
};
const { handwritingBounds, handwritingPixels } = vm.runInNewContext(
  source + "\n({handwritingBounds, handwritingPixels})", { document }
);
function paper(width, height, value = 250) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(value) };
}

test("the pen model preserves paper tone, faint strokes and isolated high-contrast marks", () => {
  const image = paper(160, 64);
  assert.equal(handwritingBounds(image), null);
  for (let y = 12; y < 16; y++) image.data.fill(230, 4 * (y * 160 + 16), 4 * (y * 160 + 20));
  const p = (46 * 160 + 130) * 4;
  image.data.fill(40, p, p + 3);
  const box = handwritingBounds(image);
  assert.deepEqual({ ...box }, { paper: 250, left: 10, top: 6, width: 128, height: 48 });
});

test("the pen input is a bounded single plane padded to multiples of 16", () => {
  const image = paper(207, 37);
  for (let y = 0; y < 37; y++) image.data.fill(0, (207*y + 2)*4, (207*y + 205)*4);
  const input = handwritingPixels({}, image);
  assert.equal(input.width % 16, 0);
  assert.equal(input.height % 16, 0);
  assert.ok(input.width > 4 * input.height);
  assert.equal(input.gray.length, input.width * input.height);
  assert.equal(input.gray[0], 1);
  assert.equal(handwritingPixels({}, paper(200, 60)), null);
});

function penRead(results, extra = {}) {
  const prepared = { pixels: "general", pen: "paper", cleanedPen: () => "corrected", ...extra };
  const calls = [];
  const controller = new AbortController();
  const read = async key => {
    calls.push(key);
    const result = results[key];
    if (result instanceof Error) throw result;
    if (typeof result === "function") return result(controller);
    return result;
  };
  const task = recognizePreparedFormula(prepared, controller.signal, () => {}, read, katex);
  return { task, calls };
}

test("clear handwriting needs neither a second image nor a general-model download", async () => {
  const { task, calls } = penRead({ paper: { latex: "8\\div2=\\square", worst: .14 } });
  const result = await task;
  assert.equal(result.precise, true);
  assert.equal(result.latex, "8\\div2 = \\square");
  assert.deepEqual(calls, ["paper"]);
});

test("uncertain strokes use the better of two valid readings and keep the other accessible", async () => {
  const { task, calls } = penRead({
    paper: { latex: "x_{7}", loss: 1.8, tokenCount: 4, worst: .95 },
    corrected: { latex: "x_{1}", loss: .65, tokenCount: 4, worst: .29 }
  });
  const result = await task;
  assert.equal(result.latex, "x_{1}");
  assert.equal(result.alternative.latex, "x_{7}");
  assert.deepEqual(calls, ["paper", "corrected"]);
});

test("a dubious second guess cannot replace a valid original even with lower average loss", async () => {
  const { task } = penRead({
    paper: { latex: "x\\cdot y", loss: 1.9, tokenCount: 4, worst: 1.1 },
    corrected: { latex: "x-yy", loss: 1.2, tokenCount: 5, worst: .82 }
  });
  assert.equal((await task).latex, "x\\cdot y");
});

test("only disputed trailing punctuation is removed, preserving decimal points", async () => {
  const run = async (a, b) => (await penRead({
    paper: { latex: a, worst: .7 }, corrected: { latex: b, worst: .72 }
  }).task).latex;
  assert.equal(await run("y=1.2.", "y=1.2:"), "y = 1.2");
  assert.equal(await run("y=1.2.", "y=1.2."), "y = 1.2.");
  assert.equal(await run("x=2.3", "x=23"), "x = 2.3");
});

test("a failed handwriting model falls back to general OCR and marks that change", async () => {
  const { task, calls } = penRead({ paper: new Error("offline"), general: { latex: "z" } });
  const result = await task;
  assert.equal(result.latex, "z");
  assert.equal(result.fallback, true);
  assert.deepEqual(calls, ["paper", "general"]);
});

test("cancellation while comparing handwriting never starts another model", async () => {
  const { task, calls } = penRead({
    paper: { latex: "z", worst: .9 },
    corrected(controller) { controller.abort(); return { latex: "2" }; }
  });
  await assert.rejects(task, { name: "AbortError" });
  assert.deepEqual(calls, ["paper", "corrected"]);
});
