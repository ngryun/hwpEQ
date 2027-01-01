// The worker lives in a blob so that opening index.html directly also works.
// Only pinned, public model/runtime files are fetched. Pixels stay in the worker.
function formulaWorker() {
  const model = 'https://huggingface.co/allahurodrigues/pix2text-mfr-int8-kv/resolve/5898078734e94d1a83047245e43fe9c8d66ae202/';
  // Wei Zhuo, screen2tex student, original weights (CC BY-NC-SA 4.0).
  // Only requested when the user enables non-commercial handwriting OCR.
  const pen = 'https://huggingface.co/wei2hu0/screen2tex-student/resolve/a67221ef872a242878ed2cfd0151025b655ee0d8/';
  const runtime = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
  const runtimeFiles = [
    [runtime + 'ort.wasm.min.mjs', 'bvcm81W3kRKffd8/YueHeha5t3er6HAEuKswbmuc8mU='],
    [runtime + 'ort-wasm-simd-threaded.mjs', 'MN2FHZwAYilAUA9x3dL/iCDFy2UnCBYIAXW5WHBThag='],
    [runtime + 'ort-wasm-simd-threaded.wasm', 'ca7wSVnFwbbeRhtlOOIFjjBmEANKharSdC0Mf9RTP+Q=']
  ];
  const penFiles = [
    [pen + 'vocab.json', 'c9x9oWaV8vTZWe9ct+aElGr2GvbzxlYT4ZEUR3XXfL4='],
    [pen + 'encoder.int8.onnx', 'BuDuh/r4VM5IHMoXE1PkjdT5JS6tEOi9pK9MbaV63Bo='],
    [pen + 'decoder.int8.onnx', 'Eznp9Onn0dT/Pi8HlmTThNsjMyac1ZepudNVAZoTvXU=']
  ];
  const files = [
    [model + 'tokenizer.json', 'Piq3Vyd9ImOb7CjJ15cuNS09HboiMFH6Z0AC3Fq2TfM='],
    [model + 'encoder_model_quantized.onnx', 'ehoLIVL0svwKuGyh3kciRyTkGYuiN/PXVlAXVCcYTRI='],
    [model + 'decoder_model_quantized.onnx', '4TuFpHcB2KRXVKkhCe6g4GTRZ4CPNLZOPuSljWctEG0='],
    [model + 'decoder_with_past_model_quantized.onnx', 'jIcqzBHQ2Nu3oH8dpJlCRWxc3Vwv2pD96itWx6Na+OE=']
  ];
  // Keep only verified, public assets in IndexedDB. Some WebKit contexts
  // discard Cache Storage on reload, which would repeat a 53 MB download.
  function openCache() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('hwpeq-ocr', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('assets');
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = () => resolve(null);
    });
  }

  function cachedAsset(db, url, bytes) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('assets', bytes ? 'readwrite' : 'readonly');
      const store = tx.objectStore('assets');
      const request = bytes ? store.put(bytes, url) : store.get(url);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  }

  async function loadFiles(files) {
    const db = crypto.subtle && await openCache().catch(() => null);
    let loaded = 0;
    async function resource([url, hash]) {
      const cached = db && await cachedAsset(db, url).catch(() => null);
      if (cached instanceof ArrayBuffer) {
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', cached));
        if (btoa(String.fromCharCode(...digest)) === hash) return cached;
      }
      const response = await fetch(url, {
        credentials: 'omit', referrerPolicy: 'no-referrer', integrity: 'sha256-' + hash
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const bytes = await response.arrayBuffer();
      loaded += bytes.byteLength;
      postMessage({ status: '수식 인식 도구를 받는 중 (' + Math.ceil(loaded / 1e6) + ' MB)' });
      if (db) await cachedAsset(db, url, bytes).catch(() => {});
      return bytes;
    }
    try { return await Promise.all(files.map(resource)); }
    finally { db?.close(); }
  }

  let sessions, penSessions, engine, pageModels;
  async function load(handwritten, page = false) {
    const resources = page ? [] : handwritten ? penFiles : files;
    const bytes = await loadFiles(engine ? resources : [...runtimeFiles, ...resources]);
    const [module, glue, wasm] = engine ? [] : bytes.splice(0, runtimeFiles.length);
    const [tokenizer, enc, dec, step] = bytes;
    // WebKit denies imports from blob:null URLs when index.html is opened as a file.
    function localURL(bytes, type = 'text/javascript') {
      if (location.origin !== 'null') return URL.createObjectURL(new Blob([bytes], { type }));
      const data = new Uint8Array(bytes);
      let encoded = '';
      // Chunk on a multiple of 3 to keep base64 padding on the last chunk only.
      for (let i = 0; i < data.length; i += 24576) {
        encoded += btoa(String.fromCharCode(...data.subarray(i, i + 24576)));
      }
      return 'data:' + type + ';base64,' + encoded;
    }
    const entry = !engine && localURL(module);
    const loader = !engine && localURL(glue);
    const binary = !engine && localURL(wasm, 'application/wasm');
    try {
      if (!engine) {
        engine = await import(entry);
        engine.env.wasm.numThreads = 1;
        engine.env.wasm.wasmPaths = { mjs: loader, wasm: binary };
      }
      const ort = engine;
      if (page) {
        pageModels = createPageModels(ort, loadFiles);
        // ORT resolves the WASM loader only when the first session starts.
        return await pageModels(page);
      }
      const create = bytes => ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: ['wasm'] });
      const encoder = await create(enc);
      const decoder = await create(dec);
      const dictionary = JSON.parse(new TextDecoder().decode(tokenizer));
      if (handwritten) return { ort, encoder, decoder, tokens: dictionary.tokens };
      const next = await create(step);
      const vocab = dictionary.model.vocab;
      const tokens = [];
      for (const [piece, id] of Object.entries(vocab)) tokens[id] = piece;
      return { ort, encoder, decoder, next, tokens };
    } finally {
      for (const url of [entry, loader, binary]) if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
    }
  }

  // Map the byte-level BPE alphabet back to UTF-8, including spaces and non-ASCII symbols.
  function decode(pieces) {
    const map = new Map();
    let extra = 256;
    for (let b = 0; b < 256; b++) {
      const literal = (33 <= b && b <= 126) || (161 <= b && b <= 172) || b >= 174;
      map.set(String.fromCharCode(literal ? b : extra++), b);
    }
    const bytes = Uint8Array.from(pieces.join(''), ch => map.get(ch));
    return new TextDecoder().decode(bytes).trim();
  }

  function decodePen(pieces) {
    const bytes = [];
    const encoder = new TextEncoder();
    let command = false;
    for (const token of pieces) {
      if (command && /^[a-zA-Z]/.test(token)) bytes.push(32);
      if (token === '<sp>') bytes.push(32);
      else if (/^<0x[\dA-Fa-f]{2}>$/.test(token)) bytes.push(parseInt(token.slice(3, 5), 16));
      else bytes.push(...encoder.encode(token));
      command = /^\\[a-zA-Z]+$/.test(token);
    }
    return new TextDecoder().decode(Uint8Array.from(bytes)).trim();
  }

  function greedy(logits) {
    let id = 0, sum = 0;
    for (let i = 1; i < logits.length; i++) if (logits[i] > logits[id]) id = i;
    for (const value of logits) sum += Math.exp(value - logits[id]);
    return { id, stepLoss: Math.log(sum) };
  }

  async function recognizePen({ gray, width, height, review }, { ort, encoder, decoder, tokens }) {
    const img = new ort.Tensor('float32', gray, [1, 1, height, width]);
    const inputs = { ...await encoder.run({ img }) };
    // The four decoder layers consume cached self-attention keys and
    // values, starting with an empty sequence. Cross-attention is constant.
    for (let i = 0; i < 4; i++) {
      for (const key of ['k', 'v']) {
        inputs['past_' + key + i] = new ort.Tensor('float32', new Float32Array(0), [1, 6, 0, 64]);
      }
    }
    // Reuse the encoder and the prefix cache. Keep at most one character
    // fork and one structural fork. Rerunning the suffix lets the model
    // carry a changed variable through the rest of the expression.
    const forks = new Map();
    let symbol;
    const endings = [];
    async function follow({ state, pieces, previous, loss, worst }, main) {
      let ending;
      const limit = main ? 512 : Math.min(160, pieces.length + 96);
      for (let i = pieces.length; i < limit; i++) {
        state.ids = new ort.Tensor('int64', BigInt64Array.of(BigInt(previous)), [1, 1]);
        const output = await decoder.run(state);
        const logits = output.logits.data;
        const { id, stepLoss } = greedy(logits);
        if (id === 2) {
          // Only omit a short trailing annotation on a completed path.
          if (ending && i + 1 - ending.tokenCount <= 5) {
            const tail = pieces.slice(ending.tokenCount - 1).join('');
            if (/^[_^](?:\{(?:\\[a-zA-Z]+|\w{1,3})\}|\\[a-zA-Z]+|\w)$/.test(tail)) endings.push(ending);
          }
          return { latex: decodePen(pieces), loss: loss + stepLoss,
            worst: Math.max(worst, stepLoss), tokenCount: i + 1 };
        }
        if (id < 4 || !tokens[id]) return { latex: '' };
        for (const [name, tensor] of Object.entries(output)) {
          if (name.startsWith('present_')) state['past_' + name.slice(8)] = tensor;
        }
        if (review && i < 96) {
          let next = 0;
          for (let j = 0; j < logits.length; j++) {
            if (j !== id && logits[j] > logits[next]) next = j;
          }
          const gap = logits[id] - logits[next];
          const from = tokens[id], to = tokens[next];
          if (next === 2 && gap < Math.log(4) && i && (from === '^' || from === '_')) {
            ending = { latex: decodePen(pieces), loss: loss + stepLoss + gap,
              worst: Math.max(worst, stepLoss + gap), tokenCount: i + 1, reason: '끝 첨자 제외' };
          } else if (main && next >= 5 && id >= 5) {
            const glyph = /^[a-zA-Z0-9]$/.test(from) && /^[a-zA-Z0-9]$/.test(to);
            const category = glyph ? 'glyph' : 'structure';
            const sameLetter = glyph && from.toLowerCase() === to.toLowerCase();
            const brace = from === '}' || to === '}';
            // A leading coefficient can instead be the first letter of an
            // element. Only spend a decoder pass on it for a reaction below.
            const element = /^\d$/.test(from) && /^[A-Z]$/.test(to) &&
              (!i || pieces.at(-1) === '+') && gap < Math.min(7, symbol?.gap ?? Infinity);
            const threshold = sameLetter ? 7 : brace ? 4 : 2.5;
            const preferred = gap < threshold && gap < (forks.get(category)?.gap ?? Infinity);
            if (element || preferred) {
              const fork = {
                state: { ...state }, pieces: [...pieces, to], previous: next, from, to, gap,
                loss: loss + stepLoss + gap, worst: Math.max(worst, stepLoss + gap),
                reason: sameLetter ? '대소문자' : glyph ? '문자·숫자' : brace ? '묶음 범위' : '수식 구조'
              };
              if (element) symbol = fork;
              if (preferred) forks.set(category, fork);
            }
          }
        }
        loss += stepLoss;
        worst = Math.max(worst, stepLoss);
        pieces.push(tokens[id]);
        previous = id;
      }
      return { latex: '' };
    }
    const pieces = [];
    const best = await follow({ state: inputs, pieces, previous: 1, loss: 0, worst: 0 }, true);
    if (!best.latex || !review || best.tokenCount > 96) return best;
    if (symbol && /\\(?:up|down|right)arrow\b/.test(best.latex) &&
        /^[a-z]$/.test(pieces[symbol.pieces.length])) forks.set('glyph', symbol);
    const choices = [];
    for (const fork of [...forks.values()].sort((a, b) => a.gap - b.gap)) {
      const { reason, from, to, gap } = fork;
      try {
        const alternative = await follow(fork, false);
        if (alternative.latex) choices.push({ ...alternative, reason, from, to, gap });
      } catch {
        // Optional decoding must not invalidate a completed reading.
        break;
      }
    }
    best.choices = choices.concat(endings);
    return best;
  }

  async function recognize(pixels, { ort, encoder, decoder, next, tokens }) {
    const image = new ort.Tensor('float32', pixels, [1, 3, 384, 384]);
    const encoded = await encoder.run({ pixel_values: image });
    const token = id => new ort.Tensor('int64', BigInt64Array.of(BigInt(id)), [1, 1]);
    let result = await decoder.run({ input_ids: token(2), encoder_hidden_states: encoded.last_hidden_state });
    const state = {};
    const pieces = [];
    let loss = 0, worst = 0;
    // On the first step both encoder and decoder keys are returned. Subsequent
    // steps update only decoder keys, so keep the encoder tensors in state.
    for (let i = 0; i < 512; i++) {
      // Negative log probability of the selected token. Keep the worst step
      // separately so one ambiguous sign isn't hidden in a long expression.
      const { id, stepLoss } = greedy(result.logits.data);
      loss += stepLoss;
      worst = Math.max(worst, stepLoss);
      if (id === 2) return { latex: decode(pieces), loss, worst, tokenCount: i + 1 };
      if (id >= 5 && tokens[id]) pieces.push(tokens[id]);
      else if (id !== 1 || i !== 0) return { latex: '' };
      for (const [name, tensor] of Object.entries(result)) {
        if (name.startsWith('present.')) state['past_key_values.' + name.slice(8)] = tensor;
      }
      state.input_ids = token(id);
      result = await next.run(state);
    }
    return { latex: '' }; // Never present a truncated formula as a complete result.
  }

  self.onmessage = async ({ data }) => {
    try {
      if (data.page) {
        postMessage({ page: await (pageModels ? pageModels(data) : load(false, data)) });
        return;
      }
      if (data.gray) {
        penSessions ??= await load(true);
        postMessage({ status: '필기 모양과 수식 구조를 확인하고 있습니다…' });
        postMessage(await recognizePen(data, penSessions));
        return;
      }
      sessions ??= await load();
      postMessage({ status: '이미지에서 수식을 읽고 있습니다…' });
      postMessage(await recognize(data, sessions));
    } catch (error) {
      console.error('Formula OCR', error);
      postMessage({ error: (data.gray ? penSessions : sessions) ? '수식을 읽지 못했습니다. 수식 한 개만 잘라 다시 시도하세요.'
        : '인식 도구를 불러오지 못했습니다. 인터넷 연결을 확인하고 최신 브라우저에서 다시 시도하세요.' });
    }
  };
}

