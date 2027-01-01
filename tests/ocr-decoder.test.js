const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Access the worker's real decoder without loading ONNX or fetching weights.
const source = fs.readFileSync(path.join(__dirname, "../js/formula-ocr.js"), "utf8");
const recognizePen = vm.runInNewContext(
  source.replace("self.onmessage =", "return recognizePen;\n  self.onmessage =") + "\nformulaWorker()",
  { TextEncoder, TextDecoder }
);

// Each prefix maps to the next token and an optional runner-up. Store the
// prefix in the fake attention cache so a bad cache restore changes the path.
async function read(paths, review) {
  const tokens = ["<pad>", "", "<eos>", "<unk>", "<sp>", ..."xy1+^{}25Sn", "\\uparrow"];
  const calls = [];
  let encodes = 0;
  class Tensor {
    constructor(type, data) { this.data = data; }
  }
  const encoder = { run() { encodes++; return {}; } };
  const decoder = {
    run({ ids, past_k0 }) {
      const prefix = (past_k0.prefix || "") + tokens[Number(ids.data[0])];
      calls.push(prefix);
      if (!paths[prefix]) throw new Error("No decoder output for " + prefix);
      const [first, second, gap = .5] = paths[prefix];
      const data = new Float32Array(tokens.length).fill(-30);
      data[tokens.indexOf(first)] = 0;
      if (second) data[tokens.indexOf(second)] = -gap;
      return { logits: { data }, present_k0: { prefix } };
    }
  };
  const frame = { gray: new Float32Array(1), width: 1, height: 1, review };
  const best = await recognizePen(frame, { ort: { Tensor }, encoder, decoder, tokens });
  return { best, calls, encodes };
}

const main = {
  "": ["1"], "1": ["x", "y"], "1x": ["+"], "1x+": ["x"], "1x+x": ["<eos>"]
};

test("default handwriting decoding follows only the main reading", async () => {
  const { best, calls } = await read(main);
  assert.equal(best.latex, "1x+x");
  assert.equal(best.choices, undefined);
  assert.deepEqual(calls, ["", "1", "1x", "1x+", "1x+x"]);
});

test("review reuses the encoder and prefix, then decodes the entire alternative suffix", async () => {
  const { best, calls, encodes } = await read({
    ...main, "1y": ["+"], "1y+": ["y"], "1y+y": ["<eos>"]
  }, true);
  assert.equal(encodes, 1);
  assert.deepEqual(calls, ["", "1", "1x", "1x+", "1x+x", "1y", "1y+", "1y+y"]);
  assert.equal(best.latex, "1x+x");
  assert.equal(best.choices.length, 1);
  assert.equal(best.choices[0].latex, "1y+y");
  assert.equal(best.choices[0].gap, .5);
  assert.ok(Math.abs(best.choices[0].loss - best.loss - .5) < 1e-6);
});

test("failure on an optional suffix preserves the completed reading", async () => {
  const { best, calls } = await read(main, true);
  assert.equal(calls.at(-1), "1y");
  assert.equal(best.latex, "1x+x");
  assert.equal(best.choices.length, 0);
});

test("a possible leading element can compete in a reaction but not ordinary algebra", async () => {
  const paths = {
    "": ["5", "S", 4], "5": ["n"], "5n": ["\\uparrow"], "5n\\uparrow": ["<eos>"],
    S: ["n"], Sn: ["\\uparrow"], "Sn\\uparrow": ["<eos>"]
  };
  const { best } = await read(paths, true);
  assert.equal(best.latex, "5n\\uparrow");
  assert.equal(best.choices[0].latex, "Sn\\uparrow");
  const algebra = await read({ ...paths, "5n": ["<eos>"] }, true);
  assert.deepEqual(algebra.calls, ["", "5", "5n"]);
});

test("a competing end token can omit a short trailing annotation but not a following term", async () => {
  const paths = { "": ["x"], x: ["^", "<eos>"], "x^": ["{"], "x^{": ["2"], "x^{2": ["}"] };
  const short = await read({ ...paths, "x^{2}": ["<eos>"] }, true);
  assert.equal(short.best.latex, "x^{2}");
  assert.equal(short.best.choices[0].latex, "x");
  const long = await read({ ...paths, "x^{2}": ["+"], "x^{2}+": ["1"], "x^{2}+1": ["<eos>"] }, true);
  assert.equal(long.best.latex, "x^{2}+1");
  assert.equal(long.best.choices.length, 0);
  const inline = await read({ ...paths, "x^": ["2"], "x^2": ["+"], "x^2+": ["1"], "x^2+1": ["<eos>"] }, true);
  assert.equal(inline.best.latex, "x^2+1");
  assert.equal(inline.best.choices.length, 0);
});
