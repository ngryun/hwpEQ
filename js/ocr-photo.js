// Camera images have texture and uneven lighting even in the margins.
// Leave flat screenshots (including dark mode) on the original OCR path.
function formulaPaper(data, width, height, force = false) {
  const histogram = new Uint32Array(256);
  const step = Math.max(1, Math.floor(Math.sqrt(width * height / 10000)));
  let count = 0, common = 0;
  const gray = i => (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const value = gray(4 * (y * width + x));
      common = Math.max(common, ++histogram[value]);
      count++;
    }
  }
  if (!force && (common > count * .55 || width < 30 || height < 14)) return null;
  function percentile(p) {
    let sum = 0;
    for (let i = 0; i < 256; i++) if ((sum += histogram[i]) >= p * count) return i;
    return 255;
  }
  const paper = percentile(.6);
  // A shadowed sheet can be darker than mid-gray. Use the direction of
  // contrast of the strokes, rather than absolute brightness, for polarity.
  const reverse = paper < 128 && percentile(.995) - paper > paper - percentile(.005);
  const grayPlane = new Uint8Array(width * height);
  for (let i = 0; i < grayPlane.length; i++) {
    const value = gray(4 * i);
    grayPlane[i] = reverse ? 255 - value : value;
  }
  return grayPlane;
}

// Estimate paper brightness from the lighter part of each tile. Interpolate
// between tile centers to keep shadows out of the crop without visible seams.
function flattenFormulaPaper(gray, width, height) {
  const size = Math.max(14, Math.min(96, Math.round(Math.max(width, height) / 22)));
  const nx = Math.max(1, Math.floor(width / size)), ny = Math.max(1, Math.floor(height / size));
  const tiles = new Uint8Array(nx * ny);
  const hist = new Uint32Array(256);
  for (let row = 0; row < ny; row++) {
    const top = Math.floor(row * height / ny), bottom = Math.floor((row + 1) * height / ny);
    for (let col = 0; col < nx; col++) {
      const left = Math.floor(col * width / nx), right = Math.floor((col + 1) * width / nx);
      hist.fill(0);
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) hist[gray[y * width + x]]++;
      }
      let sum = 0, level = 255;
      const target = (right - left) * (bottom - top) * .16;
      while (level > 0 && (sum += hist[level]) < target) level--;
      tiles[row * nx + col] = level;
    }
  }

  const ink = new Uint8Array(width * height);
  hist.fill(0);
  for (let y = 0; y < height; y++) {
    const fy = Math.max(0, Math.min(ny - 1, (y + .5) * ny / height - .5));
    const a = Math.floor(fy) * nx, b = Math.min(ny - 1, Math.floor(fy) + 1) * nx;
    const t = fy - Math.floor(fy);
    for (let x = 0; x < width; x++) {
      const fx = Math.max(0, Math.min(nx - 1, (x + .5) * nx / width - .5));
      const l = Math.floor(fx), r = Math.min(l + 1, nx - 1);
      const u = fx - l;
      const paper = (1-t) * ((1-u) * tiles[a+l] + u * tiles[a+r]) + t * ((1-u) * tiles[b+l] + u * tiles[b+r]);
      const i = y * width + x;
      const value = Math.round(255 * Math.max(0, paper - gray[i]) / Math.max(55, paper));
      hist[value]++;
      ink[i] = value;
    }
  }
  let peak = 255, n = 0;
  while (peak && (n += hist[peak]) < ink.length * .001) peak--;
  if (peak < 15) return null;

  // Suppress grain and pale ruling with a soft ramp. Keep thin pencil
  // strokes and small isolated dots; reject noise without eroding the ink.
  const low = Math.max(7, .21 * peak), high = Math.max(low + 8, peak * .83);
  const clean = new Uint8ClampedArray(ink.length);
  for (let i = 0; i < ink.length; i++) {
    if (ink[i] <= low) continue;
    clean[i] = 255 * (ink[i] - low) / (high - low);
  }
  return supportedFormulaInk(clean, width, height);
}

// Trace weak stroke edges only when connected to a stronger pen mark.
// Disconnected paper grain and faint guide lines must not set the bounds.
function supportedFormulaInk(ink, width, height) {
  const kept = new Uint8Array(ink.length);
  const queue = new Uint32Array(ink.length);
  const minimum = Math.max(2, Math.floor((Math.max(width, height) / 360) ** 2));
  for (let i = 0; i < ink.length; i++) {
    if (ink[i] < 115 || kept[i]) continue;
    let count = 1;
    queue[0] = i;
    kept[i] = ink[i];
    for (let j = 0; j < count; j++) {
      const p = queue[j], x = p % width, y = Math.floor(p / width);
      for (let row = Math.max(0, y - 1); row <= Math.min(y + 1, height - 1); row++) {
        for (let col = Math.max(0, x - 1); col <= Math.min(x + 1, width - 1); col++) {
          const near = row * width + col;
          if (ink[near] < 22 || kept[near]) continue;
          kept[near] = ink[near];
          queue[count++] = near;
        }
      }
    }
    if (count < minimum) {
      for (let j = 0; j < count; j++) ink[queue[j]] = kept[queue[j]] = 0;
    }
  }
  return kept;
}

