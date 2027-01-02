// Histograms and frequency polygons as a textbook prints them. Pure layout: what to paint, in CSS pixels
// at print size with y running down, in the same terms as number-line.js and shape-figure.js.
(() => {
  const inNode = typeof module !== 'undefined' && module.exports;
  const math = inNode ? require('./graph-math') : window.graphMath;

  // "1, 5, 9, 12, 1": the frequency of each class in turn. Relative frequencies are 0.1 or 1/4.
  function frequencies(source) {
    const parts = source.trim().split(/[\s,]+/).filter(Boolean);
    if (!parts.length) throw new Error('도수를 1, 5, 9, 12, 1처럼 쉼표로 나누어 입력하세요.');
    if (parts.length > 20) throw new Error('계급은 20개까지 그릴 수 있습니다.');
    return parts.map(part => {
      let value = NaN;
      try {
        value = math.constant(part);
      } catch { /* Reported below. */ }
      if (!(value >= 0)) throw new Error('도수는 0 이상의 수로 입력하세요.');
      return value;
    });
  }

  const clean = value => +value.toPrecision(12);
  // The first of 1, 2, 5, 10, … that is no smaller.
  const round = raw => {
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5, 10].find(k => k * magnitude >= raw * (1 - 1e-9)) * magnitude;
  };

  // series: { values, label }. kind 'bars' draws the first series as a histogram and any other as a polygon
  // over it; 'polygon' draws every series as a polygon; 'both' draws the first as both.
  function chart({ W, H, size, start, width, series, kind = 'bars', names = ['', ''], step = 0, grid = true }, type) {
    if (!Number.isFinite(start) || !(width > 0)) throw new Error('첫 계급의 시작은 수로, 계급의 크기는 양수로 입력하세요.');
    const count = Math.max(0, ...series.map(one => one.values.length));
    const most = Math.max(0, ...series.flatMap(one => one.values));
    const tall = box => box.up + box.down, gap = size * .4;
    // The scale of frequencies: round steps, up to the first line that holds the largest of them.
    const whole = series.every(one => one.values.every(Number.isInteger));
    const room = Math.max(2, Math.min(6, Math.floor((H - size * 3.5) / (size * 1.3))));
    const unit = step > 0 ? step : Math.max(whole ? 1 : 0, round((most || 1) / room));
    const lines = Math.ceil(most / unit - 1e-9) || 1, top = lines * unit;
    if (lines > 40) throw new Error('세로 눈금 간격이 너무 작습니다.');

    const ups = Array.from({ length: lines }, (_, k) => type(String(clean((k + 1) * unit))));
    const ends = Array.from({ length: count + 1 }, (_, k) => type(String(clean(start + k * width))));
    const zero = type('0'), across = names[0] ? type(names[0], false) : null, up = names[1] ? type(names[1], false) : null;
    const keys = series.map((one, n) => one.label ? { n, box: type(one.label, false) } : null).filter(Boolean);
    const head = Math.max(up ? tall(up) : 0, ...keys.map(key => tall(key.box)));
    const x0 = 2 + gap + Math.max(zero.w, up ? up.w / 2 - gap : 0, ...ups.map(box => box.w));
    const x1 = W - 2 - Math.max(across ? across.w + gap / 2 : 0, size * .3);
    const y0 = 2 + (head ? head + gap + size * .4 : size * .55);
    const y1 = H - 2 - gap - Math.max(tall(zero), ...ends.map(tall));
    if (x1 - x0 < size * 5 || y1 - y0 < size * 3) throw new Error('그림이 너무 작습니다. 크기를 키우세요.');
    // One class of room at each end, where a polygon comes down to the axis. Bars alone that begin at 0
    // stand against the axis, whose 0 is then theirs.
    const lead = kind === 'bars' && start === 0 ? 0 : 1;
    const each = (x1 - x0) / (count + lead + 1);
    const X = k => x0 + (k + lead) * each, Y = value => y1 - (y1 - y0) * value / top;

    const strokes = [], fills = [], dots = [], labels = [];
    for (let k = 1; k <= lines; k++) {
      const y = Y(k * unit);
      strokes.push(grid ? { path: [x0, y, x1, y], width: .4, tone: 'grid' } : { path: [x0 - size * .2, y, x0, y], width: .6 });
    }
    for (let k = 1; k <= count + lead + 1; k++) {
      const x = x0 + k * each;
      if (grid) strokes.push({ path: [x, y0, x, y1], width: .4, tone: 'grid' });
      else if (k <= count + lead) strokes.push({ path: [x, y1, x, y1 + size * .2], width: .6 });
    }
    series.forEach((one, n) => {
      if (n === 0 && kind !== 'polygon') {
        one.values.forEach((value, k) => {
          if (!(value > 0)) return;
          const path = [X(k), y1, X(k), Y(value), X(k + 1), Y(value), X(k + 1), y1];
          fills.push({ path, tone: 'bar' });
          strokes.push({ path, width: .8 });
        });
      }
      if (n === 0 && kind === 'bars' || !one.values.length) return;
      // From the middle of the empty class before the first to the middle of the one after the last.
      const path = [X(0) - each / 2, y1];
      one.values.forEach((value, k) => {
        path.push(X(k) + each / 2, Y(value));
        dots.push({ x: X(k) + each / 2, y: Y(value), r: size * .13, closed: true });
      });
      path.push(X(one.values.length) + each / 2, y1);
      strokes.push({ path, width: 1.1, dash: [undefined, 'dash', 'dot'][n % 3] });
    });
    strokes.push({ path: [x0, y0, x0, y1, x1, y1], width: .75 });

    // Under the axis every end of a class, or every second one where they would touch.
    const row = y1 + gap + Math.max(zero.up, ...ends.map(box => box.up));
    const every = Math.max(1, Math.ceil((Math.max(...ends.map(box => box.w)) + size * .3) / each));
    ends.forEach((box, k) => {
      if (k % every === 0 && (k || lead)) labels.push({ box, x: X(k) - box.w / 2, y: row });
    });
    // The 0 at the corner is the axis of frequencies'; classes that begin at 0 have their own beside it.
    if (start !== 0 || !lead) labels.push({ box: zero, x: x0 - gap - zero.w, y: row });
    ups.forEach((box, k) => labels.push({ box, x: x0 - gap - box.w, y: Y((k + 1) * unit) + (box.up - box.down) / 2 }));
    if (across) labels.push({ box: across, x: x1 + gap / 2, y: row });
    if (up) labels.push({ box: up, x: Math.max(1, x0 - up.w / 2), y: y0 - gap - up.down });
    // Which line is which, at the top right.
    let edge = x1;
    for (const { n, box } of keys.reverse()) {
      const y = y0 - gap - box.down;
      labels.push({ box, x: edge - box.w, y });
      const from = edge - box.w - size * .3;
      strokes.push({ path: [from - size * 1.7, y - box.up * .4, from, y - box.up * .4], width: 1.1, dash: [undefined, 'dash', 'dot'][n % 3] });
      edge = from - size * 2.4;
    }
    return { W, H, fills, strokes, dots, labels, plot: [x0, y0, x1, y1], top };
  }

  const api = { frequencies, chart };
  if (inNode) module.exports = api;
  else window.statChart = api;
})();
