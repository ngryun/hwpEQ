// Recognized exam text and pasted AI answers share one document model: rows of
// text, equation and picture runs. Everything in the source is converted as written.
const worksheetParser = (() => {
  const openings = { '$': '$', '$$': '$$', '\\(': '\\)', '\\[': '\\]' };

  // Reject unmatched delimiters instead of exporting a truncated equation.
  function formula(source) {
    const code = source.trim();
    if (!code) throw new Error('수식 구분 기호 안에 수식을 입력하세요.');
    const latex = normalizeLatexInput(code);
    const hwp = convertLatexToHwp(latex);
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

  function parse(source, { align = true, measure, graphs = new Map() } = {}) {
    const text = source.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ')
      .replace(/^`{3}(?:latex|tex|math)[ \t]*\n([\s\S]*?)^`{3}[ \t]*$/gim,
        (_, contents) => /^(?:\$|\\[([])/.test(contents.trim()) ? contents.trim() : '\\[\n' + contents.trim() + '\n\\]')
      .replace(/^`{3}(?:markdown|text)?[ \t]*$/gim, '')
      // Markdown headings and bold markers in AI answers are not part of the question.
      .replace(/^[ \t]*#{1,6}[ \t]+/gm, '').replace(/\*\*([^*\n]+)\*\*/g, '$1');
    let rows = splitMixed(text.replace(/^\n+|\n+$/g, '')).map(row => {
      const token = row.length === 1 && /^\s*\[\[그래프 (\d+)\]\]\s*$/.exec(row[0].text || '');
      if (token) {
        const graph = graphs.get(Number(token[1]));
        if (!graph) throw new Error('그림을 다시 넣거나 ' + token[0] + ' 표시를 지워 주세요.');
        return [graph];
      }
      if (row.some(r => r.text?.includes('[[그래프 '))) throw new Error('그래프 표시는 별도의 줄에 넣어 주세요.');
      return row;
    });
    if (align) rows = choices(rows, measure || (r => (r.text || r.latex).length * 8));
    return { rows, count: rows.flat().filter(r => r.hwp).length };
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
  return { parse, fromHTML };
})();
