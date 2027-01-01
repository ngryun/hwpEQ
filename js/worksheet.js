(() => {
  const source = byId('sheet-source');
  const paper = byId('sheet-paper');
  const summary = byId('sheet-summary');
  const type = byId('sheet-mode');
  const copy = byId('sheet-copy');
  const download = byId('sheet-download');
  const print = byId('sheet-print');
  const heading = byId('sheet-heading');
  const title = byId('sheet-title');
  const placeholder = source.placeholder;
  const sources = { mixed: '', latex: '', hwp: '' };
  const graphs = new Map();
  const samples = {
    mixed: [
      '1. 일차방정식 $2x+3=11$의 해를 고르시오. [3점]',
      '① $1$ ② $2$ ③ $3$ ④ $4$ ⑤ $5$',
      '정답: ④',
      '해설: 양변에서 $3$을 빼면 $2x=8$이므로 $x=4$입니다.',
      '',
      '2. 반지름이 $3\\,\\mathrm{cm}$인 원의 넓이를 구하시오. [4점]',
      '[[교사용]]',
      '정답: $9\\pi\\,\\mathrm{cm}^2$',
      '풀이: $S=\\pi r^2=\\pi\\times 3^2=9\\pi$',
      '[[/교사용]]'
    ].join('\n'),
    latex: 'x^2+2x+1=(x+1)^2\n\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}\n\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}',
    hwp: 'x^2+2x+1=(x+1)^2\n{-b +- sqrt{b^2-4ac}} over {2a}\npmatrix{1 & 2 # 3 & 4}'
  };
  let teacher = false;
  let kind = 'mixed';
  let current = null;
  let exporting = false;
  let timer;
  const graphUrls = new Map();
  const math = new Map();

  function buttonState() {
    print.disabled = !current;
    copy.disabled = download.disabled = !current || exporting;
    byId('sheet-clear').disabled = !source.value;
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

  function measure(run) {
    const span = run.text ? document.createElement('span') : renderMath(run.latex);
    if (run.text) span.textContent = run.text;
    span.classList.add('sheet-measure');
    paper.append(span);
    const points = span.getBoundingClientRect().width * 0.75;
    span.remove();
    return points;
  }

  function render() {
    clearTimeout(timer);
    current = null;
    math.clear();
    paper.replaceChildren();
    paper.style.setProperty('--equation-size', formulaSize + 'pt');
    summary.classList.remove('invalid');
    const mixed = kind === 'mixed';
    byId('sheet-metadata').hidden = !(mixed && heading.checked);
    byId('sheet-formula').disabled = !currentEquation();
    byId('student').setAttribute('aria-pressed', String(!teacher));
    byId('teacher').setAttribute('aria-pressed', String(teacher));
    try {
      const { rows, count, notes } = worksheetParser.parse(source.value, {
        mode: kind, teacher, align: byId('align-answers').checked, graphs, measure
      });
      if (mixed && heading.checked) {
        if (byId('sheet-name').checked) rows.unshift([{ text: '       학년       반       번        이름 (                    )' }], []);
        if (title.value.trim()) rows.unshift([{ text: title.value.trim() }], []);
      }
      const fragment = document.createDocumentFragment();
      for (const row of rows) {
        const line = document.createElement('div');
        for (const run of row) {
          if (run.text) line.append(run.text);
          else if (run.png) {
            const img = document.createElement('img');
            if (!graphUrls.has(run)) graphUrls.set(run, URL.createObjectURL(new Blob([run.png], { type: 'image/png' })));
            img.src = graphUrls.get(run);
            img.width = run.width;
            img.height = run.height;
            img.alt = '함수 그래프';
            line.append(img);
          } else line.append(renderMath(run.latex));
        }
        fragment.append(line);
      }
      const edition = mixed ? (teacher ? '교사용' : '학생용') : '수식 모음';
      if (rows.some(row => row.some(run => run.png || run.hwp || run.text.trim()))) {
        paper.append(fragment);
        current = { rows, edition };
        summary.textContent = edition + ' · 수식 ' + count + '개' +
          (notes ? ' · 교사용 ' + notes + '줄 ' + (teacher ? '포함' : '제외') : '') +
          (mixed && !teacher ? ' · 배포 전 정답 유무를 확인하세요.' : '');
      } else {
        summary.textContent = notes ? '교사용 내용을 제외하면 빈 문서입니다.' : '입력하면 수식 개체와 문장이 함께 표시됩니다.';
      }
    } catch (err) {
      summary.textContent = err.message;
      summary.classList.add('invalid');
    }
    buttonState();
  }

  function changeMode(name) {
    sources[kind] = source.value;
    type.value = kind = name;
    source.value = sources[kind];
    const mixed = kind === 'mixed';
    document.querySelectorAll('.sheet-mixed, #sheet-choices, #sheet-note, #sheet-math').forEach(el => el.hidden = !mixed);
    source.placeholder = mixed ? placeholder : samples[kind];
    byId('sheet-input-label').textContent = mixed ? '문항 원문' : '수식 목록';
    byId('sheet-tip').textContent = mixed ? '수식은 $…$로 감싸세요. 정답과 해설은 선택 후 ‘교사용 표시’를 누르세요.' :
      '한 줄에 수식 하나씩 입력하세요. 빈 줄은 문단 사이에 그대로 남습니다.';
    copy.querySelector('span').textContent = stripsEquation ? '복사 안내' : mixed ? '문항 전체 복사' : '수식 전체 복사';
    render();
  }

  function insert(value, start = source.selectionStart, end = source.selectionEnd) {
    source.setRangeText(value, start, end, 'end');
    source.focus();
    render();
  }
  function append(value) {
    const end = source.value.length;
    const separate = kind === 'mixed' ? worksheetParser.sectionBreak(source.value) : '';
    insert((end && !source.value.endsWith('\n') ? '\n' : '') + separate + value, end, end);
    source.scrollTop = source.scrollHeight;
    paper.scrollTop = paper.scrollHeight;
  }
  function showMixed() {
    if (kind !== 'mixed') changeMode('mixed');
    window.teacherDesk.open('sheet');
  }

  window.insertWorksheetText = (text, diagrams = []) => {
    showMixed();
    if (diagrams.length) {
      text = text.replace(/\[\[보기 그림 (\d+)\]\]/g, (token, n) => {
        const diagram = diagrams[n - 1];
        if (!diagram) return token;
        const id = graphs.size + 1;
        graphs.set(id, diagram);
        return '[[그래프 ' + id + ']]';
      });
    }
    append(text);
  };
  window.insertWorksheetGraph = graph => {
    showMixed();
    const id = graphs.size + 1;
    graphs.set(id, graph);
    const pos = source.selectionEnd;
    if (pos === source.value.length) return append('[[그래프 ' + id + ']]\n');
    const prefix = pos && source.value[pos - 1] !== '\n' ? '\n' : '';
    insert(prefix + '[[그래프 ' + id + ']]\n', pos, pos);
  };
  window.worksheet = { render };

  source.addEventListener('input', () => {
    // Invalidate the old document immediately, even during rapid typing.
    current = null;
    buttonState();
    clearTimeout(timer);
    timer = setTimeout(render, 90);
  });
  source.addEventListener('paste', event => {
    if (kind !== 'mixed') return;
    const text = worksheetParser.fromHTML(event.clipboardData.getData('text/html'));
    if (text) {
      event.preventDefault();
      insert(text);
    }
  });
  type.addEventListener('change', () => changeMode(type.value));
  for (const id of ['sheet-name', 'sheet-heading', 'align-answers', 'sheet-title']) {
    byId(id).addEventListener('input', render);
  }
  byId('student').addEventListener('click', () => { teacher = false; render(); });
  byId('teacher').addEventListener('click', () => { teacher = true; render(); });
  byId('sheet-clear').addEventListener('click', () => {
    if (!confirm('현재 입력한 내용' + (kind === 'mixed' ? '과 그래프' : '') + '을 지울까요?')) return;
    if (kind === 'mixed') {
      graphs.clear();
      graphUrls.forEach(url => URL.revokeObjectURL(url));
      graphUrls.clear();
    }
    insert('', 0, source.value.length);
  });
  byId('open-page-photo').addEventListener('click', () => window.pageOcr.open());
  byId('sheet-sample').addEventListener('click', () => append(samples[kind]));
  byId('sheet-formula').addEventListener('click', () => {
    const latex = window.teacherDesk.currentLatex();
    if (kind === 'mixed') insert('$' + latex + '$');
    else append(kind === 'hwp' ? currentEquation() : latex);
  });
  byId('sheet-choices').addEventListener('click', () => {
    const pos = source.selectionStart;
    insert((pos && source.value[pos - 1] !== '\n' ? '\n' : '') + '①     ②     ③     ④     ⑤ ');
  });
  function wrap(before, after) {
    const start = source.selectionStart;
    const text = source.value.slice(start, source.selectionEnd);
    insert(before + text + after);
    source.setSelectionRange(start + before.length, start + before.length + text.length);
  }
  byId('sheet-math').addEventListener('click', () => wrap('$', '$'));
  byId('sheet-note').addEventListener('click', () => {
    const before = source.value.slice(0, source.selectionStart);
    const after = source.value.slice(source.selectionEnd);
    wrap((before && !before.endsWith('\n') ? '\n' : '') + '[[교사용]]\n',
      '\n[[/교사용]]' + (after && !after.startsWith('\n') ? '\n' : ''));
  });

  async function exportDocument(asFile) {
    if (!current || exporting) return;
    if (!asFile && (stripsEquation || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined')) {
      notify('Chrome에서 복사하거나 HWPX로 저장해 한글에서 열어 주세요.');
      return;
    }
    const doc = current;
    const size = formulaSize;
    const filename = (kind === 'mixed' && heading.checked && title.value.trim() || '한글수식')
      .replace(/[\\/:*?"<>|]/g, '_') + '_' + doc.edition + '.hwpx';
    exporting = true;
    buttonState();
    let failed = false;
    try {
      const payload = hwpEquation.createDocument(doc.rows, asFile, size).then(blob => {
        if (current !== doc || size !== formulaSize) throw new Error('Document changed');
        return blob;
      });
      payload.catch(() => { failed = true; });
      if (asFile) downloadBlob(await payload, filename);
      else await navigator.clipboard.write([new ClipboardItem({ 'text/html': payload })]);
      if (current === doc) notify(doc.edition + (asFile ? ' HWPX 파일을 저장합니다.' : '을 복사했습니다. 한글 본문에 붙여넣으세요.'));
    } catch {
      if (current === doc) notify(!asFile && !failed ? '복사가 차단되었습니다. HWPX 저장을 이용하세요.' :
        '한글 문서를 만들지 못했습니다. 수식과 그래프를 확인하세요.');
    } finally {
      exporting = false;
      buttonState();
    }
  }
  print.addEventListener('click', () => window.print());
  window.addEventListener('beforeprint', () => {
    if (!byId('sheet-page').hidden && !current) render();
  });
  copy.addEventListener('click', () => exportDocument(false));
  download.addEventListener('click', () => exportDocument(true));
  changeMode(kind);
})();
