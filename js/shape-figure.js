// Plane figures and solids as a textbook prints them: triangles, polygons, angles between lines, sectors and
// simple solids, each from a few numbers. Pure layout: what to paint, in CSS pixels at print size with y
// running down, in the same terms as number-line.js and stat-chart.js.
(() => {
  const inNode = typeof module !== 'undefined' && module.exports;
  const math = inNode ? require('./graph-math') : window.graphMath;

  const rad = degrees => degrees * Math.PI / 180;
  const unit = (x, y) => {
    const long = Math.hypot(x, y) || 1;
    return [x / long, y / long];
  };
  const number = (source, message) => {
    let value = NaN;
    try {
      value = math.constant(source);
    } catch { /* Reported below. */ }
    if (!Number.isFinite(value)) throw new Error(message);
    return value;
  };
  // "A, B, C": what to write at each place in turn; an empty place writes nothing.
  const list = source => (source || '').split(',').map(part => part.trim());
  const numbers = (source, count, message) => {
    const parts = list(source);
    if (parts.length !== count || parts.some(part => !part)) throw new Error(message);
    return parts.map(part => number(part, message));
  };

  // Everything is built with y running up around any origin, at `scale` pixels to a unit of length; fit()
  // turns it over and moves it into the picture.
  // An arc as a run of short lines: angles in radians, counterclockwise.
  function arc(cx, cy, rx, from, to, ry = rx) {
    const steps = Math.max(2, Math.ceil(Math.abs(to - from) / rad(2))), path = [];
    for (let k = 0; k <= steps; k++) {
      const t = from + (to - from) * k / steps;
      path.push(cx + rx * Math.cos(t), cy + ry * Math.sin(t));
    }
    return path;
  }
  const tall = box => box.up + box.down;
  // A label beside a place: pushed along a direction until its box clears the place by `gap`.
  function beside(box, at, towards, gap) {
    const [ux, uy] = unit(...towards);
    const reach = Math.abs(ux) * box.w / 2 + Math.abs(uy) * tall(box) / 2 + gap;
    return { box, cx: at[0] + ux * reach, cy: at[1] + uy * reach };
  }

  // The mark of an angle at a corner, from direction `from` counterclockwise to `to`, with what is written
  // in it. A right angle gets a square, and 90° written in it is left out. Angles side by side around one
  // point take arcs of two sizes in turn, so that each reads as its own.
  function corner(made, at, from, to, text, { type, size }, reach = Infinity, grow = 1) {
    if (!text) return;
    while (to <= from) to += 2 * Math.PI;
    const wide = to - from, middle = (from + to) / 2, along = [Math.cos(middle), Math.sin(middle)];
    const right = Math.abs(wide - Math.PI / 2) < 1e-4;
    const r = Math.min(size * (right ? .75 : 1.05), reach * .4) * grow;
    if (right) {
      const a = [Math.cos(from), Math.sin(from)], b = [Math.cos(to), Math.sin(to)];
      made.strokes.push({ path: [at[0] + a[0] * r, at[1] + a[1] * r, at[0] + (a[0] + b[0]) * r, at[1] + (a[1] + b[1]) * r,
        at[0] + b[0] * r, at[1] + b[1] * r], width: .6 });
      if (/^(90°?|직각)$/.test(text)) return;
    } else {
      made.strokes.push({ path: arc(at[0], at[1], r, from, to), width: .6 });
    }
    const box = type(text);
    // Far enough in for the two sides to make room: a narrow angle carries its label further out.
    const half = Math.hypot(box.w, tall(box)) / 2;
    const room = wide < Math.PI ? half / Math.sin(wide / 2) * .85 : 0;
    const out = Math.max((right ? r * 1.42 : r) + size * .12 + Math.abs(along[0]) * box.w / 2 + Math.abs(along[1]) * tall(box) / 2, room);
    made.labels.push({ box, cx: at[0] + along[0] * out, cy: at[1] + along[1] * out });
  }

  // A polygon through `points` with names at its corners, and what is written on its sides and in its angles.
  function outline(made, points, { names = [], sides = [], angles = [], diagonals = 'none', shade = false }, tools) {
    const { type, size } = tools, n = points.length;
    const area = points.reduce((sum, [x, y], k) => sum + x * points[(k + 1) % n][1] - points[(k + 1) % n][0] * y, 0);
    const turn = area < 0 ? -1 : 1;   // 1 where the corners run counterclockwise
    const flat = points.flat();
    if (shade) made.fills.push({ path: flat, tone: 'shade' });
    made.strokes.push({ path: [...flat, flat[0], flat[1]], width: 1 });
    const pairs = diagonals === 'one' ? points.slice(2, n - 1).map((point, k) => [0, k + 2])
      : diagonals === 'all' ? points.flatMap((point, i) => points.map((other, j) => [i, j])).filter(([i, j]) => j > i + 1 && !(i === 0 && j === n - 1))
      : [];
    for (const [i, j] of pairs) made.strokes.push({ path: [...points[i], ...points[j]], width: .6 });
    // The way out of the figure across the side that starts at corner k.
    const out = k => {
      const [x, y] = points[k], [nx, ny] = points[(k + 1) % n];
      return unit((ny - y) * turn, -(nx - x) * turn);
    };
    points.forEach((point, k) => {
      const before = points[(k + n - 1) % n], after = points[(k + 1) % n];
      const a = out((k + n - 1) % n), b = out(k);
      const away = Math.hypot(a[0] + b[0], a[1] + b[1]) > 1e-9 ? [a[0] + b[0], a[1] + b[1]] : [a[1], -a[0]];
      if (names[k]) made.labels.push(beside(type(names[k]), point, away, size * .22));
      if (sides[k]) made.labels.push(beside(type(sides[k]), [(point[0] + after[0]) / 2, (point[1] + after[1]) / 2], b, size * .28));
      const to = Math.atan2(before[1] - point[1], before[0] - point[0]), from = Math.atan2(after[1] - point[1], after[0] - point[0]);
      const short = Math.min(Math.hypot(before[0] - point[0], before[1] - point[1]), Math.hypot(after[0] - point[0], after[1] - point[1]));
      if (turn > 0) corner(made, point, from, to, angles[k], tools, short);
      else corner(made, point, to, from, angles[k], tools, short);
    });
  }

  const empty = () => ({ fills: [], strokes: [], dots: [], labels: [] });

  // A triangle ABC with A at the top: from three sides, two sides and the angle between, or a side and the
  // angles at its ends.
  function triangle({ rule = 'sss', values, names = 'A, B, C', sides = '', angles = '' }) {
    const wrong = {
      sss: '세 변의 길이를 AB, BC, CA 순서로 3, 4, 5처럼 입력하세요.',
      sas: '두 변과 끼인각을 AB, ∠B, BC 순서로 4, 60, 5처럼 입력하세요.',
      asa: '한 변과 양 끝 각을 ∠B, BC, ∠C 순서로 50, 6, 60처럼 입력하세요.'
    }[rule];
    const [p, q, r] = numbers(values, 3, wrong);
    let a, c, B;
    if (rule === 'sss') {
      [c, a] = [p, q];
      if (!(p > 0 && q > 0 && r > 0) || p + q <= r || q + r <= p || r + p <= q) throw new Error('삼각형이 되려면 가장 긴 변이 나머지 두 변의 합보다 짧아야 합니다.');
      B = Math.acos((a * a + c * c - r * r) / (2 * a * c));
    } else if (rule === 'sas') {
      [c, B, a] = [p, rad(q), r];
      if (!(a > 0 && c > 0 && q > 0 && q < 180)) throw new Error('변의 길이는 양수, 끼인각은 0°와 180° 사이로 입력하세요.');
    } else {
      [B, a] = [rad(p), q];
      if (!(a > 0 && p > 0 && r > 0 && p + r < 180)) throw new Error('변의 길이는 양수로, 두 각은 합이 180°보다 작게 입력하세요.');
      c = a * Math.sin(rad(r)) / Math.sin(rad(p + r));
    }
    const points = [[c * Math.cos(B), c * Math.sin(B)], [0, 0], [a, 0]];
    const b = Math.hypot(points[0][0] - a, points[0][1]), C = Math.acos((a * a + b * b - c * c) / (2 * a * b));
    const shown = value => String(+value.toFixed(2)), [A0, B0, C0] = [...list(names), '', '', ''].map((name, k) => name || 'ABC'[k]);
    const make = (scale, tools) => {
      const made = empty();
      outline(made, points.map(([x, y]) => [x * scale, y * scale]), { names: list(names), sides: list(sides), angles: list(angles) }, tools);
      return made;
    };
    // What was not given, to check the figure against the problem.
    make.note = A0 + B0 + ' = ' + shown(c) + ', ' + B0 + C0 + ' = ' + shown(a) + ', ' + C0 + A0 + ' = ' + shown(b)
      + ' · ∠' + A0 + ' = ' + shown((Math.PI - B - C) * 180 / Math.PI) + '°, ∠' + B0 + ' = ' + shown(B * 180 / Math.PI) + '°, ∠' + C0 + ' = ' + shown(C * 180 / Math.PI) + '°';
    return make;
  }

  // Any polygon from the coordinates of its corners: (0,0), (4,0), (5,3), (1,3).
  function polygon({ points: source, names = '', sides = '', angles = '', diagonals = 'none' }) {
    const wrong = '꼭짓점의 좌표를 (0,0), (4,0), (5,3), (1,3)처럼 차례로 입력하세요.';
    const found = [...(source || '').matchAll(/\(([^(),]*),([^(),]*)\)/g)];
    if (found.length < 3 || found.length > 12 || (source || '').replace(/\([^()]*\)/g, '').replace(/[\s,]/g, '')) throw new Error(wrong);
    const points = found.map(match => [number(match[1], wrong), number(match[2], wrong)]);
    const spread = Math.max(...points.map(point => point[0])) - Math.min(...points.map(point => point[0]))
      + Math.max(...points.map(point => point[1])) - Math.min(...points.map(point => point[1]));
    if (points.some((point, k) => Math.hypot(point[0] - points[(k + 1) % points.length][0], point[1] - points[(k + 1) % points.length][1]) < spread * 1e-6)) {
      throw new Error('이웃한 두 꼭짓점이 같은 자리에 있습니다.');
    }
    return (scale, tools) => {
      const made = empty();
      outline(made, points.map(([x, y]) => [x * scale, y * scale]), { names: list(names), sides: list(sides), angles: list(angles), diagonals }, tools);
      return made;
    };
  }

  // A regular polygon on a level side, named counterclockwise from the top.
  function regular({ n, names = '', side = '', angle = '', outer = '', diagonals = 'none' }) {
    const count = Number(n);
    if (!Number.isInteger(count) || count < 3 || count > 12) throw new Error('변의 수는 3부터 12까지의 자연수로 입력하세요.');
    const first = count % 2 ? 90 : 90 + 180 / count, low = Math.floor((count - 1) / 2);
    const points = Array.from({ length: count }, (_, k) => [Math.cos(rad(first + k * 360 / count)), Math.sin(rad(first + k * 360 / count))]);
    const at = k => Array.from({ length: count }, (_, j) => j === k ? 1 : 0);
    const shown = value => String(+value.toFixed(2));
    const make = (scale, tools) => {
      const made = empty(), placed = points.map(([x, y]) => [x * scale, y * scale]);
      // The level side carries the length, the corner at its left the angle, and the one at its right the
      // angle outside, on that side drawn on.
      outline(made, placed, {
        names: list(names), diagonals,
        sides: at(low).map(on => on ? side.trim() : ''), angles: at(low).map(on => on ? angle.trim() : '')
      }, tools);
      if (outer.trim()) {
        const [x, y] = placed[low + 1], long = Math.hypot(x - placed[low][0], y - placed[low][1]);
        made.strokes.push({ path: [x, y, x + Math.max(long * .55, tools.size * 2.6), y], width: 1 });
        const next = placed[(low + 2) % count];
        corner(made, [x, y], 0, Math.atan2(next[1] - y, next[0] - x), outer.trim(), tools, long);
      }
      return made;
    };
    make.note = '한 내각 ' + shown(180 - 360 / count) + '°, 한 외각 ' + shown(360 / count) + '°, 대각선 ' + count * (count - 3) / 2 + '개';
    return make;
  }

  // One angle, two lines that cross, or two parallel lines and a line across them.
  function lines({ form = 'parallel', angle = '60', names = '', upper = '', lower = '' }) {
    const degrees = number(String(angle), '각의 크기를 60처럼 도(°)로 입력하세요.');
    const [least, most] = form === 'angle' ? [5, 355] : form === 'cross' ? [15, 165] : [25, 155];
    if (!(degrees >= least && degrees <= most)) throw new Error('각의 크기는 ' + least + '°부터 ' + most + '°까지 그릴 수 있습니다.');
    const t = rad(degrees), called = list(names), first = list(upper), second = list(lower);
    return (scale, tools) => {
      const made = empty(), { type, size } = tools, L = scale;
      const line = (x0, y0, x1, y1) => made.strokes.push({ path: [x0, y0, x1, y1], width: 1 });
      const name = (text, at, towards) => text && made.labels.push(beside(type(text), at, towards, size * .25));
      if (form === 'angle') {
        // ∠AOB: O at the corner, A along the level side.
        const end = [L * Math.cos(t), L * Math.sin(t)];
        line(L, 0, 0, 0);
        line(0, 0, ...end);
        corner(made, [0, 0], 0, t, first[0], tools, L);
        name(called[0], [0, 0], [-Math.cos(t / 2), -Math.sin(t / 2)]);
        name(called[1], [L * .92, 0], [0, t < Math.PI ? -1 : 1]);
        name(called[2], [end[0] * .92, end[1] * .92], t < Math.PI ? [-Math.sin(t), Math.cos(t)] : [Math.sin(t), -Math.cos(t)]);
        return made;
      }
      if (form === 'cross') {
        // Two lines through one point, leaning as much one way as the other.
        const a = [Math.cos(t / 2), Math.sin(t / 2)], b = [Math.cos(-t / 2), Math.sin(-t / 2)];
        line(-a[0] * L, -a[1] * L, a[0] * L, a[1] * L);
        line(-b[0] * L, -b[1] * L, b[0] * L, b[1] * L);
        [[-t / 2, t / 2], [t / 2, Math.PI - t / 2], [Math.PI - t / 2, Math.PI + t / 2], [Math.PI + t / 2, 2 * Math.PI - t / 2]]
          .forEach(([from, to], k) => corner(made, [0, 0], from, to, first[k], tools, L, k % 2 ? .78 : 1));
        name(called[0], [a[0] * L, a[1] * L], a);
        name(called[1], [b[0] * L, b[1] * L], b);
        return made;
      }
      const d = L * .4, reach = L * .36, lean = 1 / Math.tan(t);
      line(-L, d, L, d);
      line(-L, -d, L, -d);
      line(-(d + reach) * lean, -(d + reach), (d + reach) * lean, d + reach);
      [[d * lean, d, first], [-d * lean, -d, second]].forEach(([x, y, texts]) => {
        [[0, t], [t, Math.PI], [Math.PI, Math.PI + t], [Math.PI + t, 2 * Math.PI]]
          .forEach(([from, to], k) => corner(made, [x, y], from, to, texts[k], tools, Math.min(2 * d / Math.sin(t), L), k % 2 ? .78 : 1));
      });
      name(called[0], [L, d], [1, 0]);
      name(called[1], [L, -d], [1, 0]);
      name(called[2], [(d + reach) * lean, d + reach], [Math.cos(t), Math.sin(t)]);
      return made;
    };
  }

  // A circle with a sector in it, the sector alone, or a chord and the piece it cuts off.
  function sector({ form = 'circle', angle = '60', names = 'O, A, B', radius = '', inner = '', curve = '', shade = false }) {
    const degrees = number(String(angle), '중심각의 크기를 60처럼 도(°)로 입력하세요.');
    if (!(degrees >= 5 && degrees <= 355)) throw new Error('중심각은 5°부터 355°까지 그릴 수 있습니다.');
    const t = rad(degrees), called = list(names);
    // The sector alone opens upwards; inside a circle it hangs down.
    const middle = form === 'sector' ? Math.PI / 2 : -Math.PI / 2;
    return (scale, tools) => {
      const made = empty(), { type, size } = tools, R = scale;
      const from = middle - t / 2, to = middle + t / 2, hangs = form !== 'sector';
      const end = at => [R * Math.cos(at), R * Math.sin(at)];
      // A is the end on the left whichever way the sector opens.
      const [A, B] = hangs ? [end(from), end(to)] : [end(to), end(from)];
      const bow = arc(0, 0, R, from, to);
      if (shade) made.fills.push({ path: form === 'chord' ? bow : [0, 0, ...bow], tone: 'shade' });
      made.strokes.push({ path: form === 'sector' ? bow : arc(0, 0, R, 0, 2 * Math.PI), width: 1 });
      if (form === 'chord') made.strokes.push({ path: [...A, ...B], width: 1 });
      else made.strokes.push({ path: [...A, 0, 0, ...B], width: 1 });
      made.dots.push({ x: 0, y: 0, r: size * .11, closed: true });
      const name = (text, at, towards, gap = .25) => text && made.labels.push(beside(type(text), at, towards, size * gap));
      // The centre is named on the side away from the sector, where nothing is drawn.
      name(called[0], [0, 0], form === 'chord' ? [0, 1] : [-Math.cos(middle), -Math.sin(middle)], .3);
      name(called[1], A, A);
      name(called[2], B, B);
      if (form !== 'chord') {
        // On the side of OA that faces away from the sector.
        name(radius.trim(), [A[0] / 2, A[1] / 2], hangs ? [A[1], -A[0]] : [-A[1], A[0]], .28);
        corner(made, [0, 0], from, to, inner.trim(), tools, R);
      }
      name(curve.trim(), [R * Math.cos(middle), R * Math.sin(middle)], [Math.cos(middle), Math.sin(middle)], .3);
      return made;
    };
  }

  // Prisms, pyramids, cylinders, cones and a sphere, seen from a little above with the hidden edges dashed.
  const tilt = rad(20), flatten = Math.sin(tilt), stand = Math.cos(tilt);
  function solid({ form = 'cylinder', n = 5, wide = '3', high = '4', base = '', height = '', slant = '' }) {
    const r = number(String(wide), '밑면의 반지름(크기)을 3처럼 양수로 입력하세요.');
    const h = form === 'sphere' ? r : number(String(high), '높이를 4처럼 양수로 입력하세요.');
    if (!(r > 0 && h > 0) || h / r > 12 || r / h > 12) throw new Error('밑면과 높이는 양수로, 한쪽이 다른 쪽의 12배를 넘지 않게 입력하세요.');
    const count = Number(n), flatSided = ['prism', 'pyramid', 'frustum'].includes(form);
    if (flatSided && (!Number.isInteger(count) || count < 3 || count > 8)) throw new Error('밑면의 변의 수는 3부터 8까지의 자연수로 입력하세요.');
    const texts = [base, height, slant].map(text => text.trim());
    const top = form === 'prism' || form === 'cylinder' ? 1 : form === 'frustum' || form === 'conefrustum' ? .5 : 0;

    return (scale, tools) => {
      const made = empty(), { type, size } = tools;
      const name = (text, at, towards, gap = .28) => text && made.labels.push(beside(type(text), at, towards, size * gap));
      const R = r * scale, H = h * scale * stand, b = R * flatten;
      const dash = 'dash';
      if (flatSided) {
        // Corners of the two ends in space: x across, y away from the eye, z up. Turned a little so that no
        // two edges fall on one another.
        const turn = rad(-90 + 108 / count);
        const ring = (radius, z) => Array.from({ length: count }, (_, k) => {
          const at = turn + k * 2 * Math.PI / count;
          return [radius * Math.cos(at), radius * Math.sin(at), z];
        });
        const low = ring(r, 0), up = top ? ring(r * top, h) : [[0, 0, h]];
        const corners = [...low, ...up], apex = count;
        // Faces with their corners counterclockwise from outside.
        const faces = [low.map((corner, k) => count - 1 - k)];
        if (top) faces.push(up.map((corner, k) => count + k));
        for (let k = 0; k < count; k++) {
          const next = (k + 1) % count;
          faces.push(top ? [k, next, count + next, count + k] : [k, next, apex]);
        }
        const seen = face => {
          const [p, q, s] = face.map(index => corners[index]);
          const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
          const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          return -normal[1] * stand + normal[2] * flatten > 1e-9;
        };
        const edges = new Map();
        for (const face of faces) {
          const open = seen(face);
          face.forEach((from, k) => {
            const to = face[(k + 1) % face.length], key = Math.min(from, to) + '-' + Math.max(from, to);
            edges.set(key, { ends: [from, to], open: open || edges.get(key)?.open });
          });
        }
        const flat = ([x, y, z]) => [x * scale, (z * stand + y * flatten) * scale];
        const drawn = [...edges.values()].map(edge => ({ ...edge, path: edge.ends.flatMap(index => flat(corners[index])) }));
        for (const { path, open } of drawn) made.strokes.push({ path, width: open ? 1 : .7, dash: open ? undefined : dash });
        const between = path => [(path[0] + path[2]) / 2, (path[1] + path[3]) / 2];
        // The length of the base goes under its lowest edge that can be seen.
        const front = drawn.filter(edge => edge.open && edge.ends.every(index => index < count)).sort((a, b) => between(a.path)[1] - between(b.path)[1])[0];
        if (front) {
          const [x0, y0, x1, y1] = front.path, across = unit(y1 - y0, x0 - x1);
          name(texts[0], between(front.path), across[1] < 0 ? across : [-across[0], -across[1]]);
        }
        if (texts[1] && form === 'prism') {
          // Beside the upright edge furthest to the right.
          const side = drawn.filter(edge => edge.ends[0] < count !== edge.ends[1] < count).sort((a, b) => between(b.path)[0] - between(a.path)[0])[0];
          name(texts[1], between(side.path), [1, 0]);
        } else if (texts[1]) {
          made.strokes.push({ path: [0, 0, 0, H], width: .7, dash });
          name(texts[1], [0, H * .5], [-1, 0], .2);
        }
        return made;
      }
      if (form === 'sphere') {
        made.strokes.push({ path: arc(0, 0, R, 0, 2 * Math.PI), width: 1 });
        made.strokes.push({ path: arc(0, 0, R, Math.PI, 2 * Math.PI, b), width: .8 });
        made.strokes.push({ path: arc(0, 0, R, 0, Math.PI, b), width: .7, dash });
        made.dots.push({ x: 0, y: 0, r: size * .11, closed: true });
        if (texts[0]) {
          made.strokes.push({ path: [0, 0, R, 0], width: .7, dash });
          name(texts[0], [R / 2, 0], [0, 1], .2);
        }
        return made;
      }
      // Round solids: the ends are ellipses, and the sides touch them where a line from the point above does.
      const R1 = R * top, b1 = b * top;
      const peak = top === 1 ? Infinity : H / (1 - top);
      if (peak <= b * 1.02) throw new Error('이 비율로는 옆면이 보이지 않습니다. 높이를 더 크게 하세요.');
      const touch = top === 1 ? 0 : Math.asin(b / peak);
      const right = [R * Math.cos(touch), b * Math.sin(touch)], above = [R1 * Math.cos(touch), H + b1 * Math.sin(touch)];
      made.strokes.push({ path: arc(0, 0, R, Math.PI - touch, 2 * Math.PI + touch, b), width: 1 });
      made.strokes.push({ path: arc(0, 0, R, touch, Math.PI - touch, b), width: .7, dash });
      if (top) made.strokes.push({ path: arc(0, H, R1, 0, 2 * Math.PI, b1), width: 1 });
      made.strokes.push({ path: [...right, ...above], width: 1 });
      made.strokes.push({ path: [-right[0], right[1], -above[0], above[1]], width: 1 });
      if (texts[0]) {
        made.strokes.push({ path: [0, 0, R, 0], width: .7, dash });
        made.dots.push({ x: 0, y: 0, r: size * .09, closed: true });
        name(texts[0], [R / 2, 0], [0, 1], .2);
      }
      if (texts[1] && form === 'cylinder') {
        name(texts[1], [R, H / 2], [1, 0]);
      } else if (texts[1]) {
        made.strokes.push({ path: [0, 0, 0, H], width: .7, dash });
        name(texts[1], [0, H * .5], [-1, 0], .2);
      }
      if (form !== 'cylinder') {
        const across = unit(above[1] - right[1], right[0] - above[0]);
        name(texts[2], [(right[0] + above[0]) / 2, (right[1] + above[1]) / 2], across[0] > 0 ? across : [-across[0], -across[1]]);
      }
      return made;
    };
  }

  const kinds = { triangle, polygon, regular, lines, sector, solid };

  // Everything a figure paints, as [left, bottom, right, top].
  function extent({ fills, strokes, dots, labels }) {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    const take = (x, y) => {
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    };
    for (const { path } of [...fills, ...strokes]) for (let k = 0; k < path.length; k += 2) take(path[k], path[k + 1]);
    for (const { x, y, r } of dots) {
      take(x - r, y - r);
      take(x + r, y + r);
    }
    for (const { box: label, cx, cy } of labels) {
      take(cx - label.w / 2, cy - tall(label) / 2);
      take(cx + label.w / 2, cy + tall(label) / 2);
    }
    return box;
  }

  // The figure as large as the picture allows, and the picture cut to the figure: lines grow with the
  // scale while labels keep their size, so the scale is found by trying.
  function figure({ W, H, size, kind, ...spec }, type) {
    if (!kinds[kind]) throw new Error('그릴 도형을 고르세요.');
    const make = kinds[kind](spec), tools = { type, size }, margin = 3;
    const sized = scale => {
      const made = make(scale, tools), box = extent(made);
      return { made, box, w: box[2] - box[0], h: box[3] - box[1] };
    };
    let scale = 40, now = sized(scale);
    for (let turn = 0; turn < 6; turn++) {
      const far = sized(scale * 1.5);
      const grown = (a, b, room) => {
        const rate = (b - a) / (scale * .5);
        return rate > 1e-9 ? (room - (a - rate * scale)) / rate : Infinity;
      };
      const next = Math.min(grown(now.w, far.w, W - 2 * margin), grown(now.h, far.h, H - 2 * margin));
      if (!(next > 0) || next === Infinity) throw new Error('그림이 너무 작습니다. 크기를 키우거나 글자를 줄이세요.');
      const settled = Math.abs(next - scale) < scale * 1e-4;
      scale = next;
      now = sized(scale);
      if (settled) break;
    }
    const over = Math.max(now.w / (W - 2 * margin), now.h / (H - 2 * margin));
    if (over > 1.002) now = sized(scale /= over);
    const lines = extent({ ...now.made, labels: [] });
    if (Math.max(lines[2] - lines[0], lines[3] - lines[1]) < size * 3.2) throw new Error('그림이 너무 작습니다. 크기를 키우거나 글자를 줄이세요.');
    // Turned over, and moved so that the figure starts at the margin.
    const X = x => x - now.box[0] + margin, Y = y => now.box[3] - y + margin;
    const turned = path => path.map((value, k) => k % 2 ? Y(value) : X(value));
    return {
      W: Math.min(W, Math.ceil(now.w + 2 * margin)), H: Math.min(H, Math.ceil(now.h + 2 * margin)), scale, note: make.note || '',
      fills: now.made.fills.map(fill => ({ ...fill, path: turned(fill.path) })),
      strokes: now.made.strokes.map(stroke => ({ ...stroke, path: turned(stroke.path) })),
      dots: now.made.dots.map(dot => ({ ...dot, x: X(dot.x), y: Y(dot.y) })),
      labels: now.made.labels.map(({ box, cx, cy }) => ({ box, x: X(cx) - box.w / 2, y: Y(cy) + (box.up - box.down) / 2 }))
    };
  }

  const api = { figure, kinds: Object.keys(kinds) };
  if (inNode) module.exports = api;
  else window.shapeFigure = api;
})();
