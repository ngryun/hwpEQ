const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const converter = require("./load-converter");

const filename = path.join(__dirname, "../js/worksheet-parser.js");
const { parse } = vm.runInNewContext(fs.readFileSync(filename, "utf8") + "\nworksheetParser", { ...converter }, { filename });

// Compare content independently of the VM realm and the preview renderer.
function lines(document) {
  return Array.from(document.rows, row => row.map(run => run.text ?? run.hwp).join(""));
}

test("school questions preserve Korean, spacing, literal dollars and mixed inline and display math", () => {
  const doc = parse("### **1.** 가격은 \\$5. $x$와 \\(y\\)의 합을 구하시오.\r\n\r\n$$\\frac{1}{2}$$\r\n\\[\ny=2\n\\]");
  assert.deepEqual(lines(doc), ["1. 가격은 $5. x와 y의 합을 구하시오.", "", "{1} over {2}", "y = 2"]);
  assert.equal(doc.count, 4);
  assert.equal(doc.rows[2][0].latex, "\\frac{1}{2}");
});

test("AI code fences and bare multiline matrix environments become individual equation objects", () => {
  const matrix = "\\begin{pmatrix}\n1 & 2 \\\\\n3 & 4\n\\end{pmatrix}";
  for (const language of ["tex", "math", "latex"]) {
    const doc = parse(["행렬과 분수", matrix, "```" + language, "\\frac{1}{3}", "```"].join("\n"));
    assert.deepEqual(lines(doc), ["행렬과 분수", "pmatrix{1 & 2 # 3 & 4}", "{1} over {3}"]);
    assert.equal(doc.count, 2);
  }
  const wrapped = ["```latex", "\\[x=1\\]", "\\[y=2\\]", "```"].join("\n");
  assert.deepEqual(lines(parse(wrapped)), ["x = 1", "y = 2"]);
});

test("unclosed or empty math cannot be exported as partial equations", () => {
  for (const source of ["$x\n다음 줄$", "문제 \\(x", "$$x", "x\\]", "\\begin{matrix}x", "$ $"]) {
    assert.throws(() => parse(source), /수식/);
  }
});

test("answers, solutions and old teacher markers are converted as written, never hidden", () => {
  const source = "**1번** $x$\n**정답**: $1$\n[[교사용]]\n해설: $2$\n[[/교사용]]\n### 정답 및 해설\n1. $3$";
  const doc = parse(source);
  assert.deepEqual(lines(doc), ["1번 x", "정답: 1", "[[교사용]]", "해설: 2", "[[/교사용]]", "정답 및 해설", "1. 3"]);
  assert.equal(doc.count, 4);
});

test("a picture takes the paragraph of its marker, and a missing or inline marker is reported", () => {
  const source = "1. $x$\n① \n[[그래프 1]]\n2. $y$";
  const graph = { png: new Uint8Array([1, 2]), width: 90, height: 80 };
  const doc = parse(source, { graphs: new Map([[1, graph]]) });
  assert.equal(doc.rows[2][0], graph);
  assert.deepEqual([lines(doc)[0], lines(doc)[3]], ["1. x", "2. y"]);
  assert.equal(doc.count, 2);
  assert.throws(() => parse(source), /그래프 1/);
  assert.throws(() => parse("첨부 [[그래프 1]]"), /별도/);
});

test("choice layout respects measured width, keeps formulas whole and can be disabled", () => {
  const options = ["① $a$", "② $b$", "③ $c$", "④ $d$", "⑤ $e$"];
  const measure = run => run.text ? 15 : 110;
  const compact = parse(options.join(" "), { measure });
  assert.deepEqual(lines(compact), lines(parse(options.join("\n"), { measure })));
  assert.deepEqual(lines(compact).map(row => row.replace(/\s+/g, " ")), ["① a ② b", "③ c ④ d", "⑤ e"]);
  assert.equal(compact.count, 5);
  assert.equal(parse(options.join("\n"), { align: false }).rows.length, 5);
  assert.equal(parse(options.join(" "), { measure: () => 250 }).rows.length, 5);
  assert.match(lines(parse("① 해는 $a$ 이다. ② 해는 $b$ 이다.")).join(" "), /해는 a 이다\..*해는 b 이다\./);
});
