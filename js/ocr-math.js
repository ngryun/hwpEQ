// Split only at top level. Separators inside a fraction, a text block or an
// escaped brace must not move any content into the next cell.
function splitFormulaLevel(text, separator) {
  const fields = [];
  let depth = 0, from = 0;
  for (const match of text.matchAll(/\\[a-zA-Z]+|\\.|[{}&~]/g)) {
    const token = match[0];
    if (token === '{') depth++;
    if (token === '}') depth--;
    if (depth < 0) return null;
    if (depth === 0 && separator.test(token)) {
      fields.push(text.slice(from, match.index).trim());
      from = match.index + token.length;
    }
  }
  if (depth !== 0) return null;
  fields.push(text.slice(from).trim());
  return fields;
}

// Remove a single redundant group around an entire cell, never two adjacent
// groups. Keep [0,1] protected so KaTeX won't read it as a row height.
function unwrapFormulaCell(cell) {
  if (!cell.startsWith('{') || !cell.endsWith('}')) return cell;
  const inner = cell.slice(1, -1).trim();
  return inner && !inner.startsWith('[') && splitFormulaLevel(inner, /^&$/)?.length === 1 ? inner : cell;
}

function formulaTable(latex, layout) {
  const outer = /^\\left(?:\\[{}|]|\\[a-zA-Z]+|[[(|.])\s*(.+)\\right(?:\\[{}|]|\\[a-zA-Z]+|[\])|.])$/.exec(latex);
  const inner = outer ? outer[1] : latex;
  const env = /^\\begin\{(array|[pbBvV]?matrix|cases)\}(.+)\\end\{\1\}$/.exec(inner);
  let body, spec = '', rows;
  if (env) {
    body = env[2];
    // Only an isolated table has a reliable correspondence to the image.
    if (/\\(?:begin|end)\{|\\\\\[[^\]]*(?:pt|em|ex|mm|cm)\]/.test(body)) return null;
    if (env[1] === 'array') {
      const columns = /^\{([lcr]+(?:\|[lcr]+)?)\}/.exec(body);
      if (!columns) return null;
      spec = columns[1];
      if (spec.includes('|')) {
        if (layout?.separator !== spec.indexOf('|')) return null;
        spec = spec.replace('|', '');
      }
      body = body.slice(columns[0].length);
    }
    rows = splitFormulaLevel(body, /^\\\\$/);
    if (rows?.at(-1) === '') rows.pop();
  } else if (outer && layout?.rows === 2 && layout.cols > 1 && !/\\(?:left|right|begin|end)\b/.test(inner)) {
    rows = splitFormulaLevel(inner, /^\\atop$/);
  }
  if (!rows || rows.length < 2) return null;
  const cells = rows.map(row => splitFormulaLevel(row, /^&$/));
  if (cells.some(row => !row || row.some(cell => !cell))) return null;
  return { cells, spec };
}

