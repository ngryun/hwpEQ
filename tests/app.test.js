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
function loadPage(localStorage, readFormula, imageHelpers = {}) {
  const elements = {};
  const element = () => ({
    value: "", children: [], classList: { add() {}, remove() {}, toggle() {} },
    style: { setProperty(name, value) { this[name] = value; } },
    addEventListener(event, handler) { this[event] = handler; },
    appendChild(child) { this.children.push(child); },
    replaceChildren() { this.children = []; },
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
    close() { this.open = false; },
    focus() {}, select() {}, scrollIntoView() {}, async decode() {}
  });
  const modes = ["latex2hwp", "hwp2latex"].map(mode => ({ ...element(), dataset: { mode } }));
  const document = {
    getElementById: id => elements[id] ??= element(),
    querySelectorAll: () => modes,
    createElement: element
  };
  const window = element();
  script.runInNewContext({
    ...converter, localStorage, document, window, AbortController, URL,
    async readFormula(...args) {
      const result = await readFormula(...args);
      return typeof result === 'string' ? { latex: result } : result;
    },
    prepareFormulaImage: image => ({ pixels: image.src, roots: () => [], retry: () => image.src }),
    ...imageHelpers
  });
  const input = elements["input-area"];
  return {
    input, output: elements["output-area"], elements, window,
    type(value) { input.value = value; input.input(); },
    latex: modes[0].click, hwp: modes[1].click
  };
}

test("the initial example is optional, and clearing it survives a reload", () => {
  const storage = createStorage();
  const page = loadPage(storage);
  const sample = page.input.value;
  assert.match(sample, /\\frac/);
  assert.equal(storage.getItem("hwpeq:latex2hwp"), null);
  page.hwp();
  page.latex();
  page.elements["example-chips"].children[0].click();
  assert.equal(loadPage(storage).input.value, sample);
  page.elements["clear-input"].click();
  assert.equal(loadPage(storage).input.value, "");
  assert.equal(page.elements["swap-btn"].disabled, true);
  assert.equal(page.elements["download-image"].disabled, true);
});

test("swap edits the converted result and can restore the previous destination draft", () => {
  const storage = createStorage();
  const page = loadPage(storage);
  page.hwp();
  page.type("  a over b  ");
  page.latex();
  page.type("\\sqrt{x}");
  page.elements["swap-btn"].click();
  assert.equal(page.input.value, "sqrt{x}");
  assert.equal(page.output.value, "\\sqrt{x}");
  assert.equal(loadPage(storage).input.value, "sqrt{x}");
  page.elements["undo-input"].click();
  assert.equal(loadPage(storage).input.value, "  a over b  ");
  assert.equal(page.output.value, "\\frac{a}{b}");
  page.latex();
  assert.equal(page.input.value, "\\sqrt{x}");
  assert.ok(page.elements["undo-input"].hidden);
});

test("undo walks back examples and clear, and never discards a subsequent manual edit", () => {
  const storage = createStorage();
  const page = loadPage(storage);
  const undo = page.elements["undo-input"];
  const chips = page.elements["example-chips"].children;
  page.type("  unfinished_{");
  chips[1].click();
  const example = page.input.value;
  page.elements["clear-input"].click();
  assert.equal(undo.hidden, false);
  undo.click();
  assert.equal(page.input.value, example);
  undo.click();
  assert.equal(page.input.value, "  unfinished_{");
  assert.equal(loadPage(storage).input.value, page.input.value);
  chips[2].click();
  page.type("y^2");
  assert.ok(undo.hidden);
  undo.click();
  assert.equal(page.input.value, "y^2");
});

test("an inactive draft updated in another tab can be restored after a swap", () => {
  const storage = createStorage();
  const page = loadPage(storage);
  page.type("z^3");
  page.window.storage({ key: "hwpeq:hwp2latex", newValue: "a over b" });
  assert.equal(page.input.value, "z^3");
  page.elements["swap-btn"].click();
  page.elements["undo-input"].click();
  assert.equal(page.input.value, "a over b");
  assert.equal(loadPage(storage).input.value, "a over b");
});

