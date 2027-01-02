// Number lines for inequalities: where a line such as "-1 < x <= 3" holds, and the figure a textbook draws
// for it. Nothing here touches a canvas: `type(source)` measures a label, and the result lists what to paint.
(() => {
  const inNode = typeof module !== 'undefined' && module.exports;
  const math = inNode ? require('./graph-math') : window.graphMath;

  // A set of real numbers is a sorted list of intervals that do not touch: { lo, hi, loIn, hiIn }.
  const everything = [{ lo: -Infinity, hi: Infinity, loIn: false, hiIn: false }];

  function intersect(a, b) {
    const out = [];
    for (const p of a) {
      for (const q of b) {
        const lo = Math.max(p.lo, q.lo), hi = Math.min(p.hi, q.hi);
        const loIn = (p.lo < lo || p.loIn) && (q.lo < lo || q.loIn), hiIn = (p.hi > hi || p.hiIn) && (q.hi > hi || q.hiIn);
        if (lo < hi || lo === hi && loIn && hiIn) out.push({ lo, hi, loIn, hiIn });
      }
    }
    return out.sort((p, q) => p.lo - q.lo);
  }

  // p/q with the smallest q that is `slack` close, if there is one.
  function ratio(value, most, slack = 1e-9) {
    for (let q = 1; q <= most; q++) {
      const p = Math.round(value * q);
      if (Math.abs(value * q - p) < slack * Math.max(1, Math.abs(p))) return [p, q];
    }
  }

  const surds = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21, 22, 23, 26, 29, 30];
  // The number a school answer would have, and how it is written as label source: 3, -1/2, pi/3,
  // (1+sqrt(5))/2. A root found by bisection is a few ulps off, and two lines that meet at 1/3 must agree.
  function exact(value) {
    if (!Number.isFinite(value)) return { value, text: '' };
    const whole = ratio(value, 100);
    if (whole) {
      const [p, q] = whole;
      return { value: p / q + 0, text: q === 1 ? String(p + 0) : (p < 0 ? '-' : '') + Math.abs(p) + '/' + q };
    }
    const turn = ratio(value / Math.PI, 12);
    if (turn && Math.abs(turn[0]) <= 48) {
      const [p, q] = turn;
      return { value: p * Math.PI / q, text: (p < 0 ? '-' : '') + (Math.abs(p) === 1 ? '' : Math.abs(p)) + 'pi' + (q === 1 ? '' : '/' + q) };
    }
    for (let q = 1; q <= 12; q++) {
      for (const n of surds) {
        for (let k = 1; k <= 12; k++) {
          for (const s of [k, -k]) {
            const rest = ratio(value * q - s * Math.sqrt(n), 1);
            if (!rest || Math.abs(rest[0]) > 99) continue;
            const p = rest[0], root = (k === 1 ? '' : k) + 'sqrt(' + n + ')';
            const top = (p || '') + (s < 0 ? '-' : p ? '+' : '') + root;
            return { value: (p + s * Math.sqrt(n)) / q, text: q === 1 ? top : p ? '(' + top + ')/' + q : top + '/' + q };
          }
        }
      }
    }
    return { value, text: String(+value.toFixed(3)) };
  }

  // Every place where the truth of "f < 0" can change: a zero of f, a pole, or the end of where f is a number.
  function cuts(f) {
    const list = [], real = Number.isFinite;
    const add = (x, kind) => list.push({ x: exact(x).value, kind });
    // Lines and parabolas, nearly every school inequality, are solved outright wherever their roots lie.
    const at = [-1, 0, 1].map(f), c = at[1];
    let a = (at[0] + at[2]) / 2 - c, b = (at[2] - at[0]) / 2;
    const scale = Math.max(Math.abs(a), Math.abs(b), Math.abs(c));
    const quadratic = at.every(real) && [2, -2, 3.7, -5.3, 41.5, -73.25].every(x => {
      const value = f(x), fit = (a * x + b) * x + c;
      return real(value) && Math.abs(value - fit) <= 1e-9 * (Math.abs(value) + Math.abs(fit) + scale);
    });
    if (quadratic) {
      if (Math.abs(a) <= 1e-12 * scale) a = 0;
      if (Math.abs(b) <= 1e-12 * scale) b = 0;
      const d = b * b - 4 * a * c;
      if (!a) {
        if (b) add(-c / b, 'zero');
      } else if (Math.abs(d) <= 1e-12 * (b * b + Math.abs(4 * a * c))) add(-b / (2 * a), 'zero');
      else if (d > 0) {
        const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(d)) / 2;
        add(q / a, 'zero');
        add(c / q, 'zero');
      }
    } else {
      // Anything else is searched: finely where school answers lie, coarsely far out.
      const xs = [];
      for (let x = -1024; x < -64; x += .5) xs.push(x);
      for (let k = -2048; k <= 2048; k++) xs.push(k / 32);
      for (let x = 64.5; x <= 1024; x += .5) xs.push(x);
      const ys = xs.map(f), none = Number.isNaN;
      for (let i = 0; i < xs.length; i++) {
        const u = ys[i - 1], v = ys[i];
        if (v === 0) add(xs[i], 'zero');
        if (!i || u === 0 || v === 0) continue;
        let lo = xs[i - 1], hi = xs[i];
        if (none(u) !== none(v)) {
          for (let k = 0; k < 60; k++) {
            const mid = (lo + hi) / 2;
            if (none(f(mid)) === none(u)) lo = mid;
            else hi = mid;
          }
          add(none(u) ? hi : lo, 'end');
        } else if (none(u)) continue;
        // One sample exactly on a pole, as 1/x at 0, has a number on both sides. 2^x past 1024 is not a
        // pole: it only grew beyond the largest number, and still has its sign.
        else if (!real(v) && real(u) && real(ys[i + 1])) add(hi, 'pole');
        else if (!real(u) && real(v) && real(ys[i - 2])) continue;
        else if ((u > 0) !== (v > 0)) {
          for (let k = 0; k < 60; k++) {
            const mid = (lo + hi) / 2, value = f(mid);
            if (!none(value) && (value > 0) === (u > 0)) lo = mid;
            else hi = mid;
          }
          // A sign changes through zero, across a pole, or at a jump such as floor(x).
          const close = Math.max(Math.abs(f(lo)), Math.abs(f(hi))), far = Math.max(...[u, v].filter(real).map(Math.abs));
          add((lo + hi) / 2, close <= 1e-6 * far ? 'zero' : close >= 1e6 * far ? 'pole' : 'end');
        } else if (real(u) && real(v) && real(ys[i - 2]) && Math.abs(u) < Math.abs(ys[i - 2]) && Math.abs(u) <= Math.abs(v)) {
          // A graph may touch zero without crossing it, as (x - 1)^2 (x + 2) does at 1.
          lo = xs[i - 2];
          for (let k = 0; k < 80; k++) {
            const p = lo + (hi - lo) / 3, q = hi - (hi - lo) / 3;
            if (Math.abs(f(p)) < Math.abs(f(q))) hi = q;
            else lo = p;
          }
          const low = (lo + hi) / 2, round = ratio(low, 24, 1e-6);
          const x = round && Math.abs(f(round[0] / round[1])) <= Math.abs(f(low)) ? round[0] / round[1] : low;
          if (Math.abs(f(x)) <= 1e-9 * Math.max(Math.abs(ys[i - 2]), Math.abs(v))) add(x, 'zero');
        }
      }
    }
    list.sort((p, q) => p.x - q.x);
    const apart = list.filter((cut, k) => !k || cut.x - list[k - 1].x > 1e-9 * Math.max(1, Math.abs(cut.x)));
    if (apart.length > 24) throw new Error('해가 너무 여러 구간으로 나뉘어 수직선에 그릴 수 없습니다.');
    return apart;
  }

  const tests = { '<': v => v < 0, '>': v => v > 0, '≤': v => v <= 0, '≥': v => v >= 0, '=': v => v === 0, '≠': v => v !== 0 };
  // The x where f(x) ⋚ 0: between two neighbouring cuts the answer is the same everywhere.
  function where(f, sign) {
    // Inside an interval a value too large to represent still has its sign; at its end f must be a number.
    const holds = (x, finite) => {
      const value = f(x);
      return (finite ? Number.isFinite(value) : !Number.isNaN(value)) && tests[sign](value);
    };
    const list = cuts(f), edges = [-Infinity, ...list.map(cut => cut.x), Infinity];
    const pieces = [];
    edges.slice(1).forEach((hi, k) => {
      const lo = edges[k];
      const inside = lo === -Infinity ? (hi === Infinity ? .37 : hi - 1) : hi === Infinity ? lo + 1 : (lo + hi) / 2;
      pieces.push({ lo, hi, in: holds(inside) });
      if (list[k]) pieces.push({ lo: hi, hi, in: list[k].kind === 'zero' ? '≤≥='.includes(sign) : list[k].kind === 'end' && holds(hi, true) });
    });
    const set = [];
    let open;
    for (const piece of pieces) {
      const point = piece.lo === piece.hi;
      if (!piece.in) open = undefined;
      else if (open) Object.assign(open, { hi: piece.hi, hiIn: point });
      else set.push(open = { lo: piece.lo, hi: piece.hi, loIn: point, hiIn: point });
    }
    return set;
  }

  // One row of the editor: "x > -1", "-2 <= x < 5", "2x - 1 < 5", "|x - 1| <= 2" or "x^2 - x - 6 > 0".
  function solve(source) {
    if (source.length > 180) throw new Error('식을 180자 이내로 입력하세요.');
    const { sides: sources, signs } = math.compared(source);
    if (!signs.length) throw new Error('x > -1이나 -2 <= x < 5처럼 부등호가 있는 식을 입력하세요.');
    const sides = sources.map(side => {
      try {
        return math.expression(side);
      } catch (error) {
        throw new Error(error.message.replace('x와 y만', 'x만'));
      }
    });
    if (sides.some(side => side.y)) throw new Error('수직선에는 x만 들어간 부등식을 그립니다.');
    if (!sides.some(side => side.x)) throw new Error('x가 들어간 부등식을 입력하세요.');
    return sides.slice(1).reduce((set, right, k) =>
      intersect(set, where(x => sides[k].fn(x) - right.fn(x), signs[k])), everything);
  }

  // A set in words, for the teacher to check against the answer key: "−1 < x ≤ 3", "x < −2 또는 x > 3".
  // `given(value)` is the letter a value goes by in the figure, if it has one.
  function words(set, name = 'x', given = () => '') {
    const plain = value => (given(value) || exact(value).text).replace(/sqrt\((\d+)\)/g, '√$1').replace(/pi/g, 'π').replace(/-/g, '−');
    return set.map(({ lo, hi, loIn, hiIn }) =>
      lo === hi ? name + ' = ' + plain(lo)
        : lo === -Infinity && hi === Infinity ? '모든 실수'
        : lo === -Infinity ? name + (hiIn ? ' ≤ ' : ' < ') + plain(hi)
        : hi === Infinity ? name + (loIn ? ' ≥ ' : ' > ') + plain(lo)
        : plain(lo) + (loIn ? ' ≤ ' : ' < ') + name + (hiIn ? ' ≤ ' : ' < ') + plain(hi)).join(' 또는 ');
  }

  // What to paint, in CSS pixels at print size with y running down from the top of the paper.
  // rows: { set, label, names }; marks: { value, name, mark }; scale: { min, max, ticks, numbers } or nothing.
  function figure({ W, size, rows, marks = [], scale, arrow = true, axis = 'x', common = 'hatch' }, type) {
    const name = axis ? type(axis, false) : null;
    const tall = box => box.up + box.down;
    const radius = size * .19, reach = radius + size * .2;
    // The axis runs on to its arrow; the lines of a solution stop a little short of both its ends.
    const a0 = 2, a1 = W - 2 - (name ? name.w + 4 : 0);
    const r0 = a0 + size * .5, r1 = a1 - size * .5 - (arrow ? 6.5 : 0);
    const ends = set => [...new Set(set.flatMap(part => [part.lo, part.hi]).filter(Number.isFinite))];
    marks = marks.map(mark => ({ ...mark, value: exact(mark.value).value }));
    const values = [...new Set([...rows.flatMap(row => ends(row.set)), ...marks.map(mark => mark.value)])].sort((p, q) => p - q);
    // To scale, or as a textbook sketches it: the values in order and evenly apart.
    const at = scale
      ? value => r0 + (value - scale.min) * (r1 - r0) / (scale.max - scale.min)
      : value => r0 + (values.indexOf(value) + 1) * (r1 - r0) / (values.length + 1);
    const seen = value => !scale || value >= scale.min && value <= scale.max;

    // Each row's line runs at its own height, the first row highest, and a row's label sits on its line.
    const lined = rows.filter(row => row.set.some(part => part.lo < part.hi));
    const boxes = new Map(lined.filter(row => row.label).map(row => [row, type(row.label)]));
    const rise = size * 1.5, step = Math.max(size * .9, ...[...boxes.values()].map(box => tall(box) + size * .4));
    const level = row => rise + (lined.length - 1 - lined.indexOf(row)) * step;
    // On a line with its numbers written under it, a point is named above itself.
    const bounded = new Set(rows.flatMap(row => ends(row.set)));
    const lifted = new Map(scale?.numbers ? marks.filter(mark => mark.name && seen(mark.value)).map(mark => [mark.value, type(mark.name)]) : []);
    const axisY = 2 + Math.max(size * .6, ...[...lifted.values()].map(box => reach + tall(box)),
      ...lined.map(row => level(row) + (boxes.has(row) ? tall(boxes.get(row)) + size * .2 : 0)));

    const strokes = [{ path: [a0, axisY, arrow ? a1 - 6 : a1, axisY], width: .75 }];
    const risers = [], pieces = new Map(), dots = new Map();
    // Where two rows end at the same value, it is ● only if both include it.
    const dot = (value, closed) => dots.set(value, (dots.get(value) ?? true) && closed);
    // The stretch of an interval that is on the paper: [left, right, runs off at the left, at the right].
    const clip = ({ lo, hi }) => {
      if (scale && (hi <= scale.min || lo >= scale.max)) return null;
      const off0 = lo === -Infinity || !seen(lo), off1 = hi === Infinity || !seen(hi);
      return [off0 ? r0 : at(lo), off1 ? r1 : at(hi), off0, off1];
    };
    for (const row of rows) {
      const y = axisY - level(row);
      for (const part of row.set) {
        const span = part.lo < part.hi && clip(part);
        if (part.lo === part.hi && seen(part.lo)) dot(part.lo, true);
        if (!span) continue;
        const [x0, x1, off0, off1] = span;
        strokes.push({ path: [...(off0 ? [] : [x0, axisY]), x0, y, x1, y, ...(off1 ? [] : [x1, axisY])], width: 1 });
        if (!off0) {
          risers.push([x0, y]);
          dot(part.lo, part.loIn);
        }
        if (!off1) {
          risers.push([x1, y]);
          dot(part.hi, part.hiIn);
        }
        pieces.set(row, [...(pieces.get(row) || []), span]);
      }
    }
    // What all rows share is marked under the lowest line.
    const fills = [];
    for (const part of rows.length > 1 && common !== 'none' ? rows.map(row => row.set).reduce((a, b) => intersect(a, b)) : []) {
      const span = part.lo < part.hi && clip(part);
      if (span) fills.push([span[0], axisY - rise, span[1], axisY]);
    }
    for (const mark of marks) {
      if (!seen(mark.value) || dots.has(mark.value)) continue;
      const x = at(mark.value);
      if (mark.mark === 'tick') strokes.push({ path: [x, axisY - size * .22, x, axisY + size * .22], width: .75 });
      else dots.set(mark.value, mark.mark === 'dot');
    }

    // Under the axis: each value, or the letter the teacher gave it. Neighbours that would touch move apart.
    const given = new Map();
    for (const row of rows) {
      ends(row.set).forEach((value, k) => {
        if (row.names?.[k] && !given.has(value)) given.set(value, row.names[k]);
      });
    }
    for (const mark of marks) if (mark.name && !given.has(mark.value)) given.set(mark.value, mark.name);
    const marked = new Set([...dots.keys(), ...marks.map(mark => mark.value)]);
    const under = values.filter(value => seen(value) && marked.has(value) && (bounded.has(value) || !lifted.has(value)))
      .map(value => ({ box: type(!lifted.has(value) && given.get(value) || exact(value).text), x: at(value) }));
    for (let k = 1; k < under.length; k++) {
      const over = under[k - 1].x + under[k - 1].box.w / 2 + size * .3 - (under[k].x - under[k].box.w / 2);
      if (over > 0) {
        under[k - 1].x -= over / 2;
        under[k].x += over / 2;
      }
    }
    for (const value of scale ? scale.ticks : []) {
      const x = at(value), box = type(String(value));
      strokes.push({ path: [x, axisY - size * .2, x, axisY + size * .2], width: .6 });
      if (scale.numbers && !under.some(other => Math.abs(other.x - x) < (other.box.w + box.w) / 2 + size * .3)) under.push({ box, x });
    }
    // Numbers and roots stand on one baseline; a stacked fraction hangs from the same top edge.
    const stacked = box => box.up > size, line = Math.max(0, ...under.filter(({ box }) => !stacked(box)).map(({ box }) => box.up));
    const labels = under.map(({ box, x }) => ({
      box, x: Math.min(W - 1 - box.w, Math.max(1, x - box.w / 2)), y: axisY + reach + (stacked(box) ? box.up : line)
    }));

    for (const [row, box] of boxes) {
      if (!pieces.has(row)) continue;
      const [x0, x1, off0, off1] = pieces.get(row).reduce((widest, span) => span[1] - span[0] > widest[1] - widest[0] ? span : widest);
      const bottom = axisY - level(row) - size * .2, half = box.w / 2;
      // Towards the end that runs off, or over the middle of a line that comes down at both ends,
      // and not where the line of a higher row comes down through it.
      const shares = off1 && !off0 ? [.86, .7, .5, .3, .14] : off0 && !off1 ? [.14, .3, .5, .7, .86] : [.5, .7, .3, .86, .14];
      const places = shares.map(share => x1 - x0 > box.w + 4
        ? Math.min(x1 - half - 2, Math.max(x0 + half + 2, x0 + share * (x1 - x0))) : (x0 + x1) / 2);
      const clear = x => !risers.some(([riser, top]) => top < bottom && riser > x - half - 2 && riser < x + half + 2);
      labels.push({ box, x: (places.find(clear) ?? places[0]) - half, y: bottom - box.down });
    }
    for (const [value, box] of lifted) labels.push({ box, x: Math.min(W - 1 - box.w, Math.max(1, at(value) - box.w / 2)), y: axisY - reach - box.down });
    if (name) labels.push({ box: name, x: a1 + 4, y: axisY + (name.up - name.down) / 2 });

    const depth = under.length ? reach + Math.max(...under.map(({ box }) => stacked(box) ? tall(box) : line + box.down)) : radius;
    return {
      W, H: Math.ceil(axisY + Math.max(depth, name ? tall(name) / 2 : 0) + 2), axisY, fills, strokes, labels, given,
      arrow: arrow ? [a1, axisY, a1 - 6.5, axisY - 2.6, a1 - 6.5, axisY + 2.6] : null,
      dots: [...dots].map(([value, closed]) => ({ value, x: at(value), y: axisY, r: radius, closed }))
    };
  }

  const api = { solve, intersect, exact, words, figure };
  if (inNode) module.exports = api;
  else window.numberLine = api;
})();
