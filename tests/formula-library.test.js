const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const katex = require("../vendor/katex/katex.min.js");
const { convertLatexToHwp, convertHwpToLatex } = require("./load-converter");

const source = fs.readFileSync(path.join(__dirname, "../js/formula-library.js"), "utf8");

function fixture(saved = {}) {
  function node() {
    return Object.assign(new EventTarget(), {
      value: "", children: [], dataset: {},
      appendChild(child) { this.children.push(child); },
      replaceChildren() { this.children = []; },
      setAttribute(k, v) { this[k] = v; }
    });
  }
  const nodes = {};
  const get = id => nodes[id] ??= node();
  const window = Object.assign(new EventTarget(), {
    teacherDesk: { open: page => { window.page = page; }, currentLatex: () => window.latex || "" },
    insertWorksheetText: text => { window.sheet = text; }
  });
  const context = {
    window, document: { createElement: node }, byId: get, inputArea: node(), exampleChips: node(),
    privateMode: false, storagePrefix: "hwpeq:", notify() {}, confirm: () => true,
    readSaved: key => saved[key], saveValue: (key, value) => saved[key] = value,
    localStorage: { removeItem: key => { delete saved[key.slice(6)]; } },
    replaceDraft: (latex, mode) => { window.latex = latex; window.mode = mode; }
  };
  vm.runInNewContext(source, context);
  const lib = window.formulaLibrary;
  lib.render();
  const choose = name => get("library-filter").children.find(b => b.dataset.category === name).onclick();
  function search(query) {
    get("library-search").value = query;
    get("library-search").dispatchEvent(new Event("input"));
  }
  const cards = () => get("library-list").children.filter(row => row.className === "library-card");
  const formulas = () => cards().map(card => card.children[0].children[1].textContent);
  return { get, window, context, lib, saved, choose, search, cards, formulas };
}

test("each unique example renders with KaTeX before and after HWP conversion", () => {
  const { formulas, choose } = fixture();
  const entries = formulas();
  assert.ok(entries.length >= 40);
  assert.equal(new Set(entries).size, entries.length);
  for (const latex of entries) {
    const hwp = convertLatexToHwp(latex);
    assert.ok(hwp && !hwp.includes("\\"), latex);
    for (const value of [latex, convertHwpToLatex(hwp)]) {
      assert.match(katex.renderToString(value), /class="katex"/);
    }
  }
  for (const key of ["초등 수학", "중등 수학", "고등 수학", "물리", "화학", "생명과학", "체육", "공통"]) {
    choose(key);
    assert.ok(formulas().length, key);
  }
});

test("search by Korean aliases, spacing or LaTeX, and open in converter or worksheet", () => {
  const { window, choose, search, formulas, cards, saved } = fixture();
  search("근의공식");
  assert.equal(formulas().length, 1);
  search("\\sqrt");
  assert.match(formulas()[0], /4ac/);
  choose("물리");
  assert.deepEqual(formulas(), []);
  search("가속도 질량");
  assert.deepEqual(formulas(), ["F=ma"]);
  cards()[0].children[0].onclick();
  assert.equal(window.page, "formula");
  assert.equal(window.mode, "latex2hwp");
  assert.equal(window.latex, "F=ma");
  cards()[0].children[1].children[2].onclick();
  assert.equal(window.sheet, "$F=ma$");
  assert.deepEqual(JSON.parse(saved.recent), ["F=ma"]);
});

test("favorites survive reload and history deletion including private mode", () => {
  const { window, context, saved, lib, get, cards } = fixture();
  assert.equal(get("add-favorite").disabled, true);
  window.latex = "x^2+77";
  lib.sync();
  get("add-favorite").onclick();
  assert.equal(get("add-favorite")["aria-pressed"], "true");
  context.inputArea.dispatchEvent(new Event("change"));
  assert.deepEqual(JSON.parse(saved.recent), ["x^2+77"]);
  context.privateMode = true;
  cards()[0].children[0].onclick();
  assert.deepEqual(JSON.parse(saved.recent), ["x^2+77"]);
  const star = cards()[0].children[1].children[1];
  star.onclick();
  assert.equal(star["aria-pressed"], "true");
  lib.clearRecent();
  assert.equal(saved.recent, undefined);
  const reload = fixture(saved);
  reload.choose("즐겨찾기");
  assert.deepEqual(reload.formulas(), [window.latex, "x^2+77"]);
  reload.cards()[0].children[1].children[1].onclick();
  assert.deepEqual(reload.formulas(), ["x^2+77"]);
});

test("history retains 30 distinct entries, ignores corrupt data and updates across tabs", () => {
  const { window, choose, lib, formulas, get } = fixture({ favorites: "{}", recent: "not json" });
  choose("최근 사용");
  assert.deepEqual(formulas(), []);
  for (let i = 0; i < 32; i++) lib.remember("x+" + i);
  lib.remember("x+20");
  lib.render();
  assert.equal(formulas().length, 30);
  assert.deepEqual(formulas().slice(0, 2), ["x+20", "x+31"]);
  assert.equal(formulas().at(-1), "x+2");
  get("clear-recent").onclick();
  assert.deepEqual(formulas(), []);
  window.dispatchEvent(Object.assign(new Event("storage"), {
    key: "hwpeq:recent", newValue: JSON.stringify(["y^3", 41, null, "y^3"])
  }));
  assert.deepEqual(formulas(), ["y^3"]);
});
