const { test } = require("node:test");
const assert = require("node:assert/strict");
const { evaluateFormula, convertLatexToHwp } = require("./load-converter");
const katex = require("../vendor/katex/katex.min.js");

const tex = String.raw;
const square = { rows: 2, cols: 2, align: "cc", left: "[", right: "]" };

function check(latex, layout, expected, hwp) {
  const result = evaluateFormula({ latex }, layout, katex);
  assert.equal(result.latex, expected);
  assert.equal(result.valid, true);
  assert.equal(convertLatexToHwp(result.latex), hwp);
  return result;
}

// Decoder outputs from isolated Hancom and KaTeX images, before cleanup.
const brace = tex`\left\{ a \, b \atop c \, d \right\}`;
const norm = tex`\left\| \begin{array} { l } { a \, b } \\ { c \, d } \\ \end{array} \right\|`;

test("two visible columns restore a brace matrix decoded as atop", () => {
  check(brace, { ...square, left: "\\{", right: "\\}" },
    tex`\begin{Bmatrix}a & b\\c & d\end{Bmatrix}`, "LEFT { matrix{a & b # c & d} RIGHT }");
});

test("a one-column array with spaced pairs recovers both columns inside double bars", () => {
  check(norm, { ...square, left: "\\|", right: "\\|" },
    tex`\begin{Vmatrix}a & b\\c & d\end{Vmatrix}`, "LEFT VERT matrix{a & b # c & d} RIGHT VERT");
});

test("a narrow gap between a value and its condition still forms two cases columns", () => {
  const result = check(tex`\left\{ \begin{matrix} { a \, x > 0 } \\ { b \, x < 0 } \\ \end{matrix} \right.`,
    { rows: 2, cols: 1, align: "c", left: "\\{", right: "." },
    tex`\begin{cases}a & x>0\\b & x<0\end{cases}`, "cases{a & x > 0 # b & x < 0}");
  assert.equal(result.cols, 2);
});

test("source bars restore a determinant decoded as an unfenced array", () => {
  check(tex`\begin{array} { l l l } { x } & { y } & { 1 } \\ { 2 } & { - 3 } & { 1 } \\ { - 1 } & { 4 } & { 1 } \\ \end{array}`,
    { rows: 3, cols: 3, align: "ccc", left: "|", right: "|" },
    tex`\begin{vmatrix}x & y & 1\\2 & -3 & 1\\-1 & 4 & 1\end{vmatrix}`,
    "dmatrix{x & y & 1 # 2 & -3 & 1 # -1 & 4 & 1}");
});

test("a centered determinant overrides a left-aligned guess even with explicit bars", () => {
  const latex = tex`\left|\begin{array}{lll}1&x&x^2\\1&y&y^2\\1&z&z^2\end{array}\right|`;
  check(latex, { rows: 3, cols: 3, align: "ccc", left: "|", right: "|" },
    tex`\begin{vmatrix}1 & x & x^2\\1 & y & y^2\\1 & z & z^2\end{vmatrix}`,
    "dmatrix{1 & x & x^{2} # 1 & y & y^{2} # 1 & z & z^{2}}");
});

test("an angle matrix keeps left and right column alignment in both output formats", () => {
  check(tex`\left\langle\begin{matrix}{a}&{b}\\{c}&{d}\\\end{matrix}\right\rangle`,
    { ...square, align: "lr", left: "\\langle", right: "\\rangle" },
    tex`\left\langle\begin{array}{lr}a & b\\c & d\end{array}\right\rangle`,
    "LEFT < matrix{lcol{a # c} rcol{~ b # ~ d}} RIGHT >");
});

test("only an inconclusive column falls back to the model's alignment", () => {
  check(tex`\left[\begin{array}{rr}1&23\\4&567\end{array}\right]`,
    { ...square, uncertainColumns: [1] },
    tex`\left[\begin{array}{cr}1 & 23\\4 & 567\end{array}\right]`,
    "bmatrix{col{1 # 4} rcol{~ 23 # ~ 567}}");
});

test("right-aligned numeric columns retain their signs and double bars", () => {
  check(tex`\left\| \begin{array} { c c c } { 3 } & { 4 5 6 } & { - 1 2 } \\ { 1 2 3 } & { 7 } & { 0 } \\ { - 8 } & { 9 2 } & { 1 0 3 } \\ \end{array} \right\|`,
    { rows: 3, cols: 3, align: "rrr", left: "\\|", right: "\\|" },
    tex`\left\|\begin{array}{rrr}3 & 456 & -12\\123 & 7 & 0\\-8 & 92 & 103\end{array}\right\|`,
    "LEFT VERT matrix{rcol{3 # 123 # -8} rcol{~ 456 # ~ 7 # ~ 92} rcol{~ -12 # ~ 0 # ~ 103}} RIGHT VERT");
});

test("without layout, thin spaces alone do not imply missing columns", () => {
  check(norm, null, tex`\left\|\begin{array}{l}{a\,b}\\{c\,d}\\\end{array}\right\|`,
    "LEFT VERT lpile{{a ` b} # {c ` d}} RIGHT VERT");
});

