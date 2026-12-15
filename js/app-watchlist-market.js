/* Baizak Charts — The watchlist, the coin across exchanges, the Market window (screener, matrix, funding, RSI, Fear & Greed) and screener alerts.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ------------------------------------------------------------------ watchlist
let tickStop = null;

// ---- up to three watchlists side by side. Pane 0 is the one in the side panel (state.watchlist / wlIndex /
// state.wl.tab and sort); the others sit to its left, each showing another of your lists with its own tab and
// sorting (state.wlPanes: [{ i, tab, sort, w }]). The code below always works on the "current" pane (WP),
// which is whichever pane you last touched; WL is the current pane's list, list index and tab/sort.
const MAX_WL_PANES = 3;
if (!Array.isArray(state.wlPanes)) state.wlPanes = [];
state.wlPanes = state.wlPanes.filter((c, k, all) => c && Number.isInteger(c.i) && c.i >= 0 && c.i < state.watchlists.length && c.i !== state.wlIndex && all.findIndex((d) => d && d.i === c.i) === k)
  .slice(0, MAX_WL_PANES - 1).map((c) => ({ i: c.i, tab: c.tab === 'flag' ? 'flag' : c.tab === 'up' || c.tab === 'down' ? c.tab : 'all', sort: c.sort || null, w: c.w }));
const PANES = [];
let WP = null;
const WL = {
  get list() { return WP.n ? state.watchlists[WP.cfg.i].list : state.watchlist; },
  set list(v) { if (WP.n) state.watchlists[WP.cfg.i].list = v; else { state.watchlist = v; state.watchlists[state.wlIndex].list = v; } },
  get idx() { return WP.n ? WP.cfg.i : state.wlIndex; },
  get cfg() { return WP.n ? WP.cfg : state.wl; },
};
// every symbol in every list on screen (for live prices)
const shownLists = () => [state.watchlist, ...state.wlPanes.map((c) => state.watchlists[c.i].list)];
const allWlSyms = () => [...new Set(shownLists().flatMap((l) => wlSyms(l)))];
// run fn with pane p as the current pane, then go back
function inPane(p, fn) { const was = WP; WP = p; try { return fn(); } finally { WP = was; } }
function makePane(n, root, list, title, cols) {
  const p = { n, root, list, title, cols, width: 0, get cfg() { return n ? state.wlPanes[n - 1] : state.wl; } };
  // touching a pane makes it the current one (before any of its own handlers run)
  for (const ev of ['pointerdown', 'click', 'contextmenu', 'keydown', 'focusin']) root.addEventListener(ev, () => { WP = p; }, true);
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (!w || w === p.width) return;
    const before = inPane(p, () => wlCols().join());
    p.width = w;
    if (inPane(p, () => wlCols().join()) !== before) renderWatchlist();
  }).observe(list);
  return p;
}
PANES.push(makePane(0, document.querySelector('#side .side-sec.grow'), document.getElementById('watchlist'), document.getElementById('wlTitle'), document.querySelector('#side .wl-cols')));
WP = PANES[0];
// the extra panes: built from state.wlPanes, placed left of the side panel
function buildPanes() {
  for (const p of PANES.splice(1)) p.box.remove();
  const side = document.getElementById('side');
  state.wlPanes.forEach((c, k) => {
    const n = k + 1, dots = '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
    const title = h('button', { class: 'wl-title', title: 'Switch, add, rename or delete watchlists' });
    const more = h('button', { class: 'icon-btn', title: 'Columns, sections, logos, flags, close this pane' });
    more.innerHTML = dots;
    const cols = h('div', { class: 'wl-cols' }), list = h('div', { class: 'scroll wl-list' });
    const root = h('aside', { class: 'side wl-extra' + (state.sideOpen ? '' : ' closed'), 'aria-label': 'Watchlist ' + (n + 1) },
      h('div', { class: 'side-sec grow' },
        h('div', { class: 'side-head' }, title, h('span', { class: 'wl-actions' },
          h('button', { class: 'icon-btn', title: 'Add symbol', onclick: () => addToWatchlist() }, '+'), more)),
        cols, list));
    title.addEventListener('click', (e) => { e.stopPropagation(); showWatchlistMenu(title); });
    more.addEventListener('click', (e) => { e.stopPropagation(); showWlMoreMenu(more); });
    if (c.w) root.style.width = c.w + 'px';
    side.parentNode.insertBefore(root, side);
    const p = makePane(n, root.firstChild, list, title, cols);
    p.box = root;
    PANES.push(p);
    paneResizer(root, () => c.w, (w) => { if (w) c.w = w; else delete c.w; root.style.width = w ? w + 'px' : ''; });
  });
  if (!PANES.includes(WP)) WP = PANES[0];
}
const otherPaneOf = (i) => PANES.find((p) => p !== WP && (p.n ? p.cfg.i : state.wlIndex) === i);
// show list i in the current pane; if another pane shows it, the two panes swap lists
function switchWatchlist(i) {
  const other = otherPaneOf(i), mine = WL.idx;
  if (other) { if (other.n) other.cfg.i = mine; else { state.wlIndex = mine; state.watchlist = state.watchlists[mine].list; } }
  if (WP.n) WP.cfg.i = i; else { state.wlIndex = i; state.watchlist = state.watchlists[i].list; }
  save(); renderWatchlist(); startTickers();
}
function addPane(i) {
  if (state.wlPanes.length >= MAX_WL_PANES - 1) return;
  state.wlPanes.unshift({ i, tab: 'all', sort: null });
  buildPanes(); save(); renderWatchlist(); startTickers();
}
function closePane(p) {
  state.wlPanes.splice(p.n - 1, 1);
  buildPanes(); save(); renderWatchlist(); startTickers();
}
async function newListBeside() {
  const name = await askText('New watchlist', '', 'e.g. "Majors", "Hyperliquid", "Stocks"');
  if (!name) return;
  state.watchlists.push({ name: name.slice(0, 40), list: [] });
  addPane(state.watchlists.length - 1);
  WP = PANES[1];
  toast('New list beside the others: add symbols with its +', 'info', 3000);
}
// delete list k: panes showing it close (the side panel's pane moves to a list that isn't shown)
function deleteList(k) {
  state.watchlists.splice(k, 1);
  state.wlPanes = state.wlPanes.filter((c) => c.i !== k).map((c) => ({ ...c, i: c.i > k ? c.i - 1 : c.i }));
  if (state.wlIndex === k) {
    const shown = new Set(state.wlPanes.map((c) => c.i));
    let j = state.watchlists.findIndex((_, x) => !shown.has(x));
    if (j < 0) { j = state.wlPanes[0].i; state.wlPanes.shift(); }
    state.wlIndex = j;
  } else if (state.wlIndex > k) state.wlIndex--;
  state.watchlist = state.watchlists[state.wlIndex].list;
  buildPanes(); save(); renderWatchlist(); startTickers();
}
function showWatchlistMenu(btn) {
  const menu = $('#ctxMenu'), r = btn.getBoundingClientRect();
  menu.innerHTML = '';
  const item = (label, fn, cls = '') => menu.appendChild(h('button', { class: 'ctx-item ' + cls, onclick: () => { hideMenus(); fn(); } }, label));
  state.watchlists.forEach((w, i) => item((i === WL.idx ? '✓ ' : ' ') + `${w.name} (${wlSyms(w.list).length})` + (otherPaneOf(i) ? ' · beside' : ''), () => switchWatchlist(i)));
  menu.appendChild(h('div', { class: 'ctx-sep' }));
  item('New list…', async () => {
    const name = await askText('New watchlist', '', 'e.g. "Majors", "Hyperliquid", "Stocks"');
    if (!name) return;
    state.watchlists.push({ name: name.slice(0, 40), list: [] });
    switchWatchlist(state.watchlists.length - 1);
    toast('Empty list: add symbols with +', 'info', 2500);
  });
  item('Copy this list…', async () => {
    const name = await askText('Copy watchlist', `${state.watchlists[WL.idx].name} copy`);
    if (!name) return;
    state.watchlists.push({ name: name.slice(0, 40), list: WL.list.slice() });
    switchWatchlist(state.watchlists.length - 1);
  });
  item('Rename…', async () => { const name = await askText('Rename watchlist', state.watchlists[WL.idx].name); if (name) { state.watchlists[WL.idx].name = name.slice(0, 40); save(); renderWatchlist(); } });
  if (state.watchlists.length > 1) item('Delete this list', async () => {
    const k = WL.idx;
    if (!(await askConfirm('Delete watchlist', `Delete "${state.watchlists[k].name}" and its ${wlSyms(state.watchlists[k].list).length} symbols?`, 'Delete'))) return;
    deleteList(k);
  }, 'danger');
  wlBesideItems(menu, item);
  menu.classList.remove('hidden');
  menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = r.bottom + 4 + 'px';
}
// "Side by side": show another list next to this one (up to three), or close this pane
function wlBesideItems(menu, item) {
  if (document.documentElement.classList.contains('phone')) return;
  const free = state.watchlists.map((w, i) => [w, i]).filter(([, i]) => !PANES.some((p) => (p.n ? p.cfg.i : state.wlIndex) === i));
  const room = state.wlPanes.length < MAX_WL_PANES - 1;
  if (!room && !WP.n) return;
  menu.appendChild(h('div', { class: 'ctx-sep' }));
  menu.appendChild(h('div', { class: 'menu-label' }, `Side by side (up to ${MAX_WL_PANES} lists)`));
  if (room) {
    for (const [w, i] of free) item(`Show "${w.name}" beside`, () => addPane(i));
    item('New list beside…', newListBeside);
  }
  if (WP.n) { const p = WP; item('Close this pane (the list is kept)', () => closePane(p)); }
}
// ---- what each row shows: the symbol's logo, the columns you pick, a flag, sections that fold
const WL_COLS = {
  last: { label: 'Last', title: 'Last price', w: 'minmax(0, 1.05fr)' },
  abs: { label: 'Chg', title: '24-hour change', w: 'minmax(0, 0.95fr)' },
  chg: { label: 'Chg%', title: '24-hour change in percent', w: '64px' },
  vol: { label: 'Vol', title: '24h volume in the quote currency (USDT, USD…)', w: '44px' },
};
const WL_FLAGS = { red: '#EF4444', orange: '#F59E0B', yellow: '#EAB308', green: '#22C55E', cyan: '#06B6D4', blue: '#3B82F6', purple: '#A855F7' };
// the columns you picked that fit the panel's width (Vol goes first, then Chg, when it's narrow)
const WL_NEED = { sym: 100, last: 76, abs: 70, chg: 64, vol: 44 };
const wlCols = () => {
  let cols = state.wl.cols.filter((k) => WL_COLS[k]);
  const need = (c) => 24 + WL_NEED.sym + c.reduce((sum, k) => sum + WL_NEED[k] + 6, 0), wlWidth = WP.width;
  for (const drop of ['vol', 'abs']) if (wlWidth && need(cols) > wlWidth && cols.length > 1) cols = cols.filter((k) => k !== drop);
  return cols;
};
// a panel's width: drag its left edge (double-click: back to the default)
function paneResizer(side, get, set) {
  const grip = h('div', { class: 'side-resize', title: 'Drag to resize (double-click: default width)' });
  grip.addEventListener('dblclick', () => { set(null); save(); });
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    grip.classList.add('on');
    const x0 = e.clientX, w0 = side.getBoundingClientRect().width;
    const move = (ev) => set(Math.round(Math.max(240, Math.min(640, w0 + (x0 - ev.clientX)))));
    const up = () => { grip.classList.remove('on'); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); save(); };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  });
  side.appendChild(grip);
}
(() => {
  const apply = () => { if (state.sideW) document.documentElement.style.setProperty('--side-w', state.sideW + 'px'); else document.documentElement.style.removeProperty('--side-w'); };
  apply();
  paneResizer(document.getElementById('side'), () => state.sideW, (w) => { if (w) state.sideW = w; else delete state.sideW; apply(); });
})();
buildPanes();
const secName = (x) => x.slice(3);
const secKey = (x) => WL.idx + ':' + secName(x);
const chgOf = (x) => (quotes[x] ? (quotes[x].c - quotes[x].o) / quotes[x].o : null);
// the list in groups: symbols before the first section, then each section with its symbols
function wlGroups(list = WL.list) {
  const groups = [{ sec: null, items: [] }];
  for (const x of list) { if (isSection(x)) groups.push({ sec: x, items: [] }); else groups[groups.length - 1].items.push(x); }
  return groups;
}
// what the watchlist shows (sections and symbols): All / Gainers / Losers / Flagged, sorted within each section
// by a column (click its header) or in your order; a folded section shows only its header
function wlShown() {
  const W = state.wl, filtered = W.tab !== 'all';
  const S = W.sort || (W.tab === 'up' ? { key: 'chg', dir: -1 } : W.tab === 'down' ? { key: 'chg', dir: 1 } : null);
  const val = (x) => (S.key === 'sym' ? bare(x) : S.key === 'last' ? quotes[x]?.c : S.key === 'vol' ? quotes[x]?.vq : S.key === 'abs' ? (quotes[x] ? quotes[x].c - quotes[x].o : null) : chgOf(x));
  const out = [];
  for (const g of wlGroups()) {
    let items = g.items;
    if (W.tab === 'up') items = items.filter((x) => chgOf(x) > 0);
    if (W.tab === 'down') items = items.filter((x) => chgOf(x) < 0);
    if (W.tab === 'flag') items = items.filter((x) => W.flags[x]);
    if (S) {
      items = items.slice().sort((a, b) => {
        const A = val(a), B = val(b);
        if (A == null || Number.isNaN(A)) return 1;
        if (B == null || Number.isNaN(B)) return -1;
        return (typeof A === 'string' ? A.localeCompare(B) : A - B) * S.dir;
      });
    }
    if (g.sec) {
      if (filtered && !items.length) continue;
      out.push(g.sec);
      if (W.collapsed[secKey(g.sec)] && !filtered) continue;
    }
    out.push(...items);
  }
  return out;
}
function renderWlHead() {
  const title = WP.title;
  title.textContent = state.watchlists[WL.idx].name;
  let tabs = WP.root.querySelector('.wl-tabs');
  const cols = WP.cols;
  if (!tabs) {
    tabs = h('div', { id: WP.n ? null : 'wlTabs', class: 'wl-tabs', role: 'tablist' });
    cols.parentNode.insertBefore(tabs, cols);
  }
  const flagged = wlSyms(WL.list).some((x) => state.wl.flags[x]);
  if (WL.cfg.tab === 'flag' && !flagged) WL.cfg.tab = 'all';
  tabs.innerHTML = '';
  for (const [k, label] of [['all', 'All'], ['up', 'Gainers'], ['down', 'Losers'], ...(flagged ? [['flag', 'Flagged']] : [])]) {
    tabs.appendChild(h('button', { class: 'wl-tab' + (WL.cfg.tab === k ? ' on' : ''), role: 'tab', onclick: () => { WL.cfg.tab = k; save(); renderWatchlist(); } }, label));
  }
  WP.root.style.setProperty('--wl-grid', ['minmax(0, 1.35fr)', ...wlCols().map((k) => WL_COLS[k].w)].join(' '));
  cols.innerHTML = '';
  const S = WL.cfg.sort;
  for (const [k, label, ttl] of [['sym', 'Symbol', 'Sort by name'], ...wlCols().map((c) => [c, WL_COLS[c].label, 'Sort by ' + WL_COLS[c].title.toLowerCase()])]) {
    const on = S && S.key === k;
    cols.appendChild(h('button', { class: 'wl-colbtn' + (on ? ' on' : ''), title: ttl + (on ? ' (click again to reverse, a third time for your order)' : ''), onclick: () => {
      // click: sort (high to low for numbers), again: reverse, a third time: back to your own order
      if (!on) WL.cfg.sort = { key: k, dir: k === 'sym' ? 1 : -1 };
      else if (S.dir === (k === 'sym' ? 1 : -1)) WL.cfg.sort = { key: k, dir: -S.dir };
      else WL.cfg.sort = null;
      save();
      renderWatchlist();
    } }, label, on ? (S.dir > 0 ? ' ▲' : ' ▼') : ''));
  }
}
let wlResortTimer = null;
function wlResortSoon() {
  if (wlResortTimer || PANES.every((p) => p.cfg.tab === 'all' && !p.cfg.sort)) return;
  wlResortTimer = setTimeout(() => {
    wlResortTimer = null;
    if (PANES.some((p) => inPane(p, () => wlShown().join()) !== [...p.list.querySelectorAll('.wl-row')].map((r) => r.dataset.sym).join())) renderWatchlist();
  }, 3000);
}

// ---- symbol logos: coins from CoinGecko's list (fetched once a week), a lettered circle for everything else
let coinLogos = null, coinLogosP = null;
function loadCoinLogos() {
  if (coinLogos || coinLogosP || PREVIEW) return;
  try { const c = JSON.parse(localStorage.getItem('baizak.coinLogos1') || 'null'); if (c && Date.now() - c.at < 7 * 864e5) { coinLogos = c.map; return; } if (c) coinLogos = c.map; } catch (e) { /* none yet */ }
  coinLogosP = MD.getJSON('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1', 'CoinGecko', true).then((rows) => {
    const map = {};
    for (const r of rows) {
      const sym = String(r.symbol || '').toUpperCase(), img = String(r.image || '');
      if (sym && !map[sym] && /^https:\/\/[a-z0-9.-]*coingecko\.com\//.test(img)) map[sym] = img.replace('/large/', '/small/');
    }
    coinLogos = map;
    try { localStorage.setItem('baizak.coinLogos1', JSON.stringify({ at: Date.now(), map })); } catch (e) { /* full */ }
    renderWatchlist();
  }, () => {}).finally(() => { coinLogosP = null; });
}
const hueOf = (s) => { let x = 0; for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) % 360; return x; };
const CAP_ICON = '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="10" fill="#B9821A"/><path d="M5 14.5h10M6 12.5V9.5M9 12.5V6.5M12 12.5V8M15 12.5V5" stroke="#111" stroke-width="1.8" stroke-linecap="round"/></svg>';
function wlIcon(sym) {
  const el = h('span', { class: 'wl-ico', 'aria-hidden': 'true' });
  if (!state.wl.logos) { el.classList.add('off'); return el; }
  let coin = null;
  if (isCap(sym)) {
    const c = sym.slice(4).replace(/\.D$/, '');
    if (/^(TOTAL|OTHERS)/.test(c)) { el.innerHTML = CAP_ICON; return el; }
    coin = c;
  } else if (!isStock(sym) && !isIB(sym) && !MD.isBStock(sym) && !isDemo(sym) && !sym.startsWith('CSV:')) {
    const bq = MD.baseQuote(sym);
    coin = bq && bq.base.replace(/^(\d+|K(?=[A-Z]{3,}$))/, '');
  }
  const letter = () => {
    const name = bare(sym).replace(/^[^A-Z0-9]+/i, '') || '?';
    el.textContent = name[0].toUpperCase();
    const metal = /^XAU/.test(name) ? '#C9A227' : /^XAG/.test(name) ? '#9CA3AF' : null;
    el.style.background = metal || `hsl(${hueOf(name)}, 42%, 40%)`;
  };
  if (coin && coinLogos && coinLogos[coin]) {
    const img = h('img', { src: coinLogos[coin], alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
    img.onerror = () => { img.remove(); letter(); };
    el.appendChild(img);
  } else letter();
  return el;
}

// ---- prices: thousands separators, a true minus sign; the digits that changed light up green or red
const numFmts = {};
const fmtNum = (v, d) => (numFmts[d] || (numFmts[d] = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v);
const MINUS = '−';
const isDom = (sym) => isCap(sym) && /\.D$/.test(sym);
// a watchlist price: market caps as 1.906T, dominance with 2 decimals
const fmtLast = (sym, v) => (isDom(sym) ? v.toFixed(2) : isCap(sym) ? CC.fmtCompact(v) : fmtNum(v, decimalsFor(v)));
const fmtAbs = (sym, q) => {
  const d = q.c - q.o, a = Math.abs(d);
  return (d < 0 ? MINUS : '') + (isDom(sym) ? a.toFixed(2) : isCap(sym) ? CC.fmtCompact(a) : fmtNum(a, decimalsFor(q.c)));
};
const fmtChg = (q) => { const p = ((q.c - q.o) / q.o) * 100; return (p < 0 ? MINUS : '') + Math.abs(p).toFixed(2) + '%'; };
const fmtVol = (v) => (v >= 1e9 ? (v / 1e9).toFixed(v >= 1e10 ? 0 : 1) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(v >= 1e4 ? 0 : 1) + 'K' : v.toFixed(0));
function setLast(el, txt, dir) {
  const old = el.textContent;
  if (!dir || !old || old === txt || old === '—') { if (old !== txt) el.textContent = txt; return; }
  let i = 0;
  while (i < old.length && i < txt.length && old[i] === txt[i]) i++;
  el.textContent = '';
  el.append(txt.slice(0, i), h('span', { class: 'wl-dig ' + (dir > 0 ? 'up' : 'down') }, txt.slice(i)));
}
function wlCell(sym, k, q) {
  if (k === 'last') return h('span', { class: 'wl-last' }, q ? fmtLast(sym, q.c) : '—');
  if (k === 'abs') return h('span', { class: 'wl-abs' }, q ? fmtAbs(sym, q) : '');
  if (k === 'chg') return h('span', { class: 'wl-chg' }, q ? fmtChg(q) : '');
  return h('span', { class: 'wl-vol' }, q && q.vq > 0 ? fmtVol(q.vq) : '');
}
function wlSecRow(sec) {
  const folded = !!state.wl.collapsed[secKey(sec)];
  const row = h('div', { class: 'wl-row wl-sec' + (folded ? ' folded' : ''), 'data-sym': sec, role: 'button', 'aria-expanded': String(!folded),
    title: folded ? 'Show this section' : 'Fold this section',
    onclick: () => { if (Date.now() - wlDragEnd < 250) return; if (folded) delete state.wl.collapsed[secKey(sec)]; else state.wl.collapsed[secKey(sec)] = true; save(); renderWatchlist(); },
    oncontextmenu: (e) => { e.preventDefault(); showWlSecMenu(sec, e); },
    onpointerdown: (e) => wlDragStart(e, row, sec) },
  h('span', { class: 'wl-grip', title: 'Drag to move', 'aria-hidden': 'true' }),
  h('span', { class: 'wl-chev', 'aria-hidden': 'true' }),
  h('span', { class: 'wl-secname' }, secName(sec)),
  folded ? h('span', { class: 'wl-seccount muted' }, String(wlGroups().find((g) => g.sec === sec)?.items.length || 0)) : null);
  return row;
}
function renderWatchlist() {
  if (wlDrag) { wlDrag.rerender = true; return; } // not while a row is being moved
  loadCoinLogos();
  for (const p of PANES) {
    if (p.n) p.box.classList.toggle('closed', !state.sideOpen);
    inPane(p, renderPane);
  }
}
function renderPane() {
  const wl = WP.list;
  renderWlHead();
  wl.innerHTML = '';
  const shown = wlShown(), syms = wlSyms(WL.list);
  if (!shown.some((x) => !isSection(x)) && syms.length && WL.cfg.tab !== 'all') wl.appendChild(h('p', { class: 'muted wl-empty' }, WL.cfg.tab === 'up' ? 'Nothing in your watchlist is up over 24 hours.' : WL.cfg.tab === 'down' ? 'Nothing in your watchlist is down over 24 hours.' : 'Nothing flagged.'));
  for (const sym of shown) {
    if (isSection(sym)) { wl.appendChild(wlSecRow(sym)); continue; }
    const q = quotes[sym], flag = state.wl.flags[sym];
    const row = h('div', { class: 'wl-row' + (active && sym === active.symbol ? ' active' : '') + (flag ? ' flagged' : ''), 'data-sym': sym,
      onclick: () => { if (Date.now() - wlDragEnd > 250) openSymbol(sym); },
      oncontextmenu: (e) => { e.preventDefault(); showWlRowMenu(sym, e); },
      onpointerdown: (e) => wlDragStart(e, row, sym) },
      h('span', { class: 'wl-grip', title: 'Drag to move', 'aria-hidden': 'true' }),
      h('button', { class: 'wl-flag', title: flag ? 'Remove the flag (right-click for colors)' : 'Flag (right-click for colors)', style: flag ? `--flag: ${WL_FLAGS[flag] || flag}` : '',
        onpointerdown: (e) => e.stopPropagation(),
        onclick: (e) => { e.stopPropagation(); setFlag(sym, flag ? null : state.wl.lastFlag || 'red'); } }),
      h('span', { class: 'wl-sym', title: isIB(sym) ? `${bare(sym)} on Interactive Brokers` : isStock(sym) ? `${bare(sym)} (${MD.isForex(sym) ? 'forex' : 'stock'}, Twelve Data)` : MD.isBStock(sym) ? `${bare(sym)}: Binance bStock tracking ${MD.bStockTicker(sym)}` : exOf(sym) ? `${bare(sym)} on ${exOf(sym).name}` : `${sym} on Binance` },
        wlIcon(sym), h('span', { class: 'wl-name' }, bare(sym)), exOf(sym) && !(isCap(sym) && state.wl.logos) ? h('i', { class: 'ex-tag' + (isIB(sym) ? ' ib' : '') }, exOf(sym).tag) : null,
        state.notes[sym] ? h('button', { class: 'wl-note', title: state.notes[sym], 'aria-label': 'Note: ' + state.notes[sym], onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); editNote(sym); } }) : null),
      ...wlCols().map((k) => wlCell(sym, k, q)),
      h('button', { class: 'wl-x', title: 'Remove', onclick: (e) => {
        e.stopPropagation();
        WL.list = WL.list.filter((s) => s !== sym);
        save(); renderWatchlist(); startTickers();
      } }, '✕'));
    if (q) row.classList.add(q.c >= q.o ? 'is-up' : 'is-down');
    wl.appendChild(row);
  }
}
function setFlag(sym, color) {
  if (color) { state.wl.flags[sym] = color; state.wl.lastFlag = color; } else delete state.wl.flags[sym];
  save(); renderWatchlist();
}
// sections: add, rename, remove (its symbols stay, joining the section above)
const cleanSecName = (s) => String(s || '').replace(/["\\\n\r]/g, '').trim().slice(0, 40);
async function addWlSection(before) {
  const name = cleanSecName(await askText('New section', '', 'e.g. "Majors", "US indexes", "Metals"'));
  if (!name) return;
  const marker = '###' + name.toUpperCase();
  if (WL.list.includes(marker)) { toast('There is a section with that name already.', 'warn', 2500); return; }
  const i = before ? WL.list.indexOf(before) : 0;
  WL.list.splice(Math.max(0, i), 0, marker);
  if (WL.cfg.sort || WL.cfg.tab !== 'all') { WL.cfg.tab = 'all'; }
  save(); renderWatchlist();
}
function showWlSecMenu(sec, e) {
  const menu = $('#ctxMenu');
  menu.innerHTML = '';
  const item = (label, fn, cls = '') => menu.appendChild(h('button', { class: 'ctx-item ' + cls, onclick: () => { hideMenus(); fn(); } }, label));
  const key = secKey(sec);
  item('Add symbol to this section…', () => addToWatchlist(sec));
  item(state.wl.collapsed[key] ? 'Show this section' : 'Fold this section', () => { if (state.wl.collapsed[key]) delete state.wl.collapsed[key]; else state.wl.collapsed[key] = true; save(); renderWatchlist(); });
  item('Rename section…', async () => {
    const name = cleanSecName(await askText('Rename section', secName(sec)));
    if (!name) return;
    const marker = '###' + name.toUpperCase(), i = WL.list.indexOf(sec);
    if (i < 0 || (marker !== sec && WL.list.includes(marker))) return;
    WL.list[i] = marker;
    if (state.wl.collapsed[key]) { delete state.wl.collapsed[key]; state.wl.collapsed[secKey(marker)] = true; }
    save(); renderWatchlist();
  });
  item('Add section above…', () => addWlSection(sec));
  menu.appendChild(h('div', { class: 'ctx-sep' }));
  item('Remove section (keeps its symbols)', () => { WL.list = WL.list.filter((x) => x !== sec); delete state.wl.collapsed[key]; save(); renderWatchlist(); }, 'danger');
  placeMenu(menu, e);
}
function placeMenu(menu, e) {
  menu.classList.remove('hidden');
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(e.clientX, window.innerWidth - r.width - 8) + 'px';
  menu.style.top = Math.min(e.clientY, window.innerHeight - r.height - 8) + 'px';
}
// the ⋯ menu: columns, sections, logos, flags
function showWlMoreMenu(btn) {
  const menu = $('#ctxMenu'), r = btn.getBoundingClientRect();
  menu.innerHTML = '';
  const item = (label, fn, cls = '', keep = false) => menu.appendChild(h('button', { class: 'ctx-item ' + cls, onclick: () => { if (!keep) hideMenus(); fn(); } }, label));
  menu.appendChild(h('div', { class: 'menu-label' }, 'Columns'));
  for (const [k, c] of Object.entries(WL_COLS)) {
    const on = state.wl.cols.includes(k);
    const hidden = on && !wlCols().includes(k);
    item((on ? '✓ ' : ' ') + c.title.replace(/^24h volume.*/, 'Volume (24h, in the quote currency)') + (hidden ? ' (widen the panel to see it)' : ''), () => {
      const order = Object.keys(WL_COLS);
      state.wl.cols = on ? state.wl.cols.filter((x) => x !== k) : [...state.wl.cols, k].sort((a, b) => order.indexOf(a) - order.indexOf(b));
      if (on && WL.cfg.sort && WL.cfg.sort.key === k) WL.cfg.sort = null;
      save(); renderWatchlist(); showWlMoreMenu(btn);
    }, '', true);
  }
  menu.appendChild(h('div', { class: 'ctx-sep' }));
  item('Add section…', () => addWlSection(null));
  item('Import a TradingView watchlist (.txt)…', importTvWatchlist);
  item('Export for TradingView (.txt)', exportTvWatchlist);
  item((state.wl.logos ? '✓ ' : ' ') + 'Show symbol logos', () => { state.wl.logos = !state.wl.logos; save(); renderWatchlist(); });
  if (wlSyms(WL.list).some((x) => state.wl.flags[x])) item('Clear all flags in this list', () => { for (const x of wlSyms(WL.list)) delete state.wl.flags[x]; save(); renderWatchlist(); }, 'danger');
  wlBesideItems(menu, (label, fn, cls) => item(label, fn, cls));
  menu.classList.remove('hidden');
  menu.style.left = Math.max(8, Math.min(r.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = r.bottom + 4 + 'px';
}
// ---- TradingView watchlist files: "Export list…" there gives a .txt like
//   ###MAJORS,BINANCE:BTCUSDT,BYBIT:ETHUSDT.P,COINBASE:SOLUSD,CRYPTOCAP:BTC.D,NASDAQ:AAPL
const TV_EX = { BYBIT: 'BYBIT', OKX: 'OKX', BITGET: 'BITGET', KUCOIN: 'KUCOIN', GATEIO: 'GATE', GATE: 'GATE', MEXC: 'MEXC', HTX: 'HTX', HUOBI: 'HTX',
  KRAKEN: 'KRAKEN', COINBASE: 'COINBASE', BITFINEX: 'BITFINEX', BITSTAMP: 'BITSTAMP', HYPERLIQUID: 'HYPERLIQUID' };
const TV_FUT = { BINANCE: 'BINANCEF', BYBIT: 'BYBITF', OKX: 'OKXF', BITGET: 'BITGETF', GATEIO: 'GATEF', MEXC: 'MEXCF', HYPERLIQUID: 'HYPERLIQUID' };
const TV_QUOTES = ['FDUSD', 'USDT', 'USDC', 'BUSD', 'DAI', 'USD', 'EUR', 'GBP', 'TRY', 'JPY', 'BTC', 'ETH', 'BNB'];
function splitPair(p) {
  const q = TV_QUOTES.find((x) => p.endsWith(x) && p.length > x.length);
  return q ? [p.slice(0, -q.length), q] : null;
}
function tvToSymbol(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return null;
  if (s.startsWith('###')) return '###' + s.slice(3).trim().slice(0, 40);
  const [ex, rest] = s.includes(':') ? s.split(':') : ['', s];
  if (!rest) return null;
  if (ex === 'CRYPTOCAP') return 'CAP:' + rest;
  const perp = /\.P$|PERP$/.test(rest), pair = rest.replace(/\.P$|PERP$/, '');
  if (ex === 'BINANCE' && !perp) return pair;
  const exId = perp ? TV_FUT[ex] : TV_EX[ex];
  if (exId) {
    let sp = splitPair(pair);
    if (!sp) return null;
    if (exId === 'KRAKEN' && sp[0] === 'XBT') sp = ['BTC', sp[1]];
    if (exId === 'HYPERLIQUID' && sp[1] === 'USD') sp = [sp[0], 'USDC'];
    return `${exId}:${sp[0]}/${sp[1]}`;
  }
  // forex and metals (FX:EURUSD, OANDA:XAUUSD) and stocks (NASDAQ:AAPL, NYSE:KO, AMEX:SPY)
  if (/^(FX|FX_IDC|OANDA|FOREXCOM|SAXO|PEPPERSTONE|ICMARKETS|FXCM)$/.test(ex) && /^[A-Z]{6}$/.test(pair)) return `TD:${pair.slice(0, 3)}/${pair.slice(3)}`;
  if (/^(NASDAQ|NYSE|AMEX|NYSEARCA|BATS|CBOE|OTC|ARCA)$/.test(ex) && /^[A-Z.]{1,6}$/.test(pair)) return MD.bStockFor(pair) || 'TD:' + pair;
  if (!ex && /^[A-Z0-9]{5,}$/.test(pair)) return pair; // a Binance pair without a prefix
  return null;
}
function symbolToTv(sym) {
  if (isSection(sym)) return sym;
  if (/^CAP:/.test(sym)) return 'CRYPTOCAP:' + sym.slice(4);
  if (MD.isStock(sym)) { const t = MD.parseStock(sym).symbol; return t.includes('/') ? 'FX:' + t.replace('/', '') : t; }
  const m = /^([A-Z]+):([A-Z0-9.]+)\/([A-Z0-9.]+)$/.exec(sym);
  if (m) {
    if (m[1] === 'HYPERLIQUID') return `HYPERLIQUID:${m[2]}${m[3] === 'USDC' ? 'USD' : m[3]}.P`;
    const fut = Object.entries(TV_FUT).find(([, v]) => v === m[1]), spot = Object.entries(TV_EX).find(([, v]) => v === m[1]);
    if (fut) return `${fut[0]}:${m[2]}${m[3]}.P`;
    if (spot) return `${spot[0]}:${m[2]}${m[3]}`;
  }
  return MD.isBStock && MD.isBStock(sym) ? MD.bStockTicker(sym) : 'BINANCE:' + sym;
}
function importTvWatchlist() {
  const inp = h('input', { type: 'file', accept: '.txt,text/plain' });
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    const items = (await f.text()).split(/[,\n\r]+/).map((x) => x.trim()).filter(Boolean);
    const list = [], skipped = [];
    for (const it of items) { const sym = tvToSymbol(it); if (sym && !list.includes(sym)) list.push(sym); else if (!sym) skipped.push(it); }
    if (!list.some((x) => !isSection(x))) { toast('No symbols Baizak Charts knows were found in that file.', 'warn', 5000); return; }
    let name = f.name.replace(/\.txt$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 40) || 'TradingView';
    while (state.watchlists.some((w) => w.name === name)) name += ' (2)';
    state.watchlists.push({ name, list });
    switchWatchlist(state.watchlists.length - 1);
    save(); renderWatchlist(); startTickers();
    const n = list.filter((x) => !isSection(x)).length;
    toast(`Imported "${name}": ${n} symbol${n === 1 ? '' : 's'}${skipped.length ? `. Not found here: ${skipped.slice(0, 6).join(', ')}${skipped.length > 6 ? '…' : ''}` : ''}`, skipped.length ? 'warn' : 'info', skipped.length ? 9000 : 4000);
  });
  inp.click();
}
function exportTvWatchlist() {
  const w = state.watchlists[WL.idx];
  const txt = WL.list.map(symbolToTv).join(',');
  const a = h('a', { download: (w ? w.name : 'watchlist').replace(/[^\w .-]+/g, '') + '.txt', href: 'data:text/plain;charset=utf-8,' + encodeURIComponent(txt) });
  document.body.appendChild(a); a.click(); a.remove();
  toast('Saved. In TradingView: watchlist menu → Import list…', 'info', 4000);
}

// ---- arranging the watchlist: drag a row (on touch screens, by its grip), or right-click → Move to top / bottom
let wlDrag = null, wlDragEnd = 0;
function wlDragStart(e, row, sym) {
  if (e.button !== 0 || e.target.closest('.wl-x')) return;
  const touchGrip = e.pointerType !== 'mouse' && e.target.closest('.wl-grip');
  if (e.pointerType !== 'mouse' && !touchGrip) return; // on a touch screen, a swipe on the row scrolls the list
  const wl = WP.list;
  wlDrag = { row, sym, id: e.pointerId, y0: e.clientY, started: !!touchGrip, rerender: false, scroll: null };
  const begin = () => {
    if (WL.cfg.tab !== 'all') { toast('Switch to "All" to arrange the watchlist.', 'info', 2500); return false; }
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
    if (order.join('|') !== wlShown().join('|') || WL.cfg.sort) {
      if (isSection(d.sym)) {
        // a section moves with all its symbols: to just before the next section header below where it was
        // dropped (or to the end)
        const g = wlGroups().find((x) => x.sec === d.sym), block = [g.sec, ...g.items];
        const rest = WL.list.filter((x) => !block.includes(x));
        const next = order.slice(order.indexOf(d.sym) + 1).find((x) => isSection(x));
        rest.splice(next ? rest.indexOf(next) : rest.length, 0, ...block);
        WL.list = rest;
      } else {
        // a folded section's symbols aren't on screen: they move with their header
        const hidden = Object.fromEntries(wlGroups().filter((g) => g.sec).map((g) => [g.sec, g.items.filter((x) => !order.includes(x))]));
        const full = order.flatMap((x) => (isSection(x) ? [x, ...(hidden[x] || [])] : [x]));
        WL.list = full.concat(WL.list.filter((x) => !full.includes(x)));
      }
      if (WL.cfg.sort) { WL.cfg.sort = null; toast('Sorting turned off: the watchlist keeps your order.', 'info', 3000); }
      save();
    }
    renderWatchlist();
  };
  window.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}
function moveInWatchlist(sym, where) {
  const rest = WL.list.filter((x) => x !== sym);
  WL.list = where === 'top' ? [sym, ...rest] : [...rest, sym];
  if (WL.cfg.sort) WL.cfg.sort = null;
  save(); renderWatchlist();
}
// right-click a symbol: flags, other watchlists, compare, a note, sections, add a symbol, arrange, remove
const MI = {
  flag: '<path d="M6 21V4M6 4h11l-2.5 4L17 12H6"/>',
  list: '<path d="M4 6h11M4 11h11M4 16h7"/><path d="M18 14v6M15 17h6"/>',
  compare: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
  note: '<path d="M5 4h10l4 4v12H5z"/><path d="M8 12h8M8 16h5"/>',
  section: '<path d="M4 6h16M4 12h16M4 18h16" stroke-dasharray="3 2.2"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  open: '<path d="M4 18l5-6 4 3 7-9"/>',
  up: '<path d="M12 19V6M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v13M6 13l6 6 6-6"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
};
const menuIcon = (k) => { const s = h('span', { class: 'ctx-ico', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24">${MI[k]}</svg>`; return s; };
function showWlRowMenu(sym, e) {
  const menu = $('#ctxMenu'), name = bare(sym);
  menu.innerHTML = '';
  const item = (icon, label, fn, { cls = '', keys = '' } = {}) => menu.appendChild(h('button', { class: 'ctx-item with-ico ' + cls, onclick: () => { hideMenus(); fn(); } },
    menuIcon(icon), h('span', { class: 'ctx-label' }, label), keys ? h('span', { class: 'ctx-keys muted' }, keys) : null));
  const sep = () => menu.appendChild(h('div', { class: 'ctx-sep' }));
  const flag = state.wl.flags[sym], i = WL.list.indexOf(sym);
  item('open', 'Open ' + name, () => openSymbol(sym));
  sep();
  item('flag', `${flag ? 'Unflag' : 'Flag'} ${name}`, () => setFlag(sym, flag ? null : state.wl.lastFlag || 'red'), { keys: 'Alt+Enter' });
  menu.appendChild(h('div', { class: 'ctx-flags' }, Object.entries(WL_FLAGS).map(([k, c]) => h('button', { class: 'ctx-flag' + (flag === k ? ' on' : ''), title: `${k[0].toUpperCase() + k.slice(1)} flag`, style: `--flag: ${c}`, onclick: () => { hideMenus(); setFlag(sym, flag === k ? null : k); } }))));
  if (wlSyms(WL.list).some((x) => state.wl.flags[x])) item('flag', 'Unflag all symbols', () => { for (const x of wlSyms(WL.list)) delete state.wl.flags[x]; save(); renderWatchlist(); });
  sep();
  // another watchlist: a submenu with your other lists (✓ where it's in already) and a new list
  const sub = h('div', { class: 'ctx ctx-sub' });
  state.watchlists.forEach((w, k) => {
    if (k === WL.idx) return;
    const has = w.list.includes(sym);
    sub.appendChild(h('button', { class: 'ctx-item', disabled: has ? '' : null, onclick: () => { hideMenus(); if (!has) { w.list.push(sym); save(); renderWatchlist(); startTickers(); toast(`${name} added to "${w.name}".`, 'info', 2500); } } }, (has ? '✓ ' : ' ') + w.name));
  });
  sub.appendChild(h('button', { class: 'ctx-item', onclick: async () => {
    hideMenus();
    const nm = await askText('New watchlist', '', 'e.g. "Majors", "Hyperliquid", "Stocks"');
    if (!nm) return;
    state.watchlists[WL.idx].list = WL.list;
    state.watchlists.push({ name: nm.slice(0, 40), list: [sym] });
    save(); toast(`New list "${nm.slice(0, 40)}" with ${name}. Switch lists by clicking the watchlist's name.`, 'info', 3500);
  } }, ' New list…'));
  const subWrap = h('div', { class: 'ctx-subwrap' },
    h('button', { class: 'ctx-item with-ico has-sub', onclick: (ev) => { ev.stopPropagation(); subWrap.classList.toggle('open'); placeSub(); } }, menuIcon('list'), h('span', { class: 'ctx-label' }, `Add ${name} to watchlist`), h('span', { class: 'ctx-arrow', 'aria-hidden': 'true' }, '›')),
    sub);
  const placeSub = () => { const r = menu.getBoundingClientRect(); subWrap.classList.toggle('left', r.right + 220 > window.innerWidth); };
  subWrap.addEventListener('mouseenter', placeSub);
  menu.appendChild(subWrap);
  if (active && active.symbol !== sym && !(active.cfg.compares || []).some((c) => c.symbol === sym)) item('compare', `Add ${name} to compare`, () => { active.addCompare(sym); toast(`${name} added to the chart for comparison.`, 'info', 2500); });
  item('note', state.notes[sym] ? `Edit note for ${name}` : `Add note for ${name}`, () => editNote(sym));
  sep();
  item('section', 'Add section', () => addWlSection(sym));
  item('add', 'Add symbol', () => addToWatchlist(sym));
  sep();
  if (i > 0 || WL.cfg.sort) item('up', 'Move to top', () => moveInWatchlist(sym, 'top'));
  if (i < WL.list.length - 1 || WL.cfg.sort) item('down', 'Move to bottom', () => moveInWatchlist(sym, 'bottom'));
  item('trash', 'Remove from watchlist', () => { WL.list = WL.list.filter((s) => s !== sym); save(); renderWatchlist(); startTickers(); }, { cls: 'danger' });
  placeMenu(menu, e);
}
// a note on a symbol: shown as a small icon in the watchlist (hover it to read, click to edit)
function editNote(sym) {
  const ta = h('textarea', { class: 'search note-text', rows: 6, maxlength: 2000, placeholder: 'Levels to watch, why you hold it, news to check…' });
  ta.value = state.notes[sym] || '';
  let m;
  const done = (text) => {
    if (text) state.notes[sym] = text.slice(0, 2000); else delete state.notes[sym];
    save(); m.close(); renderWatchlist();
  };
  m = openModal(`Note for ${bare(sym)}`, ta, {
    footer: [state.notes[sym] ? h('button', { class: 'btn ghost danger', onclick: () => done('') }, 'Delete note') : null, h('span', { class: 'spacer' }),
      h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => done(ta.value.trim()) }, 'Save')],
  });
  ta.focus();
  ta.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) done(ta.value.trim()); });
}
function updateQuote(sym, c, o, vq) {
  const prev = quotes[sym];
  quotes[sym] = { c, o, vq: vq > 0 ? vq : prev ? prev.vq : undefined };
  wlResortSoon();
  const q = quotes[sym];
  for (const row of document.querySelectorAll(`.wl-row[data-sym="${sym}"]`)) { // (it can be in more than one pane)
    const cell = (c2) => row.querySelector(c2);
    if (cell('.wl-last')) setLast(cell('.wl-last'), fmtLast(sym, c), prev && prev.c !== c ? (c > prev.c ? 1 : -1) : 0);
    if (cell('.wl-abs')) cell('.wl-abs').textContent = fmtAbs(sym, q);
    if (cell('.wl-chg')) cell('.wl-chg').textContent = fmtChg(q);
    if (cell('.wl-vol') && q.vq > 0) cell('.wl-vol').textContent = fmtVol(q.vq);
    row.classList.toggle('is-up', c >= o);
    row.classList.toggle('is-down', c < o);
  }
}

async function startTickers() {
  if (PREVIEW) return;
  if (tickStop) tickStop();
  tickStop = null;
  const syms = [...new Set([...allWlSyms(), ...priceAlerts().filter((a) => a.active).map((a) => a.symbol), ...paperSyms()])]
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
  const syms = [...new Set([...allWlSyms().filter(exOf), ...alertSyms, ...tradeSyms])];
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
    ({ screener: marketScreener, matrix: marketMatrix, funding: marketFunding, rsi: marketRsi, fng: marketFng, news: marketNews, calendar: marketCalendar })[k](box);
  };
  for (const [k, l] of [['screener', 'Screener'], ['matrix', 'Market matrix'], ['funding', 'Funding rates'], ['rsi', 'RSI heatmap'], ['fng', 'Fear & Greed'], ['news', 'News'], ['calendar', 'Calendar']]) tabs.appendChild(h('button', { class: 'tab', 'data-k': k, onclick: () => show(k) }, l));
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
  ['pattern', 'Candle 1h', null, 'The last full hour\'s candle against the hour before: engulfing, hammer, shooting star or doji'], ['rsi', 'RSI 1h', 'num'], ['buy1h', 'Buys 1h', 'pctplain', 'Share of the last hour\'s volume bought by takers (Binance)'], ['range24', 'Range 24h', 'pctplain'],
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
      if (sk === 'coin' || sk === 'signal' || sk === 'pattern') return (sd ? -1 : 1) * String(x || '').localeCompare(String(y || ''));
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
          if (k === 'pattern') return h('td', { class: /Bullish|Hammer/.test(v || '') ? 'up' : /Bearish|Shooting/.test(v || '') ? 'down' : 'muted' }, v || '–');
          if (k === 'relvol' && v >= 2) return h('td', { class: 'scr-hot' }, fmt(f, v));
          if (k === 'rsi' && v != null) return h('td', { class: v >= 70 ? 'down' : v <= 30 ? 'up' : '' }, fmt(f, v));
          return h('td', { class: cls(f, v) }, fmt(f, v));
        })))));
    info.textContent = D.error ? `${SCR.VENUES[venue].name}: ${D.error}` : `${rows.length} of ${D.rows.length} markets` + (D.running ? ` · hourly numbers ${D.done}/${D.total}…` : ` · updated ${new Date(D.at).toLocaleTimeString(undefined, { hour12: false })}`);
  };
  const load = () => { state.scrVenue = venueSel.value; state.scrTop = +topSel.value; save(); screenData(venueSel.value, () => { if (table.isConnected) render(); }); render(); };
  venueSel.addEventListener('change', load);
  topSel.addEventListener('change', () => { delete scr[venueSel.value]; load(); });
  presetSel.addEventListener('change', () => { state.scrPreset = +presetSel.value; save(); sort = null; render(); renderPins(); });
  find.addEventListener('input', render);
  // pinned screens: one click away, as chips above the table
  const pins = h('div', { class: 'scr-pins' });
  const pinBtn = h('button', { class: 'btn small-btn', onclick: () => {
    const name = SCR.PRESETS[+presetSel.value][0], P = (state.scrPins = state.scrPins || []);
    if (P.includes(name)) P.splice(P.indexOf(name), 1); else P.push(name);
    save(); renderPins();
  } });
  const renderPins = () => {
    const P = (state.scrPins || []).filter((n) => SCR.PRESETS.some((p) => p[0] === n)), cur = SCR.PRESETS[+presetSel.value][0];
    pinBtn.textContent = P.includes(cur) ? '★ Pinned' : '☆ Pin';
    pinBtn.title = P.includes(cur) ? 'Unpin this screen' : 'Pin this screen above the table';
    pins.replaceChildren(...P.map((n) => h('button', { class: 'scr-pin' + (n === cur ? ' on' : ''), onclick: () => { presetSel.value = String(SCR.PRESETS.findIndex((p) => p[0] === n)); presetSel.dispatchEvent(new Event('change')); } }, n)));
    pins.hidden = !P.length;
  };
  renderPins();
  const alertBtn = h('button', { class: 'btn small-btn', title: 'Be told when a coin enters this screen', onclick: () => openScreenAlerts({ venue: venueSel.value, top: +topSel.value, preset: SCR.PRESETS[+presetSel.value][0] }) }, '🔔 Alert on this screen');
  box.append(h('div', { class: 'mk-bar' }, venueSel, presetSel, pinBtn, topSel, find, h('button', { class: 'btn small-btn', title: 'Refresh now', onclick: () => { delete scr[venueSel.value]; load(); } }, '↻'), alertBtn, info),
    pins,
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
      const sig = !!SCR.CHOICES[key.value];
      op.replaceChildren(...(sig ? [h('option', { value: 'is' }, 'is')] : ['>', '>=', '<', '<='].map((o) => h('option', { value: o, selected: o === c.op }, o.replace('>=', '≥').replace('<=', '≤')))));
      val.replaceChildren(...(SCR.CHOICES[key.value] || SCR.SIGNALS).map((x) => h('option', { value: x, selected: x === c.value }, x)));
      val.hidden = !sig; num.hidden = sig;
    };
    key.addEventListener('change', () => { c.key = key.value; sync(); update(); });
    for (const el of [op, val, num]) el.addEventListener('input', update);
    sync();
    const row = h('div', { class: 'scr-cond' }, key, op, num, val, h('button', { class: 'icon-btn', title: 'Remove', onclick: () => { row.remove(); update(); } }, '✕'));
    row.read = () => ({ key: key.value, op: SCR.CHOICES[key.value] ? 'is' : op.value, value: SCR.CHOICES[key.value] ? val.value : num.value });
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
  const mine = [active.symbol, ...allWlSyms()].map((x) => DV.coinOf(x)).filter(Boolean);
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
      if (uniSel.value === 'wl') syms = allWlSyms().filter((x) => !isDemo(x) && !x.startsWith('CSV:')).slice(0, 60);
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