test("preview zoom is bounded and reset leaves the equation untouched", () => {
  const page = loadPage(createStorage());
  const { elements } = page;
  const output = page.output.value;
  for (let n = 0; n < 12; n++) elements["zoom-in"].click();
  assert.equal(elements.preview.style["--zoom"], 2);
  assert.equal(elements["zoom-in"].disabled, true);
  for (let n = 0; n < 18; n++) elements["zoom-out"].click();
  assert.equal(elements.preview.style["--zoom"], 0.5);
  assert.equal(elements["zoom-out"].disabled, true);
  elements["zoom-reset"].click();
  assert.equal(elements.preview.style["--zoom"], 1);
  assert.equal(elements["zoom-reset"].textContent, "100%");
  assert.equal(page.output.value, output);
});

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

const png = new Blob(["sample"], { type: "image/png" });
function pasteImage(page) {
  let prevented = false;
  const pending = page.window.paste({
    clipboardData: { files: [png] }, preventDefault() { prevented = true; }
  });
  assert.ok(prevented);
  return pending;
}

test("an image pasted in HWP mode opens editable LaTeX and preserves both drafts", async () => {
  const storage = createStorage();
  const page = loadPage(storage, async () => "\\frac { y ^ { 2 } } { z }");
  page.type("previous");
  page.hwp();
  page.type("a over b");
  await pasteImage(page);
  assert.equal(page.input.value, "\\frac{y^{2}}{z}");
  assert.equal(page.output.value, "{y^{2}} over {z}");
  assert.equal(page.elements["image-result"].hidden, false);
  assert.equal(loadPage(storage).input.value, page.input.value);
  page.elements["undo-input"].click();
  assert.equal(page.elements["image-result"].hidden, true);
  assert.equal(page.input.value, "previous");
  page.hwp();
  assert.equal(page.input.value, "a over b");
});

test("plain text keeps native paste, and failed recognition leaves the draft untouched", async () => {
  const page = loadPage(createStorage(), async () => "");
  page.type("x^2");
  page.window.paste({ clipboardData: { files: [] }, preventDefault() { assert.fail(); } });
  await pasteImage(page);
  assert.equal(page.input.value, "x^2");
  assert.equal(page.output.value, "x^{2}");
  assert.match(page.elements["image-status"].textContent, /읽지 못/);
});

test("discard a late image result after editing, cancelling, or switching modes", async () => {
  for (const action of [
    page => page.type("x+1"), page => page.elements["close-image"].click(),
    page => page.hwp(), page => page.window.storage({ key: "hwpeq:latex2hwp", newValue: "y" })
  ]) {
    let done, signal;
    const page = loadPage(createStorage(), (img, job) => new Promise(resolve => {
      done = resolve;
      signal = job;
    }));
    page.type("x");
    const pending = pasteImage(page);
    await new Promise(resolve => setImmediate(resolve));
    action(page);
    assert.ok(signal.aborted);
    const current = page.input.value;
    done("stale");
    await pending;
    assert.equal(page.input.value, current);
    assert.equal(page.elements["image-result"].hidden, true);
  }
});

test("a newer image beats a late result from a previous image", async () => {
  const requests = [];
  const page = loadPage(createStorage(), () => new Promise(resolve => requests.push(resolve)));
  const first = pasteImage(page);
  await new Promise(resolve => setImmediate(resolve));
  const second = pasteImage(page);
  await new Promise(resolve => setImmediate(resolve));
  requests[1]("y");
  await second;
  requests[0]("x");
  await first;
  assert.equal(page.input.value, "y");
  assert.equal(page.output.value, "y");
  assert.match(page.elements["image-status"].textContent, /원본/);
});

