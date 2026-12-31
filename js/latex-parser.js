// ═══════════════════════════════════════════════════════════
// LaTeX Parser (recursive descent)
// ═══════════════════════════════════════════════════════════
class LatexParser {
  constructor(tokens) {
    this.tokens = tokens.filter(t => t.type !== TokenType.SPACE && t.type !== TokenType.UNKNOWN);
    this.pos = 0;
  }
  peek() { return this.tokens[this.pos] || { type: TokenType.EOF, value: "" }; }
  next() { const t = this.peek(); if (t.type !== TokenType.EOF) this.pos++; return t; }
  matchSymbol(v, includeEscaped = false) {
    const t = this.peek();
    return t.type === TokenType.SYMBOL && t.value === v && (includeEscaped || !t.escaped);
  }
  matchKeyword(v) { const t = this.peek(); return t.type === TokenType.KEYWORD && t.value === v; }

  parse() { return parseCompleteExpression(this); }
  parseExpression() { return this.parseLineBreak(); }

  parseLineBreak() {
    let node = this.parseRelation();
    while (this.peek().type === TokenType.SYMBOL && this.peek().value === "\\\\") {
      this.next();
      node = { type: "BinaryOp", operator: "#", left: node, right: this.parseRelation() };
    }
    return node;
  }

  canStartFactor() {
    const t = this.peek();
    if (t.type === TokenType.NUMBER) return true;
    if (t.type === TokenType.IDENT) return !RELATION_OPERATORS.has(normalizeLatexOperator(t.value));
    if (t.type === TokenType.TEXT) return true;
    if (t.type === TokenType.KEYWORD) {
      const kw = t.value;
      if (RELATION_OPERATORS.has(normalizeLatexOperator(kw))) return false;
      if (this.startsAnnotatedOperator()) return false;
      return !["times","right","end","over","atop","choose"].includes(kw);
    }
    if (t.type === TokenType.SYMBOL) {
      if (t.escaped) return true;
      if (isOpenDelimiter(t.value)) return true;
      return !["+", "-", "/", "^", "_", "=", "<", ">", "&", "#", "\\\\"].includes(t.value) && !isCloseDelimiter(t.value);
    }
    return false;
  }

  tryParseCompoundSymbolOperator() {
    const t1 = this.peek();
    const t2 = this.tokens[this.pos + 1];
    const t3 = this.tokens[this.pos + 2];
    if (t1.type !== TokenType.SYMBOL) return null;
    const v1 = t1.value;
    const v2 = t2 && t2.type === TokenType.SYMBOL ? t2.value : "";
    const v3 = t3 && t3.type === TokenType.SYMBOL ? t3.value : "";
    if (v1 === "<" && v2 === "-" && v3 === ">") { this.pos += 3; return "<->"; }
    if (v1 === "-" && v2 === ">") { this.pos += 2; return "->"; }
    if (v1 === "<" && v2 === "=") { this.pos += 2; return "<="; }
    if (v1 === ">" && v2 === "=") { this.pos += 2; return ">="; }
    if (v1 === "<" && v2 === ">") { this.pos += 2; return "<>"; }
    if (v1 === "=" && v2 === ">") { this.pos += 2; return "=>"; }
    if (["=", "<", ">"].includes(v1)) { this.pos += 1; return v1; }
    return null;
  }

  tryParseInfixRelationOperator() {
    const start = this.pos;
    const op = this.tryParseCompoundSymbolOperator();
    if (op) return op;
    this.pos = start;
    const t = this.peek();
    if (t.type === TokenType.IDENT || t.type === TokenType.KEYWORD) {
      const normalized = normalizeLatexOperator(t.value);
      if (RELATION_OPERATORS.has(normalized)) {
        this.next();
        return normalized;
      }
    }
    return null;
  }

  // \overset, \underset, \stackrel, or an extensible arrow such as \xrightarrow.
  startsAnnotatedOperator() {
    const t = this.peek();
    if (t.type !== TokenType.KEYWORD) return false;
    return ["overset", "underset", "stackrel"].includes(t.value) || lookupOwn(LATEX_EXTENSIBLE_ARROWS, t.value) !== undefined;
  }

