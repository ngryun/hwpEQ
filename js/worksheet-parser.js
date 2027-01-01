// Mixed text, AI answers and one-formula-per-line input share the same document
// model. Only the selected edition is passed to the renderer or rhwp.
const worksheetParser = (() => {
  const teacherStart = /^\s*\[\[교사용\]\]\s*$/;
  const teacherEnd = /^\s*\[\[\/교사용\]\]\s*$/;
  const question = /^\s*(?:문제\s*\d+|\[\d+\s*번?\]|\(\d+\)|\d{1,3}[.)](?!\d)|\d+번[.)\s])/;
  const answer = /(?:^|\s)(?:\[\s*(?:정답|해설|풀이|모범\s*답안|답)(?:\s*(?:및|과|과정|·|\/)\s*(?:해설|풀이)?)?\s*\]|(?:정답|해설|풀이|모범\s*답안|답)\s*[:：)]|정답(?:은)?\s*(?=[①-⑤$0-9\\]))/;
  const heading = /^\s*(?:[-•]\s*)?(?:정답|풀이|해설)(?:\s|$|은\s|는\s)/;
  const instruction = /(?:쓰시오|구하시오|고르시오|설명하시오|나타내시오|보이시오|서술하시오|적으세요|쓰세요|제시하시오)[.。]?\s*$/;
  const openings = { '$': '$', '$$': '$$', '\\(': '\\)', '\\[': '\\]' };

  function selectEdition(lines, teacher) {
    const visible = [];
    let marked = false, implicit = false, answerKey = false, notes = 0, lastQuestion = 0;
    for (const [index, original] of lines.entries()) {
      const line = original.replace(/^\s*#{1,6}\s+/, '').replace(/\*\*([^*\n]+)\*\*/g, '$1');
      if (/^\s*\[\[본문\]\]\s*$/.test(line)) {
        if (marked) throw new Error('교사용 범위를 [[/교사용]]으로 닫은 뒤 본문을 시작하세요.');
        implicit = answerKey = false;
        lastQuestion = 0;
        continue;
      }
      if (teacherStart.test(line) || teacherEnd.test(line)) {
        if (marked === teacherStart.test(line)) throw new Error((index + 1) + '행의 교사용 표시가 짝이 맞지 않습니다.');
        marked = !marked;
        implicit = answerKey = false;
        continue;
      }
      if (/\[\[\/?교사용/.test(line)) throw new Error('교사용 시작과 끝 표시는 별도의 줄에 넣어 주세요.');
      const number = !marked && question.exec(line);
      if (number) {
        const n = Number(number[0].match(/\d+/)[0]);
        // Numbered solutions after a key heading must never become questions.
        if (implicit && (!lastQuestion || n <= lastQuestion)) answerKey = true;
        if (!answerKey || /^\s*문제/.test(line)) implicit = answerKey = false;
        if (!implicit) lastQuestion = n;
      }
      const match = !marked && !implicit && (answer.exec(line) || (!instruction.test(line) && heading.exec(line)));
      if (match) {
        implicit = true;
        if (/^\s*\[?정답\s*(?:및|과|·|\/)\s*(?:해설|풀이)/.test(line)) answerKey = true;
      }
      if (marked || implicit) {
        if (line.trim()) notes++;
        if (!teacher) {
          if (!marked && !line.trim()) visible.push('');
          if (match && match.index > 0) {
            const prompt = line.slice(0, match.index).trimEnd();
            if (prompt && !/^\s*[-•]$/.test(prompt)) visible.push(prompt);
          }
          continue;
        }
      }
      visible.push(line);
    }
    if (marked) throw new Error('교사용 내용 뒤에 [[/교사용]]을 넣어 주세요.');
    return { text: visible.join('\n'), notes, implicit };
  }

  // A new photo or library entry can restart numbering at 1. Never merge
  // that new section into the preceding automatically detected answer key.
  function sectionBreak(source) {
    try {
      return selectEdition(source.split('\n'), false).implicit ? '[[본문]]\n' : '';
    } catch {
      // Leave incomplete teacher blocks intact and let parse report the error.
      return '';
    }
  }

  // Reject unmatched delimiters instead of exporting a truncated equation.
  function formula(source, rawHwp = false) {
    const code = source.trim();
    if (!code) throw new Error('수식 구분 기호 안에 수식을 입력하세요.');
    const latex = rawHwp ? convertHwpToLatex(code) : normalizeLatexInput(code);
    const hwp = rawHwp ? code : convertLatexToHwp(latex);
    if (!latex || !hwp) throw new Error('수식의 괄호와 명령을 확인하세요.');
    return { latex, hwp };
  }

  function splitMixed(text) {
    const rows = [[]];
    let plain = '';
    const flush = () => {
      if (plain) rows.at(-1).push({ text: plain });
      plain = '';
    };
    for (let i = 0; i < text.length;) {
      if (text[i] === '\n') {
        flush();
        rows.push([]);
        i++;
        continue;
      }
      if (text.startsWith('\\$', i)) {
        plain += '$';
        i += 2;
        continue;
      }
      const token = text.slice(i, i + 2);
      let open = openings[token] ? token : text[i] === '$' ? '$' : '';
      let close = openings[open];
      const env = token === '\\b' && /^\\begin\{(equation\*?|aligned|cases|array|[bpBvV]?matrix\*?)\}/.exec(text.slice(i));
      if (env) {
        open = env[0];
        close = '\\end{' + env[1] + '}';
      }
      if (!open) {
        if (token === '\\)' || token === '\\]') throw new Error('수식 시작 표시를 확인하세요.');
        plain += text[i++];
        continue;
      }
      let j = i + open.length;
      while (j < text.length && !text.startsWith(close, j)) {
        if (open === '$' && text[j] === '\n') break;
        j += text[j] === '\\' ? 2 : 1;
      }
      if (!text.startsWith(close, j)) throw new Error('수식을 닫는 ' + close + ' 표시가 필요합니다.');
      flush();
      const source = env ? text.slice(i, j + close.length) : text.slice(i + open.length, j);
      rows.at(-1).push(formula(source));
      i = j + close.length;
    }
    flush();
    return rows;
  }

  function choices(rows, measure) {
    // Accept a single row of ①…⑤ or consecutive options on separate lines.
    // Never split inside math. Use a conservative 390 pt printable width.
    const output = [];
    let group = [];
    function emit() {
      if (!group.length) return;
      const widths = group.map(option => option.reduce((total, run) => total + measure(run), 0));
      const widest = Math.max(...widths);
      const columns = Math.max(1, Math.min(group.length, Math.floor(390 / (widest + 14))));
      for (let i = 0; i < group.length; i += columns) {
        const result = [];
        for (let j = i; j < Math.min(group.length, i + columns); j++) {
          if (j !== i) {
            const gap = Math.max(1, Math.floor((390 / columns - widths[j - 1]) / 10));
            result.push({ text: '　'.repeat(gap) });
          }
          result.push(...group[j]);
        }
        output.push(result);
      }
      group = [];
    }
    for (const row of rows) {
      if (!/^\s*[①-⑤]/.test(row[0]?.text || '')) {
        emit();
        output.push(row);
        continue;
      }
      for (const [index, run] of row.entries()) {
        if (!run.text) {
          group.at(-1).push(run);
          continue;
        }
        const parts = run.text.split(/(?=[①-⑤])/);
        for (const [pos, part] of parts.entries()) {
          if (/^[①-⑤]/.test(part)) {
            if (part[0] === '①') emit();
            group.push([]);
          }
          if (!group.length) continue;
          const text = index < row.length - 1 && pos === parts.length - 1 ? part : part.trimEnd();
          if (text) group.at(-1).push({ text: /^[①-⑤]$/.test(text) ? text + ' ' : text });
        }
      }
    }
    emit();
    return output;
  }

  function parse(source, { mode = 'mixed', teacher = false, align = true, measure, graphs = new Map() } = {}) {
    let text = source.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
    let rows, notes = 0;
    if (mode !== 'mixed') {
      rows = text.split('\n').map(line => line.trim() ? [formula(line, mode === 'hwp')] : []);
    } else {
      text = text.replace(/^`{3}(?:latex|tex|math)[ \t]*\n([\s\S]*?)^`{3}[ \t]*$/gim,
        (_, contents) => /^(?:\$|\\[([])/.test(contents.trim()) ? contents.trim() : '\\[\n' + contents.trim() + '\n\\]')
        .replace(/^`{3}(?:markdown|text)?[ \t]*$/gim, '');
      ({ text, notes } = selectEdition(text.split('\n'), teacher));
      rows = splitMixed(text.replace(/^\n+|\n+$/g, '')).map(row => {
        const token = row.length === 1 && /^\s*\[\[그래프 (\d+)\]\]\s*$/.exec(row[0].text || '');
        if (token) {
          const graph = graphs.get(Number(token[1]));
          if (!graph) throw new Error('그래프를 다시 삽입하거나 ' + token[0] + ' 표시를 지워 주세요.');
          return [graph];
        }
        if (row.some(r => r.text?.includes('[[그래프 '))) throw new Error('그래프 표시는 별도의 줄에 넣어 주세요.');
        return row;
      });
      if (align) rows = choices(rows, measure || (r => (r.text || r.latex).length * 8));
    }
    return { rows, notes, count: rows.flat().filter(r => r.hwp).length };
  }

  // Extract source math from rich copies without inserting pasted HTML into the page.
  function fromHTML(html) {
    if (!html || !/annotation|data-math|data-latex|data-tex|math\/tex|<math\b/i.test(html)) return '';
    const template = document.createElement('template');
    template.innerHTML = html;
    let text = '', found = false;
    const endLine = () => { if (text && !text.endsWith('\n')) text += '\n'; };
    function walk(node) {
      if (node.nodeType === 3) {
        text += node.data.replace(/[\n\r\t]+/g, ' ');
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.localName;
      const formula = node.matches('.katex, math, mjx-container') &&
        node.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
      const source = formula || node.getAttribute('data-math') || node.getAttribute('data-latex') ||
        node.getAttribute('data-tex') || (tag === 'script' && node.type.startsWith('math/tex') && node.textContent) ||
        (tag === 'math' && node.getAttribute('alttext'));
      if (source && source.trim()) {
        text += '\\(' + normalizeLatexInput(source) + '\\)';
        found = true;
        return;
      }
      if (node.matches('style, script, noscript, button, svg, [aria-hidden="true"]')) return;
      if (tag === 'br') { text += '\n'; return; }
      const block = /^(p|div|h[1-6]|li|tr|section|pre)$/.test(tag);
      if (block && !(tag === 'p' && node.parentElement?.localName === 'li')) endLine();
      if (tag === 'li') {
        const parent = node.parentElement;
        text += parent.localName === 'ol' ? (parent.start + [...parent.children].indexOf(node)) + '. ' : '• ';
      }
      for (const child of node.childNodes) walk(child);
      if (block) endLine();
    }
    for (const child of template.content.childNodes) walk(child);
    return found ? text.trim() : '';
  }
  return { parse, fromHTML, sectionBreak };
})();
