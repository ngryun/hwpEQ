// Find circled choice labels by their outline and layout. The digit inside
// a small ① can be illegible to text OCR, even on a clear printed page.
const pageChoices = (() => {
  const diameter = m => m.y1 - m.y0;
  const center = m => (m.y1 + m.y0) / 2;
  // Faint outlines can have only a single antialiased pixel on downsized scans.
  function dark({ data }, i, threshold = 220) {
    const p = 4 * i;
    return 77 * data[p] + 150 * data[p + 1] + 29 * data[p + 2] < 256 * threshold;
  }

  function isLabel(frame, { x0, x1, y0, y1 }) {
    // Require a near-complete rim, clear corners, and ink *inside* the
    // circle. This rules out hollow ㅇ characters, zeros and square boxes.
    const w = x1 - x0, h = y1 - y0;
    if (Math.min(w, h) < 9 || Math.max(w, h) > 140 || w < h * .75 || w > h * 1.28) return false;
    const sectors = new Uint8Array(w <= 10 ? 16 : 20);
    let rim = 0, core = 0, corners = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (!dark(frame, y * frame.width + x)) continue;
        const dx = (2 * x + 1 - x0 - x1) / w;
        const dy = (2 * y + 1 - y0 - y1) / h;
        const r2 = dx * dx + dy * dy;
        if (r2 > 1.25) corners++;
        if (r2 < .32) core++;
        if (r2 < .51 || r2 > 1.21) continue;
        const a = Math.floor((Math.atan2(dy, dx) / (2 * Math.PI) + 1) * sectors.length) % sectors.length;
        if (!sectors[a]) { sectors[a] = 1; rim++; }
      }
    }
    const area = w * h;
    return rim >= sectors.length - 2 && corners <= .015 * area && core >= .018 * area && core < .19 * area;
  }

  function markers(frame, left, right) {
    const { width, height } = frame;
    const seen = new Uint8Array(width * height);
    const stack = [];
    const result = [];
    for (let y = 0; y < height; y++) {
      for (let x = left; x < right; x++) {
        const start = y * width + x;
        if (seen[start] || !dark(frame, start)) continue;
        seen[start] = 1;
        stack.push(start);
        let x0 = x, x1 = x, y1 = y;
        while (stack.length) {
          const p = stack.pop(), px = p % width, py = (p / width) | 0;
          x0 = Math.min(x0, px);
          x1 = Math.max(x1, px);
          y1 = Math.max(y1, py);
          for (let row = Math.max(0, py - 1); row < Math.min(height, py + 2); row++) {
            for (let col = Math.max(left, px - 1); col < Math.min(right, px + 2); col++) {
              const i = row * width + col;
              if (seen[i] || !dark(frame, i)) continue;
              seen[i] = 1;
              stack.push(i);
            }
          }
        }
        const box = { x0, y0: y, x1: x1 + 1, y1: y1 + 1 };
        if (isLabel(frame, box)) result.push(box);
      }
    }
    return result;
  }

  function content(frame, marker, right, spacing, diagram = false, prose = false) {
    // A choice can contain a fraction, superscript, or square root. Leave
    // space vertically, but stop before the next row or column's marker.
    const d = diameter(marker);
    const extra = prose ? .97 * d : Math.min(.97 * d, (spacing - d) / 2);
    let top = Math.max(0, Math.ceil(diagram ? marker.y0 - .15 * d : marker.y0 - extra));
    let bottom = Math.min(frame.height, Math.floor(diagram ? marker.y0 + spacing - .25 * d : marker.y1 + extra));
    const left = marker.x1;
    if (!diagram) {
      // Stop at blank rows so that the last words of a preceding question
      // cannot fall into a short numeric answer. Preserve thin fraction bars.
      if (prose) bottom = Math.min(frame.height, Math.floor(marker.y0 + spacing - .25 * d));
      const blank = y => {
        // A reduced numerator of 1 can be just one dark pixel wide.
        for (let x = left; x < right; x++) if (dark(frame, y * frame.width + x, 180)) return false;
        return true;
      };
      let gap = 0;
      for (let y = marker.y0 - 1; y >= top; y--) {
        gap = blank(y) ? gap + 1 : 0;
        if (gap > .3 * d) { top = y + gap; break; }
      }
      gap = 0;
      for (let y = marker.y1; y < bottom; y++) {
        gap = blank(y) ? gap + 1 : 0;
        if (gap > d * (prose ? .93 : .3)) { bottom = y - gap + 1; break; }
      }
    }
    // Large labels resolve individual strokes. Exclude the faint shadow
    // of a hand or a fold that touches the bottom of a photographed page.
    const threshold = d < 20 ? 220 : 180;
    let x0 = right, x1 = left, y0 = bottom, y1 = top;
    for (let x = left; x < right; x++) {
      const maxGap = x1 === left ? (diagram ? 2.4 : 1.4) : y1 - y0 > 1.4 * d ? 2 : .9;
      if (x - x1 > d * maxGap) break;
      let a = bottom, b = top;
      for (let y = top; y < bottom; y++) {
        if (!dark(frame, y * frame.width + x, threshold)) continue;
        a = Math.min(a, y);
        b = y + 1;
      }
      if (b <= a) continue;
      if (!diagram && !prose && b - a > d * 2.6) break; // vertical divider
      x0 = Math.min(x0, x);
      x1 = x + 1;
      y0 = Math.min(y0, a);
      y1 = Math.max(y1, b);
    }
    if (x1 - x0 < .13 * d || y1 - y0 < .36 * d) return null;
    if (diagram) {
      // A number-line illustration has long parallel strokes and can sit
      // entirely below its marker. Keep its labels out of formula OCR.
      let first;
      for (let y = y0; y < y1; y++) {
        let run = 0;
        for (let x = x0; x < x1; x++) {
          run = dark(frame, y * frame.width + x) ? run + 1 : 0;
          if (run < d * 1.65) continue;
          first ??= y;
          if (y - first > d * .5) return { x0, x1, y0, y1 };
          break;
        }
      }
      return null;
    }
    if (y0 >= marker.y1 || y1 <= marker.y0) return null;
    return { x0, x1, y0, y1 };
  }

  // A vertical list can contain both wrapped prose (a hanging indent)
  // and stacked fractions. Use the actual spacing to the next label.
  function verticalList(frame, right, near, first, d) {
    const row = near.filter(m => m.y0 >= first.y0 && Math.abs(m.x0 - first.x0) < .45 * d).slice(0, 5);
    if (row.length < 5) return;
    const intervals = row.slice(1).map((m, i) => m.y0 - row[i].y0);
    const pitch = Math.min(...intervals), widest = Math.max(...intervals);
    if (pitch <= d * 1.21 || pitch >= d * 3.2 || widest >= d * 6) return;
    if (widest > 1.55 * pitch && !intervals.every(k => Math.abs(k / pitch - Math.round(k / pitch)) <= .26)) return;
    const wrapped = widest - pitch > d * .4;
    const entries = row.map((marker, i) => {
      const gap = wrapped ? intervals[i] || 6 * d : pitch;
      const box = content(frame, marker, right, gap, false, wrapped);
      return { label: '①②③④⑤'[i], marker, box };
    });
    if (!entries.every(e => e.box && e.box.x1 - e.box.x0 >= 6 * d)) return;
    const prose = wrapped || entries.every(e => e.box.y1 - e.box.y0 < 1.4 * d);
    for (const item of entries) item.prose = prose;
    return entries;
  }

  // Isolated Hangul initials are often read as digits or operators. Separate
  // their ink by empty columns and inspect the horizontal and vertical strokes.
  function readJamo(frame, { marker, box }) {
    const d = diameter(marker);
    if (box.y1 - box.y0 > d * 1.05) return;
    const ink = (x, y) => dark(frame, y * frame.width + x, 165);
    const letters = [];
    let comma = false;
    for (let x = box.x0; x < box.x1; x++) {
      const left = x;
      let top = box.y1, bottom = box.y0;
      while (x < box.x1) {
        let empty = true;
        for (let y = box.y0; y < box.y1; y++) {
          if (!ink(x, y)) continue;
          empty = false;
          top = Math.min(top, y);
          bottom = Math.max(bottom, y + 1);
        }
        if (empty) break;
        x++;
      }
      if (x === left) continue;
      const w = x - left, h = bottom - top;
      if (comma) {
        if (w > d * .33 || h > d * .35 || top < center(marker)) return;
        comma = false;
        continue;
      }
      if (w < .4 * d || w > .9 * d || h < .29 * d || h > .85 * d || w < .73 * h) return;
      let bars = 0, first = h, last = -1, l = 0, r = 0;
      for (let y = top; y < bottom; y++) {
        let count = 0, sx = 0;
        for (let col = left; col < x; col++) {
          if (!ink(col, y)) continue;
          count++;
          sx += col - left + .5;
        }
        if (count >= .69 * w) {
          bars++;
          first = Math.min(first, y - top);
          last = y - top;
        } else if (sx < count * w * .38) l++;
        else if (sx > count * w * .62) r++;
      }
      const upper = first < h / 3, lower = last >= h * .6;
      let letter;
      if (upper && !lower && r >= .5 * h) letter = 'ㄱ';
      if (lower && !upper && l >= .5 * h) letter = 'ㄴ';
      if (upper && lower && l && !r) letter = 'ㄷ';
      if (upper && lower && bars >= 3 && ((l && r) || (h <= 5 && !l))) letter = 'ㄹ';
      if (!letter || letters.includes(letter)) return;
      letters.push(letter);
      comma = true;
    }
    return comma ? letters.join(', ') : undefined;
  }

  function detect(frame, left = 0, right = frame.width) {
    const found = markers(frame, left, right);
    const groups = [];
    const used = new Set();
    for (const first of found) {
      if (used.has(first)) continue;
      const d = diameter(first);
      const near = found.filter(m => !used.has(m) && Math.abs(diameter(m) - d) <= .24 * d &&
        m.y0 >= first.y0 - 1.5 * d && m.y0 < first.y0 + 21 * d);
      if (near.length < 5) continue;
      const vertical = verticalList(frame, right, near, first, d);
      if (vertical) {
        for (const { marker } of vertical) used.add(marker);
        groups.push(vertical);
        continue;
      }
      const row = near.filter(m => Math.abs(center(first) - center(m)) <= .45 * d + .04 * Math.abs(m.x0 - first.x0))
        .sort((a, b) => a.x0 - b.x0);
      const n = row.length;
      if (![1, 2, 3, 5].includes(n)) continue;
      const step = n > 1 ? (row[n - 1].x0 - row[0].x0) / (n - 1) : right - first.x0;
      if (step < 2.3 * d || row.some((m, i) => Math.abs(m.x0 - row[0].x0 - step * i) > .17 * step)) continue;
      let spacing = Infinity;
      if (n < 5) {
        const below = near.find(m => m.y0 > row[0].y0 + 1.24 * d && Math.abs(m.x0 - row[0].x0) < .65 * d);
        if (!below) continue;
        spacing = below.y0 - row[0].y0;
        if (spacing > 8 * d) continue;
        for (let i = n; i < 5; i++) {
          const prev = row[i - n];
          const match = near.find(m => Math.abs(m.y0 - prev.y0 - spacing) < .45 * d &&
            Math.abs(m.x0 - prev.x0) < .65 * d);
          if (!match) break;
          row.push(match);
        }
        if (row.length < 5) continue;
      }
      function crop(marker, i, diagram) {
        const end = (i + 1) % n && row[i + 1] ? row[i + 1].x0 : Math.min(right, Math.round(marker.x0 + step));
        const box = content(frame, marker, end, spacing, diagram);
        return { label: '①②③④⑤'[i], marker, box, diagram };
      }
      let items = [];
      if (n < 5 && spacing > 3.4 * d) items = row.map((marker, i) => crop(marker, i, true));
      if (!items.length || items.some(item => !item.box)) items = row.map((marker, i) => crop(marker, i, false));
      if (items.some(item => !item.box)) continue;
      // Never substitute a lone symbol. Require five different alternatives
      // composed exclusively of initials, with multiple comma-separated lists.
      const jamo = items.map(item => readJamo(frame, item));
      if (jamo.every(Boolean) && new Set(jamo).size === 5 && jamo.filter(s => s.includes(',')).length >= 2) {
        items.forEach((item, i) => { item.jamo = jamo[i]; });
      }
      for (const marker of row) used.add(marker);
      groups.push(items);
    }
    return groups;
  }

  return { detect };
})();
