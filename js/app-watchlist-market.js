/* Baizak Charts — The watchlist, the coin across exchanges, the Market window (screener, matrix, funding, RSI, Fear & Greed) and screener alerts.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ------------------------------------------------------------------ watchlist
let tickStop = null;

function switchWatchlist(i) {
  state.watchlists[state.wlIndex].list = state.watchlist;
  state.wlIndex = i;
  state.watchlist = state.watchlists[i].list;
  save(); renderWatchlist(); startTickers();
}
function showWatchlistMenu(btn) {
  const menu = $('#ctxMenu'), r = btn.getBoundingClientRect();
  menu.innerHTML = '';
  const item = (label, fn, cls = '') => menu.appendChild(h('button', { class: 'ctx-item ' + cls, onclick: () => { hideMenus(); fn(); } }, label));
  state.watchlists.forEach((w, i) => item((i === state.wlIndex ? '✓ ' : '\u2003') + `${w.name} (${(i === state.wlIndex ? state.watchlist : w.list).length})`, () => switchWatchlist(i)));
  menu.appendChild(h('div', { class: 'ctx-sep' }));
  item('New list…', async () => {
    const name = await askText('New watchlist', '', 'e.g. "Majors", "Hyperliquid", "Stocks"');
    if (!name) return;
    state.watchlists[state.wlIndex].list = state.watchlist;
    state.watchlists.push({ name: name.slice(0, 40), list: [] });
    switchWatchlist(state.watchlists.length - 1);
    toast('Empty list: add symbols with +', 'info', 2500);
  });
  item('Copy this list…', async () => {
    const name = await askText('Copy watchlist', `${state.watchlists[state.wlIndex].name} copy`);
    if (!name) return;
    state.watchlists.push({ name: name.slice(0, 40), list: state.watchlist.slice() });
    switchWatchlist(state.watchlists.length - 1);
  });
  item('Rename…', async () => { const name = await askText('Rename watchlist', state.watchlists[state.wlIndex].name); if (name) { state.watchlists[state.wlIndex].name = name.slice(0, 40); save(); renderWatchlist(); } });
  if (state.watchlists.length > 1) item('Delete this list', async () => {
    if (!(await askConfirm('Delete watchlist', `Delete "${state.watchlists[state.wlIndex].name}" and its ${state.watchlist.length} symbols?`, 'Delete'))) return;
    state.watchlists.splice(state.wlIndex, 1);
    state.wlIndex = 0;
    state.watchlist = state.watchlists[0].list;
    save(); renderWatchlist(); startTickers();
  }, 'danger');
  menu.classList.remove('hidden');
  menu.style.left = Math.min(r.left, window.innerWidth - menu.offsetWidth - 8) + 'px';
  menu.style.top = r.bottom + 4 + 'px';
}
// what the watchlist shows: All / Gainers / Losers, sorted by a column (click its header) or in your order
function wlShown() {
  const W = state.wl, chg = (x) => (quotes[x] ? (quotes[x].c - quotes[x].o) / quotes[x].o : null);
  let list = state.watchlist.slice();
  if (W.tab === 'up') list = list.filter((x) => chg(x) > 0);
  if (W.tab === 'down') list = list.filter((x) => chg(x) < 0);
  const S = W.sort || (W.tab === 'up' ? { key: 'chg', dir: -1 } : W.tab === 'down' ? { key: 'chg', dir: 1 } : null);
  if (S) {
    const val = (x) => (S.key === 'sym' ? bare(x) : S.key === 'last' ? quotes[x]?.c : S.key === 'vol' ? quotes[x]?.vq : chg(x));
    list.sort((a, b) => {
      const A = val(a), B = val(b);
      if (A == null || Number.isNaN(A)) return 1;
      if (B == null || Number.isNaN(B)) return -1;
      return (typeof A === 'string' ? A.localeCompare(B) : A - B) * S.dir;
    });
  }
  return list;
}
function renderWlHead() {
  const title = $('#wlTitle');
  title.textContent = state.watchlists[state.wlIndex].name;
  let tabs = document.getElementById('wlTabs');
  const cols = $('.wl-cols');
  if (!tabs) {
    tabs = h('div', { id: 'wlTabs', class: 'wl-tabs', role: 'tablist' });
    cols.parentNode.insertBefore(tabs, cols);
  }
  tabs.innerHTML = '';
  for (const [k, label] of [['all', 'All'], ['up', 'Gainers'], ['down', 'Losers']]) {
    tabs.appendChild(h('button', { class: 'wl-tab' + (state.wl.tab === k ? ' on' : ''), role: 'tab', onclick: () => { state.wl.tab = k; save(); renderWatchlist(); } }, label));
  }
  cols.innerHTML = '';
  const S = state.wl.sort;
  for (const [k, label, title] of [['sym', 'Symbol', 'Sort by name'], ['last', 'Last', 'Sort by price'], ['chg', '24h', 'Sort by 24h change'], ['vol', 'Vol', '24h volume in the quote currency (USDT, USD…). Click to sort']]) {
    const on = S && S.key === k;
    cols.appendChild(h('button', { class: 'wl-colbtn' + (on ? ' on' : ''), title: title + (on ? ' (click again to reverse, a third time for your order)' : ''), onclick: () => {
      // click: sort (high to low for numbers), again: reverse, a third time: back to your own order
      if (!on) state.wl.sort = { key: k, dir: k === 'sym' ? 1 : -1 };
      else if (S.dir === (k === 'sym' ? 1 : -1)) state.wl.sort = { key: k, dir: -S.dir };
      else state.wl.sort = null;
      save();
      renderWatchlist();
    } }, label, on ? (S.dir > 0 ? ' ▲' : ' ▼') : ''));
  }
}
let wlResortTimer = null;
function wlResortSoon() {
  if (wlResortTimer || (state.wl.tab === 'all' && !state.wl.sort)) return;
  wlResortTimer = setTimeout(() => {
    wlResortTimer = null;
    const want = wlShown().join(), have = [...document.querySelectorAll('#watchlist .wl-row')].map((r) => r.dataset.sym).join();
    if (want !== have) renderWatchlist();
  }, 3000);
}
function renderWatchlist() {
  if (wlDrag) { wlDrag.rerender = true; return; } // not while a row is being moved
  const wl = $('#watchlist');
  renderWlHead();
  wl.innerHTML = '';
  const shown = wlShown();
  if (!shown.length && state.watchlist.length) wl.appendChild(h('p', { class: 'muted wl-empty' }, state.wl.tab === 'up' ? 'Nothing in your watchlist is up over 24 hours.' : 'Nothing in your watchlist is down over 24 hours.'));
  for (const sym of shown) {
    const q = quotes[sym];
    const row = h('div', { class: 'wl-row' + (active && sym === active.symbol ? ' active' : ''), 'data-sym': sym,
      onclick: () => { if (Date.now() - wlDragEnd > 250) openSymbol(sym); },
      oncontextmenu: (e) => { e.preventDefault(); showWlRowMenu(sym, e); },
      onpointerdown: (e) => wlDragStart(e, row, sym) },
      h('span', { class: 'wl-grip', title: 'Drag to move', 'aria-hidden': 'true' }),
      h('span', { class: 'wl-sym', title: isIB(sym) ? `${bare(sym)} on Interactive Brokers` : isStock(sym) ? `${bare(sym)} (${MD.isForex(sym) ? 'forex' : 'stock'}, Twelve Data)` : MD.isBStock(sym) ? `${bare(sym)}: Binance bStock tracking ${MD.bStockTicker(sym)}` : exOf(sym) ? `${bare(sym)} on ${exOf(sym).name}` : `${sym} on Binance` },
        bare(sym), exOf(sym) ? h('i', { class: 'ex-tag' + (isIB(sym) ? ' ib' : '') }, exOf(sym).tag) : null),
      h('span', { class: 'wl-last' }, q ? fmtLast(sym, q.c) : '—'),
      h('span', { class: 'wl-chg' }, q ? fmtChg(q) : ''),
      h('span', { class: 'wl-vol' }, q && q.vq > 0 ? fmtVol(q.vq) : ''),
      h('button', { class: 'wl-x', title: 'Remove', onclick: (e) => {
        e.stopPropagation();
        state.watchlist = state.watchlist.filter((s) => s !== sym);
        save(); renderWatchlist(); startTickers();
      } }, '✕'));
    if (q) row.classList.add(q.c >= q.o ? 'is-up' : 'is-down');
    wl.appendChild(row);
  }
}
// ---- arranging the watchlist: drag a row (on touch screens, by its grip), or right-click → Move to top / bottom
let wlDrag = null, wlDragEnd = 0;
function wlDragStart(e, row, sym) {
  if (e.button !== 0 || e.target.closest('.wl-x')) return;
  const touchGrip = e.pointerType !== 'mouse' && e.target.closest('.wl-grip');
  if (e.pointerType !== 'mouse' && !touchGrip) return; // on a touch screen, a swipe on the row scrolls the list
  const wl = $('#watchlist');
  wlDrag = { row, sym, id: e.pointerId, y0: e.clientY, started: !!touchGrip, rerender: false, scroll: null };
  const begin = () => {
    if (state.wl.tab !== 'all') { toast('Switch to "All" to arrange the watchlist.', 'info', 2500); return false; }
    wlDrag.started = true;
    row.classList.add('dragging');
    wl.classList.add('wl-arranging');
    return true;
  };
  if (touchGrip && !begin()) { wlDrag = null; return; }
  if (touchGrip) e.preventDefault();
  const move = (ev) => {
    if (!wlDrag || ev.pointerId !== wlDrag.id) return;
    if (!wlDrag.started) { if (Math.abs(ev.clientY - wlDrag.y0) < 6) return; if (!begin()) { end(); return; } }
    ev.preventDefault();
    // put the row before the first row whose middle is below the pointer
    const rows = [...wl.querySelectorAll('.wl-row')].filter((r) => r !== row);
    const before = rows.find((r) => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
    if (before) { if (row.nextSibling !== before) wl.insertBefore(row, before); } else if (wl.lastElementChild !== row) wl.appendChild(row);
    // near the top or bottom edge: scroll the list
    const box = wl.getBoundingClientRect(), edge = 28;
    clearInterval(wlDrag.scroll);
    const dir = ev.clientY < box.top + edge ? -1 : ev.clientY > box.bottom - edge ? 1 : 0;
    if (dir) wlDrag.scroll = setInterval(() => { wl.scrollTop += dir * 8; }, 16);
  };
  const end = (ev) => {
    if (ev && wlDrag && ev.pointerId !== wlDrag.id) return;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    const d = wlDrag;
    wlDrag = null;
    if (!d) return;
    clearInterval(d.scroll);
    row.classList.remove('dragging');
    wl.classList.remove('wl-arranging');
    if (!d.started) { if (d.rerender) renderWatchlist(); return; }
    wlDragEnd = Date.now();
    const order = [...wl.querySelectorAll('.wl-row')].map((r) => r.dataset.sym);
    if (order.join('|') !== wlShown().join('|') || state.wl.sort) {
      state.watchlist = order.concat(state.watchlist.filter((x) => !order.includes(x)));
      if (state.wl.sort) { state.wl.sort = null; toast('Sorting turned off: the watchlist keeps your order.', 'info', 3000); }
      save();
    }
    renderWatchlist();
  };
  window.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}
function moveInWatchlist(sym, where) {
  const rest = state.watchlist.filter((x) => x !== sym);
  state.watchlist = where === 'top' ? [sym, ...rest] : [...rest, sym];
  if (state.wl.sort) state.wl.sort = null;
  save(); renderWatchlist();
}
function showWlRowMenu(sym, e) {
  const menu = $('#ctxMenu');
  menu.innerHTML = '';
  const item = (label, fn, cls = '') => menu.appendChild(h('button', { class: 'ctx-item ' + cls, onclick: () => { hideMenus(); fn(); } }, label));
  const i = state.watchlist.indexOf(sym);
  item('Open ' + bare(sym), () => openSymbol(sym));
  if (i > 0 || state.wl.sort) item('Move to top', () => moveInWatchlist(sym, 'top'));
  if (i < state.watchlist.length - 1 || state.wl.sort) item('Move to bottom', () => moveInWatchlist(sym, 'bottom'));
  menu.appendChild(h('div', { class: 'ctx-sep' }));
  item('Remove from watchlist', () => { state.watchlist = state.watchlist.filter((s) => s !== sym); save(); renderWatchlist(); startTickers(); }, 'danger');
  menu.classList.remove('hidden');
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(e.clientX, window.innerWidth - r.width - 8) + 'px';
  menu.style.top = Math.min(e.clientY, window.innerHeight - r.height - 8) + 'px';
}
// a watchlist price: market caps as 1.906T, dominance with 2 decimals
const fmtLast = (sym, v) => (isCap(sym) ? (/\.D$/.test(sym) ? v.toFixed(2) : CC.fmtCompact(v)) : v.toFixed(decimalsFor(v)));
const fmtChg = (q) => { const p = ((q.c - q.o) / q.o) * 100; return (p >= 0 ? '+' : '') + p.toFixed(2) + '%'; };
const fmtVol = (v) => (v >= 1e9 ? (v / 1e9).toFixed(v >= 1e10 ? 0 : 1) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(v >= 1e4 ? 0 : 1) + 'K' : v.toFixed(0));

function updateQuote(sym, c, o, vq) {
  const prev = quotes[sym];
  quotes[sym] = { c, o, vq: vq > 0 ? vq : prev ? prev.vq : undefined };
  wlResortSoon();
  const row = document.querySelector(`.wl-row[data-sym="${sym}"]`);
  if (!row) { if (state.wl.tab !== 'all' && state.watchlist.includes(sym)) wlResortSoon(); return; }
  $('.wl-last', row).textContent = fmtLast(sym, c);
  $('.wl-chg', row).textContent = fmtChg(quotes[sym]);
  if (quotes[sym].vq > 0) $('.wl-vol', row).textContent = fmtVol(quotes[sym].vq);
  row.classList.toggle('is-up', c >= o);
  row.classList.toggle('is-down', c < o);
  if (prev && prev.c !== c) {
    row.classList.remove('tick-up', 'tick-down');
    void row.offsetWidth;
    row.classList.add(c > prev.c ? 'tick-up' : 'tick-down');
  }
}

async function startTickers() {
  if (PREVIEW) return;
  if (tickStop) tickStop();
  tickStop = null;
  const syms = [...new Set([...state.watchlist, ...priceAlerts().filter((a) => a.active).map((a) => a.symbol), ...paperSyms()])]
    .filter((s) => !isDemo(s) && !s.startsWith('CSV:') && !isStock(s) && !exOf(s));
  pollStockQuotes();
  pollExQuotes();
  if (!syms.length) return;
  try { (await MD.tickers24(syms)).forEach((q) => updateQuote(q.s, q.c, q.o, q.vq)); } catch (e) { /* offline */ }
  tickStop = MD.tickerStream(syms, (q) => {
    updateQuote(q.s, q.c, q.o, q.vq);
    // charts with a live stream already check alerts for their own symbol
    if (!slots.some((s) => s.symbol === q.s && s.mode === 'live')) checkAlerts(q.s, q.c);
  });
}

