const { test } = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const math = require("../js/graph-math");
const { presets, frame } = require("../js/teacher-graph");
const { compile, relation, inequality, region, constant, trace, polylines, contour, asymptotes, crossings, ticks, piTicks, validRange, mathParts, layout } = math;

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
    ["2sin(π/2) + cos(pi) + ln(e) + log(100)", 0, 4],
    ["xsin(x) + 2xcos(0)", Math.PI / 2, 1.5 * Math.PI]
  ]) {
    assert.ok(Math.abs(compile(expr)(x) - expected) < 1e-10, expr);
  }
});

test("only complete mathematical expressions in the whitelist are accepted", () => {
  for (const expr of [
    "", "x +", "()", "x(3", "{x)", "x=4", "2..3", "sin()", "frac{x}",
    "x+y", "x) + 1", "1; process.exit()", "globalThis", "constructor(1)",
    "x.constructor", "Math.sin(x)", "<script>", "ax^2", "x".repeat(181)
  ]) {
    assert.throws(() => compile(expr), Error, expr);
  }
  for (const expr of ["x = y = 1", "y <= x", "2 = 3", "x = 1/0", "a = 2", "x^2 + y^2 = r^2"]) {
    assert.throws(() => relation(expr), Error, expr);
  }
  assert.equal(constant("-3pi/2"), -1.5 * Math.PI);
  assert.equal(constant("sqrt(2)/2"), Math.SQRT1_2);
  for (const expr of ["", "x", "2y", "1/0", "sqrt(-1)"]) assert.throws(() => constant(expr), Error, expr);
});

test("a row is a function of x, a vertical line, or a curve of x and y", () => {
  for (const expr of ["x^2 - 2", "y = 2", "f(x) = 2x", "x^2 = y", "2 = y", "x = y"]) assert.equal(relation(expr).kind, "function", expr);
  assert.equal(relation("x^2 = y").fn(3), 9);
  assert.deepEqual({ ...relation("x = pi/2") }, { kind: "vertical", at: Math.PI / 2 });
  assert.equal(relation("-1 = x").at, -1);
  for (const expr of ["x^2 + y^2 = 4", "2x + 3y = 6", "x = y^2", "xy = 1", "y = 2y - x"]) {
    assert.equal(relation(expr).kind, "implicit", expr);
  }
  assert.equal(relation("(x-1)^2 + (y+2)^2 = 9").fn(4, -2), 0);
});

test("invalid ranges are rejected and tick labels avoid floating point noise", () => {
  assert.equal(validRange([-1, 1, -1, 1]), true);
  assert.equal(validRange([1, 1.001, 99, 99.001]), true);
  for (const bounds of [[1,1,-1,1], [-1,1,2,1], [0,NaN,0,1], [0,.0001,0,1], [0,100001,0,1]]) {
    assert.equal(validRange(bounds), false);
  }
  assert.deepEqual(ticks(-.3, .32, 8), [-.3,-.2,-.1,0,.1,.2,.3]);
  assert.deepEqual(ticks(-6, 6, 12), [-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6]);
  assert.deepEqual(ticks(-6, 6, 5), [-5, 0, 5]);
  // A step the teacher typed wins over the automatic one, unless it would flood the axis.
  assert.deepEqual(ticks(-1.7, 1.7, 9, 1), [-1, 0, 1]);
  assert.deepEqual(ticks(0, 1000, 9, .001), []);
});

test("π ticks are reduced fractions of π at a readable spacing", () => {
  const text = list => list.map(tick => tick.text);
  assert.deepEqual(text(piTicks(-7, 7, 5)), ["-2pi", "-pi", "0", "pi", "2pi"]);
  assert.deepEqual(text(piTicks(-2.2, 7.4, 4, Math.PI / 2)), ["-pi/2", "0", "pi/2", "pi", "3pi/2", "2pi"]);
  assert.deepEqual(text(piTicks(0, 3.2, 9, Math.PI / 3)), ["0", "pi/3", "2pi/3", "pi"]);
  assert.equal(piTicks(0, 7, 9)[2].value, Math.PI / 2);
  // A step that is not a fraction of π has no such labels: the caller falls back to plain numbers.
  assert.equal(piTicks(0, 7, 9, 1), null);
});

