const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../js/ocr-review.js"), "utf8");

function fixture(render) {
  const draws = [], selected = [];
  const node = tag => Object.assign(new EventTarget(), {
    tag, children: [], textContent: "",
    setAttribute(key, value) { this[key] = value; },
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
    contains(item) { return this.children.includes(item); }
  });
  const dialog = Object.assign(node("dialog"), {
    showModal() { this.open = true; },
    close() { this.open = false; this.dispatchEvent(new Event("close")); }
  });
  const list = node("div"), preview = node("canvas");
  preview.getContext = () => ({ drawImage: (...args) => draws.push(args) });
  const elements = { "review-dialog": dialog, "review-source": preview, "review-choices": list };
  const document = { createElement: node, getElementById: id => elements[id] };
  const review = vm.runInNewContext(source + "\nopenFormulaReview", {
    document, window: { katex: render && { render } }
  });
  const open = (source, choices, active = 0) => review(source, choices, active, i => selected.push(i));
  return { open, dialog, list, preview, draws, selected };
}

test("review scales the original and keeps the recommendation separate from the active choice", () => {
  const renders = [];
  const { open, dialog, list, draws, selected } = fixture((latex, target, options) => {
    renders.push({ latex, target, options });
  });
  const image = { naturalWidth: 4000, naturalHeight: 1000, width: 200, height: 50 };
  const choices = [{ latex: "x" }, { latex: "X", reason: "대소문자" }];
  open(image, choices, 1);
  assert.deepEqual(draws[0], [image, 0, 0, 1600, 400]);
  assert.equal(renders.length, 2);
  assert.equal(renders[0].options.trust, false);
  const [first, active] = list.children;
  assert.equal(renders[0].target, first.children[1]);
  assert.match(first["aria-label"], /추천/);
  assert.match(active["aria-label"], /대소문자/);
  assert.equal(active["aria-current"], "true");
  assert.deepEqual(selected, []);
  first.dispatchEvent(new Event("click"));
  assert.deepEqual(selected, [0]);
  assert.equal(dialog.open, false);
  assert.equal(list.children.length, 0);
});

test("cancel releases crop pixels and stale selections without applying a result", () => {
  const { open, dialog, list, preview, draws, selected } = fixture();
  const crop = { width: 900, height: 225 };
  open(crop, [{ latex: "x" }]);
  assert.deepEqual(draws[0], [crop, 0, 0, 900, 225]);
  const old = list.children[0];
  dialog.close();
  assert.equal(preview.width, 0);
  open(crop, [{ latex: "y" }]);
  old.dispatchEvent(new Event("click"));
  assert.deepEqual(selected, []);
  assert.equal(dialog.open, true);
  assert.equal(list.children[0].children[1].children[0].textContent, "y");
});

test("an unsupported reading falls back to literal LaTeX without spoiling other previews", () => {
  const { open, list } = fixture((latex, target) => {
    if (latex.includes("<")) throw new Error("Unsupported command");
    target.textContent = latex;
  });
  const text = "<img src='x'>";
  open({ width: 500, height: 100 }, [{ latex: text }, { latex: "x+y" }]);
  const [invalid, valid] = list.children;
  const fallback = invalid.children[1].children[0];
  assert.equal(fallback.tag, "code");
  assert.equal(fallback.textContent, text);
  assert.equal(valid.children[1].textContent, "x+y");
});
