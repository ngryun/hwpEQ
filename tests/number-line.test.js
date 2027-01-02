const { test } = require("node:test");
const assert = require("node:assert/strict");
const { solve, intersect, exact, words, figure } = require("../js/number-line");
const { linePresets } = require("../js/teacher-graph");
const { constant } = require("../js/graph-math");

const said = source => words(solve(source)) || "없음";

test("inequalities are solved as the teacher wrote them, solved or not", () => {
  for (const [source, expected] of [
    ["x > -1", "x > −1"],
    ["x <= 3", "x ≤ 3"],
    ["x ≥ −1/2", "x ≥ −1/2"],
    ["-2 <= x < 5", "−2 ≤ x < 5"],
    ["5 > x >= -2", "−2 ≤ x < 5"],
    ["2x - 1 < 5", "x < 3"],
    ["3x - 1 >= 0", "x ≥ 1/3"],
    ["-x/2 + 1 > 0", "x < 2"],
    ["2x - 1 < x + 3 <= 3x + 5", "−1 ≤ x < 4"],
    ["x \\le 3", "x ≤ 3"],
    ["x \\geq -\\frac{1}{2}", "x ≥ −1/2"],
    ["\\left(x-1\\right) \\lt 2", "x < 3"],
    ["x < 1000", "x < 1000"],
    ["0.001x > 2", "x > 2000"],
    ["x = 2", "x = 2"],
    ["x != 2", "x < 2 또는 x > 2"],
    ["x < x", "없음"],
    ["x <= x", "모든 실수"]
  ]) {
    assert.equal(said(source), expected, source);
  }
});

test("quadratics and absolute values give the intervals and the roots of a textbook", () => {
  for (const [source, expected] of [
    ["x^2 - x - 6 > 0", "x < −2 또는 x > 3"],
    ["x^2 - x - 6 <= 0", "−2 ≤ x ≤ 3"],
    ["x^2 - 2x - 1 < 0", "1−√2 < x < 1+√2"],
    ["x^2 + x - 1 >= 0", "x ≤ (−1−√5)/2 또는 x ≥ (−1+√5)/2"],
    ["2x^2 >= 1", "x ≤ −√2/2 또는 x ≥ √2/2"],
    ["x(x-pi) < 0", "0 < x < π"],
    // A double root is one point, or the one point left out.
    ["x^2 - 4x + 4 >= 0", "모든 실수"],
    ["(x-1)^2 > 0", "x < 1 또는 x > 1"],
    ["(3x-1)^2 <= 0", "x = 1/3"],
    ["x^2 + 1 > 0", "모든 실수"],
    ["x^2 + 1 < 0", "없음"],
    ["|x - 1| <= 2", "−1 ≤ x ≤ 3"],
    ["|2x - 3| < 5", "−1 < x < 4"],
    ["|x| > 2", "x < −2 또는 x > 2"]
  ]) {
    assert.equal(said(source), expected, source);
  }
});

test("other functions are searched: touching roots, poles, ends of a domain and overflow", () => {
  for (const [source, expected] of [
    ["x^3 - x > 0", "−1 < x < 0 또는 x > 1"],
    ["x^4 - 5x^2 + 4 < 0", "−2 < x < −1 또는 1 < x < 2"],
    ["(x-1)^2(x+2) > 0", "−2 < x < 1 또는 x > 1"],
    ["(3x-1)^2(x+2) > 0", "−2 < x < 1/3 또는 x > 1/3"],
    ["(3x-1)^2(x+2) >= 0", "x ≥ −2"],
    // Where the denominator is zero there is no value, whichever way the sign goes.
    ["(x-1)/(x+2) >= 0", "x < −2 또는 x ≥ 1"],
    ["1/x < 1", "x < 0 또는 x > 1"],
    ["1/x^2 > 0", "x < 0 또는 x > 0"],
    ["1/(3x-1) > 0", "x > 1/3"],
    ["sqrt(x) >= 0", "x ≥ 0"],
    ["sqrt(x) > 1", "x > 1"],
    ["log_2(x) <= 3", "0 < x ≤ 8"],
    // 2^x is beyond the largest number long before the search ends, and still greater than 8.
    ["2^x > 8", "x > 3"],
    ["10^x >= 100", "x ≥ 2"],
    ["floor(x) > 0.5", "x ≥ 1"]
  ]) {
    assert.equal(said(source), expected, source);
  }
});