const standard = [-6, 6, -4, 4], size = { w: 396, h: 264 };
function points(expr, bounds = standard, from, to) {
  const segments = [];
  trace(compile(expr), bounds, size, (...coords) => segments.push(coords), from, to);
  return segments;
}
const graphX = x => standard[0] + x * 12 / size.w, graphY = y => standard[3] - y * 8 / size.h;

test("every example draws inside its plot, at any paper size", () => {
  const name = { w: 6, up: 9, down: 3 };
  for (const [title, items, bounds, view = {}] of presets) {
    assert.ok(validRange(bounds), title);
    for (const mm of [[30, 25], [60, 50], [140, 200]]) {
      const { W, H, plot } = frame({ mm, lock: !!view.lock, font: 9, bounds }, name, name);
      assert.ok(plot.w >= 40 && plot.h >= 30 && plot.x + plot.w < W && plot.y + plot.h < H, title);
      for (const item of items) {
        if (item.kind === "point") assert.ok(Number.isFinite(constant(item.x) + constant(item.y)), title);
        if (item.kind !== "curve") continue;
        for (const made of inequality(item.text)?.bounds ?? [relation(item.text)]) {
          if (made.kind === "vertical") {
            assert.ok(made.at >= bounds[0] && made.at <= bounds[1], title + " " + item.text);
            continue;
          }
          const lines = made.kind === "function" ? polylines(made.fn, bounds, plot, constant(item.from || "-100000"), constant(item.to || "100000"))
            : contour(made.fn, bounds, plot);
          assert.ok(lines.length, title + " " + item.text);
          for (const [x, y] of lines.flat()) {
            assert.ok(x >= -1e-9 && x <= plot.w + 1e-9 && y >= -1e-9 && y <= plot.h + 1e-9, title + " " + item.text);
          }
        }
      }
      // What the inequalities of an example share is there to be seen.
      const areas = items.filter(item => item.kind === "curve").map(item => inequality(item.text)).filter(Boolean);
      if (areas.length) {
        const shapes = region((x, y) => Math.min(...areas.map(area => area.measure(x, y))), bounds, plot);
        assert.ok(extent(shapes) > plot.w * plot.h / 40, title);
      }
    }
  }
  // 1:1 keeps a unit the same length both ways; otherwise the paper is exactly what was asked for.
  const locked = frame({ mm: [60, 999], lock: true, font: 9, bounds: [-3, 3, -2, 2] }, name, name);
  assert.ok(Math.abs(locked.plot.h / 4 - locked.plot.w / 6) < .2);
  assert.deepEqual([frame({ mm: [60, 50], font: 9, bounds: standard }, name, name)].map(({ W, H }) => [W, H]), [[227, 189]]);
});

test("gaps are left at poles and outside a real domain, while steep lines remain continuous", () => {
  for (const expr of ["1/x", "1/(x-.1234)", "tan(x)", "floor(x)"]) {
    const segments = points(expr);
    assert.ok(segments.length);
    assert.ok(segments.every(([,y,,v]) => Math.abs(y-v) < 10), expr);
  }
  assert.ok(points("sqrt(x)").every(([x]) => x >= size.w / 2));
  assert.equal(points("sqrt(-1)").length, 0);
  assert.equal(points("log_0(x)").length, 0);
  const steep = points("100000(x-.1234)");
  assert.equal(steep[0][1], size.h);
  assert.equal(steep.at(-1)[3], 0);
});

