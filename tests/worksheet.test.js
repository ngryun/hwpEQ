const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const converter = require("./load-converter");

const read = name => fs.readFileSync(path.join(__dirname, "../js", name), "utf8");
const script = new vm.Script(read("worksheet-parser.js") + "\n" + read("worksheet.js"));

// Only what the document touches: a tree of nodes, their classes and listeners.
function node(localName = "div") {
  const classes = new Set();
  return {
    localName, children: [], value: "", textContent: "", style: { setProperty() {} },
    scrollHeight: 20, offsetTop: 0, offsetHeight: 0,
    classList: {
      add: name => classes.add(name),
      contains: name => classes.has(name),
      toggle: (name, on) => on ? classes.add(name) : classes.delete(name)
    },
    append(...items) { for (const item of items) this.insertBefore(item, null); },
    insertBefore(item, next) {
      if (item.parent) item.remove();
      if (typeof item === "object") item.parent = this;
      const at = next ? this.children.indexOf(next) : this.children.length;
      this.children.splice(at, 0, item);
    },
    remove() { this.parent?.children.splice(this.parent.children.indexOf(this), 1); },
    replaceChildren(...items) { this.children = []; this.textContent = ""; this.append(...items); },
    cloneNode() { return node(localName); },
    addEventListener(event, handler) { this[event] = handler; },
    dispatchEvent(event) { this[event.type]?.(event); },
    setAttribute(name, value) { this[name] = value; },
    getBoundingClientRect: () => ({ width: 40 }),
    setRangeText(text, start, end) { this.value = this.value.slice(0, start) + text + this.value.slice(end); },
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; },
    querySelector: () => node("span"),
    focus() {}, scrollIntoView() {}
  };
}

function loadSheet() {
  const elements = {};
  const exported = [];
  const window = {
    teacherDesk: { open() {}, currentLatex: () => "x" },
    pageOcr: { hasPhoto: () => false, owns: row => row.scan === 2, draw() {}, show() {}, reset() {} }
  };
  const context = {
    ...converter, window, URL, Blob, clearTimeout,
    setTimeout: run => { run(); return 0; },
    document: { createElement: node },
    byId: id => elements[id] ??= node(),
    katex: { render() {} },
    ResizeObserver: class { observe() {} },
    Event: class { constructor(type) { this.type = type; } },
    navigator: {}, stripsEquation: false, formulaSize: 11,
    currentEquation: () => "x", confirm: () => true, notify() {},
    downloadBlob(blob, name) { exported.push(name); },
    hwpEquation: { async createDocument(rows) { exported.push(rows); return new Blob([]); } }
  };
  elements["align-answers"] = { ...node(), checked: true };
  script.runInNewContext(context);
  const sheet = window.worksheet;
  return {
    sheet, elements, exported, window,
    texts: () => Array.from(sheet.rows, row => row.text),
    type(row, text) { row.input.value = text; row.input.input(); },
    labels: row => Array.from(row.head.children.slice(1), button => button.textContent)
  };
}

// Compare content independently of the VM realm.
const paragraphs = rows => Array.from(rows, runs => Array.from(runs, run => run.text ?? run.hwp).join(""));

test("the empty starter row is replaced by real content and comes back when everything is deleted", () => {
  const page = loadSheet();
  assert.deepEqual(page.texts(), [""]);
  assert.equal(page.elements["sheet-copy"].disabled, true);
  assert.equal(page.elements["sheet-clear"].disabled, true);
  page.sheet.add([{ text: "1. $x$" }, { text: "2. $y$" }]);
  assert.deepEqual(page.texts(), ["1. $x$", "2. $y$"]);
  assert.equal(page.elements["sheet-rows"].children.length, 2);
  assert.equal(page.elements["sheet-copy"].disabled, false);
  page.sheet.remove(() => true);
  assert.deepEqual(page.texts(), [""]);
  assert.equal(page.elements["sheet-copy"].disabled, true);
});

test("another photo continues the document, and only rows of the photo on screen can be read again", () => {
  const page = loadSheet();
  page.sheet.add([{ text: "1쪽", box: { x0: 0, y0: 0, x1: 9, y1: 9 }, scan: 1, original: "1쪽" }]);
  page.sheet.add([{ text: "", box: { x0: 0, y0: 0, x1: 9, y1: 9 }, scan: 2 }]);
  const [first, second] = page.sheet.rows;
  assert.deepEqual(page.labels(first), ["원문", "삭제"]);
  assert.deepEqual(page.labels(second), ["줄 전체를 수식으로", "위와 합치기", "삭제"]);
  second.text = "2쪽 $x$";
  second.low = true;
  page.sheet.update(second);
  assert.equal(second.input.value, "2쪽 $x$");
  assert.equal(second.title.textContent, "2 · 확인 필요");
  assert.match(page.elements["sheet-summary"].textContent, /문단 2개 · 수식 1개 · 확인 필요 1줄/);
});

test("rows from other tabs go after the selected row and a graph becomes a picture paragraph", async () => {
  const page = loadSheet();
  page.sheet.add([{ text: "가" }, { text: "나" }]);
  page.sheet.select(page.sheet.rows[0]);
  page.window.insertWorksheetText("$a$");
  const graph = { png: new Uint8Array([1]), width: 90, height: 80 };
  page.window.insertWorksheetGraph(graph);
  assert.deepEqual(page.texts(), ["가", "$a$", "[[그래프 1]]", "나"]);
  await page.elements["sheet-download"].click();
  const [rows, name] = page.exported;
  assert.deepEqual(paragraphs(rows), ["가", "a", "", "나"]);
  assert.equal(rows[2][0], graph);
  assert.equal(name, "시험지_변환.hwpx");
});

test("an unfinished equation blocks export and names its row until it is fixed", async () => {
  const page = loadSheet();
  page.sheet.add([{ text: "1. $x$" }, { text: "식 $y", original: "식 y" }, { text: "", box: {}, scan: 2 }]);
  const broken = page.sheet.rows[1];
  assert.equal(page.elements["sheet-copy"].disabled, true);
  assert.equal(page.elements["sheet-download"].disabled, true);
  assert.match(page.elements["sheet-summary"].textContent, /^2번 줄을 고쳐 주세요/);
  assert.equal(broken.el.classList.contains("invalid"), true);
  await page.elements["sheet-download"].click();
  assert.equal(page.exported.length, 0);
  page.type(broken, "식 $y$");
  assert.equal(broken.el.classList.contains("invalid"), false);
  await page.elements["sheet-download"].click();
  // The unread third row is left out instead of becoming an empty paragraph.
  assert.deepEqual(paragraphs(page.exported[0]), ["1. x", "식 y"]);
});

test("merging joins text and the boxes of one photo, and the raw reading stays recoverable", () => {
  const page = loadSheet();
  page.sheet.add([
    { text: "① $1$", original: "@1", box: { x0: 10, y0: 10, x1: 50, y1: 20 }, scan: 2 },
    { text: "② $2$", original: "®2", box: { x0: 5, y0: 30, x1: 90, y1: 40 }, scan: 2, low: true }
  ]);
  const [first, second] = page.sheet.rows;
  second.head.children.find(button => button.textContent === "위와 합치기").click();
  assert.deepEqual(page.texts(), ["① $1$ ② $2$"]);
  assert.deepEqual({ ...first.box }, { x0: 5, y0: 10, x1: 90, y1: 40 });
  assert.equal(first.low, true);
  first.head.children.find(button => button.textContent === "원문").click();
  assert.deepEqual(page.texts(), ["@1 ®2"]);
});
