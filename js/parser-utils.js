// ═══════════════════════════════════════════════════════════
// Parser Utility Functions (shared by both parsers)
// ═══════════════════════════════════════════════════════════
function parseTokenSlice(ParserClass, tokens) {
  const filtered = tokens.filter(t => t.type !== TokenType.EOF);
  if (filtered.length === 0) return { type: "Literal", value: "" };
  return new ParserClass([...filtered, { type: TokenType.EOF, value: "" }]).parse();
}

// H^{+} and Fe^{3+} end with a sign, not an operator expecting another
// operand. Leave the closer to its group. An unbraced HWP script is a
// separate token slice, so it may end at EOF instead.
function parseAdditiveSign(parser, left = null) {
  const operator = parser.next().value;
  const next = parser.peek();
  if (next.type === TokenType.EOF ||
      (next.type === TokenType.SYMBOL && !next.escaped && ["}", ")", "]", "#", "\\\\", "&"].includes(next.value)) ||
      parser.matchKeyword("right") || parser.matchKeyword("RIGHT")) {
    const sign = { type: "Literal", value: operator };
    if (!left) return sign;
    if (operator.length === 1 && left.type === "Literal" && /^\d+$/.test(left.value)) {
      return { type: "Literal", value: left.value + operator };
    }
    return { type: "BinaryOp", operator: "", left, right: sign };
  }
  if (left) return { type: "BinaryOp", operator, left, right: parser.parseTerm() };
  return { type: "UnaryOp", operator, child: parser.parseFactor() };
}

// A raw | may also be a separator, as in P(A|B). Only pair bars in the same group.
function findClosingBar(tokens, start) {
  let depth = 0;
  for (let i = start + 1; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === TokenType.KEYWORD && ["LEFT", "RIGHT", "left", "right"].includes(token.value)) {
      i++; // A sized delimiter belongs to its own LEFT/RIGHT pair.
      continue;
    }
    if (token.type !== TokenType.SYMBOL || token.escaped) continue;
    if (token.value === "|" && depth === 0) return i;
    if (["(", "[", "{"].includes(token.value)) depth++;
    if ([")", "]", "}"].includes(token.value)) {
      if (depth === 0) break;
      depth--;
    }
    if (depth === 0 && ["&", "#", "\\\\"].includes(token.value)) break;
  }
  return -1;
}

function parseVerticalBar(parser) {
  const end = findClosingBar(parser.tokens, parser.pos);
  parser.next();
  if (end < 0) return { type: "Literal", value: "|" };
  const content = parseTokenSlice(parser.constructor, parser.tokens.slice(parser.pos, end));
  parser.pos = end + 1;
  return { type: "Bracket", leftDelim: "|", rightDelim: "|", content };
}

// Grouping and alignment marks with no visible meaning when they appear unmatched at the top level.
function isStructuralStrayToken(token) {
  if (token.type === TokenType.SYMBOL) return !token.escaped && (token.value === "}" || token.value === "&");
  return token.type === TokenType.KEYWORD && (token.value === "RIGHT" || token.value === "right");
}

// Parses the whole token stream. When the expression grammar stops early (e.g. at an unmatched
// closing bracket), keeps reading the rest instead of silently dropping it.
function parseCompleteExpression(parser) {
  let node = null;
  while (parser.peek().type !== TokenType.EOF) {
    if (isStructuralStrayToken(parser.peek())) {
      parser.next();
      continue;
    }
    const start = parser.pos;
    const part = parser.parseExpression();
    if (parser.pos === start) parser.next();
    node = node ? { type: "BinaryOp", operator: "", left: node, right: part } : part;
  }
  return node || { type: "Literal", value: "" };
}

function transposeHwpMatrixColumns(columns) {
  const rowCount = columns.reduce((max, column) => Math.max(max, column.entries.length), 0);
  const rows = [];
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
    rows.push(columns.map(column => column.entries[rowIndex] || { type: "Literal", value: "" }));
  }
  return {
    rows,
    columnAlignSpec: columns.map(column => column.align).join("")
  };
}

function matrixDelimitersToLatex(envName) {
  if (envName === "pmatrix") return { left: "\\left(", right: "\\right)" };
  if (envName === "bmatrix") return { left: "\\left[", right: "\\right]" };
  if (envName === "dmatrix") return { left: "\\left|", right: "\\right|" };
  return { left: "", right: "" };
}