  tryParseAnnotatedRelationOperator() {
    if (!this.startsAnnotatedOperator()) return null;
    const start = this.pos;
    const op = this.parseAnnotatedOperator();
    if (op && RELATION_OPERATORS.has(op.arrow)) return op;
    this.pos = start;
    return null;
  }

  parseAnnotatedOperator() {
    const extensibleArrow = this.peek().type === TokenType.KEYWORD ? lookupOwn(LATEX_EXTENSIBLE_ARROWS, this.peek().value) : undefined;
    if (extensibleArrow) {
      // \xrightarrow[below]{above}
      this.next();
      let below = null;
      if (this.matchSymbol("[")) {
        this.next();
        if (!this.matchSymbol("]")) below = this.parseExpression();
        if (this.matchSymbol("]")) this.next();
      }
      const above = this.matchSymbol("{") ? this.parseGroupExpression() : null;
      return { arrow: extensibleArrow, above, below };
    }
    if (this.matchKeyword("overset") || this.matchKeyword("underset") || this.matchKeyword("stackrel")) {
      const kind = this.next().value === "underset" ? "underset" : "overset";
      const annotation = this.parseGroupExpression();
      let base = null;
      if (this.matchSymbol("{")) {
        this.next();
        base = this.parseAnnotatedOperator() || this.parseRelationOperatorAtom();
        if (this.matchSymbol("}")) this.next();
      } else {
        base = this.parseAnnotatedOperator() || this.parseRelationOperatorAtom();
      }
      if (!base) return null;
      return {
        arrow: base.arrow,
        above: kind === "overset" ? annotation : base.above,
        below: kind === "underset" ? annotation : base.below
      };
    }
    return this.parseRelationOperatorAtom();
  }

  parseRelationOperatorAtom() {
    const start = this.pos;
    const op = this.tryParseCompoundSymbolOperator();
    if (op) return { arrow: op, above: null, below: null };
    this.pos = start;
    const t = this.peek();
    if (t.type === TokenType.IDENT || t.type === TokenType.KEYWORD) {
      const normalized = normalizeLatexOperator(t.value);
      if (RELATION_OPERATORS.has(normalized)) {
        this.next();
        return { arrow: normalized, above: null, below: null };
      }
    }
    return null;
  }

  parseRelation() {
    // An annotated relation may open the expression (\xrightarrow{f} B); its left side is then empty.
    const leadingRelation = this.startsAnnotatedOperator() && this.tryParseAnnotatedRelationOperator();
    let node = leadingRelation
      ? { type: "Relation", left: { type: "Literal", value: "" }, ...leadingRelation, right: this.parseAdditive() }
      : this.parseAdditive();
    while (true) {
      const annotated = this.tryParseAnnotatedRelationOperator();
      if (annotated) {
        node = {
          type: "Relation",
          left: node,
          arrow: annotated.arrow,
          above: annotated.above,
          below: annotated.below,
          right: this.parseAdditive()
        };
        continue;
      }
      const op = this.tryParseInfixRelationOperator();
      if (!op) break;
      const right = this.parseAdditive();
      node = { type: "BinaryOp", operator: op, left: node, right };
    }
    return node;
  }

  parseAdditive() {
    let node = this.parseTerm();
    while (true) {
      const t = this.peek();
      if (t.type === TokenType.SYMBOL && (t.value === "+" || t.value === "-")) {
        const next = this.tokens[this.pos + 1];
        if (t.value === "-" && next && next.type === TokenType.SYMBOL && next.value === ">") break;
        this.next();
        node = { type: "BinaryOp", operator: t.value, left: node, right: this.parseTerm() };
      } else {
        break;
      }
    }
    return node;
  }