// Long strokes and baselines concentrate ink into fewer horizontal bands
// at the correct rotation. Sample a bounded number of points on large photos.
function formulaSkew(ink, width, height) {
  const step = Math.max(1, Math.floor(Math.sqrt(ink.length / 140000)));
  const xs = [], ys = [];
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (ink[y * width + x] < 120) continue;
      xs.push(x - width / 2);
      ys.push(y);
    }
  }
  if (xs.length < 70 || xs.length > 90000 || width < 80) return 0;
  const bin = Math.max(1, width / 360);
  const bands = new Float32Array(Math.ceil((height + .5 * width) / bin) + 3);
  function score(degrees) {
    const slope = Math.tan(degrees * Math.PI / 180);
    bands.fill(0);
    for (let i = 0; i < xs.length; i++) {
      const y = (ys[i] - slope * xs[i] + .25 * width) / bin;
      const j = Math.floor(y);
      bands[j] += 1 - (y - j);
      bands[j+1] += y - j;
    }
    let sum = 0;
    for (const value of bands) sum += value * value;
    return sum;
  }
  const base = score(0);
  let best = base, angle = 0;
  for (let degrees = -12; degrees <= 12; degrees += .5) {
    const value = score(degrees);
    if (value > best) { angle = degrees; best = value; }
  }
  return best > base * 1.1 && Math.abs(angle) >= 1.5 ? angle : 0;
}

function prepareFormulaPhoto(frame, force) {
  const { data, width, height } = frame;
  const gray = formulaPaper(data, width, height, force);
  if (!gray) return null;
  const ink = flattenFormulaPaper(gray, width, height);
  if (!ink) throw new Error("글씨가 너무 흐립니다. 영역 선택으로 수식만 잘라 보거나 더 선명한 사진을 사용해 주세요.");
  const angle = formulaSkew(ink, width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error("이 브라우저에서 사진을 처리할 수 없습니다.");
  const image = ctx.createImageData(width, height);
  for (let i = 0; i < ink.length; i++) {
    image.data[i*4] = image.data[i*4+1] = image.data[i*4+2] = 255 - ink[i];
    image.data[i*4+3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  if (!angle) return { canvas, frame: image, angle };
  const rad = angle * Math.PI / 180;
  const c = Math.cos(rad), s = Math.abs(Math.sin(rad));
  const level = document.createElement('canvas');
  level.width = Math.ceil(c * width + s * height);
  level.height = Math.ceil(c * height + s * width);
  const target = level.getContext('2d', { willReadFrequently: true });
  if (!target) throw new Error("이 브라우저에서 사진을 처리할 수 없습니다.");
  target.fillStyle = '#fff';
  target.fillRect(0, 0, level.width, level.height);
  target.translate(level.width/2, level.height/2);
  target.rotate(-rad);
  target.drawImage(canvas, -width/2, -height/2);
  return { canvas: level, frame: target.getImageData(0, 0, level.width, level.height), angle };
}

// A handwritten minus can narrow the gutter until the decoder reads a
// two-column matrix as a column of subtractions. Look for a clear channel
// between the columns, with substantial ink in each cell and at least one
// wider gap in a row. Ignore the tall brackets at the sides.
function photoColumnGap(frame, box, rows) {
  const { left, top, width, height } = box;
  const pitch = height / rows;
  if (pitch < 16 || width < pitch || width > pitch * 4) return null;
  const start = Math.round(width * .19), end = width - start;
  const occupied = new Uint8Array(width);
  const lines = [];
  for (let y = 0; y < height; y++) {
    const offset = (top + y) * frame.width + left;
    let line;
    for (let x = start; x < end; x++) {
      if (frame.data[(offset + x) * 4] >= 192) continue;
      if (!line) {
        if (lines.at(-1)?.bottom !== y) lines.push({ top: y, ink: new Uint8Array(width) });
        line = lines.at(-1);
        line.bottom = y + 1;
      }
      occupied[x] = line.ink[x] = 1;
    }
  }
  if (lines.length !== rows || lines.some(line => line.bottom - line.top < .3 * pitch)) return null;
  let best = 0, cut = null;
  for (let x = start; x < end; x++) {
    if (occupied[x]) continue;
    const a = x;
    while (x < end && !occupied[x]) x++;
    const center = Math.round((a + x) / 2);
    if (Math.abs(center / width - .5) > .18 || x - a < .12 * pitch || x - a <= best) continue;
    const gaps = lines.map(({ ink }) => {
      const l = ink.lastIndexOf(1, a), r = ink.indexOf(1, x);
      return l < 0 || r < 0 ? 0 : r - l - 1;
    });
    if (gaps.every(Boolean) && Math.max(...gaps) > .4 * pitch) {
      best = x - a;
      cut = left + center;
    }
  }
  return cut;
}
