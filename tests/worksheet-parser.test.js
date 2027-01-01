const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const converter = require("./load-converter");

const filename = path.join(__dirname, "../js/worksheet-parser.js");
const { parse, sectionBreak } = vm.runInNewContext(fs.readFileSync(filename, "utf8") + "\nworksheetParser", { ...converter }, { filename });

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

test("student edition hides answers, solutions and inline teacher notes up to the next question", () => {
  const source = "**1번** $x$\n**정답**: $1$\n**해설**: $2$\n문제 2. $y$ [풀이] $3$\n[3번] $z$";
  const student = parse(source);
  assert.deepEqual(lines(student), ["1번 x", "문제 2. y", "[3번] z"]);
  assert.equal(student.count, 3);
  assert.equal(student.notes, 3);
  const teacher = parse(source, { teacher: true });
  assert.deepEqual(lines(teacher), ["1번 x", "정답: 1", "해설: 2", "문제 2. y [풀이] 3", "[3번] z"]);
  assert.equal(teacher.count, 6);
  assert.equal(teacher.notes, student.notes);
});

test("explicit teacher blocks can contain numbered steps and hidden graph references", () => {
  const source = "1. $x$\n[[교사용]]\n1. $x=3$\n[[그래프 1]]\n[[/교사용]]\n2. $y$";
  const student = parse(source);
  assert.deepEqual(lines(student), ["1. x", "2. y"]);
  assert.equal(student.notes, 2);
  const graph = { png: new Uint8Array([1, 2]), width: 90, height: 80 };
  const teacher = parse(source, { teacher: true, graphs: new Map([[1, graph]]) });
  assert.equal(teacher.rows[2][0], graph);
  assert.equal(teacher.rows[1][1].hwp, "x = 3");
  assert.equal(teacher.count, 3);
  assert.throws(() => parse(source, { teacher: true }), /그래프/);
  assert.throws(() => parse("첨부 [[그래프 1]]"), /별도/);
});

test("a numbered answer key stays hidden even when it repeats the question numbers", () => {
  for (const heading of ["[정답]", "### 정답 및 해설", "[정답 및 해설]"]) {
    const source = "1. $x$\n(2) $y$\n" + heading + "\n1. $3$\n2. $4$";
    assert.deepEqual(lines(parse(source)), ["1. x", "(2) y"]);
    assert.deepEqual(lines(parse(source, { teacher: true })).slice(-2), ["1. 3", "2. 4"]);
  }
  assert.deepEqual(lines(parse("1. $x$\n정답 ①\n(2) $y$\n정답 $4$")), ["1. x", "(2) y"]);
});

test("misplaced teacher markers never silently release notes", () => {
  for (const source of ["[[교사용]]\n비밀", "[[/교사용]]", "[[교사용]]\n[[교사용]]", "본문 [[교사용]]"]) {
    assert.throws(() => parse(source), /교사용/);
  }
});

test("a new photo or library item following an answer key starts a fresh section", () => {
  const source = "1. $x$\n정답: $3$\n";
  const combined = source + sectionBreak(source) + "수학 형성 평가\n1. $y$\n정답: $4$";
  assert.deepEqual(lines(parse(combined)), ["1. x", "수학 형성 평가", "1. y"]);
  assert.deepEqual(lines(parse(combined, {teacher: true})), ["1. x", "정답: 3", "수학 형성 평가", "1. y", "정답: 4"]);
  assert.equal(sectionBreak("1. $x$"), "");
  assert.equal(sectionBreak("[[교사용]]\n1. $x$"), "");
  assert.throws(() => parse("[[교사용]]\n[[본문]]\n정답: ③\n[[/교사용]]"), /교사용/);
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

test("one equation per line converts in both directions and preserves empty paragraphs", () => {
  const latex = parse("x+1\r\n\r\n\\frac{1}{3}", { mode: "latex" });
  assert.deepEqual(lines(latex), ["x + 1", "", "{1} over {3}"]);
  const hwp = parse("x+1\n\n{1} over {3}", { mode: "hwp" });
  assert.deepEqual(lines(hwp), ["x+1", "", "{1} over {3}"]);
  assert.equal(hwp.rows[2][0].latex, "\\frac{1}{3}");
  assert.equal(latex.count, 2);
  assert.equal(hwp.count, 2);
});

test("ordinary directions to write a solution survive answer filtering and spacing", () => {
  const source = "1. $x$의 풀이 과정을 쓰시오.\n풀이 과정을 제시하시오.\n- **정답:** ④\n\n2. $y$를 구하시오. 정답 ③";
  assert.deepEqual(lines(parse(source)), ["1. x의 풀이 과정을 쓰시오.", "풀이 과정을 제시하시오.", "", "2. y를 구하시오."]);
  assert.equal(parse(source).notes, 2);
  assert.equal(parse(source, { teacher: true }).notes, 2);
});
