// Look for an isolated, bracketed table in the original pixels. A 384x384
// model input has already lost much of the spacing and delimiter information.
// All bands below are [start, end) in the source canvas, not in model units.
function detectMatrixLayout(data, width, height, box) {
  const result = matrixProjection(data, width, height, box, .5);
  if (box.height >= 128) return result;
  // On small screenshots a thin bar may be entirely antialiased. Conversely,
  // a bracket cap can touch a digit in the projection at normal contrast.
  if (result && result.left !== '|' && box.height >= 36) return result;
  const faint = matrixProjection(data, width, height, box, .27);
  if (faint && (!result || faint.left === '\\|' || box.height < 36)) return faint;
  if (result) return result;
  const bold = matrixProjection(data, width, height, box, .74);
  return bold?.left === '[' ? bold : null;
}

function matrixProjection(data, width, height, box, threshold) {
  const { left: x0, top: y0, width: w, height: h, dark } = box;
  if (w < 10 || h < 18 || x0 < 0 || y0 < 0 || x0 + w > width || y0 + h > height) return null;

  // Use the central part of each stroke, excluding its antialiased fringe.
  function grayAt(x, y) {
    const i = ((y0 + y) * width + x0 + x) * 4;
    return (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
  }
  const ink = new Uint8Array(w * h);
  let low = 255, high = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const value = grayAt(x, y);
      low = Math.min(low, value);
      high = Math.max(high, value);
      ink[y * w + x] = value;
    }
  }
  const cutoff = dark ? low + (high - low) * threshold : high - (high - low) * threshold;
  const columns = new Uint8Array(w);
  for (let i = 0; i < ink.length; i++) {
    ink[i] = dark ? ink[i] > cutoff : ink[i] < cutoff;
    if (ink[i]) columns[i % w] = 1;
  }

  function bands(projection) {
    const ranges = [];
    let start = -1;
    for (let i = 0; i <= projection.length; i++) {
      if (projection[i]) {
        if (start < 0) start = i;
      } else if (start >= 0) {
        ranges.push([start, i]);
        start = -1;
      }
    }
    return ranges;
  }

  // Read the outside contour inwards on both sides. Braces have a vertical
  // shoulder, angles slope to the center, and parentheses flatten there.
  function delimiter([a, b], mirrored) {
    const size = b - a;
    if (size > h * .32) return null;
    const profile = [];
    let area = 0, fragmented = 0;
    for (let y = 0; y < h; y++) {
      let edge = size;
      for (let x = a; x < b; x++) {
        if (!ink[y * w + x]) continue;
        area++;
        // A separated stroke on the same scanline usually means that a
        // neighboring digit has merged with this delimiter in the projection.
        if (edge < size && !ink[y * w + x - 1]) fragmented++;
        edge = Math.min(edge, mirrored ? b - 1 - x : x - a);
      }
      if (edge < size) profile.push(edge / size);
    }
    const n = profile.length;
    if (n < .78 * h || fragmented > .05 * h) return null;
    if (size <= Math.max(2, .06 * h) && area > n * size * .7) return '|';
    const inset = t => {
      const i = Math.floor(t * n);
      return (profile[i] + profile[n - i - 1]) / 2;
    };
    if (inset(0) < .25 && inset(.25) < .1) return '[';
    if (inset(0) < .4) return null;
    if (inset(.35) > .12 && Math.abs(inset(.18) - inset(.35)) < .15) return '\\{';
    return inset(.25) > .33 ? '\\langle' : '(';
  }

  const runs = bands(columns);
  if (runs.length < 2) return null;
  let left = delimiter(runs[0], false);
  const end = delimiter(runs.at(-1), true);
  if (!left || (left !== end && !(left === '\\{' && end === null))) return null;
  if (end) {
    const sizes = [runs[0], runs.at(-1)].map(([a, b]) => b - a);
    if (Math.max(...sizes) > Math.min(...sizes) * 1.5 + 1) return null;
  }
  runs.shift();
  if (end) runs.pop();
  if (left === '|' && runs.length >= 3 &&
      delimiter(runs[0], false) === '|' && delimiter(runs.at(-1), true) === '|') {
    runs.shift();
    runs.pop();
    left = '\\|';
  }
  if (!runs.length) return null;
  const right = end ? ({ '[': ']', '(': ')', '\\{': '\\}', '\\langle': '\\rangle' }[left] || left) : '.';

  // A full-height rule inside an augmented matrix connects every row in the
  // projection. Set it aside and verify its position against the column gaps.
  let rule;
  if (end && (left === '[' || left === '(')) {
    const index = runs.findIndex((run, i) => i > 0 && i < runs.length - 1 && delimiter(run, false) === '|');
    if (index > 0) {
      [rule] = runs.splice(index, 1);
      for (let y = 0; y < h; y++) ink.fill(0, y * w + rule[0], y * w + rule[1]);
    }
  }
  const from = runs[0][0], to = runs.at(-1)[1];
  const lines = new Uint8Array(h);
  for (let y = 0; y < h; y++) {
    for (let x = from; x < to; x++) lines[y] |= ink[y * w + x];
  }
  const rowBands = bands(lines);
  // A fraction bar between tightly spaced numerator/denominator bands
  // belongs to the same cell. Don't count it as an extra row of a matrix.
  for (let i = 1; i < rowBands.length - 1; i++) {
    const [a, b] = rowBands[i - 1], [c, d] = rowBands[i], [e, f] = rowBands[i + 1];
    const textHeight = Math.min(b - a, f - e);
    if (d - c < .25 * textHeight && Math.max(c - b, e - d) < .45 * textHeight) {
      rowBands.splice(i - 1, 3, [a, f]);
      i--;
    }
  }
  const rows = rowBands.length;
  if (rows < 2) return null;
  const pitch = h / rows;
  if (pitch < 7 || rowBands.some(([a, b]) => b - a < .23 * pitch || b - a > 1.1 * pitch)) return null;

  // A lone brace often surrounds aligned equations. Require a wider gutter
  // there so that repeated operators are not mistaken for extra columns.
  const minGap = pitch * (end ? .20 : .40);
  const gaps = [];
  for (let i = 1; i < runs.length; i++) {
    const a = runs[i - 1][1], b = runs[i][0];
    if (b - a >= minGap) gaps.push({ a, b, size: b - a });
  }
  gaps.sort((a, b) => b.size - a.size);

  // Reuse row projections for all the candidate cuts and alignment checks.
  const rowInk = rowBands.map(([y1, y2]) => {
    const projection = new Uint8Array(w);
    for (let y = y1; y < y2; y++) {
      for (let x = from; x < to; x++) projection[x] |= ink[y * w + x];
    }
    return projection;
  });

  // Split widest first. A valid cut leaves content on both sides in every
  // row, including when one row contains a much longer expression.
  const colBands = [[from, to]];
  for (const {a, b, size} of gaps) {
    if (size < .5 * gaps[0].size) break;
    const i = colBands.findIndex(([l, r]) => l < a && r > b);
    if (i < 0) continue;
    const parts = [[colBands[i][0], a], [b, colBands[i][1]]];
    if (parts.every(([x1, x2]) => rowInk.every(row => row.subarray(x1, x2).includes(1)))) {
      colBands.splice(i, 1, ...parts);
    }
  }

  // A slanted glyph can end between pixel columns. Recover the fractional
  // edge from the darkest part of the boundary pixel and its outer neighbor.
  function coverage(x, [y1, y2]) {
    if (x < 0 || x >= w) return 0;
    let peak = 0;
    for (let y = y1; y < y2; y++) {
      const gray = grayAt(x, y);
      peak = Math.max(peak, dark ? gray - low : high - gray);
    }
    return peak / (high - low);
  }

  const spread = values => Math.max(...values) - Math.min(...values);
  const uncertainColumns = [];
  const align = colBands.map(([x1, x2], column) => {
    const edges = rowInk.map((row, i) => {
      const cell = row.subarray(x1, x2);
      const l = x1 + cell.indexOf(1), r = x1 + cell.lastIndexOf(1);
      const band = rowBands[i];
      return [l + 1 - coverage(l, band) - coverage(l - 1, band),
        r + coverage(r, band) + coverage(r + 1, band)];
    });
    // A stable center is evidence for centering, even when the OCR guesses
    // a different alignment for cells of almost identical width.
    const centers = spread(edges.map(([l, r]) => (l + r) / 2));
    if (centers <= Math.max(1, .025 * pitch)) return 'c';
    const starts = spread(edges.map(([l]) => l));
    const ends = spread(edges.map(([, r]) => r));
    const drift = Math.min(starts, ends);
    const minDifference = drift <= 1.5 ? Math.max(2, .05 * pitch) : .18 * pitch;
    if (drift > .09 * pitch || Math.abs(starts - ends) < minDifference) {
      uncertainColumns.push(column);
      return 'c';
    }
    return starts < ends ? 'l' : 'r';
  }).join('');

  const offset = (ranges, origin) => ranges.map(([a, b]) => [a + origin, b + origin]);
  const layout = { rows, cols: colBands.length, align, left, right,
    rowBands: offset(rowBands, y0), colBands: offset(colBands, x0) };
  if (uncertainColumns.length) layout.uncertainColumns = uncertainColumns;
  if (rule) {
    layout.separator = colBands.findIndex(([x], i) => i > 0 && colBands[i - 1][1] <= rule[0] && x >= rule[1]);
    if (layout.separator < 1) return null;
  }
  return layout;
}