function repairFormulaTable(latex, layout) {
  const table = formulaTable(latex, layout);
  const unchanged = { latex, mismatch: !!layout };
  if (!table) return unchanged;
  let { cells, spec } = table;
  if (!layout || cells.length !== layout.rows) {
    // Pix2Text sometimes declares a one-column pile before emitting two
    // columns of data. Only adjust simple specs with unambiguous row widths.
    const width = cells[0].length;
    if (!layout && spec && width > 1 && spec.length !== width && cells.every(row => row.length === width)) {
      const align = spec.slice(0, width).padEnd(width, 'c');
      unchanged.latex = latex.replace('\\begin{array}{' + spec + '}', '\\begin{array}{' + align + '}');
    }
    return unchanged;
  }

  cells = cells.map(row => row.map(unwrapFormulaCell));
  const cases = layout.left === '\\{' && layout.right === '.';
  let cols = layout.cols;
  if (cells.some(row => row.length < cols) || (cases && cols === 1)) {
    // Only use explicit spacing as a missing separator if *all* rows agree.
    // A narrow value/condition gap may be invisible in a low-res projection.
    const expanded = cells.map(row => row.length >= Math.max(2, cols) ? row :
      row.flatMap(cell => splitFormulaLevel(cell, /^(?:\\(?:[,;:]|quad|qquad)|~)$/) || [cell]));
    const conditions = cases && cols === 1 && expanded.every(row => row.length === 2 &&
      !/[=<>]/.test(row[0]) && /[=<>]|\\(?:leq?|geq?|neq?|in)(?![A-Za-z])/.test(row[1]));
    if (conditions) cols = 2;
    if (expanded.every(row => row.length === cols && row.every(Boolean))) cells = expanded;
  }
  if (cells.some(row => row.length !== cols)) return unchanged;

  const body = cells.map(row => row.join(' & ')).join('\\\\');
  const wrap = (name, content) => '\\begin{' + name + '}' + content + '\\end{' + name + '}';
  const names = { '(': 'pmatrix', '[': 'bmatrix', '|': 'vmatrix', '\\|': 'Vmatrix', '\\{': 'Bmatrix' };
  if (cases && cols <= 2) {
    latex = wrap('cases', body);
  } else {
    // Use the model's column specification only where neither the center
    // nor an edge could be established from the source pixels.
    const edges = [...layout.align];
    if (latex.startsWith('\\left') && spec.length === cols) {
      for (const i of layout.uncertainColumns || []) edges[i] = spec[i];
    }
    const align = edges.join('');
    const name = !cases && names[layout.left];
    if (layout.separator) {
      const at = layout.separator;
      const columns = align.slice(0, at) + '|' + align.slice(at);
      latex = '\\left' + layout.left + wrap('array', '{' + columns + '}' + body) + '\\right' + layout.right;
    } else if (name && !/[lr]/.test(align)) {
      latex = wrap(name, body);
    } else {
      const content = /[lr]/.test(align) ? wrap('array', '{' + align + '}' + body) : wrap('matrix', body);
      latex = '\\left' + layout.left + content + '\\right' + layout.right;
    }
  }
  return { latex, rows: cells.length, cols, mismatch: false };
}

// A valid LaTeX preview cannot tell whether a column was omitted. Prefer
// results supported by the source geometry, then use the decoder's loss.
function evaluateFormula(result, layout, katex, indices = []) {
  const normalized = cleanFormula(result.latex);
  const table = repairFormulaTable(restoreRootIndices(normalized, indices), layout);
  let valid = false;
  try {
    if (table.latex && convertLatexToHwp(table.latex)) {
      katex?.renderToString(table.latex, { throwOnError: true, displayMode: true, strict: 'ignore' });
      valid = true;
    }
  } catch { /* A second pass may produce a well-formed expression. */ }
  const { loss = 0, worst = 0, tokenCount = 1 } = result;
  return { ...table, valid, loss, worst, tokenCount, retry: !valid || table.mismatch || worst > .5 || loss > 1 };
}