// Keep the source URL alive until termination. WebKit can start reading it
// asynchronously, after the Worker constructor returns.
let formulaEngine, workerURL;
let idleTimer;
function stopFormulaEngine() {
  formulaEngine?.terminate();
  formulaEngine = null;
  URL.revokeObjectURL(workerURL);
}

function readFormula(pixels, signal, onStatus) {
  return new Promise((resolve, reject) => {
    clearTimeout(idleTimer);
    if (!formulaEngine) {
      const pageCode = typeof createPageModels === 'function' ? createPageModels.toString() : '';
      workerURL = URL.createObjectURL(new Blob([pageCode, '\n(', formulaWorker.toString(), ')()'], { type: 'text/javascript' }));
      try { formulaEngine = new Worker(workerURL); }
      catch (error) {
        stopFormulaEngine();
        throw error;
      }
    }
    const worker = formulaEngine;
    const timeout = setTimeout(() => finish({ error: '인식 시간이 초과되었습니다. 다시 시도하세요.' }), 120000);
    const cancel = () => finish({ error: '인식을 취소했습니다.' });
    function finish({ error, latex, loss, worst, tokenCount, choices, page }) {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      worker.onmessage = worker.onerror = null;
      if (error) {
        stopFormulaEngine();
        reject(new Error(error));
      } else {
        idleTimer = setTimeout(stopFormulaEngine, 60000);
        resolve(page ?? { latex, loss, worst, tokenCount, choices });
      }
    }
    signal.addEventListener('abort', cancel, { once: true });
    worker.onerror = () => finish({ error: '이 브라우저에서는 이미지 인식을 시작할 수 없습니다.' });
    worker.onmessage = ({ data }) => data.status ? onStatus(data.status) : finish(data);
    worker.postMessage(pixels, [(pixels.pixels || pixels.gray || pixels).buffer]);
  });
}

