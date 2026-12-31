// A tiny radical index can disappear when a whole formula is resized to
// 384 px. Locate detached glyphs above the check mark in the original image.
// Return one slot per radical (including ordinary square roots), in reading
// order. A mismatch with the OCR's radical count prevents any substitution.
function findFormulaRoots(data, width, height, box) {
  const { left, top, width: w, height: h, dark } = box;
  if (w * h > 1500000 || h < 15 || w < 10) return [];
  const ink = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = ((top + y) * width + left + x) * 4;
      const gray = (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
      ink[y * w + x] = (dark ? 255 - gray : gray) < 195;
    }
  }

  // Track the roof, the left tip and the bottom vertex of each connected
  // stroke. Reuse the queue for all the components, including the index.
  const queue = new Int32Array(ink.length);
  const roots = [], glyphs = [];
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue;
    ink[i] = 0;
    queue[0] = i;
    let count = 1, x0 = w, x1 = 0, y1 = 0, tip = 0, vertex = w;
    let roofLeft = w, roofRight = 0;
    const y0 = Math.floor(i / w);
    for (let j = 0; j < count; j++) {
      const p = queue[j], y = Math.floor(p / w), x = p % w;
      if (x <= x0) { x0 = x; tip = y; }
      x1 = Math.max(x, x1);
      if (y > y1) { y1 = y; vertex = x; }
      if (y === y1) vertex = Math.min(vertex, x);
      if (y <= y0 + 1) {
        roofLeft = Math.min(roofLeft, x);
        roofRight = Math.max(roofRight, x);
      }
      for (let row = Math.max(y - 1, 0); row <= Math.min(y + 1, h - 1); row++) {
        for (let col = Math.max(x - 1, 0); col <= Math.min(x + 1, w - 1); col++) {
          const next = row * w + col;
          if (!ink[next]) continue;
          ink[next] = 0;
          queue[count++] = next;
        }
      }
    }
    const size = y1 - y0 + 1;
    if (size >= 15 && roofRight === x1 && roofRight - roofLeft >= .25 * size &&
        roofLeft - x0 >= .25 * size && roofLeft - x0 <= .95 * size &&
        tip - y0 >= .43 * size && tip - y0 <= .8 * size &&
        vertex - x0 >= .07 * size && vertex - x0 <= .38 * size) {
      roots.push({ x0, y0, roofLeft, tip, size });
    } else if (size >= 6 && count >= 12 && x1 - x0 < size) {
      glyphs.push({ x0, x1, y0, y1, size });
    }
    if (roots.length > 12 || glyphs.length > 512) return [];
  }

  return roots.map(root => {
    const { x0, y0, roofLeft, tip, size } = root;
    const hits = glyphs.filter(g => g.x0 > x0 && g.x1 < roofLeft &&
      g.y0 >= y0 - .2 * size && g.y1 < tip && g.y1 >= tip - .3 * size &&
      g.size >= .1 * size && g.size < .5 * size);
    if (hits.length !== 1) return null;
    const glyph = hits[0];
    return { left: left + glyph.x0, top: top + glyph.y0,
      width: glyph.x1 - glyph.x0 + 1, height: glyph.size };
  });
}
