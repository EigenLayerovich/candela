/* Baizak Charts — canvas chart engine.
 * Panes, price/time axes, candles/bars/line/area/Heikin Ashi, indicator rendering,
 * crosshair, pan/zoom, pane resizing, drawing tools and alert lines. */
(function () {
  'use strict';

  const THEMES = {
    dark: {
      bg: '#0F1218', grid: 'rgba(120,130,150,0.09)', text: '#9AA3B2', textStrong: '#E3E7EE', border: '#232937',
      cross: 'rgba(170,180,200,0.55)', crossLabel: '#2B3242', up: '#089981', down: '#F23645',
      line: '#3D8BFD', area: 'rgba(61,139,253,0.25)', drawing: '#3D8BFD', handleFill: '#0F1218',
      alert: '#F5A623', level: 'rgba(154,163,178,0.45)', band: 'rgba(156,106,222,0.07)',
    },
    black: {
      bg: '#000000', grid: 'rgba(255,255,255,0.06)', text: '#9A9A9A', textStrong: '#EDEDED', border: '#242424',
      cross: 'rgba(200,200,200,0.5)', crossLabel: '#2A2A2A', up: '#089981', down: '#F23645',
      line: '#4C8DFF', area: 'rgba(76,141,255,0.22)', drawing: '#4C8DFF', handleFill: '#000000',
      alert: '#F5A623', level: 'rgba(160,160,160,0.45)', band: 'rgba(150,150,170,0.07)',
    },
    ocean: {
      bg: '#0B1426', grid: 'rgba(110,140,190,0.10)', text: '#8E9CB5', textStrong: '#E1E8F5', border: '#1E2D4A',
      cross: 'rgba(160,180,215,0.55)', crossLabel: '#22345A', up: '#26B89E', down: '#F25C69',
      line: '#4C9AFF', area: 'rgba(76,154,255,0.25)', drawing: '#4C9AFF', handleFill: '#0B1426',
      alert: '#F5A623', level: 'rgba(142,156,181,0.45)', band: 'rgba(120,140,230,0.08)',
    },
    slate: {
      bg: '#17181B', grid: 'rgba(160,160,170,0.08)', text: '#9A9DA6', textStrong: '#E8E9EC', border: '#2C2E34',
      cross: 'rgba(190,190,200,0.5)', crossLabel: '#33363D', up: '#3FB68B', down: '#EA5455',
      line: '#8AA4FF', area: 'rgba(138,164,255,0.22)', drawing: '#8AA4FF', handleFill: '#17181B',
      alert: '#F5A623', level: 'rgba(154,157,166,0.45)', band: 'rgba(150,150,170,0.07)',
    },
    gray: {
      bg: '#26282D', grid: 'rgba(200,200,210,0.08)', text: '#A9ADB6', textStrong: '#EDEEF1', border: '#3A3D44',
      cross: 'rgba(210,210,220,0.5)', crossLabel: '#454950', up: '#3DBE95', down: '#F06470',
      line: '#7FA7FF', area: 'rgba(127,167,255,0.22)', drawing: '#7FA7FF', handleFill: '#26282D',
      alert: '#F5A623', level: 'rgba(169,173,182,0.45)', band: 'rgba(160,160,180,0.08)',
    },
    paper: {
      bg: '#FBF7EF', grid: 'rgba(90,70,40,0.08)', text: '#6F6558', textStrong: '#2B2620', border: '#DDD3C0',
      cross: 'rgba(80,60,40,0.45)', crossLabel: '#4A4035', up: '#2E8B57', down: '#C2413A',
      line: '#B5651D', area: 'rgba(181,101,29,0.16)', drawing: '#B5651D', handleFill: '#FBF7EF',
      alert: '#D9822B', level: 'rgba(111,101,88,0.45)', band: 'rgba(181,101,29,0.06)',
    },
    light: {
      bg: '#FFFFFF', grid: 'rgba(30,40,60,0.07)', text: '#5D6675', textStrong: '#131722', border: '#DDE1E8',
      cross: 'rgba(60,70,90,0.5)', crossLabel: '#3B4252', up: '#159A82', down: '#E5404D',
      line: '#2563EB', area: 'rgba(37,99,235,0.18)', drawing: '#2563EB', handleFill: '#FFFFFF',
      alert: '#E08A00', level: 'rgba(93,102,117,0.45)', band: 'rgba(124,77,210,0.07)',
    },
  };

  // 1386.47 → 1,386.47 for display (axis, labels, legend); never for numbers that go into inputs
  const grp = (s) => { const m = /^([+\-−]?)(\d{4,})(.*)$/.exec(String(s)); return m ? m[1] + m[2].replace(/\B(?=(\d{3})+$)/g, ',') + m[3] : s; };

  // stops from 0 (nothing) to 1 (the most), as [r, g, b]
  const PALETTES = {
    Thermal: [[20, 12, 60], [88, 24, 140], [196, 48, 108], [250, 128, 40], [255, 236, 120]],
    Ice: [[8, 24, 48], [16, 80, 140], [40, 150, 210], [130, 215, 245], [240, 252, 255]],
    Gold: [[30, 20, 8], [110, 64, 10], [190, 120, 20], [240, 190, 60], [255, 245, 190]],
    Viridis: [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]],
    Ember: [[40, 4, 4], [120, 12, 12], [200, 50, 20], [245, 140, 40], [255, 230, 160]],
    Mono: [[30, 30, 34], [80, 80, 88], [140, 140, 150], [200, 200, 208], [255, 255, 255]],
  };
  // a palette color for t in 0..1 as [r, g, b]
  function heatRGB(name, t) {
    const P = PALETTES[name] || PALETTES.Thermal, x = Math.max(0, Math.min(1, t)) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(x)), f = x - i;
    return [0, 1, 2].map((k) => Math.round(P[i][k] + (P[i + 1][k] - P[i][k]) * f));
  }

  const DRAW = () => window.CandelaDrawings; // drawing tools (drawings.js)
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const pad2 = (n) => String(n).padStart(2, '0');

  // ---- time zone for the time axis and dates: 'local' (this computer), 'UTC', or a place ("America/New_York")
  let TZ = 'local';
  const tzCache = new Map();
  let tzFmt = null;
  // milliseconds to add to a UTC time to get the wall-clock time in the chosen zone (cached per hour)
  function tzOffset(t) {
    if (TZ === 'UTC') return 0;
    if (TZ === 'local') return -new Date(t).getTimezoneOffset() * 60e3;
    const hour = Math.floor(t / 3600e3);
    let v = tzCache.get(hour);
    if (v === undefined) {
      const parts = {};
      for (const x of tzFmt.formatToParts(new Date(hour * 3600e3))) parts[x.type] = x.value;
      const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second);
      v = wall - hour * 3600e3;
      if (tzCache.size > 20000) tzCache.clear();
      tzCache.set(hour, v);
    }
    return v;
  }
  function setTimeZone(tz) {
    try {
      if (tz && tz !== 'local' && tz !== 'UTC') tzFmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
      TZ = tz || 'local';
    } catch (e) { TZ = 'local'; }
    tzCache.clear();
  }
  // a Date whose UTC fields read as the wall-clock time in the chosen zone
  const zd = (t) => new Date(t + tzOffset(t));

  // ---- appearance settings for every chart (Chart settings): colors, grid, lines, watermark
  let LOOK = {};
  const setLook = (o) => { LOOK = { ...(o || {}) }; };
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function decimalsFor(price) {
    if (!isFinite(price) || price <= 0) return 2;
    return clamp(4 - Math.floor(Math.log10(price)), 2, 8);
  }
  function fmtCompact(v) {
    if (!isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1e12) return (v / 1e12).toFixed(3) + 'T';
    if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (a >= 1e4) return (v / 1e3).toFixed(2) + 'K';
    return a >= 100 ? v.toFixed(0) : v.toFixed(2);
  }
  function withAlpha(color, a) {
    if (color.startsWith('#')) {
      let h = color.slice(1);
      if (h.length === 3) h = h.split('').map((c) => c + c).join('');
      const n = parseInt(h.slice(0, 6), 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    }
    return color;
  }
  function distToSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, len = dx * dx + dy * dy;
    let t = len ? ((px - x1) * dx + (py - y1) * dy) / len : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  // line thickness grades 1-4 (grade 1 is the default thin line) and line types
  const LINE_WIDTHS = { 1: 1.25, 2: 2, 3: 3, 4: 4 };
  const LINE_TYPES = ['line', 'linebr', 'step', 'stepbr', 'stepdia'];

  // Indicator values computed on another timeframe's candles, placed on the chart's bars: each chart bar
  // shows the value of the latest of those candles that started before the chart bar ended. So a daily SMA
  // on a 4H chart steps once a day, and on a weekly chart each week shows the SMA as of its last day.
  function mapToBars(chartBars, srcBars, srcOut) {
    const n = chartBars.length, idx = new Int32Array(n);
    let j = -1;
    for (let i = 0; i < n; i++) {
      const end = i + 1 < n ? chartBars[i + 1].t : Infinity;
      while (j + 1 < srcBars.length && srcBars[j + 1].t < end) j++;
      idx[i] = j;
    }
    const out = {};
    for (const [k, arr] of Object.entries(srcOut)) {
      if (!arr || typeof arr !== 'object' || arr.length !== srcBars.length) { out[k] = arr; continue; }
      const m = new Array(n);
      for (let i = 0; i < n; i++) m[i] = idx[i] >= 0 ? arr[idx[i]] : NaN;
      out[k] = m;
    }
    return out;
  }

  // ---- Renko, Kagi and Point & Figure: built from the closes, ignoring time. Each brick, Kagi line or P&F
  // column becomes one "bar" of the chart, stamped with the time it formed.
  const BRICK_TYPES = new Set(['renko', 'kagi', 'pnf', 'linebreak', 'range']);
  function niceSize(v) {
    if (!(v > 0)) return 0;
    const e = Math.pow(10, Math.floor(Math.log10(v))), m = v / e;
    return (m < 1.5 ? 1 : m < 2.25 ? 2 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10) * e;
  }
  // the "Auto" box size: the latest 14-bar Average True Range, rounded to a round number
  function atrSize(raw, len = 14) {
    const a = window.Indicators.fn.atr(raw, len);
    for (let i = a.length - 1; i >= 0; i--) if (isFinite(a[i]) && a[i] > 0) return niceSize(a[i]);
    return niceSize(raw.length ? raw[raw.length - 1].c * 0.01 : 1);
  }
  // Renko: a new brick each time the close moves a full box beyond the last brick (two boxes to reverse)
  function renko(raw, box) {
    const out = [];
    if (!raw.length || !(box > 0)) return out;
    let top = Math.round(raw[0].c / box) * box, bot = top, vol = 0;
    for (const b of raw) {
      vol += b.v || 0;
      for (let k = 0; k < 500; k++) {
        let o, c;
        if (b.c >= top + box - 1e-9 * box) { o = top; c = top + box; bot = top; top = c; }
        else if (b.c <= bot - box + 1e-9 * box) { o = bot; c = bot - box; top = bot; bot = c; }
        else break;
        out.push({ t: b.t + k, o, c, h: Math.max(o, c), l: Math.min(o, c), v: vol }); // (+k ms keeps times increasing)
        vol = 0;
      }
    }
    return out;
  }
  // Kagi: a line that keeps going while price continues, and turns when it reverses by the reversal amount.
  // Thick (yang) after it rises above the previous high, thin (yin) after it falls below the previous low.
  function kagi(raw, rev, isPct) {
    const out = [];
    if (!raw.length || !(rev > 0)) return out;
    const R = (price) => (isPct ? Math.abs(price) * rev : rev);
    const start = raw[0].c;
    let cur = null;
    for (const b of raw) {
      const c = b.c;
      if (!cur) {
        if (Math.abs(c - start) >= R(start)) { cur = { t: b.t, o: start, c, up: c > start, v: b.v || 0 }; out.push(cur); }
        continue;
      }
      if (cur.up ? c >= cur.c : c <= cur.c) cur.c = c;
      else if (cur.up ? c <= cur.c - R(cur.c) : c >= cur.c + R(cur.c)) { cur = { t: b.t, o: cur.c, c, up: !cur.up, v: 0 }; out.push(cur); }
      cur.v += b.v || 0;
    }
    let yang = out.length ? out[0].up : true, lastHigh = null, lastLow = null;
    return out.map((k) => {
      const s0 = yang;
      let sw = null;
      if (k.up && !yang && lastHigh !== null && k.c > lastHigh) { sw = lastHigh; yang = true; }
      if (!k.up && yang && lastLow !== null && k.c < lastLow) { sw = lastLow; yang = false; }
      if (k.up) lastHigh = k.c; else lastLow = k.c;
      return { t: k.t, o: k.o, c: k.c, h: Math.max(k.o, k.c), l: Math.min(k.o, k.c), v: k.v, kagi: { s0, sw, s1: yang } };
    });
  }
  // Line break: a new line in the trend's direction when the close goes beyond the last line; a reversal
  // only when the close goes beyond the extreme of the last `n` lines (3 = the classic three-line break)
  function lineBreak(raw, n) {
    const out = [];
    let first = null;
    for (const b of raw) {
      const c = b.c, t = out.length ? Math.max(b.t, out[out.length - 1].t + 1) : b.t;
      if (!out.length) {
        if (first === null) { first = c; continue; }
        if (c === first) continue;
        out.push({ t, o: first, c, h: Math.max(first, c), l: Math.min(first, c), v: b.v || 0 });
        continue;
      }
      const last = out[out.length - 1], up = last.c > last.o, recent = out.slice(-n);
      const hi = Math.max(...recent.map((k) => k.h)), lo = Math.min(...recent.map((k) => k.l));
      let nk = null;
      if (up ? c > last.c : c < last.c) nk = { o: last.c, c };
      else if (up ? c < lo : c > hi) nk = { o: last.o, c };
      if (nk) out.push({ t, ...nk, h: Math.max(nk.o, nk.c), l: Math.min(nk.o, nk.c), v: b.v || 0 });
      else last.v += b.v || 0;
    }
    return out;
  }
  // Range bars: every bar spans the same price range, whatever the time. Each candle's path is taken as
  // open → low → high → close when it rose (open → high → low → close when it fell).
  function rangeBars(raw, R) {
    const out = [];
    if (!raw.length || !(R > 0)) return out;
    let cur = null;
    const start = (px, t) => { cur = { t: out.length ? Math.max(t, out[out.length - 1].t + 1) : t, o: px, h: px, l: px, c: px, v: 0 }; out.push(cur); };
    for (const b of raw) {
      const path = b.c >= b.o ? [b.o, b.l, b.h, b.c] : [b.o, b.h, b.l, b.c];
      const n0 = out.length;
      for (const px of path) {
        if (!cur) { start(px, b.t); continue; }
        for (let g = 0; g < 2000; g++) {
          if (px > cur.h) { const cap = cur.l + R; if (px > cap + R * 1e-9) { cur.h = cap; cur.c = cap; start(cap, b.t); continue; } cur.h = px; }
          else if (px < cur.l) { const cap = cur.h - R; if (px < cap - R * 1e-9) { cur.l = cap; cur.c = cap; start(cap, b.t); continue; } cur.l = px; }
          cur.c = px;
          break;
        }
      }
      // the candle's volume, shared by the range bars it made
      const made = out.slice(Math.max(0, n0 - 1));
      for (const k of made) k.v += (b.v || 0) / made.length;
    }
    return out;
  }
  // Point & Figure: columns of X (rising) and O (falling), one mark per box; a new column needs a move of
  // `rev` boxes the other way
  function pointFigure(raw, box, rev) {
    const out = [];
    if (!raw.length || !(box > 0)) return out;
    const fl = (v) => Math.floor(v / box + 1e-9) * box, ce = (v) => Math.ceil(v / box - 1e-9) * box;
    const p0 = fl(raw[0].c);
    let col = null;
    for (const b of raw) {
      const c = b.c;
      if (!col) {
        if (c >= p0 + box) col = { t: b.t, x: true, lo: p0, hi: fl(c), v: 0 };
        else if (c <= p0 - box) col = { t: b.t, x: false, lo: ce(c), hi: p0, v: 0 };
        if (col) out.push(col); else continue;
      } else if (col.x) {
        if (fl(c) > col.hi) col.hi = fl(c);
        else if (c <= col.hi - rev * box + 1e-9 * box) { col = { t: b.t, x: false, lo: ce(c), hi: col.hi - box, v: 0 }; out.push(col); }
      } else {
        if (ce(c) < col.lo) col.lo = ce(c);
        else if (c >= col.lo + rev * box - 1e-9 * box) { col = { t: b.t, x: true, lo: col.lo + box, hi: fl(c), v: 0 }; out.push(col); }
      }
      col.v += b.v || 0;
    }
    return out.map((k) => ({ t: k.t, o: k.x ? k.lo : k.hi, c: k.x ? k.hi : k.lo, h: k.hi + box / 2, l: k.lo - box / 2, v: k.v, pnf: { x: k.x, lo: k.lo, hi: k.hi, box } }));
  }

  function heikinAshi(bars) {
    const out = new Array(bars.length);
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i], c = (b.o + b.h + b.l + b.c) / 4;
      const o = i ? (out[i - 1].o + out[i - 1].c) / 2 : (b.o + b.c) / 2;
      out[i] = { t: b.t, o, c, h: Math.max(b.h, o, c), l: Math.min(b.l, o, c), v: b.v };
    }
    return out;
  }

  class Chart {
    constructor(el) {
      this.el = el;
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'chart-canvas';
      this.ctx = this.canvas.getContext('2d');
      this.legendLayer = document.createElement('div');
      this.legendLayer.className = 'legend-layer';
      el.appendChild(this.canvas);
      el.appendChild(this.legendLayer);
      this.onScaleAction = () => {};
      this.corner = document.createElement('div');
      this.corner.className = 'scale-corner';
      for (const [act, label, title] of [['pct', '%', 'Percent scale (click again: indexed to 100)'], ['log', 'L', 'Logarithmic scale (off: arithmetic)'], ['auto', 'A', 'Auto-fit the price scale']]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.act = act;
        b.textContent = label;
        b.title = title;
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.addEventListener('click', (e) => { e.stopPropagation(); this.onScaleAction(act); });
        this.corner.appendChild(b);
      }
      el.appendChild(this.corner);

      this.themeName = 'black';
      this.theme = THEMES.black;
      this.bars = [];
      this.ha = null;
      this.interval = 3600e3;
      this.tfKey = null;      // the chart's timeframe ("1h"), set by the app
      this.tfSources = {};    // candles of other timeframes for indicators that use one: tf -> { bars, error }
      this.decimals = 2;
      this.spacing = 8;
      this.rightOffset = 6;
      this.chartType = 'candles';
      this.raw = [];          // the real candles; this.bars is what's shown (the same, or Renko/Kagi/P&F built from them)
      this.rawInterval = 3600e3;
      this.brickOpts = {};    // { renko: { mode: 'atr'|'fixed', size }, kagi: { mode: 'atr'|'pct'|'fixed', value }, pnf: { mode, size, rev } }
      this.brickInfo = '';    // e.g. "Renko · box 250", shown after the title
      this.trades = null;     // strategy trades to mark on the chart (Strategy Tester)
      this.footprint = null;  // buy and sell volume at each price of each candle (footprint chart type)
      this.bookHeat = null;   // recorded order books (liquidity heatmap)
      this.picking = null;    // a function waiting for a click on the chart (Bar Replay: pick the start)
      this.measure = null;    // a quick measurement (ruler or Shift+click): { a, b, done }; not saved
      this.onAlertMove = () => {}; // an alert line was dragged to a new price
      this.ext = {};
      this.tradeLines = [];   // paper trading: [{ id, kind: 'pos'|'order'|'sl'|'tp', price, color, label, drag }]
      this.onTradeLineMove = () => {};
      this.title = '';
      this.info = ''; // a line under the title (funding rate, open interest… on futures)
      this.live = false;
      this.panes = [this._pane('main', 3)];
      this.indicators = [];
      this.compares = [];        // comparison overlays: { id, symbol, color, values (aligned to bars), visible }
      this.percentMode = false;  // percent price scale (always on while comparing)
      this._base = null;         // { i, v }: the bar the percent scale is measured from
      this.drawings = [];
      this.events = []; // economic calendar events shown on the time axis: { t, title, country, impact, forecast, previous }
      this.alerts = [];
      this.tool = 'cursor';
      this.magnet = false;
      this.drawingsHidden = false;
      this.selected = null;
      this.creating = null;
      this.drag = null;
      this.hover = null;
      this.axisW = 74;
      this.timeH = 28;
      this.message = 'Loading…';

      // callbacks set by the app
      this.onDrawingsChange = () => {};
      this.onSelect = () => {};
      this.onToolDone = () => {};
      this.onNeedHistory = null;
      this.onContextMenu = () => {};
      this.onLegendAction = () => {};
      this.onCompareAction = () => {};
      this.onLayoutChange = () => {};
      this.askText = (v) => window.prompt('Text:', v);
      this.onCrosshairMove = null; // (time | null) => void, for syncing other charts
      this.onViewChange = null;    // () => void, fired when the user pans or zooms
      this.syncTime = null;        // crosshair time pushed in from another chart

      this._dirty = true;
      this._legendIdx = -2;
      this._bind();
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(el);
      this.resize();
      const loop = () => {
        if (this._dead) return;
        if (this._dirty) { this._dirty = false; try { this._render(); } catch (e) { console.error(e); } }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }

    // ------------------------------------------------------------------ setup
    _pane(id, weight) { return { id, weight, auto: true, log: false, min: 0, max: 1, top: 0, h: 0, legendEl: null }; }
    get main() { return this.panes[0]; }
    get plotW() { return this.W - this.axisW; }
    get lastIndex() { return this.bars.length - 1; }
    invalidate() { this._dirty = true; }

    destroy() {
      this._dead = true;
      this._ro.disconnect();
      this.el.innerHTML = '';
    }

    // ------------------------------------------------------------------ multi-chart sync
    setSyncTime(t) {
      if (this.syncTime === t) return;
      this.syncTime = t;
      this._legendIdx = -2;
      this._updateLegendValues();
      this.invalidate();
    }

    _syncIdx() {
      // bar that contains time t (works across different timeframes)
      return Math.floor(this.timeToIndex(this.syncTime) + 1e-6);
    }

    _emitCrosshair(x) {
      if (!this.onCrosshairMove) return;
      const t = x == null || !this.bars.length ? null : this.indexToTime(Math.round(this.idxAt(x)));
      if (t === this._lastEmitT) return;
      this._lastEmitT = t;
      this.onCrosshairMove(t);
    }

    _viewChanged() { if (this.onViewChange) this.onViewChange(); }

    getTimeView() {
      return { tRight: this.indexToTime(this.idxAt(this.plotW)), msPerPx: this.interval / this.spacing };
    }

    setTimeView({ tRight, msPerPx }) {
      if (!this.bars.length || !isFinite(tRight) || !(msPerPx > 0)) return;
      this.spacing = clamp(this.interval / msPerPx, 1, this.maxSp);
      this.rightOffset = this.timeToIndex(tRight) - this.lastIndex - 0.5;
      this._clampView();
      this._checkHistory();
      this._legendIdx = -2;
      this._updateLegendValues();
      this.invalidate();
    }

    setTheme(name) {
      this.themeName = name;
      const base = THEMES[name] || THEMES.black, o = {};
      for (const k of ['up', 'down', 'bg', 'grid', 'cross']) if (LOOK[k]) o[k] = LOOK[k];
      this.theme = { ...base, ...o };
      if (LOOK.swap) { const u = this.theme.up; this.theme.up = this.theme.down; this.theme.down = u; } // red up, green down
      this.invalidate();
    }

    resize() {
      const r = this.el.getBoundingClientRect(), d = window.devicePixelRatio || 1;
      this.W = Math.max(120, r.width);
      this.H = Math.max(120, r.height);
      this.canvas.width = Math.round(this.W * d);
      this.canvas.height = Math.round(this.H * d);
      this.canvas.style.width = this.W + 'px';
      this.canvas.style.height = this.H + 'px';
      this._layout();
      this.invalidate();
    }

    _layout() {
      const avail = this.H - this.timeH, total = this.panes.reduce((s, p) => s + p.weight, 0);
      let y = 0;
      for (const p of this.panes) {
        p.top = Math.round(y);
        y += (avail * p.weight) / total;
        p.h = Math.round(y) - p.top;
        if (p.legendEl) {
          p.legendEl.style.top = p.top + 6 + 'px';
          p.legendEl.style.maxHeight = Math.max(0, p.h - 8) + 'px'; // small charts: never spill into the next pane
        }
      }
    }

    // ------------------------------------------------------------------ data
    // build what's shown from the real candles (Renko, Kagi, P&F), or show them as they are
    _rebuild() {
      const t = this.chartType, raw = this.raw;
      if (!BRICK_TYPES.has(t)) { this.bars = raw; this.interval = this.rawInterval; this.brickInfo = ''; return; }
      const o = this.brickOpts[t] || {}, fmt = (v) => String(+(+v).toPrecision(6)); // 500, 0.25, 0.0005
      let out;
      if (t === 'renko') {
        const box = o.mode === 'fixed' && o.size > 0 ? o.size : atrSize(raw);
        out = renko(raw, box);
        this.brickSize = box;
        this.brickInfo = `Renko · box ${fmt(box)}${o.mode === 'fixed' ? '' : ' (ATR 14)'}`;
      } else if (t === 'kagi') {
        const pct = o.mode === 'pct', rev = o.mode === 'fixed' && o.value > 0 ? o.value : pct ? (o.value > 0 ? o.value : 1) / 100 : atrSize(raw);
        out = kagi(raw, rev, pct);
        this.brickSize = pct ? null : rev;
        this.brickInfo = `Kagi · reversal ${pct ? (rev * 100).toFixed(2).replace(/\.?0+$/, '') + '%' : fmt(rev) + (o.mode === 'fixed' ? '' : ' (ATR 14)')}`;
      } else if (t === 'linebreak') {
        const n = Math.max(1, Math.min(10, Math.round(o.lines || 3)));
        out = lineBreak(raw, n);
        this.brickSize = null;
        this.brickInfo = `Line break · ${n} lines`;
      } else if (t === 'range') {
        const box = o.mode === 'fixed' && o.size > 0 ? o.size : atrSize(raw);
        out = rangeBars(raw, box);
        this.brickSize = box;
        this.brickInfo = `Range bars · range ${fmt(box)}${o.mode === 'fixed' ? '' : ' (ATR 14)'}`;
      } else {
        const box = o.mode === 'fixed' && o.size > 0 ? o.size : atrSize(raw), rev = Math.max(1, Math.round(o.rev || 3));
        out = pointFigure(raw, box, rev);
        this.brickSize = box;
        this.brickInfo = `Point & Figure · box ${fmt(box)}${o.mode === 'fixed' ? '' : ' (ATR 14)'} · reversal ${rev}`;
      }
      this.bars = out;
      // the average time a brick takes, for the time axis and for drawing beyond the last brick
      this.interval = out.length > 1 ? Math.max(this.rawInterval, (out[out.length - 1].t - out[0].t) / (out.length - 1)) : this.rawInterval;
    }
    get isBrick() { return BRICK_TYPES.has(this.chartType); }
    get maxSp() { return this.chartType === 'footprint' ? 320 : 80; }
    // footprint data: { fine, bars: Map(candle time -> Map(price key -> [buy, sell])), note }
    setFootprint(fp) { this.footprint = fp; this.invalidate(); }

    setData(bars, interval, { resetView = false, decimals } = {}) {
      this.raw = bars;
      this.rawInterval = interval;
      this.decimals = decimals ?? decimalsFor(bars.length ? bars[bars.length - 1].c : 1);
      this._rebuild();
      if (resetView) {
        this.spacing = this.chartType === 'footprint' ? 96 : 8;
        this.rightOffset = this.chartType === 'footprint' ? 2 : 6;
        for (const p of this.panes) p.auto = true;
        this._fitBricks();
      }
      this.message = bars.length ? '' : this.message;
      this.recalc();
    }

    prependBars(older) {
      const first = this.raw.length ? this.raw[0].t : Infinity;
      const add = older.filter((b) => b.t < first);
      if (!add.length) return 0;
      this.raw = add.concat(this.raw); // view is anchored to the right, so nothing moves
      this._rebuild();
      this.recalc();
      return add.length;
    }

    updateBar(bar) {
      const R = this.raw, n = R.length, shown = this.bars.length;
      if (n && R[n - 1].t === bar.t) R[n - 1] = bar;
      else if (!n || bar.t > R[n - 1].t) R.push(bar);
      else {
        // a correction to a recent bar (polled sources resend the last few bars with final values)
        let i = n - 2;
        while (i >= 0 && i >= n - 10 && R[i].t > bar.t) i--;
        if (i < 0 || R[i].t !== bar.t) return;
        const old = R[i];
        if (old.o === bar.o && old.h === bar.h && old.l === bar.l && old.c === bar.c && old.v === bar.v) return;
        R[i] = bar;
      }
      if (this.isBrick) this._rebuild();
      // when the user is looking at history, keep their view still
      if (this.bars.length > shown && this.rightOffset < -1) this.rightOffset -= this.bars.length - shown;
      this.recalc();
    }

    setChartType(t) {
      const was = this.chartType;
      this.chartType = t;
      this._rebuild(); this._fitBricks();
      // footprint cells need room for numbers; going back, return to a normal zoom
      if (t === 'footprint' && this.spacing < 60) { this.spacing = 96; this.rightOffset = 2; }
      if (was === 'footprint' && t !== 'footprint' && this.spacing > 80) { this.spacing = 8; this.rightOffset = 6; }
      this._clampView(); this.recalc();
    }
    setBrickOptions(o) { this.brickOpts = JSON.parse(JSON.stringify(o || {})); if (this.isBrick) { this._rebuild(); this._fitBricks(); this._clampView(); this.recalc(); } else this.invalidate(); }
    // few bricks or columns: zoom in so they fill the chart
    _fitBricks() {
      const n = this.bars.length;
      if (!this.isBrick || !n || n * this.spacing >= this.plotW * 0.7) return;
      this.spacing = clamp((this.plotW * 0.85) / (n + 4), 1, 24);
      this.rightOffset = 3;
    }

    recalc() {
      this.ha = this.chartType === 'heikin' ? heikinAshi(this.bars) : null;
      for (const ind of this.indicators) {
        this._calc(ind);
      }
      this._legendIdx = -2;
      this._updateLegendValues();
      this.invalidate();
    }

    _dispBars() { return this.ha || this.bars; }

    // ------------------------------------------------------------------ indicators
    addIndicator(def, params = {}, opts = {}) {
      const ind = {
        id: opts.id || uid(), def,
        params: { ...window.Indicators.defaults(def), ...params },
        colors: { ...(opts.colors || {}) }, visible: opts.visible !== false, out: {},
        tf: opts.tf || null, // compute on another timeframe's candles (e.g. a daily SMA on a 4H chart)
        styles: { ...(opts.styles || {}) }, // per line: { width: 1-4, type: 'line'|'linebr'|'step'|'stepbr'|'stepdia', priceLine }
      };
      if (def.overlay) ind.pane = this.main;
      else {
        ind.pane = this._pane(ind.id, opts.weight || 1);
        this.panes.push(ind.pane);
      }
      this.indicators.push(ind);
      this._calc(ind);
      this._layout();
      this._buildLegends();
      this.invalidate();
      return ind;
    }

    removeIndicator(id) {
      const ind = this.indicators.find((i) => i.id === id);
      if (!ind) return;
      this.indicators = this.indicators.filter((i) => i !== ind);
      if (ind.pane !== this.main) this.panes = this.panes.filter((p) => p !== ind.pane);
      this._layout();
      this._buildLegends();
      this.invalidate();
    }

    updateIndicator(id, params, colors, styles) {
      const ind = this.indicators.find((i) => i.id === id);
      if (!ind) return;
      if (params) ind.params = { ...ind.params, ...params };
      if (colors) ind.colors = { ...colors };
      if (styles) ind.styles = JSON.parse(JSON.stringify(styles));
      this._calc(ind);
      this._buildLegends();
      this.invalidate();
    }

    // the timeframe an indicator is computed on, when it isn't the chart's own
    indicatorTf(ind) { return ind.tf && ind.tf !== this.tfKey ? ind.tf : null; }
    neededTfs() { return [...new Set(this.indicators.map((i) => this.indicatorTf(i)).filter(Boolean))]; }

    setIndicatorTf(id, tf) {
      const ind = this.indicators.find((i) => i.id === id);
      if (!ind) return;
      ind.tf = tf || null;
      this._calc(ind);
      this._buildLegends();
      this.invalidate();
    }

    // candles for indicators on timeframe tf (bars = null while loading, or with an error message)
    setTfSource(tf, bars, error = null) {
      const had = this.tfSources[tf];
      this.tfSources[tf] = { bars, error };
      let rebuild = !had || !!had.error !== !!error;
      for (const ind of this.indicators) if (this.indicatorTf(ind) === tf) this._calc(ind);
      if (rebuild) this._buildLegends();
      this._legendIdx = -2;
      this._updateLegendValues();
      this.invalidate();
    }
    clearTfSources() { this.tfSources = {}; }

    // data from outside the candles (open interest, funding…): { kind: { source, series } or { error } }
    setExt(kind, data) {
      this.ext[kind] = data;
      if (!this.indicators.some((i) => i.def.ext === kind)) return;
      this.recalc();
      this._buildLegends();
    }
    _calc(ind) {
      if (ind.def.ext) {
        const e = this.ext[ind.def.ext];
        ind.error = e && e.error ? e.error : null;
        try { ind.out = e && e.series ? ind.def.calc(this.bars, ind.params, e) || {} : { $label: e && e.error ? '' : 'loading…' }; } catch (err) { ind.out = {}; ind.error = err.message; }
        return;
      }
      try {
        const tf = this.indicatorTf(ind);
        if (tf) {
          const src = this.tfSources[tf];
          ind.out = {};
          ind.error = src && src.error ? src.error : null;
          if (src && src.bars && src.bars.length) ind.out = mapToBars(this.bars, src.bars, ind.def.calc(src.bars, ind.params, ind.def.pine ? { symbol: this.symbol } : undefined) || {});
          return;
        }
        ind.out = ind.def.calc(this.bars, ind.params, ind.def.pine ? { symbol: this.symbol, interval: this.isBrick ? undefined : this.interval, mintick: this.decimals != null ? 10 ** -this.decimals : undefined, live: !!this.live } : undefined) || {};
        ind.error = null;
      } catch (e) {
        ind.out = {};
        // script errors carry a line number; built-in indicator failures are bugs, so log them
        ind.error = e.line ? `line ${e.line}: ${e.message}` : e.message || String(e);
        if (!e.line) console.error(ind.def.id, e);
      }
    }

    // swap in a new definition (e.g. an edited script) for every indicator using defId, keeping matching inputs
    replaceDef(defId, def) {
      let n = 0;
      for (const ind of this.indicators) {
        if (ind.def.id !== defId) continue;
        const d = window.Indicators.defaults(def), params = {};
        for (const k of Object.keys(d)) params[k] = k in ind.params ? ind.params[k] : d[k];
        const keep = new Set(def.plots.map((pl) => pl.key).concat((def.fills || []).map((f) => f.key), ['band']));
        for (const k of Object.keys(ind.colors)) if (!keep.has(k.split('.')[0])) delete ind.colors[k];
        ind.def = def;
        ind.params = params;
        this._calc(ind);
        n++;
      }
      if (n) { this._buildLegends(); this.invalidate(); }
      return n;
    }

    toggleIndicator(id) {
      const ind = this.indicators.find((i) => i.id === id);
      if (!ind) return;
      ind.visible = !ind.visible;
      this._buildLegends();
      this.invalidate();
    }

    movePane(id, dir) {
      const i = this.panes.findIndex((p) => p.id === id), j = i + dir;
      if (i < 1 || j < 1 || j >= this.panes.length) return;
      [this.panes[i], this.panes[j]] = [this.panes[j], this.panes[i]];
      this._layout();
      this.invalidate();
      this.onLayoutChange();
    }

    setInfo(text) {
      this.info = text || '';
      const el = this.main.legendEl && this.main.legendEl.querySelector('.lg-info');
      if (el) el.textContent = this.info;
    }

    indicatorLabel(ind) {
      const vals = ind.def.inputs.map((inp) => ind.params[inp.key]).filter((v) => v !== 'close');
      const tf = ind.tf ? ' · ' + ind.tf.replace(/h$/, 'H').replace(/d$/, 'D').replace(/w$/, 'W') : '';
      const src = ind.out && ind.out.$label ? ' · ' + ind.out.$label : '';
      return ind.def.short + (vals.length ? ' ' + vals.join(' ') : '') + tf + src;
    }

    plotColor(ind, pl) { return ind.colors[pl.key] || pl.color || (pl.palette && pl.palette[0]) || '#888'; }

    // thickness (grades 1-4), line type and price line of one line of an indicator
    plotStyle(ind, pl) {
      const st = (ind.styles && ind.styles[pl.key]) || {};
      return { width: LINE_WIDTHS[st.width] || pl.width || 1.25, grade: st.width || null, type: LINE_TYPES.includes(st.type) ? st.type : pl.lineType || 'line', priceLine: !!st.priceLine };
    }

    // ------------------------------------------------------------------ comparison overlays
    addCompare(c) {
      this.compares.push({ visible: true, values: [], ...c });
      this._buildLegends();
      this.invalidate();
    }

    updateCompare(id, patch) {
      const c = this.compares.find((x) => x.id === id);
      if (!c) return;
      Object.assign(c, patch);
      if (Object.keys(patch).some((k) => k !== 'values')) this._buildLegends();
      else { this._legendIdx = -2; this._updateLegendValues(); }
      this.invalidate();
    }

    removeCompare(id) {
      this.compares = this.compares.filter((c) => c.id !== id);
      this._buildLegends();
      this.invalidate();
    }

    clearCompares() {
      if (!this.compares.length) return;
      this.compares = [];
      this._buildLegends();
      this.invalidate();
    }

    pctActive() { return this.percentMode || this.compares.some((c) => c.visible); }

    // Percent scale is measured from the first visible bar; each compared symbol from its own value there.
    _computeBase(a, b) {
      this._base = null;
      if (!this.pctActive() || !this.bars.length) return;
      const i0 = clamp(a, 0, this.bars.length - 1);
      this._base = { i: i0, v: this.bars[i0].c };
      for (const c of this.compares) {
        c._base = NaN;
        for (let i = i0; i <= b; i++) if (c.values[i] > 0) { c._base = c.values[i]; break; }
      }
    }
    _pct(v) { return (v / this._base.v - 1) * 100; }
    _fmtPct(v, dec = 2) {
      const q = this._pct(v);
      if (this.indexMode) return (100 + q).toFixed(Math.max(dec, 1)); // indexed to 100 at the first bar on screen
      return (q >= 0 ? '+' : '') + q.toFixed(dec) + '%';
    }
    _cmpY(c, i) { return this._base.v * (c.values[i] / c._base); } // compare value expressed in main-price units

    _drawCompares(p, a, b) {
      const ctx = this.ctx, lo = Math.max(0, a - 1), hi = Math.min(this.bars.length - 1, b + 1);
      ctx.lineWidth = 1.75;
      ctx.lineJoin = 'round';
      for (const c of this.compares) {
        if (!c.visible || !(c._base > 0)) continue;
        ctx.strokeStyle = c.color;
        ctx.beginPath();
        let pen = false;
        for (let i = lo; i <= hi; i++) {
          if (!(c.values[i] > 0)) { pen = false; continue; }
          const x = this.xAt(i), y = this.yOf(p, this._cmpY(c, i));
          if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
        }
        ctx.stroke();
      }
      ctx.lineWidth = 1;
    }

    // ------------------------------------------------------------------ legends (DOM)
    _buildLegends() {
      this.legendLayer.innerHTML = '';
      for (const p of this.panes) {
        const el = document.createElement('div');
        el.className = 'legend';
        el.style.top = p.top + 6 + 'px';
        if (p === this.main) {
          const head = document.createElement('div');
          head.className = 'lg-head';
          head.innerHTML = '<span class="lg-title"></span><span class="lg-ohlc"></span>';
          el.appendChild(head);
          const info = document.createElement('div');
          info.className = 'lg-info';
          info.textContent = this.info;
          el.appendChild(info);
          for (const c of this.compares) {
            const row = document.createElement('div');
            row.className = 'lg-row cmp' + (c.visible ? '' : ' off');
            row.dataset.id = c.id;
            row.dataset.kind = 'cmp';
            const name = document.createElement('span');
            name.className = 'lg-name';
            name.dataset.act = 'settings';
            name.innerHTML = `<i class="lg-swatch" style="background:${c.color}"></i>`;
            name.append(c.symbol);
            const vals = document.createElement('span');
            vals.className = 'lg-vals';
            const btns = document.createElement('span');
            btns.className = 'lg-btns';
            for (const [act, title, svg] of [
              ['toggle', c.visible ? 'Hide' : 'Show', c.visible ? '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/></svg>'],
              ['settings', 'Color', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>'],
              ['remove', 'Remove comparison', '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'],
            ]) {
              const bt = document.createElement('button');
              bt.dataset.act = act; bt.title = title; bt.innerHTML = svg;
              btns.appendChild(bt);
            }
            row.append(name, vals, btns);
            el.appendChild(row);
          }
        }
        for (const ind of this.indicators.filter((i) => i.pane === p)) {
          const row = document.createElement('div');
          row.className = 'lg-row' + (ind.visible ? '' : ' off');
          row.dataset.id = ind.id;
          const name = document.createElement('span');
          name.className = 'lg-name';
          name.textContent = this.indicatorLabel(ind);
          name.dataset.act = 'settings';
          const vals = document.createElement('span');
          vals.className = 'lg-vals';
          const btns = document.createElement('span');
          btns.className = 'lg-btns';
          const mk = (act, title, svg) => {
            const b = document.createElement('button');
            b.dataset.act = act; b.title = title; b.innerHTML = svg;
            btns.appendChild(b);
          };
          mk('toggle', ind.visible ? 'Hide' : 'Show', ind.visible
            ? '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>'
            : '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/></svg>');
          if (ind.def.plots.length) mk('alert', ind.def.plots.some((pl) => pl.style === 'mark') ? 'Alert when a marker appears' : 'Alert on this indicator (crossing a level or another line)', '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>');
          mk('settings', 'Settings', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>');
          if (p !== this.main) {
            mk('up', 'Move pane up', '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>');
            mk('down', 'Move pane down', '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>');
          }
          mk('remove', 'Remove', '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>');
          row.append(name, vals, btns);
          el.appendChild(row);
        }
        p.legendEl = el;
        this.legendLayer.appendChild(el);
      }
      this._legendIdx = -2;
      this._updateLegendValues();
      if (!this._legendBound) {
        this._legendBound = true;
        this.legendLayer.addEventListener('click', (e) => {
          const actEl = e.target.closest('[data-act]'), row = e.target.closest('.lg-row');
          if (!actEl || !row) return;
          const act = actEl.dataset.act, id = row.dataset.id;
          if (row.dataset.kind === 'cmp') { this.onCompareAction(act, id); return; }
          if (act === 'up' || act === 'down') { const ind = this.indicators.find((i) => i.id === id); if (ind) this.movePane(ind.pane.id, act === 'up' ? -1 : 1); return; }
          this.onLegendAction(act, id);
        });
      }
    }

    _updateLegendValues() {
      const n = this.bars.length;
      let idx = n - 1;
      if (this.hover && this.hover.x < this.plotW) idx = clamp(Math.round(this.idxAt(this.hover.x)), 0, n - 1);
      else if (this.syncTime != null && n) idx = clamp(this._syncIdx(), 0, n - 1);
      if (idx === this._legendIdx) return;
      this._legendIdx = idx;
      const main = this.main.legendEl;
      if (!main) return;
      const titleEl = main.querySelector('.lg-title');
      if (titleEl) titleEl.textContent = this.title + (this.brickInfo ? ' · ' + this.brickInfo : '');
      const ohlc = main.querySelector('.lg-ohlc');
      const B = this._dispBars();
      if (ohlc) {
        if (idx >= 0 && B[idx]) {
          const b = B[idx], prev = idx ? B[idx - 1].c : b.o, ch = b.c - prev, cls = b.c >= b.o ? 'up' : 'down';
          const f = (v) => grp(this.fmtPrice(v));
          ohlc.innerHTML = `<i>O</i><b class="${cls}">${f(b.o)}</b><i>H</i><b class="${cls}">${f(b.h)}</b><i>L</i><b class="${cls}">${f(b.l)}</b><i>C</i><b class="${cls}">${f(b.c)}</b>` +
            `<b class="${ch >= 0 ? 'up' : 'down'}">${ch >= 0 ? '+' : ''}${f(ch)} (${ch >= 0 ? '+' : ''}${((ch / prev) * 100).toFixed(2)}%)</b>`;
        } else ohlc.innerHTML = '';
      }
      for (const c of this.compares) {
        const row = this.legendLayer.querySelector(`.lg-row[data-id="${c.id}"] .lg-vals`);
        if (!row) continue;
        const v = c.values[idx];
        if (!c.visible || !(v > 0)) { row.innerHTML = c.visible ? '<b>∅</b>' : ''; continue; }
        let html = `<b style="color:${c.color}">${v.toFixed(decimalsFor(v))}</b>`;
        if (c._base > 0) { const q = (v / c._base - 1) * 100; html += `<b style="color:${c.color}">${q >= 0 ? '+' : ''}${q.toFixed(2)}%</b>`; }
        row.innerHTML = html;
      }
      for (const ind of this.indicators) {
        const row = this.legendLayer.querySelector(`.lg-row[data-id="${ind.id}"] .lg-vals`);
        if (!row) continue;
        if (ind.error) { row.innerHTML = ''; const e = document.createElement('b'); e.className = 'lg-err'; e.textContent = '⚠ ' + ind.error; row.appendChild(e); continue; }
        if (!ind.visible || idx < 0) { row.innerHTML = ''; continue; }
        let html = '';
        for (const pl of ind.def.plots) {
          const arr = ind.out[pl.key];
          if (!arr) continue;
          const v = arr[idx];
          let color = this.plotColor(ind, pl);
          if (pl.palette && ind.out[pl.key + '$i']) color = ind.colors[pl.key + '.' + ind.out[pl.key + '$i'][idx]] || pl.palette[ind.out[pl.key + '$i'][idx]] || color;
          else if (!ind.colors[pl.key] && ind.out[pl.key + '$c']) color = ind.out[pl.key + '$c'][idx] || color;
          if (pl.style === 'mark') { if (v) html += `<b style="color:${color}">${pl.text ? pl.text.replace(/[<&]/g, '') : '●'}</b>`; continue; }
          html += `<b style="color:${color}">${grp(this._fmtPlot(ind, pl, v))}</b>`;
        }
        row.innerHTML = html;
      }
    }

    fmtPrice(v) { return !isFinite(v) ? '—' : this.compact ? fmtCompact(v) : v.toFixed(this.decimals); } // compact: market caps (3.215T)
    _fmtMain(v) { return this._base ? this._fmtPct(v) : this.fmtPrice(v); }

    _fmtPlot(ind, pl, v) {
      if (!isFinite(v)) return '∅';
      if (pl.format === 'volume') return fmtCompact(v);
      if (ind.pane === this.main) return this.fmtPrice(v);
      const a = Math.abs(v);
      if (a >= 1e5) return fmtCompact(v);
      return v.toFixed(a >= 1 || a === 0 ? 2 : a >= 0.01 ? 4 : 6);
    }

    // ------------------------------------------------------------------ coordinates
    xAt(i) { return this.plotW - (this.lastIndex + this.rightOffset - i + 0.5) * this.spacing; }
    idxAt(x) { return this.lastIndex + this.rightOffset + 0.5 - (this.plotW - x) / this.spacing; }
    _f(p, v) { return p.log ? Math.log(Math.max(v, 1e-12)) : v; }
    _fi(p, f) { return p.log ? Math.exp(f) : f; }
    yOf(p, v) { const a = this._f(p, p.min), b = this._f(p, p.max); return p.top + ((b - this._f(p, v)) / (b - a)) * p.h; }
    vOf(p, y) { const a = this._f(p, p.min), b = this._f(p, p.max); return this._fi(p, b - ((y - p.top) / p.h) * (b - a)); }
    paneAt(y) { return this.panes.find((p) => y >= p.top && y < p.top + p.h) || null; }

    timeToIndex(t) {
      const B = this.bars, n = B.length;
      if (!n) return 0;
      if (t >= B[n - 1].t) return n - 1 + (t - B[n - 1].t) / this.interval;
      if (t <= B[0].t) return (t - B[0].t) / this.interval;
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (B[m].t <= t) lo = m; else hi = m; }
      return lo + (t - B[lo].t) / (B[hi].t - B[lo].t);
    }
    indexToTime(i) {
      const B = this.bars, n = B.length;
      if (!n) return 0;
      if (i >= n - 1) return B[n - 1].t + (i - (n - 1)) * this.interval;
      if (i <= 0) return B[0].t + i * this.interval;
      const lo = Math.floor(i);
      return B[lo].t + (i - lo) * (B[lo + 1].t - B[lo].t);
    }
    _pt(pt) { return { x: this.xAt(this.timeToIndex(pt.t)), y: this.yOf(this.main, pt.p) }; }

    _clampView() {
      const n = this.bars.length, vis = this.plotW / this.spacing;
      this.rightOffset = clamp(this.rightOffset, 2.5 - n, Math.max(5, vis * 0.6));
    }

    resetView() {
      const fp = this.chartType === 'footprint';
      this.spacing = fp ? 96 : 8;
      this.rightOffset = fp ? 2 : 6;
      for (const p of this.panes) p.auto = true;
      this.invalidate();
      this._viewChanged();
    }

    _visRange() {
      const n = this.bars.length;
      return [Math.max(0, Math.floor(this.idxAt(0))), Math.min(n - 1, Math.ceil(this.idxAt(this.plotW)))];
    }

    _checkHistory() {
      if (this.onNeedHistory && this.bars.length && this.idxAt(0) < 30) this.onNeedHistory();
    }

    // ------------------------------------------------------------------ scaling
    _autoscale(p, a, b) {
      if (!p.auto) return;
      let lo = Infinity, hi = -Infinity;
      const take = (v) => { if (v === v && v !== Infinity && v !== -Infinity) { if (v < lo) lo = v; if (v > hi) hi = v; } };
      if (p === this.main) {
        const B = this._dispBars(), closeOnly = ['line', 'area', 'baseline', 'stepline'].includes(this.chartType);
        for (let i = a; i <= b; i++) { const x = B[i]; if (closeOnly) take(x.c); else { take(x.h); take(x.l); } }
        if (this._base) for (const c of this.compares) if (c.visible && c._base > 0) for (let i = a; i <= b; i++) if (c.values[i] > 0) take(this._cmpY(c, i));
      }
      // the price pane fits the candles: lines drawn over them (a 200-week average far above the price) may run
      // off the top or bottom instead of squeezing the candles flat (Chart settings → "Fit indicators too")
      const candlesOnly = p === this.main && lo !== Infinity && LOOK.scaleAll !== true;
      for (const ind of this.indicators) {
        if (candlesOnly || ind.pane !== p || !ind.visible || ind.def.scale === 'volume') continue;
        for (const pl of ind.def.plots) {
          if (pl.style === 'mark') continue;
          const arr = ind.out[pl.key];
          if (arr) for (let i = a; i <= b; i++) take(arr[i]);
        }
        if (p !== this.main && ind.def.levels) for (const l of ind.def.levels) take(l);
      }
      if (lo === Infinity) { lo = 0; hi = 1; }
      if (p.log && lo <= 0) p.log = false;
      if (hi === lo) { const d = Math.abs(hi) * 0.01 || 1; lo -= d; hi += d; }
      const fl = this._f(p, lo), fh = this._f(p, hi), span = fh - fl;
      const bottomMargin = p === this.main && this.indicators.some((i) => i.pane === p && i.def.scale === 'volume' && i.visible) ? 0.16 : 0.08;
      p.min = this._fi(p, fl - span * bottomMargin);
      p.max = this._fi(p, fh + span * 0.1);
    }

    _priceTicks(p) {
      if (p === this.main && this._base) return this._pctTicks(p);
      const target = Math.max(2, Math.floor(p.h / 42));
      const lo = Math.min(p.min, p.max), hi = Math.max(p.min, p.max);
      const raw = (hi - lo) / target;
      if (!(raw > 0)) return { ticks: [], step: 1 };
      const mag = 10 ** Math.floor(Math.log10(raw)), norm = raw / mag;
      const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
      const ticks = [];
      let lastY = Infinity;
      for (let v = Math.ceil(lo / step) * step; v <= hi && ticks.length < 200; v += step) {
        const y = this.yOf(p, v);
        if (Math.abs(lastY - y) < 18) continue;
        ticks.push(+v.toPrecision(12));
        lastY = y;
      }
      return { ticks, step };
    }

    // ticks at round percentages, positioned in price space
    _pctTicks(p) {
      const target = Math.max(2, Math.floor(p.h / 42));
      const lo = this._pct(Math.min(p.min, p.max)), hi = this._pct(Math.max(p.min, p.max));
      const raw = (hi - lo) / target;
      if (!(raw > 0)) return { ticks: [], step: 1 };
      const mag = 10 ** Math.floor(Math.log10(raw)), norm = raw / mag;
      const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
      const ticks = [];
      let lastY = Infinity;
      for (let q = Math.ceil(lo / step) * step; q <= hi && ticks.length < 200; q += step) {
        const v = this._base.v * (1 + q / 100), y = this.yOf(p, v);
        if (Math.abs(lastY - y) < 18) continue;
        ticks.push(v);
        lastY = y;
      }
      return { ticks, step };
    }

    _timeTicks(a, b) {
      const B = this.bars, iv = this.interval, out = [];
      if (b < a) return out;
      const units = [
        [5e3, 's'], [10e3, 's'], [15e3, 's'], [30e3, 's'], [60e3, 'm'], [300e3, 'm'], [900e3, 'm'], [1800e3, 'm'], [3600e3, 'h'], [7200e3, 'h'], [14400e3, 'h'], [21600e3, 'h'], [43200e3, 'h'],
        [86400e3, 'd'], [172800e3, 'd'], [604800e3, 'w'], [2629800e3, 'M1'], [7889400e3, 'M3'], [31557600e3, 'Y1'], [157788000e3, 'Y5'],
      ];
      let unit = units[units.length - 1];
      for (const u of units) if (u[0] >= iv && (u[0] / iv) * this.spacing >= 52) { unit = u; break; }
      const key = (t) => {
        const w = t + tzOffset(t), d = new Date(w);
        switch (unit[1]) {
          case 'M1': return d.getUTCFullYear() * 12 + d.getUTCMonth();
          case 'M3': return Math.floor((d.getUTCFullYear() * 12 + d.getUTCMonth()) / 3);
          case 'Y1': return d.getUTCFullYear();
          case 'Y5': return Math.floor(d.getUTCFullYear() / 5);
          case 'w': return Math.floor(w / 86400e3 / 7 + 0.43);
          default: return Math.floor(w / unit[0]);
        }
      };
      let prev = a > 0 ? key(B[a - 1].t) : null, lastX = -Infinity;
      for (let i = a; i <= b; i++) {
        const k = key(B[i].t);
        if (prev !== null && k !== prev) {
          const x = this.xAt(i);
          if (x - lastX > 55) { out.push({ i, label: this._tickLabel(B[i].t, unit[1]) }); lastX = x; }
        }
        prev = k;
      }
      return out;
    }

    _tickLabel(t, u) {
      const d = zd(t);
      if (u === 'Y1' || u === 'Y5') return String(d.getUTCFullYear());
      if (u === 'M1' || u === 'M3') return d.getUTCMonth() === 0 ? String(d.getUTCFullYear()) : MONTHS[d.getUTCMonth()];
      if (u === 'd' || u === 'w') {
        if (d.getUTCDate() === 1 || (u === 'w' && d.getUTCDate() <= 7)) return d.getUTCMonth() === 0 && d.getUTCDate() <= 7 && u === 'w' ? String(d.getUTCFullYear()) : MONTHS[d.getUTCMonth()];
        return String(d.getUTCDate());
      }
      if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) return d.getUTCDate() === 1 ? MONTHS[d.getUTCMonth()] : String(d.getUTCDate());
      if (u === 's' && d.getUTCSeconds()) return pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ':' + pad2(d.getUTCSeconds());
      return pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
    }

    fmtTimeFull(t) {
      const d = zd(t);
      const date = `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;
      return this.interval >= 86400e3 ? date : `${date}  ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}${this.interval < 60e3 ? ':' + pad2(d.getUTCSeconds()) : ''}`;
    }

    // ------------------------------------------------------------------ rendering
    // which corner buttons are on (checked every frame; only touches the DOM when something changed)
    _syncCorner() {
      const key = `${this.pctActive() ? (this.indexMode ? 'i' : 'p') : ''}|${this.main.log ? 1 : 0}|${this.main.auto ? 1 : 0}`;
      if (key === this._cornerKey) return;
      this._cornerKey = key;
      for (const b of this.corner.children) {
        const on = b.dataset.act === 'pct' ? this.pctActive() : b.dataset.act === 'log' ? !!this.main.log : !!this.main.auto;
        b.classList.toggle('on', on);
        if (b.dataset.act === 'pct') b.textContent = this.pctActive() && this.indexMode ? '100' : '%';
        if (b.dataset.act === 'log') b.title = this.main.log ? 'Logarithmic scale on (click for arithmetic)' : 'Arithmetic scale (click for logarithmic)';
      }
    }
    _render() {
      this._syncCorner();
      const ctx = this.ctx, d = window.devicePixelRatio || 1, T = this.theme;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.fillStyle = T.bg;
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.font = '12px ' + getComputedStyle(this.el).fontFamily;
      if (this.bars.length) { // price axis: wide enough for this symbol's price label (1,386.47 · 45,409.79 · 574,724.499)
        const last = this.bars[this.bars.length - 1].c, w = Math.ceil(ctx.measureText(grp(this.fmtPrice(last))).width + 20);
        const aw = clamp(Math.max(74, w), 74, 120);
        if (aw !== this.axisW) { this.axisW = aw; if (this.corner) this.corner.style.width = aw + 'px'; }
      }
      this._layout();
      ctx.textBaseline = 'middle';

      if (!this.bars.length) {
        ctx.fillStyle = T.text;
        ctx.textAlign = 'center';
        ctx.font = '14px ' + getComputedStyle(this.el).fontFamily;
        ctx.fillText(this.message || 'No data', this.plotW / 2, this.H / 2);
        return;
      }
      this._clampView();
      const [a, b] = this._visRange();
      this._computeBase(a, b);
      for (const p of this.panes) this._autoscale(p, a, b);
      const timeTicks = this._timeTicks(a, b);

      for (const p of this.panes) {
        const { ticks, step } = this._priceTicks(p);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, p.top, this.plotW, p.h);
        ctx.clip();
        // grid
        ctx.strokeStyle = T.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (LOOK.hgrid !== false) for (const v of ticks) { const y = Math.round(this.yOf(p, v)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(this.plotW, y); }
        if (LOOK.vgrid !== false) for (const tk of timeTicks) { const x = Math.round(this.xAt(tk.i)) + 0.5; ctx.moveTo(x, p.top); ctx.lineTo(x, p.top + p.h); }
        ctx.stroke();
        // watermark: the symbol, large and faint, behind the price chart
        if (p === this.main && LOOK.watermark && this.watermark) {
          ctx.save();
          ctx.fillStyle = withAlpha(T.text.startsWith('#') ? T.text : '#888888', 0.12);
          const size = Math.max(18, Math.min(72, this.plotW / 12));
          ctx.font = `700 ${size}px ` + getComputedStyle(this.el).fontFamily;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const brand = LOOK.watermark === 'brand', yc = p.top + p.h / 2 - (brand ? size * 0.3 : 0);
          ctx.fillText(this.watermark, this.plotW / 2, yc);
          if (brand) {
            // the app's name under the symbol
            ctx.font = `600 ${Math.round(size * 0.42)}px ` + getComputedStyle(this.el).fontFamily;
            ctx.fillText('Baizak Charts', this.plotW / 2, yc + size * 0.78);
          }
          ctx.restore();
        }

        if (p !== this.main) this._drawLevels(p);
        const inds = this.indicators.filter((i) => i.pane === p && i.visible);
        for (const ind of inds) if (ind.def.scale === 'volume' || ind.def.underlay) this._drawIndicator(ind, p, a, b);
        if (p === this.main) {
          this._drawPriceSeries(p, a, b);
          if (this._base) this._drawCompares(p, a, b);
        }
        for (const ind of inds) if (ind.def.scale !== 'volume' && !ind.def.underlay) this._drawIndicator(ind, p, a, b);
        if (p === this.main) {
          this._drawTrades(p);
          this._drawAlerts(p);
          this._drawTradeLines(p);
          if (!this.drawingsHidden) for (const dr of this.drawings) if (this.shown(dr)) this._drawDrawing(dr, dr === this.selected);
          if (this.creating) this._drawDrawing(this.creating, true);
          if (this.measure) this._drawMeasure();
        }
        ctx.restore();
        this._drawPriceAxis(p, ticks, step);
        // pane separator
        if (p !== this.main) {
          ctx.fillStyle = T.border;
          ctx.fillRect(0, p.top, this.W, 1);
        }
      }
      // axes borders
      ctx.fillStyle = T.border;
      ctx.fillRect(Math.round(this.plotW), 0, 1, this.H);
      ctx.fillRect(0, this.H - this.timeH, this.W, 1);
      this._drawTimeAxis(timeTicks);
      this._drawRangeAxes();
      if (this.events.length) this._drawEvents();
      this._drawCrosshair();
      if (this.picking && this.hover && this.hover.x < this.plotW) {
        // Bar Replay: show where the replay would start
        const x = Math.round(this.xAt(Math.round(this.idxAt(this.hover.x)))) + 0.5;
        ctx.save();
        ctx.fillStyle = withAlpha(T.line, 0.08);
        ctx.fillRect(x, 0, this.plotW - x, this.H - this.timeH);
        ctx.strokeStyle = T.line;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.H - this.timeH); ctx.stroke();
        ctx.font = '600 11px ' + getComputedStyle(this.el).fontFamily;
        const label = 'Click to start the replay here', w = ctx.measureText(label).width + 14;
        const lx = Math.min(x + 6, this.plotW - w - 4);
        ctx.fillStyle = T.line;
        ctx.fillRect(lx, 8, w, 20);
        ctx.fillStyle = '#fff';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx + 7, 18);
        ctx.restore();
      }
    }

    // ---- strategy trades: entry and exit marks joined by a dotted line, green for a profit, red for a loss
    setTrades(trades) { this.trades = trades && trades.length ? trades : null; this.invalidate(); }
    _drawTrades(p) {
      const list = this.trades;
      if (!list || !this.bars.length) return;
      const ctx = this.ctx, T = this.theme, a = this.idxAt(0) - 2, b = this.idxAt(this.plotW) + 2;
      ctx.save();
      ctx.font = '600 10px ' + getComputedStyle(this.el).fontFamily;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const mark = (x, y, up, color, text) => {
        const s = 5, tip = up ? y + 3 : y - 3, base = up ? tip + s * 1.6 : tip - s * 1.6;
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.moveTo(x, tip); ctx.lineTo(x - s, base); ctx.lineTo(x + s, base); ctx.closePath(); ctx.fill();
        const w = ctx.measureText(text).width + 8, ty = up ? base + 9 : base - 9;
        ctx.fillRect(x - w / 2, ty - 7, w, 14);
        ctx.fillStyle = '#fff';
        ctx.fillText(text, x, ty + 0.5);
      };
      for (const tr of list) {
        const i0 = this.timeToIndex(tr.entryT), i1 = this.timeToIndex(tr.exitT);
        if (i1 < a || i0 > b) continue;
        const x0 = this.xAt(i0), x1 = this.xAt(i1), y0 = this.yOf(p, tr.entryPrice), y1 = this.yOf(p, tr.exitPrice);
        const res = tr.pnl > 0 ? T.up : T.down;
        ctx.strokeStyle = withAlpha(res, 0.8);
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.setLineDash([]);
        const long = tr.dir > 0;
        mark(x0, y0, long, long ? T.line : '#E040FB', long ? 'Long' : 'Short');
        if (!tr.open) mark(x1, y1, !long, res, `${tr.pnlPct >= 0 ? '+' : ''}${tr.pnlPct.toFixed(1)}%`);
      }
      ctx.restore();
    }

    // show the candles from t0 to t1 (date-range buttons)
    setVisibleRange(t0, t1) {
      if (!this.bars.length) return;
      const i0 = this.timeToIndex(t0), i1 = Math.min(this.timeToIndex(t1), this.lastIndex);
      this.spacing = clamp((this.plotW * 0.94) / Math.max(1, i1 - i0 + 1), 0.5, this.maxSp); // (down to 2 candles per pixel, so a day of 1m candles fits)
      this.rightOffset = i1 - this.lastIndex + 2;
      this._clampView();
      this._checkHistory();
      this._viewChanged();
      this._legendIdx = -2;
      this.invalidate();
    }

    // center the chart on a time (Strategy Tester: jump to a trade)
    scrollToTime(t) {
      if (!this.bars.length) return;
      this.rightOffset = this.plotW / (2 * this.spacing) + this.timeToIndex(t) - this.lastIndex - 0.5;
      this._clampView();
      this._checkHistory();
      this._viewChanged();
      this._legendIdx = -2;
      this.invalidate();
    }
    // wait for a click on the chart; cb gets the time of the clicked candle
    pickTime(cb) { this.picking = cb; this.select(null); this.invalidate(); }
    cancelPick() { if (!this.picking) return false; this.picking = null; this.invalidate(); return true; }

    _drawLevels(p) {
      const ctx = this.ctx, T = this.theme;
      for (const ind of this.indicators) {
        if (ind.pane !== p || !ind.visible) continue;
        const def = ind.def;
        if (def.bandFill) {
          const y1 = this.yOf(p, def.bandFill[0]), y2 = this.yOf(p, def.bandFill[1]);
          ctx.fillStyle = ind.colors.band || def.bandColor || T.band;
          ctx.fillRect(0, Math.min(y1, y2), this.plotW, Math.abs(y2 - y1));
        }
        if (def.levels) {
          ctx.strokeStyle = T.level;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          for (const l of def.levels) { const y = Math.round(this.yOf(p, l)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(this.plotW, y); }
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    _drawPriceSeries(p, a, b) {
      const ctx = this.ctx, T = this.theme, B = this._dispBars(), sp = this.spacing;
      const type = this.chartType;
      const lo = Math.max(0, a - 1), hi = Math.min(B.length - 1, b + 1);
      if (type === 'tpo') { this._drawTPO(p, lo, hi); return; }
      if (type === 'footprint') { this._drawFootprint(p, lo, hi); return; }
      if (type === 'stepline') {
        ctx.beginPath();
        for (let i = lo; i <= hi; i++) {
          const x = this.xAt(i), y = this.yOf(p, B[i].c);
          if (i === lo) ctx.moveTo(x - sp / 2, y); else ctx.lineTo(x - sp / 2, this.yOf(p, B[i - 1].c)), ctx.lineTo(x - sp / 2, y);
          ctx.lineTo(x + sp / 2, y);
        }
        ctx.strokeStyle = T.line;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineWidth = 1;
        return;
      }
      if (type === 'baseline') {
        // a line around a base level (the close of the first bar on screen): filled green above, red below
        const base = B[clamp(a, 0, B.length - 1)].c, yb = Math.round(this.yOf(p, base)) + 0.5;
        const path = () => { ctx.beginPath(); for (let i = lo; i <= hi; i++) { const x = this.xAt(i), y = this.yOf(p, B[i].c); i === lo ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } };
        for (const [up, y0, y1] of [[true, p.top, yb], [false, yb, p.top + p.h]]) {
          ctx.save();
          ctx.beginPath(); ctx.rect(0, y0, this.plotW, y1 - y0); ctx.clip();
          path();
          ctx.lineTo(this.xAt(hi), yb); ctx.lineTo(this.xAt(lo), yb); ctx.closePath();
          ctx.fillStyle = withAlpha(up ? T.up : T.down, 0.14);
          ctx.fill();
          path();
          ctx.strokeStyle = up ? T.up : T.down;
          ctx.lineWidth = 2;
          ctx.lineJoin = 'round';
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.strokeStyle = T.level;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(0, yb); ctx.lineTo(this.plotW, yb); ctx.stroke();
        ctx.restore();
        return;
      }
      if (type === 'line' || type === 'area') {
        ctx.beginPath();
        for (let i = lo; i <= hi; i++) { const x = this.xAt(i), y = this.yOf(p, B[i].c); i === lo ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
        if (type === 'area') {
          ctx.save();
          ctx.lineTo(this.xAt(hi), p.top + p.h);
          ctx.lineTo(this.xAt(lo), p.top + p.h);
          ctx.closePath();
          const g = ctx.createLinearGradient(0, p.top, 0, p.top + p.h);
          g.addColorStop(0, T.area);
          g.addColorStop(1, withAlpha(T.line, 0));
          ctx.fillStyle = g;
          ctx.fill();
          ctx.restore();
          ctx.beginPath();
          for (let i = lo; i <= hi; i++) { const x = this.xAt(i), y = this.yOf(p, B[i].c); i === lo ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
        }
        ctx.strokeStyle = T.line;
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.lineWidth = 1;
        return;
      }
      if (type === 'renko' || type === 'linebreak') {
        // bricks (and line-break lines) touch each other: full width, no wicks
        const bw2 = Math.max(1, Math.floor(sp * 0.9));
        for (let i = lo; i <= hi; i++) {
          const k = B[i], up = k.c >= k.o, x0 = Math.round(this.xAt(i) - bw2 / 2);
          const top = Math.round(this.yOf(p, k.h)), bot = Math.round(this.yOf(p, k.l));
          ctx.fillStyle = withAlpha(up ? T.up : T.down, 0.85);
          ctx.fillRect(x0, top, bw2, Math.max(1, bot - top));
          if (bw2 >= 4) { ctx.strokeStyle = up ? T.up : T.down; ctx.strokeRect(x0 + 0.5, top + 0.5, bw2 - 1, Math.max(0, bot - top - 1)); }
        }
        return;
      }
      if (type === 'kagi') {
        // vertical lines joined by short horizontals; thick and green while yang, thin and red while yin
        const seg = (x1, y1, x2, y2, yang) => {
          ctx.strokeStyle = yang ? T.up : T.down;
          ctx.lineWidth = yang ? 2.5 : 1.2;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        };
        ctx.lineCap = 'square';
        for (let i = lo; i <= hi; i++) {
          const k = B[i], s = k.kagi, x = Math.round(this.xAt(i)) + 0.5, yo = this.yOf(p, k.o), yc = this.yOf(p, k.c);
          if (i > 0) seg(Math.round(this.xAt(i - 1)) + 0.5, yo, x, yo, s.s0);
          if (s.sw !== null) { const ys = this.yOf(p, s.sw); seg(x, yo, x, ys, s.s0); seg(x, ys, x, yc, s.s1); }
          else seg(x, yo, x, yc, s.s0);
        }
        ctx.lineCap = 'butt';
        ctx.lineWidth = 1;
        return;
      }
      if (type === 'pnf') {
        // an X or an O for every box of each column
        const w = Math.max(2, sp * 0.8);
        ctx.lineWidth = Math.max(1, Math.min(2, sp / 8));
        for (let i = lo; i <= hi; i++) {
          const k = B[i].pnf, x = this.xAt(i);
          const hBox = Math.abs(this.yOf(p, k.lo) - this.yOf(p, k.lo + k.box));
          const r = Math.max(1, Math.min(w, hBox) / 2 - 1);
          ctx.strokeStyle = k.x ? T.up : T.down;
          const nBoxes = Math.round((k.hi - k.lo) / k.box);
          for (let j = 0; j <= nBoxes && j < 2000; j++) {
            const y = this.yOf(p, k.lo + j * k.box);
            if (y < p.top - r || y > p.top + p.h + r) continue;
            ctx.beginPath();
            if (k.x) { ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); }
            else ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.lineWidth = 1;
        return;
      }
      let bw = Math.max(1, Math.floor(sp * 0.72));
      if (bw > 2 && bw % 2 === 0) bw -= 1;
      // volume candles: width by volume, the busiest candle on screen gets the full width
      let vmax = 0;
      if (type === 'volcandles') for (let i = lo; i <= hi; i++) if ((B[i].v || 0) > vmax) vmax = B[i].v;
      for (const up of [true, false]) {
        ctx.fillStyle = up ? T.up : T.down;
        ctx.strokeStyle = up ? T.up : T.down;
        for (let i = lo; i <= hi; i++) {
          const k = B[i], isUp = k.c >= k.o;
          if (isUp !== up) continue;
          const x0 = Math.round(this.xAt(i) - bw / 2), wx = x0 + (bw >> 1);
          const yh = this.yOf(p, k.h), yl = this.yOf(p, k.l), yo = this.yOf(p, k.o), yc = this.yOf(p, k.c);
          if (type === 'hilo') {
            // high-low: a box from the low to the high
            const top = Math.round(yh), hh = Math.max(1, Math.round(yl) - top);
            ctx.fillRect(x0, top, bw, hh);
            continue;
          }
          if (type === 'volcandles') {
            const w = vmax > 0 ? Math.max(1, Math.round(sp * 0.95 * Math.sqrt((k.v || 0) / vmax))) : bw, xv = Math.round(this.xAt(i) - w / 2);
            ctx.fillRect(Math.round(this.xAt(i)), Math.round(yh), 1, Math.max(1, Math.round(yl) - Math.round(yh)));
            ctx.fillRect(xv, Math.round(Math.min(yo, yc)), w, Math.max(1, Math.round(Math.abs(yc - yo))));
            continue;
          }
          if (type === 'bars') {
            const tick = Math.max(1, bw >> 1);
            ctx.fillRect(wx, Math.round(yh), 1, Math.max(1, Math.round(yl) - Math.round(yh)));
            ctx.fillRect(wx - tick, Math.round(yo), tick, 1);
            ctx.fillRect(wx + 1, Math.round(yc), tick, 1);
            continue;
          }
          const top = Math.round(Math.min(yo, yc)), bot = Math.round(Math.max(yo, yc)), bh = Math.max(1, bot - top);
          if (type === 'hollow' && up && bw >= 3) {
            ctx.fillRect(wx, Math.round(yh), 1, top - Math.round(yh));
            ctx.fillRect(wx, top + bh, 1, Math.round(yl) - top - bh);
            ctx.strokeRect(x0 + 0.5, top + 0.5, bw - 1, Math.max(0, bh - 1));
          } else {
            ctx.fillRect(wx, Math.round(yh), 1, Math.max(1, Math.round(yl) - Math.round(yh)));
            ctx.fillRect(x0, top, bw, bh);
          }
        }
      }
    }

    // ---- TPO (market profile): each session's candles become letters (A, B, C…) at every price they
    // traded, stacked to the right from the session's start; the widest row is the point of control
    _tpoKey(t) {
      const iv = this.rawInterval, D = 86400e3, lt = t + tzOffset(t);
      // a composite merges N sessions into one profile (Chart settings → TPO → Sessions per profile)
      const n = Math.max(1, Math.round(((this.brickOpts.tpo || {}).merge) || 1));
      let k;
      if (iv <= 3600e3) k = Math.floor(lt / D);                // a day of up-to-1-hour periods
      else if (iv <= 4 * 3600e3) k = Math.floor((lt / D + 3) / 7);  // a week (Monday) of 2–4 hour periods
      else { const d = new Date(lt); k = d.getUTCFullYear() * 12 + d.getUTCMonth(); } // a month of days
      return n > 1 ? Math.floor(k / n) : k;
    }
    tpoRowSize(p) {
      const o = this.brickOpts.tpo || {};
      if (o.mode === 'fixed' && o.size > 0) return o.size;
      const mid = p.top + p.h / 2;
      return niceSize(Math.abs(this.vOf(p, mid) - this.vOf(p, mid + 13)) || 1);
    }
    _drawTPO(p, lo, hi) {
      const ctx = this.ctx, T = this.theme, B = this.bars, sp = this.spacing;
      if (!B.length) return;
      const rs = this.tpoRowSize(p), va = ((this.brickOpts.tpo || {}).va || 70) / 100;
      const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
      let s0 = lo;
      while (s0 > 0 && this._tpoKey(B[s0 - 1].t) === this._tpoKey(B[lo].t)) s0--;
      const font = getComputedStyle(this.el).fontFamily;
      while (s0 <= hi) {
        const key = this._tpoKey(B[s0].t);
        let s1 = s0;
        while (s1 + 1 < B.length && this._tpoKey(B[s1 + 1].t) === key) s1++;
        // rows: which periods traded at each price row
        const rows = new Map();
        for (let k = s0; k <= s1; k++) {
          const r0 = Math.floor(B[k].l / rs + 1e-9), r1 = Math.floor(B[k].h / rs - 1e-9);
          for (let r = r0; r <= Math.max(r0, r1); r++) { let l = rows.get(r); if (!l) rows.set(r, (l = [])); l.push(k - s0); }
        }
        const keys = [...rows.keys()].sort((x, y) => x - y);
        let poc = keys[0], total = 0;
        const mid = (Math.min(...keys) + Math.max(...keys)) / 2;
        for (const r of keys) { const n = rows.get(r).length; total += n; if (n > rows.get(poc).length || (n === rows.get(poc).length && Math.abs(r - mid) < Math.abs(poc - mid))) poc = r; }
        // value area: grow from the point of control toward the busier side until it holds `va` of the letters
        let vLo = poc, vHi = poc, inVa = rows.get(poc).length;
        while (inVa < total * va) {
          const up = rows.has(vHi + 1) ? rows.get(vHi + 1).length : -1, dn = rows.has(vLo - 1) ? rows.get(vLo - 1).length : -1;
          if (up < 0 && dn < 0) break;
          if (up >= dn) { vHi++; inVa += Math.max(0, up); } else { vLo--; inVa += Math.max(0, dn); }
        }
        const x0 = this.xAt(s0) - sp / 2, xEnd = this.xAt(s1) + sp / 2;
        if (xEnd >= 0 && x0 <= this.plotW) {
          // session start line
          ctx.strokeStyle = T.level; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(Math.round(x0) + 0.5, p.top); ctx.lineTo(Math.round(x0) + 0.5, p.top + p.h); ctx.stroke(); ctx.setLineDash([]);
          const rowPx = Math.abs(this.yOf(p, (poc + 1) * rs) - this.yOf(p, poc * rs));
          const letters = sp >= 7 && rowPx >= 8;
          ctx.font = `600 ${Math.max(8, Math.min(12, Math.floor(Math.min(sp, rowPx) * 0.95)))}px ${font}`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const nPer = s1 - s0 + 1;
          for (const r of keys) {
            const yT = this.yOf(p, (r + 1) * rs), yB = this.yOf(p, r * rs);
            if (yB < p.top || yT > p.top + p.h) continue;
            const inside = r >= vLo && r <= vHi, list = rows.get(r);
            if (r === poc) { ctx.fillStyle = withAlpha(T.alert, 0.16); ctx.fillRect(x0, yT, xEnd - x0, yB - yT); }
            for (let j = 0; j < list.length; j++) {
              const xx = x0 + j * sp;
              if (xx > this.plotW) break;
              // early periods cooler, late periods warmer
              const hue = 210 - 170 * (list[j] / Math.max(1, nPer - 1));
              const col = `hsla(${hue}, 70%, ${T.bg.startsWith('#F') ? 42 : 60}%, ${inside ? 0.95 : 0.4})`;
              if (letters) { ctx.fillStyle = r === poc ? T.alert : col; ctx.fillText(LET[list[j] % LET.length], xx + sp / 2, (yT + yB) / 2 + 0.5); }
              else { ctx.fillStyle = r === poc ? T.alert : col; ctx.fillRect(xx + (sp > 3 ? 0.5 : 0), yT + (rowPx > 3 ? 0.5 : 0), Math.max(1, sp - (sp > 3 ? 1 : 0)), Math.max(1, yB - yT - (rowPx > 3 ? 1 : 0))); }
            }
          }
          // single prints: rows inside the profile only one period traded at (a fast move, often revisited)
          if ((this.brickOpts.tpo || {}).singles !== false) {
            const kmin = keys[0], kmax = keys[keys.length - 1];
            ctx.fillStyle = withAlpha(T.line, 0.85);
            for (const r of keys) {
              if (r === kmin || r === kmax || rows.get(r).length !== 1) continue;
              const yT = this.yOf(p, (r + 1) * rs), yB = this.yOf(p, r * rs);
              if (yB < p.top || yT > p.top + p.h) continue;
              ctx.fillRect(Math.round(x0) - 7, yT + 0.5, 3, Math.max(1, yB - yT - 1));
            }
          }
          // initial balance (first two periods), the open and the close
          const ib = B.slice(s0, Math.min(s1, s0 + 1) + 1), ibH = Math.max(...ib.map((x) => x.h)), ibL = Math.min(...ib.map((x) => x.l));
          ctx.fillStyle = T.line; ctx.fillRect(Math.round(x0) - 3, this.yOf(p, ibH), 2, Math.max(1, this.yOf(p, ibL) - this.yOf(p, ibH)));
          const yo = this.yOf(p, B[s0].o), yc = this.yOf(p, B[s1].c);
          ctx.fillStyle = T.textStrong;
          ctx.beginPath(); ctx.moveTo(x0 - 1, yo); ctx.lineTo(x0 - 7, yo - 4); ctx.lineTo(x0 - 7, yo + 4); ctx.closePath(); ctx.fill();
          const xc = x0 + Math.max(1, (rows.get(Math.floor(B[s1].c / rs + 1e-9)) || []).length) * sp + 2;
          ctx.beginPath(); ctx.moveTo(xc, yc); ctx.lineTo(xc + 6, yc - 4); ctx.lineTo(xc + 6, yc + 4); ctx.closePath(); ctx.fill();
          // point of control across the session
          const yp = Math.round(this.yOf(p, (poc + 0.5) * rs)) + 0.5;
          ctx.strokeStyle = T.alert; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(x0 + rows.get(poc).length * sp + 2, yp); ctx.lineTo(xEnd, yp); ctx.stroke(); ctx.setLineDash([]);
        }
        s0 = s1 + 1;
      }
      ctx.textBaseline = 'middle';
      ctx.font = '11px ' + font;
    }

    // ---- footprint: each candle split into price rows, sell volume (aggressive sellers) on the left and
    // buy volume on the right, shaded by the difference; the busiest row is outlined. Candles without trade
    // data are drawn as plain candles.
    fpRowSize(p) {
      const o = this.brickOpts.footprint || {}, F = this.footprint;
      if (o.mode === 'fixed' && o.size > 0) return o.size;
      const mid = p.top + p.h / 2, want = Math.abs(this.vOf(p, mid) - this.vOf(p, mid + 15)) || 1;
      return Math.max(F && F.fine ? F.fine : 0, niceSize(want));
    }
    _drawFootprint(p, lo, hi) {
      const ctx = this.ctx, T = this.theme, B = this.bars, sp = this.spacing, F = this.footprint;
      const rs = this.fpRowSize(p), font = getComputedStyle(this.el).fontFamily;
      const cells = [];
      let vmax = 0;
      for (let i = lo; i <= hi; i++) {
        const m = F && F.bars.get(B[i].t);
        if (!m || !m.size) { cells.push(null); continue; }
        const rows = new Map();
        let buy = 0, sell = 0;
        for (const [k, v] of m) {
          const r = Math.floor((k * F.fine) / rs + 1e-9);
          let c = rows.get(r);
          if (!c) rows.set(r, (c = [0, 0]));
          c[0] += v[0]; c[1] += v[1]; buy += v[0]; sell += v[1];
        }
        for (const c of rows.values()) vmax = Math.max(vmax, c[0], c[1]);
        cells.push({ rows, buy, sell });
      }
      const rowPx = Math.abs(this.yOf(p, B[hi].c + rs) - this.yOf(p, B[hi].c));
      const text = sp >= 56 && rowPx >= 10;
      const FO = this.brickOpts.footprint || {}, view = FO.view || 'bidask';
      // untouched points of control: each candle's busiest price, carried right until a later candle trades
      // through it (from the first candle with trade data on screen)
      if (FO.naked !== false) {
        const pocs = [];
        for (let i = lo; i <= hi; i++) {
          const c = cells[i - lo];
          if (c) { let pr = null, pv = -1; for (const [r, v] of c.rows) if (v[0] + v[1] > pv) { pv = v[0] + v[1]; pr = (r + 0.5) * rs; } pocs.push({ i, price: pr, end: null }); }
          for (const q of pocs) if (q.end === null && q.i < i && B[i].l <= q.price && B[i].h >= q.price) q.end = i;
        }
        ctx.save();
        ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
        for (const q of pocs) {
          if (q.end !== null) continue;
          const y = Math.round(this.yOf(p, q.price)) + 0.5;
          if (y < p.top || y > p.top + p.h) continue;
          ctx.strokeStyle = withAlpha(T.alert, 0.75);
          ctx.beginPath(); ctx.moveTo(this.xAt(q.i) + sp / 2, y); ctx.lineTo(this.plotW, y); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.font = `${Math.max(9, Math.min(12, Math.floor(rowPx * 0.8)))}px ${font}`;
      ctx.textBaseline = 'middle';
      const fmtV = (v) => (v >= 1000 ? fmtCompact(v) : v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v > 0 ? (+v.toPrecision(2)).toString() : '0');
      for (let i = lo; i <= hi; i++) {
        const k = B[i], c = cells[i - lo], xc = this.xAt(i);
        const yh = this.yOf(p, k.h), yl = this.yOf(p, k.l), yo = this.yOf(p, k.o), yc = this.yOf(p, k.c), up = k.c >= k.o;
        if (!c || sp < 14) {
          // a plain candle
          let bw = Math.max(1, Math.floor(Math.min(sp, 24) * 0.72));
          ctx.fillStyle = up ? T.up : T.down;
          ctx.fillRect(Math.round(xc), Math.round(yh), 1, Math.max(1, Math.round(yl) - Math.round(yh)));
          ctx.fillRect(Math.round(xc - bw / 2), Math.round(Math.min(yo, yc)), bw, Math.max(1, Math.round(Math.abs(yc - yo))));
          continue;
        }
        const left = xc - sp / 2 + 1, w = sp - 2, cx0 = left + 6, cw = w - 7, half = cw / 2;
        // the candle itself, thin, at the left edge
        ctx.fillStyle = up ? T.up : T.down;
        ctx.fillRect(Math.round(left + 2), Math.round(yh), 1, Math.max(1, Math.round(yl) - Math.round(yh)));
        ctx.fillRect(Math.round(left + 1), Math.round(Math.min(yo, yc)), 3, Math.max(1, Math.round(Math.abs(yc - yo))));
        let poc = null, pv = -1;
        for (const [r, v] of c.rows) if (v[0] + v[1] > pv) { pv = v[0] + v[1]; poc = r; }
        // stacked imbalances: three or more rows in a row where one side outweighs the other 3 to 1 (diagonally)
        const imbAt = (r) => {
          const v = c.rows.get(r); if (!v) return 0;
          const below = c.rows.get(r - 1), above = c.rows.get(r + 1);
          if (v[0] > 0 && below && below[1] > 0 && v[0] >= 3 * below[1]) return 1;
          if (v[1] > 0 && above && above[0] > 0 && v[1] >= 3 * above[0]) return -1;
          return 0;
        };
        if (FO.stacked !== false) {
          const rk = [...c.rows.keys()].sort((a2, b2) => a2 - b2);
          let run = [], side = 0;
          const flush = () => {
            if (run.length >= 3) {
              const yT = this.yOf(p, (run[run.length - 1] + 1) * rs), yB = this.yOf(p, run[0] * rs);
              ctx.fillStyle = withAlpha(side > 0 ? T.up : T.down, 0.13);
              ctx.fillRect(xc + sp / 2, yT, Math.max(0, this.plotW - xc - sp / 2), yB - yT);
              ctx.fillStyle = side > 0 ? T.up : T.down;
              ctx.fillRect(Math.round(left + w - 2), yT, 2, yB - yT);
            }
            run = []; side = 0;
          };
          for (const r of rk) { const m = imbAt(r); if (m && (m === side || !run.length) && (!run.length || r === run[run.length - 1] + 1)) { run.push(r); side = m; } else { flush(); if (m) { run.push(r); side = m; } } }
          flush();
        }
        let dmax = 0;
        if (view === 'delta') for (const v of c.rows.values()) dmax = Math.max(dmax, Math.abs(v[0] - v[1]));
        for (const [r, v] of c.rows) {
          const yT = this.yOf(p, (r + 1) * rs), yB = this.yOf(p, r * rs);
          if (yB < p.top || yT > p.top + p.h) continue;
          const hh = Math.max(1, yB - yT - (rowPx > 4 ? 1 : 0));
          if (view === 'volume' || view === 'delta') {
            // one bar per row: total volume (a profile), or buys minus sells
            const tot = v[0] + v[1], d = v[0] - v[1], frac = view === 'volume' ? (vmax ? tot / (2 * vmax) : 0) : dmax ? Math.abs(d) / dmax : 0;
            ctx.fillStyle = view === 'volume' ? withAlpha(T.line, 0.25 + 0.5 * frac) : withAlpha(d >= 0 ? T.up : T.down, 0.2 + 0.6 * frac);
            ctx.fillRect(cx0, yT, Math.max(1, cw * Math.min(1, frac)), hh);
            if (r === poc) { ctx.strokeStyle = T.alert; ctx.lineWidth = 1; ctx.strokeRect(Math.round(cx0) + 0.5, Math.round(yT) + 0.5, Math.round(cw) - 1, Math.max(1, Math.round(hh) - 1)); }
            if (text) {
              ctx.textAlign = 'left'; ctx.fillStyle = view === 'delta' ? (d >= 0 ? T.up : T.down) : T.textStrong; ctx.font = `${Math.max(9, Math.min(12, Math.floor(rowPx * 0.8)))}px ${font}`;
              ctx.fillText(view === 'volume' ? fmtV(tot) : (d >= 0 ? '+' : '−') + fmtV(Math.abs(d)), cx0 + 4, (yT + yB) / 2 + 0.5);
            }
            continue;
          }
          // shade each side by its own volume
          ctx.fillStyle = withAlpha(T.down, 0.1 + 0.75 * (vmax ? v[1] / vmax : 0)); ctx.fillRect(cx0, yT, half - 0.5, hh);
          ctx.fillStyle = withAlpha(T.up, 0.1 + 0.75 * (vmax ? v[0] / vmax : 0)); ctx.fillRect(cx0 + half + 0.5, yT, half - 0.5, hh);
          if (r === poc) { ctx.strokeStyle = T.alert; ctx.lineWidth = 1; ctx.strokeRect(Math.round(cx0) + 0.5, Math.round(yT) + 0.5, Math.round(cw) - 1, Math.max(1, Math.round(hh) - 1)); }
          if (text) {
            // diagonal imbalance: buyers here vs sellers one row lower (and the reverse), 3 to 1 or more
            const below = c.rows.get(r - 1), above = c.rows.get(r + 1);
            const bImb = v[0] > 0 && v[0] >= 3 * (below ? below[1] : 0) && (below ? below[1] : 0) > 0, sImb = v[1] > 0 && v[1] >= 3 * (above ? above[0] : 0) && (above ? above[0] : 0) > 0;
            const ym = (yT + yB) / 2 + 0.5;
            ctx.textAlign = 'right'; ctx.fillStyle = sImb ? T.down : T.textStrong; ctx.font = `${sImb ? '700 ' : ''}${Math.max(9, Math.min(12, Math.floor(rowPx * 0.8)))}px ${font}`;
            ctx.fillText(fmtV(v[1]), cx0 + half - 3, ym);
            ctx.textAlign = 'left'; ctx.fillStyle = bImb ? T.up : T.textStrong; ctx.font = `${bImb ? '700 ' : ''}${Math.max(9, Math.min(12, Math.floor(rowPx * 0.8)))}px ${font}`;
            ctx.fillText(fmtV(v[0]), cx0 + half + 3, ym);
          }
        }
        // unfinished auctions: both buyers and sellers traded at the candle's very top (or bottom) row, so the
        // auction there didn't finish; price often comes back to it
        if (FO.unfinished !== false) {
          const rk = [...c.rows.keys()], top = Math.max(...rk), bot = Math.min(...rk), vt = c.rows.get(top), vb = c.rows.get(bot);
          ctx.fillStyle = T.warn || '#F5A623';
          const mark = (r, upSide) => { const y = this.yOf(p, upSide ? (r + 1) * rs : r * rs); ctx.beginPath(); ctx.moveTo(left + w - 1, y); ctx.lineTo(left + w - 7, y + (upSide ? -4 : 4)); ctx.lineTo(left + w - 13, y); ctx.closePath(); ctx.fill(); };
          if (vt && vt[0] > 0 && vt[1] > 0 && rk.length > 1) mark(top, true);
          if (vb && vb[0] > 0 && vb[1] > 0 && rk.length > 1) mark(bot, false);
        }
        // the candle's delta (buys minus sells) and volume under it
        if (sp >= 40) {
          const d = c.buy - c.sell, y = Math.min(p.top + p.h - 20, yl + 12);
          ctx.textAlign = 'center';
          ctx.font = `600 10px ${font}`;
          ctx.fillStyle = d >= 0 ? T.up : T.down;
          ctx.fillText((d >= 0 ? '+' : '−') + fmtV(Math.abs(d)), xc, y);
          ctx.fillStyle = T.text; ctx.font = `10px ${font}`;
          ctx.fillText(fmtV(c.buy + c.sell), xc, y + 12);
        }
      }
      ctx.textAlign = 'left';
      ctx.font = '11px ' + font;
    }

    _drawIndicator(ind, p, a, b) {
      const ctx = this.ctx, out = ind.out, def = ind.def, sp = this.spacing;
      if (!out) return;
      const lo = Math.max(0, a - 1), hi = Math.min(this.bars.length - 1, b + 1);
      let yfn = (v) => this.yOf(p, v);
      let baseY = null;
      if (def.scale === 'volume') {
        let mx = 0;
        for (const pl of def.plots) { const arr = out[pl.key]; if (arr) for (let i = a; i <= b; i++) if (arr[i] > mx) mx = arr[i]; }
        const bottom = p.top + p.h, hh = p.h * 0.18;
        yfn = (v) => bottom - (mx ? (v / mx) * hh : 0);
        baseY = bottom;
      }
      // fills between two plots; the color can change per bar (up/down colors, or a script's per-bar colors)
      for (const f of def.fills || []) {
        const A = out[f.from], Bv = out[f.to];
        if (!A || !Bv) continue;
        const perBar = !ind.colors[f.key] && out[f.key + '$c'];
        const up = ind.colors[f.key] || f.color, down = f.colorDown ? ind.colors[f.key + 'Down'] || f.colorDown : up;
        const colorAt = (k) => (perBar ? perBar[k] || up : A[k] >= Bv[k] ? up : down);
        const ok = (k) => isFinite(A[k]) && isFinite(Bv[k]);
        let i = lo;
        while (i <= hi) {
          while (i <= hi && !ok(i)) i++;
          if (i > hi) break;
          const col = colorAt(i);
          let j = i;
          while (j + 1 <= hi && ok(j + 1) && colorAt(j + 1) === col) j++;
          const end = j + 1 <= hi && ok(j + 1) ? j + 1 : j; // reach into the next run so there is no gap
          ctx.beginPath();
          for (let k = i; k <= end; k++) { const x = this.xAt(k), y = yfn(A[k]); k === i ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
          for (let k = end; k >= i; k--) ctx.lineTo(this.xAt(k), yfn(Bv[k]));
          ctx.closePath();
          ctx.fillStyle = col;
          ctx.fill();
          i = j + 1;
        }
      }
      for (const pl of def.plots) {
        const arr = out[pl.key];
        if (!arr) continue;
        if (pl.hidden) continue; // (still in the legend, alerts and fills)
        const color = this.plotColor(ind, pl), style = pl.style || 'line';
        // per-bar colors: palette indexes (built-ins) or color strings (scripts); a color picked in settings wins
        const idx = out[pl.key + '$i'], cols = !ind.colors[pl.key] && out[pl.key + '$c'];
        const colorAt = (i) => (idx ? ind.colors[pl.key + '.' + idx[i]] || pl.palette[idx[i]] : cols ? cols[i] || color : color);
        if (style === 'mark') { this._drawMarks(ind, pl, p, lo, hi, arr, colorAt, yfn); continue; }
        if (style === 'histogram') {
          const zero = baseY ?? yfn(0);
          let w = def.scale === 'volume' ? Math.max(1, Math.floor(sp * 0.72)) : Math.max(1, Math.floor(sp * 0.45));
          if (w > 2 && w % 2 === 0) w -= 1;
          for (let i = lo; i <= hi; i++) {
            const v = arr[i];
            if (!isFinite(v)) continue;
            ctx.fillStyle = colorAt(i);
            const y = yfn(v), x0 = Math.round(this.xAt(i) - w / 2);
            ctx.fillRect(x0, Math.round(Math.min(y, zero)), w, Math.max(1, Math.round(Math.abs(zero - y))));
          }
        } else if (style === 'dots') {
          const r = clamp(sp * 0.18, 1, 2.5) * Math.max(1, (pl.width || 1.25) / 1.5);
          for (let i = lo; i <= hi; i++) {
            const v = arr[i];
            if (!isFinite(v)) continue;
            ctx.fillStyle = colorAt(i);
            ctx.beginPath();
            ctx.arc(this.xAt(i), yfn(v), r, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // lines: Line (joins over missing values), Line with breaks, Step line, Step line with breaks,
          // Step line with diamonds (a diamond wherever the value changes)
          const st = this.plotStyle(ind, pl);
          const step = st.type.startsWith('step'), breaks = st.type === 'linebr' || st.type === 'stepbr';
          ctx.lineWidth = st.width;
          ctx.lineJoin = step ? 'miter' : 'round';
          ctx.lineCap = step ? 'square' : 'round';
          let prev = -1, cur = null, open = false;
          const flush = () => { if (open) { ctx.stroke(); open = false; } };
          for (let i = lo; i <= hi; i++) {
            const v = arr[i];
            if (!isFinite(v)) { if (breaks) prev = -1; continue; }
            const x = this.xAt(i), y = yfn(v), c = cols || idx ? colorAt(i) : color;
            if (prev < 0) { flush(); ctx.strokeStyle = cur = c; ctx.beginPath(); ctx.moveTo(x, y); open = true; prev = i; continue; }
            // each segment takes the color of the bar it ends on; same-color segments share a path
            const py = yfn(arr[prev]);
            if (c !== cur) { flush(); ctx.strokeStyle = cur = c; ctx.beginPath(); ctx.moveTo(this.xAt(prev), py); open = true; }
            if (step) ctx.lineTo(x, py);
            ctx.lineTo(x, y);
            prev = i;
          }
          flush();
          if (st.type === 'stepdia') {
            const r = Math.max(2.5, st.width + 1.5);
            for (let i = lo; i <= hi; i++) {
              const v = arr[i];
              if (!isFinite(v) || (i > 0 && arr[i - 1] === v)) continue;
              const x = this.xAt(i), y = yfn(v);
              ctx.fillStyle = cols || idx ? colorAt(i) : color;
              ctx.beginPath();
              ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
              ctx.closePath();
              ctx.fill();
            }
          }
          // price line: a dotted line across the pane at the latest value
          if (st.priceLine) {
            let k = arr.length - 1;
            while (k >= 0 && !isFinite(arr[k])) k--;
            if (k >= 0) {
              const y = Math.round(yfn(arr[k])) + 0.5;
              ctx.save();
              ctx.lineWidth = 1;
              ctx.setLineDash([1, 3]);
              ctx.strokeStyle = color;
              ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.plotW, y); ctx.stroke();
              ctx.restore();
            }
          }
          ctx.lineWidth = 1;
          ctx.lineCap = 'butt';
        }
      }
      // indicators that draw their own shapes (zones, profiles)
      if (def.paint) {
        const font = getComputedStyle(this.el).fontFamily;
        ctx.save();
        try {
          def.paint({
            ctx, out, bars: this.bars, params: ind.params, a, b, right: this.plotW, top: p.top, height: p.h, font, textColor: this.theme.text,
            xAt: (i) => this.xAt(i), xOfTime: (t) => this.xAt(this.timeToIndex(t)), yOf: yfn, vOf: (y) => this.vOf(p, y),
            spacing: this.spacing, chart: this, heatRGB, theme: this.theme, fmt: (v) => this.fmtPrice(v),
            color: (k) => ind.colors[k] || ((def.colors || []).find((c) => c.key === k) || {}).color || '#888',
          });
        } catch (e) { console.error(def.id, e); }
        ctx.restore();
      }
    }

    // markers for a true/false series: a triangle above the bar's high or below its low (price chart),
    // or at the top/bottom edge of an indicator pane, with an optional text label
    _drawMarks(ind, pl, p, lo, hi, arr, colorAt) {
      const ctx = this.ctx, B = this._dispBars(), above = pl.position !== 'below', onPrice = p === this.main;
      const size = clamp(this.spacing * 0.45, 3, 6);
      ctx.font = '600 10px ' + getComputedStyle(this.el).fontFamily;
      ctx.textAlign = 'center';
      for (let i = lo; i <= hi; i++) {
        if (!arr[i]) continue;
        const x = this.xAt(i);
        let y;
        if (onPrice) y = above ? this.yOf(p, B[i].h) - 6 : this.yOf(p, B[i].l) + 6;
        else y = above ? p.top + 8 + size : p.top + p.h - 8 - size;
        ctx.fillStyle = colorAt(i);
        ctx.beginPath();
        if (above) { ctx.moveTo(x - size, y - size * 1.6); ctx.lineTo(x + size, y - size * 1.6); ctx.lineTo(x, y); }
        else { ctx.moveTo(x - size, y + size * 1.6); ctx.lineTo(x + size, y + size * 1.6); ctx.lineTo(x, y); }
        ctx.closePath();
        ctx.fill();
        if (pl.text && this.spacing >= 4) ctx.fillText(pl.text, x, above ? y - size * 1.6 - 8 : y + size * 1.6 + 8);
      }
      ctx.font = '12px ' + getComputedStyle(this.el).fontFamily;
    }

    _axisLabel(y, text, bg, fg, p) {
      if (this._labels) { this._labels.push({ y, text, bg, fg, p }); return; }
      const ctx = this.ctx;
      if (p && (y < p.top - 2 || y > p.top + p.h + 2)) return;
      const h = 18, x = this.plotW + 1;
      ctx.fillStyle = bg;
      ctx.fillRect(x, Math.round(y - h / 2), this.axisW - 1, h);
      ctx.fillStyle = fg;
      ctx.textAlign = 'left';
      ctx.fillText(grp(text), x + 7, Math.round(y) + 0.5);
    }

    _fmtAxis(p, v, step, tick) {
      if (p === this.main && this._base) return this._fmtPct(v, tick ? clamp(-Math.floor(Math.log10(step || 1)), 0, 4) : 2);
      if (p === this.main) {
        // ticks show the price's own decimals, like the price itself (1,400.00, not 1,400); a tick step finer
        // than that (zoomed in very far) adds the digits it needs
        if (!tick || this.compact) return this.fmtPrice(v);
        return v.toFixed(Math.max(this.decimals, clamp(-Math.floor(Math.log10(step || 1)), 0, 8)));
      }
      const volOnly = this.indicators.filter((i) => i.pane === p).some((i) => i.def.plots.some((pl) => pl.format === 'volume'));
      if (volOnly || Math.abs(v) >= 1e5) return fmtCompact(v);
      const dec = clamp(-Math.floor(Math.log10(step || 1)), 0, 8);
      return v.toFixed(dec);
    }

    _drawPriceAxis(p, ticks, step) {
      const ctx = this.ctx, T = this.theme;
      ctx.save();
      ctx.beginPath();
      ctx.rect(this.plotW, p.top, this.axisW, p.h);
      ctx.clip();
      ctx.fillStyle = T.bg;
      ctx.fillRect(this.plotW, p.top, this.axisW, p.h);
      ctx.fillStyle = T.text;
      ctx.textAlign = 'left';
      for (const v of ticks) {
        const y = this.yOf(p, v);
        if (y < p.top + 8 || y > p.top + p.h - 8) continue;
        ctx.fillText(grp(this._fmtAxis(p, v, step, true)), this.plotW + 8, y);
      }
      // indicator last values (collected, then spread apart so they don't overlap)
      this._labels = [];
      // the price pane fits the candles: lines drawn over them (a 200-week average far above the price) may run
      // off the top or bottom instead of squeezing the candles flat (Chart settings → "Fit indicators too")
      const candlesOnly = p === this.main && lo !== Infinity && LOOK.scaleAll !== true;
      for (const ind of this.indicators) {
        if (candlesOnly || ind.pane !== p || !ind.visible || ind.def.scale === 'volume') continue;
        for (const pl of ind.def.plots) {
          if (pl.style === 'histogram' || pl.style === 'mark') continue;
          const arr = ind.out[pl.key];
          if (!arr) continue;
          const v = arr[arr.length - 1];
          if (!isFinite(v)) continue;
          this._axisLabel(this.yOf(p, v), p === this.main && this._base ? this._fmtPct(v) : this._fmtPlot(ind, pl, v), this.plotColor(ind, pl), '#fff', p);
        }
      }
      if (p === this.main && this._base) {
        const last = this.bars.length - 1;
        for (const c of this.compares) {
          if (!c.visible || !(c._base > 0) || !(c.values[last] > 0)) continue;
          const v = this._cmpY(c, last);
          this._axisLabel(this.yOf(p, v), this._fmtPct(v), c.color, '#fff', p);
        }
      }
      const labels = this._labels.filter((l) => l.y >= p.top - 2 && l.y <= p.top + p.h + 2).sort((a, b) => a.y - b.y);
      this._labels = null;
      for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 18) labels[i].y = labels[i - 1].y + 18;
      const n = labels.length, bottom = p.top + p.h - 9;
      if (n && labels[n - 1].y > bottom) {
        labels[n - 1].y = bottom;
        for (let i = n - 2; i >= 0; i--) if (labels[i + 1].y - labels[i].y < 18) labels[i].y = labels[i + 1].y - 18;
      }
      for (const l of labels) this._axisLabel(l.y, l.text, l.bg, l.fg, p);
      if (p === this.main) {
        if (!this.drawingsHidden) {
          for (const d of this.drawings) {
            if (this.shown(d) && DRAW() && DRAW().TOOLS[d.type] && DRAW().TOOLS[d.type].axis) this._axisLabel(this.yOf(p, d.pts[0].p), this._fmtMain(d.pts[0].p), d.color || T.drawing, '#fff', p);
          }
        }
        for (const al of this.alerts) this._axisLabel(this.yOf(p, al.price), this._fmtMain(al.price), T.alert, '#111', p);
        for (const l of this.tradeLines) this._axisLabel(this.yOf(p, l.price), this._fmtMain(l.price), l.color, '#fff', p);
        const B = this._dispBars(), last = B[B.length - 1], real = this.raw[this.raw.length - 1] || last;
        const color = last.c >= last.o ? T.up : T.down, y = this.yOf(p, real.c);
        // dotted last-price line
        ctx.restore();
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, p.top, this.plotW, p.h);
        ctx.clip();
        ctx.strokeStyle = color;
        ctx.setLineDash([1, 2]);
        ctx.beginPath();
        if (LOOK.lastLine !== false) {
          ctx.moveTo(0, Math.round(y) + 0.5);
          ctx.lineTo(this.plotW, Math.round(y) + 0.5);
        }
        ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.beginPath();
        ctx.rect(this.plotW, p.top, this.axisW, p.h);
        ctx.clip();
        this._axisLabel(y, this._fmtMain(real.c), color, '#fff', p);
        if (this.live && this.countdown !== false && LOOK.countdown !== false && !this.isBrick && this.interval < 7 * 86400e3) {
          const left = Math.max(0, real.t + this.interval - Date.now());
          const s = Math.floor(left / 1000), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
          const txt = (hh ? hh + ':' + pad2(mm) : pad2(mm)) + ':' + pad2(ss);
          ctx.fillStyle = color;
          ctx.fillRect(this.plotW + 1, Math.round(y + 9), this.axisW - 1, 15);
          ctx.fillStyle = '#fff';
          ctx.globalAlpha = 0.85;
          ctx.fillText(txt, this.plotW + 7, Math.round(y + 16.5));
          ctx.globalAlpha = 1;
        }
      }
      if (this.hover && this.hover.pane === p && !this.drag) {
        this._axisLabel(this.hover.y, this._fmtAxis(p, this.vOf(p, this.hover.y), step), T.crossLabel, '#fff', p);
        // how far the price under the mouse (or finger) is from the latest price, in percent
        const R = this.raw, last = R.length ? R[R.length - 1].c : null;
        if (p === this.main && !this._base && last > 0 && LOOK.hoverPct !== false) {
          const v = this.vOf(p, this.hover.y), q = (v / last - 1) * 100, h = 16, x = this.plotW + 1;
          const below = this.hover.y + 9 + h <= p.top + p.h, y0 = below ? Math.round(this.hover.y + 9) : Math.round(this.hover.y - 9 - h);
          ctx.fillStyle = q >= 0 ? T.up : T.down;
          ctx.fillRect(x, y0, this.axisW - 1, h);
          ctx.fillStyle = '#fff';
          ctx.textAlign = 'left';
          ctx.fillText(`${q >= 0 ? '+' : '−'}${Math.abs(q).toFixed(Math.abs(q) >= 100 ? 1 : 2)}%`, x + 7, y0 + h / 2 + 0.5);
        }
      }
      ctx.restore();
    }

    setEvents(list) { this.events = list || []; this.invalidate(); }
    // economic events as small flags just above the time axis (red: high impact, orange: medium); hovering
    // one shows what it is
    _drawEvents() {
      const ctx = this.ctx, T = this.theme, y0 = this.H - this.timeH, font = getComputedStyle(this.el).fontFamily;
      let hovered = null;
      ctx.save();
      ctx.font = `600 9px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const placed = [];
      for (const e of this.events) {
        const x = Math.round(this.xAt(this.timeToIndex(e.t))) + 0.5;
        if (x < 4 || x > this.plotW - 4) continue;
        const col = e.impact === 'High' ? T.down : e.impact === 'Medium' ? (T.alert || '#F5A623') : T.text;
        const lvl = placed.filter((px) => Math.abs(px - x) < 26).length; // stack flags that would overlap
        placed.push(x);
        const yy = y0 - 8 - lvl * 13;
        // a short dashed stem above the flag (not across the whole chart)
        if (!lvl) { ctx.strokeStyle = col; ctx.globalAlpha = 0.45; ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(x, yy - 6); ctx.lineTo(x, yy - 30); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
        ctx.fillStyle = col; ctx.fillRect(x - 11, yy - 5, 22, 11);
        ctx.fillStyle = '#fff'; ctx.fillText(e.country.slice(0, 3), x, yy + 0.5);
        if (this.hover && Math.abs(this.hover.x - x) <= 11 && Math.abs(this.hover.y - yy) <= 7) hovered = { e, x, y: yy };
      }
      if (hovered) {
        const { e, x, y } = hovered, d = new Date(e.t + tzOffset(e.t));
        const lines = [`${e.country} · ${e.title}`, `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} · ${e.impact} impact${e.forecast ? ' · forecast ' + e.forecast : ''}${e.previous ? ' · previous ' + e.previous : ''}`];
        ctx.font = `11px ${font}`;
        const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16, hgt = 36, bx = clamp(x - w / 2, 4, this.plotW - w - 4), by = y - 12 - hgt;
        ctx.fillStyle = T.crossLabel; ctx.fillRect(bx, by, w, hgt);
        ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
        lines.forEach((l, k) => ctx.fillText(l, bx + 8, by + 11 + k * 15));
      }
      ctx.restore();
    }

    _drawTimeAxis(ticks) {
      const ctx = this.ctx, T = this.theme, y = this.H - this.timeH / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, this.H - this.timeH + 1, this.plotW, this.timeH);
      ctx.clip();
      ctx.fillStyle = T.text;
      ctx.textAlign = 'center';
      for (const tk of ticks) { // a label cut by the chart's left edge is left out, not shown half
        const x = this.xAt(tk.i);
        if (x - ctx.measureText(tk.label).width / 2 < 2) continue;
        ctx.fillText(tk.label, x, y);
      }
      ctx.restore();
    }

    _drawCrosshair() {
      const own = this.hover && this.hover.x < this.plotW && this.hover.y < this.H - this.timeH;
      const h = own ? this.hover : null;
      if (!h && this.syncTime == null) return;
      if (this.drag && this.drag.kind !== 'drawing' && this.drag.kind !== 'handle') return;
      const ctx = this.ctx, T = this.theme;
      const idx = h ? Math.round(this.idxAt(h.x)) : this._syncIdx(), x = Math.round(this.xAt(idx)) + 0.5;
      if (!h && (x < 0 || x > this.plotW)) return;
      ctx.strokeStyle = T.cross;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.H - this.timeH);
      if (h && h.pane) { const y = Math.round(h.y) + 0.5; ctx.moveTo(0, y); ctx.lineTo(this.plotW, y); }
      ctx.stroke();
      ctx.setLineDash([]);
      const txt = this.fmtTimeFull(this.indexToTime(idx));
      const w = ctx.measureText(txt).width + 16;
      const lx = clamp(x - w / 2, 0, this.plotW - w);
      ctx.fillStyle = T.crossLabel;
      ctx.fillRect(lx, this.H - this.timeH + 1, w, this.timeH - 1);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(txt, lx + w / 2, this.H - this.timeH / 2);
    }

    // a measurer being drawn or selected (or a quick measurement): its price span on the price axis and its
    // time span on the time axis, each with both ends labeled
    _drawRangeAxes() {
      const RANGE = { pricerange: 'p', daterange: 't', measure: 'pt' };
      const d = this.measure ? { type: 'measure', pts: [this.measure.a, this.measure.b] }
        : [this.creating, this.selected].find((x) => x && RANGE[x.type] && x.pts && x.pts.length >= 2 && !this.drawingsHidden);
      if (!d) return;
      const ctx = this.ctx, T = this.theme, [a, b] = d.pts, m = this.main, c = b.p >= a.p ? T.up : T.down, what = RANGE[d.type];
      ctx.save();
      ctx.font = '11px ' + getComputedStyle(this.el).fontFamily;
      ctx.textBaseline = 'middle';
      if (what.includes('p')) {
        const ya = this.yOf(m, a.p), yb = this.yOf(m, b.p);
        ctx.save();
        ctx.beginPath(); ctx.rect(this.plotW + 1, m.top, this.axisW, m.h); ctx.clip();
        ctx.fillStyle = withAlpha(c, 0.22);
        ctx.fillRect(this.plotW + 1, Math.min(ya, yb), this.axisW - 1, Math.abs(yb - ya));
        this._axisLabel(ya, this._fmtMain(a.p), c, '#fff', m);
        this._axisLabel(yb, this._fmtMain(b.p), c, '#fff', m);
        ctx.restore();
      }
      if (what.includes('t')) {
        const xa = this.xAt(this.timeToIndex(a.t)), xb = this.xAt(this.timeToIndex(b.t)), y0 = this.H - this.timeH + 1, col = d.type === 'daterange' ? (d.color || T.drawing) : c;
        ctx.save();
        ctx.beginPath(); ctx.rect(0, y0, this.plotW, this.timeH); ctx.clip();
        ctx.fillStyle = withAlpha(col.startsWith('#') ? col : T.drawing, 0.22);
        ctx.fillRect(Math.min(xa, xb), y0, Math.abs(xb - xa), this.timeH - 1);
        // the earlier date's label sits left of its line, the later one right of it, so they don't cover each other
        const [xl, tl, xr, tr] = xa <= xb ? [xa, a.t, xb, b.t] : [xb, b.t, xa, a.t];
        for (const [x, t, left] of [[xl, tl, true], [xr, tr, false]]) {
          const txt = this.fmtTimeFull(t), w = ctx.measureText(txt).width + 14, lx = clamp(left ? x - w : x, 0, this.plotW - w);
          ctx.fillStyle = col;
          ctx.fillRect(lx, y0, w, this.timeH - 1);
          ctx.fillStyle = '#fff';
          ctx.textAlign = 'center';
          ctx.fillText(txt, lx + w / 2, this.H - this.timeH / 2);
        }
        ctx.restore();
      }
      ctx.restore();
    }

    _drawMeasure() {
      const DR = DRAW();
      if (!DR) return;
      const d = { type: 'measure', pts: [this.measure.a, this.measure.b] }, ctx = this.ctx;
      ctx.save();
      try { DR.TOOLS.measure.draw(DR.pen(ctx, this._dapi(), d, false), d.pts.map((q) => this._pt(q)), d); } finally { ctx.restore(); }
    }
    // ---- paper trading lines: position (solid), orders, stop loss and take profit (dashed), with a label
    setTradeLines(lines) { this.tradeLines = lines || []; this.invalidate(); }
    _drawTradeLines(p) {
      if (!this.tradeLines.length) return;
      const ctx = this.ctx;
      ctx.save();
      ctx.font = '600 11px ' + getComputedStyle(this.el).fontFamily;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const placed = []; // label boxes so far: a label that would cover another moves left of it
      for (const l of this.tradeLines) {
        l._box = null;
        const y = Math.round(this.yOf(p, l.price)) + 0.5;
        if (y < p.top - 10 || y > p.top + p.h + 10) continue;
        ctx.strokeStyle = l.color;
        ctx.lineWidth = l.kind === 'pos' ? 1.5 : 1;
        ctx.setLineDash(l.kind === 'pos' ? [] : [6, 4]);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.plotW, y); ctx.stroke();
        ctx.setLineDash([]);
        const w = ctx.measureText(l.label).width + 14;
        let x = this.plotW - w - 70;
        for (let k = 0; k < placed.length; k++) {
          const b = placed[k];
          if (Math.abs(b[1] + 9 - y) < 19 && x < b[2] + 4 && x + w > b[0] - 4) { x = b[0] - w - 6; k = -1; }
        }
        x = Math.max(4, x);
        ctx.fillStyle = l.color;
        ctx.fillRect(x, y - 9, w, 18);
        ctx.fillStyle = '#fff';
        ctx.fillText(l.label, x + 7, y + 0.5);
        l._box = [x, y - 9, x + w, y + 9];
        placed.push(l._box);
      }
      ctx.restore();
    }
    _hitTradeLine(x, y) {
      if (x >= this.plotW) return null;
      for (const l of this.tradeLines) {
        const b = l._box;
        if (b && x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return l;
        if (Math.abs(this.yOf(this.main, l.price) - y) < 5) return l;
      }
      return null;
    }

    // the price alert whose line is under the mouse
    _hitAlert(x, y) {
      if (x >= this.plotW) return null;
      for (const al of this.alerts) if (Math.abs(this.yOf(this.main, al.price) - y) < 5) return al;
      return null;
    }

    _drawAlerts(p) {
      const ctx = this.ctx, T = this.theme;
      ctx.strokeStyle = T.alert;
      ctx.setLineDash([6, 4]);
      for (const al of this.alerts) {
        const y = Math.round(this.yOf(p, al.price)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(this.plotW, y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // ------------------------------------------------------------------ drawings
    _edgePoint(x1, y1, x2, y2) {
      // extend from (x1,y1) through (x2,y2) to beyond the plot edge
      const dx = x2 - x1, dy = y2 - y1;
      if (!dx && !dy) return { x: x2, y: y2 };
      const k = (this.plotW + this.H) * 4 / Math.hypot(dx, dy);
      return { x: x1 + dx * k, y: y1 + dy * k };
    }

    // what drawing tools need from the chart (coordinates, bars, formatting)
    _dapi() {
      if (!this._font) this._font = getComputedStyle(this.el).fontFamily;
      return {
        theme: this.theme, font: this._font, plotW: this.plotW, plotH: this.H - this.timeH, spacing: this.spacing, bars: this.bars,
        x: (t) => this.xAt(this.timeToIndex(t)), y: (p) => this.yOf(this.main, p), price: (y) => this.vOf(this.main, y),
        idx: (t) => this.timeToIndex(t), xi: (i) => this.xAt(i), ti: (i) => this.indexToTime(i), idxAtX: (x) => this.idxAt(x),
        fmt: (v) => this.fmtPrice(v), fmtT: (t) => this.fmtTimeFull(t), dec: this.decimals, compact: fmtCompact, edge: (a, b) => this._edgePoint(a.x, a.y, b.x, b.y),
        redraw: () => this.invalidate(),
      };
    }
    _toolPoints(d) { return d.pts.map((pt) => this._pt(pt)); }
    _handles(d, tool, P, api) { return tool.noHandles ? [] : tool.handles ? tool.handles(P, api, d) : P; }

    _drawDrawing(d, selected) {
      const DR = DRAW(), tool = DR && DR.TOOLS[d.type];
      if (!tool) return;
      const ctx = this.ctx, api = this._dapi(), P = this._toolPoints(d);
      ctx.save();
      const g = DR.pen(ctx, api, d, false);
      const need = tool.n === 'multi' || tool.n === 0 ? 2 : tool.n;
      try {
        if (P.length < need) g.poly(P, { dash: [4, 4] }); // still being placed
        else tool.draw(g, P, d);
      } catch (e) { console.error(d.type, e); }
      ctx.restore();
      ctx.setLineDash([]);
      ctx.lineWidth = 1;
      if (!selected) return;
      const color = d.color || this.theme.drawing;
      for (const pt of this._handles(d, tool, P, api)) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = this.theme.handleFill;
        ctx.fill();
        ctx.strokeStyle = DR.alpha(color, 1);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineWidth = 1;
      }
    }

    _hitDrawing(x, y) {
      if (this.drawingsHidden) return null;
      const DR = DRAW();
      if (!DR) return null;
      const api = this._dapi();
      this.ctx.save();
      try {
        for (let k = this.drawings.length - 1; k >= 0; k--) {
          const d = this.drawings[k], tool = DR.TOOLS[d.type];
          if (!tool || !this.shown(d)) continue;
          const P = this._toolPoints(d);
          if (d === this.selected) {
            const H = this._handles(d, tool, P, api);
            for (let h = 0; h < H.length; h++) if (Math.hypot(x - H[h].x, y - H[h].y) < 8) return { d, handle: h };
          }
          const g = DR.pen(this.ctx, api, d, true);
          try { tool.draw(g, P, d); } catch (e) { continue; }
          if (DR.hitTest(g.prims, x, y, Math.max(6, (d.width || 1.5) / 2 + 3))) return { d, handle: -1 };
        }
      } finally { this.ctx.restore(); }
      return null;
    }

    // the timeframe family of the chart, for drawings shown only on some timeframes
    tfGroup() {
      const iv = this.rawInterval || this.interval || 3600e3, D = 86400e3;
      return iv < 3600e3 ? 'm' : iv < D ? 'h' : iv < 7 * D ? 'd' : iv < 28 * D ? 'w' : 'M';
    }
    shown(d) { return !d.hidden && !(d.vis && d.vis.includes(this.tfGroup())); }

    _pointFromMouse(x, y) {
      const n = this.bars.length;
      const idx = Math.round(this.idxAt(x));
      let price = this.vOf(this.main, y);
      // magnet: strong always snaps to the nearest open/high/low/close, weak only when the mouse is close to one
      if (this.magnet && idx >= 0 && idx < n) {
        const b = this.bars[idx];
        let best = price, bd = Infinity;
        for (const v of [b.o, b.h, b.l, b.c]) { const dy = Math.abs(this.yOf(this.main, v) - y); if (dy < bd) { bd = dy; best = v; } }
        if (this.magnet !== 'weak' || bd <= 14) price = best;
      }
      return { t: this.indexToTime(idx), p: price };
    }
    // Shift held: the line from `anchor` stays horizontal, vertical or at 45°
    _shiftPoint(e, anchor, x, y) {
      if (!e.shiftKey || !anchor) return this._pointFromMouse(x, y);
      const a = this._pt(anchor), dx = x - a.x, dy = y - a.y, T = Math.tan(Math.PI / 8);
      if (Math.abs(dy) <= Math.abs(dx) * T) return { t: this.indexToTime(Math.round(this.idxAt(x))), p: anchor.p };
      if (Math.abs(dx) <= Math.abs(dy) * T) return { t: anchor.t, p: this.vOf(this.main, y) };
      const xi = Math.round(this.idxAt(x)), xs = this.xAt(xi);
      return { t: this.indexToTime(xi), p: this.vOf(this.main, a.y + Math.sign(dy) * Math.abs(xs - a.x)) };
    }

    _freePoint(x, y) { return { t: this.indexToTime(this.idxAt(x)), p: this.vOf(this.main, y) }; }

    setTool(t) {
      this.tool = t;
      this.creating = null;
      if (t !== 'cursor') this.select(null);
      this.canvas.style.cursor = 'crosshair';
      this.invalidate();
    }

    select(d) {
      if (this.selected === d) return;
      this.selected = d;
      this.onSelect(d);
      this.invalidate();
    }

    deleteSelected() {
      if (!this.selected) return;
      this.drawings = this.drawings.filter((d) => d !== this.selected);
      this.select(null);
      this.onDrawingsChange();
    }

    _finishCreating() {
      const d = this.creating;
      this.creating = null;
      this.freehand = false;
      if (!d) return;
      const tool = DRAW().TOOLS[d.type];
      // drop repeated points (a double-click places the same point twice)
      const P = this._toolPoints(d), keep = [];
      d.pts.forEach((q, i) => { if (!keep.length || Math.hypot(P[i].x - P[keep[keep.length - 1]].x, P[i].y - P[keep[keep.length - 1]].y) > 3 || tool.n !== 'multi') keep.push(i); });
      d.pts = keep.map((i) => d.pts[i]);
      const need = tool.n === 'multi' || tool.n === 0 ? 2 : tool.n;
      const P2 = this._toolPoints(d);
      const spread = P2.length ? Math.max(...P2.map((q) => Math.hypot(q.x - P2[0].x, q.y - P2[0].y))) : 0;
      if (d.pts.length < need || spread < 3) { this.invalidate(); return; }
      if (tool.normalize) tool.normalize(d);
      this._commitDrawing(d);
    }
    // finish a multi-point drawing (path, polyline, ghost feed) from outside: Enter key
    finishCreating() {
      if (!this.creating) return false;
      const tool = DRAW().TOOLS[this.creating.type];
      if (tool.n === 'multi' && this.creating.pts.length > 2) this.creating.pts.pop(); // the point following the mouse
      this._finishCreating();
      return true;
    }
    // tools that ask for something when placed (a note's text, a table, a link, an image): this.askFor(kind, d)
    // fills in d and resolves true, or false when cancelled
    _ask(d) {
      const tool = DRAW().TOOLS[d.type], kind = tool && (tool.ask || (tool.askText && 'text'));
      if (!kind) return Promise.resolve(true);
      if (this.askFor) return Promise.resolve(this.askFor(kind, d)).then((ok) => !!ok);
      return Promise.resolve(this.askText(d.text || '')).then((txt) => {
        if (txt) d.text = txt;
        return !!txt || kind !== 'text';
      });
    }
    _commitDrawing(d, asked) {
      const tool = DRAW().TOOLS[d.type];
      if (tool && (tool.ask || tool.askText) && !asked) {
        this.tool = 'cursor';
        this.creating = null;
        this.onToolDone();
        this.invalidate();
        this._ask(d).then((ok) => { if (ok) this._commitDrawing(d, true); else this.invalidate(); });
        return;
      }
      this.drawings.push(d);
      this.tool = 'cursor';
      this.select(d);
      this.onToolDone();
      this.onDrawingsChange();
      this.invalidate();
    }

    // edit what a drawing asked for when it was placed (its text, table, link or image)
    editDrawing(d) {
      const t = DRAW().TOOLS[d.type];
      if (t && t.ask) { const old = JSON.stringify(d); return this._ask(d).then(() => { if (JSON.stringify(d) !== old) { this.onDrawingsChange(); this.invalidate(); } }); }
      return Promise.resolve(this.askText(d.text)).then((txt) => {
        if (txt) { d.text = txt; this.onDrawingsChange(); this.invalidate(); }
      });
    }

    // ------------------------------------------------------------------ input
    _region(x, y) {
      if (y >= this.H - this.timeH) return { r: x >= this.plotW ? 'corner' : 'time' };
      for (let i = 1; i < this.panes.length; i++) if (Math.abs(y - this.panes[i].top) <= 3) return { r: 'divider', i };
      const p = this.paneAt(y);
      if (x >= this.plotW) return { r: 'price', p };
      return { r: 'plot', p };
    }

    _bind() {
      const c = this.canvas;
      const pos = (e) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

      c.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') {
          const { x, y } = pos(e), reg = this._region(x, y);
          this.hover = { x, y, pane: reg.r === 'plot' || reg.r === 'price' ? reg.p : null };
          this._touchHover = true;
          this._updateLegendValues();
          this.invalidate();
        }
        if (e.button !== 0) return;
        const { x, y } = pos(e), reg = this._region(x, y);
        c.setPointerCapture(e.pointerId);
        this.downAt = { x, y };
        if (this.picking && reg.r === 'plot') {
          const cb = this.picking, t = this.indexToTime(Math.round(this.idxAt(x)));
          this.picking = null;
          cb(t);
          this.invalidate();
          return;
        }
        // Measure: the ruler tool or Shift+click starts it, the next click ends it, one more removes it
        if (this.measure && this.measure.done) { this.measure = null; this.invalidate(); if (!e.shiftKey && this.tool !== 'ruler') return; }
        if (this.measure && !this.measure.done) { this.measure.b = this._pointFromMouse(x, y); this.measure.done = true; this.invalidate(); return; }
        if (reg.r === 'plot' && reg.p === this.main && ((e.shiftKey && this.tool === 'cursor' && !this.creating) || this.tool === 'ruler')) {
          const pt = this._pointFromMouse(x, y);
          this.measure = { a: pt, b: { ...pt }, done: false, fromDown: true };
          if (this.tool === 'ruler') { this.tool = 'cursor'; this.onToolDone(); }
          this.invalidate();
          return;
        }
        if (reg.r === 'plot' && this.tool !== 'cursor') {
          if (reg.p !== this.main) return;
          const tool = DRAW() && DRAW().TOOLS[this.tool];
          if (!tool) { this.tool = 'cursor'; this.onToolDone(); return; }
          if (this.creating) {
            // the next point of a 3+ point or multi-point drawing, or the last one
            const d = this.creating, pt = this._shiftPoint(e, d.pts[d.pts.length - 2], x, y);
            d.pts[d.pts.length - 1] = pt;
            if (tool.n === 'multi' || d.pts.length < tool.n) d.pts.push({ ...pt });
            else this._finishCreating();
            this.invalidate();
            return;
          }
          const pt = this._pointFromMouse(x, y), base = { id: uid(), type: this.tool, color: tool.color || null, width: tool.width || 1.5 };
          if (tool.n === 0) { // freehand: follow the mouse while the button is down
            this.creating = { ...base, pts: [this._freePoint(x, y)] };
            this.freehand = true;
          } else if (tool.n !== 1) {
            this.creating = { ...base, pts: [pt, { ...pt }] };
            this.creatingFromDown = true;
          } else {
            const d = { ...base, pts: [pt] };
            if (tool.init) tool.init(d, this._dapi());
            this._commitDrawing(d);
          }
          this.invalidate();
          return;
        }
        if (reg.r === 'divider') {
          const a = this.panes[reg.i - 1], b = this.panes[reg.i];
          this.drag = { kind: 'divider', a, b, y, ha: a.h, hb: b.h, wa: a.weight, wb: b.weight };
          return;
        }
        if (reg.r === 'price' && reg.p) {
          const p = reg.p;
          this.drag = { kind: 'yscale', p, y, fmin: this._f(p, p.min), fmax: this._f(p, p.max) };
          return;
        }
        if (reg.r === 'time') { this.drag = { kind: 'xscale', x, sp: this.spacing }; return; }
        if (reg.r === 'plot') {
          // drag a price alert's line up or down
          const tl = reg.p === this.main ? this._hitTradeLine(x, y) : null;
          if (tl) { if (tl.drag) { this.drag = { kind: 'tline', l: tl, y, price0: tl.price }; c.style.cursor = 'ns-resize'; } return; }
          const al = reg.p === this.main ? this._hitAlert(x, y) : null;
          if (al) { this.drag = { kind: 'alert', a: al, y, price0: al.price }; c.style.cursor = 'ns-resize'; return; }
          const hit = reg.p === this.main ? this._hitDrawing(x, y) : null;
          if (hit) {
            this.select(hit.d);
            if (hit.d.locked) return;
            this.drag = hit.handle >= 0
              ? { kind: 'handle', d: hit.d, h: hit.handle }
              : { kind: 'drawing', d: hit.d, i0: this.idxAt(x), p0: this.vOf(this.main, y), orig: hit.d.pts.map((q) => ({ ...q })) };
            return;
          }
          this.select(null);
          const p = reg.p;
          this.drag = { kind: 'pan', x, y, ro: this.rightOffset, p, fmin: this._f(p, p.min), fmax: this._f(p, p.max) };
          c.style.cursor = 'grabbing';
        }
      });

      c.addEventListener('pointermove', (e) => {
        const { x, y } = pos(e);
        const reg = this._region(x, y);
        this.hover = { x, y, pane: reg.r === 'plot' || reg.r === 'price' ? reg.p : null };
        const dr = this.drag;
        if (this.measure && !this.measure.done) this.measure.b = this._pointFromMouse(x, y);
        if (this.creating) {
          const pts = this.creating.pts;
          if (this.freehand) {
            const last = this._pt(pts[pts.length - 1]);
            if (Math.hypot(x - last.x, y - last.y) >= 3) pts.push(this._freePoint(x, y));
          } else pts[pts.length - 1] = this._shiftPoint(e, pts[pts.length - 2], x, y);
        } else if (dr) {
          switch (dr.kind) {
            case 'pan': {
              this.rightOffset = dr.ro - (x - dr.x) / this.spacing;
              // the chart moves up and down too: dragging more than a few pixels vertically turns the pane's
              // auto scale off (from the range it showed), as on other charting platforms. Double-click the
              // price axis, or the A button in its corner, to turn auto scale back on.
              if (dr.p.auto && Math.abs(y - dr.y) > 5) dr.p.auto = false;
              if (!dr.p.auto) {
                const span = dr.fmax - dr.fmin, df = ((y - dr.y) / dr.p.h) * span;
                dr.p.min = this._fi(dr.p, dr.fmin + df);
                dr.p.max = this._fi(dr.p, dr.fmax + df);
              }
              this._clampView();
              this._checkHistory();
              break;
            }
            case 'xscale': {
              this.spacing = clamp(dr.sp * Math.exp((x - dr.x) * 0.006), 1, this.maxSp);
              this._clampView();
              this._checkHistory();
              break;
            }
            case 'yscale': {
              const p = dr.p, k = Math.exp((y - dr.y) * 0.006), mid = (dr.fmin + dr.fmax) / 2, half = ((dr.fmax - dr.fmin) / 2) * k;
              p.auto = false;
              p.min = this._fi(p, mid - half);
              p.max = this._fi(p, mid + half);
              break;
            }
            case 'divider': {
              const dy = clamp(y - dr.y, 40 - dr.ha, dr.hb - 40), tw = dr.wa + dr.wb;
              dr.a.weight = (tw * (dr.ha + dy)) / (dr.ha + dr.hb);
              dr.b.weight = tw - dr.a.weight;
              this._layout();
              break;
            }
            case 'tline': {
              dr.l.price = +this.vOf(this.main, y).toFixed(this.decimals);
              dr.moved = dr.moved || Math.abs(y - dr.y) > 2;
              break;
            }
            case 'alert': {
              const v = this.vOf(this.main, y);
              dr.a.price = +v.toFixed(this.decimals);
              dr.moved = dr.moved || Math.abs(y - dr.y) > 2;
              break;
            }
            case 'handle': {
              dr.d.pts[dr.h] = this._shiftPoint(e, dr.d.pts.length === 2 ? dr.d.pts[1 - dr.h] : null, x, y);
              const tl = DRAW().TOOLS[dr.d.type];
              if (tl && tl.normalize) tl.normalize(dr.d);
              break;
            }
            case 'drawing': {
              const di = Math.round(this.idxAt(x) - dr.i0), dp = this.vOf(this.main, y) - dr.p0;
              dr.d.pts = dr.orig.map((q) => ({ t: this.indexToTime(Math.round(this.timeToIndex(q.t)) + di), p: q.p + dp }));
              break;
            }
          }
        } else {
          // cursor feedback
          let cur = 'crosshair';
          if (reg.r === 'price') cur = 'ns-resize';
          else if (reg.r === 'time') cur = 'ew-resize';
          else if (reg.r === 'divider') cur = 'row-resize';
          else if (reg.r === 'plot' && this.tool === 'cursor' && reg.p === this.main) {
            const tl = this._hitTradeLine(x, y);
            if (tl) cur = tl.drag ? 'ns-resize' : 'default';
            else if (this._hitAlert(x, y)) cur = 'ns-resize';
            else {
              const hit = this._hitDrawing(x, y);
              if (hit) cur = hit.handle >= 0 ? 'grab' : 'pointer';
            }
          }
          c.style.cursor = cur;
        }
        this._updateLegendValues();
        this._emitCrosshair(reg.r === 'plot' ? x : null);
        if (dr && (dr.kind === 'pan' || dr.kind === 'xscale')) this._viewChanged();
        this.invalidate();
      });

      const end = (e) => {
        const dr = this.drag;
        this.drag = null;
        if (dr && dr.kind === 'tline') { if (dr.moved && dr.l.price !== dr.price0) this.onTradeLineMove(dr.l, dr.l.price); else dr.l.price = dr.price0; }
        if (dr && dr.kind === 'alert') { if (dr.moved && dr.a.price !== dr.price0) this.onAlertMove(dr.a); else dr.a.price = dr.price0; }
        if (this.measure && !this.measure.done && this.measure.fromDown && this.downAt) {
          const { x, y } = pos(e);
          this.measure.fromDown = false;
          if (Math.hypot(x - this.downAt.x, y - this.downAt.y) > 8) this.measure.done = true; // press-drag-release
        }
        if (this.creating && this.freehand) this._finishCreating();
        else if (this.creating && this.creatingFromDown && this.downAt) {
          const { x, y } = pos(e);
          this.creatingFromDown = false;
          if (Math.hypot(x - this.downAt.x, y - this.downAt.y) > 8) { // press-drag-release places the second point
            const tl = DRAW().TOOLS[this.creating.type];
            if (tl.n === 2) this._finishCreating();
            else this.creating.pts.push({ ...this.creating.pts[this.creating.pts.length - 1] });
          }
        }
        if (dr && (dr.kind === 'handle' || dr.kind === 'drawing')) this.onDrawingsChange();
        if (dr && dr.kind === 'divider') this.onLayoutChange();
        c.style.cursor = 'crosshair';
        this.invalidate();
      };
      c.addEventListener('pointerup', end);
      c.addEventListener('pointercancel', end);
      c.addEventListener('pointerleave', (e) => {
        if (this.drag || e.pointerType === 'touch') return; // a tapped crosshair stays until the next tap
        this.hover = null;
        this._updateLegendValues();
        this._emitCrosshair(null);
        this.invalidate();
      });

      c.addEventListener('dblclick', (e) => {
        const { x, y } = pos(e), reg = this._region(x, y);
        if (reg.r === 'price' && reg.p) { reg.p.auto = true; this.invalidate(); }
        else if (reg.r === 'time') this.resetView();
        else if (this.creating && DRAW().TOOLS[this.creating.type].n === 'multi') this.finishCreating();
        else if (reg.r === 'plot' && reg.p === this.main) {
          const hit = this._hitDrawing(x, y);
          const t = hit && DRAW().TOOLS[hit.d.type];
          if (t && (t.ask || t.askText || hit.d.type === 'arrowup' || hit.d.type === 'arrowdown') && !hit.d.locked) this.editDrawing(hit.d);
        }
      });

      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (!this.bars.length) return;
        const { x, y } = pos(e), reg = this._region(x, y);
        if (reg.r === 'price' && reg.p) {
          const p = reg.p, k = Math.exp(e.deltaY * 0.002), fmin = this._f(p, p.min), fmax = this._f(p, p.max), mid = (fmin + fmax) / 2, half = ((fmax - fmin) / 2) * k;
          p.auto = false;
          p.min = this._fi(p, mid - half);
          p.max = this._fi(p, mid + half);
        } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
          const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
          this.rightOffset += d / this.spacing;
        } else {
          // At the live edge keep the latest bar pinned; when browsing history zoom around the cursor.
          const ax = reg.r === 'plot' && this.rightOffset < 0 ? x : this.plotW, i = this.idxAt(ax);
          const ns = clamp(this.spacing * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), 1, this.maxSp);
          const ro = this.rightOffset;
          this.spacing = ns;
          this.rightOffset = ax === this.plotW ? ro : i - this.lastIndex - 0.5 + (this.plotW - ax) / ns;
        }
        this._clampView();
        this._checkHistory();
        this._legendIdx = -2;
        this._updateLegendValues();
        if (reg.r !== 'price') this._viewChanged();
        this.invalidate();
      }, { passive: false });

      c.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const { x, y } = pos(e), reg = this._region(x, y);
        if (this.creating) { this.creating = null; this.invalidate(); return; }
        const tradeLine = reg.r === 'plot' && reg.p === this.main ? this._hitTradeLine(x, y) : null;
        const alert = !tradeLine && reg.r === 'plot' && reg.p === this.main ? this._hitAlert(x, y) : null;
        const hit = !alert && !tradeLine && reg.r === 'plot' && reg.p === this.main ? this._hitDrawing(x, y) : null;
        if (hit) this.select(hit.d);
        this.onContextMenu({
          clientX: e.clientX, clientY: e.clientY, drawing: hit ? hit.d : null, alert, tradeLine,
          price: reg.p === this.main ? this.vOf(this.main, y) : null,
        });
      });
    }

    cancelCreating() {
      if (this.measure) { this.measure = null; this.invalidate(); return true; }
      if (this.creating) { this.creating = null; this.invalidate(); return true; }
      return false;
    }

    // ------------------------------------------------------------------ export
    snapshot() { return this.snapshotCanvas().toDataURL('image/png'); }

    snapshotCanvas() {
      const d = window.devicePixelRatio || 1, cv = document.createElement('canvas');
      cv.width = this.canvas.width;
      cv.height = this.canvas.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(this.canvas, 0, 0);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.fillStyle = this.theme.textStrong;
      ctx.font = '600 13px ' + getComputedStyle(this.el).fontFamily;
      ctx.textBaseline = 'top';
      const last = this.bars[this.bars.length - 1];
      ctx.fillText(`${this.title}   ${last ? this.fmtPrice(last.c) : ''}`, 10, 10);
      ctx.font = '11px ' + getComputedStyle(this.el).fontFamily;
      ctx.fillStyle = this.theme.text;
      let y = 30;
      for (const c of this.compares) {
        if (!c.visible) continue;
        ctx.fillStyle = c.color;
        ctx.fillText('vs ' + c.symbol, 10, y);
        y += 15;
      }
      ctx.fillStyle = this.theme.text;
      for (const ind of this.indicators) {
        if (ind.pane !== this.main) continue;
        ctx.fillText(this.indicatorLabel(ind), 10, y);
        y += 15;
      }
      for (const p of this.panes.slice(1)) {
        const ind = this.indicators.find((i) => i.pane === p);
        if (ind) ctx.fillText(this.indicatorLabel(ind), 10, p.top + 8);
      }
      return cv;
    }
  }

  window.CandelaChart = { Chart, THEMES, PALETTES, heatRGB, decimalsFor, fmtCompact, setTimeZone, tzOffset, setLook, niceSize };
})();
