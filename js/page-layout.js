// Layout analysis for printed exams. Use page pixels for boundaries, allowing
// math and prose to be recognized independently with their original coordinates.
const examLayout = (() => {
  const mid = b => (b.y0 + b.y1) / 2;
  const height = b => b.y1 - b.y0;
  const width = b => b.x1 - b.x0;
  function union(parts) {
    return { x0: Math.min(...parts.map(b => b.x0)), x1: Math.max(...parts.map(b => b.x1)),
      y0: Math.min(...parts.map(b => b.y0)), y1: Math.max(...parts.map(b => b.y1)) };
  }

  // Find the center rule, which is often several percent off center in a photo.
  function divider(frame) {
    const { width: w, height: h, data } = frame;
    let best = 0, center = 0;
    const radius = Math.max(2, Math.round(w / 160));
    for (let x = Math.floor(w * .39); x < w * .61; x += radius) {
      let count = 0;
      for (let y = 0; y < h; y += 2) {
        for (let j = -radius; j <= radius; j++) {
          if (data[(y * w + x + j) * 4] < 170) { count++; break; }
        }
      }
      if (count > best) { best = count; center = x; }
    }
    return best > h * .29 ? center : 0;
  }

  // Suppress page borders and long table rules in the segmentation mask only.
  function pageMask(frame, cuts) {
    const { width: w, height: h } = frame;
    const data = frame.data.slice();
    const fill = i => { data[i * 4] = 255; };
    const radius = Math.max(1, Math.floor(w / 320));
    for (let x = 0; x < w; x++) {
      if (x > w * .09 && x < w * .91 && !cuts.some(c => Math.abs(c - x) < w * .023)) continue;
      let count = 0;
      for (let y = 0; y < h; y++) if (data[(y * w + x) * 4] < 200) count++;
      if (count > h * .14) {
        for (let y = 0; y < h; y++) for (let j = x; j < Math.min(w, x + radius); j++) fill(y * w + j);
      }
    }
    const rules = new Set();
    for (let y = 0; y < h; y++) {
      let count = 0;
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4] < 150) count++;
        else count = 0;
        if (count > w * .15) {
          rules.add(y);
          break;
        }
      }
    }
    for (const y of rules) {
      for (let row = Math.max(0, y - 1); row <= Math.min(h - 1, y + 1); row++) {
        for (let x = 0; x < w; x++) fill(row * w + x);
      }
    }
    return { width: w, height: h, data };
  }

  function bounds(frame, box, threshold = 185) {
    let x0 = box.x1, x1 = box.x0, y0 = box.y1, y1 = box.y0, count = 0;
    for (let y = box.y0; y < box.y1; y++) {
      for (let x = box.x0; x < box.x1; x++) {
        if (frame.data[4 * (frame.width * y + x)] > threshold) continue;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1);
        y0 = Math.min(y0, y); y1 = y + 1;
        count++;
      }
    }
    return count >= 3 ? { x0, x1, y0, y1 } : null;
  }

  // A small negative digit is vulnerable to resampling differences across
  // canvas implementations. Isolate the digit only for a centered minus
  // with clear whitespace before a single full-height glyph.
  function afterMinus(frame, box) {
    const h = height(box);
    if (width(box) < h * 1.1 || width(box) > h * 2.6) return;
    let gap = 0;
    for (let x = box.x0; x < box.x1; x++) {
      let y = box.y0;
      while (y < box.y1 && frame.data[4 * (frame.width * y + x)] > 190) y++;
      if (y === box.y1) { gap++; continue; }
      if (gap >= Math.max(2, h * .16) && box.x1 - x <= h * .94) {
        const minus = bounds(frame, { ...box, x1: x - gap }, 190);
        if (!minus || width(minus) < .48 * h || width(minus) > 1.35 * h ||
            height(minus) > h * .24 || Math.abs(mid(minus) - mid(box)) > .16 * h) return;
        const digit = bounds(frame, { ...box, x0: x }, 190);
        if (digit && height(digit) >= .9 * h) return digit;
      }
      gap = 0;
    }
  }

  // Move detector edges to a nearby empty column so a Korean particle
  // adjacent to a formula is not fed into the equation recognizer.
  function edge(frame, line, x) {
    let best = Infinity, at = Math.round(x);
    const range = Math.min(14, Math.max(3, Math.round(height(line) * .26)));
    for (let k = Math.max(line.x0, at - range); k <= Math.min(line.x1, Math.round(x) + range); k++) {
      let ink = 0;
      for (let y = line.y0; y < line.y1; y++) {
        if (frame.data[4 * (y * frame.width + k)] < 175) ink++;
      }
      const cost = Math.abs(k - x) + ink * 3;
      if (cost < best) { best = cost; at = k; }
    }
    return Math.max(line.x0, Math.min(line.x1, at));
  }

  function split(frame, line, boxes) {
    const parts = [];
    function add(x0, x1, region) {
      // A fraction can project above and below the baseline found in prose.
      // Only extend that equation, staying between the adjacent text rows.
      const y0 = region ? Math.min(line.y0, region.y0) : line.y0;
      const y1 = region ? Math.max(line.y1, region.y1) : line.y1;
      const box = bounds(frame, { x0, x1, y0, y1 });
      if (box && (width(box) >= 2 || height(box) > 4)) parts.push({ box, math: !!region });
    }
    let start = line.x0;
    for (const region of boxes.sort((a,b) => a.x0 - b.x0)) {
      const left = Math.max(start, edge(frame, line, region.x0));
      const right = edge(frame, line, region.x1);
      if (right <= left) continue;
      add(start, left);
      add(left, right, region);
      start = right;
    }
    add(start, line.x1);
    return parts;
  }

  // On a photographed page a light vertical stroke or a pen mark may
  // connect several rows. Split only across sustained valleys in ink density.
  function separate(frame, line, math) {
    const h = height(line), w = width(line);
    if (h < w * .14 || w < frame.width * .14 || h < 36) return [line];
    const counts = [];
    for (let y = line.y0; y < line.y1; y++) {
      let count = 0;
      for (let x = line.x0; x < line.x1; x++) if (frame.data[(frame.width * y + x) * 4] < 160) count++;
      counts.push(count);
    }
    const sorted = counts.slice().sort((a, b) => a - b);
    const threshold = Math.max(3, sorted[Math.floor(.88 * h)] * .24);
    const gaps = [];
    for (let i = 0; i < h;) {
      if (counts[i] > threshold) { i++; continue; }
      const start = i;
      while (i < h && counts[i] <= threshold) i++;
      const center = line.y0 + Math.round((start + i) / 2);
      if (start && i < h && i - start >= Math.max(3, w / 160) &&
          !math.some(b => center > b.y0 + 2 && center < b.y1 - 2 && height(b) < w * .18 &&
            width(b) > w * .12 && i - start < height(b) * .22)) gaps.push(center);
    }
    const rows = [];
    let top = line.y0;
    for (const bottom of [...gaps, line.y1]) {
      let a = top, b = bottom;
      while (a < b && counts[a - line.y0] <= threshold) a++;
      while (b > a && counts[b - line.y0 - 1] <= threshold) b--;
      if (b - a >= 4) rows.push({ ...line, y0: Math.max(top, a - 2), y1: Math.min(bottom, b + 2) });
      top = bottom;
    }
    return rows.length > 1 ? rows : [line];
  }

  function plan(frame, left, right, detections, groups) {
    const options = groups.map(items => ({ items, box: union(items.flatMap(item => [item.marker, item.box])) }));
    const inside = b => options.some(({ box }) => mid(b) >= box.y0 - 2 && mid(b) <= box.y1 + 2);
    const math = detections.filter(b => !inside(b) && b.score >= .28 && width(b) > 3 &&
      height(b) < (right - left) * .36);
    const lines = pageOcrLayout.bands(frame, left, right).flatMap(b => separate(frame, b, math)).filter(b => !inside(b));
    // One tall detection can bridge a numerator, a bar and a denominator.
    for (const b of math) {
      const matches = lines.filter(line => mid(line) >= b.y0 && mid(line) < b.y1 &&
        line.x0 < b.x1 && line.x1 > b.x0);
      if (matches.length > 1 && height(b) < (right - left) * .16 &&
          lines.indexOf(matches.at(-1)) - lines.indexOf(matches[0]) === matches.length - 1 &&
          matches.every(m => width(m) <= width(b) * 1.6)) {
        Object.assign(matches[0], union(matches));
        lines.splice(lines.indexOf(matches[0]) + 1, matches.length - 1);
      }
    }
    const rows = [];
    for (const [i, box] of lines.entries()) {
      const regions = math.filter(b => mid(b) >= box.y0 - 2 && mid(b) < box.y1 + 2).map(b => {
        if (b.score < .7 || height(b) < height(box) * 1.45) return { ...b, y0: box.y0, y1: box.y1 };
        return { ...b, y0: Math.max(lines[i - 1]?.y1 ?? 0, Math.floor(b.y0)),
          y1: Math.min(lines[i + 1]?.y0 ?? frame.height, Math.ceil(b.y1)) };
      });
      const parts = split(frame, box, regions);
      if (parts.length) rows.push({ box, parts });
    }
    return [...rows, ...options].sort((a, b) => a.box.y0 - b.box.y0);
  }

  function sample(image, box, w, h, padding, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(image, box.x0, box.y0, width(box), height(box), padding, padding,
      width(box) * scale, height(box) * scale);
    const data = ctx.getImageData(0, 0, w, h).data;
    const pixels = new Uint8Array(w * h);
    for (let i = 0; i < pixels.length; i++) pixels[i] = data[i * 4 + 1];
    return pixels;
  }

  async function locate(image, left, right, read) {
    const scale = Math.min(640 / (right - left), 1920 / image.height);
    const w = Math.ceil((right - left) * scale / 32) * 32;
    const h = Math.ceil(image.height * scale / 32) * 32;
    const box = { x0: left, x1: right, y0: 0, y1: image.height };
    const pixels = sample(image, box, w, h, 0, scale);
    const detections = await read({ page: 'detect', pixels, width: w, height: h });
    return detections.map(b => ({ x0: left + b.x0 / scale, x1: left + b.x1 / scale,
      y0: b.y0 / scale, y1: b.y1 / scale, score: b.score }));
  }

  async function korean(image, box, read, pad = 4) {
    const scale = Math.min((48 - pad * 2) / height(box), 2160 / width(box));
    const w = Math.max(32, 8 * Math.ceil((width(box) * scale + pad * 2) / 8));
    const pixels = sample(image, box, w, 48, pad, scale);
    const chars = await read({ page: 'kor', pixels, width: w });
    const text = chars.map(c => c.text).join('').normalize('NFC').trim();
    const letters = chars.map(c => ({ ...c, x: box.x0 + (c.x * w - pad) / scale }));
    return { text, letters, score: chars.length ? Math.min(...chars.map(c => c.score)) : 0 };
  }

  // Korean grammatical particles touch math in print. Use their positions
  // from the full line, not a guessed replacement in the decoded equation.
  function refine(frame, row, letters) {
    const boxes = [];
    for (const part of row.parts) {
      if (!part.math) continue;
      let { x0, x1 } = part.box;
      const glyphs = letters.filter(c => c.text.trim() && c.x >= x0 - 1 && c.x < x1);
      for (const [i, c] of glyphs.entries()) {
        if (c.score < .79 || !/^[은는이가을를의에과와로일]$/.test(c.text) || !i) continue;
        const prev = glyphs[i - 1], next = glyphs[i + 1];
        const left = edge(frame, row.box, (prev.x + c.x) / 2);
        if (left > x0) boxes.push({ ...part.box, x0, x1: left });
        x0 = next ? edge(frame, row.box, (c.x + next.x) / 2) : x1;
      }
      if (x0 < x1) boxes.push({ ...part.box, x0, x1 });
    }
    return split(frame, row.box, boxes);
  }

  // CTC often drops spaces between Korean words. Only insert a space when
  // the actual print has an empty strip between the two decoded characters.
  function spaced(frame, box, reading, context) {
    const h = height(box);
    let text = '';
    const glyphs = reading.letters.filter(c => c.text.trim());
    let index = -1;
    for (const [i, cur] of reading.letters.entries()) {
      const prev = reading.letters[i - 1];
      if (cur.text.trim()) index++;
      if (prev && glyphs.length > 2 && cur.x - prev.x > h * .99 && /^[가-힣0-9]{2}$/.test(prev.text + cur.text) &&
          /[가-힣]/.test(prev.text + cur.text)) {
        let gap = 0;
        for (let x = Math.max(box.x0, Math.ceil(prev.x)); x < Math.min(box.x1, cur.x); x++) {
          let y = box.y0;
          while (y < box.y1 && frame.data[4 * (frame.width * y + x)] > 180) y++;
          gap = y < box.y1 ? 0 : gap + 1;
          if (gap >= h * .33) { text += ' '; break; }
        }
      }
      // Compare the same character in the full line and in its crop. Only
      // substitute uncertain syllables with matching neighbors on both sides.
      const alt = context?.[index];
      if (alt && alt.score >= .75 && cur.score < .66 && alt.score - cur.score >= .2 &&
          /^[가-힣]{2}$/.test(cur.text + alt.text) && context.length === glyphs.length &&
          index > 0 && index < glyphs.length - 1 && Math.abs(cur.x - alt.x) < h * .6 &&
          context[index - 1].text === glyphs[index - 1].text &&
          context[index + 1].text === glyphs[index + 1].text) text += alt.text;
      else text += cur.text;
    }
    return text.normalize('NFC').trim();
  }
  function prose(text) {
    const greek = { α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', θ: 'theta', π: 'pi', λ: 'lambda' };
    return text.replace(/(^|[\s,，])스(?=[A-Z]{3}[가-힣\s])/g, '$1△')
      .replace(/(?:[∆△][A-Z]{3}|[αβγδθπλ]|(?<![A-Za-z])[a-zA-Z](?![a-zA-Z]))/g, token => {
      const latex = greek[token] ? '\\' + greek[token] : token.replace(/^[∆△]/, '\\triangle ');
      return '$' + latex + '$';
    });
  }
  return { divider, pageMask, locate, plan, korean, refine, spaced, prose, afterMinus };
})();
