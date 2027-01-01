const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { convertLatexToHwp } = require("./load-converter");

// Exercise the same offline WebAssembly bundle as the page, without a network API.
const page = vm.createContext({ atob, Blob, DecompressionStream, Response, TextDecoder, TextEncoder });
page.window = page;
for (const file of ["vendor/rhwp/rhwp.min.js", "js/hwp-equation.js"]) {
  const filename = path.join(__dirname, "..", file);
  vm.runInContext(fs.readFileSync(filename, "utf8"), page, { filename });
}
const { create } = vm.runInContext("hwpEquation", page);

async function clipboardJson(script) {
  const blob = await create(script, false);
  assert.equal(blob.type, "text/html");
  const html = await blob.text();
  assert.match(html, /id="hwpEditorBoardContent"/);
  assert.match(html, /class="hwp_editor_board_content"/);
  assert.match(html, /data-hjsonver="1\.0"/);
  const payload = html.match(/data-jsonlen="(\d+)"><!--\[data-hwpjson\](.*)--><\/div>$/);
  assert.ok(payload, "missing Hangul clipboard data");
  const [, length, json] = payload;
  assert.equal(Buffer.byteLength(json), Number(length));
  assert.doesNotMatch(json, /--|[<>&]|[^\x20-\x7e]/);
  return json;
}

function verifyEditable(HwpDocument, bytes, script) {
  const doc = new HwpDocument(bytes);
  try {
    const equations = JSON.parse(doc.getControls()).filter(c => c.ctrlId === "eqed");
    assert.equal(equations.length, 1);
    const args = [0, 0, equations[0].controlIndex, -1, -1];
    const read = () => JSON.parse(doc.getEquationProperties(...args));
    const eq = read();
    assert.equal(eq.script, script);
    assert.equal(eq.treatAsChar, true);
    assert.ok(eq.width > 0 && eq.height > 0);
    doc.setEquationProperties(...args, JSON.stringify({ script: "t^{2}" }));
    assert.equal(read().script, "t^{2}");
    return [eq.width, eq.height];
  } finally {
    doc.free();
  }
}

for (const [name, script] of [
  ["quadratic formula", convertLatexToHwp("x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}")],
  ["aligned matrix", convertLatexToHwp("\\begin{array}{lr}a & b \\\\ c & d\\end{array}")],
  ["Korean and HTML comment delimiters", '한글 "값" & x < y --> </div> <!-- z']
]) {
  test("clipboard paste and HWPX download preserve one editable equation: " + name, async () => {
    const json = await clipboardJson(script);
    const HwpDocument = await page.rhwp.ready();
    const doc = HwpDocument.createEmpty();
    try {
      doc.createBlankDocument();
      assert.equal(JSON.parse(doc.pasteHwpJson(0, 0, 0, json)).ok, true);
      const pasted = verifyEditable(HwpDocument, doc.exportHwpx(), script);
      const file = await create(script, true);
      assert.equal(file.type, "application/hwp+zip");
      const bytes = new Uint8Array(await file.arrayBuffer());
      assert.deepEqual([...bytes.subarray(0, 4)], [0x50, 0x4b, 3, 4]); // HWPX ZIP header
      assert.deepEqual(verifyEditable(HwpDocument, bytes, script), pasted);
    } finally {
      doc.free();
    }
  });
}
