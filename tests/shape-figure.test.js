const { test } = require("node:test");
const assert = require("node:assert/strict");
const { figure, kinds } = require("../js/shape-figure");
const { shapePresets } = require("../js/teacher-graph");

const size = 12;
const type = source => ({ w: String(source).length * 6, up: 9, down: 3, ink: [] });
const made = (kind, spec, W = 227, H = 189) => figure({ W, H, size, kind, ...spec }, type);
const near = (a, b, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, a + " ≠ " + b);
// The lengths of the sides of a closed outline.
const lengths = path => Array.from({ length: path.length / 2 - 1 }, (_, k) => Math.hypot(path[2 * k + 2] - path[2 * k], path[2 * k + 3] - path[2 * k + 1]));

test("a triangle is the one its sides and angles fix", () => {
  for (const [rule, values] of [["sss", "3, 4, 5"], ["sas", "3, 90, 4"], ["asa", "90, 4, 36.86989764584402"]]) {
    const { strokes, note } = made("triangle", { rule, values });
    const [ab, bc, ca] = lengths(strokes[0].path);
    near(ab / bc, 3 / 4, 1e-9);
    near(ca / bc, 5 / 4, 1e-9);
    assert.match(note, /AB = 3, BC = 4, CA = 5 · ∠A = 53\.13°, ∠B = 90°, ∠C = 36\.87°/);
    // A at the top, B at the bottom left, C at the bottom right.
    const [ax, ay, bx, by, cx, cy] = strokes[0].path;
    assert.ok(ay < by && bx < cx);
    near(by, cy);
  }
  assert.match(made("triangle", { rule: "asa", values: "50, 6, 60", names: "P, Q, R" }).note, /∠P = 70°, ∠Q = 50°, ∠R = 60°/);
  for (const [rule, values, why] of [["sss", "1, 2, 5", /가장 긴 변/], ["sss", "3, 4", /세 변/], ["sss", "3, 4, x", /세 변/],
    ["sas", "3, 180, 4", /끼인각/], ["asa", "100, 5, 90", /180°/], ["asa", "", /양 끝 각/]]) {
    assert.throws(() => made("triangle", { rule, values }), why, values);
  }
});

test("names, lengths and angles are written where they belong", () => {
  const plain = made("triangle", { values: "5, 7, 6", names: "" });
  assert.equal(plain.labels.length, 0);
  assert.equal(plain.strokes.length, 1);
  const full = made("triangle", { values: "5, 7, 6", names: "A, B, C", sides: "5 cm, , 6 cm", angles: "x, 57°, " });
  assert.equal(full.labels.length, 3 + 2 + 2);
  assert.equal(full.strokes.length, 1 + 2);
  // A right angle gets a square instead of an arc, and 90° is not written in it.
  const right = made("triangle", { rule: "sas", values: "3, 90, 4", names: "", angles: ", 90°, " });
  assert.equal(right.labels.length, 0);
  assert.equal(right.strokes[1].path.length, 6);
  assert.equal(made("triangle", { rule: "sas", values: "3, 90, 4", names: "", angles: ", x, " }).labels.length, 1);
  // Names sit outside the figure: A above the top corner, B left of and below its corner.
  const { strokes: [{ path }], labels } = made("triangle", { values: "5, 7, 6" });
  assert.ok(labels[0].y < path[1]);
  assert.ok(labels[1].x + labels[1].box.w < path[2] + 6 && labels[1].y > path[3] - 3);
});