test("retry uncertain OCR once and keep the better valid candidate", async () => {
  for (const [second, expected] of [
    [{ latex: "x^{3}", loss: 0.12 }, "x^{3}"],
    [{ latex: "x^{3}", loss: 1.8 }, "x^{2}"],
    [{ latex: "", loss: 0 }, "x^{2}"],
    [new Error("failed"), "x^{2}"]
  ]) {
    let calls = 0;
    const page = loadPage(createStorage(), async () => {
      if (++calls === 1) return { latex: "x^{2}", worst: 0.65, loss: 0.82 };
      if (second instanceof Error) throw second;
      return second;
    });
    page.type("draft");
    await pasteImage(page);
    assert.equal(calls, 2);
    assert.equal(page.input.value, expected);
    page.elements["undo-input"].click();
    assert.equal(page.input.value, "draft");
  }
});

test("cancel a retry when the user starts editing without losing their input", async () => {
  let calls = 0, finish;
  const page = loadPage(createStorage(), async () => {
    if (++calls === 1) return { latex: "x^2", loss: 2 };
    return new Promise(resolve => { finish = resolve; });
  });
  const pending = pasteImage(page);
  await new Promise(resolve => setImmediate(resolve));
  page.type("new input");
  finish("stale");
  await pending;
  assert.equal(page.input.value, "new input");
  assert.equal(page.elements["image-result"].hidden, true);
});

// Simulate image preparation and model output while exercising the actual
// candidate scoring, conversion, draft history, and event handlers.
function photoFrame(forcePhoto = false) {
  return {
    photo: true, forcePhoto, pixels: "corrected", roots: () => [],
    original: () => ({ pixels: "original" }), retry: () => "resized", handwriting: () => "handwriting"
  };
}

test("camera selection resets the picker, accepts a repeat shot and ignores cancellation", async () => {
  const page = loadPage(createStorage(), async () => "a+b");
  const camera = page.elements["camera-file"];
  let opened = 0;
  camera.click = () => { opened++; };
  page.elements["open-camera"].click();
  assert.equal(opened, 1);
  const file = new Blob(["photo"], { type: "image/jpeg" });
  for (let i = 0; i < 2; i++) {
    page.type("draft");
    camera.files = [file];
    camera.value = "photo.jpg";
    await camera.change();
    assert.equal(camera.value, "");
    assert.equal(page.input.value, "a + b");
    assert.equal(page.elements["crop-image"].hidden, false);
    assert.equal(page.elements["retry-photo"].hidden, false);
    const src = page.elements["image-source"].src;
    camera.files = [];
    await camera.change();
    assert.equal(page.elements["image-source"].src, src);
    assert.equal(page.input.value, "a + b");
  }
  page.elements["close-image"].click();
});

test("pasting a MIME-less HEIC or HEIF photo still reaches the browser decoder", async () => {
  const page = loadPage(createStorage(), async () => "x^2");
  for (const name of ["paper.HEIC", "note.heif"]) {
    page.type("draft");
    const photo = Object.assign(new Blob(["photo"]), { name });
    let prevented = false;
    await page.window.paste({
      clipboardData: { files: [photo] }, preventDefault() { prevented = true; }
    });
    assert.equal(prevented, true);
    assert.equal(page.input.value, "x^2");
  }
  page.elements["close-image"].click();
});

