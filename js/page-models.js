// These models only receive pixels inside the existing local ONNX worker.
// The application uses pinned assets and the same integrity-checked cache as formula OCR.
function createPageModels(ort, loadFiles) {
  const detector = 'https://huggingface.co/breezedeus/pix2text-mfd-1.5/resolve/f470a885e0fca1d3d2bfa2a54991db7ae01f1861/';
  const korean = 'https://huggingface.co/PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx/resolve/5c6f574b8e2230adf4287b33e736d71b9fabd28e/';
  const session = bytes => ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: ['wasm'] });
  let mfd, reader, alphabet;

  async function detect({ pixels, width, height }) {
    if (!mfd) {
      const [bytes] = await loadFiles([[detector + 'pix2text-mfd-1.5.onnx', 'QNT8hS2ZvL8lqUeIl9L0n7u49/3WVpwIjNHDE4YpO9c=']]);
      mfd = await session(bytes);
    }
    const length = width * height;
    const data = new Float32Array(length * 3);
    for (let i = 0; i < length; i++) data[i] = pixels[i] / 255;
    data.copyWithin(length, 0, length);
    data.copyWithin(2 * length, 0, length);
    const result = await mfd.run({ images: new ort.Tensor('float32', data, [1, 3, height, width]) });
    const { dims, data: out } = result.output0;
    const proposals = [];
    const n = dims[2];
    for (let i = 0; i < n; i++) {
      const score = Math.max(out[4 * n + i], out[5 * n + i]);
      if (score < 0.2) continue;
      const w = out[2 * n + i] / 2, h = out[3 * n + i] / 2;
      proposals.push({ x0: out[i] - w, y0: out[n + i] - h, x1: out[i] + w, y1: out[n + i] + h, score });
    }
    const boxes = [];
    for (const a of proposals.sort((a, b) => b.score - a.score)) {
      const area = (a.x1 - a.x0) * (a.y1 - a.y0);
      if (boxes.some(b => {
        const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        return w > 0 && h > 0 && w * h > 0.5 * Math.min(area, (b.x1 - b.x0) * (b.y1 - b.y0));
      })) continue;
      boxes.push(a);
    }
    return boxes;
  }

  async function recognize({ pixels, width }) {
    if (!reader) {
      const [bytes, config] = await loadFiles([
        [korean + 'inference.onnx', 'kvC3eF5k/JCQEGokHPTB65dHKCRVgnJ1G4iipEdtOgg='],
        [korean + 'inference.yml', '91f6HEDpntzyfpzOh5uT6ypR+kb17zkJVom4w33XWZg=']
      ]);
      const entries = new TextDecoder().decode(config).trimEnd().split('  character_dict:\n')[1].split('\n');
      alphabet = ['', ...entries.map(entry => entry[4] === "'" ? entry[5] : entry.slice(4)), ' '];
      reader = await session(bytes);
    }
    const length = 48 * width;
    const data = new Float32Array(3 * length);
    for (let i = 0; i < length; i++) data[i] = pixels[i] / 127.5 - 1;
    data.copyWithin(length, 0, length);
    data.copyWithin(2 * length, 0, length);
    const result = await reader.run({ x: new ort.Tensor('float32', data, [1, 3, 48, width]) });
    const { data: out, dims } = result[reader.outputNames[0]];
    const n = dims[2], chars = [];
    if (alphabet.length !== n) throw new Error('Korean OCR character set');
    let previous = 0;
    for (let t = 0; t < dims[1]; t++) {
      let id = 0;
      const offset = t * n;
      for (let k = 1; k < n; k++) if (out[offset + k] > out[offset + id]) id = k;
      if (id && id !== previous) chars.push({ text: alphabet[id], score: out[offset + id], x: (t + .5) / dims[1] });
      previous = id;
    }
    return chars;
  }
  return data => data.page === 'detect' ? detect(data) : recognize(data);
}