test("what a number line cannot show is refused with a reason", () => {
  for (const [source, reason] of [
    ["x", /부등호/], ["", /부등호/], ["x >", /괄호/], ["> 2", /괄호/], ["x + y > 1", /x만/], ["3 > 2", /x가 들어간/],
    ["a < x", /x만 쓸 수/], ["sin(x) > 1/2", /여러 구간/], ["x > " + "1".repeat(180), /180자/], ["x > 1; alert(1)", /괄호/]
  ]) {
    assert.throws(() => solve(source), reason, source);
  }
});

test("sets meet with their ends open or closed", () => {
  const meet = (a, b) => words(intersect(solve(a), solve(b))) || "없음";
  assert.equal(meet("x > -1", "x <= 3"), "−1 < x ≤ 3");
  assert.equal(meet("x >= 2", "x <= 2"), "x = 2");
  assert.equal(meet("x > 2", "x <= 2"), "없음");
  assert.equal(meet("x < -1", "x >= 2"), "없음");
  assert.equal(meet("x^2 - x - 6 <= 0", "x^2 - 1 > 0"), "−2 ≤ x < −1 또는 1 < x ≤ 3");
  assert.equal(meet("x != 0", "-1 <= x <= 1"), "−1 ≤ x < 0 또는 0 < x ≤ 1");
  assert.deepEqual(intersect(solve("x > -1"), solve("x <= 3")), [{ lo: -1, hi: 3, loIn: false, hiIn: true }]);
  // A letter stands for a value where the teacher gave it one.
  assert.equal(words(solve("1 <= x < 5/2"), "t", value => value === 2.5 ? "a" : ""), "1 ≤ t < a");
});

test("a value found by searching is the number a textbook would print", () => {
  for (const [value, text] of [
    [3, "3"], [-.5, "-1/2"], [1 / 3 + 1e-13, "1/3"], [-7 / 12, "-7/12"], [-1e-17, "0"], [2.5, "5/2"],
    [Math.SQRT2 - 1e-13, "sqrt(2)"], [-Math.sqrt(3) / 2, "-sqrt(3)/2"], [2 * Math.sqrt(3), "2sqrt(3)"],
    [(1 + Math.sqrt(5)) / 2, "(1+sqrt(5))/2"], [1 - Math.SQRT2, "1-sqrt(2)"],
    [Math.PI / 3, "pi/3"], [-5 * Math.PI / 6, "-5pi/6"], [.1234567, "0.123"], [Math.E ** 3, "20.086"]
  ]) {
    assert.equal(exact(value).text, text, String(value));
  }
  // The same place, however it was reached.
  assert.equal(exact(1 / 3 + 1e-13).value, 1 / 3);
  assert.equal(exact(Math.SQRT2 - 1e-13).value, Math.SQRT2);
});

const W = 227, size = 12;
const type = source => ({ w: [...source].length * size / 2, up: size * .72, down: size * .22, ink: [], source });
const row = (source, label = "", names = []) => ({ set: solve(source), label, names });
const draw = (rows, more) => figure({ W, size, rows, ...more }, type);
const texts = made => made.labels.map(label => label.box.source);