test("crop the original after failed OCR and keep that region on handwriting retry", async () => {
  const options = [];
  let confirm;
  const page = loadPage(createStorage(), async pixels => pixels === "cropped" ? "x" : "x^2", {
    prepareFormulaImage(image, { crop, forcePhoto }) {
      options.push({ crop, forcePhoto });
      if (!crop) throw new Error("영역 선택");
      if (forcePhoto) return photoFrame(true);
      return { pixels: "cropped" };
    },
    openFormulaCrop(image, onCrop) {
      assert.equal(image, page.elements["image-source"]);
      page.elements["crop-dialog"].open = true;
      confirm = onCrop;
    }
  });
  const region = { x: .1, y: .4, width: .6, height: .1 };
  const { elements } = page;
  const source = elements["image-source"];
  const preview = elements["crop-preview"];
  const draws = [];
  Object.assign(source, { naturalWidth: 3000, naturalHeight: 4000 });
  preview.getContext = () => ({ drawImage: (...args) => draws.push(args) });
  page.type("draft");
  await pasteImage(page);
  assert.equal(page.input.value, "draft");
  assert.equal(elements["crop-image"].hidden, false);
  elements["crop-image"].click();
  // While selecting, a second image must not silently replace the open photo.
  page.window.paste({ clipboardData: { files: [png] }, preventDefault: assert.fail });
  page.window.drop({ dataTransfer: { files: [png] }, preventDefault() {} });
  elements["crop-dialog"].close();
  await confirm(region);
  assert.equal(page.input.value, "x");
  assert.equal(source.hidden, true);
  assert.equal(preview.hidden, false);
  assert.deepEqual(draws[0].slice(0, 5), [source, 300, 1600, 1800, 400]);
  await elements["retry-photo"].click();
  assert.deepEqual(options, [
    { crop: null, forcePhoto: false }, { crop: region, forcePhoto: false }, { crop: region, forcePhoto: true }
  ]);
  assert.equal(page.output.value, "x^{2}");
  assert.match(elements["image-label"].textContent, /손글씨/);
  assert.equal(elements["retry-photo"].hidden, true);
  assert.equal(elements["other-formula"].hidden, false);
  elements["undo-input"].click();
  assert.equal(page.input.value, "x");
  elements["undo-input"].click();
  assert.equal(page.input.value, "draft");
});

test("photo candidates can be compared without rereading, and an edit clears stale alternatives", async () => {
  const storage = createStorage();
  const reads = [];
  const page = loadPage(storage, async pixels => {
    reads.push(pixels);
    return pixels === "corrected"
      ? { latex: "x", loss: .35, worst: .35, tokenCount: 1 }
      : { latex: "\\frac{1}{x}", loss: .6, tokenCount: 8 };
  }, { prepareFormulaImage: () => photoFrame() });
  const other = page.elements["other-formula"];
  await pasteImage(page);
  assert.equal(other.hidden, false);
  assert.equal(page.output.value, "{1} over {x}");
  other.click();
  assert.equal(page.input.value, "x");
  assert.equal(loadPage(storage).input.value, "x");
  other.click();
  assert.equal(page.output.value, "{1} over {x}");
  assert.deepEqual(reads, ["corrected", "original"]);
  page.type("my correction");
  assert.equal(other.hidden, true);
  other.click();
  assert.equal(page.input.value, "my correction");
  page.elements["close-image"].click();
});

test("closing during the original-photo pass cancels comparisons and discards late results", async () => {
  let finish, signal;
  const reads = [];
  const page = loadPage(createStorage(), (pixels, job) => {
    reads.push(pixels);
    if (pixels === "corrected") return { latex: "a+b", loss: 1.5 };
    signal = job;
    return new Promise(resolve => { finish = resolve; });
  }, { prepareFormulaImage: () => photoFrame() });
  page.type("previous");
  const pending = pasteImage(page);
  await new Promise(resolve => setImmediate(resolve));
  const { elements } = page;
  elements["close-image"].click();
  assert.ok(signal.aborted);
  finish("stale");
  await pending;
  assert.deepEqual(reads, ["corrected", "original"]);
  assert.equal(page.input.value, "previous");
  assert.equal(elements["image-source"].src, undefined);
  assert.equal(elements["image-status"].textContent, "");
  for (const id of ["image-result", "crop-image", "retry-photo", "other-formula"]) {
    assert.equal(elements[id].hidden, true, id);
  }
});

test("an undecodable photo keeps the draft and offers no actions on the previous image", async () => {
  const page = loadPage(createStorage(), async () => "x");
  await pasteImage(page);
  const { elements } = page;
  elements["image-source"].decode = async () => { throw new DOMException("invalid", "EncodingError"); };
  await pasteImage(page);
  assert.equal(page.input.value, "x");
  assert.match(elements["image-status"].textContent, /JPG|PNG/);
  for (const id of ["crop-image", "retry-photo", "other-formula", "image-source"]) {
    assert.equal(elements[id].hidden, true, id);
  }
  elements["close-image"].click();
});

