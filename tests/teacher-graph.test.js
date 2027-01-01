const { test } = require("node:test");
const assert = require("node:assert/strict");
const { compile, trace, ticks, validRange, presets, plot } = require("../js/teacher-graph");

test("school notation, nested fractions and exponent precedence", () => {
  for (const [expr, x, expected] of [
    ["y = 2x(x − 1) + |x|", -2, 14],
    ["f(x) = -x^2 + x^-2", -2, -3.75],
    ["(-x)^2 + .5x³", 2, 8],
    ["2^3^2", 0, 512],
    ["(x-1)(x+1)", 3, 8],
    ["√(x²) ÷ 2", -6, 3],
    ["\\dfrac{\\sqrt{x^{2}}}{1+\\frac{1}{x}}", 3, 2.25],
    ["\\sin^{2}x + cos²(x)", .7, 1],
    ["\\log_{2}\\left(x\\right) + log_3(9)", 8, 5],
    ["2sin(π/2) + cos(pi) + ln(e) + log(100)", 0, 4]
  ]) {
    assert.ok(Math.abs(compile(expr)(x) - expected) < 1e-10, expr);
  }
});

test("only complete mathematical expressions in the whitelist are accepted", () => {
  for (const expr of [
    "", "x +", "()", "x(3", "{x)", "x=4", "2..3", "sin()", "frac{x}",
    "x+y", "x) + 1", "1; process.exit()", "globalThis", "constructor(1)",
    "x.constructor", "Math.sin(x)", "<script>", "x".repeat(181)
  ]) {
    assert.throws(() => compile(expr), Error, expr);
  }
});

test("invalid ranges are rejected and decimal tick labels avoid floating point noise", () => {
  assert.equal(validRange([-1, 1, -1, 1]), true);
  assert.equal(validRange([1, 1.001, 99, 99.001]), true);
  for (const bounds of [[1,1,-1,1], [-1,1,2,1], [0,NaN,0,1], [0,.0001,0,1], [0,100001,0,1]]) {
    assert.equal(validRange(bounds), false);
  }
  assert.deepEqual(ticks(-.3, .32, 8), [-.3,-.2,-.1,0,.1,.2,.3]);
  assert.deepEqual(ticks(-6, 6, 12), [-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6]);
});

const standard = [-6, 6, -4, 4];
function points(expr, bounds = standard) {
  const segments = [];
  trace(compile(expr), bounds, (...coords) => segments.push(coords));
  return segments;
}

test("all presets draw inside the graph rectangle and allow a blank coordinate plane", () => {
  for (const [name, expressions, bounds] of presets) {
    assert.ok(validRange(bounds), name);
    for (const expr of expressions.filter(Boolean)) {
      const segments = points(expr, bounds);
      assert.ok(segments.length, name);
      for (const [x,y,u,v] of segments) {
        assert.ok(0 <= x && x <= u && u <= plot.w && 0 <= y && y <= plot.h && 0 <= v && v <= plot.h);
      }
    }
  }
});

test("gaps are left at poles and outside a real domain, while steep lines remain continuous", () => {
  for (const expr of ["1/x", "1/(x-.1234)", "tan(x)", "floor(x)"]) {
    const segments = points(expr);
    assert.ok(segments.length);
    assert.ok(segments.every(([,y,,v]) => Math.abs(y-v) < 10), expr);
  }
  assert.ok(points("sqrt(x)").every(([x]) => x >= plot.w / 2));
  assert.equal(points("sqrt(-1)").length, 0);
  assert.equal(points("log_0(x)").length, 0);
  const steep = points("100000(x-.1234)");
  assert.equal(steep[0][1], plot.h);
  assert.equal(steep.at(-1)[3], 0);
});
