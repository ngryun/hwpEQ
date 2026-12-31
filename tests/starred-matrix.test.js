const { test } = require("node:test");
const assert = require("node:assert/strict");
const { convertLatexToHwp, convertHwpToLatex } = require("./load-converter");

const matrices = [
  ["matrix", "l", "\\begin{array}{ll} a & bb \\\\ ccc & d \\end{array}"],
  ["pmatrix", "r", "\\left( \\begin{array}{rr} a & bb \\\\ ccc & d \\end{array} \\right)"],
  ["bmatrix", "c", "\\begin{bmatrix} a & bb \\\\ ccc & d \\end{bmatrix}"],
  ["Bmatrix", "l", "\\left\\{ \\begin{array}{ll} a & bb \\\\ ccc & d \\end{array} \\right\\}"],
  ["vmatrix", "l", "\\left| \\begin{array}{ll} a & bb \\\\ ccc & d \\end{array} \\right|"],
  ["Vmatrix", "r", "\\left\\| \\begin{array}{rr} a & bb \\\\ ccc & d \\end{array} \\right\\|"],
];

for (const [name, option, expected] of matrices) {
  test(name + "* aligns every column and keeps its delimiters", () => {
    const input = "\\begin{" + name + "*}[" + option + "]a&bb\\\\[4pt]ccc&d\\end{" + name + "*}";
    const hwp = convertLatexToHwp(input);
    assert.doesNotMatch(hwp, /\[[lcr]\]/);
    assert.equal(convertHwpToLatex(hwp), expected);
  });
}

test("matrix options do not swallow bracketed cell content", () => {
  const hwp = convertLatexToHwp("\\begin{matrix}[r]&[0,1]\\end{matrix}");
  assert.equal(convertHwpToLatex(hwp), "\\begin{matrix} [r] & [0,1] \\end{matrix}");
  const starred = convertLatexToHwp("\\begin{matrix*}[0,1]&x\\end{matrix*}");
  assert.equal(convertHwpToLatex(starred), "\\begin{matrix} [0,1] & x \\end{matrix}");
});