  parseTerm() {
    let node = this.parseFactor();
    while (true) {
      const t = this.peek();
      if (t.type === TokenType.KEYWORD) {
        if (t.value === "times") {
          this.next();
          node = { type: "BinaryOp", operator: "times", left: node, right: this.parseFactor() };
          continue;
        }
        if (t.value === "over" || t.value === "atop") {
          this.next();
          node = { type: "Fraction", numerator: node, denominator: this.parseFactor(), withBar: t.value === "over" };
          continue;
        }
        if (t.value === "choose") {
          this.next();
          node = { type: "Choose", total: node, choose: this.parseFactor() };
          continue;
        }
      }
      if (t.type === TokenType.SYMBOL && t.value === "/") {
        this.next();
        node = { type: "BinaryOp", operator: "/", left: node, right: this.parseFactor() };
        continue;
      }
      if (this.canStartFactor()) {
        node = { type: "BinaryOp", operator: "", left: node, right: this.parseFactor() };
        continue;
      }
      break;
    }
    return node;
  }

  parseFactor() {
    return this.maybeParseSubSup(this.parseAtom());
  }

  parseAtom() {
    const fc = this.tryParseFunctionCall();
    if (fc) return fc;
    const t = this.peek();
    if (t.type === TokenType.SYMBOL && t.value === "+") {
      this.next();
      return { type: "UnaryOp", operator: "+", child: this.parseFactor() };
    }
    if (t.type === TokenType.SYMBOL && t.value === "-") {
      this.next();
      return { type: "UnaryOp", operator: "-", child: this.parseFactor() };
    }
    if (t.type === TokenType.NUMBER) { this.next(); return { type: "Literal", value: t.value }; }
    if (t.type === TokenType.IDENT) {
      this.next();
      return makeLatexNameNode(t.value);
    }
    if (t.type === TokenType.TEXT) {
      this.next();
      return { type: "Text", value: t.value };
    }
    if (t.type === TokenType.KEYWORD) {
      this.next();
      const kw = t.value;
      if (kw === "left") return this.parseLeftRightBracket();
      if (kw === "begin") return this.parseBeginEnv();
      if (kw === "sqrt") {
        let index = null;
        if (this.matchSymbol("[")) {
          this.next();
          index = this.parseExpression();
          if (this.peek().type === TokenType.SYMBOL && this.peek().value === "]") this.next();
        }
        return { type: "Root", radicand: this.parseGroupExpression(), index };
      }
      if (kw === "frac") {
        return { type: "Fraction", numerator: this.parseGroupExpression(), denominator: this.parseGroupExpression(), withBar: true };
      }
      if (kw === "sum" || lookupOwn(LATEX_INTEGRAL_TO_HWP, kw)) {
        const node = kw === "sum" ? { type: "Summation" } : { type: "Integral", variant: kw };
        // The upper limit can come first, as in \int^1_0 x dx.
        while (this.matchSymbol("_") || this.matchSymbol("^")) {
          const key = this.next().value === "_" ? "lower" : "upper";
          node[key] = this.parseGroupExpression();
        }
        if (this.canStartFactor()) {
          node.body = this.parseFactor();
          if (node.body.type === "Bracket") node.body = this.removeBracket(node.body);
        }
        return node;
      }
      if (kw === "binom") return this.parseChoosePrefix();
      if (kw === "not") return { type: "Negation", child: this.parseFactor() };
      if (["bigg","biggl","biggr","biggm"].includes(kw)) return { type: "SizedLiteral", size: "bigg", child: this.parseSizedTarget() };
      if (["mathrm","mathit","mathbf","boldsymbol"].includes(kw)) return this.parseStyledCommand(kw);
      if (kw === "operatorname") return this.parseOperatorName();
      if (["acute","grave","dot","ddot","bar","vec","hat","tilde","check","widehat","widetilde","overparen","underline","overline","overrightarrow","overleftrightarrow","boxed"].includes(kw)) {
        return { type: "Decorated", decoType: LATEX_DECORATION_TO_HWP[kw] || kw, child: this.parseGroupExpression() };
      }
      if (kw === "overbrace" || kw === "underbrace") {
        // The label is the script on the brace's own side: \overbrace{..}^{label}, \underbrace{..}_{label}.
        const over = kw === "overbrace";
        const node = { type: "Brace", over, child: this.parseGroupExpression() };
        if (this.matchSymbol(over ? "^" : "_")) {
          this.next();
          node.note = this.parseGroupExpression();
        }
        return node;
      }
      if (kw === "textcolor" || kw === "color") {
        // \textcolor colours its argument; \color colours the rest of the group.
        const rgb = this.parseColorSpec();
        const atGroupEnd = this.peek().type === TokenType.EOF || this.matchSymbol("}");
        let child = kw === "textcolor" ? this.parseGroupExpression()
          : atGroupEnd ? { type: "Literal", value: "" } : this.parseExpression();
        if (child.type === "Bracket") child = this.removeBracket(child);
        return rgb ? { type: "Colored", rgb, child } : child;
      }
      if (kw === "pmod") {
        const content = { type: "BinaryOp", operator: "", left: { type: "FunctionName", value: "mod" }, right: this.parseGroupExpression() };
        return { type: "Bracket", leftDelim: "(", rightDelim: ")", content };
      }
      if (kw === "text") return this.parseTextCommand();
      return { type: "Literal", value: kw };
    }
    if (t.type === TokenType.SYMBOL) {
      if (t.value === "\"") return this.parseQuotedText();
      if (t.value === "|") return parseVerticalBar(this);
      if (t.escaped && isOpenDelimiter(t.value)) return this.parseEscapedBracket();
      if (isOpenDelimiter(t.value) && !t.escaped) {
        const open = this.next().value;
        const content = this.parseExpression();
        let right = "";
        const close = this.peek();
        if (close.type === TokenType.SYMBOL && !close.escaped && closesBracket(open, close.value)) right = this.next().value;
        return this.flattenBracket({ type: "Bracket", leftDelim: open, rightDelim: right, content });
      }
      if (isCloseDelimiter(t.value)) { this.next(); return { type: "Literal", value: t.value }; }
      if (t.value === "\\\\") { this.next(); return { type: "Literal", value: "\\\\" }; }
      this.next();
      return { type: "Literal", value: t.value };
    }
    this.next();
    return { type: "Literal", value: "" };
  }

