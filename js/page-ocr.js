// Printed worksheets. Locate rows from pixels independently of text recognition:
// Tesseract may discard an entire equation or read a fraction as several lines.
const pageOcrLayout = (() => {
  function bands({ data, width, height }, left, right) {
    const strips = [];
    const minInk = Math.max(2, Math.round((right - left) / 700));
    for (let y = 0; y < height; y++) {
      let x0 = right, x1 = left, ink = 0;
      for (let x = left; x < right; x++) {
        if (data[(y * width + x) * 4] > 155) continue;
        if (++ink === 1) x0 = x;
        x1 = x + 1;
      }
      if (ink < minInk || ink > (right - left) * .93) continue;
      let b = strips.at(-1);
      if (!b || y > b.y1 + 1) {
        b = { x0, x1, y0: y, peak: 0 };
        strips.push(b);
      }
      b.x0 = Math.min(x0, b.x0);
      b.x1 = Math.max(x1, b.x1);
      b.peak = Math.max(ink, b.peak);
      b.y1 = y + 1;
    }
    const heights = strips.map(b => b.y1 - b.y0).filter(h => h >= 5).sort((a, b) => a - b);
    const typical = heights[Math.floor(heights.length / 2)] || 16;
    const lines = [];
    for (const b of strips) {
      const prev = lines.at(-1);
      const h = b.y1 - b.y0;
      const bar = h < typical * .35 && b.peak > typical * .65;
      if (h < 2 && !bar) continue;
      const gap = prev && b.y0 - prev.y1;
      if (prev && (gap <= typical * .21 ||
          ((prev.bar || bar) && gap <= typical * .46 && b.x0 < prev.x1 && b.x1 > prev.x0))) {
        prev.x0 = Math.min(b.x0, prev.x0);
        prev.x1 = Math.max(b.x1, prev.x1);
        prev.y1 = b.y1;
        prev.bar = bar;
      } else lines.push({ ...b, bar });
    }
    return lines.filter(b => b.y1 - b.y0 >= 4 && b.x1 - b.x0 >= 4);
  }

  // Align TSV word boxes to the engine's spaced text, including Korean particles.
  function parse(tsv, plain, dx = 0) {
    const lines = [];
    for (const row of tsv.split('\n')) {
      const [kind,,,,,, x, y, w, h, score, text] = row.split('\t');
      const box = { x0: +x + dx, y0: +y, x1: +x + dx + +w, y1: +y + +h };
      if (kind === '4') lines.push({ ...box, words: [] });
      if (kind === '5' && text && lines.length) lines.at(-1).words.push({ ...box, text, score: +score });
    }
    const raw = plain.split(/\n+/).map(s => s.trim()).filter(Boolean);
    lines.forEach((line, i) => {
      const { words } = line;
      let text = raw[i] || '';
      if (text.replace(/\s/g, '') !== words.map(w => w.text).join('')) {
        text = words.map(w => w.text).join(' ');
      }
      let cursor = 0;
      for (const word of words) {
        word.start = text.indexOf(word.text, cursor);
        word.end = cursor = word.start + word.text.length;
      }
      line.text = text;
    });
    return lines;
  }

  function formulaRegions(line, box) {
    const words = line.words;
    const text = line.text;
    const korean = (text.match(/[가-힣]/g) || []).length;
    const operator = /[=+×÷−√∫≤≥<>^±∑]/;
    const math = /[=+×÷−√∫≤≥<>^±∑]|[a-zA-Z]\d|\d[a-zA-Z]|\d\s*[-/]\s*\d/;
    if (!text) return [{ ...box, start: 0, end: 0 }];
    // Choices and their numbers must stay editable instead of turning into one formula.
    if ((text.match(/[①-⑳ⓐ-ⓩ®@]/g) || []).length >= 2) return [];
    if (korean < 2 && !/[A-Za-z]{5,}/.test(text) && !/^\d+[.)]\s/.test(text)
        && (math.test(text) || words.some(w => w.score < 50))) {
      return [{ ...box, start: 0, end: text.length }];
    }
    const regions = [];
    for (let i = 0; i < words.length;) {
      const start = i;
      while (i < words.length && /^[\da-zA-Z+×÷−√∫≤≥<>^±∑=(){}\[\]./*_-]+$/.test(words[i].text)
          && !/^\d+[.)]$/.test(words[i].text) && !/[A-Za-z]{5,}/.test(words[i].text)) i++;
      if (i === start) { i++; continue; }
      const first = words[start], last = words[i - 1];
      const fragment = text.slice(first.start, last.end);
      if (first.start < 0 || !math.test(fragment) || (!operator.test(fragment) && !/\d/.test(fragment))
          || fragment.length < 2 || last.x1 <= first.x0) continue;
      // Word boxes sometimes truncate the last digit. Use half the adjacent
      // whitespace without borrowing any ink from the surrounding sentence.
      const before = words[start - 1]?.x1 ?? box.x0;
      const after = words[i]?.x0 ?? box.x1;
      const x0 = Math.min(first.x0, Math.floor((before + first.x0) / 2));
      const x1 = Math.max(last.x1, Math.ceil((last.x1 + after) / 2));
      regions.push({ ...box, x0, x1, start: first.start, end: last.end });
    }
    return regions;
  }

  function combine(boxes, lines) {
    const groups = boxes.map(box => ({ box, parts: [] }));
    for (const line of lines) {
      let best = 0, match;
      for (const group of groups) {
        const b = group.box;
        const overlap = Math.min(b.y1, line.y1) - Math.max(b.y0, line.y0);
        if (overlap > best) { best = overlap; match = group; }
      }
      if (match) match.parts.push(line);
      else if (line.text) groups.push({ box: line, parts: [line] });
    }
    // A vertical rule or a shadow can bridge multiple prose lines. Keep
    // those TSV rows separate, but preserve stacks of formula fragments.
    const independent = groups.flatMap(group => {
      const prose = group.parts.some(p => (p.text.match(/[가-힣]/g) || []).length >= 3 ||
        /\b[A-Za-z]{4,}\s+[A-Za-z]{3,}\b/.test(p.text));
      return prose && group.parts.length > 1
        ? group.parts.map(line => ({ box: line, parts: [line] })) : [group];
    });
    return independent.sort((a, b) => a.box.y0 - b.box.y0).map(({ box, parts }) => {
      const text = parts.map(p => p.text).join(' ');
      const words = parts.flatMap(p => p.words);
      const low = !text || words.some(w => w.score < 65);
      // Circled numbers often become @ or ®. Require an entire row of
      // evenly numbered choices and retain the raw reading for review.
      const choices = text.split(/\s{2,}/);
      if (choices.length >= 3 && choices.length <= 5 &&
          choices.filter(t => /^[®@①-⑤]/.test(t)).length >= choices.length - 1 &&
          choices.every((t, i) => t.length > 1 && ['®', '@', '①②③④⑤'[i], String(i + 1)].includes(t[0]))) {
        const formatted = choices.map((t, i) => '①②③④⑤'[i] + ' ' + t.slice(1).trim()).join('   ');
        return { box, text: formatted, original: text, low: true, regions: [] };
      }
      if (/×(?=의\s*값)/.test(text)) {
        return { box, text: text.replace(/×(?=의\s*값)/g, 'x'), original: text, low: true, regions: [] };
      }
      const regions = parts.length > 1
        ? (/[가-힣]{3}/.test(text) ? [] : [{ ...box, start: 0, end: text.length }])
        : formulaRegions({ text, words }, box);
      return { box, text, original: text, low, regions };
    });
  }
  return { bands, combine, parse };
})();

window.pageOcr = (() => {
  // Worker source is combined only with bundled OCR code, never the user's text.
  function recognizePage() {
    self.onmessage = async ({ data: { wasm, eng, kor, images } }) => {
      try {
        async function expand(base64) {
          const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
          // WebKit cannot read Blob.stream() inside file:// workers.
          const input = new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
          return new Uint8Array(await new Response(input).arrayBuffer());
        }
        const core = await TesseractCore({
          wasmBinary: await expand(wasm),
          TesseractProgress(percent) { postMessage({ percent }); }
        });
        core.FS.writeFile('kor.traineddata', await expand(kor));
        core.FS.writeFile('eng.traineddata', await expand(eng));
        const api = new core.TessBaseAPI();
        if (api.Init(null, 'kor+eng', 1)) throw new Error();
        api.SetVariable('tessedit_pageseg_mode', '6');
        const result = [];
        for (const [column, image] of images.entries()) {
          core.TesseractProgress = progress => postMessage({ percent: (100 * column + progress) / images.length });
          core.FS.writeFile('/input', new Uint8Array(image));
          if (api.SetImageFile(1, 0)) throw new Error();
          api.Recognize(null);
          result.push({ plain: api.GetUTF8Text(), tsv: api.GetTSVText() });
          api.Clear();
        }
        api.End();
        postMessage({ result });
      } catch { postMessage({ error: true }); }
    };
  }

  let assets;
  async function readText(images, signal) {
    if (!window.pageOcrData) {
      assets ??= new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'vendor/page-ocr/ocr-data.js';
        script.onload = resolve;
        script.onerror = () => reject(new Error('한글 인식 파일을 찾을 수 없습니다.'));
        document.head.appendChild(script);
      }).finally(() => { assets = null; });
      await assets;
    }
    signal.throwIfAborted();
    const { core, wasm, kor, eng } = window.pageOcrData;
    const url = URL.createObjectURL(new Blob([core, '\n(', recognizePage.toString(), ')()'], { type: 'text/javascript' }));
    let worker, timer, cancel;
    try {
      worker = new Worker(url);
      return await new Promise((resolve, reject) => {
        const fail = () => reject(new Error('한글과 영어를 인식하지 못했습니다. 더 선명한 사진으로 시도하세요.'));
        timer = setTimeout(fail, 120000);
        cancel = () => reject(signal.reason);
        signal.addEventListener('abort', cancel, { once: true });
        worker.onerror = fail;
        worker.onmessage = ({ data }) => {
          if (data.error) fail();
          else if (data.result) resolve(data.result);
          else status.textContent = '인쇄된 글자 인식 중… ' + Math.round(data.percent) + '%';
        };
        worker.postMessage({ wasm, eng, kor, images }, images);
      });
    } finally {
      clearTimeout(timer);
      if (cancel) signal.removeEventListener('abort', cancel);
      worker?.terminate();
      URL.revokeObjectURL(url);
    }
  }

  // Rows live in the conversion document. Only those read from the photo that
  // is on screen keep a usable box, so every scan gets its own number.
  let status, view, source, job, drag, currentFile, currentCrop, scan = 0;
  const get = id => document.getElementById('po-' + id);
  const sheet = () => window.worksheet;
  const owns = row => !!source && !!row?.box && row.scan === scan;

  function controls() {
    get('stop').hidden = !job;
    get('choose').disabled = get('drop').disabled = !!job;
    get('columns').disabled = get('math').disabled = get('area').disabled = !!job;
    get('precise').disabled = !!job || !get('math').checked;
    get('crop').hidden = !currentFile || !!job;
    get('reread').hidden = !source || !!job;
    get('reread').textContent = get('columns').checked ? '한 단으로 다시 읽기' : '두 단으로 다시 읽기';
    get('drop').hidden = !!source;
    get('photo').hidden = get('tip').hidden = !source;
    document.getElementById('sheet-grid').classList.toggle('has-photo', !!source);
    sheet().setBusy(!!job);
  }

  function stop() {
    job?.abort();
    job = null;
    drag = null;
    controls();
  }

  function reset() {
    stop();
    source = currentFile = currentCrop = null;
    view.width = view.height = 1;
    status.textContent = '';
    controls();
  }

  async function run(task) {
    if (job) return;
    const current = job = new AbortController();
    controls();
    try { await task(current.signal); }
    catch (error) {
      if (!current.signal.aborted) status.textContent = error.message || '더 선명한 사진을 사용해 주세요.';
    } finally {
      if (current === job) {
        job = null;
        controls();
      }
    }
  }

  async function loadImage(file, crop, signal) {
    if (file.size > 25 * 1024 * 1024) throw new Error('25MB 이하의 사진을 선택하세요.');
    const img = new Image();
    img.src = URL.createObjectURL(file);
    try { await img.decode(); }
    catch { throw new Error('사진을 열 수 없습니다. JPG 또는 PNG로 시도하세요.'); }
    finally { URL.revokeObjectURL(img.src); }
    signal.throwIfAborted();
    const region = crop || { x: 0, y: 0, width: 1, height: 1 };
    const w = img.width * region.width, h = img.height * region.height;
    const scale = Math.min(1, 2200 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, img.width * region.x, img.height * region.y, w, h, 0, 0, canvas.width, canvas.height);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    // Red proofreading marks can connect four independent lines of print.
    // Keep dark strokes and neutral ink; ignore saturated red over light paper.
    const rgb = frame.data;
    if (crop) for (let i = 0; i < rgb.length; i += 4) {
      if (rgb[i] > 100 && rgb[i] > rgb[i + 1] * 1.36 && rgb[i] > rgb[i + 2] * 1.27) {
        rgb[i] = rgb[i + 1] = rgb[i + 2] = Math.min(255, rgb[i] + 42);
      }
    }
    if (crop) ctx.putImageData(frame, 0, 0);
    // Keep antialiased Hangul on light screenshots. Re-level photographed
    // pages and invert dark sheets before projecting them into rows.
    const dark = frame.data[0] + frame.data[1] + frame.data[2] < 384;
    return prepareFormulaPhoto(frame, dark) || { frame, canvas };
  }

  async function formula(box, signal, label) {
    const canvas = document.createElement('canvas');
    canvas.width = box.x1 - box.x0 + 8;
    canvas.height = box.y1 - box.y0 + 8;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, box.x0, box.y0, canvas.width - 8, canvas.height - 8,
      4, 4, canvas.width - 8, canvas.height - 8);
    const prepared = prepareFormulaFrame(canvas, ctx.getImageData(0, 0, canvas.width, canvas.height));
    const update = text => { if (!signal.aborted) status.textContent = label + ' · ' + text; };
    status.textContent = label;
    const best = await recognizePreparedFormula(prepared, signal, update, readFormula, window.katex);
    signal.throwIfAborted();
    if (!best.valid || best.mismatch) return '';
    return '$' + best.latex + '$';
  }

  async function readExam(frame, columns, signal) {
    const photo = source;
    const mask = examLayout.pageMask(frame, columns);
    const read = data => {
      signal.throwIfAborted();
      return readFormula(data, signal, message => { if (!signal.aborted) status.textContent = message; });
    };
    const plan = [];
    for (const [index, left] of columns.entries()) {
      const right = columns[index + 1] || frame.width;
      status.textContent = '수식 위치와 보기 번호를 찾고 있어요…';
      const choices = pageChoices.detect(frame, left, right);
      const boxes = await examLayout.locate(photo, left, right, read);
      signal.throwIfAborted();
      plan.push(...examLayout.plan(mask, left, right, boxes, choices));
    }
    if (!plan.length) return false;
    const lines = sheet().add(plan.map(({ box }) => ({ box, scan, text: '', original: '', low: false })));
    let pictures = 0;
    for (const [index, row] of plan.entries()) {
      signal.throwIfAborted();
      const line = lines[index];
      const label = '문장과 수식 인식 중 ' + (index + 1) + '/' + plan.length;
      status.textContent = label;
      sheet().select(line);
      const whole = !row.items && await examLayout.korean(photo, row.box, read);
      const parts = row.items || examLayout.refine(mask, row, whole.letters);
      for (const [pos, part] of parts.entries()) {
        const { box, math, marker } = part;
        const h = box.y1 - box.y0, w = box.x1 - box.x0;
        const tall = marker && h > 1.38 * (marker.y1 - marker.y0);
        if (part.diagram) {
          // Preserve the original axes, open/closed points and arrows instead of
          // inventing a formula for a graphical alternative.
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(photo, box.x0, box.y0, w, h, 0, 0, w, h);
          const png = new Uint8Array(await (await new Promise(ok => canvas.toBlob(ok))).arrayBuffer());
          signal.throwIfAborted();
          const width = Math.min(w, 310);
          line.text += (pos ? '\n' : '') + part.label + '\n' +
            sheet().graphToken({ png, width, height: Math.round(h * width / w) });
          line.original = line.text;
          line.low = true;
          pictures++;
          continue;
        }
        const local = whole && whole.letters.filter(c => c.x >= box.x0 - 1 && c.x < box.x1 + 1 && c.text.trim());
        const fragment = local && local.map(c => c.text).join('');
        const gap = pos ? box.x0 - parts[pos - 1].box.x1 : 0;
        if (!marker && h < (row.box.y1 - row.box.y0) * .18 && w < h * 1.5 &&
            (!fragment || gap > h * 6)) continue;
        let reading = whole && parts.length === 1 && !math ? whole : await examLayout.korean(photo, box, read);
        const digit = marker && !tall && !part.prose && !part.jamo && examLayout.afterMinus(frame, box);
        if (digit) {
          const tight = await examLayout.korean(photo, digit, read);
          const padded = await examLayout.korean(photo, digit, read, 13);
          if (/^\d$/.test(tight.text) && tight.text === padded.text && Math.min(tight.score, padded.score) > .84) {
            reading = { text: '-' + tight.text, score: Math.min(tight.score, padded.score) };
          } else line.low = true;
        } else if (marker && !tall && w <= h && !/^\d$/.test(reading.text)) {
          // A lone digit with tight margins can look like a bracket to CTC.
          const padded = await examLayout.korean(photo, box, read, 13);
          if (padded.score > reading.score && /^\d$/.test(padded.text)) reading = padded;
        }
        signal.throwIfAborted();
        let value = reading.text;
        const numeric = value.replace(/\s/g, '').replace(/^[−–—]/, '-');
        if (!pos && math && /^\d{1,3}[.)]$/.test(value) &&
            whole.text.startsWith(value) && /[가-힣]/.test(whole.text)) {
          // Keep the item number in prose even if its font was detected as math.
          line.low ||= reading.score < .75;
        } else if (part.jamo) {
          value = part.jamo;
        } else if (marker && !tall && !part.prose && /^-?\d{1,6}$/.test(numeric) && reading.score > .66) {
          value = '$' + numeric + '$';
        } else if (math && fragment && /^[A-Za-z0-9]$/.test(fragment) &&
            local[0].score > .87 && w < h * 1.5) {
          value = '$' + fragment + '$';
        } else if (!math && local && local.length && local.length <= 4 &&
            local.every(c => c.score > .8) && /[가-힣,]/.test(fragment)) {
          value = reading.text.replace(/\s/g, '') === fragment ? reading.text : fragment;
        } else if ((math && !/[가-힣]{2,}/.test(value)) ||
                   (marker && !part.prose && !/[가-힣]{2}/.test(value))) {
          let result;
          try { result = await formula(box, signal, label); }
          catch { signal.throwIfAborted(); }
          signal.throwIfAborted();
          if (result) value = result.replace(/^\$\^\{(-\d+)\}\$$/, '$$$1$$');
          else line.low = true;
        } else if (reading.score < .74) line.low = true;
        const space = marker ? ((line.text ? '   ' : '') + part.label + ' ') :
          (gap > Math.min(h, 30) * .25 ? ' ' : '');
        if (!math && !marker && !value.includes('$')) {
          if (value === reading.text) value = examLayout.spaced(mask, box, reading, local);
          value = examLayout.prose(value);
        }
        line.original += space + reading.text;
        line.text += space + value;
        if (!value) line.low = true;
      }
      line.text = line.text.replace(/^(\d{1,3}\.)(?=[가-힣$])/, '$1 ')
        .replace(/(\d(?:\.\d+)?)정(?=[\])])/g, '$1점')
        .replace(/\$ +(?=[이가의을를은는에와과](?:\s|[가-힣?.,]|$))/g, '$');
      if (whole) line.original = whole.text;
      sheet().update(line);
    }
    sheet().select(null);
    status.textContent = lines.length + '줄 · 보기 ' + plan.filter(r => r.items).length + '세트. ' +
      (pictures ? '그림 보기는 사진으로 들어갑니다. ' : '') + '원본과 비교해 고친 뒤 저장하세요.';
    return true;
  }

  async function readPhoto(file, crop, again, signal) {
    status.textContent = '사진의 밝기와 기울기를 보정하고 있어요…';
    const { frame, canvas } = await loadImage(file, crop, signal);
    signal.throwIfAborted();
    const split = get('columns').checked;
    const divider = examLayout.divider(frame);
    const columns = split ? [0, divider || Math.floor(canvas.width / 2)] : [0];
    // Reading the same photo again replaces its rows. Another photo continues
    // the document: earlier rows keep their text and only lose their boxes.
    if (again) sheet().remove(owns);
    currentFile = file;
    currentCrop = crop;
    source = canvas;
    scan++;
    view.width = source.width;
    view.height = source.height;
    controls();
    let fallback = false;
    if (get('math').checked && get('precise').checked) {
      try {
        if (await readExam(frame, columns, signal)) return;
      } catch (error) {
        signal.throwIfAborted();
        console.warn('시험지 정밀 인식을 마치지 못했습니다.', error);
        sheet().remove(owns);
        fallback = true;
      }
    }
    const images = [];
    const boxes = [];
    for (const [i, left] of columns.entries()) {
      const right = columns[i + 1] || frame.width;
      boxes.push(pageOcrLayout.bands(frame, left, right));
      const slice = document.createElement('canvas');
      slice.width = right - left;
      slice.height = frame.height;
      slice.getContext('2d').drawImage(canvas, -left, 0);
      const blob = await new Promise(resolve => slice.toBlob(resolve));
      images.push(await blob.arrayBuffer());
      signal.throwIfAborted();
    }
    status.textContent = '한글과 영어를 인식하고 있어요…';
    const result = await readText(images, signal);
    signal.throwIfAborted();
    const lines = sheet().add(result.flatMap(({ tsv, plain }, i) =>
      pageOcrLayout.combine(boxes[i], pageOcrLayout.parse(tsv, plain, columns[i]))).map(row => ({ ...row, scan })));
    if (!lines.length) {
      status.textContent = '인식된 줄이 없습니다. 사진에서 수식 부분을 드래그해 보세요.';
      return;
    }
    if (get('math').checked) {
      const tasks = lines.flatMap(row => row.regions.slice().reverse().map(box => ({ row, box })));
      for (const [i, { row, box }] of tasks.entries()) {
        sheet().select(row);
        const label = '수식 인식 중 ' + (i + 1) + '/' + tasks.length;
        let latex;
        try { latex = await formula(box, signal, label); }
        catch {
          signal.throwIfAborted();
          status.textContent = '수식 인식을 중단했습니다. 인터넷 연결을 확인하고 필요한 수식을 다시 선택하세요.';
          sheet().select(null);
          return;
        }
        signal.throwIfAborted();
        if (latex) row.text = row.text.slice(0, box.start) + latex + row.text.slice(box.end);
        else row.low = true;
        sheet().update(row);
      }
    }
    sheet().select(null);
    status.textContent = (fallback ? '정밀 인식에 실패해 기본 인식으로 ' : '') +
      lines.length + '줄을 읽었습니다. 문항 번호와 수식을 원본과 비교하세요.';
  }

  function draw(region) {
    if (!source) return;
    const ctx = view.getContext('2d');
    ctx.drawImage(source, 0, 0);
    const rect = (b, active) => {
      ctx.strokeStyle = active ? '#b03960' : '#52517955';
      ctx.lineWidth = (active ? 2 : 1) * view.width / Math.max(1, view.clientWidth);
      ctx.strokeRect(b.x0 - 2, b.y0 - 2, b.x1 - b.x0 + 4, b.y1 - b.y0 + 4);
      if (active) {
        ctx.fillStyle = '#e349791f';
        ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
      }
    };
    const selected = sheet().selected();
    for (const row of sheet().rows) if (owns(row)) rect(row.box, row === selected);
    if (region) rect(region, true);
  }

  // The document calls this whenever another row is selected.
  function show(row) {
    draw();
    if (!owns(row)) return;
    const pane = view.parentElement;
    const top = row.box.y0 * view.clientHeight / view.height;
    const bottom = row.box.y1 * view.clientHeight / view.height;
    if (top < pane.scrollTop || bottom > pane.scrollTop + pane.clientHeight - 20) {
      pane.scrollTop = (top + bottom - pane.clientHeight) / 2;
    }
  }

  function readRow(row) {
    if (!owns(row)) return;
    run(async signal => {
      sheet().select(row);
      const latex = await formula(row.box, signal, '수식 인식 중…');
      if (latex) {
        row.text = latex;
        sheet().update(row);
      }
      status.textContent = latex ? '변환된 수식을 확인하세요.' : '수식을 읽지 못했습니다. 영역을 더 좁게 선택해 보세요.';
    });
  }

  function point(event) {
    const r = view.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(view.width, Math.round((event.clientX - r.left) * view.width / r.width))),
      y: Math.max(0, Math.min(view.height, Math.round((event.clientY - r.top) * view.height / r.height)))
    };
  }

  function region(event) {
    const { x, y } = point(event);
    return { x0: Math.min(x, drag.x), x1: Math.max(x, drag.x), y0: Math.min(y, drag.y), y1: Math.max(y, drag.y) };
  }

  function finishSelection(event) {
    if (!drag || job) return;
    const box = region(event);
    const { x, y } = drag;
    drag = null;
    if (box.x1 - box.x0 < 6 || box.y1 - box.y0 < 6) {
      sheet().select(sheet().rows.find(row => owns(row) &&
        x >= row.box.x0 && x <= row.box.x1 && y >= row.box.y0 && y <= row.box.y1), true);
      return;
    }
    const target = sheet().selected();
    const start = target?.input.selectionStart, end = target?.input.selectionEnd;
    let added;
    run(async signal => {
      draw(box);
      const text = await formula(box, signal, '선택한 수식 인식 중…');
      if (!text) { status.textContent = '수식을 읽지 못했습니다. 영역을 다시 선택하세요.'; return; }
      if (target && start < end) {
        target.text = target.text.slice(0, start) + text + target.text.slice(end);
        sheet().update(target);
        status.textContent = '선택한 글자를 수식으로 바꿨습니다.';
      } else {
        [added] = sheet().add([{ text, original: text, box, scan, low: true }], target);
        status.textContent = '수식을 새 줄로 추가했습니다.';
      }
    }).finally(() => { if (source && !job) sheet().select(added || target, true); });
  }

  function chooseArea(file) {
    run(async signal => {
      if (file.size > 25 * 1024 * 1024) throw new Error('25MB 이하의 사진을 선택하세요.');
      const img = new Image();
      const url = img.src = URL.createObjectURL(file);
      const release = () => URL.revokeObjectURL(url);
      try {
        await img.decode();
        signal.throwIfAborted();
        document.getElementById('crop-dialog').addEventListener('close', release, { once: true });
        openFormulaCrop(img, crop => importFile(file, { crop }), file === currentFile ? currentCrop : null, true);
      } catch {
        release();
        throw new Error('사진을 열 수 없습니다. JPG 또는 PNG로 시도하세요.');
      }
    });
  }

  function importFile(file, { columns = false, crop = null } = {}) {
    if (!file || job) return;
    if (!columns && !crop && get('area').checked) return chooseArea(file);
    const again = columns || file === currentFile;
    if (again && sheet().rows.some(row => owns(row) && row.text.trim()) &&
        !confirm('이 사진에서 읽은 줄을 지우고 다시 읽을까요?')) return;
    if (columns) {
      crop = currentCrop;
      get('columns').checked = !get('columns').checked;
    }
    run(signal => readPhoto(file, crop, again, signal));
  }

  function setup() {
    status = get('status');
    view = get('view');
    get('math').onchange = controls;
    get('choose').onclick = get('drop').onclick = () => get('file').click();
    get('crop').onclick = () => chooseArea(currentFile);
    get('reread').onclick = () => importFile(currentFile, { columns: true });
    get('file').onchange = event => {
      importFile(event.target.files[0]);
      event.target.value = '';
    };
    get('stop').onclick = () => { stop(); status.textContent = '인식을 중단했습니다.'; };
    view.onpointerdown = event => {
      if (job || !event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      view.setPointerCapture(event.pointerId);
      drag = point(event);
    };
    view.onpointermove = event => { if (drag && event.isPrimary) draw(region(event)); };
    view.onpointerup = event => { if (event.isPrimary) finishSelection(event); };
    view.onpointercancel = () => { drag = null; draw(); };
    controls();
  }

  return { open: importFile, hasPhoto: () => !!source, reset, draw, show, owns, readRow, setup };
})();

// The layout helpers above are also loaded without a page, by the tests.
if (typeof document !== 'undefined') window.pageOcr.setup();
