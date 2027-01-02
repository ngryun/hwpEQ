// The conversion document is a list of rows. A row read from a photo keeps the
// box it came from, so its source and rendered result can be checked against
// the page. Every row is parsed on its own: what a row shows is what it exports.
(() => {
  const list = byId('sheet-rows');
  const summary = byId('sheet-summary');
  const copy = byId('sheet-copy');
  const download = byId('sheet-download');
  const rows = [];
  const graphs = new Map();
  const graphUrls = new Map();
  const math = new Map();
  const ocr = () => window.pageOcr;
  let selected = null;
  let current = null;
  let exporting = false;
  let busy = false;

  function buttonState() {
    copy.disabled = download.disabled = !current || exporting || busy;
    byId('sheet-clear').disabled = !ocr()?.hasPhoto() && !rows.some(row => row.box || row.text.trim());
  }

  function renderMath(latex) {
    if (!math.has(latex)) {
      const span = document.createElement('span');
      span.className = 'sheet-equation';
      try {
        katex.render(latex, span, { throwOnError: true, output: 'htmlAndMathml' });
      } catch {
        throw new Error('수식의 명령어와 괄호를 확인하세요. ' + latex.slice(0, 55));
      }
      math.set(latex, span);
    }
    return math.get(latex).cloneNode(true);
  }

  function measure(host, run) {
    const span = run.text ? document.createElement('span') : renderMath(run.latex);
    if (run.text) span.textContent = run.text;
    span.classList.add('sheet-measure');
    host.append(span);
    const points = span.getBoundingClientRect().width * 0.75;
    span.remove();
    return points;
  }

  // A hidden tab has no layout. render() fits every row again when it opens.
  function fit(input) {
    input.style.height = 'auto';
    input.style.height = input.scrollHeight ? input.scrollHeight + 2 + 'px' : '';
  }

  function renderRow(row) {
    clearTimeout(row.timer);
    row.timer = 0;
    row.lines = null;
    row.error = '';
    row.out.replaceChildren();
    if (row.text.trim()) {
      try {
        const { rows: lines, count } = worksheetParser.parse(row.text, {
          align: byId('align-answers').checked, graphs, measure: run => measure(row.out, run)
        });
        for (const runs of lines) {
          const line = document.createElement('div');
          for (const run of runs) {
            if (run.text) line.append(run.text);
            else if (run.png) {
              const img = document.createElement('img');
              if (!graphUrls.has(run)) graphUrls.set(run, URL.createObjectURL(new Blob([run.png], { type: 'image/png' })));
              img.src = graphUrls.get(run);
              img.width = run.width;
              img.height = run.height;
              img.alt = '그림';
              line.append(img);
            } else line.append(renderMath(run.latex));
          }
          row.out.append(line);
        }
        row.lines = lines;
        row.count = count;
      } catch (err) {
        row.error = err.message;
        row.out.textContent = err.message;
      }
    }
    row.el.classList.toggle('invalid', !!row.error);
  }

  // Export only a document whose every row has been rendered without an error.
  function refresh() {
    const filled = rows.filter(row => row.text.trim());
    const bad = filled.find(row => row.error);
    current = null;
    summary.classList.toggle('invalid', !!bad);
    if (!filled.length) {
      summary.textContent = '사진을 읽거나 글을 붙여넣으면 문장과 한글 수식 개체로 바꿉니다.';
    } else if (bad) {
      summary.textContent = (rows.indexOf(bad) + 1) + '번 줄을 고쳐 주세요. ' + bad.error;
    } else if (filled.every(row => row.lines)) {
      const lines = filled.flatMap(row => row.lines);
      const low = filled.filter(row => row.low).length;
      current = { rows: lines };
      summary.textContent = '문단 ' + lines.length + '개 · 수식 ' + filled.reduce((n, row) => n + row.count, 0) + '개' +
        (low ? ' · 확인 필요 ' + low + '줄. 원본과 비교한 뒤 저장하세요.' : '');
    }
    buttonState();
  }

  function head(row, index) {
    const buttons = [];
    const button = (text, click) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.addEventListener('click', click);
      buttons.push(b);
    };
    if (ocr()?.owns(row)) button('줄 전체를 수식으로', () => ocr().readRow(row));
    if (row.original) button('원문', () => { row.text = row.original; update(row); });
    if (index) button('위와 합치기', () => merge(row));
    button('삭제', () => remove(r => r === row));
    row.title.textContent = (index + 1) + (row.low ? ' · 확인 필요' : '번 줄');
    row.head.replaceChildren(row.title, ...buttons);
    row.el.classList.toggle('low', !!row.low);
    row.el.inert = busy;
    row.input.setAttribute('aria-label', (index + 1) + '번 줄');
    row.input.placeholder = rows.length > 1 || row.box ? '읽지 못한 내용을 입력하세요.' :
      '문항이나 AI 답변을 여기에 붙여넣어도 됩니다.\n예) $x^2=9$를 만족하는 양수 $x$를 구하시오.';
  }

  function arrange() {
    rows.forEach(head);
    ocr()?.draw();
  }

  function build(row) {
    row.text ??= '';
    row.el = document.createElement('div');
    row.el.className = 'sheet-row';
    row.head = document.createElement('div');
    row.head.className = 'sheet-row-head';
    row.title = document.createElement('strong');
    row.input = document.createElement('textarea');
    row.input.rows = 1;
    row.input.spellcheck = false;
    row.input.autocomplete = 'off';
    row.input.value = row.text;
    row.input.addEventListener('input', () => {
      row.text = row.input.value;
      fit(row.input);
      // Invalidate the old document immediately, even during rapid typing.
      current = null;
      buttonState();
      clearTimeout(row.timer);
      row.timer = setTimeout(() => { renderRow(row); refresh(); }, 90);
    });
    row.input.addEventListener('focus', () => select(row));
    row.out = document.createElement('div');
    row.out.className = 'sheet-paper';
    row.el.append(row.head, row.input, row.out);
    return row;
  }

  // Insert after the given row, or at the end. The empty starter row only
  // invites typing, so real content replaces it instead of being numbered after it.
  function add(items, after) {
    let at = rows.includes(after) ? rows.indexOf(after) + 1 : rows.length;
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      if (row.box || row.text.trim()) continue;
      row.el.remove();
      if (selected === row) selected = null;
      rows.splice(i, 1);
      if (i < at) at--;
    }
    if (!items.length && !rows.length) items = [{ text: '' }];
    rows.splice(at, 0, ...items.map(build));
    const next = rows[at + items.length]?.el || null;
    for (const row of items) {
      list.insertBefore(row.el, next);
      fit(row.input);
      renderRow(row);
    }
    arrange();
    refresh();
    return items;
  }

  function remove(test) {
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      if (!test(row)) continue;
      clearTimeout(row.timer);
      row.el.remove();
      if (selected === row) selected = null;
      rows.splice(i, 1);
    }
    add([]);
  }

  function merge(row) {
    const prev = rows[rows.indexOf(row) - 1];
    prev.text = (prev.text + ' ' + row.text).trim();
    prev.original = [prev.original, row.original].filter(Boolean).join(' ');
    prev.low ||= row.low;
    if (!prev.box) {
      prev.box = row.box;
      prev.scan = row.scan;
    } else if (row.box && row.scan === prev.scan) {
      prev.box = {
        x0: Math.min(prev.box.x0, row.box.x0), y0: Math.min(prev.box.y0, row.box.y0),
        x1: Math.max(prev.box.x1, row.box.x1), y1: Math.max(prev.box.y1, row.box.y1)
      };
    }
    remove(r => r === row);
    update(prev);
    select(prev, true);
  }

  // The reader fills a row after it was added: show the new text and its result.
  function update(row) {
    const index = rows.indexOf(row);
    if (index < 0) return;
    row.input.value = row.text;
    fit(row.input);
    renderRow(row);
    head(row, index);
    refresh();
  }

  function select(row, focus) {
    selected = rows.includes(row) ? row : null;
    for (const r of rows) r.el.classList.toggle('active', r === selected);
    if (selected && focus) {
      selected.input.focus({ preventScroll: true });
      selected.el.scrollIntoView({ block: 'nearest' });
    } else if (selected && busy) {
      // Follow the row being read inside the list only, never moving the page.
      const top = selected.el.offsetTop, bottom = top + selected.el.offsetHeight;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    }
    ocr()?.show(selected);
  }

  function render() {
    math.clear();
    list.style.setProperty('--equation-size', formulaSize + 'pt');
    byId('sheet-formula').disabled = !currentEquation();
    for (const row of rows) {
      fit(row.input);
      renderRow(row);
    }
    refresh();
  }

  function graphToken(graph) {
    const id = graphs.size + 1;
    graphs.set(id, graph);
    return '[[그래프 ' + id + ']]';
  }

  const target = () => (selected || rows.at(-1)).input;
  function edit(change) {
    const input = target();
    change(input, input.selectionStart, input.selectionEnd);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  }

  function insertRow(text) {
    window.teacherDesk.open('sheet');
    select(add([{ text }], selected)[0], true);
  }
  window.insertWorksheetText = insertRow;
  window.insertWorksheetGraph = graph => insertRow(graphToken(graph));
  window.worksheet = {
    rows, add, update, remove, select, render, graphToken, target,
    selected: () => selected,
    arrange,
    setBusy(flag) {
      busy = flag;
      byId('sheet-tools').inert = flag;
      arrange();
      buttonState();
    }
  };

  list.addEventListener('paste', event => {
    const input = event.target;
    const text = input.localName === 'textarea' && worksheetParser.fromHTML(event.clipboardData.getData('text/html'));
    if (!text) return;
    event.preventDefault();
    input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  byId('align-answers').addEventListener('input', render);
  byId('sheet-add').addEventListener('click', () => select(add([{ text: '' }], selected)[0], true));
  byId('sheet-math').addEventListener('click', () => edit((input, start, end) => {
    input.setRangeText('$' + input.value.slice(start, end) + '$', start, end);
    input.setSelectionRange(start + 1, end + 1);
  }));
  byId('sheet-formula').addEventListener('click', () => {
    const latex = window.teacherDesk.currentLatex();
    if (latex) edit((input, start, end) => input.setRangeText('$' + latex + '$', start, end, 'end'));
  });
  byId('sheet-clear').addEventListener('click', () => {
    if (!confirm('사진과 읽은 내용을 모두 지울까요?')) return;
    ocr().reset();
    graphs.clear();
    graphUrls.forEach(url => URL.revokeObjectURL(url));
    graphUrls.clear();
    remove(() => true);
  });

  async function exportDocument(asFile) {
    if (!current || exporting || busy) return;
    if (!asFile && (stripsEquation || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined')) {
      notify('Chrome에서 복사하거나 HWPX로 저장해 한글에서 열어 주세요.');
      return;
    }
    const doc = current;
    const size = formulaSize;
    exporting = true;
    buttonState();
    let failed = false;
    try {
      const payload = hwpEquation.createDocument(doc.rows, asFile, size).then(blob => {
        if (current !== doc || size !== formulaSize) throw new Error('Document changed');
        return blob;
      });
      payload.catch(() => { failed = true; });
      if (asFile) downloadBlob(await payload, '시험지_변환.hwpx');
      else await navigator.clipboard.write([new ClipboardItem({ 'text/html': payload })]);
      if (current === doc) notify(asFile ? 'HWPX 파일을 저장합니다.' : '문서를 복사했습니다. 한글 본문에 붙여넣으세요.');
    } catch {
      if (current === doc) notify(!asFile && !failed ? '복사가 차단되었습니다. HWPX 저장을 이용하세요.' :
        '한글 문서를 만들지 못했습니다. 수식과 그림을 확인하세요.');
    } finally {
      exporting = false;
      buttonState();
    }
  }
  // Lines wrap differently once a photo takes half the width, the window is
  // resized or the tab is shown, so the source boxes must be fitted again.
  let width = 0;
  new ResizeObserver(() => {
    if (list.clientWidth === width) return;
    width = list.clientWidth;
    for (const row of rows) fit(row.input);
  }).observe(list);
  copy.addEventListener('click', () => exportDocument(false));
  download.addEventListener('click', () => exportDocument(true));
  if (stripsEquation) copy.querySelector('span').textContent = '복사 안내';
  add([]);
  render();
})();