  parseChoosePrefix() {
    return { type: "Choose", total: this.parseGroupExpression(), choose: this.parseGroupExpression() };
  }

  // Colour argument of \color / \textcolor: "[model]{spec}" or "{name}", as [r, g, b] or null.
  parseColorSpec() {
    const readUntil = close => {
      let raw = "";
      this.next();
      while (!this.matchSymbol(close) && this.peek().type !== TokenType.EOF) raw += this.next().value;
      if (this.matchSymbol(close)) this.next();
      return raw;
    };
    const model = this.matchSymbol("[") ? readUntil("]") : "";
    const spec = this.matchSymbol("{") ? readUntil("}") : "";
    return parseLatexColor(model, spec);
  }

  parseStyledCommand(command) {
    let child = this.parseGroupExpression();
    if (child && child.type === "Bracket" && child.leftDelim === "{") child = this.removeBracket(child);
    return { type: "Styled", style: LATEX_STYLE_TO_HWP[command] || command, child };
  }

  parseOperatorName() {
    const child = this.parseGroupExpression();
    if (child.type === "Literal" || child.type === "Text" || child.type === "FunctionName") {
      return { type: "FunctionName", value: child.value };
    }
    return { type: "FunctionName", value: toHwpEqn(child).replace(/^"|"$/g, "") };
  }

  parseSizedTarget() {
    const t = this.peek();
    if (t.type === TokenType.SYMBOL || t.type === TokenType.IDENT || t.type === TokenType.KEYWORD || t.type === TokenType.NUMBER) {
      this.next();
      return { type: "Literal", value: t.value };
    }
    return { type: "Literal", value: "" };
  }

