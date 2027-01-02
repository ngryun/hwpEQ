const { test } = require("node:test");
const assert = require("node:assert/strict");
const { frequencies, chart } = require("../js/stat-chart");
const { statPresets } = require("../js/teacher-graph");

const size = 12;
const type = source => ({ w: String(source).length * 6, up: 9, down: 3, ink: [] });
const made = (values, more) => chart({
  W: 227, H: 189, size, start: 10, width: 10, series: values.map((list, k) => ({ values: list, label: "" })), ...more
}, type);
const near = (a, b, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, a + " ≠ " + b);

test("frequencies are read from a list, whole or not", () => {
  assert.deepEqual(frequencies("2, 5, 9, 7, 4"), [2, 5, 9, 7, 4]);
  assert.deepEqual(frequencies(" 3 0  12 "), [3, 0, 12]);
  assert.deepEqual(frequencies("0.05, 1/4, .5"), [0.05, 0.25, 0.5]);
  for (const wrong of ["", "  ", "2, -1", "2, a", "3, 1/0", Array(21).fill(1).join(",")]) {
    assert.throws(() => frequencies(wrong), /도수|계급/, wrong);
  }
});

test("a histogram stands its bars side by side, as tall as their frequencies", () => {
  const values = [2, 5, 9, 7, 4, 1], { fills, plot: [x0, y0, x1, y1], top, strokes, dots } = made([values]);
  assert.equal(top, 10);
  assert.equal(fills.length, 6);
  assert.equal(dots.length, 0);
  fills.forEach(({ path }, k) => {
    near((y1 - path[3]) / (y1 - y0), values[k] / top);
    near(path[4] - path[0], (x1 - x0) / 8);
    if (k) near(path[0], fills[k - 1].path[4]);
    assert.ok(path[0] > x0 && path[4] < x1 && path[3] >= y0);
  });
  // One class of room before the first bar and after the last.
  near(fills[0].path[0] - x0, (x1 - x0) / 8);
  near(x1 - fills[5].path[4], (x1 - x0) / 8);
  assert.ok(strokes.some(({ path }) => path.length === 6 && path[0] === x0 && path[5] === y1), "axes");
  assert.equal(made([[3, 0, 4]]).fills.length, 2);
});

test("a frequency polygon comes down to the axis half a class beyond each end", () => {
  const values = [1, 4, 8, 10, 5, 2], { fills, strokes, dots, plot: [x0, y0, x1, y1], top } = made([values], { kind: "polygon" });
  assert.equal(fills.length, 0);
  assert.equal(dots.length, 6);
  const { path } = strokes.find(stroke => stroke.path.length === 16), each = (x1 - x0) / 8;
  near(path[0], x0 + each / 2);
  near(path[14], x1 - each / 2);
  assert.equal(path[1], y1);
  assert.equal(path[15], y1);
  values.forEach((value, k) => {
    near(path[2 * k + 2], x0 + (k + 1.5) * each);
    near((y1 - path[2 * k + 3]) / (y1 - y0), value / top);
    near(dots[k].y, path[2 * k + 3]);
  });
  const both = made([values], { kind: "both" });
  assert.equal(both.fills.length, 6);
  assert.equal(both.dots.length, 6);
});

test("the scale of frequencies is in round steps that hold the largest", () => {
  const tops = list => made([list]).top;
  assert.equal(tops([1, 2, 3]), 3);
  assert.equal(tops([2, 5, 9, 7]), 10);
  assert.equal(tops([12, 31, 24]), 40);
  assert.equal(tops([120, 310]), 400);
  assert.equal(tops([]), 1);
  near(tops([0.05, 0.2, 0.35, 0.3, 0.1]), 0.4);
  assert.equal(made([[2, 9]], { step: 5 }).top, 10);
  assert.equal(made([[2, 9]], { step: 3 }).top, 9);
  assert.throws(() => made([[500]], { step: 1 }), /눈금 간격/);
  const texts = made([[0.05, 0.35]]).labels.map(label => label.box.w / 6);
  assert.ok(texts.every(Number.isInteger));
  // Each label is at most as long as "0.4" or the class ends: nothing like 0.30000000000000004.
  assert.ok(Math.max(...texts) <= 3, String(texts));
});

test("classes that begin at 0 do not write 0 twice", () => {
  // How many numbers stand under the axis, each of one figure here.
  const under = drawn => drawn.labels.filter(label => label.box.w === 6 && label.y > drawn.plot[3]).length;
  const bars = made([[3, 6, 4]], { start: 0, width: 2 }), { plot: [x0, , x1] } = bars;
  // Bars alone stand against the axis: 0 at the corner, then 2, 4, 6.
  near(bars.fills[0].path[0], x0);
  near(bars.fills[0].path[4] - bars.fills[0].path[0], (x1 - x0) / 4);
  assert.equal(under(bars), 4);
  // A polygon keeps its room at the left: 0 under the first class, none at the corner.
  const polygon = made([[3, 6, 4]], { start: 0, width: 2, kind: "polygon" });
  near(polygon.strokes.find(stroke => stroke.path.length === 10).path[0], polygon.plot[0] + (polygon.plot[2] - polygon.plot[0]) / 10);
  assert.equal(under(polygon), 4);
  // Classes from 2: the corner's 0, then 2, 4, 6, 8.
  assert.equal(under(made([[3, 6, 4]], { start: 2, width: 2 })), 5);
});

test("two sets of data are told apart by their lines and named", () => {
  const { strokes, labels, dots } = chart({
    W: 302, H: 227, size, start: 50, width: 10, kind: "polygon", names: ["(점)", "(상대도수)"],
    series: [{ values: [0.1, 0.4, 0.5], label: "A" }, { values: [0.2, 0.5, 0.3], label: "B" }]
  }, type);
  const curves = strokes.filter(stroke => stroke.path.length === 10);
  assert.deepEqual(curves.map(stroke => stroke.dash), [undefined, "dash"]);
  assert.equal(dots.length, 6);
  // A short piece of each line beside its name.
  assert.deepEqual(strokes.filter(stroke => stroke.width === 1.1 && stroke.path.length === 4).map(stroke => stroke.dash).sort(), ["dash", undefined]);
  for (const text of ["A", "B", "(점)", "(상대도수)", "50", "80"]) assert.ok(labels.some(label => label.box.w === type(text).w), text);
});

test("a chart refuses what it cannot draw", () => {
  assert.throws(() => made([[1, 2]], { width: 0 }), /계급의 크기/);
  assert.throws(() => made([[1, 2]], { start: NaN }), /첫 계급/);
  assert.throws(() => chart({ W: 60, H: 60, size, start: 0, width: 1, series: [{ values: [1], label: "" }] }, type), /너무 작습니다/);
});

test("every example draws inside the picture, at any paper size", () => {
  for (const [name, items, view] of statPresets) {
    const series = items.map(item => ({ values: frequencies(item.values), label: item.label }));
    for (const [W, H] of [[151, 113], [227, 189], [529, 756]]) {
      const drawn = chart({ W, H, size, start: +view.start, width: +view.width, series, kind: view.chart, names: view.names }, type);
      for (const { path } of [...drawn.fills, ...drawn.strokes]) {
        path.forEach((value, k) => assert.ok(value >= 0 && value <= (k % 2 ? H : W), name));
      }
      for (const { box, x, y } of drawn.labels) assert.ok(x >= 0 && x + box.w <= W + .5 && y - box.up >= 0 && y + box.down <= H, name + " " + W);
    }
  }
});
