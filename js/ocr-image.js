// Stretch faint strokes before trimming, so a thin radical, fraction bar
// or subscript can participate in the bounds as well as the model input.
function improveFormulaContrast(data) {
  const gray = i => (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
  const histogram = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) histogram[gray(i)]++;
  // Ignore a few isolated outliers without clipping small formulae on large pages.
  const trim = Math.min(8, Math.floor(data.length / 4000));
  let lo = 0, hi = 255, count = 0;
  while (lo < 255 && (count += histogram[lo]) <= trim) lo++;
  count = 0;
  while (hi > 0 && (count += histogram[hi]) <= trim) hi--;
  if (hi - lo < 24 || hi - lo >= 220) return false;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i + 1] = data[i + 2] = (gray(i) - lo) * 255 / (hi - lo);
  }
  return true;
}

// Find the ink before resizing. A median around the perimeter tolerates
// letters touching the edge and small variations in screenshot backgrounds.
function formulaBounds(data, width, height) {
  const gray = i => (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
  const border = new Uint32Array(256);
  for (let x = 0; x < width; x++) {
    border[gray(4 * x)]++;
    border[gray(4 * ((height - 1) * width + x))]++;
  }
  for (let y = 0; y < height; y++) {
    border[gray(4 * y * width)]++;
    border[gray(4 * ((y + 1) * width - 1))]++;
  }
  let background = 0, count = 0;
  while (background < 255 && (count += border[background]) < width + height) background++;

  const dark = background < 128;
  let left = width, top = height, right = -1, bottom = -1, ink = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const delta = gray(4 * (y * width + x)) - background;
      if ((dark ? delta : -delta) < 36) continue;
      left = Math.min(x, left);
      right = Math.max(x, right);
      top = Math.min(y, top);
      bottom = Math.max(y, bottom);
      ink++;
    }
  }
  if (ink < 8 || left === right || top === bottom) {
    throw new Error("수식이 보이지 않습니다. 글자가 선명한 이미지를 선택해 주세요.");
  }
  return { left, top, width: right - left + 1, height: bottom - top + 1, dark };
}

// pix2text-mfr takes three consecutive normalized RGB planes (NCHW).
function formulaPixels(data, dark) {
  const size = data.length / 4;
  const pixels = new Float32Array(3 * size);
  for (let channel = 0; channel < 3; channel++) {
    for (let i = 0; i < size; i++) {
      const value = data[i * 4 + channel];
      pixels[channel * size + i] = (dark ? 255 - value : value) / 127.5 - 1;
    }
  }
  return pixels;
}

function prepareFormulaImage(image, { crop, forcePhoto = false, precise = false } = {}) {
  const w = image?.naturalWidth, h = image?.naturalHeight;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 2 || h < 2) {
    throw new Error("이미지를 읽지 못했습니다. 다른 이미지를 선택해 주세요.");
  }
  if (w > 16384 || h > 16384 || w * h > 50000000) {
    throw new Error("이미지가 너무 큽니다. 수식 부분만 잘라서 다시 시도해 주세요.");
  }

  // Crop before downsampling so a small equation on a full notebook page
  // gets the same resolution as a close-up of that equation.
  const sx = crop ? crop.x * w : 0, sy = crop ? crop.y * h : 0;
  const sw = crop ? crop.width * w : w, sh = crop ? crop.height * h : h;
  const scale = Math.min(1, 2048 / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("이 브라우저에서 이미지를 처리할 수 없습니다.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pen = precise && handwritingPixels(canvas, frame, { retry: forcePhoto });
  if (pen && !forcePhoto) pen.review = true;
  const tryContrast = pen && forcePhoto && frame.height < 32;
  const photo = prepareFormulaPhoto(frame, forcePhoto && !pen);
  const cleanedPen = tryContrast ? () => boostSmallHandwriting(frame, 1.75) :
    pen && photo && !forcePhoto ? () => handwritingPixels(photo.canvas, photo.frame) : null;
  const original = () => {
    if (improveFormulaContrast(frame.data)) ctx.putImageData(frame, 0, 0);
    return prepareFormulaFrame(canvas, frame);
  };
  if (photo) {
    const prepared = prepareFormulaFrame(photo.canvas, photo.frame);
    const colorPen = pen ? () => unruleHandwriting(frame) : null;
    // Read directly from the full-resolution crop, including on manual retry.
    // The worker has already taken ownership of the first input buffer.
    const detailPen = pen && ((unrule, area) => (unrule && unruleHandwriting(frame, area)) ||
      handwritingPixels(canvas, frame, { area }));
    const tinyPen = pen?.review && frame.height < 32;
    const retryPen = pen?.review && (contrast => tinyPen
      ? boostSmallHandwriting(frame, contrast) : handwritingPixels(canvas, frame, { retry: true }));
    return { ...prepared, photo: true, forcePhoto, angle: photo.angle, original, pen, cleanedPen,
      colorPen, detailPen, tinyPen, retryPen };
  }
  return { ...original(), pen, forcePhoto, cleanedPen };
}

function prepareFormulaFrame(canvas, frame) {
  const box = formulaBounds(frame.data, canvas.width, canvas.height);
  const layout = detectMatrixLayout(frame.data, canvas.width, canvas.height, box);

  // Stretch both axes independently as in training, with a narrow white
  // margin. For dark mode the whole frame, including the margin, is inverted.
  const size = 384;
  const output = document.createElement("canvas");
  output.width = output.height = size;
  const target = output.getContext("2d");
  if (!target) throw new Error("이 브라우저에서 이미지를 처리할 수 없습니다.");
  function render(padX, padY = padX, area = box, cut = null) {
    target.fillStyle = box.dark ? "#000" : "#fff";
    target.fillRect(0, 0, size, size);
    target.imageSmoothingQuality = "high";
    if (cut === null) {
      target.drawImage(canvas, area.left, area.top, area.width, area.height,
        padX, padY, size - 2 * padX, size - 2 * padY);
    } else {
      // Widen only the verified blank gutter. Preserve the ink on both sides.
      const scale = (size - 2 * padX) / (area.width * 1.3);
      const left = cut - area.left, right = area.width - left;
      target.drawImage(canvas, area.left, area.top, left, area.height,
        padX, padY, left * scale, size - 2 * padY);
      target.drawImage(canvas, cut, area.top, right, area.height,
        size - padX - right * scale, padY, right * scale, size - 2 * padY);
    }
    return formulaPixels(target.getImageData(0, 0, size, size).data, box.dark);
  }
  // For roots over stacked fractions, the square stretch can hide a tiny
  // index against the radical. Keep more of the horizontal separation.
  return {
    pixels: render(8), layout, box,
    separatedColumns: rows => {
      const cut = photoColumnGap(frame, box, rows);
      return cut === null ? null : render(8, 8, box, cut);
    },
    handwriting: () => render(12, 54),
    retry: latex => /\\sqrt\{/.test(latex) && /\\[dt]?frac\b/.test(latex) && !layout
      ? render(8, 80) : render(24),
    roots: () => findFormulaRoots(frame.data, canvas.width, canvas.height, box),
    // Keep individual digits taller than they are wide on the first pass.
    indexPixels: (area, wide) => render(wide ? 20 : 68, 8, area)
  };
}