test("a polygon runs through the corners it is given", () => {
  const { strokes, labels } = made("polygon", { points: "(1.5,3), (0,0), (5,0), (6.5,3)", names: "A, B, C, D", diagonals: "all" });
  const [ab, bc, cd, da] = lengths(strokes[0].path);
  near(ab, cd, 1e-9);
  near(bc, da, 1e-9);
  near(ab / bc, Math.hypot(1.5, 3) / 5, 1e-9);
  assert.equal(strokes.length, 1 + 2);
  assert.equal(labels.length, 4);
  // Corners given clockwise are drawn the same, with the names still outside.
  const turned = made("polygon", { points: "(0,0), (0,3), (4,3), (4,0)", names: "A, B, C, D", angles: "90°, , , " });
  assert.equal(turned.strokes[1].path.length, 6);
  for (const { x, y, box } of turned.labels) {
    const inside = x > turned.strokes[0].path[0] && x + box.w < turned.strokes[0].path[4] && y < turned.strokes[0].path[1] && y > turned.strokes[0].path[3];
    assert.ok(!inside);
  }
  for (const points of ["", "(0,0), (1,1)", "(0,0), (1,0), (1,0)", "(0,0), (1,0), 3", "(0,0), (a,0), (1,1)"]) {
    assert.throws(() => made("polygon", { points }), /꼭짓점/, points);
  }
});

test("a regular polygon stands on a level side", () => {
  for (let n = 3; n <= 12; n++) {
    const { strokes, note } = made("regular", { n: String(n) }), { path } = strokes[0], sides = lengths(path);
    assert.equal(sides.length, n);
    for (const side of sides) near(side, sides[0], 1e-9);
    const lowest = Math.max(...path.filter((value, k) => k % 2));
    assert.equal(path.filter((value, k) => k % 2 && k < 2 * n && Math.abs(value - lowest) < 1e-9).length, 2, String(n));
    assert.ok(note.includes("한 외각 " + +(360 / n).toFixed(2) + "°") && note.includes("대각선 " + n * (n - 3) / 2 + "개"));
  }
  assert.equal(made("regular", { n: "5", diagonals: "one" }).strokes.length, 1 + 2);
  assert.equal(made("regular", { n: "6", diagonals: "all" }).strokes.length, 1 + 9);
  // The angle outside is marked on the level side drawn on to the right.
  const { strokes, labels } = made("regular", { n: "6", angle: "x", outer: "y", side: "4 cm" });
  assert.equal(strokes.length, 1 + 1 + 2);
  assert.equal(labels.length, 3);
  const on = strokes.find(stroke => stroke.path.length === 4);
  near(on.path[1], on.path[3]);
  assert.ok(on.path[2] > on.path[0]);
  for (const n of ["2", "13", "5.5", "", "x"]) assert.throws(() => made("regular", { n }), /변의 수/, n);
});

test("lines meet at the angle asked for", () => {
  const slope = path => Math.atan2(-(path[3] - path[1]), path[2] - path[0]) * 180 / Math.PI;
  const one = made("lines", { form: "angle", angle: "50", names: "O, A, B", upper: "50°" });
  assert.equal(one.strokes.length, 3);
  assert.equal(one.labels.length, 4);
  near(Math.abs(slope(one.strokes[0].path)), 180, 1e-9);
  near(slope(one.strokes[1].path), 50, 1e-9);
  const cross = made("lines", { form: "cross", angle: "60", names: "l, m", upper: "a, b, c, d" });
  assert.equal(cross.strokes.length, 2 + 4);
  near(slope(cross.strokes[0].path) - slope(cross.strokes[1].path), 60, 1e-9);
  const parallel = made("lines", { form: "parallel", angle: "70", names: "l, m, n", upper: "a, , , d", lower: ", f, g, " });
  assert.equal(parallel.strokes.length, 3 + 4);
  assert.equal(parallel.labels.length, 3 + 4);
  near(parallel.strokes[0].path[1], parallel.strokes[0].path[3]);
  near(parallel.strokes[1].path[1], parallel.strokes[1].path[3]);
  near(slope(parallel.strokes[2].path), 70, 1e-9);
  for (const [form, angle] of [["parallel", "10"], ["parallel", "170"], ["cross", "5"], ["angle", "0"], ["angle", "a"]]) {
    assert.throws(() => made("lines", { form, angle }), /각의 크기/, form + angle);
  }
});

