/* Baizak Charts — Pine Script® engine: compiler and runtime. Turns a parsed script into small JavaScript
 * functions, runs them once per candle, and wraps the result as an ordinary indicator definition (plots,
 * fills, levels, markers for alerts, a paint() for shapes, labels, lines, boxes, tables and backgrounds, and
 * Strategy Tester signals for strategies). See js/pine.js for the overview. */
(function (root) {
  'use strict';
  const P = root.PineScript, I = P._internal;
  const { PineError, parseColor, rgba } = P;
  const { BF, BV, ALIAS, PArr, PMap, isNa, truthy, num, fin, intArg } = I;
  const fail = (msg, at) => { throw new PineError(msg, at && at.line, at && at.col); };

  const BRK = { brk: 1 }, CNT = { cnt: 1 };
  const LOOP_BUDGET = 2e7; // loop iterations per run, so a runaway loop can't freeze the app
  const MAX_BARS = 50000;

  class Scope {
    constructor(parent) { this.parent = parent; this.vars = new Map(); }
    find(name) { let s = this; while (s) { const r = s.vars.get(name); if (r) return r; s = s.parent; } return null; }
  }
  class UObj { constructor(type, f) { this.type = type; this.f = f; } }

  // constant namespaces: their dotted names are plain values (shape.triangleup, location.abovebar…)
  const CONST_NS = new Set(['plot', 'shape', 'location', 'size', 'line', 'label', 'extend', 'xloc', 'yloc', 'position', 'text', 'display', 'format',
    'barmerge', 'order', 'hline', 'alert', 'font', 'scale', 'adjustment', 'session', 'currency', 'strategy', 'dividends', 'earnings', 'splits',
    'backadjustment', 'settlement_as_close', 'input', 'timeframe', 'math', 'chart', 'syminfo', 'barstate', 'dayofweek', 'color', 'ta']);
  const STRAT_CONST = { 'strategy.long': 'long', 'strategy.short': 'short' };

  // ------------------------------------------------------------------ timeframes
  // { unit: 'S' | 'm' | 'D' | 'W' | 'M', mult, ms (approximate, for comparing), period ("60", "D", "4W"…) }
  function parseTf(s, R) {
    if (s === undefined || s === null || s === '' || (typeof s === 'number' && s !== s)) return R ? R.tf : null;
    s = String(s).trim().toUpperCase();
    const m = /^(\d*)\s*([SDWMH]?)$/.exec(s);
    if (!m) return null;
    let mult = m[1] ? +m[1] : 1, unit = m[2] || 'm';
    if (unit === 'H') { unit = 'm'; mult *= 60; }
    if (unit === 'M' && !m[2]) unit = 'm';
    const ms = unit === 'S' ? mult * 1e3 : unit === 'm' ? mult * 6e4 : unit === 'D' ? mult * 864e5 : unit === 'W' ? mult * 7 * 864e5 : mult * 30.44 * 864e5;
    const period = unit === 'm' ? String(mult) : (mult === 1 ? '' : mult) + unit;
    return { unit, mult, ms, period };
  }
  function tfOfInterval(ms) {
    if (!(ms > 0)) return { unit: 'D', mult: 1, ms: 864e5, period: 'D' };
    if (ms % (7 * 864e5) === 0) return parseTf(ms / (7 * 864e5) + 'W');
    if (ms >= 28 * 864e5) return parseTf(Math.max(1, Math.round(ms / (30.44 * 864e5))) + 'M');
    if (ms % 864e5 === 0) return parseTf(ms / 864e5 + 'D');
    if (ms % 6e4 === 0) return parseTf(String(ms / 6e4));
    return parseTf(Math.max(1, Math.round(ms / 1e3)) + 'S');
  }
  function periodStart(t, T) {
    if (T.unit === 'S' || T.unit === 'm') return Math.floor(t / T.ms) * T.ms;
    if (T.unit === 'D') return Math.floor(t / 864e5 / T.mult) * T.mult * 864e5;
    if (T.unit === 'W') return weekStart(t, T.mult);
    const d = new Date(t), mi = d.getUTCFullYear() * 12 + d.getUTCMonth(), k = Math.floor(mi / T.mult) * T.mult;
    return Date.UTC(Math.floor(k / 12), k % 12, 1);
  }
  function weekStart(t, mult) { const days = Math.floor(t / 864e5), mon = days - ((days + 3) % 7); const w = Math.floor((mon + 3) / 7); return ((Math.floor(w / mult) * mult) * 7 - 3) * 864e5; }
  function startOf(t, T) { return T.unit === 'W' ? weekStart(t, T.mult) : periodStart(t, T); }
  function periodEnd(t, T) {
    const s = startOf(t, T);
    if (T.unit === 'M') { const d = new Date(s); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + T.mult, 1); }
    return s + (T.unit === 'W' ? T.mult * 7 * 864e5 : T.unit === 'D' ? T.mult * 864e5 : T.ms);
  }
  function resample(bars, T) {
    const out = [], map = new Array(bars.length);
    let cur = null, key = null;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i], k = startOf(b.t, T);
      if (k !== key) { key = k; cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }; out.push(cur); }
      else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v || 0; }
      map[i] = out.length - 1;
    }
    return { bars: out, map };
  }
  I.parseTf = parseTf; I.periodStart = startOf; I.periodEnd = periodEnd;

  function inferInterval(bars) {
    const d = [];
    for (let i = Math.max(1, bars.length - 60); i < bars.length; i++) d.push(bars[i].t - bars[i - 1].t);
    if (!d.length) return 864e5;
    d.sort((a, b) => a - b);
    return d[d.length >> 1];
  }
  function inferMintick(bars) {
    let dec = 0;
    for (let i = Math.max(0, bars.length - 200); i < bars.length; i++) {
      for (const v of [bars[i].o, bars[i].h, bars[i].l, bars[i].c]) {
        let k = 0;
        while (k < 10 && Math.abs(Math.round(v * 10 ** k) - v * 10 ** k) > 1e-7 * Math.max(1, Math.abs(v) * 10 ** k)) k++;
        if (k > dec) dec = k;
      }
    }
    return 10 ** -Math.min(dec, 10);
  }

  // ------------------------------------------------------------------ static helpers
  function walk(n, f) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach((x) => walk(x, f)); return; }
    if (n.t) f(n);
    for (const k of Object.keys(n)) if (k !== 'line' && k !== 'col' && k !== 'id' && k !== 't') { const v = n[k]; if (v && typeof v === 'object') walk(v, f); }
  }
  // constant value of a node (literals, color.*, shape.*, -1, color.new(color.red, 50), input defaults…)
  function constOf(n) {
    if (!n) return { ok: false };
    switch (n.t) {
      case 'num': case 'str': case 'bool': case 'color': return { ok: true, v: n.v };
      case 'un': { const c = constOf(n.e); return c.ok && n.op === '-' ? { ok: true, v: -c.v } : c.ok && n.op === '+' ? c : { ok: false }; }
      case 'id': {
        if (n.name === 'na') return { ok: true, v: NaN };
        if (STRAT_CONST[n.name]) return { ok: true, v: STRAT_CONST[n.name] };
        if (n.name.startsWith('color.') && BV[n.name]) return { ok: true, v: BV[n.name]() };
        const head = n.name.split('.')[0];
        if (n.name.includes('.') && CONST_NS.has(head) && !BV[n.name]) return { ok: true, v: n.name };
        if (['open', 'high', 'low', 'close', 'hl2', 'hlc3', 'ohlc4', 'hlcc4', 'volume'].includes(n.name)) return { ok: true, v: n.name, source: true };
        return { ok: false };
      }
      case 'tuple': { const v = n.items.map(constOf); return v.every((x) => x.ok) ? { ok: true, v: v.map((x) => x.v) } : { ok: false }; }
      case 'bin': {
        const a = constOf(n.l), b = constOf(n.r);
        if (!a.ok || !b.ok || typeof a.v !== 'number' || typeof b.v !== 'number') return a.ok && b.ok && n.op === '+' && typeof a.v === 'string' ? { ok: true, v: a.v + b.v } : { ok: false };
        const v = { '+': a.v + b.v, '-': a.v - b.v, '*': a.v * b.v, '/': a.v / b.v }[n.op];
        return v === undefined ? { ok: false } : { ok: true, v };
      }
      case 'call': {
        const name = n.fn;
        if (name === 'color.new' || name === 'color.rgb') {
          const a = n.args.map(constOf), kw = Object.fromEntries(Object.entries(n.kw).map(([k, v]) => [k, constOf(v)]));
          if (!a.every((x) => x.ok) || !Object.values(kw).every((x) => x.ok)) return { ok: false };
          const args = a.map((x) => x.v);
          if (name === 'color.new') { if (kw.color) args[0] = kw.color.v; if (kw.transp) args[1] = kw.transp.v; }
          return { ok: true, v: BF[name].f(null, args) };
        }
        if (/^input(\.|$)/.test(name || '')) { const d = n.kw.defval ? constOf(n.kw.defval) : constOf(n.args[0]); return d.ok ? { ok: true, v: d.v, input: true } : { ok: false }; }
        return { ok: false };
      }
      default: return { ok: false };
    }
  }
  const suggestFrom = (name, pool) => {
    let best = null, bd = 3;
    const dist = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, k) => k); for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } } return d[b.length]; };
    for (const c of pool) { const x = dist(name, c); if (x < bd) { bd = x; best = c; } }
    return best ? ` Did you mean "${best}"?` : '';
  };
  // functions Pine has that Baizak Charts doesn't run yet: a clear message instead of "unknown"
  const NOT_YET = {
    'request.security_lower_tf': 'request.security_lower_tf (lower-timeframe data) isn\'t supported yet',
    'request.financial': 'Financial data (request.financial) isn\'t available', 'request.quandl': 'Quandl data isn\'t available',
    'request.economic': 'Economic data (request.economic) isn\'t available', 'request.dividends': 'Dividend data isn\'t available',
    'request.earnings': 'Earnings data isn\'t available', 'request.splits': 'Split data isn\'t available', 'request.seed': 'request.seed isn\'t available',
    'request.currency_rate': 'request.currency_rate isn\'t available', 'request.footprint': 'request.footprint isn\'t supported yet',
    'ticker.heikinashi': 'ticker.heikinashi isn\'t supported yet', 'ticker.renko': 'ticker.renko isn\'t supported yet', 'ticker.linebreak': 'ticker.linebreak isn\'t supported yet',
    'ticker.kagi': 'ticker.kagi isn\'t supported yet', 'ticker.pointfigure': 'ticker.pointfigure isn\'t supported yet', 'matrix.new': 'Matrices aren\'t supported yet',
    'polyline.new': 'polyline.new isn\'t supported yet', 'chart.point.new': 'chart.point isn\'t supported yet', 'chart.point.from_index': 'chart.point isn\'t supported yet',
    'chart.point.from_time': 'chart.point isn\'t supported yet', 'chart.point.now': 'chart.point isn\'t supported yet', 'runtime.error': null,
  };

  // ------------------------------------------------------------------ the compiler
  function compile(code, scriptId = 'draft') {
    const prog = P.parse(code);
    const warnings = [];
    const warn = (msg, at) => { if (!warnings.some((w) => w.msg === msg)) warnings.push({ msg, line: at && at.line }); };

    // names declared anywhere: variables, tuple names, parameters, loop variables
    const declared = new Set();
    walk(prog.body, (n) => {
      if (n.t === 'decl') declared.add(n.name);
      if (n.t === 'tdecl') n.names.forEach((x) => declared.add(x));
      if (n.t === 'for') declared.add(n.v);
      if (n.t === 'forin') { declared.add(n.v); if (n.i) declared.add(n.i); }
    });
    for (const fn of prog.fns.values()) {
      fn.params.forEach((p) => declared.add(p.name));
      walk(fn.body, (n) => {
        if (n.t === 'decl') declared.add(n.name);
        if (n.t === 'tdecl') n.names.forEach((x) => declared.add(x));
        if (n.t === 'for') declared.add(n.v);
        if (n.t === 'forin') { declared.add(n.v); if (n.i) declared.add(n.i); }
      });
    }

    // ---- the declaration statement: indicator(), strategy() or study()
    const meta = { title: 'Pine script', short: null, overlay: false, strategy: null, max: { label: 50, line: 50, box: 50, table: 50, linefill: 50 } };
    const declCall = prog.body.find((s) => s.t === 'expr' && s.e.t === 'call' && ['indicator', 'strategy', 'study', 'library'].includes(s.e.fn));
    if (!declCall) fail('A Pine script starts with indicator("Name"), strategy("Name") or study("Name")', { line: 1, col: 1 });
    {
      const c = declCall.e;
      if (c.fn === 'library') fail('This is a library: libraries can\'t run on a chart. Copy its functions into an indicator to use them', c);
      const pos = ['title', 'shorttitle', 'overlay', 'format', 'precision', 'scale'];
      const arg = (name) => { const k = pos.indexOf(name); const n = c.kw[name] || (k >= 0 ? c.args[k] : undefined); return n ? constOf(n) : { ok: false }; };
      const t = arg('title'); if (t.ok) meta.title = String(t.v);
      const s = arg('shorttitle'); if (s.ok) meta.short = String(s.v);
      const o = arg('overlay'); if (o.ok) meta.overlay = !!o.v;
      for (const k of ['label', 'line', 'box']) { const m = c.kw[`max_${k}s_count`] ? constOf(c.kw[`max_${k}s_count`]) : { ok: false }; if (m.ok) meta.max[k] = Math.max(1, Math.min(500, m.v)); }
      if (c.fn === 'strategy') {
        const kv = (k) => (c.kw[k] ? constOf(c.kw[k]) : { ok: false });
        const cap = kv('initial_capital'), qt = kv('default_qty_type'), qv = kv('default_qty_value'), ct = kv('commission_type'), cv = kv('commission_value'), sl = kv('slippage');
        let size = 100;
        if (qt.ok && qt.v === 'strategy.percent_of_equity') size = qv.ok ? qv.v : 100;
        else if (qt.ok || qv.ok) warn('Order size: the Strategy Tester uses a percentage of equity per trade (100% here); set it in the tester\'s Properties', c);
        let commission = 0;
        if (cv.ok && (!ct.ok || ct.v === 'strategy.commission.percent')) commission = cv.v;
        else if (cv.ok) warn('Commission: only a percentage commission is used; set it in the tester\'s Properties', c);
        meta.strategy = { rules: ['buy', 'sell', 'sellshort', 'cover'], capital: cap.ok ? cap.v : 10000, size, commission, stop: 0, target: 0, slippage: 0, pine: true };
        if (sl.ok && sl.v) warn('Slippage in ticks isn\'t used; set a percentage in the tester\'s Properties', c);
      }
    }

    // ---- inputs, plots and other outputs found in the script (Pine only allows them at the top level)
    const inputs = [], inputByNode = new Map(), usedKeys = new Set();
    const plots = [], fills = [], levels = [], shapes = [], bgs = [], candles = [], plotKeys = new Map();
    let bandFill = null, bandColor = null, nPlot = 0, alertKey = null;
    const declOf = new Map(); // variable name -> the call node it was assigned from (for fill())
    for (const st of prog.body) if (st.t === 'decl' && st.e.t === 'call') declOf.set(st.name, st.e);
    const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'input';
    const uniq = (k) => { let x = k, j = 2; while (usedKeys.has(x)) x = k + '_' + j++; usedKeys.add(x); return x; };
    const parentName = new Map();
    walk(prog.body, (n) => { if (n.t === 'decl' && n.e && n.e.t === 'call') parentName.set(n.e.id, n.name); });

    const argOf = (c, names, name) => { const k = names.indexOf(name); return c.kw[name] || (k >= 0 ? c.args[k] : undefined); };
    const SRC = ['open', 'high', 'low', 'close', 'hl2', 'hlc3', 'ohlc4', 'hlcc4', 'volume'];
    function registerInput(c) {
      const fnName = c.fn;
      const names = fnName === 'input' ? ['defval', 'title', 'type', 'minval', 'maxval', 'confirm', 'step', 'options', 'tooltip', 'inline', 'group']
        : fnName === 'input.int' || fnName === 'input.float' ? ['defval', 'title', 'minval', 'maxval', 'step', 'tooltip', 'inline', 'group', 'confirm', 'display', 'active']
          : ['defval', 'title', 'options', 'tooltip', 'inline', 'group', 'confirm', 'display', 'active'];
      // input.int(defval, title, options=[…]) can also take the options third
      let optNode = c.kw.options;
      const third = c.args[2];
      if (!optNode && third && third.t === 'tuple') optNode = third;
      const d = constOf(argOf(c, names, 'defval'));
      const title = constOf(argOf(c, names, 'title'));
      const label = title.ok && title.v ? String(title.v) : parentName.get(c.id) || 'Input';
      const key = uniq(slug(title.ok && title.v ? title.v : parentName.get(c.id) || 'in' + inputs.length));
      let kind = fnName.replace(/^input\.?/, '') || null;
      if (fnName === 'input') {
        const ty = c.kw.type ? constOf(c.kw.type) : (c.args[2] && c.args[2].t !== 'tuple' ? constOf(c.args[2]) : { ok: false });
        const map = { 'input.integer': 'int', 'input.float': 'float', 'input.bool': 'bool', 'input.string': 'string', 'input.source': 'source', 'input.resolution': 'timeframe', 'input.session': 'session', 'input.color': 'color', 'input.symbol': 'symbol', 'input.time': 'time', 'input.price': 'price' };
        kind = ty.ok ? map[ty.v] || null : null;
        if (!kind) kind = d.source ? 'source' : typeof d.v === 'boolean' ? 'bool' : typeof d.v === 'string' ? (/^(#|rgba)/.test(d.v) ? 'color' : 'string') : (() => { const dn = argOf(c, names, 'defval') || {}; return dn.isInt || (dn.t === 'un' && dn.e && dn.e.isInt); })() ? 'int' : 'float';
      }
      const opts = optNode ? constOf(optNode) : { ok: false };
      const mn = constOf(argOf(c, names, 'minval')), mx = constOf(argOf(c, names, 'maxval')), stp = constOf(argOf(c, names, 'step'));
      let inp;
      const dv = d.ok ? d.v : undefined;
      if (opts.ok && Array.isArray(opts.v)) inp = { key, label, type: 'select', options: opts.v.map(String), def: String(dv ?? opts.v[0]), conv: kind === 'int' || kind === 'float' ? 'num' : 'str' };
      else if (kind === 'int' || kind === 'float') {
        inp = { key, label, type: kind, def: typeof dv === 'number' && dv === dv ? dv : 0, conv: 'num' };
        if (mn.ok) inp.min = mn.v; if (mx.ok) inp.max = mx.v; if (stp.ok) inp.step = stp.v; else if (kind === 'float') inp.step = 0.1;
      } else if (kind === 'bool') inp = { key, label, type: 'select', options: ['true', 'false'], def: dv ? 'true' : 'false', conv: 'bool' };
      else if (kind === 'source') inp = { key, label, type: 'source', def: d.source && SRC.includes(dv) && dv !== 'volume' && dv !== 'hlcc4' ? dv : 'close', conv: 'src' };
      else if (kind === 'color') inp = { key, label, type: 'color', def: typeof dv === 'string' ? dv : '#2962FF', conv: 'str' };
      else if (kind === 'timeframe') inp = { key, label, type: 'select', options: ['', '1', '5', '15', '30', '60', '240', 'D', 'W', 'M'].concat(typeof dv === 'string' && !['', '1', '5', '15', '30', '60', '240', 'D', 'W', 'M'].includes(dv) ? [dv] : []), def: typeof dv === 'string' ? dv : '', conv: 'str', labels: { '': 'Chart' } };
      else if (kind === 'price') inp = { key, label, type: 'float', def: typeof dv === 'number' ? dv : 0, conv: 'num' };
      else if (kind === 'time') inp = { key, label, type: 'text', def: typeof dv === 'number' && dv === dv ? new Date(dv).toISOString().slice(0, 16).replace('T', ' ') : '', conv: 'time' };
      else if (kind === 'enum') fail('input.enum isn\'t supported yet', c);
      else inp = { key, label, type: 'text', def: dv === undefined || dv !== dv ? '' : String(dv), conv: 'str' };
      inputs.push(inp);
      inputByNode.set(c.id, inp);
    }
    const colorSpec = (node, fallback) => {
      if (!node) return { color: fallback, dyn: false };
      const c = constOf(node);
      if (c.ok && typeof c.v === 'string') return { color: c.v, dyn: false };
      if (c.ok && c.v !== c.v) return { color: 'rgba(0,0,0,0)', dyn: false };
      return { color: fallback, dyn: true };
    };
    const PALETTE = ['#2962FF', '#FF9800', '#9C27B0', '#00897B', '#F23645', '#4CAF50', '#E040FB', '#00BCD4'];
    const STYLE = {
      'plot.style_line': ['line', 'line'], 'plot.style_linebr': ['line', 'linebr'], 'plot.style_stepline': ['line', 'step'], 'plot.style_steplinebr': ['line', 'stepbr'],
      'plot.style_stepline_diamond': ['line', 'stepdia'], 'plot.style_histogram': ['histogram'], 'plot.style_columns': ['histogram'], 'plot.style_circles': ['dots'],
      'plot.style_cross': ['dots'], 'plot.style_area': ['line', 'line', 'area'], 'plot.style_areabr': ['line', 'linebr', 'area'],
      0: ['line', 'line'], 1: ['histogram'], 2: ['line', 'line'], 3: ['dots'], 4: ['dots'], 5: ['histogram'], 6: ['line', 'step'],
      line: ['line', 'line'], linebr: ['line', 'linebr'], stepline: ['line', 'step'], histogram: ['histogram'], columns: ['histogram'], circles: ['dots'], cross: ['dots'], area: ['line', 'line', 'area'],
    };
    let synth = 0;
    function registerOutput(c) {
      const k = nPlot++;
      // Pine v4's transp=… becomes color.new(color, transp)
      if (c.kw.transp) {
        const pos = { plot: 2, fill: 2, bgcolor: 0, plotshape: 4, plotchar: 4, plotcandle: 5, plotbar: 5 }[c.fn];
        const colorNode = c.kw.color || (pos !== undefined ? c.args[pos] : undefined);
        if (colorNode) {
          const wrapped = { t: 'call', fn: 'color.new', callee: { t: 'id', name: 'color.new' }, args: [colorNode, c.kw.transp], kw: {}, id: -(++synth), line: colorNode.line, col: colorNode.col };
          if (c.kw.color) c.kw.color = wrapped; else c.args[pos] = wrapped;
        }
        delete c.kw.transp;
      }
      const a = (names, name) => argOf(c, names, name);
      const cstr = (n, d) => { const x = constOf(n); return x.ok ? x.v : d; };
      switch (c.fn) {
        case 'plot': {
          const N = ['series', 'title', 'color', 'linewidth', 'style', 'trackprice', 'histbase', 'offset', 'join', 'editable', 'show_last', 'display', 'format', 'precision', 'force_overlay'];
          const key = 'p' + k, title = cstr(a(N, 'title'), 'Plot ' + (plots.filter((p) => !p.hidden).length + 1));
          const cs = colorSpec(a(N, 'color'), PALETTE[plots.length % PALETTE.length]);
          const st = STYLE[cstr(a(N, 'style'), 'plot.style_line')] || STYLE['plot.style_line'];
          const lw = cstr(a(N, 'linewidth'), 1), disp = cstr(a(N, 'display'), 'display.all');
          const pl = { key, name: String(title), color: cs.color, dynamic: cs.dyn, style: st[0], width: Math.max(0.5, Math.min(8, lw)), hidden: disp === 'display.none' || disp === 'display.data_window' || disp === 'display.status_line' };
          if (st[1]) pl.lineType = st[1];
          plots.push(pl);
          const info = { kind: 'plot', key, dyn: cs.dyn, offset: cstr(a(N, 'offset'), 0) };
          if (st[2] === 'area') { const base = cstr(a(N, 'histbase'), 0); info.areaBase = base; fills.push({ key: 'fa' + k, from: key, to: key + '_z', color: fadeColor(cs.color, 0.2) }); }
          plotKeys.set(c.id, info);
          return;
        }
        case 'hline': {
          const N = ['price', 'title', 'color', 'linestyle', 'linewidth', 'editable', 'display'];
          const pn = a(N, 'price'), pc = constOf(pn);
          const key = 'h' + k;
          if (pc.ok && !pc.input && typeof pc.v === 'number') { levels.push(pc.v); plotKeys.set(c.id, { kind: 'hline', key, value: pc.v, constant: true }); }
          else {
            const cs = colorSpec(a(N, 'color'), '#787B86');
            plots.push({ key, name: String(cstr(a(N, 'title'), 'Level')), color: cs.color, style: 'line', width: 1, lineType: 'line' });
            plotKeys.set(c.id, { kind: 'hline', key, constant: false });
          }
          return;
        }
        case 'fill': {
          const N = ['hline1', 'hline2', 'color', 'title', 'editable', 'fillgaps', 'display'];
          const ref = (n) => {
            if (!n) return null;
            if (n.t === 'call' && plotKeys.has(n.id)) return plotKeys.get(n.id);
            if (n.t === 'id' && declOf.has(n.name)) return plotKeys.get(declOf.get(n.name).id) || null;
            return null;
          };
          const r1 = ref(c.args[0] || c.kw.plot1 || c.kw.hline1), r2 = ref(c.args[1] || c.kw.plot2 || c.kw.hline2);
          if (!r1 || !r2) fail('fill() needs two plots or two hlines (variables that hold plot(…) or hline(…))', c);
          // gradient fill: fill(p1, p2, top_value, bottom_value, top_color, bottom_color)
          let colorNode = c.kw.color || c.args[2];
          if (c.kw.top_color || (c.args.length >= 6)) { colorNode = c.kw.top_color || c.args[4]; warn('Gradient fills are drawn in one color', c); }
          const cs = colorSpec(colorNode, 'rgba(41,98,255,0.1)');
          if (r1.constant && r2.constant && !cs.dyn && !bandFill) { bandFill = [r1.value, r2.value]; bandColor = cs.color; plotKeys.set(c.id, { kind: 'fill', band: true }); return; }
          const key = 'f' + k;
          fills.push({ key, from: r1.key, to: r2.key, color: cs.color, dynamic: cs.dyn });
          plotKeys.set(c.id, { kind: 'fill', key, dyn: cs.dyn, consts: [r1, r2].filter((r) => r.constant) });
          return;
        }
        case 'bgcolor': {
          const key = 'bg' + k;
          bgs.push({ key, offset: cstr(c.kw.offset || c.args[1], 0) });
          plotKeys.set(c.id, { kind: 'bg', key, offset: cstr(c.kw.offset || c.args[1], 0) });
          return;
        }
        case 'barcolor': warn('barcolor() isn\'t shown: candle colors come from Chart settings', c); plotKeys.set(c.id, { kind: 'skip' }); return;
        case 'plotshape': case 'plotchar': case 'plotarrow': {
          const N = c.fn === 'plotshape' ? ['series', 'title', 'style', 'location', 'color', 'offset', 'text', 'textcolor', 'editable', 'size', 'show_last', 'display']
            : c.fn === 'plotchar' ? ['series', 'title', 'char', 'location', 'color', 'offset', 'text', 'textcolor', 'editable', 'size', 'show_last', 'display']
              : ['series', 'title', 'colorup', 'colordown', 'offset', 'minheight', 'maxheight', 'editable', 'show_last', 'display'];
          const key = 's' + k;
          const title = String(cstr(a(N, 'title'), c.fn === 'plotarrow' ? 'Arrows' : 'Shape'));
          const location = c.fn === 'plotarrow' ? 'arrow' : cstr(a(N, 'location'), c.fn === 'plotchar' ? 'location.abovebar' : 'location.abovebar');
          const cs = c.fn === 'plotarrow' ? colorSpec(a(N, 'colorup'), '#089981') : colorSpec(a(N, 'color'), PALETTE[shapes.length % PALETTE.length]);
          const shape = {
            key, kind: c.fn, style: c.fn === 'plotshape' ? cstr(a(N, 'style'), 'shape.xcross') : c.fn === 'plotchar' ? 'char' : 'arrow', location,
            char: c.fn === 'plotchar' ? String(cstr(a(N, 'char'), '★')).slice(0, 2) : '', text: String(cstr(a(N, 'text'), '') ?? ''), textcolor: cstr(a(N, 'textcolor'), null),
            size: cstr(a(N, 'size'), 'size.auto'), color: cs.color, dyn: cs.dyn, offset: cstr(a(N, 'offset'), 0),
            colordown: c.fn === 'plotarrow' ? colorSpec(a(N, 'colordown'), '#F23645').color : null,
          };
          shapes.push(shape);
          plots.push({ key, name: title, text: shape.text || shape.char || '', color: cs.color, style: 'mark', hidden: true, position: /belowbar|bottom/.test(location) ? 'below' : 'above' });
          plotKeys.set(c.id, { kind: 'shape', key, dyn: cs.dyn, shape });
          return;
        }
        case 'plotcandle': case 'plotbar': {
          const N = c.fn === 'plotcandle' ? ['open', 'high', 'low', 'close', 'title', 'color', 'wickcolor', 'editable', 'show_last', 'bordercolor', 'display'] : ['open', 'high', 'low', 'close', 'title', 'color', 'editable', 'show_last', 'display'];
          const key = 'c' + k, cs = colorSpec(a(N, 'color'), null);
          const wc = c.fn === 'plotcandle' ? colorSpec(a(N, 'wickcolor'), null) : { color: null, dyn: false };
          candles.push({ key, bar: c.fn === 'plotbar', color: cs.color, dyn: cs.dyn, wick: wc.color, wickDyn: wc.dyn });
          const title = String(cstr(a(N, 'title'), c.fn === 'plotcandle' ? 'Candles' : 'Bars'));
          plots.push({ key: key + 'h', name: title + ' high', color: '#888', style: 'line', hidden: true }, { key: key + 'l', name: title + ' low', color: '#888', style: 'line', hidden: true }, { key: key + 'c', name: title, color: cs.color || '#888', style: 'line', hidden: true });
          plotKeys.set(c.id, { kind: 'candle', key, dyn: cs.dyn, wickDyn: wc.dyn });
          return;
        }
        case 'alertcondition': {
          const key = 'a' + k, title = cstr(c.kw.title || c.args[1], 'Alert condition');
          plots.push({ key, name: String(title), text: '', color: '#F5A623', style: 'mark', hidden: true, position: 'above' });
          plotKeys.set(c.id, { kind: 'alertcond', key });
          return;
        }
        case 'alert': {
          if (!alertKey) { alertKey = 'alert'; plots.push({ key: 'alert', name: 'alert() calls', text: '', color: '#F5A623', style: 'mark', hidden: true, position: 'above' }); }
          plotKeys.set(c.id, { kind: 'alert', key: 'alert' });
          return;
        }
      }
    }
    const OUT_FNS = new Set(['plot', 'hline', 'fill', 'bgcolor', 'barcolor', 'plotshape', 'plotchar', 'plotarrow', 'plotcandle', 'plotbar', 'alertcondition', 'alert']);
    // inputs anywhere (even inside functions); outputs in script order
    walk(prog.body, (n) => { if (n.t === 'call' && n.fn && (/^input(\.|$)/.test(n.fn)) && n.fn !== 'input.enum') registerInput(n); else if (n.t === 'call' && n.fn === 'input.enum') fail('input.enum isn\'t supported yet', n); });
    for (const fn of prog.fns.values()) walk(fn.body, (n) => { if (n.t === 'call' && n.fn && /^input(\.|$)/.test(n.fn)) registerInput(n); });
    const outOrder = [];
    walk(prog.body, (n) => { if (n.t === 'call' && OUT_FNS.has(n.fn)) outOrder.push(n); });
    for (const fn of prog.fns.values()) walk(fn.body, (n) => { if (n.t === 'call' && (n.fn === 'alert' || n.fn === 'alertcondition')) outOrder.push(n); else if (n.t === 'call' && OUT_FNS.has(n.fn)) fail(`${n.fn}() can only be used outside functions and blocks`, n); });
    outOrder.forEach(registerOutput);
    if (meta.strategy && !plots.length) { /* a strategy draws its trades: fine without plots */ }

    // ---------------------------------------------------------------- closures
    const C = makeCompiler(prog, { declared, inputByNode, plotKeys, warn, meta });
    const body = prog.body.filter((s) => !(s === declCall)).map((s) => C.stmt(s));
    const program = { body, prog, C };

    // ---------------------------------------------------------------- the indicator definition
    const definition = {
      id: 'script:' + scriptId, script: true, scriptId, pine: true,
      name: meta.title, short: meta.short || meta.title.split(/\s+/).slice(0, 3).join(' ').slice(0, 18),
      overlay: meta.overlay || !!meta.strategy, desc: meta.strategy ? 'Pine Script strategy' : 'Pine Script indicator',
      inputs: inputs.map(({ conv, labels, ...rest }) => rest), plots, fills, levels: levels.length ? levels : undefined, bandFill: bandFill || undefined,
      warnings,
      calc(bars, params, env) { return run(program, bars, params || {}, env || {}, { inputs, plotKeys, plots, fills, shapes, bgs, candles, meta, alertKey }); },
      paint: (g) => paintPine(g),
    };
    if (bandColor) definition.bandColor = bandColor;
    if (meta.strategy) definition.strategy = meta.strategy;
    return definition;
  }
  const fadeColor = (c, a) => { const [r, g, b] = parseColor(c); return rgba(r, g, b, a); };

  // ------------------------------------------------------------------ closures for statements and expressions
  function makeCompiler(prog, X) {
    const { declared, inputByNode, plotKeys, warn } = X;
    const fnCache = new Map();
    const ckey = (R, k) => (R.ctx ? R.ctx + k : k);

    const C = {
      block(b) {
        const fs = b.body.map((s) => C.stmt(s));
        if (fs.length === 1) return fs[0];
        return (R, S) => { let v = NaN; for (let k = 0; k < fs.length; k++) v = fs[k](R, S); return v; };
      },
      stmt(st) {
        switch (st.t) {
          case 'decl': {
            const key = '#' + st.id, e = C.expr(st.e), name = st.name, isVar = !!st.mode;
            const isInt = /int/.test(st.typ || '') && !/point/.test(st.typ || '');
            return (R, S) => {
              const k = ckey(R, key);
              let r = R.store.get(k);
              if (!r) { r = { v: NaN, hist: [], inited: false }; R.store.set(k, r); if (isVar) R.varRecs.push(r); }
              if (isVar) { if (!r.inited) { r.inited = true; r.v = e(R, S); } }
              else { let v = e(R, S); if (isInt && typeof v === 'number' && v === v) v = Math.trunc(v); r.v = v; r.hist[R.i] = v; }
              S.vars.set(name, r);
              return r.v;
            };
          }
          case 'tdecl': {
            const e = C.expr(st.e), names = st.names, base = '#' + st.id + '_';
            return (R, S) => {
              const v = e(R, S);
              if (!Array.isArray(v)) fail('The right side returns one value, but [ … ] = expects several (a tuple)', st);
              names.forEach((nm, k) => {
                if (nm === '_') return;
                const x = v[k] === undefined ? NaN : v[k];
                if (st.reassign) { const r = S.find(nm); if (!r) fail(`"${nm}" isn't declared yet`, st); r.v = x; r.hist[R.i] = x; return; }
                const kk = ckey(R, base + k);
                let r = R.store.get(kk);
                if (!r) { r = { v: NaN, hist: [] }; R.store.set(kk, r); }
                r.v = x; r.hist[R.i] = x;
                S.vars.set(nm, r);
              });
              return v;
            };
          }
          case 'assign': {
            const e = C.expr(st.e), [head, ...rest] = st.path, op = st.op;
            const combine = (a, b) => (op === ':=' ? b : arith(op[0], a, b, st));
            if (!rest.length) {
              return (R, S) => {
                const r = S.find(head);
                if (!r) fail(`"${head}" isn't declared yet: declare it first with "${head} = …"`, st);
                const v = combine(r.v, e(R, S));
                r.v = v; r.hist[R.i] = v;
                return v;
              };
            }
            return (R, S) => {
              const r = S.find(head);
              if (!r) fail(`"${head}" isn't declared yet`, st);
              let o = r.v;
              for (let k = 0; k < rest.length - 1; k++) o = field(o, rest[k], st);
              if (!(o instanceof UObj)) fail(`"${st.path.slice(0, -1).join('.')}" is na or not an object with fields`, st);
              const f = rest[rest.length - 1];
              const v = combine(o.f[f], e(R, S));
              o.f[f] = v;
              return v;
            };
          }
          case 'expr': return C.expr(st.e);
          case 'break': return () => { throw BRK; };
          case 'continue': return () => { throw CNT; };
          default: fail('Unexpected statement', st);
        }
      },
      expr(n) {
        switch (n.t) {
          case 'num': { const v = n.v; return () => v; }
          case 'str': { const v = n.v; return () => v; }
          case 'bool': { const v = n.v; return () => v; }
          case 'color': { const v = n.v; return () => v; }
          case 'id': return C.ident(n);
          case 'member': { const o = C.expr(n.obj), f = n.name; return (R, S) => field(o(R, S), f, n); }
          case 'tuple': { const fs = n.items.map(C.expr); return (R, S) => fs.map((f) => f(R, S)); }
          case 'un': {
            const e = C.expr(n.e);
            if (n.op === 'not') return (R, S) => !truthy(e(R, S));
            if (n.op === '-') return (R, S) => { const v = e(R, S); return typeof v === 'number' ? -v : NaN; };
            return e;
          }
          case 'bin': {
            const l = C.expr(n.l), r = C.expr(n.r), op = n.op;
            if (op === 'and') return (R, S) => truthy(l(R, S)) && truthy(r(R, S));
            if (op === 'or') return (R, S) => truthy(l(R, S)) || truthy(r(R, S));
            if (op === '==') return (R, S) => eq(l(R, S), r(R, S));
            if (op === '!=') return (R, S) => { const a = l(R, S), b = r(R, S); return isNa(a) || isNa(b) ? false : !eq(a, b); };
            if (op === '<') return (R, S) => l(R, S) < r(R, S);
            if (op === '>') return (R, S) => l(R, S) > r(R, S);
            if (op === '<=') return (R, S) => l(R, S) <= r(R, S);
            if (op === '>=') return (R, S) => l(R, S) >= r(R, S);
            return (R, S) => arith(op, l(R, S), r(R, S), n);
          }
          case 'tern': { const c = C.expr(n.c), a = C.expr(n.a), b = C.expr(n.b); return (R, S) => (truthy(c(R, S)) ? a(R, S) : b(R, S)); }
          case 'idx': return C.index(n);
          case 'call': return C.call(n);
          case 'if': {
            const c = C.expr(n.c), a = C.block(n.then), b = n.els ? C.block(n.els) : null;
            return (R, S) => (truthy(c(R, S)) ? a(R, new Scope(S)) : b ? b(R, new Scope(S)) : NaN);
          }
          case 'switch': {
            const subj = n.subj ? C.expr(n.subj) : null;
            const cases = n.cases.map((k) => ({ m: k.m ? C.expr(k.m) : null, body: C.block(k.body) }));
            return (R, S) => {
              const v = subj ? subj(R, S) : undefined;
              for (const k of cases) {
                if (!k.m || (subj ? eq(v, k.m(R, S)) : truthy(k.m(R, S)))) return k.body(R, new Scope(S));
              }
              return NaN;
            };
          }
          case 'for': {
            const from = C.expr(n.from), to = C.expr(n.to), by = n.by ? C.expr(n.by) : null, body = C.block(n.body), v = n.v;
            return (R, S) => {
              const a = num(from(R, S)), b = num(to(R, S));
              if (!isFinite(a) || !isFinite(b)) return NaN;
              let step = by ? Math.abs(num(by(R, S))) : 1;
              if (!(step > 0)) fail('A for loop\'s "by" step must be more than 0', n);
              if (b < a) step = -step;
              const sc = new Scope(S), r = { v: a, hist: [] };
              sc.vars.set(v, r);
              let last = NaN;
              for (let x = a; step > 0 ? x <= b + 1e-12 : x >= b - 1e-12; x += step) {
                if (--R.budget < 0) fail('This loop runs too long (more than 20 million steps in total)', n);
                r.v = x;
                try { last = body(R, new Scope(sc)); } catch (e) { if (e === BRK) break; if (e === CNT) continue; throw e; }
              }
              return last;
            };
          }
          case 'forin': {
            const arrF = C.expr(n.arr), body = C.block(n.body);
            return (R, S) => {
              const A = arrF(R, S);
              const list = A instanceof PArr ? A.a : A instanceof PMap ? [...A.m.keys()] : null;
              if (!list) fail('for … in needs an array', n);
              const sc = new Scope(S), rv = { v: NaN, hist: [] }, ri = { v: 0, hist: [] };
              sc.vars.set(n.v, rv);
              if (n.i) sc.vars.set(n.i, ri);
              let last = NaN;
              const items = list.slice();
              for (let k = 0; k < items.length; k++) {
                if (--R.budget < 0) fail('This loop runs too long', n);
                ri.v = k; rv.v = items[k];
                try { last = body(R, new Scope(sc)); } catch (e) { if (e === BRK) break; if (e === CNT) continue; throw e; }
              }
              return last;
            };
          }
          case 'while': {
            const c = C.expr(n.c), body = C.block(n.body);
            return (R, S) => {
              let last = NaN;
              while (truthy(c(R, S))) {
                if (--R.budget < 0) fail('This while loop runs too long (does its condition ever become false?)', n);
                try { last = body(R, new Scope(S)); } catch (e) { if (e === BRK) break; if (e === CNT) continue; throw e; }
              }
              return last;
            };
          }
          case 'block': return C.block(n);
          default: fail('Unexpected expression', n);
        }
      },
      ident(n) {
        const name = n.name, dot = name.indexOf('.'), head = dot < 0 ? name : name.slice(0, dot), rest = dot < 0 ? null : name.slice(dot + 1).split('.');
        const bv = BV[name], sc = STRAT_CONST[name];
        const constVal = sc !== undefined ? sc : !bv && dot > 0 && CONST_NS.has(head) && !BF[name] ? name : undefined;
        const builtin = bv ? (R) => bv(R, 0) : constVal !== undefined ? () => constVal : name === 'na' ? () => NaN : null;
        if (!declared.has(head)) {
          if (builtin) return builtin;
          if (prog.fns.has(name) || BF[name]) fail(`"${name}" is a function: call it with ( )`, n);
          const pool = [...declared, ...Object.keys(BV)];
          fail(`"${name}" isn't defined.${suggestFrom(name, pool)}`, n);
        }
        return (R, S) => {
          const r = S.find(head);
          if (r) { let v = r.v; if (rest) for (const f of rest) v = field(v, f, n); return v; }
          if (builtin) return builtin(R);
          fail(`"${name}" isn't defined here (it is declared later, or inside another block)`, n);
        };
      },
      index(n) {
        const off = C.expr(n.off), inner = n.e;
        const back = (R, S) => { const k = Math.round(num(off(R, S))); if (!(k >= 0)) fail('The [ ] history offset must be 0 or more', n); return k; };
        if (inner.t === 'id' && !inner.name.includes('.') && declared.has(inner.name)) {
          const name = inner.name, bv = BV[name];
          return (R, S) => {
            const k = back(R, S), r = S.find(name);
            if (r) { if (k === 0) return r.v; const v = r.hist[R.i - k]; return v === undefined ? NaN : v; }
            if (bv) return bv(R, k);
            fail(`"${name}" isn't defined here`, inner);
          };
        }
        if (inner.t === 'id' && BV[inner.name] && !declared.has(inner.name.split('.')[0])) {
          const bv = BV[inner.name];
          return (R, S) => bv(R, back(R, S));
        }
        const e = C.expr(inner), key = '^' + n.id;
        return (R, S) => {
          const kk = ckey(R, key);
          let h = R.store.get(kk);
          if (!h) R.store.set(kk, (h = []));
          const v = e(R, S);
          h[R.i] = v;
          const k = back(R, S);
          if (k === 0) return v;
          const p = h[R.i - k];
          return p === undefined ? NaN : p;
        };
      },
      args(n, names, va) {
        // positional + keyword arguments → closures in parameter order
        const slots = [];
        if (va) n.args.forEach((a, k) => { slots[k] = C.expr(a); });
        else {
          n.args.forEach((a, k) => { if (k >= names.length) fail(`Too many arguments for ${n.fn || 'this function'} (it takes ${names.length})`, a); slots[k] = C.expr(a); });
          for (const [k, v] of Object.entries(n.kw)) {
            const j = names.indexOf(k);
            if (j < 0) { if (k === 'when') continue; warn(`${n.fn}(): the argument "${k}" is ignored`, v); continue; }
            slots[j] = C.expr(v);
          }
        }
        return slots;
      },
      call(n) {
        const name = n.fn;
        if (!name) {
          // (expression).method(…)
          const objF = C.expr(n.callee.obj), m = n.callee.name;
          const argF = n.args.map(C.expr), kwF = Object.fromEntries(Object.entries(n.kw).map(([k, v]) => [k, C.expr(v)]));
          return (R, S) => callMethod(R, S, objF(R, S), m, argF, kwF, n);
        }
        const head = name.split('.')[0];
        if (name.includes('.') && declared.has(head)) {
          // a method on a variable: arr.push(x), myLine.set_x2(…), obj.field.method()
          const parts = name.split('.').slice(1), m = parts.pop();
          const argF = n.args.map(C.expr), kwF = Object.fromEntries(Object.entries(n.kw).map(([k, v]) => [k, C.expr(v)]));
          const fallback = BF[name] || prog.fns.has(name) ? C.call({ ...n, fn: '\u0000' + name }) : null;
          return (R, S) => {
            const r = S.find(head);
            if (!r) { if (fallback) return fallback(R, S); fail(`"${head}" isn't defined here`, n); }
            let v = r.v;
            for (const f of parts) v = field(v, f, n);
            return callMethod(R, S, v, m, argF, kwF, n);
          };
        }
        const fname = name.startsWith('\u0000') ? name.slice(1) : name;
        // the script's own functions
        if (prog.fns.has(fname)) return C.userCall(n, prog.fns.get(fname));
        // user-defined types: Type.new(…), Type.copy(obj)
        const dot = fname.lastIndexOf('.');
        if (dot > 0 && prog.types.has(fname.slice(0, dot))) {
          const T = prog.types.get(fname.slice(0, dot)), what = fname.slice(dot + 1);
          if (what === 'new') {
            const slots = C.args(n, T.fields.map((f) => f.name), false), defs = T.fields.map((f) => (f.def ? C.expr(f.def) : null));
            return (R, S) => { const f = {}; T.fields.forEach((fd, k) => { f[fd.name] = slots[k] ? slots[k](R, S) : defs[k] ? defs[k](R, S) : NaN; }); return new UObj(T.name, f); };
          }
          if (what === 'copy') { const a = C.expr(n.args[0]); return (R, S) => { const o = a(R, S); return o instanceof UObj ? new UObj(o.type, { ...o.f }) : NaN; }; }
        }
        // inputs
        if (inputByNode.has(n.id)) return C.input(n, inputByNode.get(n.id));
        // outputs
        if (plotKeys.has(n.id)) return C.output(n, plotKeys.get(n.id));
        if (fname === 'indicator' || fname === 'strategy' || fname === 'study') return () => NaN;
        if (fname === 'request.security' || fname === 'security') return C.security(n);
        if (fname.startsWith('strategy.')) { const f = STRATEGY[fname.slice(9)]; if (f) return C.strategy(n, f); }
        if (fname === 'runtime.error') { const a = C.expr(n.args[0] || n.kw.message); return (R, S) => fail(String(a(R, S)), n); }
        if (fname in NOT_YET) fail(NOT_YET[fname] || `${fname} isn't supported`, n);
        if (fname.startsWith('request.')) fail(`${fname} isn't supported`, n);
        const spec = BF[fname] || BF[ALIAS[fname]];
        if (!spec) fail(`Unknown function "${fname}".${suggestFrom(fname, [...Object.keys(BF), ...prog.fns.keys()])}`, n);
        const slots = C.args({ ...n, fn: fname }, spec.p, spec.va), key = '@' + n.id, stf = spec.st, f = spec.f;
        const lazy = spec.lazy;
        // A ta.* call that didn't run on every candle (inside an if, or only on the last candle) catches up
        // on the candles it missed when its arguments have a history to read (close, a variable, a number),
        // so ta.rsi(close, 14) inside "if barstate.islast" still gives the RSI.
        const replay = stf ? C.replayers(n, spec) : null;
        return (R, S) => {
          let st;
          if (stf) {
            const kk = ckey(R, key); st = R.store.get(kk); if (!st) R.store.set(kk, (st = {}));
            const from = st.$at === undefined ? 0 : st.$at + 1;
            if (replay && from < R.i) {
              const now = R.i;
              for (let j = Math.max(from, now - 5000); j < now; j++) {
                R.i = j;
                const back = now - j;
                try { f(R, replay.map((g) => (g ? g(R, S, back) : undefined)), st, n); } catch (e) { /* history the function can't use: skip */ }
              }
              R.i = now;
            }
            st.$at = R.i;
          }
          const a = new Array(slots.length);
          for (let k = 0; k < slots.length; k++) a[k] = slots[k] ? (lazy && lazy.includes(k) ? slots[k] : slots[k](R, S)) : undefined;
          return f(R, a, st, n);
        };
      },
      // getters (R, S, barsBack) for a call's arguments, or null if one has no history to read
      replayers(n, spec) {
        if (spec.va) return null;
        const nodes = [];
        n.args.forEach((x, k) => { nodes[k] = x; });
        for (const [k, v] of Object.entries(n.kw)) { const j = spec.p.indexOf(k); if (j >= 0) nodes[j] = v; }
        const gs = [];
        for (let k = 0; k < nodes.length; k++) {
          const x = nodes[k];
          if (!x) { gs[k] = null; continue; }
          const c = constOf(x);
          if (c.ok && !c.source && !c.input) { const v = c.v; gs[k] = () => v; continue; }
          if (x.t === 'id' && !x.name.includes('.') && declared.has(x.name)) {
            const name = x.name, bv = BV[name];
            gs[k] = (R, S, back) => { const r = S.find(name); if (r) { const v = r.hist[R.i]; return v === undefined ? (back === 0 ? r.v : NaN) : v; } return bv ? bv(R, 0) : NaN; };
            continue;
          }
          if (x.t === 'id' && BV[x.name]) { const bv = BV[x.name]; gs[k] = (R) => bv(R, 0); continue; }
          if (x.t === 'call' && inputByNode.has(x.id)) { const g = C.input(x, inputByNode.get(x.id)); gs[k] = (R) => g(R); continue; }
          return null;
        }
        return gs;
      },
      userFn(fn) {
        let c = fnCache.get(fn);
        if (!c) {
          c = { params: fn.params.map((p) => ({ name: p.name, def: p.def ? C.expr(p.def) : null })), body: null };
          fnCache.set(fn, c);
          c.body = C.block(fn.body);
        }
        return c;
      },
      invoke(R, S, fn, vals, n) {
        const c = C.userFn(fn);
        if (++R.depth > 60) fail(`"${fn.name}" calls functions too deeply (recursion isn't allowed in Pine)`, n);
        const prev = R.ctx;
        R.ctx = prev + '/' + n.id;
        const sc = new Scope(R.global);
        try {
          c.params.forEach((p, k) => {
            let v = vals[k];
            if (v === undefined) v = p.def ? p.def(R, sc) : NaN;
            const kk = R.ctx + '#p' + k;
            let r = R.store.get(kk);
            if (!r) { r = { v: NaN, hist: [] }; R.store.set(kk, r); }
            r.v = v; r.hist[R.i] = v;
            sc.vars.set(p.name, r);
          });
          return c.body(R, sc);
        } finally { R.ctx = prev; R.depth--; }
      },
      userCall(n, fn) {
        const names = fn.params.map((p) => p.name), slots = [];
        n.args.forEach((a, k) => { if (k >= names.length) fail(`${fn.name}() takes ${names.length} argument${names.length === 1 ? '' : 's'}`, a); slots[k] = C.expr(a); });
        for (const [k, v] of Object.entries(n.kw)) { const j = names.indexOf(k); if (j < 0) fail(`${fn.name}() has no parameter "${k}"`, v); slots[j] = C.expr(v); }
        return (R, S) => C.invoke(R, S, fn, names.map((_, k) => (slots[k] ? slots[k](R, S) : undefined)), n);
      },
      input(n, inp) {
        const key = inp.key;
        return (R) => {
          let v = R.params[key];
          if (v === undefined || v === null || v === '') v = v === '' && inp.conv === 'str' ? '' : inp.def;
          switch (inp.conv) {
            case 'num': return num(+v);
            case 'bool': return v === true || v === 'true';
            case 'src': { const g = BV[v] || BV.close; return g(R, 0); }
            case 'time': { const t = Date.parse(String(v).replace(' ', 'T') + 'Z'); return isNaN(t) ? NaN : t; }
            default: return v;
          }
        };
      },
      output(n, info) {
        const get = (names, name) => { const k = names.indexOf(name); const x = n.kw[name] || (k >= 0 ? n.args[k] : undefined); return x ? C.expr(x) : null; };
        const clr = (c) => (isNa(c) ? 'rgba(0,0,0,0)' : c);
        switch (info.kind) {
          case 'plot': {
            const s = get(['series'], 'series'), col = info.dyn ? get(['series', 'title', 'color'], 'color') : null, key = info.key;
            return (R, S) => {
              const v = s(R, S);
              R.out[key][R.i] = typeof v === 'boolean' ? (v ? 1 : 0) : num(v);
              if (col) R.out[key + '$c'][R.i] = clr(col(R, S));
              return { plot: key };
            };
          }
          case 'hline': {
            if (info.constant) return () => ({ hline: info.key });
            const s = get(['price'], 'price'), key = info.key;
            return (R, S) => { R.out[key][R.i] = num(s(R, S)); return { hline: key }; };
          }
          case 'fill': {
            if (!info.dyn) return () => NaN;
            const col = n.kw.color ? C.expr(n.kw.color) : n.kw.top_color ? C.expr(n.kw.top_color) : n.args.length >= 6 ? C.expr(n.args[4]) : C.expr(n.args[2]);
            const key = info.key;
            return (R, S) => { R.out[key + '$c'][R.i] = clr(col(R, S)); return NaN; };
          }
          case 'bg': {
            const col = get(['color'], 'color'), key = info.key;
            return (R, S) => { const c = col(R, S); R.out[key][R.i] = isNa(c) ? null : c; return NaN; };
          }
          case 'skip': return () => NaN;
          case 'shape': {
            const sh = info.shape, s = get(['series'], 'series'), key = info.key;
            const col = info.dyn ? (sh.kind === 'plotarrow' ? null : get(['series', 'title', sh.kind === 'plotchar' ? 'char' : 'style', 'location', 'color'], 'color')) : null;
            const abs = sh.location === 'location.absolute';
            return (R, S) => {
              const v = s(R, S);
              if (sh.kind === 'plotarrow') { const x = num(v); R.out[key][R.i] = x === x && x !== 0 ? 1 : 0; R.out[key + '$v'][R.i] = x; return NaN; }
              const on = abs ? !isNa(v) && v !== false : truthy(v);
              R.out[key][R.i] = on ? 1 : 0;
              if (abs) R.out[key + '$y'][R.i] = num(v);
              if (col) R.out[key + '$c'][R.i] = clr(col(R, S));
              return NaN;
            };
          }
          case 'candle': {
            const N = ['open', 'high', 'low', 'close', 'title', 'color', 'wickcolor'];
            const o = get(N, 'open'), h = get(N, 'high'), l = get(N, 'low'), c = get(N, 'close'), col = info.dyn ? get(N, 'color') : null, wc = info.wickDyn ? get(N, 'wickcolor') : null, key = info.key;
            return (R, S) => {
              const i = R.i;
              R.out[key + 'o'][i] = num(o(R, S)); R.out[key + 'h'][i] = num(h(R, S)); R.out[key + 'l'][i] = num(l(R, S)); R.out[key + 'c'][i] = num(c(R, S));
              if (col) R.out[key + '$col'][i] = col(R, S);
              if (wc) R.out[key + '$wick'][i] = wc(R, S);
              return NaN;
            };
          }
          case 'alertcond': {
            const c = get(['condition'], 'condition'), key = info.key;
            return (R, S) => { R.out[key][R.i] = truthy(c(R, S)) ? 1 : 0; return NaN; };
          }
          case 'alert': {
            const msg = get(['message'], 'message');
            return (R, S) => { if (R.isSub) return NaN; R.out.alert[R.i] = 1; if (msg) (R.out.alert$m || (R.out.alert$m = []))[R.i] = String(msg(R, S)); return NaN; };
          }
        }
        return () => NaN;
      },
      security(n) {
        const N = ['symbol', 'timeframe', 'expression', 'gaps', 'lookahead', 'ignore_invalid_symbol', 'currency', 'calc_bars_count'];
        const get = (name) => { const k = N.indexOf(name); const x = n.kw[name] || (k >= 0 ? n.args[k] : undefined); return x ? C.expr(x) : null; };
        const sym = get('symbol'), tf = get('timeframe'), expr = get('expression'), gaps = get('gaps'), look = get('lookahead');
        if (!expr) fail('request.security needs an expression', n);
        return (R, S) => {
          if (R.isSub) { const v = expr(R, S); (R.captures[n.id] || (R.captures[n.id] = []))[R.i] = v; return v; }
          const sv = sym ? sym(R, S) : '';
          if (sv && !sameSymbol(R, String(sv))) fail(`request.security: data for another symbol (${sv}) isn't supported yet; only this chart's symbol on other timeframes`, n);
          const T = parseTf(tf ? tf(R, S) : '', R);
          if (!T) fail(`request.security: "${tf(R, S)}" isn't a timeframe Baizak Charts understands`, n);
          if (T.ms < R.interval * 0.999) fail(`request.security: a lower timeframe (${T.period}) than the chart's needs request.security_lower_tf, which isn't supported yet`, n);
          if (T.ms <= R.interval * 1.001 && T.unit === R.tf.unit) return expr(R, S);
          const sub = R.subRun(T);
          const vals = sub.captures[n.id] || [], j = sub.map[R.i];
          const lookOn = look && look(R, S) === 'barmerge.lookahead_on', gapsOn = gaps && gaps(R, S) === 'barmerge.gaps_on';
          const lastOfPeriod = R.i === R.n - 1 || sub.map[R.i + 1] !== j;
          if (gapsOn && !lastOfPeriod) return NaN;
          const v = lookOn || lastOfPeriod ? vals[j] : vals[j - 1];
          if (v !== undefined) return v;
          const any = vals.find((x) => x !== undefined);
          return Array.isArray(any) ? any.map(() => NaN) : NaN;
        };
      },
      strategy(n, spec) {
        const slots = C.args({ ...n, fn: 'strategy.' + spec.name }, spec.p, false);
        const when = n.kw.when ? C.expr(n.kw.when) : null;
        return (R, S) => {
          if (R.isSub || !R.strat) return NaN;
          if (when && !truthy(when(R, S))) return NaN;
          const a = slots.map((f) => (f ? f(R, S) : undefined));
          return spec.f(R, a, n);
        };
      },
    };

    function callMethod(R, S, v, m, argF, kwF, n) {
      const args = argF.map((f) => f(R, S));
      // the script's own methods (method name(Type self, …) =>)
      const tname = v instanceof UObj ? v.type : v instanceof PArr ? 'array' : v instanceof PMap ? 'map' : v && v.kind ? v.kind : typeof v === 'string' ? 'string' : typeof v === 'number' ? 'float' : '';
      const um = prog.fns.get('method:' + m + ':' + tname) || prog.fns.get('method:' + m);
      if (um) {
        const names = um.params.map((p) => p.name), vals = [v, ...args];
        for (const [k, f] of Object.entries(kwF)) { const j = names.indexOf(k); if (j >= 0) vals[j] = f(R, S); }
        return C.invoke(R, S, um, vals, n);
      }
      const ns = v instanceof PArr ? 'array' : v instanceof PMap ? 'map' : v && v.kind ? v.kind : typeof v === 'string' ? 'str' : null;
      if (!ns) {
        if (isNa(v)) fail(`Can't call .${m}() on na (the object or array hasn't been created yet)`, n);
        fail(`.${m}() doesn't work on this value`, n);
      }
      const spec = BF[ns + '.' + m];
      if (!spec) fail(`${ns}.${m}() isn't a known function.${suggestFrom(ns + '.' + m, Object.keys(BF).filter((k) => k.startsWith(ns + '.')))}`, n);
      const a = [v, ...args];
      for (const [k, f] of Object.entries(kwF)) { const j = spec.p.indexOf(k); if (j >= 0) a[j] = f(R, S); }
      let st;
      if (spec.st) { const kk = ckey(R, '@' + n.id); st = R.store.get(kk); if (!st) R.store.set(kk, (st = {})); }
      return spec.f(R, a, st, n);
    }
    function field(v, f, n) {
      if (v instanceof UObj) { if (!(f in v.f)) fail(`"${v.type}" has no field "${f}"`, n); return v.f[f]; }
      if (isNa(v)) fail(`Can't read ".${f}" of na (the object hasn't been created yet)`, n);
      if (v && v.kind && f in v) return v[f];
      fail(`This value has no field "${f}"`, n);
    }
    C.field = field;
    return C;
  }

  function eq(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a === b;
    if (isNa(a) || isNa(b)) return false;
    return a === b;
  }
  function arith(op, a, b, n) {
    if (op === '+' && (typeof a === 'string' || typeof b === 'string')) return (isNa(a) ? '' : String(a)) + (isNa(b) ? '' : String(b));
    const x = num(a), y = num(b);
    switch (op) {
      case '+': return x + y;
      case '-': return x - y;
      case '*': return x * y;
      case '/': return fin(x / y);
      case '%': return fin(x % y);
    }
    fail(`Unknown operator ${op}`, n);
  }
  const sameSymbol = (R, s) => { const a = s.toUpperCase().split(':').pop(), b = String(R.symbol || '').toUpperCase().split(':').pop(); return !b || a === b || a === String(R.ticker || '').toUpperCase(); };

  // ------------------------------------------------------------------ strategy orders
  // A small mirror of the Strategy Tester (same rules: orders from one close fill at the next open, stops
  // and targets inside the candle, stop first) so strategy.position_size and friends are right while the
  // script runs. The tester itself replays the signals this produces ($buy, $sell, $sellshort, $cover,
  // and $stop / $limit levels from strategy.exit).
  const STRATEGY = {};
  const sdef = (name, p, f) => { STRATEGY[name] = { name, p, f }; };
  const dirOf = (d) => (d === 'long' || d === 'strategy.long' || d === true ? 1 : d === 'short' || d === 'strategy.short' || d === false ? -1 : 0);
  sdef('entry', ['id', 'direction', 'qty', 'limit', 'stop', 'oca_name', 'oca_type', 'comment', 'alert_message', 'disable_alert'], (R, [id, d]) => {
    const s = R.strat, dir = dirOf(d);
    if (!dir) return NaN;
    if (s.pos === dir && !(s.pend && s.pend.exit)) return NaN; // already in that direction (pyramiding isn't simulated)
    if (s.pend && s.pend.enter === dir) return NaN;
    R.out[dir > 0 ? '$buy' : '$sellshort'][R.i] = 1;
    s.pend = { exit: s.pos !== 0 && s.pos !== dir, enter: dir, name: String(id) };
    return NaN;
  });
  const closeAll = (R) => {
    const s = R.strat;
    if (s.pend && s.pend.enter && !s.pos) { R.out[s.pend.enter > 0 ? '$buy' : '$sellshort'][R.i] = 0; s.pend = null; return; }
    if (!s.pos) return;
    R.out[s.pos > 0 ? '$sell' : '$cover'][R.i] = 1;
    s.pend = { exit: true, enter: 0 };
  };
  sdef('close', ['id', 'comment', 'qty', 'qty_percent', 'alert_message', 'immediately', 'disable_alert'], (R, [id]) => { const s = R.strat; if (s.pos && (id === undefined || String(id) === s.name || !s.name)) closeAll(R); return NaN; });
  sdef('close_all', ['comment', 'alert_message', 'immediately', 'disable_alert'], (R) => { closeAll(R); return NaN; });
  sdef('exit', ['id', 'from_entry', 'qty', 'qty_percent', 'profit', 'limit', 'loss', 'stop', 'trail_price', 'trail_points', 'trail_offset', 'oca_name', 'comment', 'comment_profit', 'comment_loss', 'comment_trailing', 'alert_message', 'alert_profit', 'alert_loss', 'alert_trailing', 'disable_alert'], (R, a) => {
    const [, , , , profit, limit, loss, stop] = a;
    R.strat.exit = { profit: num(profit), limit: num(limit), loss: num(loss), stop: num(stop) };
    if ([a[8], a[9], a[10]].some((x) => x !== undefined && !isNa(x))) R.warnOnce('Trailing stops in strategy.exit aren\'t simulated yet');
    return NaN;
  });
  sdef('cancel', ['id'], (R) => { R.strat.exit = null; return NaN; });
  sdef('cancel_all', [], (R) => { R.strat.exit = null; return NaN; });
  sdef('order', ['id', 'direction', 'qty', 'limit', 'stop', 'oca_name', 'oca_type', 'comment', 'alert_message', 'disable_alert'], (R, [id, d]) => {
    const s = R.strat, dir = dirOf(d);
    if (!dir) return NaN;
    if (s.pos === -dir) { R.out[dir > 0 ? '$cover' : '$sell'][R.i] = 1; s.pend = { exit: true, enter: 0 }; }
    else if (!s.pos) { R.out[dir > 0 ? '$buy' : '$sellshort'][R.i] = 1; s.pend = { exit: false, enter: dir, name: String(id) }; }
    return NaN;
  });
  const sv = (name, f) => { BV['strategy.' + name] = (R) => (R.strat ? f(R.strat, R) : NaN); };
  sv('position_size', (s) => s.pos * s.qty);
  sv('position_avg_price', (s) => (s.pos ? s.avg : NaN));
  sv('position_entry_name', (s) => (s.pos ? s.name : ''));
  sv('opentrades', (s) => (s.pos ? 1 : 0));
  sv('closedtrades', (s) => s.closed);
  sv('wintrades', (s) => s.wins); sv('losstrades', (s) => s.losses); sv('eventrades', () => 0);
  sv('equity', (s, R) => s.cash + (s.pos ? (R.bars[R.i].c - s.avg) * s.qty * s.pos : 0));
  sv('netprofit', (s) => s.cash - s.capital);
  sv('openprofit', (s, R) => (s.pos ? (R.bars[R.i].c - s.avg) * s.qty * s.pos : 0));
  sv('grossprofit', (s) => s.gp); sv('grossloss', (s) => s.gl);
  sv('initial_capital', (s) => s.capital);
  sv('max_drawdown', (s) => s.maxdd);
  sv('position_entry_bar_index', (s) => (s.pos ? s.entryBar : NaN));
  BV['strategy.long'] = () => 'long'; BV['strategy.short'] = () => 'short';

  // Stop loss / take profit inside one candle. Brackets already working at the open fill at the open when
  // it gapped past either level (a gap above a long's target is a take profit, not a stop). Inside the
  // candle the order of the high and the low is unknown, so when both levels are touched the stop counts
  // first. A bracket placed during the candle (fromOpen false) can't use that candle's earlier open.
  function bracketExit(long, b, stop, target, fromOpen) {
    const s = stop > 0, t = target > 0;
    if (fromOpen) {
      if (s && (long ? b.o <= stop : b.o >= stop)) return { price: b.o, stop: true };
      if (t && (long ? b.o >= target : b.o <= target)) return { price: b.o, stop: false };
    }
    if (s && (long ? b.l <= stop : b.h >= stop)) return { price: stop, stop: true };
    if (t && (long ? b.h >= target : b.l <= target)) return { price: target, stop: false };
    return null;
  }
  function stratBegin(R) {
    const s = R.strat, b = R.bars[R.i];
    const fee = (s.commission || 0) / 100;
    const open = (dir, price) => { s.qty = (s.cash * Math.min(s.size, 100)) / 100 / (price * (1 + fee)); s.pos = dir; s.avg = price; s.entryBar = R.i; s.cash -= s.qty * price * fee; };
    const close = (price) => {
      const g = (price - s.avg) * s.qty * s.pos, c = s.qty * price * fee;
      s.cash += g - c; s.closed++;
      if (g - c > 0) { s.wins++; s.gp += g - c; } else { s.losses++; s.gl -= g - c; }
      s.pos = 0; s.qty = 0; s.avg = NaN; s.exit = null; s.levels = null;
    };
    if (s.pend) {
      const p = s.pend, lv = s.levels, ex = s.exit; s.pend = null;
      if (p.exit && s.pos) close(b.o);
      // levels worked out at the last close for this new position (strategy.exit with profit/loss in ticks)
      if (p.enter && !s.pos) { open(p.enter, b.o); s.name = p.name || ''; s.levels = lv; s.exit = ex; }
    }
    if (s.pos && s.levels) {
      const x = bracketExit(s.pos > 0, b, s.levels.stop, s.levels.limit, true);
      if (x) close(x.price);
    }
    const eq = s.cash + (s.pos ? (b.c - s.avg) * s.qty * s.pos : 0);
    s.peak = Math.max(s.peak, eq); s.maxdd = Math.max(s.maxdd, s.peak - eq);
  }
  function stratEnd(R) {
    const s = R.strat, i = R.i;
    if (!s.exit) { s.levels = null; return; }
    // the entry price the levels are measured from: the open position, or a pending entry's next open
    // for a pending entry (or reversal) the new position, measured from the next open; else the open position
    const newPos = !!(s.pend && s.pend.enter), dir = newPos ? s.pend.enter : s.pend && s.pend.exit ? 0 : s.pos;
    if (!dir) { s.levels = null; return; }
    const entry = newPos ? (R.bars[i + 1] ? R.bars[i + 1].o : NaN) : s.avg;
    const e = s.exit, tick = R.mintick;
    let stop = e.stop, limit = e.limit;
    if (!(stop > 0) && e.loss === e.loss) stop = entry - dir * e.loss * tick;
    if (!(limit > 0) && e.profit === e.profit) limit = entry + dir * e.profit * tick;
    s.levels = { stop: stop > 0 ? stop : NaN, limit: limit > 0 ? limit : NaN };
    R.out.$stop[i] = s.levels.stop; R.out.$limit[i] = s.levels.limit;
  }

  // ------------------------------------------------------------------ running a script over candles
  function makeRuntime(program, bars, params, env, plan, isSub) {
    const n = Math.min(bars.length, MAX_BARS);
    const B = bars.length > MAX_BARS ? bars.slice(bars.length - MAX_BARS) : bars;
    const interval = env.interval || inferInterval(B);
    const sym = String(env.symbol || '');
    const ticker = sym.split(':').pop().replace(/^[A-Z]+_/, '');
    const quotes = ['USDT', 'USDC', 'FDUSD', 'BUSD', 'USD', 'EUR', 'BTC', 'ETH', 'BNB', 'TRY', 'JPY', 'GBP'];
    const quote = quotes.find((q) => ticker.endsWith(q) && ticker.length > q.length) || 'USD';
    const R = {
      bars: B, n, i: 0, params, interval, tf: tfOfInterval(interval), live: env.live !== false, tzOffset: 0,
      symbol: sym, ticker, prefix: sym.includes(':') ? sym.split(':')[0] : '', quote, base: ticker.slice(0, ticker.length - quote.length) || ticker,
      symType: /USDT|USDC|BTC|ETH/.test(ticker) ? 'crypto' : 'stock', mintick: env.mintick || inferMintick(B),
      store: new Map(), varRecs: [], ctx: '', depth: 0, budget: LOOP_BUDGET, cache: {}, global: new Scope(null), out: {},
      objs: { label: [], line: [], box: [], table: [], linefill: [] }, objSeq: 0, maxObjs: plan.meta.max, isSub: !!isSub, captures: {}, subs: new Map(),
      strat: null, warns: [],
    };
    R.warnOnce = (m) => { if (!R.warns.includes(m)) R.warns.push(m); };
    R.subRun = (T) => {
      let s = R.subs.get(T.period);
      if (!s) {
        const rs = resample(B, T);
        const sub = makeRuntime(program, rs.bars, params, { ...env, interval: T.ms }, plan, true);
        runBars(program, sub);
        s = { captures: sub.captures, map: rs.map };
        R.subs.set(T.period, s);
      }
      return s;
    };
    // output arrays
    const arr = () => new Array(n).fill(NaN);
    for (const pl of plan.plots) R.out[pl.key] = pl.style === 'mark' ? new Array(n).fill(0) : arr();
    for (const [, info] of plan.plotKeys) {
      if (info.kind === 'plot' && info.dyn) R.out[info.key + '$c'] = new Array(n).fill(null);
      if (info.kind === 'plot' && info.areaBase !== undefined) R.out[info.key + '_z'] = new Array(n).fill(info.areaBase);
      if (info.kind === 'hline' && info.constant) R.out[info.key] = new Array(n).fill(info.value);
      if (info.kind === 'fill' && info.dyn) R.out[info.key + '$c'] = new Array(n).fill(null);
      if (info.kind === 'bg') R.out[info.key] = new Array(n).fill(null);
      if (info.kind === 'shape') { if (info.dyn) R.out[info.key + '$c'] = new Array(n).fill(null); if (info.shape.location === 'location.absolute') R.out[info.key + '$y'] = arr(); if (info.shape.kind === 'plotarrow') R.out[info.key + '$v'] = arr(); }
      if (info.kind === 'candle') { for (const k of 'ohlc') R.out[info.key + k] = arr(); R.out[info.key + '$col'] = new Array(n).fill(null); R.out[info.key + '$wick'] = new Array(n).fill(null); }
    }
    if (plan.meta.strategy && !isSub) {
      for (const k of ['$buy', '$sell', '$sellshort', '$cover']) R.out[k] = new Array(n).fill(0);
      R.out.$stop = arr(); R.out.$limit = arr();
      const st = plan.meta.strategy, cap = num(params.__capital) || st.capital || 10000;
      R.strat = { pos: 0, qty: 0, avg: NaN, name: '', pend: null, exit: null, levels: null, cash: cap, capital: cap, size: st.size || 100, commission: st.commission || 0, closed: 0, wins: 0, losses: 0, gp: 0, gl: 0, peak: cap, maxdd: 0, entryBar: NaN };
    }
    return R;
  }
  function runBars(program, R) {
    const body = program.body;
    for (let i = 0; i < R.n; i++) {
      R.i = i;
      if (R.strat) stratBegin(R);
      const S = R.global;
      for (let k = 0; k < body.length; k++) {
        try { body[k](R, S); } catch (e) {
          if (e === BRK || e === CNT) fail('break and continue can only be used inside a loop', { line: 1, col: 1 });
          if (e instanceof PineError) { if (!e.barInfo) { e.barInfo = true; e.message += ` (on candle ${i + 1} of ${R.n})`; } throw e; }
          if (e instanceof RangeError) throw new PineError('The script ran out of room (too deep or too large): ' + e.message, 1, 1);
          throw e;
        }
      }
      for (let k = 0; k < R.varRecs.length; k++) { const r = R.varRecs[k]; r.hist[i] = r.v; }
      if (R.strat) stratEnd(R);
    }
  }
  function run(program, bars, params, env, plan) {
    if (!bars || !bars.length) return {};
    const R = makeRuntime(program, bars, params, env, plan, false);
    runBars(program, R);
    const out = R.out, n = R.n;
    // offsets: plot(…, offset=2) shifts the series right
    const shift = (a, k) => { if (!k || !a) return a; const b = new Array(a.length).fill(a[0] === 0 || a[0] === 1 ? 0 : NaN); for (let i = 0; i < a.length; i++) { const j = i + k; if (j >= 0 && j < a.length) b[j] = a[i]; } return b; };
    for (const [, info] of plan.plotKeys) {
      if ((info.kind === 'plot' || info.kind === 'bg') && info.offset) { out[info.key] = shift(out[info.key], info.offset); if (out[info.key + '$c']) out[info.key + '$c'] = shift(out[info.key + '$c'], info.offset); }
      if (info.kind === 'shape' && info.shape.offset) for (const s of ['', '$c', '$y', '$v']) if (out[info.key + s]) out[info.key + s] = shift(out[info.key + s], info.shape.offset);
    }
    // the script ran on the last MAX_BARS candles: pad the front
    if (bars.length > n) for (const k of Object.keys(out)) if (Array.isArray(out[k])) out[k] = new Array(bars.length - n).fill(k.includes('$') ? null : NaN).concat(out[k]);
    const pad = bars.length - n;
    out.$pine = {
      shapes: plan.shapes, bgs: plan.bgs, candles: plan.candles, pad,
      objs: { label: R.objs.label.slice(), line: R.objs.line.slice(), box: R.objs.box.slice(), linefill: R.objs.linefill.slice(), table: R.objs.table.slice() },
      warns: R.warns,
    };
    return out;
  }

  // ------------------------------------------------------------------ drawing what plots can't: shapes, labels, lines, boxes, tables, backgrounds
  const SIZE = { 'size.tiny': 7, 'size.small': 10, 'size.normal': 14, 'size.large': 20, 'size.huge': 28, 'size.auto': 10 };
  const FONT = { 'size.tiny': 9, 'size.small': 11, 'size.normal': 12, 'size.large': 15, 'size.huge': 20, 'size.auto': 11 };
  function paintPine(g) {
    const pine = g.out && g.out.$pine;
    if (!pine) return;
    const { ctx, out, bars, a, b, xAt, yOf, right, top, height, spacing } = g;
    const lo = Math.max(0, a - 1), hi = Math.min(bars.length - 1, b + 1), pad = pine.pad || 0;
    const xOf = (x, xloc) => (xloc === 'bt' ? g.xOfTime(x) : xAt(x + pad));
    ctx.save();
    ctx.beginPath(); ctx.rect(0, top, right, height); ctx.clip();
    // backgrounds
    for (const bg of pine.bgs) {
      const arr = out[bg.key];
      if (!arr) continue;
      for (let i = lo; i <= hi; i++) { const c = arr[i]; if (!c) continue; ctx.fillStyle = c; ctx.fillRect(Math.floor(xAt(i) - spacing / 2), top, Math.ceil(spacing) + 1, height); }
    }
    // plotcandle / plotbar
    for (const cd of pine.candles) {
      const O = out[cd.key + 'o'], H = out[cd.key + 'h'], L = out[cd.key + 'l'], Cc = out[cd.key + 'c'], col = out[cd.key + '$col'], wk = out[cd.key + '$wick'];
      if (!O) continue;
      const w = Math.max(1, Math.floor(spacing * 0.7));
      for (let i = lo; i <= hi; i++) {
        if (!(O[i] === O[i] && H[i] === H[i] && L[i] === L[i] && Cc[i] === Cc[i])) continue;
        const up = Cc[i] >= O[i], c = (col && col[i]) || cd.color || (up ? '#089981' : '#F23645');
        if (c === 'rgba(0,0,0,0)') continue;
        const x = Math.round(xAt(i)) + 0.5;
        ctx.strokeStyle = (wk && wk[i]) || cd.wick || c; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, yOf(H[i])); ctx.lineTo(x, yOf(L[i])); ctx.stroke();
        if (cd.bar) { ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(x - w / 2, yOf(O[i])); ctx.lineTo(x, yOf(O[i])); ctx.moveTo(x, yOf(Cc[i])); ctx.lineTo(x + w / 2, yOf(Cc[i])); ctx.stroke(); continue; }
        const y0 = yOf(Math.max(O[i], Cc[i])), y1 = yOf(Math.min(O[i], Cc[i]));
        ctx.fillStyle = c; ctx.fillRect(Math.round(x - w / 2), Math.round(y0), w, Math.max(1, Math.round(y1 - y0)));
      }
    }
    // line fills, boxes, lines
    const O = pine.objs;
    for (const f of O.linefill) {
      const l1 = f.l1, l2 = f.l2;
      if (!l1 || !l2 || l1.del || l2.del || !f.color) continue;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(xOf(l1.x1, l1.xloc), yOf(l1.y1)); ctx.lineTo(xOf(l1.x2, l1.xloc), yOf(l1.y2)); ctx.lineTo(xOf(l2.x2, l2.xloc), yOf(l2.y2)); ctx.lineTo(xOf(l2.x1, l2.xloc), yOf(l2.y1));
      ctx.closePath(); ctx.fill();
    }
    const dash = (s, w) => ctx.setLineDash(s === 'line.style_dashed' ? [6 * Math.max(1, w / 2), 4] : s === 'line.style_dotted' ? [1.5, 3] : []);
    for (const bx of O.box) {
      if ([bx.left, bx.top, bx.right, bx.bottom].some((v) => v !== v)) continue;
      let x0 = xOf(bx.left, bx.xloc), x1 = xOf(bx.right, bx.xloc);
      if (bx.extend === 'extend.right' || bx.extend === 'extend.both') x1 = right;
      if (bx.extend === 'extend.left' || bx.extend === 'extend.both') x0 = 0;
      const y0 = yOf(bx.top), y1 = yOf(bx.bottom);
      if (bx.bgcolor) { ctx.fillStyle = bx.bgcolor; ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); }
      if (bx.border_color && bx.border_width > 0) { ctx.strokeStyle = bx.border_color; ctx.lineWidth = bx.border_width; dash(bx.border_style, bx.border_width); ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); ctx.setLineDash([]); }
      if (bx.text) {
        ctx.fillStyle = bx.text_color || '#FFF'; ctx.font = `${FONT[bx.text_size] || 11}px ${g.font}`; ctx.textBaseline = 'middle';
        ctx.textAlign = bx.text_halign === 'text.align_left' ? 'left' : bx.text_halign === 'text.align_right' ? 'right' : 'center';
        const tx = ctx.textAlign === 'left' ? Math.min(x0, x1) + 4 : ctx.textAlign === 'right' ? Math.max(x0, x1) - 4 : (x0 + x1) / 2;
        const ty = bx.text_valign === 'text.align_top' ? Math.min(y0, y1) + 8 : bx.text_valign === 'text.align_bottom' ? Math.max(y0, y1) - 8 : (y0 + y1) / 2;
        ctx.fillText(bx.text, tx, ty);
      }
    }
    for (const ln of O.line) {
      if ([ln.x1, ln.y1, ln.x2, ln.y2].some((v) => v !== v) || !ln.color) continue;
      let x1 = xOf(ln.x1, ln.xloc), y1 = yOf(ln.y1), x2 = xOf(ln.x2, ln.xloc), y2 = yOf(ln.y2);
      const ext = ln.extend;
      if (ext && ext !== 'extend.none' && x2 !== x1) {
        const k = (y2 - y1) / (x2 - x1);
        if (ext === 'extend.right' || ext === 'extend.both') { const xr = x2 >= x1 ? right : 0; y2 = y1 + k * (xr - x1); x2 = xr; }
        if (ext === 'extend.left' || ext === 'extend.both') { const xl = x2 >= x1 ? 0 : right; y1 = y1 + k * (xl - x1); x1 = xl; }
      }
      ctx.strokeStyle = ln.color; ctx.lineWidth = Math.max(1, ln.width); dash(ln.style, ln.width);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.setLineDash([]);
      if (/arrow/.test(ln.style || '')) {
        const head = (xa, ya, xb, yb) => { const ang = Math.atan2(yb - ya, xb - xa), s = 6 + ln.width * 2; ctx.fillStyle = ln.color; ctx.beginPath(); ctx.moveTo(xb, yb); ctx.lineTo(xb - s * Math.cos(ang - 0.45), yb - s * Math.sin(ang - 0.45)); ctx.lineTo(xb - s * Math.cos(ang + 0.45), yb - s * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill(); };
        if (ln.style === 'line.style_arrow_right' || ln.style === 'line.style_arrow_both') head(x1, y1, x2, y2);
        if (ln.style === 'line.style_arrow_left' || ln.style === 'line.style_arrow_both') head(x2, y2, x1, y1);
      }
    }
    // plotshape / plotchar / plotarrow
    const B = g.chart && g.chart._dispBars ? g.chart._dispBars() : bars;
    for (const sh of pine.shapes) {
      const on = out[sh.key], cols = out[sh.key + '$c'], ys = out[sh.key + '$y'], vs = out[sh.key + '$v'];
      if (!on) continue;
      const base = sh.size === 'size.auto' ? Math.max(5, Math.min(12, spacing * 0.6)) : SIZE[sh.size] || 10;
      for (let i = lo; i <= hi; i++) {
        if (!on[i]) continue;
        const x = xAt(i), bb = B[i];
        let color = (cols && cols[i]) || sh.color;
        if (!color || color === 'rgba(0,0,0,0)') continue;
        if (sh.kind === 'plotarrow') {
          const v = vs[i], up = v > 0;
          color = up ? sh.color : sh.colordown;
          const y = up ? yOf(bb.l) + 4 : yOf(bb.h) - 4, len = 14 + Math.min(20, Math.abs(v) * 2), dir = up ? 1 : -1;
          ctx.fillStyle = color; ctx.beginPath();
          ctx.moveTo(x, y); ctx.lineTo(x - 5, y + dir * 7); ctx.lineTo(x - 2, y + dir * 7); ctx.lineTo(x - 2, y + dir * len); ctx.lineTo(x + 2, y + dir * len); ctx.lineTo(x + 2, y + dir * 7); ctx.lineTo(x + 5, y + dir * 7);
          ctx.closePath(); ctx.fill();
          continue;
        }
        const loc = sh.location, gap = 4 + base / 2;
        let y;
        if (loc === 'location.belowbar') y = yOf(bb.l) + gap;
        else if (loc === 'location.top') y = top + gap;
        else if (loc === 'location.bottom') y = top + height - gap;
        else if (loc === 'location.absolute') y = yOf(ys[i]);
        else y = yOf(bb.h) - gap;
        drawShape(ctx, sh.style, x, y, base, color, sh.char, g.font, loc === 'location.belowbar' || loc === 'location.bottom');
        if (sh.text) {
          ctx.fillStyle = sh.textcolor || color; ctx.font = `${FONT['size.small']}px ${g.font}`; ctx.textAlign = 'center';
          const below = loc === 'location.belowbar' || loc === 'location.bottom';
          sh.text.split('\\n').concat().forEach((t, k, all) => { ctx.textBaseline = below ? 'top' : 'bottom'; ctx.fillText(t, x, below ? y + base / 2 + 3 + k * 12 : y - base / 2 - 3 - (all.length - 1 - k) * 12); });
        }
      }
    }
    // labels
    for (const lb of O.label) {
      if (lb.x !== lb.x) continue;
      const x = xOf(lb.x, lb.xloc);
      let y;
      if (lb.yloc === 'yloc.abovebar' || lb.yloc === 'yloc.belowbar') { const bi = lb.xloc === 'bt' ? g.chart.timeToIndex(lb.x) : lb.x + pad; const bb = B[Math.max(0, Math.min(B.length - 1, Math.round(bi)))]; if (!bb) continue; y = yOf(lb.yloc === 'yloc.abovebar' ? bb.h : bb.l); }
      else { if (lb.y !== lb.y) continue; y = yOf(lb.y); }
      drawLabel(ctx, lb, x, y, g.font);
    }
    ctx.restore();
    // tables sit in a corner of the pane, over everything
    for (const t of O.table) drawTable(ctx, t, g, top, height, right);
  }
  function drawShape(ctx, style, x, y, s, color, ch, font, below) {
    ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
    const h = s / 2;
    ctx.beginPath();
    switch (style) {
      case 'shape.triangleup': ctx.moveTo(x, y - h); ctx.lineTo(x + h, y + h); ctx.lineTo(x - h, y + h); ctx.closePath(); ctx.fill(); return;
      case 'shape.triangledown': ctx.moveTo(x, y + h); ctx.lineTo(x + h, y - h); ctx.lineTo(x - h, y - h); ctx.closePath(); ctx.fill(); return;
      case 'shape.arrowup': ctx.moveTo(x, y - h); ctx.lineTo(x + h, y); ctx.lineTo(x + h / 3, y); ctx.lineTo(x + h / 3, y + h); ctx.lineTo(x - h / 3, y + h); ctx.lineTo(x - h / 3, y); ctx.lineTo(x - h, y); ctx.closePath(); ctx.fill(); return;
      case 'shape.arrowdown': ctx.moveTo(x, y + h); ctx.lineTo(x + h, y); ctx.lineTo(x + h / 3, y); ctx.lineTo(x + h / 3, y - h); ctx.lineTo(x - h / 3, y - h); ctx.lineTo(x - h / 3, y); ctx.lineTo(x - h, y); ctx.closePath(); ctx.fill(); return;
      case 'shape.circle': ctx.arc(x, y, h, 0, Math.PI * 2); ctx.fill(); return;
      case 'shape.square': ctx.fillRect(x - h, y - h, s, s); return;
      case 'shape.diamond': ctx.moveTo(x, y - h); ctx.lineTo(x + h, y); ctx.lineTo(x, y + h); ctx.lineTo(x - h, y); ctx.closePath(); ctx.fill(); return;
      case 'shape.cross': ctx.moveTo(x - h, y); ctx.lineTo(x + h, y); ctx.moveTo(x, y - h); ctx.lineTo(x, y + h); ctx.stroke(); return;
      case 'shape.flag': ctx.moveTo(x - h, y + h); ctx.lineTo(x - h, y - h); ctx.lineTo(x + h, y - h / 2); ctx.lineTo(x - h, y); ctx.stroke(); ctx.fill(); return;
      case 'shape.labelup': case 'shape.labeldown': {
        const w = s * 1.4, up = style === 'shape.labelup';
        ctx.moveTo(x, up ? y - h - 4 : y + h + 4); ctx.lineTo(x + 4, up ? y - h : y + h); ctx.lineTo(x + w / 2, up ? y - h : y + h); ctx.lineTo(x + w / 2, up ? y + h : y - h);
        ctx.lineTo(x - w / 2, up ? y + h : y - h); ctx.lineTo(x - w / 2, up ? y - h : y + h); ctx.lineTo(x - 4, up ? y - h : y + h); ctx.closePath(); ctx.fill(); return;
      }
      case 'char': ctx.font = `${Math.round(s * 1.2)}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ch || '★', x, y); return;
      default: ctx.moveTo(x - h, y - h); ctx.lineTo(x + h, y + h); ctx.moveTo(x + h, y - h); ctx.lineTo(x - h, y + h); ctx.stroke(); // xcross
    }
  }
  function drawLabel(ctx, lb, x, y, font) {
    const fs = FONT[lb.size] || 12, lines = String(lb.text || '').split('\n');
    ctx.font = `${fs}px ${font}`;
    const w = Math.max(...lines.map((t) => ctx.measureText(t).width)) + 12, hgt = lines.length * (fs + 3) + 6;
    const style = lb.style || 'label.style_label_down';
    let bx = x - w / 2, by;
    const ptr = 6;
    if (style === 'label.style_none') {
      ctx.fillStyle = lb.textcolor || '#FFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      lines.forEach((t, k) => ctx.fillText(t, x, y + (k - (lines.length - 1) / 2) * (fs + 3)));
      return;
    }
    if (/label_up|labelup|arrowup|triangleup/.test(style)) by = y + ptr;
    else if (/label_left/.test(style)) { bx = x + ptr; by = y - hgt / 2; }
    else if (/label_right/.test(style)) { bx = x - w - ptr; by = y - hgt / 2; }
    else if (/label_center|circle|square|diamond|cross|xcross|flag/.test(style)) by = y - hgt / 2;
    else by = y - hgt - ptr;
    const bg = lb.color && lb.color !== 'rgba(0,0,0,0)' ? lb.color : null;
    if (bg) {
      ctx.fillStyle = bg;
      ctx.beginPath();
      const r = 3;
      ctx.moveTo(bx + r, by); ctx.lineTo(bx + w - r, by); ctx.quadraticCurveTo(bx + w, by, bx + w, by + r); ctx.lineTo(bx + w, by + hgt - r); ctx.quadraticCurveTo(bx + w, by + hgt, bx + w - r, by + hgt);
      ctx.lineTo(bx + r, by + hgt); ctx.quadraticCurveTo(bx, by + hgt, bx, by + hgt - r); ctx.lineTo(bx, by + r); ctx.quadraticCurveTo(bx, by, bx + r, by); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      if (/label_up/.test(style)) { ctx.moveTo(x, y); ctx.lineTo(x - ptr, by + 0.5); ctx.lineTo(x + ptr, by + 0.5); }
      else if (/label_left/.test(style)) { ctx.moveTo(x, y); ctx.lineTo(bx + 0.5, y - ptr); ctx.lineTo(bx + 0.5, y + ptr); }
      else if (/label_right/.test(style)) { ctx.moveTo(x, y); ctx.lineTo(bx + w - 0.5, y - ptr); ctx.lineTo(bx + w - 0.5, y + ptr); }
      else if (/label_down/.test(style)) { ctx.moveTo(x, y); ctx.lineTo(x - ptr, by + hgt - 0.5); ctx.lineTo(x + ptr, by + hgt - 0.5); }
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = lb.textcolor || '#FFF';
    ctx.textBaseline = 'middle';
    ctx.textAlign = lb.textalign === 'text.align_left' ? 'left' : lb.textalign === 'text.align_right' ? 'right' : 'center';
    const tx = ctx.textAlign === 'left' ? bx + 6 : ctx.textAlign === 'right' ? bx + w - 6 : bx + w / 2;
    lines.forEach((t, k) => ctx.fillText(t, tx, by + 3 + (fs + 3) * k + (fs + 3) / 2));
  }
  function drawTable(ctx, t, g, top, height, right) {
    if (!t.cells.size) return;
    let cols = 0, rows = 0;
    for (const k of t.cells.keys()) { const [c, r] = k.split(',').map(Number); cols = Math.max(cols, c + 1); rows = Math.max(rows, r + 1); }
    cols = Math.min(cols, Math.max(1, t.cols || cols)); rows = Math.min(rows, Math.max(1, t.rows || rows));
    ctx.save();
    const fsz = (c) => FONT[c.size] || 11;
    const widths = new Array(cols).fill(0), hs = new Array(rows).fill(0);
    for (const [k, c] of t.cells) {
      const [ci, ri] = k.split(',').map(Number); if (ci >= cols || ri >= rows) continue;
      ctx.font = `${fsz(c)}px ${g.font}`;
      const ls = String(c.text).split('\n');
      widths[ci] = Math.max(widths[ci], ...ls.map((x) => ctx.measureText(x).width + 12));
      hs[ri] = Math.max(hs[ri], ls.length * (fsz(c) + 3) + 6);
    }
    for (let r = 0; r < rows; r++) hs[r] = hs[r] || 18;
    for (let c = 0; c < cols; c++) widths[c] = widths[c] || 12;
    const W = widths.reduce((s, x) => s + x, 0), H = hs.reduce((s, x) => s + x, 0), m = 8;
    const pos = t.position || 'position.top_right';
    const x0 = /left/.test(pos) ? m : /center/.test(pos) && !/middle_left|middle_right/.test(pos) ? (right - W) / 2 : right - W - m;
    const y0 = /^position\.top/.test(pos) ? top + m + (/right/.test(pos) ? 0 : 22) : /^position\.bottom/.test(pos) ? top + height - H - m : top + (height - H) / 2;
    if (t.bgcolor) { ctx.fillStyle = t.bgcolor; ctx.fillRect(x0, y0, W, H); }
    let y = y0;
    for (let r = 0; r < rows; r++) {
      let x = x0;
      for (let c = 0; c < cols; c++) {
        const cell = t.cells.get(c + ',' + r);
        if (cell) {
          if (cell.bgcolor) { ctx.fillStyle = cell.bgcolor; ctx.fillRect(x, y, widths[c], hs[r]); }
          ctx.fillStyle = cell.text_color || g.textColor; ctx.font = `${fsz(cell)}px ${g.font}`; ctx.textBaseline = 'middle';
          ctx.textAlign = cell.halign === 'text.align_left' ? 'left' : cell.halign === 'text.align_right' ? 'right' : 'center';
          const tx = ctx.textAlign === 'left' ? x + 6 : ctx.textAlign === 'right' ? x + widths[c] - 6 : x + widths[c] / 2;
          const ls = String(cell.text).split('\n');
          ls.forEach((s, k) => ctx.fillText(s, tx, y + 3 + (fsz(cell) + 3) * (k + 0.5)));
        }
        if (t.border_color && t.border_width) { ctx.strokeStyle = t.border_color; ctx.lineWidth = t.border_width; ctx.strokeRect(x + 0.5, y + 0.5, widths[c], hs[r]); }
        x += widths[c];
      }
      y += hs[r];
    }
    if (t.frame_color && t.frame_width) { ctx.strokeStyle = t.frame_color; ctx.lineWidth = t.frame_width; ctx.strokeRect(x0 + 0.5, y0 + 0.5, W, H); }
    ctx.restore();
  }

  Object.assign(P, { compile, parseTf, tfOfInterval, resample });
})(typeof window !== 'undefined' ? window : globalThis);
