const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../js/ocr-reaction.js"), "utf8");
const { isBalancedReaction, consistentReaction } = vm.runInNewContext(
  source + "\n({ isBalancedReaction, consistentReaction })"
);

test("reaction evidence requires real elements and balanced atom counts including coefficients", () => {
  assert.ok(isBalancedReaction("2H_{2} + O_{2} \\rightarrow 2H_{2}O"));
  assert.ok(isBalancedReaction("C_2H_4 + 3O_2 = 2CO_2\\uparrow + 2H_2O"));
  assert.ok(isBalancedReaction("CaCO_{3} = CaO + CO_{2}\\uparrow"));
  for (const text of [
    "H_{2}+O_{2}\\rightarrow H_{2}O", "Qq+O_{2}=QqO_{2}\\downarrow",
    "H_2+O_2=H_2O_2", "C+O\\rightarrow CO", "C+O_2=CO_2\\uparrow=CO_2",
    "2H_2++O_2\\rightarrow2H_2O", "H_0\\rightarrow H_0", "H_{2}\\rightarrow H_{2}+",
    "H_2\\rightarrow H_2@", "0H_2\\rightarrow0H_2", "Fe(OH)_2\\rightarrow Fe(OH)_2",
    "H_{9999999999999999}\\rightarrow H_{9999999999999999}"
  ]) assert.equal(isBalancedReaction(text), false, text);
});

test("independent readings and decoder branches must agree on the complete symbol replacement", () => {
  const original = "5n + O_{2} = 5nO_{2}\\downarrow";
  const latex = "Sn+O_{2}=SnO_{2}\\downarrow";
  assert.ok(consistentReaction(original, { latex }));
  assert.ok(consistentReaction(original, { latex, from: "5", to: "S" }));
  assert.ok(consistentReaction("O_2 + 8a\\rightarrow 8aO_2", { latex: "O_2 + Ba\\rightarrow BaO_2" }));
  for (const branch of [{ from: "5" }, { from: "4", to: "S" }, { from: "5", to: "B" }]) {
    assert.equal(consistentReaction(original, { latex, ...branch }), false);
  }
});

test("reject isolated substitutions, altered molecular terms and unbalanced or unknown elements", () => {
  const latex = "Sn+O_2\\rightarrow SnO_2";
  for (const original of [
    latex, "Sn+O_2\\rightarrow 5nO_2", "5n+O_2\\rightarrow SnO_2",
    "5n+O_2\\rightarrow 6nO_2", "5n+O_2\\rightarrow 5mO_2",
    "5n+O_2=5nO_2", "5n+O_2\\rightarrow 5nO_3", "5n+O\\rightarrow 5nO_2"
  ]) assert.equal(consistentReaction(original, { latex }), false, original);
  assert.equal(consistentReaction("5n+O_2\\rightarrow5nO_3", { latex: "Sn+O_2\\rightarrow SnO_3" }), false);
  assert.equal(consistentReaction("9q+O_2\\rightarrow9qO_2", { latex: "Qq+O_2\\rightarrow QqO_2" }), false);
  assert.equal(consistentReaction("5n+5i+O_2\\rightarrow5nO_2+5i",
    { latex: "Sn+Si+O_2\\rightarrow SnO_2+Si" }), false);
});
