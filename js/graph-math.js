// School graphs without a plotting library: a closed grammar for expressions, curve geometry and label type.
(() => {
  const functions = new Map([
    ['sin', Math.sin], ['cos', Math.cos], ['tan', Math.tan],
    ['abs', Math.abs], ['sqrt', Math.sqrt], ['exp', Math.exp],
    ['ln', Math.log], ['log', Math.log10], ['floor', Math.floor], ['ceil', Math.ceil]
  ]);
  const names = [...functions.keys(), 'frac', 'pi', 'x', 'y', 'e'].sort((a, b) => b.length - a.length);
  const invalid = () => { throw new Error('식과 괄호를 확인하세요. 예) 2x^2 - 3'); };

  // Expressions never become JavaScript source. The result says which variables it read.
  function expression(source) {
    if (source.length > 180) throw new Error('식을 180자 이내로 입력하세요.');
    const s = source.trim().toLowerCase()
      .replace(/\\(?:left|right)\b|\\[,!;]/g, ' ').replace(/\\(?:times|cdot)\b|[×·]/g, '*')
      .replace(/\\(?:dfrac|tfrac)\b/g, 'frac').replace(/\\([a-z]+)/g, '$1')
      .replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/\*\*/g, '^')
      .replace(/²/g, '^2').replace(/³/g, '^3').replace(/√/g, 'sqrt ')
      .replace(/\|([^|]+)\|/g, 'abs($1)');
    const tokens = [];
    for (const token of s.match(/(?:\d+(?:\.\d*)?|\.\d+)|[a-z]+|\S/g) || []) {
      if (!/^[a-z]/.test(token)) {
        tokens.push(token);
        continue;
      }
      // "xsin" and "xy" are products; a letter outside the whitelist stays whole and is refused below.
      for (let rest = token; rest;) {
        const name = names.find(known => rest.startsWith(known)) || rest;
        tokens.push(name);
        rest = rest.slice(name.length);
      }
    }
    const used = { x: false, y: false };
    let i = 0;
    function take(symbol) {
      if (tokens[i] !== symbol) return false;
      i++;
      return true;
    }
    function group() {
      const close = take('(') ? ')' : take('{') ? '}' : invalid();
      const value = sum();
      if (!take(close)) invalid();
      return value;
    }
    function atom() {
      if (tokens[i] === '(' || tokens[i] === '{') return group();
      if (take('x')) {
        used.x = true;
        return x => x;
      }
      if (take('y')) {
        used.y = true;
        return (x, y) => y;
      }
      if (take('pi') || take('π')) return () => Math.PI;
      if (take('e')) return () => Math.E;
      if (take('frac')) {
        const a = group(), b = group();
        return (x, y) => a(x, y) / b(x, y);
      }
      const name = tokens[i++];
      if (functions.has(name)) {
        const fn = functions.get(name);
        const base = name === 'log' && take('_') ? atom() : null;
        const exponent = ['sin', 'cos', 'tan'].includes(name) && take('^') ? atom() : null;
        const arg = tokens[i] === '(' || tokens[i] === '{' ? group() : power();
        if (base) return (x, y) => {
          const b = base(x, y);
          return b > 0 && b !== 1 ? Math.log(arg(x, y)) / Math.log(b) : NaN;
        };
        if (exponent) return (x, y) => fn(arg(x, y)) ** exponent(x, y);
        return (x, y) => fn(arg(x, y));
      }
      if (/^[a-z]+$/.test(name || '')) throw new Error('지원하지 않는 함수나 문자입니다. 변수는 x와 y만 쓸 수 있습니다.');
      if (!Number.isFinite(Number(name))) invalid();
      const scalar = Number(name);
      return () => scalar;
    }
    // Exponents associate to the right. -x^2 = -(x^2) and x^-2 = x^(-2).
    function power() {
      const base = atom();
      if (!take('^')) return base;
      const exponent = unary();
      return (x, y) => base(x, y) ** exponent(x, y);
    }
    function unary() {
      if (take('+')) return unary();
      if (!take('-')) return power();
      const value = unary();
      return (x, y) => -value(x, y);
    }
    function product() {
      let value = unary();
      while (true) {
        const divide = take('/');
        if (!divide && !take('*') && !/^[({πa-z]/.test(tokens[i] || '')) return value;
        const left = value, right = unary();
        value = divide ? (x, y) => left(x, y) / right(x, y) : (x, y) => left(x, y) * right(x, y);
      }
    }
    function sum() {
      let value = product();
      while (tokens[i] === '+' || tokens[i] === '-') {
        const subtract = tokens[i++] === '-';
        const left = value, right = product();
        value = subtract ? (x, y) => left(x, y) - right(x, y) : (x, y) => left(x, y) + right(x, y);
      }
      return value;
    }
    const fn = sum();
    if (i !== tokens.length) invalid();
    return { fn, ...used };
  }

  // y = f(x), with or without its left side.
  function compile(source) {
    const { fn, y } = expression(source.replace(/^\s*(?:y|[fgh]\s*\(\s*x\s*\))\s*=\s*/i, ''));
    if (y) throw new Error('y = 2x처럼 쓰거나, x^2 + y^2 = 4처럼 등식으로 입력하세요.');
    return fn;
  }

  function constant(source) {
    const { fn, x, y } = expression(source);
    const value = fn();
    if (x || y || !Number.isFinite(value)) throw new Error('2, -1/2, pi/2 같은 값을 입력하세요.');
    return value;
  }

  // What one line of the editor draws: a function of x, the vertical line x = c, or the curve F(x, y) = 0.
  function relation(source) {
    if (source.length > 180) throw new Error('식을 180자 이내로 입력하세요.');
    const sides = source.split('=');
    if (sides.length === 1) return { kind: 'function', fn: compile(source) };
    if (sides.length > 2) invalid();
    const bare = sides.map(side => side.replace(/\s/g, '').toLowerCase());
    for (const at of [0, 1]) {
      if (/^(?:y|[fgh]\(x\))$/.test(bare[at])) {
        const other = expression(sides[1 - at]);
        if (!other.y) return { kind: 'function', fn: other.fn };
      }
      if (bare[at] === 'x') {
        const other = expression(sides[1 - at]);
        if (!other.x && !other.y) {
          if (!Number.isFinite(other.fn())) invalid();
          return { kind: 'vertical', at: other.fn() };
        }
      }
    }
    const [left, right] = sides.map(expression);
    if (!left.x && !left.y && !right.x && !right.y) throw new Error('x나 y가 들어간 식을 입력하세요.');
    return { kind: 'implicit', fn: (x, y) => left.fn(x, y) - right.fn(x, y) };
  }

  // "a < b ≤ c" as its sides and the signs between them, however the signs were typed.
  function compared(source) {
    const parts = source
      .replace(/\\le(?:q|qq)?(?![A-Za-z])|<=|=<|[≦⩽]/g, '≤').replace(/\\ge(?:q|qq)?(?![A-Za-z])|>=|=>|[≧⩾]/g, '≥')
      .replace(/\\neq?(?![A-Za-z])|!=/g, '≠').replace(/\\lt(?![A-Za-z])/g, '<').replace(/\\gt(?![A-Za-z])/g, '>')
      .split(/([<>≤≥≠=])/);
    return { sides: parts.filter((part, k) => k % 2 === 0), signs: parts.filter((part, k) => k % 2) };
  }

  // A row with an inequality is a region of the plane: the curves that bound it, each left out of the region
  // where its sign is strict, and a measure that is positive inside the region. Any other row is none: null.
  function inequality(source) {
    if (source.length > 180) throw new Error('식을 180자 이내로 입력하세요.');
    const { sides, signs } = compared(source);
    if (signs.every(sign => sign === '=')) return null;
    if (signs.some(sign => sign === '=' || sign === '≠')) throw new Error('부등식은 y > x + 1, x^2 + y^2 <= 4처럼 <, >, <=, >=로 입력하세요.');
    const made = sides.map(expression);
    const gaps = signs.map((sign, k) => {
      const [less, more] = '<≤'.includes(sign) ? [made[k], made[k + 1]] : [made[k + 1], made[k]];
      return (x, y) => more.fn(x, y) - less.fn(x, y);
    });
    return {
      bounds: signs.map((sign, k) => ({ ...relation(sides[k] + '=' + sides[k + 1]), strict: '<>'.includes(sign) })),
      // Inside every part of a < b < c: the least of their measures, and no value where one of them has none.
      measure: gaps.length === 1 ? gaps[0] : (x, y) => gaps.reduce((least, gap) => Math.min(least, gap(x, y)), Infinity)
    };
  }

  function validRange([left, right, bottom, top]) {
    // Subtracting two large decimal endpoints can round a span of 0.001 down.
    const minimum = .001 - 2 * Number.EPSILON * 100000;
    return [left, right, bottom, top].every(v => Number.isFinite(v) && Math.abs(v) <= 100000)
      && right - left >= minimum && top - bottom >= minimum;
  }

  // About `count` round steps, or exactly the step a teacher asked for.
  function ticks(min, max, count, step) {
    if (!(step > 0)) {
      const unit = (max - min) / count;
      const magnitude = 10 ** Math.floor(Math.log10(unit));
      step = [1, 2, 5, 10].find(k => k * magnitude >= unit) * magnitude;
    }
    const values = [];
    if ((max - min) / step > 200) return values;
    for (let i = Math.ceil(min / step - 1e-8); i <= Math.floor(max / step + 1e-8); i++) {
      values.push(+((i * step).toPrecision(12)));
    }
    return values;
  }

  // Multiples of π as textbooks print them: −π, π/2, 3π/2. `text` is label source for mathParts.
  // A step the teacher chose must itself be a fraction of π; otherwise there is nothing to print: null.
  function piTicks(min, max, count, step) {
    const gcd = (a, b) => b ? gcd(b, a % b) : a;
    const unit = step > 0
      ? [1, 2, 3, 4, 6, 12].map(d => [Math.round(step * d / Math.PI), d])
        .find(([n, d]) => n > 0 && Math.abs(step * d / Math.PI - n) < 1e-9)
      : [[1, 12], [1, 6], [1, 4], [1, 2], [1, 1], [2, 1], [4, 1], [8, 1], [16, 1], [32, 1]]
        .find(([n, d]) => (max - min) / (Math.PI * n / d) <= count);
    const values = [];
    if (!unit) return step > 0 ? null : values;
    if ((max - min) * unit[1] / (Math.PI * unit[0]) > 200) return values;
    const [n, d] = unit, each = Math.PI * n / d;
    for (let i = Math.ceil(min / each - 1e-8); i <= Math.floor(max / each + 1e-8); i++) {
      const shared = gcd(Math.abs(i * n), d) || 1, top = Math.abs(i * n) / shared, bottom = d / shared;
      const text = (i < 0 ? '-' : '') + (top === 1 ? '' : top) + 'pi' + (bottom === 1 ? '' : '/' + bottom);
      values.push({ value: i * each, text: i ? text : '0' });
    }
    return values;
  }

  // Pixel space: x runs right from the left bound, y runs down from the top bound.
  // Abrupt jumps are subdivided. An unresolved jump is a path break, never a vertical pole.
  function trace(fn, [left, right, bottom, top], { w, h }, segment, from = left, to = right) {
    const a = Math.max(left, from), b = Math.min(right, to);
    if (!(a < b)) return;
    const units = (right - left) / w;
    const value = x => (top - fn(x)) * h / (top - bottom);
    const project = p => value(left + p * units);
    let budget = 12000;
    function join(x, y, u, v, depth) {
      if (!Number.isFinite(y) || !Number.isFinite(v) || Math.max(y, v) < 0 || Math.min(y, v) > h) return;
      if (Math.abs(y - v) > 2) {
        if (!depth || --budget < 0) return;
        const mid = (x + u) / 2, m = project(mid);
        if (!Number.isFinite(m)) return;
        if (Math.abs(m - (y + v) / 2) > .4) {
          join(x, y, mid, m, depth - 1);
          join(mid, m, u, v, depth - 1);
          return;
        }
      }
      // Clip in graph space, keeping even very steep straight lines accurate.
      const clip = a => Math.min(h, Math.max(0, a));
      const offset = a => y === v ? 0 : (clip(a) - a) * (u - x) / (v - y);
      segment(x + offset(y), clip(y), u + offset(v), clip(v));
    }
    // The ends of the interval are evaluated exactly, so √x starts at 0 and not a rounding error before it.
    const start = (a - left) / units, end = (b - left) / units;
    let x = start, y = value(a);
    for (let i = Math.floor(start * 4) + 1; i < end * 4; i++) {
      const v = project(i / 4);
      join(x, y, i / 4, v, 9);
      x = i / 4;
      y = v;
    }
    join(x, y, end, value(b), 9);
  }

  function polylines(fn, bounds, size, from, to) {
    const lines = [];
    let last;
    trace(fn, bounds, size, (x, y, u, v) => {
      if (!last || last[0] !== x || last[1] !== y) lines.push([[x, y]]);
      lines.at(-1).push(last = [u, v]);
    }, from, to);
    return lines;
  }

  // F(x, y) = 0 by marching squares, joined into polylines so dashes and labels can follow the curve.
  function contour(fn, [left, right, bottom, top], { w, h }, from = left, to = right, cell = 1.5) {
    const a = Math.max(left, from), b = Math.min(right, to);
    if (!(a < b)) return [];
    const x0 = (a - left) * w / (right - left), span = (b - a) * w / (right - left);
    const nx = Math.max(1, Math.ceil(span / cell)), ny = Math.max(1, Math.ceil(h / cell));
    const dx = span / nx, dy = h / ny, row = nx + 1;
    const at = (p, q) => fn(left + p * (right - left) / w, top - q * (top - bottom) / h);
    const values = new Float64Array(row * (ny + 1));
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) values[j * row + i] = at(x0 + i * dx, j * dy);
    }
    // Edge ids: 2k runs right from corner k, 2k + 1 runs down from it.
    const points = new Map();
    function cross(i, j, down) {
      const id = 2 * (j * row + i) + down;
      if (!points.has(id)) {
        const p = values[j * row + i], q = values[down ? (j + 1) * row + i : j * row + i + 1];
        let lo = 0, hi = 1, flo = p, fhi = q;
        for (let k = 0; k < 4; k++) {
          const mid = (lo + hi) / 2;
          const f = down ? at(x0 + i * dx, (j + mid) * dy) : at(x0 + (i + mid) * dx, j * dy);
          if ((f > 0) === (flo > 0)) [lo, flo] = [mid, f];
          else [hi, fhi] = [mid, f];
        }
        // Closing in on a root, the values shrink. Closing in on a pole of 1/x neither end does: no curve there.
        const real = Number.isFinite(flo + fhi) && !(Math.abs(flo) >= Math.abs(p) && Math.abs(fhi) >= Math.abs(q));
        const t = lo + (hi - lo) * (flo / (flo - fhi) || 0);
        points.set(id, real ? [x0 + (i + (down ? 0 : t)) * dx, (j + (down ? t : 0)) * dy] : null);
      }
      return points.get(id) ? id : -1;
    }
    const cases = ['', 'LB', 'BR', 'LR', 'TR', 0, 'TB', 'TL', 'TL', 'TB', 0, 'TR', 'LR', 'BR', 'LB', ''];
    const links = new Map();
    const link = (p, q) => links.get(p)?.push(q) ?? links.set(p, [q]);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * row + i;
        const tl = values[k], tr = values[k + 1], br = values[k + row + 1], bl = values[k + row];
        if (!Number.isFinite(tl + tr + br + bl)) continue;
        const index = (tl > 0) << 3 | (tr > 0) << 2 | (br > 0) << 1 | (bl > 0);
        // On a saddle the middle decides which pair of corners the curve cuts off.
        const pairs = cases[index] === 0
          ? ((tl + tr + br + bl > 0) === (index === 5) ? 'TLBR' : 'TRLB')
          : cases[index];
        for (let n = 0; n < pairs.length; n += 2) {
          const [p, q] = [pairs[n], pairs[n + 1]].map(side =>
            side === 'T' ? cross(i, j, 0) : side === 'B' ? cross(i, j + 1, 0) : side === 'L' ? cross(i, j, 1) : cross(i + 1, j, 1));
          if (p < 0 || q < 0 || p === q) continue;
          link(p, q);
          link(q, p);
        }
      }
    }
    const lines = [];
    function walk(start) {
      const line = [points.get(start)];
      for (let here = start; ;) {
        const next = links.get(here).pop();
        if (next === undefined) break;
        const back = links.get(next);
        back.splice(back.indexOf(here), 1);
        line.push(points.get(next));
        here = next;
      }
      if (line.length > 1) lines.push(line);
    }
    // Open curves from their ends first, then the closed ones.
    for (const [id, list] of links) if (list.length === 1) walk(id);
    for (const [id, list] of links) if (list.length) walk(id);
    return lines;
  }

  // Where measure(x, y) > 0, as polygons in pixel space that fill it together: whole runs of cells, and the
  // part of each cell the edge cuts through. Where the measure has no value, there is no region.
  function region(measure, [left, right, bottom, top], { w, h }, cell = 1) {
    const nx = Math.max(1, Math.ceil(w / cell)), ny = Math.max(1, Math.ceil(h / cell));
    const dx = w / nx, dy = h / ny, row = nx + 1;
    const at = (i, j) => measure(left + i * (right - left) / nx, top - j * (top - bottom) / ny);
    const values = new Float64Array(row * (ny + 1));
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) values[j * row + i] = at(i, j);
    }
    const shapes = [];
    for (let j = 0; j < ny; j++) {
      let run = -1;
      for (let i = 0; i <= nx; i++) {
        const k = j * row + i;
        const corners = i < nx && [[i, j, values[k]], [i + 1, j, values[k + 1]], [i + 1, j + 1, values[k + row + 1]], [i, j + 1, values[k + row]]];
        const count = corners ? corners.filter(corner => corner[2] > 0).length : 0;
        if (count === 4) {
          if (run < 0) run = i;
          continue;
        }
        if (run >= 0) shapes.push([run * dx, j * dy, i * dx, j * dy, i * dx, (j + 1) * dy, run * dx, (j + 1) * dy]);
        run = -1;
        if (!count) continue;
        const shape = [];
        corners.forEach(([p, q, value], n) => {
          const [u, v, next] = corners[(n + 1) % 4];
          if (value > 0) shape.push(p * dx, q * dy);
          if ((value > 0) === (next > 0)) return;
          // The edge of the region is where the measure passes zero. Where it stops having a value instead,
          // as √x does at 0, that place is searched for.
          let t = value / (value - next);
          if (!Number.isFinite(t)) {
            let near = 0, far = 1;
            for (let step = 0; step < 6; step++) {
              t = (near + far) / 2;
              if ((at(p + (u - p) * t, q + (v - q) * t) > 0) === (value > 0)) near = t;
              else far = t;
            }
            t = (near + far) / 2;
          }
          shape.push((p + (u - p) * t) * dx, (q + (v - q) * t) * dy);
        });
        shapes.push(shape);
      }
    }
    return shapes;
  }

  // |f| keeps growing on the way to x: a vertical asymptote, unlike a jump, a root or the edge of √x.
  function diverges(fn, x, side) {
    const scale = Math.max(1, Math.abs(x));
    let last = NaN, step = NaN;
    for (const distance of [1e-3, 1e-5, 1e-7, 1e-9]) {
      const value = Math.abs(fn(x + side * distance * scale));
      if (!Number.isFinite(value) || value - last <= 0 || value - last < step / 2) return false;
      step = value - last;
      last = value;
    }
    return true;
  }

  // Lines a textbook dashes: x = a where the curve runs off, y = b where it levels out.
  function asymptotes(fn, [left, right], from = left, to = right) {
    const a = Math.max(left, from), b = Math.min(right, to);
    const vertical = [];
    if (!(a < b)) return { vertical, horizontal: [] };
    const n = 1200, step = (b - a) / n;
    const state = value => Number.isFinite(value) ? (value > 0 ? 1 : -1) : 0;
    const add = x => {
      if (x <= a || x >= b || vertical.some(v => Math.abs(v - x) < step / 2)) return;
      if (diverges(fn, x, 1) || diverges(fn, x, -1)) vertical.push(x);
    };
    let before = NaN, last = fn(a);
    for (let i = 1; i <= n; i++) {
      const x = a + i * step, value = fn(x);
      if (state(last) !== state(value)) {
        // A change of sign or of being defined: close in on where it happens.
        let lo = x - step, hi = x;
        for (let k = 0; k < 60; k++) {
          const mid = (lo + hi) / 2;
          if (state(fn(mid)) === state(last)) lo = mid;
          else hi = mid;
        }
        add(hi);
      } else if (Math.abs(last) > Math.abs(before) && Math.abs(last) >= Math.abs(value)) {
        // A peak with one sign on both sides, like 1/x²: climb it.
        let lo = x - 2 * step, hi = x;
        for (let k = 0; k < 80; k++) {
          const p = lo + (hi - lo) / 3, q = hi - (hi - lo) / 3;
          if (Math.abs(fn(p)) < Math.abs(fn(q))) lo = p;
          else hi = q;
        }
        add((lo + hi) / 2);
      }
      before = last;
      last = value;
    }
    const level = side => {
      const [near, p, q, r] = [10, 1e4, 1e6, 1e8].map(x => fn(side * x));
      const unit = Math.max(1, Math.abs(r));
      // A constant is its own graph, not an asymptote.
      if (near === r || !(Math.abs(q - r) <= 1e-4 * unit && Math.abs(p - r) <= 1e-2 * unit)) return NaN;
      return Math.round(r * 1e6) / 1e6 + 0;
    };
    const horizontal = [from <= left ? level(-1) : NaN, to >= right ? level(1) : NaN].filter(Number.isFinite);
    return { vertical: vertical.sort((p, q) => p - q), horizontal: [...new Set(horizontal)] };
  }

  // Where a continuous fn crosses zero, such as the ends of the region between two curves.
  function crossings(fn, left, right) {
    const found = [], n = 800, step = (right - left) / n;
    let last = fn(left);
    if (last === 0) found.push(left);
    for (let i = 1; i <= n; i++) {
      const x = left + i * step, value = fn(x);
      if (value === 0) found.push(x);
      else if (Number.isFinite(last) && Number.isFinite(value) && last && (last > 0) !== (value > 0)) {
        let lo = x - step, hi = x;
        for (let k = 0; k < 50; k++) {
          const mid = (lo + hi) / 2;
          if ((fn(mid) > 0) === (last > 0)) lo = mid;
          else hi = mid;
        }
        if (Math.abs(fn(lo)) <= Math.abs(last)) found.push((lo + hi) / 2);
      }
      last = value;
    }
    return found;
  }

  const upright = ['sin', 'cos', 'tan', 'log', 'ln', 'exp', 'lim', 'max', 'min'];
  const greek = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ',
    mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', phi: 'φ', omega: 'ω'
  };
  const words = [...upright, ...Object.keys(greek), 'sqrt', 'frac'].sort((a, b) => b.length - a.length);

  // Label source to a small tree: text, scripts, stacked fractions and roots.
  // Names of points and axes keep "/" on the line (m/s); with Korean in them they are plain words.
  // "5 cm", "12 cm^2", "(kg)": a unit after a number or alone in brackets is upright, a little apart from the number.
  const unitAfter = /^(.*[^\s,])(?:\s+([cmk]?m|[mk]?g|[mk]?L)|(?<=\d)([cmk]m|[mk]g|[mk]L))(?:\^?([23])|([²³]))?$/;
  const unitAlone = /^\(([cmk]?m|[mk]?g|[mk]?L)(?:\^?([23])|([²³]))?\)$/;
  function mathParts(source, stack = true) {
    if (/[가-힣]/.test(source)) return [{ text: source.trim() }];
    const unit = (name, power, raised) => {
      const index = power || (raised ? String('²³'.indexOf(raised) + 2) : '');
      return index ? { base: { text: name }, sup: [{ text: index }] } : { text: name };
    };
    const alone = source.trim().match(unitAlone), after = source.trim().match(unitAfter);
    if (alone) return [{ text: '(' }, unit(alone[1], alone[2], alone[3]), { text: ')' }];
    if (after) return [...mathParts(after[1], stack), { text: '\u2009' }, unit(after[2] || after[3], after[4], after[5])];
    const text = source.replace(/\\(?:left|right)\b|\\[,!;]/g, '').replace(/\\(?:dfrac|tfrac)\b/g, 'frac')
      .replace(/\\times\b/g, '×').replace(/\\cdot\b/g, '·').replace(/\\(?:le|leq)\b/g, '≤').replace(/\\(?:ge|geq)\b/g, '≥')
      .replace(/²/g, '^2').replace(/³/g, '^3');
    const list = [];
    for (const token of text.match(/\\?[A-Za-z]+|\d+(?:\.\d+)?|\s+|<=|>=|[\s\S]/gu) || []) {
      if (!/^\\?[A-Za-z]/.test(token)) {
        list.push(token);
        continue;
      }
      for (let rest = token.replace('\\', ''); rest;) {
        const word = words.find(known => rest.startsWith(known)) || rest[0];
        list.push(word);
        rest = rest.slice(word.length);
      }
    }
    let i = 0;
    const inside = node => node.group || [node];
    function atom() {
      const token = list[i++];
      if (token === '(' || token === '{') {
        const close = token === '(' ? ')' : '}';
        const group = row(close);
        if (list[i] === close) i++;
        return { group, bare: token === '{' };
      }
      if ((token === 'sqrt' || token === '√') && i < list.length) {
        while (/^\s+$/.test(list[i]) && i + 1 < list.length) i++;
        return { sqrt: inside(atom()) };
      }
      if (token === 'frac' && list[i] === '{') {
        const num = inside(atom());
        return { num, den: list[i] === '{' ? inside(atom()) : [] };
      }
      if (greek[token]) return { text: greek[token], italic: true };
      if (/^[a-z]{2,}$/.test(token)) return { text: token, fn: true };
      if (/^[A-Za-z]$/.test(token)) return { text: token, italic: true };
      return { text: token };
    }
    function scripted() {
      let node = atom();
      while ((list[i] === '^' || list[i] === '_') && i + 1 < list.length) {
        const key = list[i++] === '^' ? 'sup' : 'sub';
        const negative = list[i] === '-' && i + 1 < list.length;
        if (negative) i++;
        if (!node.base) node = { base: node };
        node[key] = [...(negative ? [{ text: '−' }] : []), ...inside(atom())];
      }
      return node;
    }
    function row(stop) {
      const items = [];
      let run = 0;   // where the product that a following "/" divides begins
      while (i < list.length && list[i] !== stop) {
        const token = list[i];
        const operand = items.length && !items.at(-1).space;
        if (/^\s+$/.test(token)) {
          i++;
          run = items.length;
        } else if (token === '/' && stack && run < items.length && /^[^\s+\-=,)}]/.test(list[i + 1] || '')) {
          i++;
          const num = items.splice(run);
          items.push({ num: num.length === 1 ? inside(num[0]) : num, den: inside(scripted()) });
        } else if (/^(?:[+\-=<>≤≥×·*,]|<=|>=)$/.test(token)) {
          i++;
          const sign = { '-': '−', '*': '×', '<=': '≤', '>=': '≥' }[token] || token;
          // A sign with nothing before it belongs to the number: −1, not − 1.
          items.push({ text: sign, space: token === ',' ? 'after' : operand || /[=<>≤≥]/.test(sign) ? 'both' : 'none' });
          run = items.length;
        } else {
          items.push(scripted());
        }
      }
      return items;
    }
    return row();
  }

  // Ink around a baseline at y = 0 (y grows down): { text, font, x, y } and { line: [x, y, …], width }.
  // `measure(text, font)` is the canvas; nothing here touches one.
  function layout(parts, size, measure, family = 'serif') {
    const moved = (item, dx, dy) => item.line
      ? { ...item, line: item.line.map((n, k) => n + (k % 2 ? dy : dx)) }
      : { ...item, x: item.x + dx, y: item.y + dy };
    const nested = (box, dx, dy) => box.ink.map(item => moved(item, dx, dy));
    function box(node) {
      if (node.group) {
        return layout(node.bare ? node.group : [{ text: '(' }, ...node.group, { text: ')' }], size, measure, family);
      }
      if (node.base) {
        const base = box(node.base), small = size * .68;
        const sup = layout(node.sup || [], small, measure, family), sub = layout(node.sub || [], small, measure, family);
        const lean = node.base.italic ? size * .05 : size * .02;
        return {
          w: base.w + lean + Math.max(sup.w, sub.w),
          up: Math.max(base.up, node.sup ? size * .4 + sup.up : 0),
          down: Math.max(base.down, node.sub ? size * .2 + sub.down : 0),
          ink: [...base.ink, ...nested(sup, base.w + lean, -size * .4), ...nested(sub, base.w + lean * .4, size * .2)]
        };
      }
      if (node.num) {
        const small = size * .84, axis = size * .27, gap = size * .13, pad = size * .14;
        const num = layout(node.num, small, measure, family), den = layout(node.den, small, measure, family);
        const w = Math.max(num.w, den.w) + 2 * pad;
        return {
          w, up: axis + gap + num.down + num.up, down: gap + den.up + den.down - axis,
          ink: [
            ...nested(num, (w - num.w) / 2, -axis - gap - num.down),
            ...nested(den, (w - den.w) / 2, gap + den.up - axis),
            { line: [pad * .3, -axis, w - pad * .3, -axis], width: size * .055 }
          ]
        };
      }
      if (node.sqrt) {
        const body = layout(node.sqrt, size, measure, family), top = body.up + size * .14, hook = size * .5;
        return {
          w: hook + body.w + size * .08, up: top + size * .05, down: Math.max(body.down, size * .12),
          ink: [
            { line: [size * .04, -size * .3, size * .14, -size * .36, size * .3, size * .1, hook - size * .04, -top, hook + body.w + size * .06, -top], width: size * .055 },
            ...nested(body, hook, 0)
          ]
        };
      }
      const font = (node.italic ? 'italic ' : '') + size + 'px ' + family;
      return { w: measure(node.text, font), up: size * .72, down: size * .22, ink: [{ text: node.text, font, x: 0, y: 0 }] };
    }
    const result = { w: 0, up: 0, down: 0, ink: [] };
    parts.forEach((node, index) => {
      const before = parts[index - 1];
      // sin x and log₂ x, but sin(x).
      if ((before?.fn || before?.base?.fn) && !(node.group && !node.bare)) result.w += size * .16;
      if (node.space === 'both') result.w += size * .22;
      const part = box(node);
      result.ink.push(...nested(part, result.w, 0));
      result.w += part.w + (node.space === 'both' ? size * .22 : node.space === 'after' ? size * .2 : 0);
      result.up = Math.max(result.up, part.up);
      result.down = Math.max(result.down, part.down);
    });
    return result;
  }

  // A PNG from a canvas carries no print size, and a word processor would place a 600 dpi bitmap
  // six times too large. The pHYs chunk after the header states it.
  function withDensity(png, dpi) {
    const perMetre = Math.round(dpi / .0254);
    const chunk = new Uint8Array(21), view = new DataView(chunk.buffer);
    view.setUint32(0, 9);
    chunk.set([0x70, 0x48, 0x59, 0x73], 4);
    view.setUint32(8, perMetre);
    view.setUint32(12, perMetre);
    chunk[16] = 1;
    let crc = -1;
    for (let i = 4; i < 17; i++) {
      crc ^= chunk[i];
      for (let k = 0; k < 8; k++) crc = crc >>> 1 ^ (crc & 1 ? 0xedb88320 : 0);
    }
    view.setUint32(17, ~crc >>> 0);
    const out = new Uint8Array(png.length + 21);
    out.set(png.subarray(0, 33));
    out.set(chunk, 33);
    out.set(png.subarray(33), 54);
    return out;
  }

  const api = {
    expression, compile, constant, relation, compared, inequality, validRange, ticks, piTicks,
    trace, polylines, contour, region, asymptotes, crossings, mathParts, layout, withDensity
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.graphMath = api;
})();