test("each row runs at its own height between ○ and ●, and the shared part is marked under the lowest", () => {
  const made = draw([row("x > -1", "㉠"), row("x <= 3", "㉡")]);
  const [axis, first, second] = made.strokes, [open, closed] = made.dots;
  assert.deepEqual([open.value, open.closed, closed.value, closed.closed], [-1, false, 3, true]);
  // The two values sit a third and two thirds of the way along, whatever they are.
  const [from, to] = [first.path.at(-2), second.path[0]];
  assert.ok(Math.abs(open.x - (from + 2 * to) / 3) < 1e-9 && Math.abs(closed.x - (2 * from + to) / 3) < 1e-9);
  // x > −1 rises from −1 and runs off to the right; x ≤ 3 comes in from the left and drops at 3.
  const y1 = first.path[3], y2 = second.path[1], axisY = made.axisY;
  assert.deepEqual(first.path, [open.x, axisY, open.x, y1, from, y1]);
  assert.deepEqual(second.path, [to, y2, closed.x, y2, closed.x, axisY]);
  assert.ok(y1 < y2 && y2 < axisY && axis.path[1] === axisY && axis.path[3] === axisY);
  assert.deepEqual(made.fills, [[open.x, y2, closed.x, axisY]]);
  assert.deepEqual(texts(made), ["-1", "3", "㉠", "㉡", "x"]);
  // Nothing leaves the paper, and the paper is no taller than what is on it.
  for (const label of made.labels) {
    assert.ok(label.x >= 0 && label.x + label.box.w <= W && label.y - label.box.up >= 0 && label.y + label.box.down <= made.H);
  }
  assert.ok(made.H > axisY + size && made.H < axisY + 2.5 * size && made.arrow[0] < W);
  // A label sits on its own line, clear of the line that comes down from the row above.
  const [, , high, low] = made.labels;
  assert.ok(high.y < y1 && low.y < y2 && low.y - low.box.up > y1);
  assert.ok(low.x + low.box.w < open.x - 2 || low.x > open.x + 2);
});

test("one row is drawn without a shared part, and a solution in two pieces at one height", () => {
  const made = draw([row("x^2 - x - 6 > 0")]);
  assert.equal(made.fills.length, 0);
  assert.equal(made.strokes.length, 3);
  // Left of −2 the line comes in and drops; right of 3 it rises and runs off: both at one height.
  assert.equal(made.strokes[1].path[1], made.strokes[2].path[3]);
  assert.ok(made.strokes[1].path[1] < made.axisY);
  assert.deepEqual(made.dots.map(dot => [dot.value, dot.closed]), [[-2, false], [3, false]]);
  // A bounded interval comes down at both ends.
  const between = draw([row("|x - 1| <= 2")]), bridge = between.strokes[1].path;
  assert.equal(bridge.length, 8);
  assert.deepEqual([bridge[1], bridge[7]], [between.axisY, between.axisY]);
});

test("ends that meet, single points and rows with nothing in common", () => {
  const point = draw([row("x >= 2"), row("x <= 2")]);
  assert.deepEqual(point.dots.map(dot => [dot.value, dot.closed]), [[2, true]]);
  assert.equal(point.fills.length, 0);
  // ● only where every row that ends there includes the value.
  assert.deepEqual(draw([row("x > 2"), row("x <= 2")]).dots.map(dot => dot.closed), [false]);
  assert.equal(draw([row("x < -1"), row("x >= 2")]).fills.length, 0);
  assert.equal(draw([row("x > -1"), row("x <= 3")], { common: "none" }).fills.length, 0);
  // A row without a solution leaves nothing to share, and a single point is only its dot.
  assert.equal(draw([row("x > -1"), row("x^2 < -1")]).fills.length, 0);
  const alone = draw([row("(x-1)^2 <= 0")]);
  assert.deepEqual([alone.strokes.length, alone.dots.length, alone.dots[0].closed], [1, 1, true]);
  // Two pieces in common are two marks.
  assert.equal(draw([row("x^2 - x - 6 <= 0"), row("x^2 - 1 > 0")]).fills.length, 2);
  // With nothing on it, it is still a line with its name.
  assert.deepEqual(texts(draw([])), ["x"]);
  assert.deepEqual([draw([], { axis: "", arrow: false }).labels.length, draw([], { axis: "", arrow: false }).arrow], [0, null]);
});

test("a letter stands for a value, and other values can be marked", () => {
  const made = draw([row("x >= 1"), row("x < 5/2", "", ["a"])], { marks: [{ value: 0, name: "", mark: "tick" }, { value: 4, name: "b", mark: "open" }] });
  assert.deepEqual(texts(made), ["0", "1", "a", "b", "x"]);
  assert.deepEqual(made.dots.map(dot => [dot.value, dot.closed]), [[1, true], [2.5, false], [4, false]]);
  assert.equal(made.given.get(2.5), "a");
  // Four values, evenly apart, in order.
  const xs = made.labels.slice(0, 4).map(label => label.x + label.box.w / 2);
  assert.ok(Math.abs((xs[1] - xs[0]) - (xs[3] - xs[2])) < 1e-9 && xs[0] < xs[1]);
  // The second letter of a row belongs to its larger end.
  assert.deepEqual(texts(draw([row("-1 < x < 3", "", ["", "k"])])), ["-1", "k", "x"]);
  // Fractions and roots are label source for the typesetter.
  assert.deepEqual(texts(draw([row("2x^2 >= 1")])).slice(0, 2), ["-sqrt(2)/2", "sqrt(2)/2"]);
});

