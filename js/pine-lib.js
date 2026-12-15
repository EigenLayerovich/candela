/* Baizak Charts — Pine Script® engine: the built-in library (ta.*, math.*, str.*, color.*, array.*, map.*,
 * input.*, timeframe/syminfo/barstate values and the drawing objects). See js/pine.js for the overview.
 *
 * Every ta.* call keeps its own state for its call site (`st`), and that state moves forward once per
 * candle: calling the same function twice on one candle (in a loop, say) recomputes that candle instead
 * of advancing twice. */
(function (root) {
  'use strict';
  const P = root.PineScript;
  const { PineError, parseColor, rgba, PCOLORS } = P;
  const fail = (msg, at) => { throw new PineError(msg, at && at.line, at && at.col); };

  const isNa = (v) => v === undefined || v === null || (typeof v === 'number' && v !== v);
  const truthy = (v) => v === true || (typeof v === 'number' && v === v && v !== 0);
  const num = (v) => (typeof v === 'number' ? v : v === true ? 1 : v === false ? 0 : NaN);
  const fin = (v) => (v === v && v !== Infinity && v !== -Infinity ? v : NaN);
  const intArg = (v, what, at, min = 0) => {
    const n = Math.round(num(v));
    if (!(n >= min)) fail(`${what} must be a number of at least ${min}${isNa(v) ? ' (it is na)' : ''}`, at);
    return n;
  };

  // ------------------------------------------------------------------ per-call-site state helpers
  // A buffer of the values a call site saw, one per candle (the history of its argument).
  class Buf {
    constructor() { this.b = []; this.at = -1; }
    push(R, v) { if (this.at === R.i) this.b[this.b.length - 1] = v; else { this.b.push(v); this.at = R.i; } return this.b; }
  }
  const buf = (st, k) => st[k] || (st[k] = new Buf());
  // value `back` bars ago in a buffer (0 = now)
  const ago = (b, back) => (back < b.length ? b[b.length - 1 - back] : NaN);

  // Exponential smoothing seeded with an SMA, like the app's own EMA/RMA. State is committed once per candle.
  class Smooth {
    constructor() { this.at = -1; this.v = NaN; this.n = 0; this.s = 0; this.bv = NaN; this.bn = 0; this.bs = 0; }
    step(R, x, len, alpha) {
      if (this.at !== R.i) { this.bv = this.v; this.bn = this.n; this.bs = this.s; this.at = R.i; }
      if (x !== x) { this.v = this.bv; this.n = this.bn; this.s = this.bs; return NaN; }
      if (this.bn < len) { this.n = this.bn + 1; this.s = this.bs + x; this.v = this.n >= len ? this.s / len : NaN; return this.v; }
      this.n = this.bn; this.s = this.bs; this.v = alpha * x + (1 - alpha) * this.bv; return this.v;
    }
  }
  const sm = (st, k) => st[k] || (st[k] = new Smooth());
  // a value carried from candle to candle (prev = the committed value of the last candle)
  class Carry {
    constructor(init) { this.at = -1; this.v = init; this.b = init; }
    get(R) { if (this.at !== R.i) { this.b = this.v; this.at = R.i; } return this.b; }
    set(v) { this.v = v; return v; }
  }
  const carry = (st, k, init) => st[k] || (st[k] = new Carry(init));

  function smaOf(b, len) {
    if (!(len >= 1) || b.length < len) return NaN;
    let s = 0;
    for (let j = b.length - len; j < b.length; j++) { const v = b[j]; if (v !== v) return NaN; s += v; }
    return s / len;
  }
  function wmaOf(b, len) {
    if (!(len >= 1) || b.length < len) return NaN;
    let s = 0, w = 0;
    for (let k = 0; k < len; k++) { const v = b[b.length - len + k]; if (v !== v) return NaN; s += v * (k + 1); w += k + 1; }
    return s / w;
  }
  function stdevOf(b, len, biased = true) {
    if (!(len >= 1) || b.length < len) return NaN;
    const m = smaOf(b, len);
    if (m !== m) return NaN;
    let s = 0;
    for (let j = b.length - len; j < b.length; j++) s += (b[j] - m) ** 2;
    return Math.sqrt(s / (biased ? len : Math.max(1, len - 1)));
  }
  function extreme(b, len, hi) {
    if (!(len >= 1) || b.length < len) return [NaN, NaN];
    let best = NaN, at = -1;
    for (let k = 0; k < len; k++) {
      const v = b[b.length - 1 - k];
      if (v !== v) continue;
      if (best !== best || (hi ? v > best : v < best)) { best = v; at = k; }
    }
    return [best, at < 0 ? NaN : -at];
  }
  const sumOf = (b, len) => { if (!(len >= 1) || b.length < len) return NaN; let s = 0; for (let j = b.length - len; j < b.length; j++) { if (b[j] !== b[j]) return NaN; s += b[j]; } return s; };

  // ------------------------------------------------------------------ tables
  const BF = Object.create(null); // functions: { p: param names, f(R, args, st, node), va, lazy, st }
  const BV = Object.create(null); // values: (R, back) → value
  const def = (names, params, f, opt = {}) => { for (const n of names.split(' ')) BF[n] = { p: params, f, ...opt }; };
  const val = (names, f) => { for (const n of names.split(' ')) BV[n] = f; };

  // ------------------------------------------------------------------ candles, time, bar state
  const bar = (R, back) => R.bars[R.i - back];
  const field = (k) => (R, back) => { const b = bar(R, back); return b ? b[k] : NaN; };
  val('open', field('o')); val('high', field('h')); val('low', field('l')); val('close', field('c'));
  val('volume', (R, back) => { const b = bar(R, back); return b ? (b.v ?? NaN) : NaN; });
  val('hl2', (R, back) => { const b = bar(R, back); return b ? (b.h + b.l) / 2 : NaN; });
  val('hlc3', (R, back) => { const b = bar(R, back); return b ? (b.h + b.l + b.c) / 3 : NaN; });
  val('ohlc4', (R, back) => { const b = bar(R, back); return b ? (b.o + b.h + b.l + b.c) / 4 : NaN; });
  val('hlcc4', (R, back) => { const b = bar(R, back); return b ? (b.h + b.l + 2 * b.c) / 4 : NaN; });
  val('time time_tradingday', (R, back) => { const b = bar(R, back); return b ? b.t : NaN; });
  val('time_close', (R, back) => { const b = bar(R, back); return b ? b.t + R.interval : NaN; });
  val('timenow', () => Date.now());
  val('bar_index', (R, back) => (R.i - back >= 0 ? R.i - back : NaN));
  val('last_bar_index', (R) => R.n - 1);
  val('last_bar_time', (R) => (R.n ? R.bars[R.n - 1].t : NaN));
  const utc = (R, back) => { const b = bar(R, back); return b ? new Date(b.t + R.tzOffset) : null; };
  val('year', (R, k) => { const d = utc(R, k); return d ? d.getUTCFullYear() : NaN; });
  val('month', (R, k) => { const d = utc(R, k); return d ? d.getUTCMonth() + 1 : NaN; });
  val('dayofmonth', (R, k) => { const d = utc(R, k); return d ? d.getUTCDate() : NaN; });
  val('dayofweek', (R, k) => { const d = utc(R, k); return d ? d.getUTCDay() + 1 : NaN; });
  val('hour', (R, k) => { const d = utc(R, k); return d ? d.getUTCHours() : NaN; });
  val('minute', (R, k) => { const d = utc(R, k); return d ? d.getUTCMinutes() : NaN; });
  val('second', (R, k) => { const d = utc(R, k); return d ? d.getUTCSeconds() : NaN; });
  val('weekofyear', (R, k) => { const d = utc(R, k); if (!d) return NaN; const j = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return Math.ceil(((d - j) / 864e5 + j.getUTCDay() + 1) / 7); });
  ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].forEach((d, k) => val('dayofweek.' + d, () => k + 1));
  val('barstate.isfirst', (R) => R.i === 0);
  val('barstate.islast', (R) => R.i === R.n - 1);
  val('barstate.isconfirmed', (R) => R.i < R.n - 1 || !R.live);
  val('barstate.isrealtime', (R) => R.i === R.n - 1 && R.live);
  val('barstate.ishistory', (R) => R.i < R.n - 1 || !R.live);
  val('barstate.isnew', () => true);
  val('barstate.islastconfirmedhistory', (R) => (R.live ? R.i === R.n - 2 : R.i === R.n - 1));
  val('na', () => NaN);
  val('math.pi', () => Math.PI); val('math.e', () => Math.E); val('math.phi', () => 1.618033988749895); val('math.rphi', () => 0.618033988749895);

  val('syminfo.ticker', (R) => R.ticker); val('syminfo.tickerid', (R) => R.symbol); val('syminfo.root', (R) => R.ticker);
  val('syminfo.prefix', (R) => R.prefix); val('syminfo.description', (R) => R.ticker);
  val('syminfo.mintick', (R) => R.mintick); val('syminfo.pointvalue', () => 1);
  val('syminfo.currency', (R) => R.quote); val('syminfo.basecurrency', (R) => R.base);
  val('syminfo.type', (R) => R.symType); val('syminfo.timezone', () => 'Etc/UTC'); val('syminfo.session', () => '24x7');
  val('syminfo.volumetype', () => 'base'); val('syminfo.minmove', () => 1); val('syminfo.pricescale', (R) => Math.round(1 / R.mintick));

  val('timeframe.period timeframe.main_period', (R) => R.tf.period);
  val('timeframe.multiplier', (R) => R.tf.mult);
  val('timeframe.isintraday', (R) => R.tf.unit === 'S' || R.tf.unit === 'm');
  val('timeframe.isminutes', (R) => R.tf.unit === 'm');
  val('timeframe.isseconds', (R) => R.tf.unit === 'S');
  val('timeframe.isdaily', (R) => R.tf.unit === 'D');
  val('timeframe.isweekly', (R) => R.tf.unit === 'W');
  val('timeframe.ismonthly', (R) => R.tf.unit === 'M');
  val('timeframe.isdwm', (R) => 'DWM'.includes(R.tf.unit));
  val('timeframe.isticks', () => false);

  // series that only depend on the candles: computed once per run
  const once = (name, calc) => val(name, (R, back) => { let a = R.cache[name]; if (!a) a = R.cache[name] = calc(R.bars); return R.i - back >= 0 ? a[R.i - back] : NaN; });
  const trueRange = (B, i, handleNa) => {
    const b = B[i];
    if (i === 0) return handleNa ? b.h - b.l : NaN;
    const pc = B[i - 1].c;
    return Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc));
  };
  once('ta.tr tr', (B) => B.map((_, i) => trueRange(B, i, false)));
  once('ta.obv obv', (B) => { let s = 0; return B.map((b, i) => (i ? (s += b.c > B[i - 1].c ? b.v : b.c < B[i - 1].c ? -b.v : 0) : (s = 0))); });
  once('ta.accdist accdist', (B) => { let s = 0; return B.map((b) => (s += b.h === b.l ? 0 : (((b.c - b.l) - (b.h - b.c)) / (b.h - b.l)) * b.v)); });
  once('ta.pvt pvt', (B) => { let s = 0; return B.map((b, i) => (i ? (s += ((b.c - B[i - 1].c) / B[i - 1].c) * b.v) : 0)); });
  once('ta.nvi nvi', (B) => { let s = 1; return B.map((b, i) => (i && b.v < B[i - 1].v ? (s += s * ((b.c - B[i - 1].c) / B[i - 1].c)) : s)); });
  once('ta.pvi pvi', (B) => { let s = 1; return B.map((b, i) => (i && b.v > B[i - 1].v ? (s += s * ((b.c - B[i - 1].c) / B[i - 1].c)) : s)); });
  once('ta.iii iii', (B) => B.map((b) => (b.h === b.l || !b.v ? 0 : (2 * b.c - b.h - b.l) / ((b.h - b.l) * b.v))));
  once('ta.wvad wvad', (B) => B.map((b) => (b.h === b.l ? 0 : ((b.c - b.o) / (b.h - b.l)) * b.v)));
  once('ta.wad wad', (B) => { let s = 0; return B.map((b, i) => { if (!i) return 0; const pc = B[i - 1].c; const trh = Math.max(b.h, pc), trl = Math.min(b.l, pc); s += b.c > pc ? b.c - trl : b.c < pc ? b.c - trh : 0; return s; }); });
  once('ta.vwap vwap', (B) => vwapSeries(B, 'D'));
  function vwapSeries(B, anchor) {
    let pv = 0, vv = 0, key = null;
    return B.map((b) => {
      const d = new Date(b.t), k = anchor === 'W' ? Math.floor((b.t / 864e5 + 3) / 7) : anchor === 'M' ? d.getUTCFullYear() * 12 + d.getUTCMonth() : Math.floor(b.t / 864e5);
      if (k !== key) { key = k; pv = 0; vv = 0; }
      const src = (b.h + b.l + b.c) / 3;
      pv += src * (b.v || 0); vv += b.v || 0;
      return vv ? pv / vv : src;
    });
  }

  // ------------------------------------------------------------------ language helpers
  def('na', ['x'], (R, [x]) => isNa(x));
  def('nz', ['source', 'replacement'], (R, [x, r]) => (isNa(x) ? (r === undefined ? (typeof x === 'string' ? '' : 0) : r) : x));
  def('fixnan', ['source'], (R, [x], st) => { const c = carry(st, 'c', NaN); const prev = c.get(R); return c.set(isNa(x) ? prev : x); }, { st: true });
  def('iff', ['condition', 'then', 'else'], (R, [c, a, b]) => (truthy(c) ? a : b));
  def('bool', ['x'], (R, [x]) => truthy(x));
  def('int', ['x'], (R, [x]) => (isNa(x) ? NaN : Math.trunc(num(x))));
  def('float', ['x'], (R, [x]) => num(x));
  def('string', ['x'], (R, [x]) => x);
  def('max_bars_back', ['var', 'num'], () => NaN);
  def('timestamp', ['a', 'b', 'c', 'd', 'e', 'f', 'g'], (R, a) => {
    // timestamp(year, month, day, hour, minute, second) or timestamp(timezone, year, …) or timestamp("2024-01-01 00:00")
    if (typeof a[0] === 'string' && a.length === 1 || (typeof a[0] === 'string' && a[1] === undefined)) { const t = Date.parse(a[0].replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(a[0]) ? '' : 'Z')); return isNaN(t) ? NaN : t; }
    const v = typeof a[0] === 'string' ? a.slice(1) : a;
    return Date.UTC(num(v[0]), num(v[1]) - 1, num(v[2]), num(v[3]) || 0, num(v[4]) || 0, num(v[5]) || 0);
  });
  // time(timeframe, session): the bar's time, or na outside the session
  def('time', ['timeframe', 'session', 'timezone'], (R, [tf, sess]) => {
    const b = R.bars[R.i];
    if (sess && !inSession(b.t + R.tzOffset, sess)) return NaN;
    if (tf && tf !== R.tf.period) { const T = I.parseTf(tf, R); return T ? I.periodStart(b.t, T) : b.t; }
    return b.t;
  });
  def('time_close', ['timeframe', 'session'], (R, [tf, sess]) => {
    const b = R.bars[R.i];
    if (sess && !inSession(b.t + R.tzOffset, sess)) return NaN;
    if (tf && tf !== R.tf.period) { const T = I.parseTf(tf, R); return T ? I.periodEnd(b.t, T) : b.t + R.interval; }
    return b.t + R.interval;
  });
  function inSession(t, sess) {
    // "0930-1600", "0930-1600:23456", "2200-0200" (over midnight), "24x7"
    if (!sess || sess === '24x7') return true;
    const d = new Date(t), mins = d.getUTCHours() * 60 + d.getUTCMinutes(), dow = d.getUTCDay() + 1;
    return String(sess).split(',').some((part) => {
      const m = /^(\d\d)(\d\d)-(\d\d)(\d\d)(?::(\d+))?$/.exec(part.trim());
      if (!m) return true;
      if (m[5] && !m[5].includes(String(dow))) return false;
      const a = +m[1] * 60 + +m[2], z = +m[3] * 60 + +m[4];
      return a <= z ? mins >= a && mins < z : mins >= a || mins < z;
    });
  }
  ['year', 'month', 'dayofmonth', 'dayofweek', 'hour', 'minute', 'second', 'weekofyear'].forEach((k) => def(k, ['time', 'timezone'], (R, [t]) => {
    const d = new Date(num(t) + R.tzOffset);
    if (isNaN(d)) return NaN;
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, dayofmonth: d.getUTCDate(), dayofweek: d.getUTCDay() + 1, hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds(),
      weekofyear: (() => { const j = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return Math.ceil(((d - j) / 864e5 + j.getUTCDay() + 1) / 7); })() }[k];
  }));

  // ------------------------------------------------------------------ math
  const m1 = (f) => (R, [x]) => (isNa(x) ? NaN : fin(f(num(x))));
  def('math.abs abs', ['number'], m1(Math.abs));
  def('math.acos acos', ['angle'], m1(Math.acos)); def('math.asin asin', ['angle'], m1(Math.asin)); def('math.atan atan', ['angle'], m1(Math.atan));
  def('math.cos cos', ['angle'], m1(Math.cos)); def('math.sin sin', ['angle'], m1(Math.sin)); def('math.tan tan', ['angle'], m1(Math.tan));
  def('math.ceil ceil', ['number'], m1(Math.ceil)); def('math.floor floor', ['number'], m1(Math.floor));
  def('math.exp exp', ['number'], m1(Math.exp)); def('math.log log', ['number'], m1(Math.log)); def('math.log10 log10', ['number'], m1(Math.log10));
  def('math.sqrt sqrt', ['number'], m1(Math.sqrt)); def('math.sign sign', ['number'], m1(Math.sign));
  def('math.todegrees todegrees', ['radians'], m1((x) => (x * 180) / Math.PI)); def('math.toradians toradians', ['degrees'], m1((x) => (x * Math.PI) / 180));
  def('math.pow pow', ['base', 'exponent'], (R, [a, b]) => fin(num(a) ** num(b)));
  def('math.round round', ['number', 'precision'], (R, [x, pr]) => { if (isNa(x)) return NaN; if (pr === undefined || isNa(pr)) return Math.round(num(x)); const f = 10 ** num(pr); return Math.round(num(x) * f) / f; });
  def('math.round_to_mintick round_to_mintick', ['number'], (R, [x]) => (isNa(x) ? NaN : Math.round(num(x) / R.mintick) * R.mintick));
  const vals = (a) => a.map(num);
  def('math.max max', ['...'], (R, a) => { const v = vals(a); return v.some((x) => x !== x) ? NaN : Math.max(...v); }, { va: true });
  def('math.min min', ['...'], (R, a) => { const v = vals(a); return v.some((x) => x !== x) ? NaN : Math.min(...v); }, { va: true });
  def('math.avg avg', ['...'], (R, a) => { const v = vals(a); return v.some((x) => x !== x) ? NaN : v.reduce((s, x) => s + x, 0) / v.length; }, { va: true });
  def('math.random random', ['min', 'max', 'seed'], (R, [lo = 0, hi = 1, seed], st) => {
    // deterministic per call site (so redraws don't jump), seeded like Pine when a seed is given
    let s = st.s ?? (st.s = isNa(seed) || seed === undefined ? 12345 : num(seed));
    s = (s * 16807) % 2147483647; st.s = s;
    return num(lo) + ((s - 1) / 2147483646) * (num(hi) - num(lo));
  }, { st: true });
  def('math.sum sum', ['source', 'length'], (R, [x, len], st, node) => sumOf(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1)), { st: true });

  // ------------------------------------------------------------------ ta.*
  const S = (names, p, f) => def(names, p, f, { st: true });
  S('ta.sma sma', ['source', 'length'], (R, [x, len], st, node) => smaOf(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1)));
  S('ta.ema ema', ['source', 'length'], (R, [x, len], st, node) => { const n = intArg(len, 'length', node, 1); return sm(st, 'e').step(R, num(x), n, 2 / (n + 1)); });
  S('ta.rma rma', ['source', 'length'], (R, [x, len], st, node) => { const n = intArg(len, 'length', node, 1); return sm(st, 'e').step(R, num(x), n, 1 / n); });
  S('ta.wma wma', ['source', 'length'], (R, [x, len], st, node) => wmaOf(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1)));
  S('ta.vwma vwma', ['source', 'length'], (R, [x, len], st, node) => {
    const n = intArg(len, 'length', node, 1), v = R.bars[R.i].v;
    const a = sumOf(buf(st, 'pv').push(R, num(x) * v), n), b = sumOf(buf(st, 'v').push(R, v), n);
    return fin(a / b);
  });
  S('ta.swma swma', ['source'], (R, [x], st) => { const b = buf(st, 'b').push(R, num(x)); if (b.length < 4) return NaN; const k = b.length; return (b[k - 4] + 2 * b[k - 3] + 2 * b[k - 2] + b[k - 1]) / 6; });
  S('ta.hma hma', ['source', 'length'], (R, [x, len], st, node) => {
    const n = intArg(len, 'length', node, 1), v = num(x);
    const a = wmaOf(buf(st, 'a').push(R, v), Math.max(1, Math.floor(n / 2))), b = wmaOf(buf(st, 'b').push(R, v), n);
    return wmaOf(buf(st, 'c').push(R, 2 * a - b), Math.max(1, Math.floor(Math.sqrt(n))));
  });
  S('ta.alma alma', ['series', 'length', 'offset', 'sigma', 'floor'], (R, [x, len, off = 0.85, sig = 6, flr], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x));
    if (b.length < n) return NaN;
    const m = truthy(flr) ? Math.floor(num(off) * (n - 1)) : num(off) * (n - 1), s = n / num(sig);
    let norm = 0, sum = 0;
    for (let k = 0; k < n; k++) { const w = Math.exp(-((k - m) ** 2) / (2 * s * s)); norm += w; sum += b[b.length - n + k] * w; }
    return sum / norm;
  });
  S('ta.linreg linreg', ['source', 'length', 'offset'], (R, [x, len, off = 0], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x));
    if (b.length < n) return NaN;
    let sx = 0, sy = 0, sxy = 0, sxx = 0;
    for (let k = 0; k < n; k++) { const y = b[b.length - n + k]; if (y !== y) return NaN; sx += k; sy += y; sxy += k * y; sxx += k * k; }
    const slope = n > 1 ? (n * sxy - sx * sy) / (n * sxx - sx * sx) : 0, icpt = (sy - slope * sx) / n;
    return icpt + slope * (n - 1 - num(off));
  });
  S('ta.rsi rsi', ['source', 'length'], (R, [x, len], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x));
    const ch = b.length > 1 ? b[b.length - 1] - b[b.length - 2] : NaN;
    const u = sm(st, 'u').step(R, ch !== ch ? NaN : Math.max(ch, 0), n, 1 / n), d = sm(st, 'd').step(R, ch !== ch ? NaN : Math.max(-ch, 0), n, 1 / n);
    if (u !== u || d !== d) return NaN;
    return d === 0 ? 100 : u === 0 ? 0 : 100 - 100 / (1 + u / d);
  });
  S('ta.cmo cmo', ['series', 'length'], (R, [x, len], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x));
    if (b.length <= n) return NaN;
    let up = 0, dn = 0;
    for (let k = b.length - n; k < b.length; k++) { const c = b[k] - b[k - 1]; if (c > 0) up += c; else dn -= c; }
    return up + dn ? (100 * (up - dn)) / (up + dn) : 0;
  });
  S('ta.stoch stoch', ['source', 'high', 'low', 'length'], (R, [x, hi, lo, len], st, node) => {
    const n = intArg(len, 'length', node, 1);
    const H = extreme(buf(st, 'h').push(R, num(hi)), n, true)[0], L = extreme(buf(st, 'l').push(R, num(lo)), n, false)[0];
    return fin((100 * (num(x) - L)) / (H - L));
  });
  S('ta.cci cci', ['source', 'length'], (R, [x, len], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x)), m = smaOf(b, n);
    if (m !== m) return NaN;
    let d = 0;
    for (let k = b.length - n; k < b.length; k++) d += Math.abs(b[k] - m);
    d /= n;
    return d ? (num(x) - m) / (0.015 * d) : 0;
  });
  S('ta.tr', ['handle_na'], (R, [h]) => trueRange(R.bars, R.i, truthy(h)));
  S('ta.atr atr', ['length'], (R, [len], st, node) => { const n = intArg(len, 'length', node, 1); return sm(st, 'e').step(R, trueRange(R.bars, R.i, true), n, 1 / n); });
  S('ta.mfi mfi', ['series', 'length'], (R, [x, len], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x)), v = R.bars[R.i].v;
    const ch = b.length > 1 ? b[b.length - 1] - b[b.length - 2] : NaN;
    const up = sumOf(buf(st, 'u').push(R, ch !== ch ? NaN : ch > 0 ? v * num(x) : 0), n), dn = sumOf(buf(st, 'd').push(R, ch !== ch ? NaN : ch < 0 ? v * num(x) : 0), n);
    if (up !== up || dn !== dn) return NaN;
    return dn === 0 ? 100 : 100 - 100 / (1 + up / dn);
  });
  S('ta.macd macd', ['source', 'fastlen', 'slowlen', 'siglen'], (R, [x, f, s, g], st, node) => {
    const a = intArg(f, 'fast length', node, 1), b = intArg(s, 'slow length', node, 1), c = intArg(g, 'signal length', node, 1);
    const m = sm(st, 'f').step(R, num(x), a, 2 / (a + 1)) - sm(st, 's').step(R, num(x), b, 2 / (b + 1));
    const sig = sm(st, 'g').step(R, m, c, 2 / (c + 1));
    return [m, sig, m - sig];
  });
  S('ta.bb bb', ['series', 'length', 'mult'], (R, [x, len, mult], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x)), m = smaOf(b, n), d = num(mult) * stdevOf(b, n);
    return [m, m + d, m - d];
  });
  S('ta.bbw bbw', ['series', 'length', 'mult'], (R, [x, len, mult], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x)), m = smaOf(b, n), d = num(mult) * stdevOf(b, n);
    return fin(((2 * d) / m) * 100);
  });
  S('ta.kc kc', ['series', 'length', 'mult', 'useTrueRange'], (R, [x, len, mult, useTr = true], st, node) => {
    const n = intArg(len, 'length', node, 1), b = R.bars[R.i];
    const mid = sm(st, 'm').step(R, num(x), n, 2 / (n + 1));
    const rng = sm(st, 'r').step(R, truthy(useTr) ? trueRange(R.bars, R.i, true) : b.h - b.l, n, 2 / (n + 1));
    return [mid, mid + rng * num(mult), mid - rng * num(mult)];
  });
  S('ta.kcw kcw', ['series', 'length', 'mult', 'useTrueRange'], (R, a, st, node) => { const [m, u, l] = BF['ta.kc'].f(R, a, st, node); return fin((u - l) / m); });
  S('ta.dmi dmi', ['diLength', 'adxSmoothing'], (R, [dl, as], st, node) => {
    const n = intArg(dl, 'DI length', node, 1), k = intArg(as, 'ADX smoothing', node, 1), B = R.bars, i = R.i;
    const up = i ? B[i].h - B[i - 1].h : NaN, dn = i ? B[i - 1].l - B[i].l : NaN;
    const pdm = up !== up ? NaN : up > dn && up > 0 ? up : 0, mdm = dn !== dn ? NaN : dn > up && dn > 0 ? dn : 0;
    const tr = sm(st, 't').step(R, trueRange(B, i, false), n, 1 / n);
    const fx = carry(st, 'fx', [NaN, NaN]), prev = fx.get(R);
    let plus = (100 * sm(st, 'p').step(R, pdm, n, 1 / n)) / tr, minus = (100 * sm(st, 'n').step(R, mdm, n, 1 / n)) / tr;
    plus = fin(plus); minus = fin(minus);
    if (plus !== plus) plus = prev[0];
    if (minus !== minus) minus = prev[1];
    fx.set([plus, minus]);
    const s = plus + minus, adx = 100 * sm(st, 'a').step(R, Math.abs(plus - minus) / (s === 0 ? 1 : s), k, 1 / k);
    return [plus, minus, adx];
  });
  S('ta.supertrend supertrend', ['factor', 'atrPeriod'], (R, [factor, per], st, node) => {
    const n = intArg(per, 'ATR period', node, 1), B = R.bars, i = R.i, b = B[i];
    const atr = sm(st, 'a').step(R, trueRange(B, i, true), n, 1 / n);
    const c = carry(st, 's', { up: NaN, lo: NaN, st: NaN, dir: 1, atr: NaN }), p = c.get(R);
    const src = (b.h + b.l) / 2;
    let up = src + num(factor) * atr, lo = src - num(factor) * atr;
    const pLo = isNa(p.lo) ? 0 : p.lo, pUp = isNa(p.up) ? 0 : p.up, pc = i ? B[i - 1].c : NaN;
    lo = lo > pLo || pc < pLo ? lo : pLo;
    up = up < pUp || pc > pUp ? up : pUp;
    let dir;
    if (isNa(p.atr)) dir = 1;
    else if (p.st === pUp) dir = b.c > up ? -1 : 1;
    else dir = b.c < lo ? 1 : -1;
    const s = dir === -1 ? lo : up;
    c.set({ up, lo, st: s, dir, atr });
    return [isNa(atr) ? NaN : s, dir];
  });
  S('ta.sar sar', ['start', 'inc', 'max'], (R, [start, inc, max], st) => {
    const B = R.bars, i = R.i, b = B[i];
    const c = carry(st, 's', null), p = c.get(R);
    if (i === 0 || !p) { c.set({ long: true, sar: b.l, ep: b.h, af: num(start), init: true }); return NaN; }
    let { long, sar, ep, af } = p;
    if (p.init) { long = b.c >= B[i - 1].c; sar = long ? B[i - 1].l : B[i - 1].h; ep = long ? b.h : b.l; af = num(start); }
    sar = sar + af * (ep - sar);
    if (long) {
      sar = Math.min(sar, B[i - 1].l, i > 1 ? B[i - 2].l : B[i - 1].l);
      if (b.l < sar) { long = false; sar = ep; ep = b.l; af = num(start); }
      else if (b.h > ep) { ep = b.h; af = Math.min(af + num(inc), num(max)); }
    } else {
      sar = Math.max(sar, B[i - 1].h, i > 1 ? B[i - 2].h : B[i - 1].h);
      if (b.h > sar) { long = true; sar = ep; ep = b.h; af = num(start); }
      else if (b.l < ep) { ep = b.l; af = Math.min(af + num(inc), num(max)); }
    }
    c.set({ long, sar, ep, af, init: false });
    return sar;
  });
  // highest/lowest(length) use high/low; highest/lowest(source, length) any series
  const hl = (hi, bars) => (R, a, st, node) => {
    let x, len;
    if (a.length < 2 || a[1] === undefined) { x = hi ? R.bars[R.i].h : R.bars[R.i].l; len = a[0]; } else { x = a[0]; len = a[1]; }
    const r = extreme(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1), hi);
    return bars ? r[1] : r[0];
  };
  S('ta.highest highest', ['source', 'length'], hl(true, false));
  S('ta.lowest lowest', ['source', 'length'], hl(false, false));
  S('ta.highestbars highestbars', ['source', 'length'], hl(true, true));
  S('ta.lowestbars lowestbars', ['source', 'length'], hl(false, true));
  S('ta.max', ['source'], (R, [x], st) => { const c = carry(st, 'c', NaN), p = c.get(R); return c.set(isNa(x) ? p : isNa(p) ? num(x) : Math.max(p, num(x))); });
  S('ta.min', ['source'], (R, [x], st) => { const c = carry(st, 'c', NaN), p = c.get(R); return c.set(isNa(x) ? p : isNa(p) ? num(x) : Math.min(p, num(x))); });
  S('ta.range range', ['source', 'length'], (R, [x, len], st, node) => { const b = buf(st, 'b').push(R, num(x)), n = intArg(len, 'length', node, 1); return extreme(b, n, true)[0] - extreme(b, n, false)[0]; });
  S('ta.change change', ['source', 'length'], (R, [x, len = 1], st, node) => {
    const n = intArg(len, 'length', node, 0), b = buf(st, 'b').push(R, typeof x === 'boolean' ? x : num(x)), p = ago(b, n);
    if (typeof x === 'boolean') return p === undefined || p !== p ? false : x !== p;
    return num(x) - p;
  });
  S('ta.mom mom', ['source', 'length'], (R, [x, len], st, node) => num(x) - ago(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1)));
  S('ta.roc roc', ['source', 'length'], (R, [x, len], st, node) => { const p = ago(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1)); return fin((100 * (num(x) - p)) / p); });
  S('ta.stdev stdev', ['source', 'length', 'biased'], (R, [x, len, biased = true], st, node) => stdevOf(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1), truthy(biased)));
  S('ta.variance variance', ['source', 'length', 'biased'], (R, [x, len, biased = true], st, node) => stdevOf(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1), truthy(biased)) ** 2);
  S('ta.dev dev', ['source', 'length'], (R, [x, len], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x)), m = smaOf(b, n);
    if (m !== m) return NaN;
    let d = 0; for (let k = b.length - n; k < b.length; k++) d += Math.abs(b[k] - m);
    return d / n;
  });
  const windowSorted = (b, n) => (b.length < n ? null : b.slice(b.length - n).filter((v) => v === v).sort((p, q) => p - q));
  S('ta.median median', ['source', 'length'], (R, [x, len], st, node) => { const s = windowSorted(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1)); if (!s || !s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; });
  S('ta.mode mode', ['source', 'length'], (R, [x, len], st, node) => {
    const s = windowSorted(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1)); if (!s || !s.length) return NaN;
    let best = s[0], bc = 0; for (let k = 0; k < s.length;) { let j = k; while (j < s.length && s[j] === s[k]) j++; if (j - k > bc) { bc = j - k; best = s[k]; } k = j; } return best;
  });
  S('ta.percentrank percentrank', ['source', 'length'], (R, [x, len], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x));
    if (b.length <= n) return NaN;
    let c = 0; for (let k = b.length - 1 - n; k < b.length - 1; k++) if (b[k] <= num(x)) c++;
    return (100 * c) / n;
  });
  S('ta.percentile_nearest_rank percentile_nearest_rank', ['source', 'length', 'percentage'], (R, [x, len, pct], st, node) => {
    const s = windowSorted(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1)); if (!s || !s.length) return NaN;
    return s[Math.max(0, Math.ceil((num(pct) / 100) * s.length) - 1)];
  });
  S('ta.percentile_linear_interpolation percentile_linear_interpolation', ['source', 'length', 'percentage'], (R, [x, len, pct], st, node) => {
    const s = windowSorted(buf(st, 'b').push(R, num(x)), intArg(len, 'length', node, 1)); if (!s || !s.length) return NaN;
    const r = (num(pct) / 100) * (s.length - 1), lo = Math.floor(r), hi = Math.ceil(r);
    return s[lo] + (s[hi] - s[lo]) * (r - lo);
  });
  S('ta.cum cum', ['source'], (R, [x], st) => { const c = carry(st, 'c', 0); return c.set(c.get(R) + (isNa(x) ? 0 : num(x))); });
  const crossing = (kind) => (R, [a, b], st) => {
    const A = buf(st, 'a').push(R, num(a)), Bb = buf(st, 'b').push(R, num(b));
    if (A.length < 2) return false;
    const a0 = A[A.length - 1], a1 = A[A.length - 2], b0 = Bb[Bb.length - 1], b1 = Bb[Bb.length - 2];
    const up = a0 > b0 && a1 <= b1, dn = a0 < b0 && a1 >= b1;
    return kind === 'up' ? up : kind === 'down' ? dn : up || dn;
  };
  S('ta.crossover crossover', ['source1', 'source2'], crossing('up'));
  S('ta.crossunder crossunder', ['source1', 'source2'], crossing('down'));
  S('ta.cross cross', ['source1', 'source2'], crossing('any'));
  S('ta.rising rising', ['source', 'length'], (R, [x, len], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x));
    if (b.length <= n) return false;
    for (let k = 1; k <= n; k++) if (!(b[b.length - 1] > b[b.length - 1 - k])) return false;
    return true;
  });
  S('ta.falling falling', ['source', 'length'], (R, [x, len], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x));
    if (b.length <= n) return false;
    for (let k = 1; k <= n; k++) if (!(b[b.length - 1] < b[b.length - 1 - k])) return false;
    return true;
  });
  S('ta.barssince barssince', ['condition'], (R, [c], st) => {
    const k = carry(st, 'c', NaN), p = k.get(R);
    return k.set(truthy(c) ? 0 : isNa(p) ? NaN : p + 1);
  });
  S('ta.valuewhen valuewhen', ['condition', 'source', 'occurrence'], (R, [c, x, occ = 0], st) => {
    const k = carry(st, 'c', []), p = k.get(R);
    const list = truthy(c) ? p.concat([x]) : p;
    if (list.length > 512) list.splice(0, list.length - 512);
    k.set(list);
    const o = Math.round(num(occ));
    return o >= 0 && o < list.length ? list[list.length - 1 - o] : NaN;
  });
  const pivot = (hi) => (R, a, st, node) => {
    let x, l, r;
    if (a.length >= 3 && a[2] !== undefined) [x, l, r] = a; else { x = hi ? R.bars[R.i].h : R.bars[R.i].l; [l, r] = a; }
    const L = intArg(l, 'left bars', node, 0), Rr = intArg(r, 'right bars', node, 0), b = buf(st, 'b').push(R, num(x));
    if (b.length < L + Rr + 1) return NaN;
    const c = b.length - 1 - Rr, v = b[c];
    if (v !== v) return NaN;
    // left side may tie, right side must be strictly lower (higher for lows): one pivot per flat top
    for (let k = c - L; k < c; k++) if (hi ? !(b[k] <= v) : !(b[k] >= v)) return NaN;
    for (let k = c + 1; k <= c + Rr; k++) if (hi ? !(b[k] < v) : !(b[k] > v)) return NaN;
    return v;
  };
  S('ta.pivothigh pivothigh', ['source', 'leftbars', 'rightbars'], pivot(true));
  S('ta.pivotlow pivotlow', ['source', 'leftbars', 'rightbars'], pivot(false));
  S('ta.vwap', ['source', 'anchor', 'stdev_mult'], (R, [x, anchor, mult], st) => {
    const b = R.bars[R.i], src = x === undefined ? (b.h + b.l + b.c) / 3 : num(x);
    const c = carry(st, 'c', { pv: 0, vv: 0, p2: 0 }), p = c.get(R);
    const reset = anchor === undefined ? R.i === 0 || Math.floor(b.t / 864e5) !== Math.floor(R.bars[R.i - 1].t / 864e5) : truthy(anchor);
    const base = reset ? { pv: 0, vv: 0, p2: 0 } : p, v = b.v || 0;
    const nx = { pv: base.pv + src * v, vv: base.vv + v, p2: base.p2 + src * src * v };
    c.set(nx);
    const vw = nx.vv ? nx.pv / nx.vv : src;
    if (mult === undefined) return vw;
    const sd = Math.sqrt(Math.max(0, (nx.vv ? nx.p2 / nx.vv : src * src) - vw * vw));
    return [vw, vw + num(mult) * sd, vw - num(mult) * sd];
  });
  S('ta.tsi tsi', ['source', 'short_length', 'long_length'], (R, [x, s, l], st, node) => {
    const a = intArg(s, 'short length', node, 1), b = intArg(l, 'long length', node, 1), B = buf(st, 'b').push(R, num(x));
    const ch = B.length > 1 ? B[B.length - 1] - B[B.length - 2] : NaN;
    const n1 = sm(st, 'n2').step(R, sm(st, 'n1').step(R, ch, b, 2 / (b + 1)), a, 2 / (a + 1));
    const d1 = sm(st, 'd2').step(R, sm(st, 'd1').step(R, Math.abs(ch), b, 2 / (b + 1)), a, 2 / (a + 1));
    return fin(n1 / d1);
  });
  S('ta.wpr wpr', ['length'], (R, [len], st, node) => {
    const n = intArg(len, 'length', node, 1), b = R.bars[R.i];
    const H = extreme(buf(st, 'h').push(R, b.h), n, true)[0], L = extreme(buf(st, 'l').push(R, b.l), n, false)[0];
    return fin((100 * (b.c - H)) / (H - L));
  });
  S('ta.cog cog', ['source', 'length'], (R, [x, len], st, node) => {
    const n = intArg(len, 'length', node, 1), b = buf(st, 'b').push(R, num(x));
    if (b.length < n) return NaN;
    let s = 0, w = 0; for (let k = 0; k < n; k++) { const v = b[b.length - 1 - k]; s += v; w += v * (k + 1); }
    return fin(-w / s);
  });
  S('ta.correlation correlation', ['source1', 'source2', 'length'], (R, [a, c, len], st, node) => {
    const n = intArg(len, 'length', node, 1), A = buf(st, 'a').push(R, num(a)), Bb = buf(st, 'b').push(R, num(c));
    if (A.length < n) return NaN;
    const ma = smaOf(A, n), mb = smaOf(Bb, n);
    let sab = 0, saa = 0, sbb = 0;
    for (let k = 0; k < n; k++) { const x = A[A.length - 1 - k] - ma, y = Bb[Bb.length - 1 - k] - mb; sab += x * y; saa += x * x; sbb += y * y; }
    return fin(sab / Math.sqrt(saa * sbb));
  });

  // ------------------------------------------------------------------ strings
  const fmtNum = (v, fmt, R) => {
    if (isNa(v)) return 'NaN';
    if (typeof v !== 'number') return String(v);
    if (fmt === undefined) return String(+v.toFixed(Number.isInteger(v) ? 0 : 8));
    if (fmt === 'format.mintick') { const d = Math.max(0, Math.round(-Math.log10(R.mintick))); return v.toFixed(d); }
    if (fmt === 'format.percent') return (v * 1).toFixed(2) + '%';
    if (fmt === 'format.volume') { const a = Math.abs(v); return a >= 1e9 ? (v / 1e9).toFixed(3) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(3) + 'M' : a >= 1e3 ? (v / 1e3).toFixed(3) + 'K' : String(+v.toFixed(2)); }
    if (fmt === 'format.inherit' || fmt === 'format.price') return String(+v.toFixed(8));
    // patterns like "#.##", "0.00", "#,###.0", "#.##%"
    const pct = fmt.endsWith('%');
    const f = pct ? fmt.slice(0, -1) : fmt, x = pct ? v * 100 : v;
    const dot = f.indexOf('.'), dec = dot < 0 ? 0 : f.length - dot - 1, minDec = dot < 0 ? 0 : (f.slice(dot + 1).match(/0/g) || []).length;
    let s = x.toFixed(dec);
    if (dec > minDec) s = s.replace(/0+$/, (z) => z.slice(0, Math.max(0, minDec - (dec - z.length)))).replace(/\.$/, '');
    if (f.includes(',')) { const [ip, fp] = s.split('.'); s = ip.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fp !== undefined ? '.' + fp : ''); }
    return s + (pct ? '%' : '');
  };
  const tostr = (R, v, fmt) => (typeof v === 'boolean' ? String(v) : typeof v === 'string' ? v : v instanceof PArr ? '[' + v.a.map((x) => tostr(R, x)).join(', ') + ']' : fmtNum(v, fmt, R));
  def('str.tostring tostring', ['value', 'format'], (R, [v, fmt]) => tostr(R, v, fmt));
  def('str.format', ['formatString', '...'], (R, a) => {
    const [f, ...args] = a;
    return String(f).replace(/\{(\d+)(?:,\s*(\w+)(?:,\s*([^}]+))?)?\}/g, (_, k, type, pat) => {
      const v = args[+k];
      if (v === undefined) return '';
      if (type === 'number') return tostr(R, v, pat === 'percent' ? 'format.percent' : pat === 'integer' ? '#' : pat || '#.###');
      if (type === 'date' || type === 'time') return new Date(num(v)).toISOString().slice(0, type === 'date' ? 10 : 19).replace('T', ' ');
      return tostr(R, v);
    }).replace(/''/g, "'");
  }, { va: true });
  def('str.format_time', ['time', 'format', 'timezone'], (R, [t, f = "yyyy-MM-dd'T'HH:mm:ssZ"]) => {
    const d = new Date(num(t) + R.tzOffset); if (isNaN(d)) return '';
    const pad = (x, n = 2) => String(x).padStart(n, '0');
    return String(f).replace(/yyyy|yy|MM|dd|HH|mm|ss|Z|'[^']*'/g, (m) => (m[0] === "'" ? m.slice(1, -1) : { yyyy: d.getUTCFullYear(), yy: pad(d.getUTCFullYear() % 100), MM: pad(d.getUTCMonth() + 1), dd: pad(d.getUTCDate()), HH: pad(d.getUTCHours()), mm: pad(d.getUTCMinutes()), ss: pad(d.getUTCSeconds()), Z: '+0000' }[m]));
  });
  const s1 = (f) => (R, [s, ...r]) => (isNa(s) ? NaN : f(String(s), ...r));
  def('str.length', ['string'], s1((s) => s.length));
  def('str.contains', ['source', 'str'], s1((s, x) => s.includes(x)));
  def('str.startswith', ['source', 'str'], s1((s, x) => s.startsWith(x)));
  def('str.endswith', ['source', 'str'], s1((s, x) => s.endsWith(x)));
  def('str.pos', ['source', 'str'], s1((s, x) => { const k = s.indexOf(x); return k < 0 ? NaN : k; }));
  def('str.replace', ['source', 'target', 'replacement', 'occurrence'], s1((s, a, b, occ = 0) => { let k = -1; for (let j = 0; j <= occ; j++) { k = s.indexOf(a, k + 1); if (k < 0) return s; } return s.slice(0, k) + b + s.slice(k + a.length); }));
  def('str.replace_all', ['source', 'target', 'replacement'], s1((s, a, b) => s.split(a).join(b)));
  def('str.lower', ['source'], s1((s) => s.toLowerCase()));
  def('str.upper', ['source'], s1((s) => s.toUpperCase()));
  def('str.trim', ['source'], s1((s) => s.trim()));
  def('str.substring', ['source', 'begin_pos', 'end_pos'], s1((s, a, b) => s.substring(num(a), b === undefined ? undefined : num(b))));
  def('str.split', ['string', 'separator'], s1((s, sep) => new PArr(s.split(sep))));
  def('str.tonumber tonumber', ['string'], s1((s) => { const v = parseFloat(s); return isNaN(v) ? NaN : v; }));
  def('str.repeat', ['source', 'repeat', 'separator'], s1((s, n, sep = '') => Array(Math.max(0, Math.round(num(n)))).fill(s).join(sep)));
  def('str.match', ['source', 'regex'], s1((s, re) => { try { const m = new RegExp(re).exec(s); return m ? m[0] : ''; } catch (e) { return ''; } }));

  // ------------------------------------------------------------------ colors
  for (const [k, c] of Object.entries(PCOLORS)) { val('color.' + k, () => c); val(k, () => c); } // (v4 scripts also use the bare names: red, lime…)
  const transp = (c, t) => { if (isNa(c)) return null; const [r, g, b] = parseColor(c); return rgba(r, g, b, 1 - Math.max(0, Math.min(100, num(t))) / 100); };
  def('color.new', ['color', 'transp'], (R, [c, t]) => (isNa(c) ? null : isNa(t) ? c : transp(c, t)));
  def('color.rgb', ['red', 'green', 'blue', 'transp'], (R, [r, g, b, t = 0]) => (isNa(r) || isNa(g) || isNa(b) ? null : rgba(num(r), num(g), num(b), 1 - num(t) / 100)));
  def('color.r', ['color'], (R, [c]) => (isNa(c) ? NaN : parseColor(c)[0]));
  def('color.g', ['color'], (R, [c]) => (isNa(c) ? NaN : parseColor(c)[1]));
  def('color.b', ['color'], (R, [c]) => (isNa(c) ? NaN : parseColor(c)[2]));
  def('color.t', ['color'], (R, [c]) => (isNa(c) ? NaN : Math.round((1 - parseColor(c)[3]) * 100)));
  def('color.from_gradient', ['value', 'bottom_value', 'top_value', 'bottom_color', 'top_color'], (R, [v, lo, hi, a, b]) => {
    if (isNa(v) || isNa(a) || isNa(b)) return null;
    const k = Math.max(0, Math.min(1, (num(v) - num(lo)) / (num(hi) - num(lo) || 1))), A = parseColor(a), B = parseColor(b);
    return rgba(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k, A[3] + (B[3] - A[3]) * k);
  });

  // ------------------------------------------------------------------ arrays and maps
  class PArr { constructor(a) { this.a = a; } }
  class PMap { constructor() { this.m = new Map(); } }
  const arr = (x, node) => { if (!(x instanceof PArr)) fail(isNa(x) ? 'This array is na (create it with array.new… first)' : 'Expected an array', node); return x.a; };
  const idxOk = (a, k, node) => { const j = Math.round(num(k)); const jj = j < 0 ? a.length + j : j; if (!(jj >= 0 && jj < a.length)) fail(`Index ${j} is out of bounds: the array has ${a.length} element${a.length === 1 ? '' : 's'}`, node); return jj; };
  for (const t of ['float', 'int', 'bool', 'string', 'color', 'line', 'label', 'box', 'table', 'linefill', 'type'])
    def('array.new_' + t, ['size', 'initial_value'], (R, [n = 0, v]) => new PArr(new Array(Math.max(0, Math.round(num(n)) || 0)).fill(v === undefined ? (t === 'bool' ? false : NaN) : v)));
  def('array.new', ['size', 'initial_value'], (R, [n = 0, v]) => new PArr(new Array(Math.max(0, Math.round(num(n)) || 0)).fill(v === undefined ? NaN : v)));
  def('array.from', ['...'], (R, a) => new PArr(a.slice()), { va: true });
  def('array.size', ['id'], (R, [x], st, node) => arr(x, node).length);
  def('array.get', ['id', 'index'], (R, [x, k], st, node) => { const a = arr(x, node); return a[idxOk(a, k, node)]; });
  def('array.set', ['id', 'index', 'value'], (R, [x, k, v], st, node) => { const a = arr(x, node); a[idxOk(a, k, node)] = v; });
  def('array.push', ['id', 'value'], (R, [x, v], st, node) => { const a = arr(x, node); a.push(v); if (a.length > 100000) fail('Arrays can hold up to 100,000 elements', node); });
  def('array.pop', ['id'], (R, [x], st, node) => { const a = arr(x, node); if (!a.length) fail('Can\'t pop from an empty array', node); return a.pop(); });
  def('array.shift', ['id'], (R, [x], st, node) => { const a = arr(x, node); if (!a.length) fail('Can\'t shift an empty array', node); return a.shift(); });
  def('array.unshift', ['id', 'value'], (R, [x, v], st, node) => { arr(x, node).unshift(v); });
  def('array.insert', ['id', 'index', 'value'], (R, [x, k, v], st, node) => { const a = arr(x, node); a.splice(Math.max(0, Math.min(a.length, Math.round(num(k)))), 0, v); });
  def('array.remove', ['id', 'index'], (R, [x, k], st, node) => { const a = arr(x, node); return a.splice(idxOk(a, k, node), 1)[0]; });
  def('array.clear', ['id'], (R, [x], st, node) => { arr(x, node).length = 0; });
  def('array.includes', ['id', 'value'], (R, [x, v], st, node) => arr(x, node).some((y) => y === v || (isNa(y) && isNa(v))));
  def('array.indexof', ['id', 'value'], (R, [x, v], st, node) => arr(x, node).indexOf(v));
  def('array.lastindexof', ['id', 'value'], (R, [x, v], st, node) => arr(x, node).lastIndexOf(v));
  def('array.first', ['id'], (R, [x], st, node) => { const a = arr(x, node); if (!a.length) fail('The array is empty', node); return a[0]; });
  def('array.last', ['id'], (R, [x], st, node) => { const a = arr(x, node); if (!a.length) fail('The array is empty', node); return a[a.length - 1]; });
  const nums = (x, node) => arr(x, node).map(num).filter((v) => v === v);
  def('array.sum', ['id'], (R, [x], st, node) => nums(x, node).reduce((s, v) => s + v, 0));
  def('array.avg', ['id'], (R, [x], st, node) => { const v = nums(x, node); return v.length ? v.reduce((s, y) => s + y, 0) / v.length : NaN; });
  def('array.min', ['id', 'nth'], (R, [x, k = 0], st, node) => { const v = nums(x, node).sort((p, q) => p - q); return v.length ? v[Math.min(v.length - 1, num(k))] : NaN; });
  def('array.max', ['id', 'nth'], (R, [x, k = 0], st, node) => { const v = nums(x, node).sort((p, q) => q - p); return v.length ? v[Math.min(v.length - 1, num(k))] : NaN; });
  def('array.range', ['id'], (R, [x], st, node) => { const v = nums(x, node); return v.length ? Math.max(...v) - Math.min(...v) : NaN; });
  def('array.median', ['id'], (R, [x], st, node) => { const v = nums(x, node).sort((p, q) => p - q); if (!v.length) return NaN; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; });
  def('array.stdev', ['id', 'biased'], (R, [x, biased = true], st, node) => { const v = nums(x, node); return v.length ? stdevOf(v, v.length, truthy(biased)) : NaN; });
  def('array.variance', ['id', 'biased'], (R, [x, biased = true], st, node) => { const v = nums(x, node); return v.length ? stdevOf(v, v.length, truthy(biased)) ** 2 : NaN; });
  def('array.sort', ['id', 'order'], (R, [x, o = 'order.ascending'], st, node) => { const a = arr(x, node); a.sort((p, q) => (typeof p === 'string' ? String(p).localeCompare(q) : num(p) - num(q)) * (o === 'order.descending' ? -1 : 1)); });
  def('array.sort_indices', ['id', 'order'], (R, [x, o = 'order.ascending'], st, node) => { const a = arr(x, node); return new PArr(a.map((_, k) => k).sort((p, q) => (num(a[p]) - num(a[q])) * (o === 'order.descending' ? -1 : 1))); });
  def('array.reverse', ['id'], (R, [x], st, node) => { arr(x, node).reverse(); });
  def('array.copy', ['id'], (R, [x], st, node) => new PArr(arr(x, node).slice()));
  def('array.slice', ['id', 'index_from', 'index_to'], (R, [x, a, b], st, node) => new PArr(arr(x, node).slice(num(a), b === undefined ? undefined : num(b))));
  def('array.concat', ['id1', 'id2'], (R, [x, y], st, node) => { arr(x, node).push(...arr(y, node)); return x; });
  def('array.fill', ['id', 'value', 'index_from', 'index_to'], (R, [x, v, a = 0, b], st, node) => { const A = arr(x, node); A.fill(v, num(a), b === undefined ? undefined : num(b)); });
  def('array.join', ['id', 'separator'], (R, [x, sep = ''], st, node) => arr(x, node).map((v) => tostr(R, v)).join(sep));
  def('array.abs', ['id'], (R, [x], st, node) => new PArr(arr(x, node).map((v) => Math.abs(num(v)))));
  def('array.binary_search', ['id', 'val'], (R, [x, v], st, node) => { const a = arr(x, node); let lo = 0, hi = a.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m] === v) return m; if (a[m] < v) lo = m + 1; else hi = m - 1; } return -1; });
  def('array.every', ['id'], (R, [x], st, node) => arr(x, node).every(truthy));
  def('array.some', ['id'], (R, [x], st, node) => arr(x, node).some(truthy));
  def('map.new', [], () => new PMap());
  const mp = (x, node) => { if (!(x instanceof PMap)) fail('Expected a map', node); return x.m; };
  def('map.put', ['id', 'key', 'value'], (R, [x, k, v], st, node) => { const m = mp(x, node), old = m.get(k); m.set(k, v); return old === undefined ? NaN : old; });
  def('map.get', ['id', 'key'], (R, [x, k], st, node) => { const v = mp(x, node).get(k); return v === undefined ? NaN : v; });
  def('map.contains', ['id', 'key'], (R, [x, k], st, node) => mp(x, node).has(k));
  def('map.remove', ['id', 'key'], (R, [x, k], st, node) => { const m = mp(x, node), v = m.get(k); m.delete(k); return v === undefined ? NaN : v; });
  def('map.size', ['id'], (R, [x], st, node) => mp(x, node).size);
  def('map.keys', ['id'], (R, [x], st, node) => new PArr([...mp(x, node).keys()]));
  def('map.values', ['id'], (R, [x], st, node) => new PArr([...mp(x, node).values()]));
  def('map.clear', ['id'], (R, [x], st, node) => { mp(x, node).clear(); });
  def('map.copy', ['id'], (R, [x], st, node) => { const n = new PMap(); for (const [k, v] of mp(x, node)) n.m.set(k, v); return n; });

  // ------------------------------------------------------------------ drawing objects (labels, lines, boxes, tables)
  // Kept in R.objs; the oldest are removed past the script's max_*_count, like Pine (default 50, at most 500).
  const newObj = (R, kind, o) => {
    const list = R.objs[kind];
    o.kind = kind; o.oid = ++R.objSeq;
    list.push(o);
    const max = R.maxObjs[kind] || 50;
    while (list.length > max) list.shift().del = true;
    return o;
  };
  const objOf = (x, kind, node) => { if (isNa(x)) return null; if (!x || x.kind !== kind) fail(`Expected a ${kind}`, node); return x; };
  const delObj = (R, kind, x) => { if (!x || x.del) return; x.del = true; const l = R.objs[kind], k = l.indexOf(x); if (k >= 0) l.splice(k, 1); };
  const xl = (v) => (v === 'xloc.bar_time' ? 'bt' : 'bi');
  def('label.new', ['x', 'y', 'text', 'xloc', 'yloc', 'color', 'style', 'textcolor', 'size', 'textalign', 'tooltip', 'text_font_family', 'force_overlay', 'text_formatting'], (R, a) => newObj(R, 'label', {
    x: num(a[0]), y: num(a[1]), text: a[2] === undefined || isNa(a[2]) ? '' : String(a[2]), xloc: xl(a[3]), yloc: a[4] || 'yloc.price',
    color: a[5] === undefined ? PCOLORS.blue : a[5], style: a[6] || 'label.style_label_down', textcolor: a[7] === undefined ? '#FFFFFF' : a[7], size: a[8] || 'size.normal', textalign: a[9] || 'text.align_center', tooltip: a[10] || '',
  }));
  const setter = (kind, fields) => (R, [x, ...v], st, node) => { const o = objOf(x, kind, node); if (!o) return; fields.forEach((f, k) => { if (v[k] !== undefined) o[f] = f === 'text' ? String(isNa(v[k]) ? '' : v[k]) : f === 'xloc' ? xl(v[k]) : v[k]; }); };
  const getter = (kind, f) => (R, [x], st, node) => { const o = objOf(x, kind, node); return o ? o[f] : NaN; };
  [['set_x', ['x']], ['set_y', ['y']], ['set_xy', ['x', 'y']], ['set_text', ['text']], ['set_color', ['color']], ['set_textcolor', ['textcolor']], ['set_style', ['style']],
    ['set_size', ['size']], ['set_tooltip', ['tooltip']], ['set_textalign', ['textalign']], ['set_xloc', ['x', 'xloc']], ['set_yloc', ['yloc']]].forEach(([m, f]) => def('label.' + m, ['id', ...f], setter('label', f)));
  ['x', 'y', 'text'].forEach((f) => def('label.get_' + f, ['id'], getter('label', f)));
  def('label.delete', ['id'], (R, [x]) => delObj(R, 'label', x));
  def('label.copy', ['id'], (R, [x], st, node) => { const o = objOf(x, 'label', node); return o ? newObj(R, 'label', { ...o }) : NaN; });

  def('line.new', ['x1', 'y1', 'x2', 'y2', 'xloc', 'extend', 'color', 'style', 'width', 'force_overlay'], (R, a) => newObj(R, 'line', {
    x1: num(a[0]), y1: num(a[1]), x2: num(a[2]), y2: num(a[3]), xloc: xl(a[4]), extend: a[5] || 'extend.none', color: a[6] === undefined ? PCOLORS.blue : a[6],
    style: a[7] || 'line.style_solid', width: a[8] === undefined ? 1 : num(a[8]),
  }));
  [['set_x1', ['x1']], ['set_y1', ['y1']], ['set_x2', ['x2']], ['set_y2', ['y2']], ['set_xy1', ['x1', 'y1']], ['set_xy2', ['x2', 'y2']], ['set_color', ['color']],
    ['set_width', ['width']], ['set_style', ['style']], ['set_extend', ['extend']], ['set_xloc', ['x1', 'x2', 'xloc']]].forEach(([m, f]) => def('line.' + m, ['id', ...f], setter('line', f)));
  ['x1', 'y1', 'x2', 'y2'].forEach((f) => def('line.get_' + f, ['id'], getter('line', f)));
  def('line.get_price', ['id', 'x'], (R, [x, bx], st, node) => { const o = objOf(x, 'line', node); if (!o) return NaN; return o.x2 === o.x1 ? o.y1 : o.y1 + ((o.y2 - o.y1) * (num(bx) - o.x1)) / (o.x2 - o.x1); });
  def('line.delete', ['id'], (R, [x]) => delObj(R, 'line', x));
  def('line.copy', ['id'], (R, [x], st, node) => { const o = objOf(x, 'line', node); return o ? newObj(R, 'line', { ...o }) : NaN; });

  def('box.new', ['left', 'top', 'right', 'bottom', 'border_color', 'border_width', 'border_style', 'extend', 'xloc', 'bgcolor', 'text', 'text_size', 'text_color', 'text_halign', 'text_valign', 'text_wrap', 'text_font_family', 'force_overlay', 'text_formatting'], (R, a) => newObj(R, 'box', {
    left: num(a[0]), top: num(a[1]), right: num(a[2]), bottom: num(a[3]), border_color: a[4] === undefined ? PCOLORS.blue : a[4], border_width: a[5] === undefined ? 1 : num(a[5]),
    border_style: a[6] || 'line.style_solid', extend: a[7] || 'extend.none', xloc: xl(a[8]), bgcolor: a[9] === undefined ? 'rgba(41,98,255,0.2)' : a[9],
    text: a[10] === undefined || isNa(a[10]) ? '' : String(a[10]), text_size: a[11] || 'size.auto', text_color: a[12] === undefined ? '#FFFFFF' : a[12], text_halign: a[13] || 'text.align_center', text_valign: a[14] || 'text.align_center',
  }));
  [['set_left', ['left']], ['set_top', ['top']], ['set_right', ['right']], ['set_bottom', ['bottom']], ['set_lefttop', ['left', 'top']], ['set_rightbottom', ['right', 'bottom']],
    ['set_top_left_point', ['left', 'top']], ['set_bottom_right_point', ['right', 'bottom']], ['set_bgcolor', ['bgcolor']], ['set_border_color', ['border_color']], ['set_border_width', ['border_width']],
    ['set_border_style', ['border_style']], ['set_extend', ['extend']], ['set_text', ['text']], ['set_text_color', ['text_color']], ['set_text_size', ['text_size']],
    ['set_text_halign', ['text_halign']], ['set_text_valign', ['text_valign']]].forEach(([m, f]) => def('box.' + m, ['id', ...f], setter('box', f)));
  ['left', 'top', 'right', 'bottom'].forEach((f) => def('box.get_' + f, ['id'], getter('box', f)));
  def('box.delete', ['id'], (R, [x]) => delObj(R, 'box', x));
  def('box.copy', ['id'], (R, [x], st, node) => { const o = objOf(x, 'box', node); return o ? newObj(R, 'box', { ...o }) : NaN; });

  def('linefill.new', ['line1', 'line2', 'color'], (R, [a, b, c]) => newObj(R, 'linefill', { l1: a, l2: b, color: c }));
  def('linefill.set_color', ['id', 'color'], setter('linefill', ['color']));
  def('linefill.delete', ['id'], (R, [x]) => delObj(R, 'linefill', x));

  def('table.new', ['position', 'columns', 'rows', 'bgcolor', 'frame_color', 'frame_width', 'border_color', 'border_width', 'force_overlay'], (R, a) => {
    // a table made again on every candle replaces the old one (scripts usually create it once with var)
    const o = { position: a[0] || 'position.top_right', cols: num(a[1]), rows: num(a[2]), bgcolor: a[3] ?? null, frame_color: a[4] ?? null, frame_width: num(a[5]) || 0, border_color: a[6] ?? null, border_width: num(a[7]) || 0, cells: new Map() };
    return newObj(R, 'table', o);
  });
  def('table.cell', ['table_id', 'column', 'row', 'text', 'width', 'height', 'text_color', 'text_halign', 'text_valign', 'text_size', 'bgcolor', 'tooltip', 'text_font_family', 'text_formatting'], (R, a, st, node) => {
    const t = objOf(a[0], 'table', node); if (!t) return;
    t.cells.set(num(a[1]) + ',' + num(a[2]), { text: a[3] === undefined || isNa(a[3]) ? '' : String(a[3]), text_color: a[6] ?? '#D1D4DC', halign: a[7] || 'text.align_center', size: a[9] || 'size.normal', bgcolor: a[10] ?? null });
  });
  const cellSet = (f) => (R, [x, c, r, v], st, node) => { const t = objOf(x, 'table', node); if (!t) return; const k = num(c) + ',' + num(r); const cell = t.cells.get(k) || { text: '', text_color: '#D1D4DC', bgcolor: null, size: 'size.normal' }; cell[f] = f === 'text' ? String(isNa(v) ? '' : v) : v; t.cells.set(k, cell); };
  def('table.cell_set_text', ['table_id', 'column', 'row', 'text'], cellSet('text'));
  def('table.cell_set_bgcolor', ['table_id', 'column', 'row', 'bgcolor'], cellSet('bgcolor'));
  def('table.cell_set_text_color', ['table_id', 'column', 'row', 'text_color'], cellSet('text_color'));
  def('table.cell_set_text_size', ['table_id', 'column', 'row', 'text_size'], cellSet('size'));
  def('table.clear', ['table_id', 'start_column', 'start_row', 'end_column', 'end_row'], (R, [x], st, node) => { const t = objOf(x, 'table', node); if (t) t.cells.clear(); });
  def('table.delete', ['table_id'], (R, [x]) => delObj(R, 'table', x));
  def('table.set_position', ['table_id', 'position'], setter('table', ['position']));
  def('table.set_bgcolor', ['table_id', 'bgcolor'], setter('table', ['bgcolor']));
  for (const k of ['label', 'line', 'box', 'table', 'linefill']) val(k + '.all', (R) => new PArr(R.objs[k].slice()));

  // ------------------------------------------------------------------ v4 names
  // In Pine v4 the ta/math functions had no prefix; `security`, `study` and `input(type=…)` changed too.
  const ALIAS = { study: 'indicator', security: 'request.security', tostring: 'str.tostring', tonumber: 'str.tonumber', 'color.new': 'color.new', transp: 'color.new' };

  Object.assign(P._internal, { BF, BV, ALIAS, PArr, PMap, Buf, Smooth, Carry, isNa, truthy, num, fin, tostr, fmtNum, intArg, inSession, smaOf, stdevOf, newObj, trueRange, vwapSeries });
  const I = P._internal;
})(typeof window !== 'undefined' ? window : globalThis);