test("an interval draws only its part of the graph, from end to exact end", () => {
  const part = polylines(compile("x^2"), standard, size, 0, 2);
  assert.equal(part.length, 1);
  assert.deepEqual(part[0][0], [size.w / 2, size.h / 2]);
  assert.ok(Math.abs(graphX(part[0].at(-1)[0]) - 2) < 1e-12 && Math.abs(graphY(part[0].at(-1)[1]) - 4) < 1e-12);
  // Outside the window, or backwards, there is nothing to draw.
  assert.equal(polylines(compile("x"), standard, size, 7, 9).length, 0);
  assert.equal(polylines(compile("x"), standard, size, 2, 1).length, 0);
  assert.equal(polylines(compile("x/2"), standard, size, -100, 100)[0][0][0], 0);
});

test("a circle closes on itself and other conics keep their branches apart", () => {
  const [circle, ...rest] = contour(relation("x^2 + y^2 = 4").fn, standard, size);
  assert.equal(rest.length, 0);
  assert.equal(circle[0], circle.at(-1));
  assert.ok(circle.length > 200);
  for (const [x, y] of circle) assert.ok(Math.abs(Math.hypot(graphX(x), graphY(y)) - 2) < 1e-4);
  assert.equal(contour(relation("x^2 - y^2 = 1").fn, standard, size).length, 2);
  assert.equal(contour(relation("x^2/9 + y^2/4 = 1").fn, standard, size).length, 1);
  // Through grid corners exactly, and cut to an interval of x.
  const diagonal = contour(relation("x - y = 0").fn, standard, size);
  assert.equal(diagonal.length, 1);
  for (const [x, y] of diagonal[0]) assert.ok(Math.abs(graphX(x) - graphY(y)) < 1e-9);
  const arc = contour(relation("x^2 + y^2 = 4").fn, standard, size, 0, 6);
  assert.ok(arc.flat().every(([x]) => graphX(x) > -1e-9));
  assert.equal(contour(relation("x^2 + y^2 = -1").fn, standard, size).length, 0);
});

test("where 1/x changes sign there is a pole, not a curve", () => {
  // 1/x + 1/y = 1 is y = x/(x−1) without the origin: no line may run along either axis.
  for (const [x, y] of contour(relation("1/x + 1/y = 1").fn, standard, size).flat()) {
    const gx = graphX(x), gy = graphY(y);
    assert.ok(Math.abs(gy - gx / (gx - 1)) < .02, gx + ", " + gy);
  }
  assert.equal(contour(relation("1/x = 0").fn, standard, size).length, 0);
});

test("asymptotes are found where a graph runs off or levels out, and nowhere else", () => {
  const near = (found, expected, expr) => {
    assert.equal(found.length, expected.length, expr);
    found.forEach((value, k) => assert.ok(Math.abs(value - expected[k]) < 1e-9, expr));
  };
  for (const [expr, vertical, horizontal] of [
    ["1/x", [0], [0]],
    ["1/(x-1) + 2", [1], [2]],
    ["(2x+1)/(x-1)", [1], [2]],
    ["1/(x^2-1)", [-1, 1], [0]],
    ["1/x^2", [0], [0]],
    ["1/(x-.1234)^2", [.1234], [0]],
    ["tan(x)", [-1.5 * Math.PI, -.5 * Math.PI, .5 * Math.PI, 1.5 * Math.PI], []],
    ["log_2(x-1)", [1], []],
    ["ln(x)", [0], []],
    ["2^x + 1", [], [1]],
    ["x + 1/x", [0], []],
    // Jumps, roots, ends of a domain, peaks and constants are not asymptotes.
    ["floor(x)", [], []], ["sqrt(x)", [], []], ["x^2", [], []], ["2", [], []],
    ["sin(x)", [], []], ["100000(x-.1234)", [], []], ["|x|/x", [], []], ["1/(x^2+.001)", [], [0]]
  ]) {
    const found = asymptotes(compile(expr), standard);
    near(found.vertical, vertical, expr);
    near(found.horizontal, horizontal, expr);
  }
  // Only the part that is drawn counts.
  assert.deepEqual(asymptotes(compile("1/(x-1) + 2"), standard, 2, 5), { vertical: [], horizontal: [] });
  assert.deepEqual(asymptotes(compile("tan(x)"), standard, 0, 3).vertical.length, 1);
});