  parseTextCommand() {
    if (this.matchSymbol("{")) {
      this.next();
      if (this.peek().type === TokenType.TEXT) {
        const value = this.next().value;
        if (this.matchSymbol("}")) this.next();
        return { type: "Text", value };
      }
      const valueNode = this.parseExpression();
      if (this.matchSymbol("}")) this.next();
      if (valueNode.type === "Literal" && /^[A-Za-z0-9]+$/.test(valueNode.value)) {
        return {
          type: "Styled",
          style: "rm",
          child: {
            type: "Bracket",
            leftDelim: "{",
            rightDelim: "}",
            content: { type: "Literal", value: valueNode.value }
          }
        };
      }
      return {
        type: "Text",
        value: valueNode.type === "Literal" ? valueNode.value : toLatex(valueNode).replace(/^\\text\{|\}$/g, "")
      };
    }

    const valueNode = this.parseGroupExpression();
    if (valueNode.type === "Literal" && /^[A-Za-z0-9]+$/.test(valueNode.value)) {
      return {
        type: "Styled",
        style: "rm",
        child: {
          type: "Bracket",
          leftDelim: "{",
          rightDelim: "}",
          content: { type: "Literal", value: valueNode.value }
        }
      };
    }
    return {
      type: "Text",
      value: valueNode.type === "Literal" ? valueNode.value : toLatex(valueNode).replace(/^\\text\{|\}$/g, "")
    };
  }

  parseQuotedText() {
    this.next();
    let value = "";
    while (!this.matchSymbol("\"") && this.peek().type !== TokenType.EOF) {
      value += this.next().value;
    }
    if (this.matchSymbol("\"")) this.next();
    return { type: "Text", value };
  }

  tryParseFunctionCall() {
    const t1 = this.peek();
    const t2 = this.tokens[this.pos + 1];
    if (t1.type !== TokenType.IDENT) return undefined;
    if (t2 && t2.type === TokenType.KEYWORD && t2.value === "left") {
      this.pos += 2;
      return { type: "BinaryOp", operator: "apply", left: makeLatexNameNode(t1.value), right: this.parseLeftRightBracket() };
    }
    if (t2 && t2.type === TokenType.SYMBOL && t2.value !== "|" && isOpenDelimiter(t2.value)) {
      this.next();
      return { type: "BinaryOp", operator: "apply", left: makeLatexNameNode(t1.value), right: this.parseFactor() };
    }
    return undefined;
  }

  parseLeftRightBracket() {
    const leftDelim = this.parseSizedDelimiter();
    const content = this.parseExpression();
    let rightDelim = "";
    if (this.matchKeyword("right")) {
      this.next();
      rightDelim = this.parseSizedDelimiter();
    }
    if (leftDelim === "" && rightDelim === "") return content;
    // A missing side becomes the invisible delimiter "." so \left/\right always stay paired.
    return this.flattenBracket({
      type: "Bracket",
      leftDelim: `\\left${leftDelim || "."}`,
      rightDelim: `\\right${rightDelim || "."}`,
      content
    });
  }

  // Delimiter after \left or \right: a bracket symbol (\{ \} kept escaped), "." for an invisible
  // delimiter, or a named one such as \langle or \|.
  parseSizedDelimiter() {
    const t = this.peek();
    if (t.type === TokenType.SYMBOL && (isOpenDelimiter(t.value) || isCloseDelimiter(t.value) || t.value === ".")) {
      this.next();
      return t.escaped && "{}".includes(t.value) ? `\\${t.value}` : t.value;
    }
    const named = t.type === TokenType.SYMBOL || t.type === TokenType.IDENT ? lookupOwn(LATEX_NAMED_DELIMITERS, t.value) : undefined;
    if (!named) return "";
    this.next();
    return named;
  }

  parseEscapedBracket() {
    const openToken = this.next();
    const open = openToken.value;
    const close = matchingDelimiter(open);
    let depth = 1;
    let end = this.pos;

    while (end < this.tokens.length) {
      const tk = this.tokens[end];
      if (tk.type === TokenType.EOF) break;
      if (tk.type === TokenType.SYMBOL) {
        if (tk.value === open) depth++;
        else if (tk.value === close) depth--;
        if (depth === 0) break;
      }
      end++;
    }

    const content = parseTokenSlice(LatexParser, this.tokens.slice(this.pos, end));
    this.pos = end;
    const paired = this.peek().type === TokenType.SYMBOL && this.peek().value === close && this.peek().escaped;
    if (paired) this.next();

    return {
      type: "Bracket",
      leftDelim: `\\left\\${open}`,
      rightDelim: paired ? "\\right\\" + close : "\\right.",
      content
    };
  }

