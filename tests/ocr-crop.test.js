const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../js/ocr-crop.js"), "utf8");

function fixture() {
  const nodes = {};
  const get = key => nodes[key] ??= Object.assign(new EventTarget(), {
    style: { setProperty() {} }, dataset: {},
    showModal() { this.open = true; },
    close() { this.open = false; this.dispatchEvent(new Event("close")); },
    getBoundingClientRect: () => ({ left: 20, top: 10, width: 200, height: 400 }),
    removeAttribute(name) { delete this[name]; },
    setPointerCapture() {}, focus() {}
  });
  const document = { getElementById: id => get(id.slice(5)) };
  const open = vm.runInNewContext(source + "\nopenFormulaCrop", { document, AbortController });
  const results = [];
  const start = () => open({ naturalWidth: 1000, naturalHeight: 2000, src: "blob:test" },
    area => results.push({ ...area }));
  const click = key => get(key).dispatchEvent(new Event("click"));
  const stage = (type, props) => get("stage").dispatchEvent(Object.assign(new Event(type),
    { button: 0, pointerId: 1, isPrimary: true, pointerType: "touch" }, props));
  return { get, results, start, click, stage };
}

test("reverse touch selection and zoom keep the crop in original image coordinates", () => {
  const { start, click, stage, results } = fixture();
  start();
  stage("pointerdown", { clientX: 170, clientY: 310 });
  stage("pointerup", { clientX: 70, clientY: 110 });
  click("zoom");
  // Zoom adds a margin of one quarter of the selection on all sides.
  stage("pointerdown", { clientX: 0, clientY: 0 });
  stage("pointerup", { clientX: 120, clientY: 210 });
  click("apply");
  assert.deepEqual(results, [{ x: .125, y: .125, width: .375, height: .375 }]);
});

test("cancel releases the source and keyboard edits affect only the current dialog", () => {
  const { start, click, stage, results, get } = fixture();
  start();
  click("cancel");
  assert.equal(get("source").src, undefined);
  start();
  stage("keydown", { key: "ArrowUp", shiftKey: true });
  click("reset");
  stage("keydown", { key: "ArrowLeft", shiftKey: true });
  stage("keydown", { key: "ArrowRight" });
  click("apply");
  assert.deepEqual(results, [{ x: .02, y: 0, width: .98, height: 1 }]);
});