test("the region between two graphs ends where they meet", () => {
  const met = crossings(x => x * x - (x + 2), -6, 6);
  assert.equal(met.length, 2);
  assert.ok(Math.abs(met[0] + 1) < 1e-9 && Math.abs(met[1] - 2) < 1e-9);
  assert.deepEqual(crossings(x => x * x - 4, -2, 2), [-2, 2]);
  // A pole changes sign without meeting anything.
  assert.deepEqual(crossings(x => 1 / x, -6, 5), []);
  assert.deepEqual(crossings(x => x * x + 1, -6, 6), []);
});

const shape = parts => parts.map(part =>
  part.num ? "(" + shape(part.num) + ")/(" + shape(part.den) + ")"
    : part.sqrt ? "√(" + shape(part.sqrt) + ")"
    : part.group ? (part.bare ? "" : "(") + shape(part.group) + (part.bare ? "" : ")")
    : part.base ? shape([part.base]) + (part.sup ? "^" + shape(part.sup) : "") + (part.sub ? "_" + shape(part.sub) : "")
    : (part.space === "both" ? " " + part.text + " " : part.space === "after" ? part.text + " " : part.text)).join("");

test("labels are typeset as a textbook prints them", () => {
  for (const [source, expected] of [
    ["y=x^2-2x-3", "y = x^2 − 2x − 3"],
    ["y = 1/(x-1) + 2", "y = (1)/(x − 1) + 2"],
    ["-3pi/2", "−(3π)/(2)"],
    ["(x+1)/(x-2)", "(x + 1)/(x − 2)"],
    ["sqrt(2)/2", "(√(2))/(2)"],
    ["y=2^-x", "y = 2^−x"],
    ["y=log_2 x", "y = log_2x"],
    ["y=\\sin^{2} x", "y = sin^2x"],
    ["y=f(x)", "y = f(x)"],
    ["\\frac{1}{2}x", "(1)/(2)x"],
    ["y ≤ -x", "y ≤ −x"],
    ["A(-1, 2)", "A(−1, 2)"],
    ["alpha + beta", "α + β"],
    ["1/", "1/"], ["x^", "x^"], ["(x", "(x)"], ["", ""]
  ]) {
    assert.equal(shape(mathParts(source)), expected, source);
  }
  // Variables lean, numbers and function names stand upright.
  const [y, , log, x] = mathParts("y=log_2 x");
  assert.deepEqual([y.italic, log.base.fn, log.base.italic, x.italic], [true, true, undefined, true]);
  // Names keep their slash on the line, and Korean is written as it is.
  assert.equal(shape(mathParts("m/s", false)), "m/s");
  assert.deepEqual(mathParts("시간(s)"), [{ text: "시간(s)" }]);
});

test("a fraction is stacked around the line of its minus sign", () => {
  const measure = (text, font) => text.length * parseFloat(font.match(/([\d.]+)px/)[1]) / 2;
  const plain = layout(mathParts("-1"), 12, measure);
  assert.deepEqual([plain.w, plain.up, plain.down], [12, 12 * .72, 12 * .22]);
  const half = layout(mathParts("-pi/2"), 12, measure);
  const [minus, top, bottom, bar] = half.ink;
  assert.equal(minus.text + top.text + bottom.text, "−π2");
  assert.ok(top.y < bar.line[1] && bar.line[1] < bottom.y && bar.line[1] < 0);
  assert.ok(top.font.startsWith("italic") && !bottom.font.startsWith("italic"));
  assert.ok(half.up > plain.up && half.down > plain.down);
  // Scripts are smaller and raised or lowered.
  const [, two] = layout(mathParts("x^2"), 12, measure).ink;
  assert.ok(two.y < 0 && parseFloat(two.font) < 12);
  assert.ok(layout(mathParts("sin x"), 12, measure).w > layout(mathParts("sin(x)"), 12, measure).w - 12);
});

