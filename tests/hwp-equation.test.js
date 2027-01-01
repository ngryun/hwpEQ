const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { convertLatexToHwp } = require("./load-converter");

// Exercise the same offline WebAssembly bundle as the page, without a network API.
const page = vm.createContext({ atob, btoa, Blob, DecompressionStream, Response, TextDecoder, TextEncoder });
page.window = page;
for (const file of ["vendor/rhwp/rhwp.min.js", "js/hwp-equation.js"]) {
  const filename = path.join(__dirname, "..", file);
  vm.runInContext(fs.readFileSync(filename, "utf8"), page, { filename });
}
const { create, createDocument } = vm.runInContext("hwpEquation", page);

async function clipboardJson(blob) {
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
    const json = await clipboardJson(await create(script, false));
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

test("worksheet preserves Korean, blank paragraphs, inline equations and graphs on paste and HWPX export", async () => {
  // Distinct one-pixel fixtures also detect accidental reuse of a graph's binary id.
  const black = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNg+A8AAQIBAEK+vGgAAAAASUVORK5CYII=", "base64");
  const white = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGP4/x8AAwAB//wl3FEAAAAASUVORK5CYII=", "base64");
  const rows = [
    [{ text: "1. 조건 " }, { hwp: "x < 2" }, { text: " 일 때 " }, { hwp: "a" }, { hwp: "b" }, { text: "의 값" }],
    [],
    [{ text: "① " }, { png: black, width: 1200, height: 900 }, { text: "   ② " }, { hwp: "y = x ^{2}" }],
    [{ png: white, width: 144, height: 100 }, { text: "  --> " }, { text: "<그림>" }],
    [{ hwp: "a + b" }]
  ];
  const json = await clipboardJson(await createDocument(rows, false, 18));
  const ids = Object.values(JSON.parse(json).cs).map(control => control.id);
  assert.equal(new Set(ids).size, 7);
  const HwpDocument = await page.rhwp.ready();
  const target = HwpDocument.createEmpty();
  try {
    target.createBlankDocument();
    assert.equal(JSON.parse(target.pasteHwpJson(0, 0, 0, json)).ok, true);
    const file = await createDocument(rows, true, 18);
    for (const bytes of [target.exportHwpx(), new Uint8Array(await file.arrayBuffer())]) {
      const doc = new HwpDocument(bytes);
      try {
        assert.equal(doc.getParagraphCount(0), rows.length);
        assert.equal(JSON.parse(doc.getTextFileUnicode()), "1. 조건  일 때 의 값\r\n\r\n①    ② \r\n  --> <그림>\r\n");
        // Advancing over an inline object leaves the text offset unchanged.
        const offsets = Array.from({ length: doc.getLogicalLength(0, 0) + 1 }, (_, i) => doc.logicalToTextOffset(0, 0, i));
        assert.deepEqual(offsets.filter((n, i) => n === offsets[i - 1]), [6, 11, 11]);
        const controls = JSON.parse(doc.getControls()).filter(c => ["eqed", "gso"].includes(c.ctrlId));
        assert.deepEqual(controls.map(c => c.para), [0, 0, 0, 2, 2, 3, 4]);
        const items = controls.map(({ ctrlId, para, controlIndex }) => {
          if (ctrlId === "eqed") {
            const eq = JSON.parse(doc.getEquationProperties(0, para, controlIndex, -1, -1));
            assert.equal(eq.treatAsChar, true);
            assert.equal(eq.fontSize, 1800);
            return eq.script;
          }
          const pic = JSON.parse(doc.getPictureProperties(0, para, controlIndex));
          assert.equal(pic.treatAsChar, true);
          assert.deepEqual(Buffer.from(doc.getControlImageData(0, para, "", controlIndex)), para === 2 ? black : white);
          return [pic.width, pic.height];
        });
        assert.deepEqual(items, ["x < 2", "a", "b", [40000, 30000], "y = x ^{2}", [10800, 7500], "a + b"]);
      } finally {
        doc.free();
      }
    }
  } finally {
    target.free();
  }
});

test("single equation supports the worksheet size range", async () => {
  for (const size of [9, 11, 20]) {
    const json = await clipboardJson(await create("x", false, size));
    assert.equal(Object.values(JSON.parse(json).cs)[0].eq.bu, size * 100);
  }
  for (const size of [8, 21, NaN]) await assert.rejects(create("x", false, size));
});
