/* Baizak Charts — The order book, trades and liquidations panel.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ---- Order book and trades (side panel), for exchanges that stream them (Hyperliquid)
state.flow = { open: true, tab: 'book', group: 0, usd: false, big: 50000, ...state.flow };
const flow = { liqs: [], liqKey: null, stopLiq: null, sym: null, hasBook: false, key: null, stopBook: null, stopTrades: null, book: null, trades: [], timer: null, status: '', ex: null, b: null, q: null, mid: null };
const flowSupported = (sym) => !!MD.flowFor(sym);
// price groupings offered for the current price: [sigFigs, mantissa, tick]
function flowGroups(px) {
  if (!(px > 0)) return [[5, null, null]];
  const t5 = Math.pow(10, Math.floor(Math.log10(px)) - 4);
  return [[5, null, t5], [5, 2, t5 * 2], [5, 5, t5 * 5], [4, null, t5 * 10], [3, null, t5 * 100], [2, null, t5 * 1000]];
}
const fmtTick = (t) => (t >= 1 ? (+t.toPrecision(3)).toLocaleString() : String(+t.toPrecision(2)));
function stopFlow() {
  if (flow.stopBook) flow.stopBook();
  if (flow.stopTrades) flow.stopTrades();
  flow.stopBook = flow.stopTrades = null;
  flow.key = null;
}
function updateFlow() {
  const sec = $('#flowSec'), sym = active ? active.symbol : null;
  const hasBook = !!sym && flowSupported(sym), coin = sym && !PREVIEW ? DV.coinOf(sym) : null;
  const ok = !PREVIEW && !!sym && (hasBook || !!coin) && !(active && active.replay);
  sec.classList.toggle('hidden', !ok || !state.flow.open);
  $('#bookBtn').hidden = !ok;
  $('#bookBtn').classList.toggle('active', !!(ok && state.flow.open));
  $('#bookBtn').title = hasBook ? 'Order book, trades and liquidations' : 'Liquidations (Binance, Bybit, OKX)';
  if (flow.sym && flow.sym !== sym) { flow.mid = null; } // another price range: the grouping list starts again
  const run = ok && state.flow.open && !document.hidden;
  flow.hasBook = hasBook;
  // liquidations: one stream per coin
  const liqKey = run && coin ? coin : null;
  if (liqKey !== flow.liqKey) {
    if (flow.stopLiq) flow.stopLiq();
    flow.stopLiq = null;
    flow.liqs = [];
    flow.liqKey = liqKey;
    if (liqKey) flow.stopLiq = DV.liquidations(sym, (list) => {
      const seen = new Set(flow.liqs.map((x) => x.ex + x.t + x.px));
      for (const x of list) if (!seen.has(x.ex + x.t + x.px)) flow.liqs.push(x);
      flow.liqs.sort((x, y) => x.t - y.t);
      if (flow.liqs.length > 500) flow.liqs.splice(0, flow.liqs.length - 500);
      flowSoon();
    });
  }
  const g = flowGroups(flow.mid)[state.flow.group] || [5, null];
  const key = run && hasBook ? `${sym}|${g[0]}|${g[1]}` : null;
  if (key === flow.key) { if (run) { flow.sym = sym; renderFlow(); } return; }
  const sameSym = flow.key && key && flow.key.split('|')[0] === sym;
  stopFlow();
  flow.sym = run ? sym : null;
  if (!run) return;
  if (!key) { flow.book = null; flow.trades = []; flow.mid = null; renderFlow(); return; }
  const src = MD.flowFor(sym);
  flow.key = key; flow.b = src.unit;
  if (!sameSym) { flow.book = null; flow.trades = []; flow.mid = null; }
  flow.status = 'connecting';
  flow.stopBook = src.book({ sigFigs: g[0], mantissa: g[1] }, (bk) => {
    flow.book = bk;
    const mid = bk.bids[0] && bk.asks[0] ? (bk.bids[0][0] + bk.asks[0][0]) / 2 : null;
    // the first book tells the price, so the grouping list can be filled in
    if (mid && !flow.mid) { flow.mid = mid; flowSoon(); return; }
    flow.mid = mid || flow.mid;
    flowSoon();
  }, (st, msg) => { flow.status = msg || st; flowSoon(); });
  if (!sameSym || !flow.stopTrades) {
    flow.stopTrades = src.trades((list) => {
      flow.trades.push(...list);
      if (flow.trades.length > 400) flow.trades.splice(0, flow.trades.length - 400);
      flowSoon();
    });
  }
  renderFlow();
}
function flowSoon() {
  if (flow.timer) return;
  flow.timer = setTimeout(() => { flow.timer = null; renderFlow(); }, 250);
}
function renderFlow() {
  const box = $('#flowBody'), head = $('#flowCtl');
  if (!box || !flow.sym) return;
  const c = active.chart, F = state.flow, fp = (v) => c.fmtPrice(v);
  const tab = flow.hasBook ? F.tab : 'liq';
  const fs = (v, px) => (F.usd ? fmtVol(v * px) : v >= 1000 ? fmtVol(v) : (+v.toPrecision(4)).toString());
  // controls
  head.innerHTML = '';
  for (const [k, l] of [...(flow.hasBook ? [['book', 'Book'], ['dom', 'Ladder'], ['trades', 'Trades']] : []), ['liq', 'Liquidations']]) head.appendChild(h('button', { class: 'wl-tab' + (tab === k ? ' on' : ''), onclick: () => { F.tab = k; save(); renderFlow(); } }, l));
  if ((tab === 'book' || tab === 'dom') && flow.mid) {
    const sel = h('select', { class: 'flow-sel', title: 'Price grouping', onchange: () => { F.group = +sel.value; save(); updateFlow(); } },
      flowGroups(flow.mid).map(([, , t], i) => h('option', { value: i, selected: i === F.group }, fmtTick(t))));
    head.appendChild(sel);
  }
  if (tab === 'trades' || tab === 'liq') {
    const sel = h('select', { class: 'flow-sel', title: tab === 'liq' ? 'Highlight liquidations worth at least' : 'Highlight trades worth at least', onchange: () => { F.big = +sel.value; save(); renderFlow(); } },
      [1000, 10000, 50000, 100000, 500000, 1000000].map((v) => h('option', { value: v, selected: v === F.big }, '≥ $' + fmtVol(v))));
    head.appendChild(sel);
  }
  if (tab === 'dom') {
    // the quantity a click on the ladder buys or sells (paper trading)
    const q = h('input', { class: 'dom-qty', type: 'number', min: 0, step: 'any', value: F.domQty || '', placeholder: 'Qty', title: 'Quantity for one-click paper orders on the ladder' });
    q.addEventListener('change', () => { F.domQty = +q.value > 0 ? +q.value : null; save(); });
    head.appendChild(q);
  }
  if (tab !== 'liq') head.appendChild(h('button', { class: 'wl-tab' + (F.usd ? ' on' : ''), title: 'Sizes in dollars or in the coin', onclick: () => { F.usd = !F.usd; save(); renderFlow(); } }, F.usd ? '$' : flow.b.replace(/^[A-Z]+\./, '')));
  if (tab === 'dom' && flow.ladder && flow.ladder.box === box && box.contains(flow.ladder.list) && updateLadder(fs, fp)) return;
  box.innerHTML = '';
  flow.ladder = null;
  if (tab === 'liq') {
    // forced closes of leveraged positions: longs liquidated are forced sells (red), shorts forced buys (green)
    const now = Date.now(), hour = flow.liqs.filter((x) => now - x.t < 3600e3);
    const lv = hour.filter((x) => x.long).reduce((a, x) => a + x.usd, 0), sv = hour.filter((x) => !x.long).reduce((a, x) => a + x.usd, 0);
    box.append(h('div', { class: 'tr-sum', title: 'Liquidations seen in the last hour (Binance, Bybit, OKX)' },
      h('span', { class: 'down' }, `Longs $${fmtVol(lv)}`), h('span', { class: 'muted' }, 'last hour'), h('span', { class: 'up' }, `Shorts $${fmtVol(sv)}`)),
    h('div', { class: 'ob-cols liq muted' }, h('span', {}, 'Price'), h('span', {}, 'Value'), h('span', {}, ''), h('span', {}, 'Time')));
    if (!flow.liqs.length) box.appendChild(h('p', { class: 'muted flow-msg' }, `Waiting for ${DV.coinOf(flow.sym)} liquidations on Binance, Bybit and OKX. They come in bursts when the price moves fast.`));
    for (const x of flow.liqs.slice(-100).reverse()) {
      box.appendChild(h('div', { class: 'tr-row liq ' + (x.long ? 'sell' : 'buy') + (x.usd >= F.big ? ' big' : ''), title: `${x.long ? 'Long' : 'Short'} liquidated on ${x.ex}: ${+x.qty.toPrecision(4)} at ${fp(x.px)}` },
        h('span', { class: 'ob-px' }, fp(x.px)), h('span', {}, '$' + fmtVol(x.usd)), h('span', { class: 'muted liq-ex' }, { Binance: 'BN', Bybit: 'BY', OKX: 'OK' }[x.ex] || x.ex.slice(0, 2)), h('span', { class: 'muted' }, new Date(x.t).toLocaleTimeString(undefined, { hour12: false }))));
    }
    return;
  }
  if (tab === 'dom') { renderLadder(box, fs, fp); return; }
  if (tab === 'book') {
    const bk = flow.book;
    if (!bk) { box.appendChild(h('p', { class: 'muted flow-msg' }, flow.status === 'error' ? 'The order book is unavailable right now.' : 'Connecting…')); return; }
    const N = 12, asks = bk.asks.slice(0, N), bids = bk.bids.slice(0, N);
    let ca = 0, cb = 0;
    const askRows = asks.map(([px, sz]) => [px, sz, (ca += sz)]), bidRows = bids.map(([px, sz]) => [px, sz, (cb += sz)]);
    const mx = Math.max(ca, cb) || 1;
    const row = (side) => ([px, sz, tot]) => h('div', { class: 'ob-row ' + side, title: `Paper ${side === 'bid' ? 'buy' : 'sell'} limit at ${fp(px)}`, onclick: () => openOrderTicket(active, { side: side === 'bid' ? 'buy' : 'sell', type: 'limit', price: px }) },
      h('i', { class: 'ob-bar', style: `width:${(tot / mx) * 100}%` }), h('span', { class: 'ob-px' }, fp(px)), h('span', {}, fs(sz, px)), h('span', { class: 'muted' }, fs(tot, px)));
    const spread = asks[0] && bids[0] ? asks[0][0] - bids[0][0] : null;
    const bidPct = ca + cb ? (100 * cb) / (ca + cb) : 50;
    box.append(
      h('div', { class: 'ob-cols muted' }, h('span', {}, 'Price'), h('span', {}, 'Size'), h('span', {}, 'Total')),
      ...askRows.reverse().map(row('ask')),
      h('div', { class: 'ob-mid' }, h('b', {}, flow.mid ? fp(flow.mid) : '–'), spread != null ? h('span', { class: 'muted' }, `spread ${fp(spread)} (${((spread / flow.mid) * 100).toFixed(3)}%)`) : null),
      ...bidRows.map(row('bid')),
      h('div', { class: 'ob-imb', title: 'Share of the size on each side, over the levels shown' }, h('i', { class: 'up', style: `width:${bidPct}%` }), h('i', { class: 'down', style: `width:${100 - bidPct}%` })),
      h('div', { class: 'ob-imb-l muted' }, h('span', {}, `Bids ${bidPct.toFixed(0)}%`), h('span', {}, `Asks ${(100 - bidPct).toFixed(0)}%`)));
  } else {
    const now = Date.now(), last = flow.trades.filter((t) => now - t.t < 60e3);
    const bv = last.filter((t) => t.buy).reduce((a, t) => a + t.px * t.sz, 0), sv = last.filter((t) => !t.buy).reduce((a, t) => a + t.px * t.sz, 0);
    box.append(h('div', { class: 'tr-sum', title: 'Trades in the last 60 seconds: bought at the ask vs sold at the bid' },
      h('span', { class: 'up' }, `Buys $${fmtVol(bv)}`), h('span', { class: 'muted' }, 'last min'), h('span', { class: 'down' }, `Sells $${fmtVol(sv)}`)),
    h('div', { class: 'ob-cols muted' }, h('span', {}, 'Price'), h('span', {}, 'Size'), h('span', {}, 'Time')));
    if (!flow.trades.length) box.appendChild(h('p', { class: 'muted flow-msg' }, 'Waiting for trades…'));
    for (const t of flow.trades.slice(-80).reverse()) {
      const usd = t.px * t.sz;
      box.appendChild(h('div', { class: 'tr-row ' + (t.buy ? 'buy' : 'sell') + (usd >= F.big ? ' big' : '') },
        h('span', { class: 'ob-px' }, fp(t.px)), h('span', {}, fs(t.sz, t.px)), h('span', { class: 'muted' }, new Date(t.t).toLocaleTimeString(undefined, { hour12: false }))));
    }
  }
}
document.addEventListener('visibilitychange', () => updateFlow());

// ---- the ladder (DOM): every price level around the price, the book's sizes on both sides, your paper
// orders and position, and one-click paper orders: click Buy or Sell at a price (a limit order below the
// price for buys, above for sells; a stop order on the other side). Click an order's × to cancel it.
// The ladder stays put (so a click lands where you aimed) and recenters when the price nears its edge.
const DOM_N = 14;
function ladderTick() { const F = state.flow, g = flowGroups(flow.mid)[F.group] || flowGroups(flow.mid)[0]; return g[2] || Math.pow(10, Math.floor(Math.log10(flow.mid)) - 4); }
function renderLadder(box, fs, fp) {
  const bk = flow.book;
  if (!bk || !flow.mid) { box.appendChild(h('p', { class: 'muted flow-msg' }, flow.status === 'error' ? 'The order book is unavailable right now.' : 'Connecting…')); return; }
  const tick = ladderTick(), acc = paperAccFor(active), last = paperPrice(acc, active.symbol) ?? flow.mid, center = Math.round(last / tick);
  box.appendChild(h('div', { class: 'dom-cols muted' }, h('span', {}, ''), h('span', {}, 'Bids'), h('span', {}, 'Price'), h('span', {}, 'Asks'), h('span', {}, '')));
  const list = h('div', { class: 'dom-list' }), rows = new Map();
  for (let r = center + DOM_N; r >= center - DOM_N; r--) {
    const px = r * tick;
    const R = {
      el: h('div', { class: 'dom-row' }),
      buy: h('button', { class: 'dom-buy', title: `Paper buy at ${fp(px)}`, onclick: () => ladderOrder('buy', px, fp) }, 'Buy'),
      bid: h('span', { class: 'dom-bid' }), px: h('span', { class: 'dom-px' }, fp(px)), ask: h('span', { class: 'dom-ask' }),
      sell: h('button', { class: 'dom-sell', title: `Paper sell at ${fp(px)}`, onclick: () => ladderOrder('sell', px, fp) }, 'Sell'),
    };
    R.el.append(R.buy, R.bid, R.px, R.ask, R.sell);
    rows.set(r, R);
    list.appendChild(R.el);
  }
  const foot = h('p', { class: 'muted flow-msg' });
  box.append(list, foot);
  flow.ladder = { box, list, rows, tick, center, foot, sym: active.symbol };
  updateLadder(fs, fp);
}
// sizes, the last price, your orders and position, in place; false when the ladder must be rebuilt
function updateLadder(fs, fp) {
  const L = flow.ladder, bk = flow.book;
  if (!bk || !flow.mid || L.sym !== active.symbol) return false;
  const tick = ladderTick();
  if (Math.abs(tick - L.tick) > tick * 1e-9) return false;
  const acc = paperAccFor(active), sym = active.symbol, last = paperPrice(acc, sym) ?? flow.mid, cur = Math.round(last / tick);
  if (Math.abs(cur - L.center) > DOM_N - 3) return false; // near the edge: recenter
  const key = (px) => Math.round(px / tick);
  const bids = new Map(), asks = new Map();
  for (const [px, sz] of bk.bids) bids.set(key(px), (bids.get(key(px)) || 0) + sz);
  for (const [px, sz] of bk.asks) asks.set(key(px), (asks.get(key(px)) || 0) + sz);
  let mx = 1e-12;
  for (const v of bids.values()) mx = Math.max(mx, v);
  for (const v of asks.values()) mx = Math.max(mx, v);
  const orders = acc.orders.filter((o) => o.sym === sym), pos = acc.positions[sym];
  const side = (el, v, px) => { if (el._v === v) return; el._v = v; el.replaceChildren(...(v ? [h('i', { style: `width:${(v / mx) * 100}%` }), fs(v, px)] : [])); };
  const tag = (btn, word, mine) => {
    const sig = mine.map((o) => o.id + ':' + o.qty).join(',');
    if (btn._sig === sig) return;
    btn._sig = sig;
    btn.replaceChildren(...(mine.length ? mine.map((o) => h('span', { class: 'dom-ord ' + o.side, title: `Your paper ${o.side} ${o.type} order (× cancels it)` }, fmtQty(o.qty), h('b', { onclick: (e) => { e.stopPropagation(); paperCancel(acc, o.id); renderFlow(); } }, '×'))) : [word]));
  };
  for (const [r, R] of L.rows) {
    const px = r * tick;
    side(R.bid, bids.get(r) || 0, px);
    side(R.ask, asks.get(r) || 0, px);
    R.el.classList.toggle('last', r === cur);
    R.el.classList.toggle('avg', !!(pos && key(pos.avg) === r));
    const mine = orders.filter((o) => key(o.price) === r);
    tag(R.buy, 'Buy', mine.filter((o) => o.side === 'buy'));
    tag(R.sell, 'Sell', mine.filter((o) => o.side === 'sell'));
  }
  L.foot.textContent = pos ? `Position ${pos.qty > 0 ? 'long' : 'short'} ${fmtQty(Math.abs(pos.qty))} at ${fp(pos.avg)}` : 'Click Buy or Sell at a price for a paper order (set the quantity at the top).';
  return true;
}
function ladderOrder(side, px, fp) {
  const F = state.flow, qty = F.domQty, acc = paperAccFor(active), sym = active.symbol, last = paperPrice(acc, sym) ?? flow.mid;
  if (!(qty > 0)) { toast('Enter a quantity at the top of the ladder first (one-click paper orders).', 'warn', 3500); return; }
  const type = side === 'buy' ? (px < last ? 'limit' : 'stop') : px > last ? 'limit' : 'stop';
  try {
    const res = PT.placeOrder(acc, { sym, side, type, qty, price: px }, last, acc.replay ? replayTime(acc) : Date.now());
    if (res.filled) paperFilled(acc, [res.filled], false);
    else { if (!acc.replay) save(); toast(`Paper ${side} ${type} ${fmtQty(qty)} ${bare(sym)} at ${fp(px)}`, 'info', 1800); paperWatchSyms(); paperRefresh(); }
    renderFlow();
  } catch (e) { toast(e.message, 'error'); }
}

function updateAcross() {
  const sec = $('#acrossSec');
  const bq = active && !PREVIEW ? MD.baseQuote(active.symbol) : null;
  $('#acrossBtn').hidden = !bq;
  $('#acrossBtn').classList.toggle('active', !!bq && !state.acrossHidden && state.sideOpen);
  sec.classList.toggle('hidden', !bq || !!state.acrossHidden);
  sec.classList.toggle('folded', !state.showAcross);
  $('#acrossToggle').setAttribute('aria-expanded', String(!!state.showAcross));
  if (!bq) { clearTimeout(acrossTimer); acrossGen++; acrossKey = null; return; }
  $('#acrossTitle').textContent = `${bq.base} across exchanges`;
  const key = bq.base + '/' + bq.quote;
  if (key === acrossKey) { renderAcross(); return; }
  acrossKey = key; acrossBase = bq.base; acrossRows = [];
  renderAcross();
  const gen = ++acrossGen;
  clearTimeout(acrossTimer);
  MD.samePairs(bq.base, bq.quote).then((rows) => {
    if (gen !== acrossGen) return;
    acrossRows = rows;
    renderAcross();
    refreshAcross(gen);
  });
}
async function refreshAcross(gen) {
  clearTimeout(acrossTimer);
  if (gen !== acrossGen) return;
  if (state.showAcross && !state.acrossHidden && state.sideOpen && !document.hidden) {
    await Promise.all(acrossRows.filter((r) => r.id).map(async (r) => {
      try { const t = await MD.ticker(r.id); r.c = t.c; r.o = t.o; r.err = null; } catch (e) { r.err = e.message; }
    }));
    if (gen !== acrossGen) return;
    renderAcross();
  }
  acrossTimer = setTimeout(() => refreshAcross(gen), 15000);
}
function renderAcross() {
  const box = $('#across');
  box.innerHTML = '';
  if (!acrossRows.length) { box.append(h('div', { class: 'muted list-empty' }, 'Loading prices…')); return; }
  const sym = active.symbol, cur = acrossRows.find((r) => r.id === sym);
  const ref = cur && cur.c != null ? cur.c : lastPx[sym];
  $('#acrossNote').textContent = '';
  box.append(h('div', { class: 'ax-cols' }, h('span', {}, 'Exchange'), h('span', {}, 'Last'), h('span', {}, '24h'), h('span', { title: 'Difference from the price on this chart' }, 'vs chart')));
  for (const r of acrossRows) {
    if (!r.id) {
      const why = r.problem ? (r.problem.geo ? 'blocked in your region' : r.problem.needsServer ? 'needs the desktop app' : 'unavailable') : 'not listed';
      box.append(h('div', { class: 'ax-row na', title: r.problem ? r.problem.message : `${acrossBase} isn't traded on ${r.name}` },
        h('span', { class: 'ax-name' }, r.name), h('span', { class: 'ax-na' }, why)));
      continue;
    }
    const has = r.c != null && isFinite(r.c);
    const chg = has && r.o ? ((r.c - r.o) / r.o) * 100 : null;
    const diff = has && ref && r.id !== sym ? ((r.c - ref) / ref) * 100 : null;
    const pct = (v) => (v == null ? '' : (v >= 0 ? '+' : '') + v.toFixed(Math.abs(v) < 1 ? 2 : 1) + '%');
    box.append(h('div', {
      class: 'ax-row' + (r.id === sym ? ' current' : ''), title: r.err ? r.err : `${acrossBase}/${r.quote} on ${r.name}: click to open`,
      onclick: () => openSymbol(r.id),
    },
    h('span', { class: 'ax-name' }, r.name),
    h('span', { class: 'ax-px' }, has ? r.c.toFixed(decimalsFor(r.c)) : r.err ? '!' : '…'),
    h('span', { class: 'ax-chg ' + (chg == null ? '' : chg >= 0 ? 'up' : 'down') }, pct(chg)),
    h('span', { class: 'ax-diff' }, r.id === sym ? 'this' : pct(diff))));
  }
}

// at: a section ("###Name") to add the symbol to the end of, or a symbol to add it after; otherwise it goes at
// the end of the list
function addToWatchlist(at) {
  const sec = typeof at === 'string' && isSection(at) ? at : null, after = typeof at === 'string' && !sec ? at : null;
  openSymbolSearch('', {
    title: 'Add to watchlist',
    exclude: WL.list,
    onPick: async (s) => {
      if (WL.list.includes(s) || isDemo(s) || s.startsWith('CSV:')) return;
      if (!isStock(s) && !exOf(s)) {
        try {
          const all = await MD.allSymbols();
          if (!all.includes(s)) { toast(`"${s}" is not a Binance symbol`, 'error'); return; }
        } catch (e) { /* offline: accept */ }
      }
      const i = sec ? WL.list.indexOf(sec) : -1, k = after ? WL.list.indexOf(after) : -1;
      if (k >= 0) WL.list.splice(k + 1, 0, s);
      else if (i < 0) WL.list.push(s);
      else {
        let j = i + 1;
        while (j < WL.list.length && !isSection(WL.list[j])) j++;
        WL.list.splice(j, 0, s);
        delete state.wl.collapsed[WL.idx + ':' + sec.slice(3)];
      }
      save(); renderWatchlist(); startTickers();
    },
  });
}