  flattenBracket(br) {
    if (br.content.type === "Bracket") {
      const inner = br.content;
      if (br.leftDelim === inner.leftDelim && br.rightDelim === inner.rightDelim && (br.leftDelim === "{" || br.leftDelim === "")) return inner;
    }
    return br;
  }

  removeBracket(br) {
    if (br.leftDelim === "{" || br.leftDelim === "") return br.content;
    return br;
  }

  parseGroupExpression() {
    if (this.matchSymbol("{")) return this.parseBracedExpression();
    // An unbraced argument consumes one TeX token. The tokenizer normally
    // coalesces letters and digits, but \frac12 and x_ij need them separately.
    const t = this.peek();
    if (t.type === TokenType.NUMBER || t.type === TokenType.IDENT) {
      if (!t.controlWord && t.value.length > 1 && /^[A-Za-z0-9]/.test(t.value)) {
        // Preserve both pieces in case an annotated relation rewinds the parser.
        this.tokens.splice(this.pos, 1, { ...t, value: t.value[0] }, { ...t, value: t.value.slice(1) });
        return { type: "Literal", value: this.next().value };
      }
      this.next();
      return makeLatexNameNode(t.value);
    }
    if (t.type === TokenType.SYMBOL && !t.escaped) {
      this.next();
      return { type: "Literal", value: t.value };
    }
    return this.parseAtom();
  }

  // Parses "{ ... }" from its opening brace; "{}" is an empty literal.
  parseBracedExpression() {
    this.next();
    if (this.matchSymbol("}")) {
      this.next();
      return { type: "Literal", value: "" };
    }
    const expr = this.parseExpression();
    if (this.matchSymbol("}")) this.next();
    return expr;
  }

  parseBeginEnv() {
    const env = latexEnvironmentAt(this.tokens, this.pos);
    if (!env) return { type: "Literal", value: "begin" };
    this.pos = env.end;
    const name = env.name.replace(/\*$/, "");
    const envName = name.toLowerCase();

    let alignSpec = null;
    let matrixAlign = null;
    if (envName === "array" && this.matchSymbol("{")) {
      this.next();
      let raw = "";
      while (!this.matchSymbol("}") && this.peek().type !== TokenType.EOF) raw += this.next().value;
      if (this.matchSymbol("}")) this.next();
      alignSpec = raw;
    } else if (/^[pbBvV]?matrix\*$/.test(env.name) && this.matchSymbol("[")) {
      // A single alignment option applies to every column. Other brackets are cell data.
      const option = this.tokens[this.pos + 1];
      if (option?.type === TokenType.IDENT && !option.controlWord && /^[lcr]$/.test(option.value)
          && this.tokens[this.pos + 2]?.value === "]") {
        matrixAlign = option.value;
        this.pos += 3;
      }
    }

    const { rows, end } = parseTableRows(this.tokens, this.pos, LatexParser, { envName: env.name });
    this.pos = end;
    const node = { type: "BeginEnv", envName, rows, alignSpec };
    if (matrixAlign) {
      const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
      node.columnAlignSpec = matrixAlign.repeat(width);
    }
    // Bmatrix and Vmatrix use braces and double bars, unlike bmatrix and vmatrix.
    if (name === "Bmatrix" || name === "Vmatrix") {
      const [leftDelim, rightDelim] = name === "Bmatrix" ? ["\\left\\{", "\\right\\}"] : ["\\left\\|", "\\right\\|"];
      node.envName = "matrix";
      return { type: "Bracket", leftDelim, rightDelim, content: node };
    }
    return node;
  }

  maybeParseSubSup(base) {
    let node = base;
    while (true) {
      if (this.matchSymbol("^")) {
        this.next();
        node = { type: "Superscript", base: node, exponent: this.parseGroupExpression() };
        continue;
      }
      if (this.matchSymbol("_")) {
        this.next();
        node = { type: "Subscript", base: node, sub: this.parseGroupExpression() };
        continue;
      }
      break;
    }
    return node;
  }
}
