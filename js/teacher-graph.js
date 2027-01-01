// A small, closed grammar for school functions. Expressions never become JavaScript source.
(() => {
  const functions = new Map([
    ['sin', Math.sin], ['cos', Math.cos], ['tan', Math.tan],
    ['abs', Math.abs], ['sqrt', Math.sqrt], ['exp', Math.exp],
    ['ln', Math.log], ['log', Math.log10], ['floor', Math.floor], ['ceil', Math.ceil]
  ]);

  function compile(source) {
    if (source.length > 180) throw new Error('함수식을 180자 이내로 입력하세요.');
    const s = source.trim().toLowerCase()
      .replace(/^(?:y|[fgh]\s*\(\s*x\s*\))\s*=\s*/, '')
      .replace(/\\(?:left|right)\b|\\[,!;]/g, ' ').replace(/\\(?:times|cdot)\b|[×·]/g, '*')
      .replace(/\\(?:dfrac|tfrac)\b/g, 'frac').replace(/\\([a-z]+)/g, '$1')
      .replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/\*\*/g, '^')
      .replace(/²/g, '^2').replace(/³/g, '^3').replace(/√/g, 'sqrt ')
      .replace(/\|([^|]+)\|/g, 'abs($1)');
    const invalid = () => { throw new Error('식과 괄호를 확인하세요. 예) 2x^2 - 3'); };
    const tokens = s.match(/(?:\d+(?:\.\d*)?|\.\d+)|[a-z]+|\S/g) || [];
    let i = 0;
    function take(symbol) {
      if (tokens[i] !== symbol) return false;
      i++;
      return true;
    }
    function group() {
      const close = take('(') ? ')' : take('{') ? '}' : invalid();
      const value = sum();
      if (!take(close)) invalid();
      return value;
    }
    function atom() {
      if (tokens[i] === '(' || tokens[i] === '{') return group();
      if (take('x')) return x => x;
      if (take('pi') || take('π')) return () => Math.PI;
      if (take('e')) return () => Math.E;
      if (take('frac')) {
        const a = group(), b = group();
        return x => a(x) / b(x);
      }
      const name = tokens[i++];
      if (functions.has(name)) {
        const fn = functions.get(name);
        const base = name === 'log' && take('_') ? atom() : null;
        const exponent = ['sin', 'cos', 'tan'].includes(name) && take('^') ? atom() : null;
        const arg = tokens[i] === '(' || tokens[i] === '{' ? group() : power();
        if (base) return x => {
          const b = base(x);
          return b > 0 && b !== 1 ? Math.log(arg(x)) / Math.log(b) : NaN;
        };
        if (exponent) return x => fn(arg(x)) ** exponent(x);
        return x => fn(arg(x));
      }
      if (/^[a-z]+$/.test(name || '')) throw new Error('지원하지 않는 함수나 변수입니다. x를 사용하세요.');
      if (!Number.isFinite(Number(name))) invalid();
      const scalar = Number(name);
      return () => scalar;
    }
    // Exponents associate to the right. -x^2 = -(x^2) and x^-2 = x^(-2).
    function power() {
      const base = atom();
      if (!take('^')) return base;
      const exponent = unary();
      return x => base(x) ** exponent(x);
    }
    function unary() {
      if (take('+')) return unary();
      if (!take('-')) return power();
      const value = unary();
      return x => -value(x);
    }
    function product() {
      let value = unary();
      while (true) {
        const divide = take('/');
        if (!divide && !take('*') && !/^[({πa-z]/.test(tokens[i] || '')) return value;
        const left = value, right = unary();
        value = divide ? x => left(x) / right(x) : x => left(x) * right(x);
      }
    }
    function sum() {
      let value = product();
      while (tokens[i] === '+' || tokens[i] === '-') {
        const subtract = tokens[i++] === '-';
        const left = value, right = product();
        value = subtract ? x => left(x) - right(x) : x => left(x) + right(x);
      }
      return value;
    }
    const result = sum();
    if (i !== tokens.length) invalid();
    return result;
  }

  const width = 460, height = 322, scale = 4;
  const plot = { x: 32, y: 29, w: 396, h: 264 };
  const colors = ['#b82d58', '#1e649b', '#138168'];
  const presets = [
    ['직선과 포물선', ['x^2 - 2', 'x + 1'], [-6, 6, -4, 4]],
    ['일차함수', ['2x - 3', '-x + 3'], [-6, 6, -4, 4]],
    ['삼각함수', ['sin(x)', 'cos(x)'], [-7, 7, -2, 2]],
    ['유리함수', ['3/x'], [-6, 6, -4, 4]],
    ['무리함수', ['sqrt(2x)'], [-2, 10, -2, 6]],
    ['빈 좌표평면', [''], [-6, 6, -4, 4]]
  ];

  function validRange([left, right, bottom, top]) {
    // Subtracting two large decimal endpoints can round a span of 0.001 down.
    const minimum = .001 - 2 * Number.EPSILON * 100000;
    return [left, right, bottom, top].every(v => Number.isFinite(v) && Math.abs(v) <= 100000)
      && right - left >= minimum && top - bottom >= minimum;
  }

  function ticks(min, max, count) {
    const unit = (max - min) / count;
    const magnitude = 10 ** Math.floor(Math.log10(unit));
    const step = [1, 2, 2.5, 5, 10].find(k => k * magnitude >= unit) * magnitude;
    const values = [];
    for (let i = Math.ceil(min / step - 1e-8); i <= Math.floor(max / step + 1e-8); i++) {
      values.push(+((i * step).toPrecision(12)));
    }
    return values;
  }

  // Subdivide abrupt jumps. An unresolved jump marks a path break, never a vertical pole.
  function trace(fn, [left, right, bottom, top], segment) {
    const units = (right - left) / plot.w;
    const project = x => (top - fn(left + x * units)) * plot.h / (top - bottom);
    let budget = 12000;
    function join(x, y, u, v, depth) {
      if (!Number.isFinite(y) || !Number.isFinite(v) || Math.max(y, v) < 0 || Math.min(y, v) > plot.h) return;
      if (Math.abs(y - v) > 2) {
        if (!depth || --budget < 0) return;
        const mid = (x + u) / 2, h = project(mid);
        if (!Number.isFinite(h)) return;
        if (Math.abs(h - (y + v) / 2) > .4) {
          join(x, y, mid, h, depth - 1);
          join(mid, h, u, v, depth - 1);
          return;
        }
      }
      // Clip in graph space, keeping even very steep straight lines accurate.
      const clip = a => Math.min(plot.h, Math.max(0, a));
      const offset = a => y === v ? 0 : (clip(a) - a) * (u - x) / (v - y);
      segment(x + offset(y), clip(y), u + offset(v), clip(v));
    }
    let y = project(0);
    for (let i = 1; i <= 4 * plot.w; i++) {
      const v = project(i / 4);
      join((i - 1) / 4, y, i / 4, v, 9);
      y = v;
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { compile, trace, ticks, validRange, presets, plot };
    return;
  }

  const page = document.getElementById('graph-page');
  if (!page) return;
  const find = selector => page.querySelector(selector);
  const all = selector => [...page.querySelectorAll(selector)];
  page.innerHTML = `
    <div class="workspace">
      <div class="graph-presets" role="group" aria-label="그래프 예제">
        <h2 class="panel-label">함수 그래프</h2>
        ${presets.map(([name], i) => '<button type="button" data-preset="'+i+'">'+name+'</button>').join('')}
      </div>
      <div class="graph-layout">
        <div class="graph-editor">
          <div class="graph-strip"><h3>함수식</h3><button id="graph-add" class="plain">＋ 함수 추가</button></div>
          <div id="graph-equations"></div>
          <details class="graph-help">
            <summary>함수 입력 방법</summary>
            <p>변수는 x를 사용하세요. 곱셈은 2x, 거듭제곱은 x^2, 분수는 (x+1)/(x-2)로 입력합니다.</p>
            <p>제곱근 sqrt(x), 절댓값 |x|, 상용로그 log(x), 밑이 2인 로그 log_2(x), 자연로그 ln(x), exp(x), sin(x), cos(x), tan(x)를 지원합니다. 각도는 라디안이며 원주율은 pi입니다.</p>
          </details>
          <div class="graph-strip graph-range"><h3>좌표 범위</h3><button class="plain" id="graph-reset">범위 초기화</button></div>
          ${['x','y'].map(axis => '<div class="graph-limits"><span>'+axis+'</span>'+
            '<input type="number" step="any" aria-label="'+axis+' 최솟값"><span>~</span>'+
            '<input type="number" step="any" aria-label="'+axis+' 최댓값"></div>').join('')}
          <div class="graph-options">
            <label><input type="checkbox" id="graph-grid" checked>눈금선</label>
            <label><input type="checkbox" id="graph-numbers" checked>숫자</label>
            <label><input type="checkbox" id="graph-mono">흑백 인쇄</label>
          </div>
        </div>
        <div class="graph-output">
          <div class="graph-strip">
            <span id="graph-point">그래프를 끌어 이동하세요</span>
            <button class="btn icon-btn" id="graph-minus" aria-label="그래프 축소">−</button>
            <button class="btn icon-btn" id="graph-plus" aria-label="그래프 확대">＋</button>
          </div>
          <div class="graph-paper">
            <canvas width="${width * scale}" height="${height * scale}" role="img"></canvas>
            <p id="graph-warning" role="status" hidden></p>
          </div>
          <div class="graph-actions">
            <button class="btn" id="graph-copy"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#i-copy"/></svg>이미지 복사</button>
            <button class="btn" id="graph-save"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#i-download"/></svg>PNG 저장</button>
            <button class="btn primary" id="graph-insert">학습지에 넣기</button>
          </div>
        </div>
      </div>
    </div>`;

  const canvas = find('canvas');
  const limits = all('.graph-limits input');
  const inputs = () => all('#graph-equations input');
  const readRange = () => limits.map(field => field.valueAsNumber);
  let selected = 0, dragging, frame;

  function draw(bounds, curves) {
    const ctx = canvas.getContext('2d');
    const [left, right, bottom, top] = bounds;
    const { x, y, w, h } = plot;
    const px = v => w * (v - left) / (right - left);
    const py = v => h * (top - v) / (top - bottom);
    const x0 = px(0), y0 = py(0);
    const hasX = y0 >= 0 && y0 <= h, hasY = x0 >= 0 && x0 <= w;
    const axisX = hasY ? x0 : 0, axisY = hasX ? y0 : h;
    const numbers = find('#graph-numbers').checked;
    const mono = find('#graph-mono').checked;
    const dark = '#353342';
    const xs = ticks(left, right, 12), ys = ticks(bottom, top, 8);

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.translate(x, y);
    function line(a, b, c, d, color, weight) {
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.lineTo(c, d);
      ctx.stroke();
    }
    if (find('#graph-grid').checked) {
      const tint = mono ? '#d4d4d4' : '#dce1e7';
      for (const n of xs) line(px(n), 0, px(n), h, tint, .65);
      for (const n of ys) line(0, py(n), w, py(n), tint, .65);
    }
    line(0, axisY, w + 8, axisY, dark, 1);
    line(axisX, h, axisX, -8, dark, 1);
    ctx.fillStyle = dark;
    function arrow(a, b, c, d, e, f) {
      ctx.beginPath();
      ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.fill();
    }
    if (hasX) arrow(w + 10, axisY, w + 3, axisY - 3, w + 3, axisY + 3);
    if (hasY) arrow(axisX, -10, axisX - 3, -3, axisX + 3, -3);
    function label(text, xx, yy, align = 'center', italic = false) {
      ctx.font = italic ? 'italic 14px Georgia, serif' : '11px Georgia, serif';
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 3;
      ctx.strokeText(text, xx, yy);
      ctx.fillText(text, xx, yy);
    }
    label('x', w + 20, axisY, 'center', true);
    label('y', axisX, -20, 'center', true);
    if (numbers) {
      let last = -Infinity;
      ctx.font = '11px Georgia, serif';
      const format = n => String(n).replace('-', '−');
      for (const n of xs) {
        if (!n) continue;
        const xx = px(n), text = format(n), half = ctx.measureText(text).width / 2;
        line(xx, axisY - 2.4, xx, axisY + 2.4, dark, .85);
        if (xx - half > last && Math.abs(xx - axisX) > half + 8) {
          label(text, xx, axisY + 12);
          last = xx + half + 4;
        }
      }
      for (const n of ys) {
        if (!n) continue;
        const yy = py(n), text = format(n);
        line(axisX - 2.4, yy, axisX + 2.4, yy, dark, .85);
        if (Math.abs(yy - axisY) < 15) continue;
        const fits = ctx.measureText(text).width + 8 < axisX + x;
        label(text, axisX + (fits ? -6 : 6), yy, fits ? 'right' : 'left');
      }
      if (hasX && hasY) label('O', x0 - 6, y0 + 12, 'right', true);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    for (const { fn, index } of curves) {
      ctx.strokeStyle = mono ? '#161616' : colors[index];
      ctx.setLineDash(mono ? [[], [7, 4], [2, 4]][index] : []);
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let prevX, prevY;
      trace(fn, bounds, (x1, y1, x2, y2) => {
        if (prevX !== x1 || prevY !== y1) ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        prevX = x2;
        prevY = y2;
      });
      ctx.stroke();
    }
    ctx.restore();
  }

  function render() {
    cancelAnimationFrame(frame);
    const bounds = readRange();
    const curves = [];
    let error = '';
    inputs().forEach((field, index) => {
      field.removeAttribute('aria-invalid');
      if (!field.value.trim()) return;
      try {
        curves.push({ fn: compile(field.value), index });
      } catch (e) {
        field.setAttribute('aria-invalid', 'true');
        error ||= (index + 1) + '번째 함수 · ' + e.message;
      }
    });
    if (!validRange(bounds)) error = '두 끝값은 −100000~100000 사이에서 최댓값이 최솟값보다 0.001 이상 크도록 입력하세요.';
    const warning = find('#graph-warning');
    warning.textContent = error;
    warning.hidden = !error;
    canvas.style.visibility = error ? 'hidden' : '';
    for (const button of all('.graph-actions button')) button.disabled = !!error;
    if (error) return false;
    canvas.setAttribute('aria-label', '좌표평면 ' + inputs().map(f => f.value).filter(Boolean).join(', '));
    draw(bounds, curves);
    return true;
  }

  function setRange(bounds) {
    if (!validRange(bounds)) return;
    limits.forEach((field, index) => { field.value = +bounds[index].toPrecision(10); });
    render();
  }

  function setFunctions(values) {
    const list = find('#graph-equations');
    list.replaceChildren();
    values.forEach((value, i) => {
      const row = document.createElement('div');
      row.className = 'graph-row';
      row.style.setProperty('--curve', colors[i]);
      row.innerHTML = '<span>y =</span><input type="text" maxlength="180" spellcheck="false" autocomplete="off" placeholder="x^2 + 1">' +
        '<button class="plain" aria-label="함수 ' + (i + 1) + ' 삭제">×</button>';
      const field = row.querySelector('input');
      field.value = value;
      field.setAttribute('aria-label', '함수 ' + (i + 1));
      row.querySelector('button').onclick = () => {
        const next = inputs().map(f => f.value);
        next.splice(i, 1);
        setFunctions(next.length ? next : ['']);
        inputs()[Math.min(i, inputs().length - 1)].focus();
        render();
      };
      list.appendChild(row);
    });
    find('#graph-add').disabled = values.length === colors.length;
  }

  function preset(i) {
    selected = i;
    setFunctions(presets[i][1]);
    setRange(presets[i][2]);
  }
  for (const button of all('[data-preset]')) button.onclick = () => preset(+button.dataset.preset);
  find('#graph-add').onclick = () => {
    setFunctions([...inputs().map(f => f.value), '']);
    inputs().at(-1).focus();
    render();
  };
  find('#graph-reset').onclick = () => setRange(presets[selected][2]);
  find('.graph-editor').addEventListener('input', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  });
  function zoom(factor) {
    const [left, right, bottom, top] = readRange();
    const dx = (right - left) * (1 - factor) / 2;
    const dy = (top - bottom) * (1 - factor) / 2;
    setRange([left + dx, right - dx, bottom + dy, top - dy]);
  }
  find('#graph-plus').onclick = () => zoom(.5);
  find('#graph-minus').onclick = () => zoom(2);
  const point = find('#graph-point'), hint = point.textContent;
  function position(event) {
    const box = canvas.getBoundingClientRect();
    return [((event.clientX - box.left) * width / box.width - plot.x) / plot.w,
      1 - ((event.clientY - box.top) * height / box.height - plot.y) / plot.h];
  }
  canvas.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    dragging = { start: position(e), bounds: readRange() };
  };
  canvas.onpointermove = e => {
    if (!e.isPrimary) return;
    const uv = position(e);
    if (dragging) {
      const { start, bounds } = dragging;
      const delta = start.map((s, i) => (s - uv[i]) * (bounds[2*i + 1] - bounds[2*i]));
      setRange(bounds.map((n, i) => +((n + delta[Math.floor(i / 2)]).toFixed(5))));
    }
    const [l, r, b, t] = readRange();
    point.textContent = uv.every(n => n >= 0 && n <= 1) ?
      'x = ' + (l + uv[0] * (r - l)).toFixed(2) + '　y = ' + (b + uv[1] * (t - b)).toFixed(2) : hint;
  };
  canvas.onlostpointercapture = () => { dragging = undefined; };
  canvas.onpointerleave = () => { point.textContent = hint; };
  async function save(kind) {
    if (!render()) return;
    const png = new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG')), 'image/png');
    });
    try {
      if (kind === 'copy' && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
          notify('그래프 이미지를 복사했습니다.');
          return;
        } catch { /* Offer the same graph as a PNG below. */ }
      }
      const blob = await png;
      if (kind === 'insert') {
        await window.insertWorksheetGraph({ png: new Uint8Array(await blob.arrayBuffer()), width, height });
      } else {
        downloadBlob(blob, 'graph.png');
        notify(kind === 'copy' ? '복사가 차단되어 PNG 파일로 저장합니다.' : '그래프를 PNG 파일로 저장합니다.');
      }
    } catch {
      notify('그래프를 내보내지 못했습니다. 다시 시도하세요.');
    }
  }
  find('#graph-copy').onclick = () => save('copy');
  find('#graph-save').onclick = () => save('file');
  find('#graph-insert').onclick = () => save('insert');
  // Keep the large print canvas unallocated until this tab is first opened.
  if (page.hidden) {
    const firstShow = new MutationObserver(() => {
      if (page.hidden) return;
      firstShow.disconnect();
      preset(0);
    });
    firstShow.observe(page, { attributes: true, attributeFilter: ['hidden'] });
  } else preset(0);
})();
