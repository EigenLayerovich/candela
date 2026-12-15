/* Baizak Charts — Pine Script® engine.
 *
 * Runs TradingView Pine Script (v4, v5 and v6) indicators and strategies on Baizak Charts' own candles:
 * paste a script in the script editor and it becomes an ordinary indicator (settings, legend, alerts,
 * Strategy Tester). It is an independent interpreter written from the public language reference, not
 * TradingView's code; Pine Script is a trademark of TradingView, Inc.
 *
 * How it runs: the script is parsed into a tree, every node is turned into a small JavaScript function,
 * and the whole script runs once per candle, oldest first, like Pine does. Each variable keeps its
 * history (x[1]), `var` variables keep their value between candles, and every ta.* call keeps its own
 * state per call site. Like Baizak Script it can't reach the page, the network or your data.
 *
 * What isn't supported yet raises a clear error with the line number (libraries, request.* for other
 * symbols, matrices…); a few things that only change looks (barcolor…) are ignored with a note. */
(function (root) {
  'use strict';

  const CS = root.CandelaScript;
  const BaseError = (CS && CS.ScriptError) || Error;
  class PineError extends BaseError {
    constructor(message, line, col) { super(message, line, col); this.line = line || 1; this.col = col || 1; this.pine = true; }
  }
  const fail = (msg, at) => { throw new PineError(msg, at && at.line, at && at.col); };

  // Is this Pine Script (rather than Baizak Script)?
  function isPine(code) {
    return /^\s*\/\/\s*@version\s*=\s*\d/m.test(code) || /^\s*(indicator|strategy|study|library)\s*\(/m.test(code);
  }

  // ================================================================== lexer
  // Produces tokens plus NEWLINE / INDENT / DEDENT, Python-style. Lines are joined when they are inside
  // brackets, when they are indented by a number of spaces that isn't a multiple of 4 (Pine's line
  // wrapping), or when the previous line ends with an operator.
  // (type, method and enum are only keywords at the start of a statement, so v4's input(type=…) still works)
  const KW = new Set(['and', 'or', 'not', 'if', 'else', 'for', 'to', 'by', 'in', 'while', 'switch', 'var', 'varip', 'true', 'false',
    'import', 'export', 'break', 'continue']);
  const TOK_RE = /([ \t]+)|(\/\/[^\n]*)|((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(#[0-9a-fA-F]{3,8}\b)|([A-Za-z_][A-Za-z0-9_]*)|(:=|\+=|-=|\*=|\/=|%=|==|!=|<=|>=|=>|[-+*/%<>?:()[\],=.])|(.)/y;
  const CONT_END = new Set(['+', '-', '*', '/', '%', '?', ':', ',', '(', '[', '==', '!=', '<', '>', '<=', '>=', 'and', 'or', 'not', ':=', '=']);

  function lex(src) {
    src = src.replace(/\r\n?/g, '\n');
    const lines = src.split('\n');
    const out = [];
    const stack = [0];
    let depth = 0;
    let lastSig = null; // last significant token of the previous logical line
    for (let li = 0; li < lines.length; li++) {
      const text = lines[li];
      const lineNo = li + 1;
      // indentation (a tab counts as 4 spaces)
      let ind = 0, k = 0;
      while (k < text.length && (text[k] === ' ' || text[k] === '\t')) { ind += text[k] === '\t' ? 4 : 1; k++; }
      const rest = text.slice(k);
      if (!rest || rest.startsWith('//')) continue; // blank or comment-only lines don't count
      const cont = depth > 0 || (ind > stack[stack.length - 1] && (ind % 4 !== 0 || (lastSig && CONT_END.has(lastSig.v) && lastSig.t !== 'str')));
      if (!cont) {
        if (out.length && out[out.length - 1].t !== 'nl' && out[out.length - 1].t !== 'indent' && out[out.length - 1].t !== 'dedent') out.push({ t: 'nl', line: lineNo - 1, col: 1 });
        const top = stack[stack.length - 1];
        if (ind > top) { stack.push(ind); out.push({ t: 'indent', line: lineNo, col: k + 1 }); }
        else {
          while (ind < stack[stack.length - 1]) { stack.pop(); out.push({ t: 'dedent', line: lineNo, col: k + 1 }); }
          if (ind !== stack[stack.length - 1]) fail('This line\'s indentation doesn\'t match any block above it (blocks are indented by 4 spaces or a tab)', { line: lineNo, col: k + 1 });
        }
      }
      TOK_RE.lastIndex = k;
      let m;
      while (TOK_RE.lastIndex < text.length && (m = TOK_RE.exec(text))) {
        const col = m.index + 1;
        if (m[1] || m[2]) continue;
        let tok;
        if (m[3]) tok = { t: 'num', v: parseFloat(m[3]), isInt: !/[.eE]/.test(m[3]) };
        else if (m[4]) tok = { t: 'str', v: m[4].slice(1, -1).replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c)) };
        else if (m[5]) {
          if (![4, 7, 9].includes(m[5].length)) fail(`"${m[5]}" is not a valid color (use #RRGGBB or #RRGGBBAA)`, { line: lineNo, col });
          tok = { t: 'color', v: m[5] };
        } else if (m[6]) tok = KW.has(m[6]) ? { t: 'kw', v: m[6] } : { t: 'id', v: m[6] };
        else if (m[7]) {
          tok = { t: 'p', v: m[7] };
          if (m[7] === '(' || m[7] === '[') depth++;
          if (m[7] === ')' || m[7] === ']') depth = Math.max(0, depth - 1);
        } else fail(`Unexpected character "${m[8]}"`, { line: lineNo, col });
        tok.line = lineNo; tok.col = col;
        out.push(tok);
        lastSig = tok;
      }
    }
    if (out.length && out[out.length - 1].t !== 'nl') out.push({ t: 'nl', line: lines.length, col: 1 });
    while (stack.length > 1) { stack.pop(); out.push({ t: 'dedent', line: lines.length, col: 1 }); }
    out.push({ t: 'eof', line: lines.length + 1, col: 1 });
    return out;
  }

  // ================================================================== parser
  const TYPE_WORDS = new Set(['int', 'float', 'bool', 'string', 'color', 'line', 'label', 'box', 'table', 'linefill', 'polyline', 'chart.point',
    'series', 'simple', 'const', 'input', 'array', 'map', 'matrix']);

  function parse(src) {
    const T = lex(src);
    let p = 0, nid = 0;
    const node = (o, at) => { o.id = ++nid; o.line = at.line; o.col = at.col; return o; };
    const peek = (k = 0) => T[p + k];
    const is = (t, v, k = 0) => { const x = T[p + k]; return !!x && x.t === t && (v === undefined || x.v === v); };
    const isP = (v, k) => is('p', v, k);
    const isK = (v, k) => is('kw', v, k);
    const desc = (x) => (!x ? 'the end' : x.t === 'nl' ? 'the end of the line' : x.t === 'indent' ? 'an indented line' : x.t === 'dedent' ? 'the end of the block' : x.t === 'eof' ? 'the end of the script' : `"${x.v}"`);
    const expect = (t, v, what) => { if (!is(t, v)) fail(`Expected ${what} but found ${desc(peek())}`, peek()); return T[p++]; };
    const skipNl = () => { while (is('nl')) p++; };

    const fns = new Map(); // user functions and methods
    const types = new Map(); // user-defined types
    const meta = { decl: null };

    function parseProgram() {
      const body = [];
      skipNl();
      while (!is('eof')) {
        if (is('indent')) fail('Unexpected indentation', peek());
        if (is('dedent')) { p++; continue; }
        const st = parseStatement(true);
        if (st) body.push(st);
        skipNl();
      }
      return body;
    }

    function parseBlock() {
      // either an indented block on the next lines, or nothing (error)
      skipNlOnce();
      if (!is('indent')) fail(`Expected an indented block on the next line but found ${desc(peek())}`, peek());
      const at = T[p++];
      const body = [];
      skipNl();
      while (!is('dedent') && !is('eof')) {
        const st = parseStatement(false);
        if (st) body.push(st);
        skipNl();
      }
      if (is('dedent')) p++;
      return node({ t: 'block', body }, at);
    }
    function skipNlOnce() { if (is('nl')) p++; }

    // a body after "=>": the rest of the line, or an indented block
    function parseArrowBody() {
      if (is('nl') || is('indent')) return parseBlock();
      const at = peek();
      const e = parseExpr();
      return node({ t: 'block', body: [node({ t: 'expr', e }, at)] }, at);
    }

    function isTypeStart(k) {
      // [qualifier] type [<...>] [[]] name =      e.g.  float x = 1   var array<float> a = ...   series int n = 2
      let q = k;
      let words = 0;
      while (is('id', undefined, q) || is('kw', undefined, q)) {
        const x = T[p + q];
        if (x.t === 'kw') break;
        words++;
        q++;
        while (isP('.', q) && is('id', undefined, q + 1)) q += 2; // chart.point, MyLib.Type
        if (isP('<', q)) { // generic: array<float>, map<string, float>
          let d = 0;
          do { if (isP('<', q)) d++; else if (isP('>', q)) d--; q++; } while (d > 0 && !is('nl', undefined, q) && !is('eof', undefined, q));
        }
        if (isP('[', q) && isP(']', q + 1)) q += 2;
        if (isP('=', q) && words >= 2) return q - 1; // index of the name token (relative)
        if (words > 4) return -1;
      }
      return -1;
    }

    function parseStatement(top) {
      const at = peek();
      if (is('kw', 'import')) fail('Libraries (import) aren\'t supported yet: copy the library functions into the script instead', at);
      if (is('kw', 'export')) { p++; return parseStatement(top); }
      if (is('kw', 'break')) { p++; return node({ t: 'break' }, at); }
      if (is('kw', 'continue')) { p++; return node({ t: 'continue' }, at); }
      if (is('id', 'type') && is('id', undefined, 1) && (is('nl', undefined, 2) || is('indent', undefined, 2))) return parseType(at);
      if (is('id', 'enum') && is('id', undefined, 1)) fail('enum isn\'t supported yet', at);
      if (is('id', 'method') && is('id', undefined, 1) && isP('(', 2)) { p++; return parseFnDef(at, true); }
      // function definition: name(params) =>
      if (is('id') && isP('(', 1) && looksLikeFnDef()) return parseFnDef(at, false);
      // tuple declaration [a, b] = ...
      if (isP('[') && looksLikeTupleDecl()) {
        p++;
        const names = [];
        while (!isP(']')) { names.push(expect('id', undefined, 'a variable name').v); if (isP(',')) p++; }
        p++;
        if (!isP('=') && !isP(':=')) fail('Expected "=" after [ … ]', peek());
        const op = T[p++].v;
        const e = parseExpr();
        return node({ t: 'tdecl', names, e, reassign: op === ':=' }, at);
      }
      // declarations: [var|varip] [type] name = expr
      let mode = null;
      if (isK('var') || isK('varip')) { mode = T[p].v; p++; }
      const tIdx = isTypeStart(0);
      if (tIdx > 0) {
        const typeToks = T.slice(p, p + tIdx).map((x) => x.v).join('');
        p += tIdx;
        const name = T[p++].v;
        p++; // =
        const e = parseExpr();
        return node({ t: 'decl', mode, name, e, typ: typeToks }, at);
      }
      if (is('id') && isP('=', 1)) {
        const name = T[p].v; p += 2;
        const e = parseExpr();
        return node({ t: 'decl', mode, name, e }, at);
      }
      if (mode) fail(`Expected a variable after "${mode}"`, peek());
      // reassignment: name := expr, name += expr, obj.field := expr
      {
        let q = 0;
        if (is('id', undefined, q)) {
          q++;
          while (isP('.', q) && is('id', undefined, q + 1)) q += 2;
          const opTok = T[p + q];
          if (opTok && opTok.t === 'p' && [':=', '+=', '-=', '*=', '/=', '%='].includes(opTok.v)) {
            const parts = [];
            for (let r = 0; r < q; r += 2) parts.push(T[p + r].v);
            p += q + 1;
            const e = parseExpr();
            return node({ t: 'assign', path: parts, op: opTok.v, e }, at);
          }
        }
      }
      const e = parseExpr();
      if (isP('=')) fail('Use ":=" to change a variable that already exists ("=" declares a new one)', peek());
      return node({ t: 'expr', e }, at);
    }

    function looksLikeFnDef() {
      // id ( ... ) =>   on the same line
      let q = 1, d = 0;
      for (; p + q < T.length; q++) {
        const x = T[p + q];
        if (x.t === 'nl' || x.t === 'eof') return false;
        if (x.t === 'p' && (x.v === '(' || x.v === '[')) d++;
        else if (x.t === 'p' && (x.v === ')' || x.v === ']')) { d--; if (d === 0) return isP('=>', q + 1); }
      }
      return false;
    }
    function looksLikeTupleDecl() {
      let q = 1;
      for (; p + q < T.length; q++) {
        const x = T[p + q];
        if (x.t === 'nl' || x.t === 'eof') return false;
        if (x.t === 'p' && x.v === ']') return isP('=', q + 1) || isP(':=', q + 1);
        if (!(x.t === 'id' || (x.t === 'p' && x.v === ','))) return false;
      }
      return false;
    }

    function parseFnDef(at, isMethod) {
      const name = expect('id', undefined, 'a function name').v;
      expect('p', '(', '"("');
      const params = [];
      while (!isP(')')) {
        // [qualifier] [type] name [= default]
        const ids = [];
        while (is('id') || is('kw', 'series') ) {
          ids.push(T[p++].v);
          while (isP('.') && is('id', undefined, 1)) { p++; ids[ids.length - 1] += '.' + T[p++].v; }
          if (isP('<')) { let d = 0; do { if (isP('<')) d++; else if (isP('>')) d--; p++; } while (d > 0); }
          if (isP('[') && isP(']', 1)) p += 2;
        }
        if (!ids.length) fail(`Expected a parameter name but found ${desc(peek())}`, peek());
        const prm = { name: ids[ids.length - 1], type: ids.slice(0, -1).join(' ') };
        if (isP('=')) { p++; prm.def = parseExpr(); }
        params.push(prm);
        if (isP(',')) p++; else if (!isP(')')) fail(`Expected "," or ")" but found ${desc(peek())}`, peek());
      }
      p++;
      expect('p', '=>', '"=>"');
      const body = parseArrowBody();
      const fn = node({ t: 'fndef', name, params, body, isMethod }, at);
      if (isMethod) {
        const selfType = (params[0] && params[0].type || '').split(' ').pop();
        fns.set('method:' + name + ':' + selfType, fn);
        if (!fns.has('method:' + name)) fns.set('method:' + name, fn);
      } else fns.set(name, fn);
      return null;
    }

    function parseType(at) {
      p++;
      const name = expect('id', undefined, 'a type name').v;
      const fields = [];
      skipNlOnce();
      if (is('indent')) {
        p++;
        skipNl();
        while (!is('dedent') && !is('eof')) {
          const ids = [];
          while (is('id')) {
            ids.push(T[p++].v);
            if (isP('<')) { let d = 0; do { if (isP('<')) d++; else if (isP('>')) d--; p++; } while (d > 0); }
            if (isP('[') && isP(']', 1)) p += 2;
          }
          if (ids.length < 2 && !isP('=')) fail('Expected a field like "float price = na"', peek());
          const f = { name: ids[ids.length - 1], type: ids.slice(0, -1).join(' ') };
          if (isP('=')) { p++; f.def = parseExpr(); }
          fields.push(f);
          skipNl();
        }
        if (is('dedent')) p++;
      }
      types.set(name, { name, fields });
      return null;
    }

    // ---------------------------------------------------------------- expressions
    function parseExpr() {
      if (isK('if')) return parseIf();
      if (isK('switch')) return parseSwitch();
      if (isK('for')) return parseFor();
      if (isK('while')) return parseWhile();
      return parseTernary();
    }
    function parseIf() {
      const at = T[p++];
      const c = parseTernary();
      const then = parseBlock();
      let els = null;
      // "else" / "else if" on a line at the same indentation
      const save = p;
      skipNl();
      if (isK('else')) {
        p++;
        if (isK('if')) { const at2 = peek(); const e = parseIf(); els = node({ t: 'block', body: [node({ t: 'expr', e }, at2)] }, at2); }
        else els = parseBlock();
      } else p = save;
      return node({ t: 'if', c, then, els }, at);
    }
    function parseSwitch() {
      const at = T[p++];
      let subj = null;
      if (!is('nl')) subj = parseTernary();
      skipNlOnce();
      expect('indent', undefined, 'the switch cases on the next lines');
      const cases = [];
      skipNl();
      while (!is('dedent') && !is('eof')) {
        const cat = peek();
        let m = null;
        if (!isP('=>')) m = parseTernary();
        expect('p', '=>', '"=>"');
        const body = parseArrowBody();
        cases.push({ m, body, at: cat });
        skipNl();
      }
      if (is('dedent')) p++;
      return node({ t: 'switch', subj, cases }, at);
    }
    function parseFor() {
      const at = T[p++];
      if (isP('[')) { // for [i, x] in arr
        p++;
        const a = expect('id', undefined, 'a name').v; expect('p', ',', '","'); const b = expect('id', undefined, 'a name').v; expect('p', ']', '"]"');
        expect('kw', 'in', '"in"');
        const arr = parseTernary();
        return node({ t: 'forin', i: a, v: b, arr, body: parseBlock() }, at);
      }
      const v = expect('id', undefined, 'a loop variable').v;
      if (isK('in')) { p++; const arr = parseTernary(); return node({ t: 'forin', i: null, v, arr, body: parseBlock() }, at); }
      expect('p', '=', '"="');
      const from = parseTernary();
      expect('kw', 'to', '"to"');
      const to = parseTernary();
      let by = null;
      if (isK('by')) { p++; by = parseTernary(); }
      return node({ t: 'for', v, from, to, by, body: parseBlock() }, at);
    }
    function parseWhile() {
      const at = T[p++];
      const c = parseTernary();
      return node({ t: 'while', c, body: parseBlock() }, at);
    }
    function parseTernary() {
      const c = parseOr();
      if (isP('?')) {
        const at = T[p++];
        const a = parseTernary();
        expect('p', ':', '":" (the other half of "? :")');
        const b = parseTernary();
        return node({ t: 'tern', c, a, b }, at);
      }
      return c;
    }
    function binLevel(next, ops) {
      return function () {
        let l = next();
        for (;;) {
          const x = peek();
          if (!x || !((x.t === 'p' || x.t === 'kw') && ops.includes(x.v))) return l;
          p++;
          l = node({ t: 'bin', op: x.v, l, r: next() }, x);
        }
      };
    }
    const parseMul = binLevel(() => parseUnary(), ['*', '/', '%']);
    const parseAdd = binLevel(parseMul, ['+', '-']);
    const parseCmp = binLevel(parseAdd, ['<', '>', '<=', '>=']);
    const parseEq = binLevel(parseCmp, ['==', '!=']);
    const parseAnd = binLevel(parseEq, ['and']);
    const parseOr = binLevel(parseAnd, ['or']);
    function parseUnary() {
      if (isK('not') || isP('-') || isP('+')) { const at = T[p++]; return node({ t: 'un', op: at.v, e: parseUnary() }, at); }
      return parsePostfix(parsePrimary());
    }
    function parseArgs(at) {
      const args = [], kw = {};
      while (!isP(')')) {
        if (is('id') && isP('=', 1)) { const k = T[p].v; p += 2; kw[k] = parseExpr(); }
        else args.push(parseExpr());
        if (isP(',')) p++; else if (!isP(')')) fail(`Expected "," or ")" in the call but found ${desc(peek())}`, peek());
      }
      p++;
      return { args, kw };
    }
    function parsePostfix(e) {
      for (;;) {
        if (isP('(')) {
          const at = T[p++];
          const { args, kw } = parseArgs(at);
          if (e.t !== 'id' && e.t !== 'member') fail('Only functions can be called', at);
          e = node({ t: 'call', fn: e.t === 'id' ? e.name : null, callee: e, args, kw }, e);
        } else if (isP('[')) {
          const at = T[p++];
          const off = parseExpr();
          expect('p', ']', '"]"');
          e = node({ t: 'idx', e, off }, at);
        } else if (isP('.') && is('id', undefined, 1)) {
          const at = T[p++];
          const name = T[p++].v;
          if (e.t === 'id') e = node({ t: 'id', name: e.name + '.' + name }, e); // namespaces: ta.sma, color.red, strategy.long
          else e = node({ t: 'member', obj: e, name }, at);
          // generics: array.new<float>(…), map.new<string, float>()
          if (isP('<') && /(^|\.)new(_\w+)?$/.test(e.name || '')) {
            let d = 0;
            do { if (isP('<')) d++; else if (isP('>')) d--; p++; } while (d > 0 && !is('nl') && !is('eof'));
          }
        } else return e;
      }
    }
    function parsePrimary() {
      const x = peek();
      if (x.t === 'num') { p++; return node({ t: 'num', v: x.v, isInt: x.isInt }, x); }
      if (x.t === 'str') { p++; return node({ t: 'str', v: x.v }, x); }
      if (x.t === 'color') { p++; return node({ t: 'color', v: hexColor(x.v) }, x); }
      if (x.t === 'kw' && (x.v === 'true' || x.v === 'false')) { p++; return node({ t: 'bool', v: x.v === 'true' }, x); }
      if (x.t === 'id') { p++; return node({ t: 'id', name: x.v }, x); }
      if (x.t === 'kw' && (x.v === 'if' || x.v === 'switch' || x.v === 'for' || x.v === 'while')) return parseExpr();
      if (x.t === 'p' && x.v === '(') { p++; const e = parseExpr(); expect('p', ')', '")"'); return e; }
      if (x.t === 'p' && x.v === '[') { // tuple (function results) or array literal
        p++;
        const items = [];
        while (!isP(']')) { items.push(parseExpr()); if (isP(',')) p++; else if (!isP(']')) fail(`Expected "," or "]" but found ${desc(peek())}`, peek()); }
        p++;
        return node({ t: 'tuple', items }, x);
      }
      fail(`Unexpected ${desc(x)}`, x);
    }

    const body = parseProgram();
    return { body, fns, types, nodes: nid };
  }

  // ================================================================== colors
  function hexColor(hex) {
    let h = hex.slice(1);
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    if (h.length === 6) return '#' + h.toUpperCase();
    const a = parseInt(h.slice(6, 8), 16) / 255;
    return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${+a.toFixed(3)})`;
  }
  function parseColor(c) {
    if (c == null) return null;
    if (c[0] === '#') {
      let h = c.slice(1);
      if (h.length === 3) h = h.split('').map((x) => x + x).join('');
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
    }
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return [128, 128, 128, 1];
    const v = m[1].split(',').map((s) => parseFloat(s));
    return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1];
  }
  const rgba = (r, g, b, a) => (a >= 1 ? '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()
    : `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${+Math.max(0, a).toFixed(3)})`);
  // Pine's standard palette (v5 and later)
  const PCOLORS = {
    aqua: '#00BCD4', black: '#363A45', blue: '#2962FF', fuchsia: '#E040FB', gray: '#787B86', green: '#4CAF50', lime: '#00E676',
    maroon: '#880E4F', navy: '#311B92', olive: '#808000', orange: '#FF9800', purple: '#9C27B0', red: '#FF5252', silver: '#B2B5BE',
    teal: '#00897B', white: '#FFFFFF', yellow: '#FFEB3B',
  };

  // ================================================================== syntax highlighting (never throws)
  const HL_RE = /(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(#[0-9a-fA-F]{3,8}\b)|((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)(\s*\()?|(:=|\+=|-=|\*=|\/=|==|!=|<=|>=|=>|[-+*/%<>?:=,[\]().])|([\s\S])/g;
  const HL_KW = new Set(['and', 'or', 'not', 'if', 'else', 'for', 'to', 'by', 'in', 'while', 'switch', 'var', 'varip', 'import', 'export', 'type', 'method', 'break', 'continue', 'true', 'false', 'na']);
  const HL_TYPES = new Set(['int', 'float', 'bool', 'string', 'color', 'line', 'label', 'box', 'table', 'array', 'map', 'series', 'simple', 'const']);
  const HL_NS = /^(ta|math|str|color|array|map|input|request|strategy|syminfo|barstate|timeframe|plot|shape|location|size|line|label|box|table|linefill|extend|xloc|yloc|position|text|display|format|barmerge|order|hline|alert|dayofweek|ticker|chart)\./;
  const HL_SERIES = new Set(['open', 'high', 'low', 'close', 'volume', 'hl2', 'hlc3', 'ohlc4', 'hlcc4', 'time', 'time_close', 'bar_index', 'last_bar_index', 'year', 'month', 'dayofmonth', 'dayofweek', 'hour', 'minute', 'second']);
  function highlight(code) {
    const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let html = '', m;
    HL_RE.lastIndex = 0;
    while ((m = HL_RE.exec(code))) {
      if (m[1]) html += `<span class="tk-com">${esc(m[1])}</span>`;
      else if (m[2]) html += `<span class="tk-str">${esc(m[2])}</span>`;
      else if (m[3]) html += `<span class="tk-col"><i class="tk-swatch" style="background:${[4, 7, 9].includes(m[3].length) ? m[3] : 'transparent'}"></i>${esc(m[3])}</span>`;
      else if (m[4]) html += `<span class="tk-num">${m[4]}</span>`;
      else if (m[5]) {
        const w = m[5], call = !!m[6];
        const cls = HL_KW.has(w) ? 'tk-kw' : HL_TYPES.has(w) ? 'tk-opt' : call ? 'tk-fn' : HL_NS.test(w) || HL_SERIES.has(w) ? 'tk-bi' : '';
        html += cls ? `<span class="${cls}">${esc(w)}</span>` : esc(w);
        if (m[6]) html += `<span class="tk-op">${esc(m[6])}</span>`;
      } else if (m[7]) html += `<span class="tk-op">${esc(m[7])}</span>`;
      else html += esc(m[8]);
    }
    return html + '\n';
  }

  root.PineScript = { isPine, lex, parse, highlight, PineError, hexColor, parseColor, rgba, PCOLORS, _internal: {} };
})(typeof window !== 'undefined' ? window : globalThis);