test("precise OCR is opt-in, persists, re-reads the current photo and respects edits", async () => {
  const storage = createStorage();
  const modes = [];
  const page = loadPage(storage, async key => key, {
    prepareFormulaImage(image, { precise }) {
      modes.push(precise);
      return { pixels: "b", pen: precise ? "a" : null };
    }
  });
  const precise = page.elements["precise-ocr"];
  assert.equal(precise.checked, false);
  await pasteImage(page);
  assert.equal(page.input.value, "b");
  precise.checked = true;
  await precise.change();
  assert.equal(page.input.value, "a");
  assert.match(page.elements["image-label"].textContent, /정밀/);
  assert.equal(loadPage(storage).elements["precise-ocr"].checked, true);
  page.type("my correction");
  precise.checked = false;
  await precise.change();
  assert.equal(page.input.value, "my correction");
  assert.deepEqual(modes, [false, true]);
  assert.equal(loadPage(storage).elements["precise-ocr"].checked, false);
  page.elements["close-image"].click();
});

test("review applies one reading to both fields, preserves undo and ignores stale selections", async () => {
  const storage = createStorage();
  const calls = [];
  let review;
  const page = loadPage(storage, async pixels => {
    calls.push(pixels);
    if (pixels === "retry") return { latex: "y" };
    return { latex: "x", choices: [{ latex: "X" }, { latex: "X" }, { latex: "\\sqrt{x}" }] };
  }, {
    prepareFormulaImage: (image, options) => ({ pen: options.forcePhoto ? "retry" : "original" }),
    openFormulaReview(source, choices, active, select) {
      review = { source, formulas: Array.from(choices, c => c.latex), active, select };
    }
  });
  const { elements } = page;
  const button = elements["review-formulas"];
  elements["precise-ocr"].checked = true;
  await pasteImage(page);
  assert.equal(button.hidden, false);
  assert.equal(elements["other-formula"].hidden, true);
  button.click();
  assert.equal(review.source, elements["image-source"]);
  assert.deepEqual(review.formulas, ["x", "X", "\\sqrt{x}"]);
  assert.equal(review.active, 0);
  review.select(2);
  assert.equal(page.input.value, "\\sqrt{x}");
  assert.equal(page.output.value, "sqrt{x}");
  assert.equal(loadPage(storage).input.value, "\\sqrt{x}");
  button.click();
  assert.equal(review.active, 2);
  review.select(2);
  assert.deepEqual(calls, ["original"]);
  elements["undo-input"].click();
  assert.equal(page.input.value, "x");
  assert.equal(button.hidden, true);

  await pasteImage(page);
  await elements["retry-photo"].click();
  button.click();
  assert.deepEqual(review.formulas, ["y", "x", "X", "\\sqrt{x}"]);
  elements["review-dialog"].open = true;
  page.window.paste({ clipboardData: { files: [png] }, preventDefault: assert.fail });
  page.window.drop({ dataTransfer: { files: [png] }, preventDefault() {} });
  page.type("my correction");
  assert.equal(elements["review-dialog"].open, false);
  assert.equal(button.hidden, true);
  review.select(1);
  assert.equal(page.input.value, "my correction");
  assert.deepEqual(calls, ["original", "original", "retry"]);
  elements["close-image"].click();
});

function equationPage(create, write) {
  const page = loadPage(createStorage(), undefined, {
    hwpEquation: { create },
    navigator: { clipboard: { write } },
    ClipboardItem: class { constructor(entries) { this.entries = entries; } },
    clearTimeout() {}, setTimeout() {}
  });
  return page;
}