// Bybit, KuCoin, Kraken, Coinbase prices for the watchlist and for price alerts running in this tab
let exQuoteTimer = null;
async function pollExQuotes() {
  clearTimeout(exQuoteTimer);
  exQuoteTimer = null;
  if (PREVIEW) return;
  const alertSyms = priceAlerts().filter((a) => a.active && exOf(a.symbol) && !servedByServer(a)).map((a) => a.symbol);
  const tradeSyms = paperSyms().filter(exOf);
  const syms = [...new Set([...state.watchlist.filter(exOf), ...alertSyms, ...tradeSyms])];
  if (!syms.length) return;
  await Promise.all(syms.map(async (sym) => {
    let q;
    try { q = await MD.ticker(sym); } catch (e) { return; }
    updateQuote(sym, q.c, q.o, q.vq);
    if (!slots.some((x) => x.symbol === sym && x.mode === 'live')) checkAlerts(sym, q.c);
  }));
  exQuoteTimer = setTimeout(pollExQuotes, alertSyms.length || tradeSyms.length ? 5000 : 10000);
}

// ---- the chart's coin on every exchange (side panel): price, 24h change, and the gap to this chart
let acrossKey = null, acrossBase = '', acrossRows = [], acrossTimer = null, acrossGen = 0;


// ---- Market overview: funding rates across exchanges, RSI heatmap, Fear & Greed
const MAJORS = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'DOGE', 'ADA', 'TRX', 'LINK', 'AVAX', 'SUI', 'TON', 'LTC', 'DOT', 'BCH', 'NEAR', 'APT', 'ARB', 'OP', 'PEPE', 'WIF', 'HYPE', 'AAVE', 'UNI', 'ENA', 'TIA', 'SEI', 'INJ', 'FIL', 'ATOM'];
const market = { funding: null, fundingAt: 0, rsi: {}, fng: null };
function openMarket(tab) {
  state.marketTab = tab || state.marketTab || 'funding';
  const body = h('div', { class: 'mk' });
  const tabs = h('div', { class: 'tabs' });
  const show = (k) => {
    state.marketTab = k;
    save();
    for (const b of tabs.children) b.classList.toggle('active', b.dataset.k === k);
    const box = h('div', { class: 'mk-body' });
    body.replaceChildren(tabs, box);
    ({ screener: marketScreener, matrix: marketMatrix, funding: marketFunding, rsi: marketRsi, fng: marketFng })[k](box);
  };
  for (const [k, l] of [['screener', 'Screener'], ['matrix', 'Market matrix'], ['funding', 'Funding rates'], ['rsi', 'RSI heatmap'], ['fng', 'Fear & Greed']]) tabs.appendChild(h('button', { class: 'tab', 'data-k': k, onclick: () => show(k) }, l));
  openModal('Market', body, { wide: true, cls: 'mk-modal' });
  show(state.marketTab);
}
// ---- screener: every perpetual on an exchange, with presets and sortable columns
const scr = {}; // venue -> { at, rows, done, total, error, running }
function screenData(venue, onChange) {
  const cur = scr[venue];
  if (cur && (cur.running || Date.now() - cur.at < 90e3)) return cur;
  const st = (scr[venue] = { at: Date.now(), rows: cur ? cur.rows : [], done: 0, total: 0, error: null, running: true });
  SCR.scan(venue, { top: state.scrTop || 100, onProgress: (rows, done, total) => { st.rows = rows; st.done = done; st.total = total; onChange(); }, isStopped: () => scr[venue] !== st })
    .then(() => { st.running = false; st.at = Date.now(); onChange(); }, (e) => { st.running = false; st.error = e.geo ? 'blocked in your region' : e.needsServer ? 'needs the desktop app or node server.js' : e.message; onChange(); });
  return st;
}
const SCR_COLS = [
  ['coin', 'Pair', null], ['last', 'Last', 'price'], ['chg1h', '1h', 'pct'], ['chg4h', '4h', 'pct'], ['chg24', '24h', 'pct'], ['turnover', 'Volume 24h', 'usd'],
  ['relvol', 'Rel. vol', 'x', 'The last hour\'s volume compared with the average hour of the day before'], ['oi', 'Open interest', 'usd'], ['oi1h', 'OI 1h', 'pct'], ['oi24h', 'OI 24h', 'pct'],
  ['fund8', 'Funding', 'fund', '% per 8 hours (Hyperliquid pays every hour: shown × 8)'], ['signal', 'OI signal', null, 'Price and open interest over the hour: both up, longs opening; price down and OI up, shorts opening; price up and OI down, shorts covering; both down, longs closing'],
  ['rsi', 'RSI 1h', 'num'], ['buy1h', 'Buys 1h', 'pctplain', 'Share of the last hour\'s volume bought by takers (Binance)'], ['range24', 'Range 24h', 'pctplain'],
];
function marketScreener(box) {
  const venueSel = h('select', {}, Object.entries(SCR.VENUES).map(([k, v]) => h('option', { value: k }, v.name)));
  venueSel.value = state.scrVenue || 'BINANCEF';
  const presetSel = h('select', {}, SCR.PRESETS.map(([n], i) => h('option', { value: i }, n)));
  presetSel.value = String(state.scrPreset || 0);
  const topSel = h('select', { title: 'Hourly numbers for the busiest markets' }, [50, 100, 200].map((n) => h('option', { value: n }, `Top ${n}`)));
  topSel.value = String(state.scrTop || 100);
  const find = h('input', { class: 'search scr-find', placeholder: 'Filter: BTC, SOL…', spellcheck: 'false' });
  const info = h('span', { class: 'muted' }), table = h('table', { class: 'tt-table mk-table scr-table' });
  let sort = null;
  const fmt = (k, v) => {
    if (v == null || (typeof v === 'number' && !isFinite(v))) return '–';
    if (k === 'price') return v >= 1000 ? v.toLocaleString(undefined, { maximumFractionDigits: 2 }) : (+v.toPrecision(5)).toString();
    if (k === 'pct') return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2) + '%';
    if (k === 'pctplain') return v.toFixed(1) + '%';
    if (k === 'usd') return '$' + fmtVol(v);
    if (k === 'x') return v.toFixed(2) + '×';
    if (k === 'fund') return (v >= 0 ? '' : '−') + Math.abs(v).toFixed(4) + '%';
    if (k === 'num') return v.toFixed(1);
    return String(v);
  };
  const render = () => {
    const venue = venueSel.value, D = scr[venue];
    if (!D) return;
    const [, test, key, desc] = SCR.PRESETS[+presetSel.value];
    const q = find.value.trim().toUpperCase();
    let rows = D.rows.filter((r) => (!test || test(r)) && (!q || r.coin.includes(q)));
    const sk = sort ? sort.key : key, sd = sort ? sort.desc : desc;
    rows.sort((a, b) => {
      const x = a[sk], y = b[sk];
      if (sk === 'coin' || sk === 'signal') return (sd ? -1 : 1) * String(x || '').localeCompare(String(y || ''));
      const nx = x == null || !isFinite(x), ny = y == null || !isFinite(y);
      if (nx || ny) return nx - ny;
      return sd ? y - x : x - y;
    });
    rows = rows.slice(0, 200);
    const cls = (k, v) => (k === 'pct' || k === 'fund') && v != null ? (v >= 0 ? 'up' : 'down') : '';
    const sigCls = { 'Longs opening': 'up', 'Shorts covering': 'up', 'Shorts opening': 'down', 'Longs closing': 'down' };
    table.replaceChildren(
      h('thead', {}, h('tr', {}, SCR_COLS.map(([k, l, , tip]) => h('th', { class: 'scr-th' + (sk === k ? ' on' : ''), title: tip || 'Sort', onclick: () => { sort = { key: k, desc: sk === k ? !sd : k !== 'coin' }; render(); } }, l, sk === k ? (sd ? ' ↓' : ' ↑') : '')))),
      h('tbody', {}, rows.map((r) => h('tr', { title: `Open ${r.coin} on ${SCR.VENUES[venue].name}`, onclick: () => { closeModal(); openSymbol(r.id); } },
        SCR_COLS.map(([k, , f]) => {
          const v = r[k];
          if (k === 'coin') return h('td', {}, h('b', {}, r.coin));
          if (k === 'signal') return h('td', { class: sigCls[v] || 'muted' }, v || '–');
          if (k === 'relvol' && v >= 2) return h('td', { class: 'scr-hot' }, fmt(f, v));
          if (k === 'rsi' && v != null) return h('td', { class: v >= 70 ? 'down' : v <= 30 ? 'up' : '' }, fmt(f, v));
          return h('td', { class: cls(f, v) }, fmt(f, v));
        })))));
    info.textContent = D.error ? `${SCR.VENUES[venue].name}: ${D.error}` : `${rows.length} of ${D.rows.length} markets` + (D.running ? ` · hourly numbers ${D.done}/${D.total}…` : ` · updated ${new Date(D.at).toLocaleTimeString(undefined, { hour12: false })}`);
  };
  const load = () => { state.scrVenue = venueSel.value; state.scrTop = +topSel.value; save(); screenData(venueSel.value, () => { if (table.isConnected) render(); }); render(); };
  venueSel.addEventListener('change', load);
  topSel.addEventListener('change', () => { delete scr[venueSel.value]; load(); });
  presetSel.addEventListener('change', () => { state.scrPreset = +presetSel.value; save(); sort = null; render(); });
  find.addEventListener('input', render);
  const alertBtn = h('button', { class: 'btn small-btn', title: 'Be told when a coin enters this screen', onclick: () => openScreenAlerts({ venue: venueSel.value, top: +topSel.value, preset: SCR.PRESETS[+presetSel.value][0] }) }, '🔔 Alert on this screen');
  box.append(h('div', { class: 'mk-bar' }, venueSel, presetSel, topSel, find, h('button', { class: 'btn small-btn', title: 'Refresh now', onclick: () => { delete scr[venueSel.value]; load(); } }, '↻'), alertBtn, info),
    h('div', { class: 'tt-table-wrap mk-scroll' }, table),
    h('p', { class: 'muted small' }, 'Click a column to sort, a row to open its chart. Hourly numbers (1h, 4h, relative volume, open interest change, RSI) are for the busiest markets; Hyperliquid\'s open interest change comes from Baizak Charts\' own samples, so it appears after the screener has run for an hour.'));
  load();
  // keep it fresh while it's open
  const timer = setInterval(() => { if (!table.isConnected) { clearInterval(timer); return; } const D = scr[venueSel.value]; if (D && !D.running && Date.now() - D.at > 90e3) load(); }, 15e3);
}
// ---- market matrix: the busiest markets as tiles sized by 24h volume, colored by a change
function marketMatrix(box) {
  const venueSel = h('select', {}, Object.entries(SCR.VENUES).map(([k, v]) => h('option', { value: k }, v.name)));
  venueSel.value = state.scrVenue || 'BINANCEF';
  const metricSel = h('select', {}, [['chg1h', '1h change'], ['chg24', '24h change'], ['oi1h', 'Open interest 1h'], ['fund8', 'Funding']].map(([k, l]) => h('option', { value: k }, l)));
  metricSel.value = state.matrixMetric || 'chg1h';
  const nSel = h('select', {}, [24, 36, 60, 100].map((n) => h('option', { value: n }, `Top ${n}`)));
  nSel.value = String(state.matrixN || 36);
  const area = h('div', { class: 'mx-area' }), info = h('span', { class: 'muted' });
  const render = () => {
    const D = scr[venueSel.value];
    if (!D || !area.isConnected) return;
    const metric = metricSel.value, list = D.rows.slice(0, +nSel.value);
    const W = area.clientWidth || 900, Hh = 460;
    area.style.height = Hh + 'px';
    const full = metric === 'fund8' ? 0.05 : metric === 'chg24' ? 8 : metric === 'oi1h' ? 5 : 3; // full color at this %
    const tiles = SCR.treemap(list.map((r) => ({ w: r.turnover, r })), W, Hh);
    area.replaceChildren(...tiles.map(({ x, y, w, h: th, item }) => {
      const r = item.r, v = r[metric], a = v == null || !isFinite(v) ? 0 : Math.min(1, Math.abs(v) / full);
      const bg = v == null || !isFinite(v) ? 'var(--panel-2)' : v >= 0 ? `rgba(34,171,148,${0.15 + a * 0.75})` : `rgba(247,82,95,${0.15 + a * 0.75})`;
      const big = w > 70 && th > 40, val = v == null || !isFinite(v) ? '–' : (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(metric === 'fund8' ? 4 : 2) + '%';
      return h('button', { class: 'mx-tile', style: `left:${x}px;top:${y}px;width:${Math.max(0, w - 2)}px;height:${Math.max(0, th - 2)}px;background:${bg}`, title: `${r.coin}: ${val} · volume $${fmtVol(r.turnover)}. Click to open.`, onclick: () => { closeModal(); openSymbol(r.id); } },
        w > r.coin.length * 7.5 + 6 && th > 18 ? h('b', { style: big ? `font-size:${Math.min(22, Math.max(11, Math.sqrt(w * th) / 7))}px` : '' }, r.coin) : null, big ? h('span', {}, val) : null);
    }));
    info.textContent = D.error ? D.error : D.running && metric !== 'chg24' && metric !== 'fund8' ? `Loading hourly numbers ${D.done}/${D.total}…` : `Area: 24h volume · ${list.length} markets`;
  };
  const load = () => { state.scrVenue = venueSel.value; state.matrixMetric = metricSel.value; state.matrixN = +nSel.value; save(); screenData(venueSel.value, render); render(); };
  for (const el of [venueSel, metricSel, nSel]) el.addEventListener('change', load);
  box.append(h('div', { class: 'mk-bar' }, venueSel, metricSel, nSel, info), area);
  setTimeout(load, 0);
}
// ---- screener alerts: "tell me when a coin enters this screen". With the alert server they live and
// run there (around the clock, with phone and chat notifications); otherwise in this tab while it's open.
const allScreens = () => (srv.connected ? srv.screens : state.screenAlerts || []);
async function saveScreen(rule, old) {
  const clean = SCR.cleanRule(rule); // (throws with a message for bad input)
  if (srv.connected) {
    if (old) await srvApi('PUT', '/api/screens/' + old.id, clean); else await srvApi('POST', '/api/screens', clean);
    return;
  }
  if (old) {
    const changed = JSON.stringify([clean.venue, clean.top, clean.conds, clean.join]) !== JSON.stringify([old.venue, old.top, old.conds, old.join]);
    Object.assign(old, clean);
    if (changed) { old.state = null; old.lastRun = 0; }
  } else state.screenAlerts.push({ id: uid(), created: Date.now(), fires: 0, ...clean });
  save();
  runLocalScreens();
}
async function removeScreen(r) {
  if (srv.connected) await srvApi('DELETE', '/api/screens/' + r.id);
  else { state.screenAlerts = state.screenAlerts.filter((x) => x !== r); save(); }
}
// in this tab (no alert server): due rules every minute
let localScreensBusy = false;
async function runLocalScreens() {
  if (srv.connected || localScreensBusy || PREVIEW) return;
  localScreensBusy = true;
  try {
    const now = Date.now();
    for (const r of (state.screenAlerts || []).filter((x) => SCR.due(x, now))) {
      r.lastRun = now;
      let rows;
      try { rows = await SCR.scanFor(r.venue, r.top); r.error = null; } catch (e) { r.error = e.geo ? 'blocked in your region' : e.message; continue; }
      const hits = SCR.runRule(r, rows, now);
      if (hits.length) {
        r.fires = (r.fires || 0) + 1;
        r.lastFired = now;
        const msg = SCR.alertMessage(r, hits);
        logAlert(msg, null);
        notify(msg);
      }
    }
    save();
    refreshAlerts();
    if (document.getElementById('scrAlertList')) renderScreenAlerts();
  } finally { localScreensBusy = false; }
}
function screenStatus(r) {
  if (!r.active) return 'paused';
  const parts = [srv.connected ? 'on the alert server' : 'in this tab'];
  if (r.error) parts.push('⚠ ' + r.error);
  else if (r.matching != null) parts.push(`${r.matching} match now`);
  if (r.fires) parts.push(`fired ${r.fires}×${r.lastFired ? ', last ' + new Date(r.lastFired).toLocaleString(undefined, { hour12: false, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}`);
  return parts.join(' · ');
}
let screenPrefill = null;
function openScreenAlerts(prefill) {
  screenPrefill = prefill || null;
  const list = h('div', { id: 'scrAlertList', class: 'scr-alerts' });
  const body = h('div', {}, h('p', { class: 'muted' }, 'A screener alert tells you when a coin enters a screen: a volume spike, an open-interest surge, any conditions you choose. Each coin at most once per cooldown. ' +
    (srv.connected ? 'They run on the alert server, around the clock, with its notifications (phone, Telegram…).' : 'Without the alert server they run while Baizak Charts is open.')), list);
  openModal('Screener alerts', body, { wide: true, footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: () => editScreen(null, screenPrefill) }, '+ New screener alert')] });
  renderScreenAlerts();
  if (prefill) editScreen(null, prefill);
}
function renderScreenAlerts() {
  const list = document.getElementById('scrAlertList');
  if (!list) return;
  const rules = allScreens();
  list.replaceChildren(...(rules.length ? rules.map((r) => h('div', { class: 'scr-al' },
    h('div', { class: 'scr-al-main' }, h('b', {}, r.name), h('span', { class: 'muted' }, ` · ${SCR.VENUES[r.venue] ? SCR.VENUES[r.venue].name : r.venue}, top ${r.top}, every ${r.every} min`),
      h('div', {}, SCR.ruleText(r)), h('div', { class: 'muted small' }, screenStatus(r))),
    h('div', { class: 'scr-al-btns' },
      h('button', { class: 'btn small-btn', onclick: async () => { try { await saveScreen({ ...r, active: !r.active }, r); } catch (e) { toast(e.message, 'warn'); } renderScreenAlerts(); refreshAlerts(); } }, r.active ? 'Pause' : 'Resume'),
      h('button', { class: 'btn small-btn', onclick: () => editScreen(r) }, 'Edit'),
      h('button', { class: 'btn small-btn danger', onclick: async () => { try { await removeScreen(r); } catch (e) { toast(e.message, 'warn'); } renderScreenAlerts(); refreshAlerts(); } }, 'Delete'))))
    : [h('p', { class: 'muted' }, 'No screener alerts yet.')]));
}
function editScreen(old, prefill = {}) {
  const r = old ? JSON.parse(JSON.stringify(old)) : { name: prefill.preset && prefill.preset !== 'All markets' ? prefill.preset : 'Volume spikes', venue: prefill.venue || state.scrVenue || 'BINANCEF', top: prefill.top || 100,
    conds: SCR.condsOf(prefill.preset && prefill.preset !== 'All markets' ? prefill.preset : 'Volume spikes'), join: 'all', every: 15, cooldown: 240, active: true };
  const name = h('input', { type: 'text', value: r.name, maxlength: 60 });
  const venue = h('select', {}, Object.entries(SCR.VENUES).map(([k, v]) => h('option', { value: k, selected: k === r.venue }, v.name)));
  const top = h('select', {}, [50, 100, 200].map((n) => h('option', { value: n, selected: n === r.top }, `Top ${n} by volume`)));
  const preset = h('select', {}, h('option', { value: '' }, 'Start from a preset…'), Object.keys(SCR.PRESET_RULES).map((k) => h('option', { value: k }, k)));
  const join = h('select', {}, h('option', { value: 'all', selected: r.join !== 'any' }, 'all of these'), h('option', { value: 'any', selected: r.join === 'any' }, 'any of these'));
  const every = h('select', {}, [5, 15, 30, 60].map((n) => h('option', { value: n, selected: n === r.every }, `every ${n} minutes`)));
  const cooldown = h('select', {}, [[60, 'once an hour'], [240, 'once in 4 hours'], [720, 'once in 12 hours'], [1440, 'once a day']].map(([n, l]) => h('option', { value: n, selected: n === r.cooldown }, l)));
  const condBox = h('div', { class: 'scr-conds' }), preview = h('p', { class: 'muted small' });
  const condRow = (c) => {
    const key = h('select', {}, SCR.METRICS.map(([k, l]) => h('option', { value: k, selected: k === c.key }, l)));
    const op = h('select', {}), val = h('select', {}), num = h('input', { type: 'number', step: 'any', value: c.op === 'is' ? '' : c.value });
    const sync = () => {
      const sig = key.value === 'signal';
      op.replaceChildren(...(sig ? [h('option', { value: 'is' }, 'is')] : ['>', '>=', '<', '<='].map((o) => h('option', { value: o, selected: o === c.op }, o.replace('>=', '≥').replace('<=', '≤')))));
      val.replaceChildren(...SCR.SIGNALS.map((x) => h('option', { value: x, selected: x === c.value }, x)));
      val.hidden = !sig; num.hidden = sig;
    };
    key.addEventListener('change', () => { c.key = key.value; sync(); update(); });
    for (const el of [op, val, num]) el.addEventListener('input', update);
    sync();
    const row = h('div', { class: 'scr-cond' }, key, op, num, val, h('button', { class: 'icon-btn', title: 'Remove', onclick: () => { row.remove(); update(); } }, '✕'));
    row.read = () => ({ key: key.value, op: key.value === 'signal' ? 'is' : op.value, value: key.value === 'signal' ? val.value : num.value });
    return row;
  };
  const setConds = (cs) => { condBox.replaceChildren(...cs.map(condRow)); update(); };
  const read = () => ({ name: name.value, venue: venue.value, top: +top.value, conds: [...condBox.children].map((x) => x.read()), join: join.value, every: +every.value, cooldown: +cooldown.value, active: old ? old.active : true, ...(old && old.channels ? { channels: old.channels } : {}) });
  function update() {
    // what matches right now, from the screener's latest scan of that exchange
    const D = scr[venue.value], cur = read();
    if (!D || !D.rows.length) { preview.textContent = 'Open the Screener on this exchange to see what matches right now.'; return; }
    let rule;
    try { rule = SCR.cleanRule(cur); } catch (e) { preview.textContent = e.message; return; }
    const hits = D.rows.filter((x) => SCR.matches(rule, x));
    preview.textContent = hits.length ? `Matching right now (${hits.length}): ${hits.slice(0, 12).map((x) => x.coin).join(', ')}${hits.length > 12 ? '…' : ''}. These are noted when the alert starts; you're told about coins that match from then on.` : 'Nothing matches right now.';
  }
  preset.addEventListener('change', () => { if (!preset.value) return; setConds(SCR.condsOf(preset.value)); if (!old) name.value = preset.value; preset.value = ''; });
  for (const el of [venue, top, join]) el.addEventListener('change', update);
  const row = (label, ...ctl) => h('label', {}, h('span', {}, label), h('span', { class: 'tf-pick' }, ...ctl));
  const form = h('div', { class: 'form scr-form' }, row('Name', name), row('Exchange', venue, top), row('Conditions', preset), condBox,
    h('div', { class: 'scr-add' }, h('button', { class: 'btn small-btn', onclick: () => { condBox.appendChild(condRow({ key: 'chg1h', op: '>=', value: 3 })); update(); } }, '+ Add condition'), h('span', { class: 'muted' }, 'Match'), join),
    row('Check', every), row('Each coin at most', cooldown), preview, h('p', { class: 'muted small' }, 'Hourly numbers (1h change, relative volume, open interest change, RSI, buys) are measured for the busiest markets you choose above.'));
  setConds(r.conds);
  let m;
  m = openModal(old ? 'Edit screener alert' : 'New screener alert', form, { wide: true, footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => { m.close(); openScreenAlerts(); } }, 'Cancel'),
    h('button', { class: 'btn primary', onclick: async () => {
      try { await saveScreen(read(), old); } catch (e) { toast(e.message, 'warn', 5000); return; }
      toast(old ? 'Screener alert saved' : 'Screener alert created: you\'ll be told when a coin enters the screen', 'info', 3500);
      m.close(); openScreenAlerts(); refreshAlerts();
    } }, old ? 'Save' : 'Create')] });
}
setInterval(runLocalScreens, 60e3);
setTimeout(runLocalScreens, 15e3);