// Pix2Text often spells out operators (e.g. "l i m") and spaces every token.
// Keep a separator after commands before letters, and preserve explicit text.
function cleanFormula(text) {
  const normalized = normalizeLatexInput(text).replace(/\\(?:small|med|big)skip\b/g, ' ').replace(
    /\\(?:operatorname(?:\s*\*)?|mathrm)\s*\{([a-zA-Z ]+)\}/g,
    (source, letters) => {
      const name = letters.replace(/ /g, '');
      return LATEX_NATIVE_FUNCTIONS.has(name) ? '\\' + name + ' ' : source;
    }
  ).replace(/(\\(?:text|textrm|textbf|textit|mbox))\s*\{\s*([^{}]*?)\s*\}/g, '$1{$2}');
  const parts = normalized.match(/\\(?:text|textrm|textbf|textit|mbox)\s*\{[^{}]*\}|\\[a-zA-Z]+|\\.|\S/g) || [];
  const latex = parts.map((part, i) => {
    const previous = parts[i - 1];
    if (!previous || previous === '{' || part === '}') return part;
    const afterCommand = /^\\[a-zA-Z]+$/.test(previous) && /^[a-zA-Z]/.test(part);
    if (afterCommand || /^[=+&]$/.test(previous) || /^[=+&]$/.test(part)) return ' ' + part;
    return part;
  }).join('');

  // Hancom doesn't interpret a general \underset as a limit. Pix2Text can
  // also use plain TeX's infix \atop for two rows, where HWP needs groups.
  return latex
    .replace(/\\root(?:\{(\d+)\}|(\d+))(?:\\!)?\\of(?=\{)/g, '\\sqrt[$1$2]')
    .replace(/\\\\(\[-?[\d.]+,-?[\d.]+\])/g, '\\\\{$1}')
    .replace(/(\\(?:left|right))(?:\|\||\\parallel\b)/g, '$1\\|')
    .replace(/(\\(?:left|right))\\(lbrack|rbrack|lparen|rparen)\b/g,
      (_, side, name) => side + ({ lbrack: '[', rbrack: ']', lparen: '(', rparen: ')' })[name])
    .replace(/(\\(?:begin|end))\{(smallmatrix|gathered)\}/g, '$1{matrix}')
    .replace(/\\underset(\{(?:[^{}]|\{[^{}]*\})*\})\{(\\(?:lim|liminf|limsup|min|max|inf|sup|sum|prod|int))\}/g, '$2_$1')
    .replace(/\\overset(\{(?:[^{}]|\{[^{}]*\})*\})\{(\\(?:sum|prod|int)_(?:\{(?:[^{}]|\{[^{}]*\})*\}))\}/g, '$2^$1')
    .replace(/(\\left(?:\\[{}|]|[[(|]))([^{}]+?)\\atop\b\s*([^{}]+?)(?=\\right)/g,
      (source, left, top, bottom) => {
        if (/\\(?:left|right|atop)\b/.test(top + bottom)) return source;
        return left + '{' + top + '}\\atop{' + bottom + '}';
      });
}
