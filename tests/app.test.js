const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const converter = require("./load-converter");

const script = new vm.Script(fs.readFileSync(path.join(__dirname, "../js/app.js"), "utf8"));

function createStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

// A fresh page has new DOM nodes and script state. Only storage survives reloads.
function loadPage(localStorage) {
  const elements = {};
  const element = () => ({
    value: "", children: [], classList: { add() {}, remove() {}, toggle() {} },
    addEventListener(event, handler) { this[event] = handler; },
    appendChild(child) { this.children.push(child); },
    replaceChildren() { this.children = []; },
    setAttribute() {}, focus() {}
  });
  const modes = ["latex2hwp", "hwp2latex"].map(mode => ({ ...element(), dataset: { mode } }));
  const document = {
    getElementById: id => elements[id] ??= element(),
    querySelectorAll: () => modes,
    createElement: element
  };
  script.runInNewContext({ ...converter, localStorage, document, window: {} });
  const input = elements["input-area"];
  return {
    input, output: elements["output-area"], elements,
    type(value) { input.value = value; input.input(); },
    latex: modes[0].click, hwp: modes[1].click
  };
}

test("reload restores the active direction, original whitespace and converted output", () => {
  const storage = createStorage();
  let page = loadPage(storage);
  const latex = "  \\frac{1}{2}\n + x  ";
  page.type(latex);
  page.hwp();
  page.type("sqrt {x}");
  page = loadPage(storage);
  assert.equal(page.input.value, "sqrt {x}");
  assert.equal(page.output.value, "\\sqrt{x}");
  page.latex();
  assert.equal(page.input.value, latex);
  assert.equal(page.output.value, "{1} over {2} + x");
  assert.equal(loadPage(storage).input.value, latex);
});

test("examples are saved and clearing a draft leaves the other direction intact", () => {
  const storage = createStorage();
  let page = loadPage(storage);
  page.type("\\frac{");
  page.hwp();
  page.elements["example-chips"].children[0].click();
  const example = page.input.value;
  assert.ok(example);
  page = loadPage(storage);
  assert.equal(page.input.value, example);
  page.elements["clear-input"].click();
  page = loadPage(storage);
  assert.equal(page.input.value, "");
  assert.equal(page.output.value, "");
  page.latex();
  assert.equal(page.input.value, "\\frac{");
  page.type("");
  assert.equal(loadPage(storage).input.value, "");
});

test("the last tab to edit sets the direction without replacing the other draft", () => {
  const storage = createStorage();
  const first = loadPage(storage);
  const second = loadPage(storage);
  second.hwp();
  second.type("a over b");
  first.type("x^2");
  const reopened = loadPage(storage);
  assert.equal(reopened.input.value, "x^2");
  reopened.hwp();
  assert.equal(reopened.input.value, "a over b");
});

test("blocked or full storage leaves conversion and in-memory drafts usable", () => {
  const denied = () => { throw new Error("storage unavailable"); };
  for (const storage of [{ getItem: denied, setItem: denied }, { ...createStorage(), setItem: denied }]) {
    const page = loadPage(storage);
    page.type("\\frac12");
    page.hwp();
    page.latex();
    assert.equal(page.output.value, "{1} over {2}");
    assert.match(page.elements["draft-status"].textContent, /저장.*없습니다/);
  }
});
