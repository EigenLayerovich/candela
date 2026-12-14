/* Baizak Charts — application shell: multi-chart layouts, toolbar, symbol search, watchlist, alerts,
 * dialogs, persistence. Each chart in the layout is a "slot" with its own symbol, timeframe, chart type,
 * indicators and live data stream; the top bar always acts on the active slot.
 * This file: shared helpers, chart layouts, the saved state and the script registry.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// recent errors, for "Report a problem" (kept in memory only, never sent anywhere by themselves)
const errorLog = [];
function logError(msg) {
  const m = String(msg || '').slice(0, 600);
  if (!m || (errorLog.length && errorLog[errorLog.length - 1].m === m)) return;
  errorLog.push({ t: new Date().toISOString().slice(11, 19), m });
  if (errorLog.length > 25) errorLog.shift();
}
window.addEventListener('error', (e) => logError(e.error && e.error.stack ? e.error.stack : `${e.message} (${String(e.filename || '').split('/').pop()}:${e.lineno})`));
window.addEventListener('unhandledrejection', (e) => logError('Unhandled: ' + (e.reason && e.reason.stack ? e.reason.stack : e.reason)));

const { Chart, decimalsFor } = window.CandelaChart;
const CC = window.CandelaChart;
const MD = window.MarketData, IND = window.Indicators;
const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// display name: AAPL, EUR/USD, BTCUSDT, NVDAB (a Binance bStock)
const isIB = (sym) => !!(MD.isIB && MD.isIB(sym)); // Interactive Brokers, through IB Gateway and the Baizak Charts server
const isCap = (sym) => /^CAP:/.test(sym || ''); // crypto market cap indices: TOTAL, BTC.D… (cryptocap.js)
const ibName = (sym) => { const c = MD.ibParse(sym); return c.secType === 'CASH' ? c.label.replace('.', '/') : c.label; };
const bare = (sym) => (isCap(sym) ? sym.slice(4) : isIB(sym) ? ibName(sym) : MD.exDisplay(sym) || (MD.isBStock(sym) ? sym.replace(/USDT$/, '') : sym.replace(/^(CSV|TD):/, '').replace(/@.*$/, '')));
const isStock = (sym) => sym.startsWith('TD:');
const IB_EX = { id: 'IB', name: 'IBKR', short: 'IBKR', tag: 'IB', futures: false };
const CAP_EX = { id: 'CAP', name: 'Crypto market cap', short: 'Market cap', tag: 'CAP', futures: false };
const exOf = (sym) => (isIB(sym) ? IB_EX : isCap(sym) ? CAP_EX : MD.exchangeOf(sym)); // Bybit, KuCoin, Kraken, Coinbase, IBKR… (null for Binance and the rest)
// bare name plus the exchange, for lists that mix exchanges: "BTC/USD · Kraken"
const symLabel = (sym) => (exOf(sym) ? `${bare(sym)} · ${exOf(sym).name}` : bare(sym));
// "$5.75B", "$812.4M"
const money = (v) => (v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1e3)}K`);
function futuresInfo(t, chart) {
  const parts = [];
  if (isFinite(t.funding)) {
    let f = `Funding ${t.funding >= 0 ? '+' : ''}${(t.funding * 100).toFixed(4)}%${t.fundingHours === 1 ? ' per hour' : ''}`;
    const left = t.nextFunding - Date.now();
    if (left > 0) f += ` · next in ${Math.floor(left / 3600e3)}h ${Math.floor((left % 3600e3) / 60e3)}m`;
    parts.push(f);
  }
  if (isFinite(t.mark)) parts.push(`Mark ${chart.fmtPrice(t.mark)}`);
  if (isFinite(t.index)) parts.push(`Index ${chart.fmtPrice(t.index)}`);
  if (isFinite(t.oiValue) && t.oiValue > 0) parts.push(`Open interest ${money(t.oiValue)}`);
  return parts.join('   ');
}
const isDemo = (sym) => /^DEMO\d*$/.test(sym);
// a watchlist section header is kept in the list itself, as "###Name"; wlSyms() is the list without them
const isSection = (x) => typeof x === 'string' && x.startsWith('###');
const wlSyms = (list = state.watchlist) => list.filter((x) => !isSection(x));
const uid = () => Math.random().toString(36).slice(2, 10);
const CMP_COLORS = ['#F5A623', '#E040FB', '#2EC4B6', '#FF7043', '#9C6ADE'];
const MAX_COMPARES = 5;

// Close of the most recent comparison bar at or before each main bar (NaN before its history starts
// or once its data has ended).
function alignCloses(main, cb, cbInterval) {
  const out = new Array(main.length);
  let j = -1;
  for (let i = 0; i < main.length; i++) {
    const t = main[i].t;
    while (j + 1 < cb.length && cb[j + 1].t <= t) j++;
    out[i] = j < 0 || (j === cb.length - 1 && t - cb[j].t > 2 * cbInterval) ? NaN : cb[j].c;
  }
  return out;
}

// ------------------------------------------------------------------ layouts
// cells: [col, row, colSpan, rowSpan] on a cols × rows grid, used for both CSS and the menu icons
const LAYOUTS = {
  '1': { name: 'Single chart', cols: 1, rows: 1, cells: [[0, 0, 1, 1]] },
  '2v': { name: '2 side by side', cols: 2, rows: 1, cells: [[0, 0, 1, 1], [1, 0, 1, 1]] },
  '2h': { name: '2 stacked', cols: 1, rows: 2, cells: [[0, 0, 1, 1], [0, 1, 1, 1]] },
  '3v': { name: '3 side by side', cols: 3, rows: 1, cells: [[0, 0, 1, 1], [1, 0, 1, 1], [2, 0, 1, 1]] },
  '3l': { name: '1 large + 2', cols: 2, rows: 2, cells: [[0, 0, 1, 2], [1, 0, 1, 1], [1, 1, 1, 1]] },
  '3t': { name: '1 wide + 2', cols: 2, rows: 2, cells: [[0, 0, 2, 1], [0, 1, 1, 1], [1, 1, 1, 1]] },
  '4': { name: '2 × 2 grid', cols: 2, rows: 2, cells: [[0, 0, 1, 1], [1, 0, 1, 1], [0, 1, 1, 1], [1, 1, 1, 1]] },
  '4v': { name: '4 side by side', cols: 4, rows: 1, cells: [[0, 0, 1, 1], [1, 0, 1, 1], [2, 0, 1, 1], [3, 0, 1, 1]] },
  '6': { name: '3 × 2 grid', cols: 3, rows: 2, cells: [[0, 0, 1, 1], [1, 0, 1, 1], [2, 0, 1, 1], [0, 1, 1, 1], [1, 1, 1, 1], [2, 1, 1, 1]] },
};
// bigger grids: every cell one chart
const gridLayout = (cols, rows) => ({ name: `${cols} × ${rows} grid`, cols, rows, cells: Array.from({ length: cols * rows }, (_, i) => [i % cols, Math.floor(i / cols), 1, 1]) });
Object.assign(LAYOUTS, { '8': gridLayout(4, 2), '9': gridLayout(3, 3), '12': gridLayout(4, 3), '16': gridLayout(4, 4) });
const LAYOUT_ORDER = ['1', '2v', '2h', '3v', '3l', '3t', '4', '4v', '6', '8', '9', '12', '16']; // object key order would put '1','4','6' first

function layoutIcon(key) {
  const L = LAYOUTS[key], W = 22, H = 16, g = 1.6;
  const cw = (W - g * (L.cols - 1)) / L.cols, rh = (H - g * (L.rows - 1)) / L.rows;
  const rects = L.cells.map(([c, r, cs, rs]) =>
    `<rect x="${1 + c * (cw + g)}" y="${4 + r * (rh + g)}" width="${cs * cw + (cs - 1) * g}" height="${rs * rh + (rs - 1) * g}" rx="1.2"/>`).join('');
  return `<svg viewBox="0 0 24 24" class="layout-ico">${rects}</svg>`;
}

// ------------------------------------------------------------------ state
const LS_KEY = 'candela.v1';
const DEFAULT_INDICATORS = [
  { type: 'vol' }, { type: 'ema', params: { length: 20 } }, { type: 'ema', params: { length: 50 }, colors: { ma: '#F5A623' } },
  { type: 'rsi' }, { type: 'macd' },
];
const DEFAULTS = {
  theme: window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'black',
  magnet: false, sideOpen: window.innerWidth > 900,
  layout: '1', active: 0,
  sync: { symbol: false, interval: false, crosshair: true, time: false },
  charts: [{ symbol: 'BTCUSDT', tf: '1h', chartType: 'candles', log: false, indicators: DEFAULT_INDICATORS }],
  drawings: {}, alerts: [],
  scripts: [], scriptDrafts: {}, // custom indicator scripts and unsaved edits
  stocks: { key: '', perMin: 8, perDay: 800 }, // Twelve Data (stocks, ETFs, forex)
  serverDeletes: [], serverScriptDeletes: [], // changes to send to the alert server when it is back
  exNotes: {}, searchSrc: 'ALL', showAcross: true, screenAlerts: [],
  customTfs: [], // your own timeframes: "2d", "3h", "2w"…
  toolGroups: {}, // the tool each toolbar group shows (the last one used)
  favTools: [], // starred drawing tools (the heart menu)
  tester: { open: false, tab: 'overview', height: 280 }, // Strategy Tester panel
  replaySpeed: 2, // Bar Replay: candles per second
  timeZone: 'local', // time axis: 'local', 'UTC' or a place like 'America/New_York'
  look: {}, // Chart settings: colors, grid, price line, countdown, watermark
  savedLayouts: [], // named layouts
  indTemplates: [], // named indicator sets
  objTree: false, // object tree panel open
  watchlist: ['CAP:TOTAL', 'CAP:BTC.D', 'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'LTCUSDT'],
};
function loadState() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(LS_KEY)); } catch (e) { /* ignore */ }
  const st = { ...clone(DEFAULTS), ...(s && typeof s === 'object' ? s : {}) };
  if (s && !s.charts && s.symbol) {
    // migrate the single-chart format
    st.charts = [{ symbol: s.symbol, tf: s.tf || '1h', chartType: s.chartType || 'candles', log: !!s.log, indicators: s.indicators || DEFAULT_INDICATORS }];
  }
  for (const k of ['symbol', 'tf', 'chartType', 'log', 'indicators']) delete st[k];
  st.sync = { ...DEFAULTS.sync, ...st.sync };
  if (!LAYOUTS[st.layout]) st.layout = '1';
  return st;
}
// Set by the single-file preview build, where the sandbox blocks exchange connections.
const PREVIEW = !!window.CANDELA_PREVIEW;
const state = loadState();
CC.setTimeZone(state.timeZone || 'local');
CC.setLook(state.look || {});
if (!state.exNotes || typeof state.exNotes !== 'object') state.exNotes = {};
// black is the dark theme now (once: the old default, dark blue, moves to black; pick it again in Settings to keep it)
if (!state.blackTheme) {
  state.blackTheme = true;
  if (!state.theme || state.theme === 'dark') state.theme = 'black';
  if (!state.darkTheme || state.darkTheme === 'dark') state.darkTheme = 'black';
}
if (!state.notes || typeof state.notes !== 'object') state.notes = {}; // a note for each symbol
if (state.magnet === true) state.magnet = 'strong';
if (!Array.isArray(state.watchlists) || !state.watchlists.length) { state.watchlists = [{ name: 'Watchlist', list: state.watchlist }]; state.wlIndex = 0; }
state.wlIndex = Math.min(state.wlIndex || 0, state.watchlists.length - 1);
state.watchlist = state.watchlists[state.wlIndex].list;
// the crypto market cap and Bitcoin dominance at the top of the watchlist (once: removing them is kept)
if (!state.capWatchAdded) {
  state.capWatchAdded = true;
  state.watchlist.unshift(...['CAP:TOTAL', 'CAP:BTC.D'].filter((x) => !state.watchlist.includes(x)));
}
if (PREVIEW) state.watchlist = state.watchlist.filter((x) => !/^CAP:/.test(x)); // (the preview has no live data)
state.wl = { tab: 'all', sort: null, cols: ['last', 'abs', 'chg'], flags: {}, collapsed: {}, logos: true, ...state.wl };
if (!Array.isArray(state.wl.cols)) state.wl.cols = ['last', 'abs', 'chg'];
if (!state.wl.flags || typeof state.wl.flags !== 'object') state.wl.flags = {};
if (!state.wl.collapsed || typeof state.wl.collapsed !== 'object') state.wl.collapsed = {};
if (!Array.isArray(state.customTfs)) state.customTfs = [];
state.customTfs = state.customTfs.filter((tf) => MD.ensureTf(tf));
for (const c of state.charts) {
  if (!MD.ensureTf(c.tf)) c.tf = '1h';
  for (const i of c.indicators || []) if (i.tf && !MD.ensureTf(i.tf)) delete i.tf;
}
// Opened from the Baizak Charts server (the Windows app or `node server.js`): exchanges that don't allow web
// pages to load their data (KuCoin) go through the server.
(() => {
  // the iPhone app relays these itself (see ios/BaizakCharts/LocalScheme.swift)
  if (window.candelaDesktop && window.candelaDesktop.platform === 'ios') { MD.setProxy('/api/proxy', ''); return; }
  if (PREVIEW || location.protocol === 'file:') return;
  const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (nav && Array.isArray(nav.serverTiming) && nav.serverTiming.some((e) => e.name === 'candela')) {
    let token = '';
    try { token = localStorage.getItem('candela.serverToken') || ''; } catch (e) { /* ignore */ }
    MD.setProxy('/api/proxy', token);
  }
})();
for (const [i, c] of state.charts.entries()) {
  if (PREVIEW) c.symbol = i ? 'DEMO' + (i + 1) : 'DEMO';
  else if (c.symbol.startsWith('CSV:')) c.symbol = 'BTCUSDT'; // CSV data isn't persisted
}
if (PREVIEW) state.sideOpen = false;
let saveTimer;
const flush = () => {
  clearTimeout(saveTimer);
  if (window.baizakRestoring) return; // a backup is being restored: the page reloads with it
  if (state.watchlists && state.watchlists[state.wlIndex]) state.watchlists[state.wlIndex].list = state.watchlist; // keep the shown list in its slot
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
};
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 250); };
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