const coinsOfInterest = () => {
  const mine = [active.symbol, ...state.watchlist].map((x) => DV.coinOf(x)).filter(Boolean);
  return [...new Set([...mine, ...MAJORS])];
};
async function marketFunding(box) {
  box.append(h('p', { class: 'muted' }, 'Loading funding rates from 9 exchanges…'));
  if (!market.funding || Date.now() - market.fundingAt > 60e3) {
    try { market.funding = await DV.fundingTable(); market.fundingAt = Date.now(); } catch (e) { box.replaceChildren(h('p', { class: 'muted' }, 'Funding rates are unavailable right now.')); return; }
  }
  const T = market.funding, exs = T.exchanges;
  // % per 8 hours, so exchanges that pay every hour (Hyperliquid) or every 4 hours compare fairly
  const per8 = (x) => (x ? (x.rate * 100 * 8) / (x.hours || 8) : null);
  const rowOf = (coin) => {
    const vals = exs.map((e) => (T.data[e] ? per8(T.data[e][coin]) : null));
    const have = vals.filter((v) => v != null && isFinite(v));
    return { coin, vals, n: have.length, avg: have.length ? have.reduce((a, v) => a + v, 0) / have.length : null };
  };
  let view = state.marketFundingView || 'mine';
  const render = () => {
    let rows;
    if (view === 'mine') rows = coinsOfInterest().map(rowOf).filter((r) => r.n);
    else {
      const all = [...new Set(exs.flatMap((e) => Object.keys(T.data[e] || {})))].map(rowOf).filter((r) => r.n >= 3);
      all.sort((a, b) => b.avg - a.avg);
      rows = view === 'high' ? all.slice(0, 30) : all.slice(-30).reverse();
    }
    const cell = (v) => {
      if (v == null || !isFinite(v)) return h('td', { class: 'muted' }, '–');
      const a = Math.min(1, Math.abs(v) / 0.05); // 0.05% per 8 h = full color
      return h('td', { class: 'fr-cell', style: `background:${v >= 0 ? `rgba(34,171,148,${0.08 + a * 0.4})` : `rgba(247,82,95,${0.08 + a * 0.4})`}` }, (v >= 0 ? '' : '−') + Math.abs(v).toFixed(4));
    };
    table.replaceChildren(
      h('thead', {}, h('tr', {}, h('th', {}, 'Coin'), exs.map((e) => h('th', { title: T.errors[e] || '' }, e, T.errors[e] ? ' ⚠' : '')), h('th', {}, 'Average'), h('th', { title: 'The average, paid for a whole year' }, 'Yearly'))),
      h('tbody', {}, rows.map((r) => h('tr', { title: `Open ${r.coin}`, onclick: () => { closeModal(); openSymbol(r.coin + 'USDT'); } },
        h('td', {}, h('b', {}, r.coin)), r.vals.map(cell), cell(r.avg), h('td', { class: r.avg >= 0 ? 'up' : 'down' }, r.avg == null ? '–' : `${(r.avg * 3 * 365).toFixed(1)}%`)))));
    for (const b of viewBtns.children) b.classList.toggle('on', b.dataset.k === view);
  };
  const viewBtns = h('span', { class: 'mk-views' }, [['mine', 'My coins'], ['high', 'Highest'], ['low', 'Lowest']].map(([k, l]) => h('button', { class: 'wl-tab', 'data-k': k, onclick: () => { view = k; state.marketFundingView = k; save(); render(); } }, l)));
  const table = h('table', { class: 'tt-table mk-table' });
  const errs = Object.entries(T.errors);
  box.replaceChildren(
    h('div', { class: 'mk-bar' }, viewBtns, h('span', { class: 'muted' }, `% per 8 hours (Hyperliquid pays every hour: shown × 8). Positive: longs pay shorts. Updated ${new Date(market.fundingAt).toLocaleTimeString()}.`)),
    h('div', { class: 'tt-table-wrap mk-scroll' }, table),
    errs.length ? h('p', { class: 'muted small' }, 'Not loaded: ' + errs.map(([e, why]) => `${e} (${why})`).join(', ') + '.') : null);
  render();
}
async function marketRsi(box) {
  const tfSel = h('select', {}, ['15m', '1h', '4h', '1d'].map((t) => h('option', { value: t, selected: t === (state.marketRsiTf || '4h') }, tfName(t))));
  const uniSel = h('select', {}, h('option', { value: 'top' }, 'Top 40 on Binance'), h('option', { value: 'wl' }, 'My watchlist'));
  uniSel.value = state.marketRsiUni || 'top';
  const area = h('div', { class: 'rsi-map' }), info = h('span', { class: 'muted' });
  box.append(h('div', { class: 'mk-bar' }, h('span', {}, 'RSI 14 on '), tfSel, uniSel, info), area);
  const run = async () => {
    state.marketRsiTf = tfSel.value; state.marketRsiUni = uniSel.value; save();
    const tf = tfSel.value, key = tf + '|' + uniSel.value;
    area.replaceChildren(h('p', { class: 'muted' }, 'Calculating…'));
    let res = market.rsi[key];
    if (!res || Date.now() - res.at > 120e3) {
      let syms;
      if (uniSel.value === 'wl') syms = state.watchlist.filter((x) => !isDemo(x) && !x.startsWith('CSV:')).slice(0, 60);
      else {
        try {
          const rows = await MD.getJSON('https://data-api.binance.vision/api/v3/ticker/24hr?type=MINI', 'Binance', true);
          const skip = /^(USDC|FDUSD|TUSD|USDP|DAI|EUR|AEUR|BUSD|USD1|XUSD|PAXG|XAUT|WBTC|WBETH|BFUSD|RLUSD|RWUSD|USDE|PYUSD|USDS|U)USDT$/; // stablecoins, gold, wrapped coins
          syms = rows.filter((r) => /USDT$/.test(r.symbol) && !skip.test(r.symbol) && !MD.isBStock(r.symbol) && +r.lastPrice > 0).sort((a, b) => +b.quoteVolume - +a.quoteVolume).slice(0, 40).map((r) => r.symbol);
        } catch (e) { area.replaceChildren(h('p', { class: 'muted' }, 'Binance is unavailable right now.')); return; }
      }
      const out = [];
      let next = 0;
      await Promise.all(Array.from({ length: 6 }, async () => {
        while (next < syms.length) {
          const s = syms[next++];
          try {
            const bars = await MD.history(s, tf, { limit: 120 });
            const r = IND.fn.rsiOf(bars.map((b) => b.c), 14);
            const v = r[r.length - 1];
            if (isFinite(v)) out.push({ sym: s, rsi: v, chg: (bars[bars.length - 1].c / bars[Math.max(0, bars.length - 25)].c - 1) * 100 });
          } catch (e) { /* skip */ }
        }
      }));
      res = market.rsi[key] = { at: Date.now(), list: out };
    }
    if (tfSel.value + '|' + uniSel.value !== key) return;
    const list = res.list.slice().sort((a, b) => a.sym.localeCompare(b.sym));
    const ob = list.filter((x) => x.rsi >= 70).length, os = list.filter((x) => x.rsi <= 30).length;
    info.textContent = `${list.length} coins · ${ob} overbought (70+) · ${os} oversold (30 or less) · average ${(list.reduce((a, x) => a + x.rsi, 0) / (list.length || 1)).toFixed(1)}`;
    const H = 380, y = (v) => H - (v / 100) * H;
    const kids = [[70, 100, 'ob'], [60, 70, 'ob2'], [30, 40, 'os2'], [0, 30, 'os']].map(([lo, hi, k]) => h('div', { class: 'rsi-band ' + k, style: `top:${y(hi)}px;height:${y(lo) - y(hi)}px` }));
    for (const v of [30, 50, 70]) kids.push(h('div', { class: 'rsi-line', style: `top:${y(v)}px` }, h('span', {}, String(v))));
    list.forEach((x, i) => {
      const left = ((i + 0.5) / list.length) * 100;
      kids.push(h('button', { class: 'rsi-dot ' + (x.rsi >= 70 ? 'hot' : x.rsi <= 30 ? 'cold' : '') + (i % 2 ? ' lab-up' : ''), style: `left:${left}%;top:${y(x.rsi)}px`, title: `${bare(x.sym)}: RSI ${x.rsi.toFixed(1)} · ${x.chg >= 0 ? '+' : ''}${x.chg.toFixed(2)}% over 24 candles. Click to open.`, onclick: () => { closeModal(); openSymbol(x.sym); } },
        h('i', {}), h('span', {}, bare(x.sym).replace(/USDT$|\/.*$/, ''))));
    });
    area.replaceChildren(...kids);
    area.style.height = H + 'px';
  };
  tfSel.addEventListener('change', run);
  uniSel.addEventListener('change', run);
  run();
}
async function marketFng(box) {
  box.append(h('p', { class: 'muted' }, 'Loading…'));
  try { if (!market.fng || Date.now() - market.fng.at > 600e3) market.fng = { at: Date.now(), list: await DV.fearGreed(365) }; } catch (e) { box.replaceChildren(h('p', { class: 'muted' }, 'The Fear & Greed index is unavailable right now.')); return; }
  const L = market.fng.list, now = L[L.length - 1];
  if (!now) { box.replaceChildren(h('p', { class: 'muted' }, 'No data.')); return; }
  const col = (v) => (v < 25 ? '#E5484D' : v < 45 ? '#F08C3C' : v <= 55 ? '#C9B33A' : v <= 75 ? '#7CB342' : '#22AB94');
  const ago = (d) => L[Math.max(0, L.length - 1 - d)];
  const past = [['Yesterday', ago(1)], ['Last week', ago(7)], ['Last month', ago(30)], ['A year ago', L[0]]];
  // the last 90 days (or the year) as a line
  let span = state.fngSpan || 90;
  const W = 640, Hh = 160;
  const chart = h('div', { class: 'fng-chart' });
  const draw = () => {
    const pts = L.slice(-span), n = pts.length;
    const xy = pts.map((p, i) => `${((i / Math.max(1, n - 1)) * W).toFixed(1)},${(Hh - (p.v / 100) * Hh).toFixed(1)}`).join(' ');
    chart.innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" class="fng-svg">${[25, 50, 75].map((v) => `<line x1="0" x2="${W}" y1="${Hh - (v / 100) * Hh}" y2="${Hh - (v / 100) * Hh}" class="fng-grid"/>`).join('')}<polyline points="${xy}" class="fng-line"/></svg>`;
  };
  const spanBtns = h('span', { class: 'mk-views' }, [[30, '30 days'], [90, '90 days'], [365, '1 year']].map(([d, l]) => h('button', { class: 'wl-tab' + (d === span ? ' on' : ''), onclick: (e) => { span = d; state.fngSpan = d; save(); for (const b of spanBtns.children) b.classList.toggle('on', b === e.currentTarget); draw(); } }, l)));
  box.replaceChildren(h('div', { class: 'fng' },
    h('div', { class: 'fng-now' },
      h('div', { class: 'fng-val', style: `color:${col(now.v)}` }, String(now.v)),
      h('div', { class: 'fng-label' }, now.label),
      h('div', { class: 'fng-scale' }, h('i', { style: `left:${now.v}%` })),
      h('div', { class: 'fng-ticks muted' }, h('span', {}, 'Extreme fear'), h('span', {}, 'Neutral'), h('span', {}, 'Extreme greed'))),
    h('div', { class: 'fng-past' }, past.filter((x) => x[1]).map(([l, p]) => h('div', {}, h('span', { class: 'muted' }, l), h('b', { style: `color:${col(p.v)}` }, `${p.v} ${p.label}`))))),
  h('div', { class: 'mk-bar' }, h('b', {}, 'History'), spanBtns), chart,
  h('p', { class: 'muted small' }, 'Crypto Fear & Greed Index by alternative.me, updated daily: volatility, momentum and volume, social media, dominance and trends combined into one number from 0 (extreme fear) to 100 (extreme greed).'));
  draw();
}