function bracketDelimitersToHwpMatrixEnv(leftDelim, rightDelim) {
  if ((leftDelim === "\\left(" || leftDelim === "(") && (rightDelim === "\\right)" || rightDelim === ")")) return "pmatrix";
  if ((leftDelim === "\\left[" || leftDelim === "[") && (rightDelim === "\\right]" || rightDelim === "]")) return "bmatrix";
  if ((leftDelim === "\\left|" || leftDelim === "|") && (rightDelim === "\\right|" || rightDelim === "|")) return "dmatrix";
  return null; // Other delimiters must stay around the array, e.g. \left\{ ... \right.
}

function renderLatexEnvRows(rows) {
  return rows.map(row => row.map(cell => toLatex(cell)).join(" & ")).join(" \\\\ ");
}

function formatHwpMatrixColumnMode(envName, rows, alignSpec) {
  const columnCount = Math.max(
    alignSpec ? alignSpec.length : 0,
    rows.reduce((max, row) => Math.max(max, row.length), 0)
  );
  const normalizedAlign = (alignSpec || "").padEnd(columnCount, "c");
  const columns = [];

  for (let columnIndex = 0; columnIndex < columnCount; columnIndex++) {
    const keyword = alignToHwpColumnKeyword(normalizedAlign[columnIndex] || "c");
    const entries = [];
    for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
      const value = toHwpEqn(rows[rowIndex][columnIndex] || { type: "Literal", value: "" });
      // Hancom places adjacent lcol/col/rcol blocks flush together. The space
      // must go inside each cell: a separator between blocks drops columns.
      entries.push(columnIndex && value ? "~ " + value : value);
    }
    columns.push(`${keyword}{${entries.join(" # ")}}`);
  }

  return `${envName}{${columns.join(" ")}}`;
}

// Reads the name and closing brace after \begin or \end, including the optional star.
function latexEnvironmentAt(tokens, start) {
  const open = tokens[start];
  const name = tokens[start + 1];
  if (!open || open.type !== TokenType.SYMBOL || open.value !== "{" || open.escaped) return null;
  if (!name || (name.type !== TokenType.IDENT && name.type !== TokenType.KEYWORD)) return null;
  const star = tokens[start + 2]?.value === "*";
  const close = start + (star ? 3 : 2);
  if (tokens[close]?.value !== "}" || tokens[close].escaped) return null;
  return { name: name.value + (star ? "*" : ""), end: close + 1 };
}

// A cell boundary belongs to this table only outside groups and nested environments.
// Visible delimiters such as |x| and [0,1) do not open groups.
function parseTableRows(tokens, start, ParserClass, { envName, columnIndex = null } = {}) {
  const rows = [];
  let row = [];
  let cellStart = start;
  let depth = 0;
  const nested = [];
  const latex = ParserClass === LatexParser;
  let i = start;

  function finishCell() {
    // LaTeX arrays have their own intercolumn gap. Remove just the generated
    // "~ " prefix, preserving extra spacing and the contents of the first column.
    if (columnIndex > 0 && cellStart + 1 < i && tokens[cellStart].value === "~" && tokens[cellStart + 1].spaceBefore) {
      cellStart++;
    }
    row.push(parseTokenSlice(ParserClass, tokens.slice(cellStart, i)));
    cellStart = i + 1;
  }

  function finishRow() {
    finishCell();
    rows.push(row);
    row = [];
  }

  function finish(end) {
    if (cellStart < i || row.length || !rows.length) finishRow();
    return { rows, end };
  }

  for (; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === TokenType.EOF) break;
    if (token.type === TokenType.KEYWORD) {
      // LEFT { ... RIGHT . uses the brace as a visible delimiter.
      if (!latex && (token.value === "LEFT" || token.value === "RIGHT") && tokens[i + 1] && hwpSizedDelimiter(tokens[i + 1])) {
        i++;
      }
      if (latex && depth === 0 && (token.value === "begin" || token.value === "end")) {
        const env = latexEnvironmentAt(tokens, i + 1);
        if (!env) continue;
        if (token.value === "begin") nested.push(env.name);
        else if (nested.length && nested[nested.length - 1] === env.name) nested.pop();
        else if (!nested.length && env.name === envName) return finish(env.end);
        i = env.end - 1;
      }
      continue;
    }
    if (token.type !== TokenType.SYMBOL || token.escaped) continue;
    if (token.value === "{") depth++;
    else if (token.value === "}") {
      if (depth > 0) depth--;
      else if (!latex) return finish(i + 1);
    } else if (depth === 0 && !nested.length) {
      if (token.value === "\\\\" || (!latex && token.value === "#")) finishRow();
      else if (columnIndex === null && token.value === "&") finishCell();
    }
  }
  // During live input the closing brace or \end may not have been typed yet.
  return finish(i);
}