test("copy equation always uses the HWP side, even without a KaTeX preview", async () => {
  const copies = [];
  const page = equationPage(async (script, file) => {
    assert.equal(file, false);
    return script;
  }, async ([item]) => { copies.push(await item.entries["text/html"]); });
  const button = page.elements["copy-equation"];
  page.type("\\frac{a}{b}");
  const result = page.output.value;
  assert.equal(page.elements["copy-image"].disabled, true);
  await button.click();
  page.hwp();
  page.type("  sqrt {a+b}  ");
  await button.click();
  assert.deepEqual(copies, [result, "sqrt {a+b}"]);
  page.type("");
  assert.equal(button.disabled, true);
  assert.equal(page.elements["download-hwpx"].disabled, true);
  await button.click();
  assert.equal(copies.length, 2);
});

test("equation clipboard payload is requested on the click and cancelled after an edit", async () => {
  let resolve, payload;
  const page = equationPage(() => new Promise(done => { resolve = done; }),
    async ([item]) => { payload = item.entries["text/html"]; await payload; });
  const button = page.elements["copy-equation"];
  const pending = button.click();
  assert.ok(payload);
  assert.equal(button.disabled, true);
  page.type("x+2");
  resolve("obsolete");
  await pending;
  await assert.rejects(payload, /changed/);
  assert.equal(page.elements["copy-status"].textContent, "");
  assert.equal(button.disabled, false);
});

test("clipboard rejection leaves HWPX available and never claims a successful copy", async () => {
  const page = equationPage(async () => "html", async () => { throw new Error("denied"); });
  await page.elements["copy-equation"].click();
  assert.match(page.elements["copy-status"].textContent, /HWPX/);
  assert.equal(page.elements["download-hwpx"].disabled, false);
  assert.equal(page.elements["copy-equation"].disabled, false);
});

test("private sessions neither display nor replace saved drafts, including direction swaps", () => {
  const storage = createStorage();
  storage.setItem("hwpeq:latex2hwp", "previous");
  storage.setItem("hwpeq:hwp2latex", "previous hwp");
  storage.setItem("hwpeq:mode", "hwp2latex");
  storage.setItem("hwpeq:private", "on");
  const page = loadPage(storage);
  assert.doesNotMatch(page.input.value, /previous/);
  page.type("a+4");
  page.elements["swap-btn"].click();
  page.type("x over y");
  page.latex();
  assert.equal(page.input.value, "a+4");
  assert.equal(storage.getItem("hwpeq:latex2hwp"), "previous");
  assert.equal(storage.getItem("hwpeq:hwp2latex"), "previous hwp");
  assert.equal(storage.getItem("hwpeq:mode"), "hwp2latex");
  storage.removeItem("hwpeq:private");
  assert.equal(loadPage(storage).input.value, "previous hwp");
});

test("a photo pasted or dropped on the exam converter is read there, unless another tab or dialog is in front", () => {
  const page = loadPage(createStorage());
  const files = [new Blob(["photo"], {type:"image/png"})];
  const opened = [];
  page.window.pageOcr = { open: file => opened.push(file) };
  page.elements["sheet-page"] = { hidden: false };
  page.window.paste({ clipboardData: { files }, preventDefault() {} });
  page.window.drop({ dataTransfer: { files }, preventDefault() {} });
  page.window.teacherDesk = { ignorePhoto: () => true };
  page.window.paste({ clipboardData: { files }, preventDefault: assert.fail });
  page.window.drop({ dataTransfer: { files }, preventDefault() {} });
  assert.deepEqual(opened, [files[0], files[0]]);
});

test("saved equation size is applied only for integer point sizes in the menu", async () => {
  for (const [pref, expected] of [["9", 9], ["20", 20], ["20.5", 11], ["NaN", 11], ["-1", 11]]) {
    const storage = createStorage();
    storage.setItem("hwpeq:size", pref);
    let received;
    const page = loadPage(storage, undefined, {
      hwpEquation: { async create(script, file, size) { received = size; return script; } },
      navigator: { clipboard: { async write([item]) { await item.data["text/html"]; } } },
      ClipboardItem: class { constructor(data) { this.data = data; } },
      clearTimeout() {}, setTimeout() {}
    });
    await page.elements["copy-equation"].click();
    assert.equal(received, expected);
  }
});