test("a saved PNG states its print density", () => {
  const png = zlib.deflateSync(Buffer.alloc(0));   // any bytes after the header stay as they are
  const header = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"), Buffer.alloc(17)]);
  const out = Buffer.from(math.withDensity(new Uint8Array(Buffer.concat([header, png])), 600));
  assert.equal(out.length, header.length + png.length + 21);
  assert.deepEqual(out.subarray(0, 33), header);
  assert.deepEqual(out.subarray(54), png);
  assert.equal(out.readUInt32BE(33), 9);
  assert.equal(out.toString("latin1", 37, 41), "pHYs");
  assert.deepEqual([out.readUInt32BE(41), out.readUInt32BE(45), out[49]], [23622, 23622, 1]);
  assert.equal(out.readUInt32BE(50), zlib.crc32(out.subarray(37, 50)));
});

// The area of polygons that do not overlap.
function extent(shapes) {
  return shapes.reduce((sum, shape) => {
    let twice = 0;
    for (let k = 0; k < shape.length; k += 2) twice += shape[k] * shape[(k + 3) % shape.length] - shape[(k + 2) % shape.length] * shape[k + 1];
    return sum + twice / 2;
  }, 0);
}

test("an inequality is a region: its bounds, drawn or left out, and a measure of being inside", () => {
  for (const expr of ["y = x", "x^2 - 2", "x^2 + y^2 = 4", "x = 2"]) assert.equal(inequality(expr), null, expr);
  const kinds = expr => inequality(expr).bounds.map(bound => bound.kind + (bound.strict ? " open" : ""));
  assert.deepEqual(kinds("y > x + 1"), ["function open"]);
  assert.deepEqual(kinds("y <= x^2"), ["function"]);
  assert.deepEqual(kinds("x^2 - 2 ≥ y"), ["function"]);
  assert.deepEqual(kinds("x >= 1"), ["vertical"]);
  assert.deepEqual(kinds("2 < x"), ["vertical open"]);
  assert.deepEqual(kinds("x^2 + y^2 < 4"), ["implicit open"]);
  assert.deepEqual(kinds("x + 2y \\le 6"), ["implicit"]);
  assert.deepEqual(kinds("y =< x"), ["function"]);
  assert.deepEqual(kinds("1 <= x^2 + y^2 < 4"), ["implicit", "implicit open"]);
  assert.deepEqual(kinds("-1 < x <= 3"), ["vertical open", "vertical"]);
  assert.equal(inequality("2 < x").bounds[0].at, 2);
  assert.equal(inequality("y > x + 1").bounds[0].fn(2), 3);
  // Positive inside, negative outside, zero on the bound itself, whichever way round it was written.
  for (const [expr, inside, outside, edge] of [
    ["y > x + 1", [0, 2], [0, 0], [0, 1]], ["x + 1 < y", [0, 2], [0, 0], [0, 1]], ["y <= x^2", [0, -1], [0, 1], [2, 4]],
    ["x >= 1", [2, 9], [0, 9], [1, 9]], ["x^2 + y^2 < 4", [1, 1], [2, 2], [0, 2]],
    ["1 <= x^2 + y^2 < 4", [1.5, 0], [0, 0], [1, 0]], ["1 <= x^2 + y^2 < 4", [0, -1.2], [3, 0], [0, 2]],
    ["0 < y < x", [2, 1], [2, 3], [2, 2]], ["0 < y < x", [2, 1], [2, -1], [2, 0]]
  ]) {
    const { measure } = inequality(expr);
    assert.ok(measure(...inside) > 0 && measure(...outside) < 0 && measure(...edge) === 0, expr);
  }
  // No value where a side has none: outside the region, as the figure shows it.
  assert.ok(Number.isNaN(inequality("y < sqrt(x)").measure(-1, -5)));
  assert.ok(Number.isNaN(inequality("0 < y < sqrt(x)").measure(-1, 1)));
  for (const [expr, reason] of [
    ["y != x", /<, >, <=, >=/], ["y < x = 2", /<, >, <=, >=/], ["3 > 2", /x나 y/], ["y >", /괄호/], ["< x", /괄호/],
    ["a < y", /x와 y만/], ["y < " + "1".repeat(180), /180자/], ["y < 1; alert(1)", /괄호/]
  ]) {
    assert.throws(() => inequality(expr), reason, expr);
  }
});