test("a sector is cut from its circle by the angle at the centre", () => {
  const whole = made("sector", { form: "circle", angle: "90", radius: "6 cm", inner: "90°", shade: true });
  assert.equal(whole.W, whole.H);
  assert.equal(whole.fills.length, 1);
  assert.equal(whole.dots.length, 1);
  const alone = made("sector", { form: "sector", angle: "60", names: "O, A, B" });
  // Two radii of one length, 60° apart, opening upwards with A on the left.
  const [ax, ay, ox, oy, bx, by] = alone.strokes[1].path;
  near(Math.hypot(ax - ox, ay - oy), Math.hypot(bx - ox, by - oy), 1e-9);
  near(Math.hypot(ax - bx, ay - by), Math.hypot(ax - ox, ay - oy), 1e-9);
  assert.ok(ay < oy && by < oy);
  const [, a, b] = alone.labels;
  assert.ok(a.x < b.x);
  const chord = made("sector", { form: "chord", angle: "100", radius: "6 cm", inner: "100°", shade: true });
  assert.equal(chord.strokes.length, 2);
  assert.equal(chord.labels.length, 3);
  for (const angle of ["0", "360", "", "x"]) assert.throws(() => made("sector", { angle }), /중심각/, angle);
});

test("the edges of a solid that cannot be seen are dashed", () => {
  const dashed = spec => made("solid", spec).strokes.filter(stroke => stroke.dash).length;
  const edges = spec => made("solid", spec).strokes.length;
  assert.equal(edges({ form: "prism", n: "4" }), 12);
  assert.equal(dashed({ form: "prism", n: "4" }), 3);
  assert.equal(edges({ form: "pyramid", n: "4" }), 8);
  assert.equal(dashed({ form: "pyramid", n: "4" }), 3);
  assert.equal(edges({ form: "frustum", n: "3" }), 9);
  for (let n = 3; n <= 8; n++) {
    assert.equal(edges({ form: "prism", n: String(n) }), 3 * n);
    assert.equal(edges({ form: "pyramid", n: String(n) }), 2 * n);
    const hidden = dashed({ form: "prism", n: String(n) });
    assert.ok(hidden >= 1 && hidden < 1.5 * n, String(n));
  }
  for (const form of ["cylinder", "cone", "conefrustum", "sphere"]) assert.equal(dashed({ form }), 1, form);
  // A height or a radius written on a cone is measured along a dashed line inside it.
  assert.equal(dashed({ form: "cone", base: "3 cm", height: "4 cm", slant: "5 cm" }), 3);
  assert.equal(made("solid", { form: "cone", base: "3 cm", height: "4 cm", slant: "5 cm" }).labels.length, 3);
  assert.equal(made("solid", { form: "cylinder", base: "3 cm", height: "4 cm", slant: "5 cm" }).labels.length, 2);
  for (const [spec, why] of [[{ form: "prism", n: "9" }, /변의 수/], [{ form: "cone", wide: "0" }, /양수/], [{ form: "cone", wide: "10", high: "1" }, /높이/],
    [{ form: "cylinder", wide: "1", high: "20" }, /12배/]]) {
    assert.throws(() => made("solid", spec), why, JSON.stringify(spec));
  }
});

test("a figure is as large as its picture allows, and the picture is cut to it", () => {
  assert.deepEqual(kinds, ["triangle", "polygon", "regular", "lines", "sector", "solid"]);
  for (const [name, [item]] of shapePresets) {
    for (const [W, H] of [[151, 113], [227, 189], [529, 756]]) {
      const drawn = made(item.kind, item, W, H);
      assert.ok(drawn.W <= W && drawn.H <= H, name);
      assert.ok(drawn.W >= W - 2 || drawn.H >= H - 2, name + " fills " + W + "×" + H + ": " + drawn.W + "×" + drawn.H);
      for (const { path } of [...drawn.fills, ...drawn.strokes]) {
        path.forEach((value, k) => assert.ok(value >= 0 && value <= (k % 2 ? drawn.H : drawn.W), name));
      }
      for (const { box, x, y } of drawn.labels) {
        assert.ok(x >= 0 && x + box.w <= drawn.W && y - box.up >= 0 && y + box.down <= drawn.H, name + " label");
      }
    }
  }
  assert.throws(() => made("triangle", { values: "5, 7, 6", sides: "a very long name for a side, , " }, 113, 94), /너무 작습니다/);
  assert.throws(() => made("circle", {}), /도형/);
});
