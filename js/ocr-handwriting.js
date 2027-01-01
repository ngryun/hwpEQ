// screen2tex student expects a single grayscale plane at the original aspect
// ratio. Keep paper texture in the first reading. For faint/tilted writing a
// separate input comes from the corrected photo, never the 384x384 RGB tensor.
// https://huggingface.co/wei2hu0/screen2tex-student#inference
function handwritingGray({ data, width, height }) {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4;
    gray[i] = Math.round((data[p]*299 + data[p+1]*587 + data[p+2]*114) / 1000);
  }
  return gray;
}

function handwritingBounds(frame) {
  const { width, height } = frame;
  const gray = handwritingGray(frame);
  const border = [];
  for (let x = 0; x < width; x++) border.push(gray[x], gray[gray.length - width + x]);
  for (let y = 1; y < height - 1; y++) border.push(gray[y * width], gray[(y+1) * width - 1]);
  border.sort((a, b) => a - b);
  const paper = border[Math.floor(border.length / 2)];
  let left = width, right = 0, top = height, bottom = 0;
  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      let sum = 0, peak = 0, count = 0;
      for (let j = y; j < Math.min(y + 4, height); j++) {
        for (let i = x; i < Math.min(x + 4, width); i++) {
          const delta = gray[j * width + i] - paper;
          sum += delta;
          peak = Math.max(peak, Math.abs(delta));
          count++;
        }
      }
      if (Math.abs(sum) <= 16 * count && peak <= 48) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 4);
      bottom = Math.max(bottom, y + 4);
    }
  }
  if (right <= left || bottom <= top) return null;
  const pad = Math.round(.1 * Math.min(right - left, bottom - top)) + 2;
  left = Math.max(0, left - pad);
  top = Math.max(0, top - pad);
  return { left, top, paper, width: Math.min(width, right + pad) - left,
    height: Math.min(height, bottom + pad) - top };
}

// On a tiny crop the width of a pen stroke can be a single pixel. Local
// background removal may erase it. Stretch contrast across the whole line
// on the explicit second attempt, ignoring isolated black and white specks.
function boostSmallHandwriting(frame, contrast) {
  return stretchHandwriting(frame, handwritingGray(frame), contrast, .97);
}

// Suppress blue-green ruling relative to neutral ink. Only use this for
// a second opinion on a disputed digit, never as the original image.
function unruleHandwriting(frame, area) {
  const { data, width, height } = frame;
  const gray = new Uint8ClampedArray(width * height);
  let colored = 0;
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4, r = data[p], g = data[p+1], b = data[p+2];
    if (Math.max(g, b) - r > 12) colored++;
    gray[i] = g + b - r;
  }
  return colored > gray.length * .02 ? stretchHandwriting(frame, gray, 1, .88, area) : null;
}

function stretchHandwriting({ width, height }, gray, contrast, paper, area) {
  const bins = new Uint32Array(256);
  for (const value of gray) bins[value]++;
  function quantile(q) {
    let sum = 0;
    for (let i = 0; i < bins.length; i++) if ((sum += bins[i]) > gray.length * q) return i;
    return 255;
  }
  const lo = quantile(.005), range = Math.max(30, quantile(paper) - lo);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(width, height);
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4, v = 255 * (gray[i] - lo) / range;
    image.data[p] = image.data[p+1] = image.data[p+2] = Math.round(128 + (v - 128) * contrast);
    image.data[p+3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return handwritingPixels(canvas, image, { area });
}

function handwritingPixels(canvas, frame, { retry = false, area = 80000 } = {}) {
  if (retry && frame.height < 32) return boostSmallHandwriting(frame, 1.5);
  const box = handwritingBounds(frame);
  if (!box) return null;
  const { left, top, paper } = box;
  // A thin paper-colored margin gives strokes at the edge more space
  // without inventing any new marks or re-cropping the original.
  const pad = retry ? Math.round(Math.min(box.width, box.height) / 8) : 0;
  const width = box.width + 2 * pad, height = box.height + 2 * pad;
  // Give small subscripts and adjacent letters more samples on verification.
  // Keep the same aspect ratio and long-edge limit on both passes.
  const maxZoom = area > 80000 ? 5 : 3;
  const scale = Math.min(1600 / Math.max(width, height),
    Math.max(32 / height, Math.min(maxZoom, Math.sqrt(area / (width * height)))));
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  const output = document.createElement('canvas');
  output.width = Math.ceil(w / 16) * 16;
  output.height = Math.ceil(h / 16) * 16;
  const target = output.getContext('2d');
  if (!target) return null;
  target.fillStyle = 'rgb(' + paper + ',' + paper + ',' + paper + ')';
  target.fillRect(0, 0, output.width, output.height);
  target.imageSmoothingQuality = 'low';
  const dx = pad * w / width, dy = pad * h / height;
  target.drawImage(canvas, left, top, box.width, box.height, dx, dy, w - 2*dx, h - 2*dy);
  const { data } = target.getImageData(0, 0, output.width, output.height);
  const gray = new Float32Array(output.width * output.height);
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4;
    gray[i] = (data[p]*.299 + data[p+1]*.587 + data[p+2]*.114) / 127.5 - 1;
  }
  return { gray, width: output.width, height: output.height };
}