test("a region is filled by polygons that follow its edge", () => {
  const plot = { w: 200, h: 120 }, whole = plot.w * plot.h;
  const filled = (expr, bounds = [-5, 5, -3, 3], cell) => region(inequality(expr).measure, bounds, plot, cell);
  // 20 pixels to a unit: half the plane, a disc, a ring and a strip have the areas of geometry.
  assert.ok(Math.abs(extent(filled("y > x/2")) - whole / 2) < 1e-6);
  assert.ok(Math.abs(extent(filled("x^2 + y^2 <= 4")) - 400 * 4 * Math.PI) < 2);
  assert.ok(Math.abs(extent(filled("1 <= x^2 + y^2 < 4")) - 400 * 3 * Math.PI) < 3);
  assert.ok(Math.abs(extent(filled("-1 < x <= 3")) - 80 * 120) < 1e-6);
  assert.ok(Math.abs(extent(filled("y >= x^2 - 2")) + extent(filled("y < x^2 - 2")) - whole) < 1e-6);
  // A coarser grid for a large figure loses little.
  assert.ok(Math.abs(extent(filled("x^2 + y^2 <= 4", undefined, 2.5)) - 400 * 4 * Math.PI) < 8);
  // Everything is a rectangle to a row of cells; nothing is nothing, and so is a measure without a value.
  assert.equal(extent(region(() => 1, [-5, 5, -3, 3], plot)), whole);
  assert.equal(region(() => 1, [-5, 5, -3, 3], plot).length, 120);
  assert.deepEqual(region(() => -1, [-5, 5, -3, 3], plot), []);
  assert.deepEqual(region(() => NaN, [-5, 5, -3, 3], plot), []);
  assert.deepEqual(filled("x^2 + y^2 < -1"), []);
  // The region stops where a side stops having a value, and at a pole it has an edge like any other.
  // Under √x from 0 to 4 and down to −3: 16/3 + 12 square units of 25 × 20 pixels.
  assert.ok(Math.abs(extent(filled("y < sqrt(x)", [-4, 4, -3, 3])) - 500 * (16 / 3 + 12)) < 3);
  for (const expr of ["y > 1/x", "y < tan(x)", "y > log(x)", "1/(x^2 + y^2) > 1", "y > 2^(100x)"]) {
    const shapes = filled(expr);
    assert.ok(shapes.length && extent(shapes) > 0 && extent(shapes) < whole, expr);
    for (const shape of shapes) {
      assert.ok(shape.length >= 6, expr);
      shape.forEach((n, k) => assert.ok(n >= 0 && n <= (k % 2 ? plot.h : plot.w), expr));
    }
  }
  // Two regions share the least of their measures: above the parabola and under the line.
  const both = ["y > x^2 - 2", "y <= x"].map(expr => inequality(expr).measure);
  const shared = extent(region((x, y) => Math.min(both[0](x, y), both[1](x, y)), [-4, 4, -3, 4.5], { w: 160, h: 150 }));
  assert.ok(Math.abs(shared - 4.5 * 400) < 3);
});