test("to scale, values keep their distances and what lies beyond the paper runs off it", () => {
  const scale = { min: -4, max: 5, ticks: [-4, -3, -2, -1, 0, 1, 2, 3, 4, 5], numbers: true };
  const made = draw([row("-2 < x <= 3")], { scale });
  const [low, high] = made.dots;
  const unit = (high.x - low.x) / 5;
  // Ten ticks a unit apart, numbered except where a value of the row already stands.
  const marks = made.strokes.filter(stroke => stroke.path.length === 4 && stroke.path[0] === stroke.path[2]);
  assert.equal(marks.length, 10);
  assert.ok(Math.abs(marks[1].path[0] - marks[0].path[0] - unit) < 1e-9 && Math.abs(marks[2].path[0] - low.x) < 1e-9);
  assert.deepEqual(texts(made).sort((a, b) => a - b), ["-4", "-3", "-2", "-1", "0", "1", "2", "3", "4", "5", "x"].sort((a, b) => a - b));
  assert.equal(texts(draw([row("-2 < x <= 3")], { scale: { ...scale, numbers: false } })).length, 3);
  // x > −10 starts left of the paper: no riser, no circle, no number.
  const off = draw([row("x > -10"), row("x <= 9")], { scale });
  assert.equal(off.dots.length, 0);
  assert.ok(off.strokes.filter(stroke => stroke.width === 1).every(stroke => stroke.path.length === 4));
  assert.equal(off.fills.length, 1);
  // Entirely beyond it, nothing is drawn for the row.
  assert.equal(draw([row("x > 7")], { scale }).strokes.filter(stroke => stroke.width === 1).length, 0);
});

test("points on a numbered line are named above it", () => {
  const marks = [{ value: -2.5, name: "A", mark: "dot" }, { value: -1, name: "B", mark: "dot" }, { value: 2, name: "", mark: "dot" }];
  const scale = { min: -4, max: 4, ticks: [-4, -3, -2, -1, 0, 1, 2, 3, 4], numbers: true };
  const made = figure({ W: 302, size, rows: [], marks, scale, axis: "" }, type);
  const texts = made.labels.map(label => [label.box.w, label.y < made.axisY ? "over" : "under"].join());
  for (const name of ["A", "B"]) assert.ok(texts.includes([type(name).w, "over"].join()), name);
  // Every number of the scale stays under the line, −1 under B too.
  assert.equal(made.labels.filter(label => label.y > made.axisY).length, 9);
  assert.equal(made.dots.length, 3);
  assert.ok(made.axisY > 12 && made.H < 60);
  // Without the numbers a name goes under its point, as the value of a boundary does.
  const bare = figure({ W: 302, size, rows: [], marks, scale: { ...scale, numbers: false }, axis: "" }, type);
  assert.ok(bare.labels.every(label => label.y > bare.axisY));
});

test("every example solves and fits a strip of paper", () => {
  for (const [name, items, view = {}] of linePresets) {
    const rows = items.filter(item => item.kind === "range").map(item => row(item.text, item.label, item.names.split(",")));
    const marks = items.filter(item => item.kind === "mark").map(item => ({ value: constant(item.x), name: item.name, mark: item.mark }));
    assert.ok(rows.length || marks.length, name);
    const scale = view.scale && { min: view.span[0], max: view.span[1], ticks: [], numbers: view.numbers };
    for (const width of [113, 227, 529]) {
      const made = figure({ W: width, size, rows, marks, scale }, type);
      assert.equal(made.dots.length >= marks.length, true, name);
      assert.ok(made.H >= 20 && made.H <= 110, name);
      for (const dot of made.dots) assert.ok(dot.x > 0 && dot.x < width, name);
    }
  }
});
