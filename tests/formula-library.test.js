const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const katex = require("../vendor/katex/katex.min.js");
const { convertLatexToHwp, convertHwpToLatex } = require("./load-converter");

const source = ["library-elementary", "library-middle", "library-high", "library-elective",
  "library-science-basic", "library-science-middle", "library-science-high", "library-science-elective", "formula-library"]
  .map(file => fs.readFileSync(path.join(__dirname, "../js", file + ".js"), "utf8")).join("\n");

function fixture(saved = {}) {
  function node() {
    return Object.assign(new EventTarget(), {
      value: "", children: [], dataset: {},
      focus() {},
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
  function select(key, value) {
    const field = get("library-" + key);
    const options = field.children.flatMap(item => item.label ? item.children : [item]);
    assert.ok(options.some(o => o.value === value), key + " includes " + value);
    field.value = value;
    field.dispatchEvent(new Event("change"));
  }
  return { get, window, context, lib, saved, choose, search, cards, formulas, select };
}

test("each unique example renders with KaTeX before and after HWP conversion", () => {
  const { formulas, choose } = fixture();
  const entries = formulas();
  assert.ok(entries.length >= 480);
  assert.equal(new Set(entries).size, entries.length);
  for (const latex of entries) {
    const hwp = convertLatexToHwp(latex);
    assert.ok(hwp && !hwp.includes("\\"), latex);
    for (const value of [latex, convertHwpToLatex(hwp)]) {
      assert.match(katex.renderToString(value), /class="katex"/);
    }
  }
  for (const key of ["수학", "과학", "체육", "공통"]) {
    choose(key);
    assert.ok(formulas().length, key);
  }
});

test("search by Korean aliases, spacing or LaTeX, and open in converter or worksheet", () => {
  const { window, choose, search, formulas, cards, saved } = fixture();
  search("근의공식");
  assert.equal(formulas().length, 1);
  search("\\sqrt");
  assert.ok(formulas().some(latex => latex.includes("4ac")));
  search("근의공식");
  choose("과학");
  assert.deepEqual(formulas(), []);
  search("가속도 질량 뉴턴");
  assert.deepEqual(formulas(), ["F=ma"]);
  cards()[0].children[0].onclick();
  assert.equal(window.page, "formula");
  assert.equal(window.mode, "latex2hwp");
  assert.equal(window.latex, "F=ma");
  cards()[0].children[1].children[2].onclick();
  assert.equal(window.sheet, "$F=ma$");
  assert.deepEqual(JSON.parse(saved.recent), ["F=ma"]);
});

test("the school, grade and unit filters cascade and reset when their parent changes", () => {
  const { choose, select, get, search, cards, formulas } = fixture();
  choose("수학");
  const count = cards().length;
  assert.ok(count >= 270);
  select("school", "초등학교");
  for (let grade = 1; grade <= 6; grade++) {
    select("course", "초등 " + grade + "학년");
    assert.ok(cards().length);
    for (const card of cards()) {
      assert.ok(card.children[1].children[0].textContent.startsWith("[" + (Math.ceil(grade/2)*2) + "수"));
    }
  }
  select("school", "중학교");
  assert.equal(get("library-course").value, "");
  select("course", "중등 2학년");
  select("unit", "피타고라스 정리");
  assert.ok(formulas().includes("a^2+b^2=c^2"));
  select("course", "중등 1학년");
  assert.equal(get("library-unit").value, "");
  select("school", "고등학교");
  select("course", "공통수학1");
  select("unit", "행렬");
  assert.ok(formulas().length >= 2);
  assert.ok(formulas().every(latex => latex.includes("pmatrix")));
  search("조합");
  assert.equal(cards().length, 0);
  get("library-reset").onclick();
  assert.equal(cards().length, count);
  for (const q of ["중2 피타고라스", "[9수03-15]", "미적분1 미분계수", "미적분Ⅱ 삼각함수의 극한", "초5 분수의 곱셈"]) {
    search(q);
    assert.ok(formulas().length, q);
  }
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

test("science uses grades 3 to 6, middle school units and 19 high school courses", () => {
  const { get, select, choose, search, cards, formulas } = fixture();
  choose("과학");
  const options = key => get("library-" + key).children
    .flatMap(node => node.label ? node.children : [node]).map(node => node.value).filter(Boolean);
  select("school", "초등학교");
  assert.deepEqual(options("course"), ["초등 3학년", "초등 4학년", "초등 5학년", "초등 6학년"]);
  for (const name of options("course")) {
    select("course", name);
    assert.equal(options("unit").length, 8);
  }
  select("school", "중학교");
  select("course", "중등 2학년");
  select("unit", "전기와 자기");
  assert.ok(cards().every(c => c.children[1].children[0].textContent.startsWith("[9과14-")));
  search("옴의 법칙");
  assert.ok(formulas().some(latex => latex.includes("\\Omega")));
  search("");
  select("school", "고등학교");
  assert.equal(options("course").length, 19);
  select("course", "화학");
  select("unit", "화학 평형");
  search("12화학03-01");
  assert.equal(formulas().length, 1);
  const hwp = convertLatexToHwp(formulas()[0]);
  assert.match(hwp, /⇌/);
  assert.match(convertHwpToLatex(hwp), /\\rightleftharpoons/);
  choose("체육");
  assert.equal(get("library-curriculum").hidden, true);
  assert.equal(get("library-unit").value, "");
});

test("Roman numerals identify distinct courses and old saved LaTeX retains its new location", () => {
  const { choose, search, cards, formulas } = fixture({
    favorites: JSON.stringify(["V=IR", "a^2+b^2=c^2", "x+77"])
  });
  for (const query of ["미적분1", "미적분 Ⅰ", "미적분I"]) {
    search(query);
    assert.ok(cards().length);
    assert.ok(cards().every(c => c.children[1].children[0].textContent.startsWith("[12미적Ⅰ-")));
  }
  search("");
  choose("즐겨찾기");
  assert.deepEqual(formulas(), ["V=IR", "a^2+b^2=c^2", "x+77"]);
  search("물리학 전기와 자기");
  assert.deepEqual(formulas(), ["V=IR"]);
  search("중2 피타고라스");
  assert.deepEqual(formulas(), ["a^2+b^2=c^2"]);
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