// The decoder sometimes emits a mixture of plain TeX and LaTeX, e.g.
// "\root3\sqrt{x} + \of{y}". Don't invent an index from these fragments.
const OCR_RADICAL = /(?:\\root(?:\{\d+\}|\d+))?\\sqrt(?:\[[^\]]+\])?(?=\{)|\\of(?=\{)/g;
function restoreRootIndices(latex, indices) {
  if (!indices.length || latex.match(OCR_RADICAL)?.length !== indices.length) return latex;
  let index = 0;
  return latex.replace(OCR_RADICAL, token => {
    const digit = indices[index++];
    return digit && !token.includes('[') ? '\\sqrt[' + digit + ']' : token;
  });
}

function preferFormula(first, second) {
  if (!second.valid) return first;
  if (!first.valid) return second;
  if (first.mismatch !== second.mismatch) return first.mismatch ? second : first;
  return second.loss < first.loss ? second : first;
}

async function recognizePreparedFormula(prepared, signal, status, read, katex) {
  if (prepared.pen) {
    try {
      const result = await recognizeHandwriting(prepared, signal, status, read, katex);
      if (result.valid) return result;
    } catch {
      signal.throwIfAborted();
    }
    status('손글씨 정밀 인식을 완료하지 못해 기본 인식으로 다시 읽고 있습니다…');
  }
  const recognize = prepared.photo ? recognizePhotoFormula : recognizeFormulaFrame;
  const result = await recognize(prepared, signal, status, read, katex);
  return prepared.pen ? { ...result, fallback: true } : result;
}

// Keep a natural aspect ratio and the original paper for this model. Its
// token probabilities are not calibrated against the general OCR model.
async function recognizeHandwriting(prepared, signal, status, read, katex) {
  const check = async pixels => {
    const reading = await read(pixels, signal, status);
    signal.throwIfAborted();
    return { ...evaluateFormula(reading, prepared.layout, katex), precise: true, photo: true };
  };
  const first = await check(prepared.pen);
  if (!prepared.cleanedPen || (first.valid && !first.mismatch && first.worst < .3 && !prepared.forcePhoto)) {
    return first;
  }
  status('원본과 보정본에서 헷갈리는 글자를 대조하고 있습니다…');
  let second;
  try {
    const pixels = prepared.cleanedPen();
    if (!pixels) return first;
    second = await check(pixels);
  } catch {
    signal.throwIfAborted();
    return first;
  }
  if (!second.valid || first.latex === second.latex) return first;
  if (!first.valid) return second;
  if (prepared.forcePhoto) {
    // On small crops both inputs are contrast variants of the same ink.
    return second.worst < first.worst ? { ...second, alternative: first } : { ...first, alternative: second };
  }

  // A stray mark at the edge of a photographed line can look like a
  // period in one reading and a colon in another. Keep the complete
  // equation when only the trailing punctuation is in dispute.
  const body = first.latex.replace(/[.:,]$/, '');
  if (body.includes('=') && body === second.latex.replace(/[.:,]$/, '') && !/[.:,\\]$/.test(body)) {
    const shared = evaluateFormula({ latex: body }, prepared.layout, katex);
    if (shared.valid) return { ...shared, photo: true, precise: true,
      alternative: first.latex === body ? second : first };
  }
  // Avoid replacing the original with an uncertain reading of strokes
  // that may have merged or disappeared under illumination correction.
  const preferClean = first.mismatch !== second.mismatch ? first.mismatch :
    second.worst < Math.min(first.worst, Math.LN2) && photoScore(second) < photoScore(first);
  return preferClean ? { ...second, alternative: first } : { ...first, alternative: second };
}

async function recognizeFormulaFrame(prepared, signal, status, read, katex) {
  const result = await read(prepared.pixels, signal, status);
  signal.throwIfAborted();
  const initial = cleanFormula(result.latex);
  const indices = [];
  if (/\\(?:sqrt|of)\{/.test(initial)) {
    const roots = prepared.roots();
    const tokens = initial.match(OCR_RADICAL) || [];
    // Bound extra work for dense expressions. Skip already explicit indices.
    if (roots.length === tokens.length) {
      let remaining = 3;
      for (const [i, area] of roots.entries()) {
        if (!area || tokens[i].includes('[') || !remaining) continue;
        status('근호 위의 작은 숫자를 확인하고 있습니다…');
        try {
          for (const wide of [false, true]) {
            if (!remaining) break;
            remaining--;
            const index = await read(prepared.indexPixels(area, wide), signal, () => {});
            signal.throwIfAborted();
            if (/^[2-9]$/.test(index.latex) && index.loss < .5) {
              indices[i] = index.latex;
              break;
            }
          }
        } catch {
          signal.throwIfAborted();
          break;
        }
      }
      indices.length = roots.length;
    }
  }
  const first = evaluateFormula(result, prepared.layout, katex, indices);
  if (prepared.photo) return { ...first, indices };
  if (!first.retry) return first;
  status('크기를 바꿔 수식을 다시 확인하고 있습니다…');
  try {
    const second = await read(prepared.retry(first.latex), signal, () => {});
    signal.throwIfAborted();
    return preferFormula(first, evaluateFormula(second, prepared.layout, katex, indices));
  } catch (error) {
    if (signal.aborted || !first.valid) throw error;
    return first;
  }
}

// A shorter string can have a lower total loss simply because the model
// skipped part of a faint equation. Compare per-token losses on photos.
function photoScore(choice) {
  // Agreement helps when readings are close, but two resizes of the same
  // cleaned frame should not overrule a much clearer original.
  const loss = choice.loss / Math.max(choice.tokenCount, 1);
  // On a steep baseline even a confident raw reading can mistake a tilted
  // digit or assign it to another line. Give the leveled frame more weight.
  return loss * (choice.tilted ? 2 : 1) / (choice.votes || 1);
}

function choosePhotoFormula(candidates) {
  const valid = candidates.filter(c => c.valid);
  if (!valid.length) return { valid: false };
  const key = c => c.latex.replace(/\\[!,;:]/g, '');
  const groups = new Map();
  for (const choice of valid) {
    const name = key(choice);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(choice);
  }
  const choices = [...groups.values()].map(group => ({
    ...group.reduce((a,b) => photoScore(a) <= photoScore(b) ? a : b),
    votes: group.length, photo: true
  }));
  // A raw tilted image can confidently repeat the same digit error across
  // the whole line. Trust a consistent, valid reading at two leveled sizes.
  const confirmed = c => c.votes > 1 && !c.retry && candidates.some(candidate => candidate.tilted);
  choices.sort((a,b) => Number(a.mismatch) - Number(b.mismatch) ||
    Number(confirmed(b)) - Number(confirmed(a)) || photoScore(a) - photoScore(b));
  const [best, alternative] = choices;
  return { ...best, alternative };
}

// Only retry a bracketed stack if the source pixels support an extra column.
// Require the second reading to agree on the brackets, row count and values.
function photoMatrix(latex) {
  const prefix = /^(?:\\begin\{([pbv])matrix\}|\\left([(\[|]))/.exec(latex);
  if (!prefix) return null;
  const left = prefix[2] || { p: '(', b: '[', v: '|' }[prefix[1]];
  const right = { '(': ')', '[': ']', '|': '|' }[left];
  const table = formulaTable(latex);
  if (!table || (prefix[2] && !latex.endsWith('\\right' + right))) return null;
  return { cells: table.cells.map(row => row.map(unwrapFormulaCell)), left, right };
}

function samePhotoColumn(stack, expanded) {
  if (expanded?.left !== stack.left || expanded.cells.length !== stack.cells.length ||
      expanded.cells.some(row => row.length !== 2)) return false;
  // The narrow version may have dropped an entire column, or joined
  // both columns with a repeated subtraction sign.
  const same = match => expanded.cells.every((row, i) => match(stack.cells[i][0], row));
  return same((value, [a]) => value === a) || same((value, [,b]) => value === b) ||
    same((value, [a,b]) => value === a + b || value === a + '-' + b);
}

async function recognizePhotoFormula(prepared, signal, status, read, katex) {
  const first = await recognizeFormulaFrame(prepared, signal, status, read, katex);
  const candidates = [first];
  const stack = photoMatrix(first.latex);
  const separated = stack?.cells.every(row => row.length === 1) && prepared.separatedColumns(stack.cells.length);
  if (separated) {
    status('행렬의 열 간격과 부호를 확인하고 있습니다…');
    try {
      const reading = await read(separated, signal, () => {});
      signal.throwIfAborted();
      if (samePhotoColumn(stack, photoMatrix(cleanFormula(reading.latex)))) {
        const layout = { rows: stack.cells.length, cols: 2, align: 'cc', left: stack.left, right: stack.right };
        const second = evaluateFormula(reading, layout, katex);
        if (!second.retry) return choosePhotoFormula([second, { ...first, mismatch: true }]);
      }
    } catch {
      signal.throwIfAborted();
    }
  }
  if (first.retry || prepared.forcePhoto || first.worst > .25) {
    status('원본과 보정 사진의 수식을 비교하고 있습니다…');
    const compare = async (pixels, layout, indices, tilted = false) => {
      const result = await read(pixels, signal, () => {});
      signal.throwIfAborted();
      candidates.push({ ...evaluateFormula(result, layout, katex, indices), tilted });
    };
    try {
      const original = prepared.original();
      await compare(original.pixels, original.layout, [], Math.abs(prepared.angle) >= 6);
    } catch {
      // A dark original may have no usable bounds until illumination correction.
      signal.throwIfAborted();
    }
    if (prepared.forcePhoto || !first.valid || (first.retry && candidates[1]?.latex !== first.latex)) {
      try {
        const pixels = prepared.forcePhoto ? prepared.handwriting() : prepared.retry(first.latex);
        await compare(pixels, prepared.layout, first.indices);
      } catch (error) {
        if (signal.aborted || !candidates.some(c => c.valid)) throw error;
      }
    }
  }
  return choosePhotoFormula(candidates);
}