test("nested matrices keep their own separators and request a retry", () => {
  const nested = tex`\begin{bmatrix}\begin{pmatrix}a & b\\c & d\end{pmatrix} & x\\y & z\end{bmatrix}`;
  const result = check(nested, square, nested, "bmatrix{pmatrix{a & b # c & d} & x # y & z}");
  assert.equal(result.retry, true);
});

test("brackets at the start of a row preserve the interval as cell content", () => {
  check(tex`\left( \begin{matrix} { a } \\ { b } \\ { [ 0 , 1 ] } \\ \end{matrix} \right)`,
    { rows: 3, cols: 1, align: "c", left: "(", right: ")" },
    tex`\begin{pmatrix}a\\b\\{[0,1]}\end{pmatrix}`, "pmatrix{a # b # {[0 , 1]}}");
});

test("column recovery leaves thin spaces inside nested fractions and roots intact", () => {
  check(tex`\begin{matrix}{\frac{1}{\sqrt{x\,y}+\frac{1}{z}}\,b}\\{c\,d}\end{matrix}`, square,
    tex`\begin{bmatrix}\frac{1}{\sqrt{x\,y} + \frac{1}{z}} & b\\c & d\end{bmatrix}`,
    "bmatrix{{1} over {sqrt{x ` y} + {1} over {z}} & b # c & d}");
});

test("consistent row widths repair short and long array declarations without layout", () => {
  for (const spec of ["c", "ccc"]) {
    check(tex`\left[\begin{array}{${spec}}3 & 456\\123 & 7\end{array}\right]`, null,
      tex`\left[\begin{array}{cc}3 & 456\\123 & 7\end{array}\right]`,
      "bmatrix{col{3 # 123} col{~ 456 # ~ 7}}");
  }
});

test("spaced operator names and stacked limits normalize to native commands", () => {
  check(tex`\underset { x \to 0 } { \operatorname * { l i m } } \frac { \mathrm { s i n } (x) } { x }`, null,
    tex`\lim_{x\to0}\frac{\sin(x)}{x}`, "lim_{x -> 0} {sin(x)} over {x}");
  check(tex`\overset { n } { \underset { i = 1 } { \sum } } i ^ 2`, null,
    tex`\sum_{i = 1}^{n}i^2`, "sum_{i = 1}^{n} i^{2}");
});

test("a relational command next to a digit can start a condition in a narrow cases layout", () => {
  for (const gap of ["&", "\\,"]) {
    check(tex`\begin{array}{l}x${gap}x<0\\y${gap}x\geq 0\end{array}`,
      { rows: 2, cols: 1, align: "c", left: "\\{", right: "." },
      tex`\begin{cases}x & x<0\\y & x\geq0\end{cases}`, "cases{x & x < 0 # y & x GEQ 0}");
  }
});

test("a bare numeric interval after a line break isn't optional row height", () => {
  check(tex`\begin{pmatrix}x\\[0,1]\end{pmatrix}`, null,
    tex`\begin{pmatrix}x\\{[0,1]}\end{pmatrix}`, "pmatrix{x # {[0 , 1]}}");
});

test("an augmented matrix keeps the internal vertical rule and both blocks in HWP", () => {
  const { convertHwpToLatex } = require("./load-converter");
  const latex = tex`\left[\begin{array}{cc|c}1 & -2 & 3\\0 & 1 & 4\end{array}\right]`;
  const expected = "LEFT [ LEFT . matrix{1 & -2 # 0 & 1} RIGHT | ~ matrix{3 # 4} RIGHT ]";
  check(latex, null, latex, expected);
  check(latex.replace("cc|c", "ccc"), { ...square, cols: 3, align: "ccc", separator: 2 }, latex, expected);
  const roundTrip = convertHwpToLatex(expected);
  assert.match(roundTrip, /\\right\|/);
  assert.doesNotThrow(() => katex.renderToString(roundTrip));
  assert.equal(convertLatexToHwp(roundTrip), expected);
});

test("small matrices and sized delimiters keep their intended HWP structure", () => {
  check(tex`\left\parallel\begin{smallmatrix}a&b\\c&d\end{smallmatrix}\right\parallel`, null,
    tex`\left\|\begin{matrix}a & b\\c & d\end{matrix}\right\|`, "LEFT VERT matrix{a & b # c & d} RIGHT VERT");
  check(tex`\left\lbrack \text { if true } \right\rbrack`, null,
    tex`\left[\text{if true}\right]`, 'LEFT [ "if true" RIGHT ]');
});

test("a second pass fixes invalid LaTeX and prefers a matching grid over lower loss", async () => {
  const { recognizePreparedFormula } = require("./load-converter");
  for (const first of ["\\frac{", "x+1"]) {
    const prepared = { pixels: first, layout: square, retry: () => tex`\begin{matrix}1&2\\3&4\end{matrix}` };
    const result = await recognizePreparedFormula(prepared, new AbortController().signal,
      () => {}, async latex => ({ latex, loss: latex === first ? 0 : 0.8 }), katex);
    assert.equal(result.latex, tex`\begin{bmatrix}1 & 2\\3 & 4\end{bmatrix}`);
  }
});
