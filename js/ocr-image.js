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

function prepareFormulaImage(image) {
  const w = image?.naturalWidth, h = image?.naturalHeight;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 2 || h < 2) {
    throw new Error("이미지를 읽지 못했습니다. 다른 이미지를 선택해 주세요.");
  }
  if (w > 16384 || h > 16384 || w * h > 50000000) {
    throw new Error("이미지가 너무 큽니다. 수식 부분만 잘라서 다시 시도해 주세요.");
  }

  // Bound the temporary canvas even for full-screen and phone screenshots.
  const scale = Math.min(1, 2048 / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("이 브라우저에서 이미지를 처리할 수 없습니다.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const box = formulaBounds(data, canvas.width, canvas.height);

  // Stretch both axes independently as in training, with a narrow white
  // margin. For dark mode the whole frame, including the margin, is inverted.
  const size = 384, pad = 8;
  const output = document.createElement("canvas");
  output.width = output.height = size;
  const target = output.getContext("2d");
  if (!target) throw new Error("이 브라우저에서 이미지를 처리할 수 없습니다.");
  target.fillStyle = box.dark ? "#000" : "#fff";
  target.fillRect(0, 0, size, size);
  target.imageSmoothingQuality = "high";
  target.drawImage(canvas, box.left, box.top, box.width, box.height,
    pad, pad, size - 2 * pad, size - 2 * pad);
  return formulaPixels(target.getImageData(0, 0, size, size).data, box.dark);
}