const csvData = {};
state.stocks = { key: '', perMin: 8, perDay: 800, ...state.stocks };
MD.stockConfig(state.stocks);
const quotes = {}, lastPx = {};
const THEME_LIST = [['black', 'Black', 'dark'], ['dark', 'Dark blue', 'dark'], ['ocean', 'Ocean (deep blue)', 'dark'], ['slate', 'Slate (dark grey)', 'dark'], ['gray', 'Gray (medium)', 'dark'], ['light', 'Light', 'light'], ['paper', 'Paper (warm beige)', 'light']];
const toneOf = (t) => (THEME_LIST.find((x) => x[0] === t) || THEME_LIST[0])[2];
function applyTheme(t) {
  if (!THEME_LIST.some((x) => x[0] === t)) t = 'black';
  state.theme = t;
  state[toneOf(t) === 'dark' ? 'darkTheme' : 'lightTheme'] = t;
  document.documentElement.dataset.theme = t;
  document.documentElement.dataset.tone = toneOf(t);
  for (const sl of slots) sl.chart.setTheme(t);
  swapCssColors();
}
// red up, green down (as in much of Asia): the page's colors follow the charts'
function swapCssColors() {
  const st = document.documentElement.style;
  st.removeProperty('--up'); st.removeProperty('--down');
  if (!(state.look && state.look.swap)) return;
  const cs = getComputedStyle(document.documentElement), up = cs.getPropertyValue('--up').trim(), down = cs.getPropertyValue('--down').trim();
  st.setProperty('--up', down); st.setProperty('--down', up);
}
document.documentElement.dataset.theme = state.theme;
document.documentElement.dataset.tone = toneOf(state.theme);
swapCssColors();

// ------------------------------------------------------------------ custom script registry
const CS = window.CandelaScript;
const AL = window.CandelaAlerts;
const FR = window.CandelaFlowRec, SCR = window.CandelaScreener;
const DV = window.CandelaDerivs;
const scriptDefs = new Map(); // script id -> compiled indicator definition
function compileSaved(sc) {
  try { const d = CS.compile(sc.code, sc.id); scriptDefs.set(sc.id, d); return d; } catch (e) { scriptDefs.delete(sc.id); return null; }
}
state.scripts.forEach(compileSaved);
const resolveDef = (type) => (type && type.startsWith('script:') ? scriptDefs.get(type.slice(7)) : IND.BY_ID[type]) || null;