// Stock prices for the watchlist and for stock price alerts that run in this tab: one batched request
// every few minutes while the market is open (background priority, so charts always come first).
let stockQuoteTimer = null, stockQuotesPrimed = false;
async function pollStockQuotes() {
  clearTimeout(stockQuoteTimer);
  stockQuoteTimer = null;
  if (PREVIEW || !state.stocks.key) return;
  const alertSyms = priceAlerts().filter((a) => a.active && isStock(a.symbol) && !servedByServer(a)).map((a) => a.symbol);
  const syms = [...new Set([...allWlSyms().filter(isStock), ...alertSyms, ...paperSyms().filter(isStock)])];
  if (!syms.length) return;
  const want = stockQuotesPrimed ? syms.filter((x) => MD.marketOpen(x)) : syms; // once at start, then only what trades
  if (want.length) {
    try {
      const qs = await MD.stockQuotes(want, 'background');
      stockQuotesPrimed = true;
      for (const q of qs) {
        updateQuote(q.s, q.c, q.o);
        if (!slots.some((x) => x.symbol === q.s && x.mode === 'live')) checkAlerts(q.s, q.c);
      }
    } catch (e) { /* budget or network: try again later */ }
  }
  stockQuoteTimer = setTimeout(pollStockQuotes, alertSyms.length ? 2 * 60e3 : 10 * 60e3);
}
