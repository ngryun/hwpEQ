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

test("a decoder alternative must be renderable and cannot replace a clear letter by itself", async () => {
  const { task, calls } = penRead({ paper: {
    latex: "P_{xy}", worst: .14,
    choices: [{ latex: "P_{x" }, { latex: "p_{xy}", reason: "대소문자" }, { latex: "P_{x}y" }]
  } });
  const result = await task;
  assert.equal(result.latex, "P_{xy}");
  assert.deepEqual(Array.from(result.candidates, c => c.latex), ["p_{xy}", "P_{x}y"]);
  assert.equal(result.alternative.reason, "대소문자");
  assert.deepEqual(calls, ["paper"]);
});

test("only a repeated, model-supported element spelling in a reaction can replace a digit", async () => {
  const choose = async (latex, alternative) => (await penRead({ paper: {
    latex, choices: [{ from: "5", to: "S", latex: alternative }]
  } }).task).latex;
  assert.equal(await choose("5n+O_{2}=5nO_{2}\\downarrow", "Sn+O_{2}=SnO_{2}\\downarrow"),
    "Sn + O_{2} = SnO_{2}\\downarrow");
  assert.equal(await choose("5n+x_{2}=5nx_{2}", "Sn+x_{2}=Snx_{2}"), "5n + x_{2} = 5nx_{2}");
  assert.match(await choose("5n+O_{2}=5nO_{2}\\downarrow", "Sn+O_{2}=SnO_{3}\\downarrow"), /^5n/);
});

test("color correction must confirm a close digit alternative without changing other symbols", async () => {
  const check = (color, gap = .2) => penRead({
    paper: { latex: "x_4", worst: .7, choices: [{ latex: "x_9", from: "4", to: "9", gap }] },
    color
  }, { cleanedPen: null, colorPen: () => "color" });
  const result = await check({ latex: "x_9", worst: .35 }).task;
  assert.equal(result.latex, "x_9");
  assert.equal(result.alternative.latex, "x_4");
  for (const color of [{ latex: "y_9" }, { latex: "x_9", worst: .89 }, new Error("offline")]) {
    assert.equal((await check(color).task).latex, "x_4");
  }
  const { task, calls } = check({ latex: "x_9" }, 2);
  await task;
  assert.deepEqual(calls, ["paper"]);
  const aborted = check(controller => { controller.abort(); return { latex: "x_9" }; });
  await assert.rejects(aborted.task, { name: "AbortError" });
  assert.deepEqual(aborted.calls, ["paper", "color"]);
});

test("automatic contrast and padding retries need supporting readings, preserving punctuation", async () => {
  const compare = (tinyPen, corrected, retry) => penRead({
    paper: { latex: "a\\therefore b", worst: .8, choices: [{ latex: "a\\because b", worst: 1.5 }] },
    corrected: { latex: corrected, worst: .75 },
    retry: { latex: retry, worst: .85 }
  }, { tinyPen, retryPen: () => "retry" });
  assert.equal((await compare(true, "ab", "a\\because b").task).latex, "a\\because b");
  assert.equal((await compare(true, "ab", "a\\because c").task).latex, "a\\therefore b");
  assert.equal((await compare(false, "a\\because b", "a.\\because b").task).latex, "a.\\because b");
  const { task, calls } = compare(false, "ab", "a\\because b");
  await task;
  assert.deepEqual(calls, ["paper", "corrected"]);
});

test("a very uncertain high-contrast read can fall back to milder contrast on tiny handwriting", async () => {
  const { task, calls } = penRead({
    paper: { latex: "a-b", worst: .7, choices: [{ latex: "a-6", worst: 1.7 }] },
    corrected: { latex: "ab", worst: .9 },
    1.75: { latex: "a6", worst: 1.4 },
    1.5: { latex: "a-6", worst: .75 }
  }, { tinyPen: true, retryPen: contrast => contrast });
  assert.equal((await task).latex, "a-6");
  assert.deepEqual(calls, ["paper", "corrected", 1.75, 1.5]);
});
