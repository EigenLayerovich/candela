/* Baizak Charts — Symbol search, Interactive Brokers settings and stock/forex data settings.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ---- symbol search
let csvTarget = 'main'; // what an imported CSV becomes: the chart's symbol or a comparison
function openCompareSearch(prefill = '') {
  const slot = active;
  openSymbolSearch(prefill, {
    title: `Compare with ${bare(slot.symbol)}`,
    exclude: [slot.symbol, ...(slot.cfg.compares || []).map((c) => c.symbol)],
    onPick: (s) => slot.addCompare(s),
    csv: 'compare',
  });
}

const POPULAR_STOCKS = ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'TSLA', 'SPY', 'QQQ', 'EUR/USD', 'GBP/USD', 'USD/JPY'].map((x) => 'TD:' + x);

async function openSymbolSearch(prefill = '', opts = {}) {
  const input = h('input', { class: 'search', placeholder: 'Search crypto, stocks, forex and metals: BTC, AAPL, SPY, EUR/USD, gold…', value: prefill, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Search symbols' });
  const list = h('div', { class: 'list' });
  // where to search: everything, one crypto exchange (crypto only), or a kind of market on every source
  const CATS = { STOCKS: 'stock', FOREX: 'forex', METALS: 'metal', COMMOD: 'commodity' };
  const ibServed = !PREVIEW && MD.ibkr && MD.ibkr.served();
  const SOURCES = [['ALL', 'All'], ['STOCKS', 'Stocks'], ['FOREX', 'Forex'], ['METALS', 'Metals'], ['COMMOD', 'Commodities'], ...(ibServed ? [['IB', 'Interactive Brokers']] : []), ['CAP', 'Market cap'], ['BINANCE', 'Binance'], ...Object.values(MD.EXCHANGES).map((ex) => [ex.id, ex.name])];
  let src = SOURCES.some(([k]) => k === state.searchSrc) && !PREVIEW ? state.searchSrc : 'ALL';
  const chips = h('div', { class: 'src-chips', role: 'tablist' }, SOURCES.map(([k, label]) => h('button', {
    class: 'chip' + (k === src ? ' on' : ''), 'data-src': k, role: 'tab', disabled: PREVIEW && k !== 'ALL' ? '' : null,
    onclick: () => {
      src = k; state.searchSrc = k; save(); sel = 0;
      chips.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b.dataset.src === k));
      loadEx(); render(); queueIbSearch(); input.focus();
    },
  }, label)));
  // symbol lists of the other exchanges, loaded when needed
  const exLists = {}, exProblems = {};
  const loadEx = () => {
    if (PREVIEW) return;
    for (const id of Object.keys(MD.EXCHANGES)) {
      if (src !== 'ALL' && src !== id && !CATS[src]) continue;
      if (exLists[id] || exProblems[id] === 'loading') continue;
      exProblems[id] = 'loading';
      MD.exPairs(id).then((l) => { exLists[id] = l; delete exProblems[id]; render(); }, (e) => { exProblems[id] = e.message; render(); });
    }
  };
  const csvBtn = h('button', { class: 'btn', onclick: () => { csvTarget = opts.csv || 'main'; $('#csvInput').click(); } }, 'Import CSV…');
  const keyBtn = h('button', { class: 'btn', onclick: () => openStockSettings() }, state.stocks.key ? 'Stock data…' : 'Add stock data key…');
  const ibBtn = ibServed ? h('button', { class: 'btn', onclick: () => { close(); openIbkrSettings(() => openSymbolSearch(input.value, opts)); } }, 'Interactive Brokers…') : null;
  const hint = h('span', { class: 'muted' }, PREVIEW ? 'Preview: simulated data only. Download the app for live crypto, stocks and forex.' : state.stocks.key ? 'Stock, forex and metal perpetuals from the crypto exchanges; exchange stock data from Twelve Data.' : 'Stock, forex and metal perpetuals are free. A free Twelve Data key adds real exchange stock and forex data.');
  if (PREVIEW) keyBtn.hidden = true;
  const title = opts.title || (slots.length > 1 && !state.sync.symbol ? `Symbol search · chart ${slots.indexOf(active) + 1}` : 'Symbol search');
  const { close } = openModal(title, h('div', {}, input, chips, list), { footer: [hint, keyBtn, ibBtn, csvBtn].filter(Boolean) });
  let symbols = [], stockHits = [], stockQ = null, stockTimer = null, sel = 0, items = [];
  // Interactive Brokers: searched on IBKR's servers through IB Gateway
  let ibHits = [], ibQ = null, ibErr = '', ibTimer = null;
  const exclude = (id) => opts.exclude && opts.exclude.includes(id);
  const render = () => {
    const raw = input.value.trim(), q = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    // crypto (Binance) + local data
    const extras = ['DEMO', ...Object.keys(csvData)];
    const extraHits = extras.filter((x) => !q || bare(x).startsWith(q));
    let crypto = q ? [] : extraHits.slice();
    if (symbols.length) {
      const starts = [], incl = [];
      for (const x of symbols) { if (!q) { if (x.endsWith('USDT')) starts.push(x); continue; } if (x.startsWith(q)) starts.push(x); else if (x.includes(q)) incl.push(x); }
      const rank = (x) => (x.endsWith('USDT') ? 0 : x.endsWith('USDC') ? 1 : x.endsWith('BTC') ? 2 : 3);
      starts.sort((x, y) => rank(x) - rank(y) || x.length - y.length || x.localeCompare(y));
      crypto = crypto.concat(starts, q ? extraHits : [], incl).slice(0, q ? 40 : 30);
    } else if (q) {
      crypto = crypto.concat(extraHits);
    }
    crypto = crypto.filter((x) => !MD.isBStock(x) && MD.assetClass(x) === 'crypto'); // bStocks and gold tokens have their own groups
    // Binance bStocks (tokenized stocks: free and live)
    const BPOP = ['NVDA', 'TSLA', 'AAPL', 'SPY', 'QQQ', 'MSFT', 'GOOGL', 'AMZN', 'META', 'COIN'];
    let bpairs = raw ? MD.bStockList().filter((p) => MD.bStockTicker(p).startsWith(q)) : BPOP.map((t) => MD.bStockFor(t)).filter(Boolean);
    if (raw) bpairs.sort((a, b) => (MD.bStockTicker(a) === q ? -1 : MD.bStockTicker(b) === q ? 1 : MD.bStockTicker(a).length - MD.bStockTicker(b).length || a.localeCompare(b)));
    const bRows = bpairs.filter((x) => !exclude(x)).slice(0, raw ? 12 : 10).map((x) => ({ id: x, kind: 'bstock' }));
    // stocks, ETFs, forex (Twelve Data search)
    let stocks;
    if (PREVIEW) stocks = []; // the hosted preview can't reach Twelve Data
    else if (!raw) stocks = POPULAR_STOCKS.map((id) => ({ id, symbol: bare(id), name: null, exchange: MD.isForex(id) ? 'Forex' : '', type: MD.isForex(id) ? 'Forex' : '', us: true }));
    else stocks = stockQ === raw ? stockHits : [];
    const cryptoRows = crypto.filter((x) => !exclude(x)).map((x) => ({ id: x, kind: 'crypto' }));
    const stockRows = stocks.filter((r) => !exclude(r.id)).slice(0, 25).map((r) => ({ id: r.id, kind: 'stock', r }));
    // offline / lists still loading: offer exactly what was typed, as a last resort
    if (q && !symbols.length && !cryptoRows.length && !stockRows.length && stockQ === raw && !raw.includes('/') && !exclude(q)) cryptoRows.push({ id: q, kind: 'crypto' });
    const up = raw.toUpperCase();
    // "ETH" or "SOL" mean the coin (there is an ETHUSDT pair), even though ETH and SOL are also US tickers;
    // "AAPL" or "COIN" mean the stock
    const isCoin = cryptoRows.some((x) => x.id === q || x.id === q + 'USDT' || x.id === q + 'USDC');
    const exactB = bRows.some((x) => MD.bStockTicker(x.id) === q);
    let stocksFirst = !isCoin && (exactB || (stockRows.length && (stockRows.some((x) => x.r.symbol === up) || !cryptoRows.some((x) => x.id.startsWith(q)))));
    const bGroup = ['Stocks · Binance bStocks (free, live)', bRows];
    const tdOf = (cls) => stockRows.filter((x) => MD.assetClass(x.id) === cls);
    const tdGroup = ['Stocks & ETFs · Twelve Data', tdOf('stock')];
    // stock, forex, metal and commodity markets on the crypto exchanges: perpetuals and tokenized stocks
    const EX_ORDER = ['BINANCEF', 'HYPERLIQUID', 'BITGETF', 'OKXF', 'BYBITF', 'GATEF', 'MEXCF'];
    const exRank = (id) => { const i = EX_ORDER.indexOf(id.split(':')[0]); return i < 0 ? 9 : i; };
    const POP = { stock: ['NVDA', 'TSLA', 'AAPL', 'MSFT', 'AMZN', 'META', 'GOOGL', 'SPY', 'QQQ', 'COIN', 'MSTR', 'HOOD', 'PLTR', 'AMD'], metal: ['XAU', 'GOLD', 'XAG', 'SILVER', 'XPT', 'PLATINUM', 'XPD', 'PALLADIUM', 'XCU', 'COPPER', 'XAL', 'ALUMINUM'], forex: [], commodity: [] };
    const catRows = (cls, max) => {
      const all = [];
      for (const ex of Object.values(MD.EXCHANGES)) for (const p of exLists[ex.id] || []) if (p.cls === cls && !exclude(p.id)) all.push({ p, ex });
      const U = raw.toUpperCase(), tick = (p) => p.base.replace(/^[A-Z]+\./, '');
      let hits = all;
      if (q) hits = all.filter(({ p }) => tick(p).startsWith(q) || p.key.startsWith(q) || (p.alt && p.alt.startsWith(q)) || (p.label && p.label.toUpperCase().includes(U)));
      else if (POP[cls].length) { const pop = POP[cls]; hits = all.filter(({ p }) => pop.includes(tick(p))).sort((a, b) => pop.indexOf(tick(a.p)) - pop.indexOf(tick(b.p))); }
      const score = ({ p }) => (q && (tick(p) === q || p.alt === q) ? 0 : 1);
      if (q || !POP[cls].length) hits.sort((a, b) => score(a) - score(b) || (q ? 0 : (a.p.label || tick(a.p)).localeCompare(b.p.label || tick(b.p))) || tick(a.p).length - tick(b.p).length || exRank(a.p.id) - exRank(b.p.id));
      else hits.sort((a, b) => POP[cls].indexOf(tick(a.p)) - POP[cls].indexOf(tick(b.p)) || exRank(a.p.id) - exRank(b.p.id));
      return hits.slice(0, max).map(({ p, ex }) => ({ id: p.id, kind: 'ex', ex, p }));
    };
    const loadingNote = () => (Object.keys(MD.EXCHANGES).some((id) => !exLists[id] && exProblems[id] === 'loading') ? 'Loading the exchanges’ markets…' : null);
    const max = CATS[src] ? 80 : 8;
    const perpGroup = (cls, label) => { const rows = catRows(cls, max); return [label, rows, !rows.length && CATS[src] ? loadingNote() || `Nothing found for "${raw}".` : null]; };
    const POP_TD = { forex: ['EUR/USD', 'GBP/USD', 'USD/JPY', 'AUD/USD', 'USD/CHF', 'USD/CAD'], metal: ['XAU/USD', 'XAG/USD', 'XPT/USD', 'XPD/USD'] };
    const tdCat = (cls, label) => {
      let rows = tdOf(cls);
      if (!raw && POP_TD[cls]) rows = POP_TD[cls].map((x) => ({ id: 'TD:' + x, kind: 'stock', r: { id: 'TD:' + x, symbol: x, name: null, exchange: 'Forex', type: cls === 'metal' ? 'Metal' : 'Forex', us: true } }));
      return [label, rows.filter((x) => !exclude(x.id))];
    };
    // IBKR results of one kind (stock, forex, metal, commodity): first when connected, it is real exchange data
    const ibOn = ibServed && ibk.enabled;
    const ibRowsAll = ibOn && raw && ibQ === raw ? ibHits.filter((r) => !exclude(r.id)).map((r) => ({ id: r.id, kind: 'ib', r })) : [];
    const ibCat = (cls, label) => (ibOn ? [[`${label} · Interactive Brokers`, ibRowsAll.filter((x) => MD.assetClass(x.id) === cls)]] : []);
    const catGroups = {
      stock: () => [...ibCat('stock', 'Stocks, ETFs & index futures'), ...(state.stocks.key ? [tdGroup, bGroup] : [bGroup, tdGroup]), perpGroup('stock', 'Stocks · perpetuals and tokenized stocks on crypto exchanges')],
      forex: () => [...ibCat('forex', 'Forex'), perpGroup('forex', 'Forex · perpetuals on crypto exchanges'), tdCat('forex', 'Forex · Twelve Data')],
      metal: () => [...ibCat('metal', 'Metals'), perpGroup('metal', 'Metals · perpetuals and gold tokens'), tdCat('metal', 'Metals · Twelve Data')],
      commodity: () => [...ibCat('commodity', 'Commodities'), perpGroup('commodity', 'Commodities · perpetuals on crypto exchanges'), tdCat('commodity', 'Commodities · Twelve Data')],
    };
    // with a Twelve Data key the real exchange data comes first; without one, the free bStocks do
    const stockGroups = catGroups.stock();
    if (src === 'ALL' && ibOn) { const g = stockGroups[0]; g[1] = ibRowsAll.filter((x) => MD.assetClass(x.id) === 'stock' || MD.assetClass(x.id) === 'crypto'); }
    // Bybit, KuCoin, Kraken, Coinbase
    const exGroups = [];
    for (const ex of Object.values(MD.EXCHANGES)) {
      if (src !== 'ALL' && src !== ex.id) continue;
      if (src === 'ALL' && !q) continue; // "All" lists other exchanges once you type
      const l = exLists[ex.id];
      const rows = l ? MD.searchPairs(l.filter((p) => !p.cls), raw).filter((p) => !exclude(p.id)).slice(0, src === 'ALL' ? 4 : 60).map((p) => ({ id: p.id, kind: 'ex', ex })) : []; // (crypto only: the rest is under Stocks, Forex, Metals, Commodities)
      const gname = ex.futures ? `Perpetual futures · ${ex.name.replace(/ Futures$/, '')}` : `Crypto · ${ex.name}`;
      if (rows.length) exGroups.push([gname, rows]);
      else if (src === ex.id) exGroups.push([gname, [], exProblems[ex.id] === 'loading' || !l ? (exProblems[ex.id] && exProblems[ex.id] !== 'loading' ? exProblems[ex.id] : `Loading ${ex.name} symbols…`) : `Nothing found on ${ex.name} for "${raw}".`]);
    }
    const binGroup = ['Crypto · Binance', cryptoRows];
    // crypto market cap and dominance (like TradingView's CRYPTOCAP: TOTAL, TOTAL2, OTHERS, BTC.D…)
    const capRows = capHits.filter((r) => !exclude(r.id)).map((r) => ({ id: r.id, kind: 'cap', r }));
    const capGroup = ['Crypto market cap & dominance · top 125 coins', capRows, capRows.length ? null : 'Loading…'];
    let groups;
    if (src === 'BINANCE') groups = [binGroup]; // (bStocks are under Stocks)
    else if (src === 'CAP') groups = [capGroup];
    else if (src === 'IB') {
      const note = !ibk.enabled ? 'ibsetup' : !raw ? 'Type a ticker or a company name: AAPL, Tesla, ES (futures), EUR (forex), XAUUSD…'
        : ibQ !== raw ? 'Searching Interactive Brokers…' : ibErr || (ibRowsAll.length ? null : `Nothing found on Interactive Brokers for "${raw}".`);
      groups = [['Interactive Brokers' + (ibk.accounts ? ` · ${ibk.connected ? 'connected' : 'not connected'}` : ''), ibRowsAll, note]];
    }
    else if (CATS[src]) groups = catGroups[CATS[src]]();
    else if (src !== 'ALL') groups = exGroups;
    else {
      // "All": crypto, then (once you type) the other kinds of market
      const more = q ? [...catGroups.metal(), ...catGroups.forex(), ...catGroups.commodity()].map((g) => [g[0], g[1]]) : [];
      if (ibOn && ibRowsAll.some((x) => x.r.symbol === raw.toUpperCase() && MD.assetClass(x.id) === 'stock')) stocksFirst = true; // AAPL on IBKR
      // an exact name (XAU, GOLD, EURUSD, CL) puts its kind of market first
      const exact = more.filter((g) => g[1].some((r) => r.p && (r.p.base.replace(/^[A-Z]+\./, '') === q || r.p.alt === q || (r.p.label || '').toUpperCase() === raw.toUpperCase())));
      const rest = more.filter((g) => !exact.includes(g));
      groups = exact.length ? [...exact, binGroup, ...exGroups, ...stockGroups, ...rest] : stocksFirst ? [...stockGroups, binGroup, ...exGroups, ...rest] : [binGroup, ...exGroups, ...stockGroups, ...rest];
      // TOTAL, OTHERS, BTC.D, "dominance", "market cap": the indices first
      if (q && capRows.length && (/^(TOTAL|OTHERS)/.test(q) || /\.D$/i.test(raw) || /DOMIN|MARKETCAP|CRYPTOCAP/.test(q))) groups.unshift(capGroup);
      groups = groups.map((g) => [g[0], g[1], src === 'ALL' ? null : g[2]]);
    }
    items = [];
    list.innerHTML = '';
    for (const [label, rows, note] of groups) {
      if (!rows.length && !note) continue;
      list.appendChild(h('div', { class: 'list-group' }, label));
      if (note === 'ibsetup') list.appendChild(h('div', { class: 'muted list-empty' }, 'Chart stocks, ETFs, futures, forex and metals from your Interactive Brokers account, through IB Gateway on this computer. ',
        h('button', { class: 'btn small-btn', onclick: () => { close(); openIbkrSettings(() => openSymbolSearch(input.value, opts)); } }, 'Set up Interactive Brokers…')));
      else if (note) list.appendChild(h('div', { class: 'muted list-empty' }, note));
      for (const row of rows) {
        const i = items.length;
        items.push(row);
        let detail;
        if (row.kind === 'crypto') detail = isDemo(row.id) ? 'Demo feed' : row.id.startsWith('CSV:') ? 'Imported CSV' : 'Crypto · Binance';
        else if (row.kind === 'ex' && row.p && row.p.cls) {
          const kind = { stock: 'Stock', forex: 'Forex', metal: 'Metal', commodity: 'Commodity' }[row.p.cls];
          detail = `${row.p.label ? row.p.label + ' · ' : ''}${row.ex.futures ? `${kind} perpetual` : row.p.cls === 'stock' ? 'Tokenized stock' : `${kind} token`} · ${row.ex.name.replace(/ Futures$/, '')}`;
        } else if (row.kind === 'ex') detail = row.ex.futures ? `Perpetual future · ${row.ex.name}` : `Crypto · ${row.ex.name}`;
        else if (row.kind === 'cap') detail = row.r.desc + ' · calculated like TradingView\'s CRYPTOCAP';
        else if (row.kind === 'ib') {
          const r = row.r, KIND = { STK: 'Stock', IND: 'Index', CASH: 'Forex', CMDTY: 'Commodity', FUT: 'Future', CRYPTO: 'Crypto' };
          detail = [r.name, KIND[r.secType] || r.secType, r.exchange, r.currency].filter(Boolean).join(' · ');
        } else if (row.kind === 'bstock') {
          const t = MD.bStockTicker(row.id), named = stockHits.find((r) => r.us && r.symbol.replace(/[^A-Z0-9]/g, '') === t);
          detail = `${named ? named.name : 'Tokenized ' + t} · bStock · free, live`;
        } else {
          const r = row.r;
          detail = [r.name, r.type === 'Physical Currency' ? 'Forex' : r.type === 'Common Stock' ? null : r.type, r.exchange && r.exchange !== 'Forex' ? r.exchange : null].filter(Boolean).join(' · ') || (r.type || 'Stock');
          if (!r.us) detail += ' · may need a paid plan';
        }
        list.appendChild(h('div', { class: 'list-row' + (i === sel ? ' sel' : ''), onclick: () => pick(row.id) },
          h('b', {}, bare(row.id), row.kind === 'ex' ? h('i', { class: 'ex-tag' }, row.ex.tag) : row.kind === 'ib' ? h('i', { class: 'ex-tag ib' }, 'IB') : row.kind === 'cap' ? h('i', { class: 'ex-tag' }, 'CAP') : null), h('span', { class: 'muted' }, detail,
            row.kind === 'stock' && !state.stocks.key ? h('i', { class: 'needs-key' }, 'needs free key') : null)));
      }
    }
    if (!items.length && raw && !groups.some((g) => g[2])) list.appendChild(h('div', { class: 'muted list-empty' }, stockQ === raw || !raw ? `Nothing found for "${raw}".` : 'Searching…'));
    sel = Math.min(sel, Math.max(0, items.length - 1));
  };
  const pick = (id) => {
    close();
    const go = () => (opts.onPick || openSymbol)(id);
    if (isStock(id) && !state.stocks.key) openStockSettings(go); else go();
  };
  const queueStockSearch = () => {
    clearTimeout(stockTimer);
    const raw = input.value.trim();
    if (!raw || PREVIEW) { stockQ = raw; return; }
    stockTimer = setTimeout(async () => {
      try {
        const r = await MD.searchStocks(raw);
        if (input.value.trim() === raw) { stockHits = r; stockQ = raw; render(); }
      } catch (e) { if (input.value.trim() === raw) { stockHits = []; stockQ = raw; render(); } }
    }, 250);
  };
  // the market cap indices that match what's typed
  let capHits = [], capQ = null;
  const queueCapSearch = () => {
    if (PREVIEW || !MD.capSearch) return;
    const raw = input.value.trim();
    if (capQ === raw) return;
    capQ = raw;
    MD.capSearch(raw).then((r) => { if (input.value.trim() === raw) { capHits = r; render(); } }, () => {});
  };
  const queueIbSearch = () => {
    clearTimeout(ibTimer);
    const raw = input.value.trim();
    if (!ibServed || !ibk.enabled || !raw) { ibQ = raw; return; }
    if (src !== 'ALL' && src !== 'IB' && !CATS[src]) return;
    if (ibQ === raw) return;
    ibTimer = setTimeout(async () => {
      let r = [], err = '';
      try { r = await MD.ibkr.search(raw); } catch (e) { err = e.message; }
      if (input.value.trim() === raw) { ibHits = r; ibErr = err; ibQ = raw; render(); }
    }, 350); // IBKR allows about one search a second
  };
  input.addEventListener('input', () => { sel = 0; render(); queueStockSearch(); queueIbSearch(); queueCapSearch(); });
  queueCapSearch();
  // is Interactive Brokers turned on in the server? (asked each time the search opens)
  if (ibServed) MD.ibkr.status().then((st) => { Object.assign(ibk, st); render(); queueIbSearch(); }, () => {});
  loadEx();
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); render(); e.preventDefault(); list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); render(); e.preventDefault(); list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { const it = items[sel]; if (it) pick(it.id); }
  });
  render();
  queueStockSearch();
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
  try { symbols = await MD.allSymbols(); render(); } catch (e) { /* offline: only demo/csv + typed */ }
}

// ---- Interactive Brokers: IB Gateway on this computer, reached through the Baizak Charts server (read-only)
const ibk = { enabled: false, connected: false, accounts: '', status: 'off', message: '' };
function openIbkrSettings(after) {
  const body = h('div', { class: 'form td-dialog ib-dialog' });
  const footer = [];
  let m, poll = null;
  if (PREVIEW || !MD.ibkr || !MD.ibkr.served()) {
    body.append(h('p', {}, 'Interactive Brokers works in the Baizak Charts desktop app (Windows or Mac), or when Baizak Charts is opened from its server (node server.js) on the computer where IB Gateway runs.'));
    m = openModal('Interactive Brokers', body, { footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: () => m.close() }, 'OK')] });
    return;
  }
  const statusLine = h('p', { class: 'ib-status', role: 'status' }, 'Checking…');
  const showStatus = (st) => {
    Object.assign(ibk, st);
    const txt = !st.available ? 'The IBKR library is missing from the server. Run  npm install --omit=dev  in the folder with server.js and restart the server.'
      : !st.enabled ? 'Off' : st.connected ? `● Connected${st.accounts ? ' · account ' + st.accounts : ''}` : (st.message || 'Connecting…');
    statusLine.className = 'ib-status ' + (st.connected ? 'ok' : st.enabled && st.status === 'error' ? 'bad' : st.enabled ? 'wait' : 'muted');
    statusLine.textContent = txt;
  };
  const on = h('input', { type: 'checkbox', id: 'ibOn' });
  const host = h('input', { type: 'text', id: 'ibHost', value: '127.0.0.1', spellcheck: 'false', autocomplete: 'off' });
  const port = h('input', { type: 'number', id: 'ibPort', value: 4001, min: 1, max: 65535, step: 1 });
  const cid = h('input', { type: 'number', id: 'ibCid', value: 77, min: 0, step: 1 });
  const portHint = h('span', { class: 'muted ib-port-hint' }, 'IB Gateway: live 4001, paper 4002 · TWS: live 7496, paper 7497');
  const result = h('p', { class: 'td-result', role: 'status' });
  body.append(
    h('p', {}, 'Chart stocks, ETFs, index futures, forex and metals with data from your Interactive Brokers account. Baizak Charts only reads prices: it never sees your password and can’t place orders.'),
    statusLine,
    h('label', { class: 'check', for: 'ibOn' }, on, h('span', {}, 'Use Interactive Brokers')),
    h('label', { for: 'ibHost' }, h('span', {}, 'Host'), host),
    h('label', { for: 'ibPort' }, h('span', {}, 'API port'), port),
    portHint,
    h('label', { for: 'ibCid' }, h('span', {}, 'Client ID'), cid),
    h('details', { class: 'td-limits', open: '' }, h('summary', {}, 'Set up IB Gateway (once)'),
      h('ol', { class: 'ib-steps' },
        h('li', {}, 'Install IB Gateway (“stable” version) from interactivebrokers.com, start it and log in with ', h('b', {}, 'IB API'), ' and ', h('b', {}, 'Live Trading'), ' selected.'),
        h('li', {}, 'In IB Gateway: Configure → Settings → API → Settings. Tick ', h('b', {}, 'Read-Only API'), ' and check the socket port is 4001. (IB Gateway’s API is always on. In TWS, also tick ', h('b', {}, 'Enable ActiveX and Socket Clients'), '.)'),
        h('li', {}, 'Keep ', h('b', {}, 'Allow connections from localhost only'), ' ticked (or add 127.0.0.1 to Trusted IPs), so you aren’t asked to accept each connection.'),
        h('li', {}, 'Configure → Settings → Lock and Exit: choose ', h('b', {}, 'Auto restart'), ', so it keeps running after IBKR’s daily restart without logging in again (you log in again once a week).'),
        h('li', {}, 'Tick “Use Interactive Brokers” here and save. Then search for a symbol under the Interactive Brokers tab.'))),
    h('details', { class: 'td-limits' }, h('summary', {}, 'Market data and limits'),
      h('p', { class: 'muted' }, 'Without market data subscriptions IBKR still gives free real-time US stock quotes from Cboe One and IEX, and free forex and metals. Delayed data (15 minutes) is shown where you have no subscription. For full US exchange data, subscribe to “US Securities Snapshot and Futures Value Bundle” in Client Portal (about $10 a month, waived with $30 in monthly commissions). Futures need their exchange’s subscription.'),
      h('p', { class: 'muted' }, 'IBKR limits history requests (about 60 every 10 minutes) and live symbols (usually 100 at once, counting watchlist rows). Baizak Charts queues requests and caches candles, so scrolling far back in a 1-minute chart can take a moment.'),
      h('p', { class: 'muted' }, 'You can be logged in to IBKR in one place at a time. Logging in on your phone or in TWS with the same user logs IB Gateway out (and the charts stop until you log it back in). A second IBKR username for the same account avoids this.')),
    result);
  const reloadIb = () => { for (const sl of slots) if (isIB(sl.symbol) && sl.status !== 'live') sl.load(sl.symbol, sl.tf); };
  const saveIb = async () => {
    const cfg = { enabled: on.checked, host: host.value.trim() || '127.0.0.1', port: Math.round(+port.value) || 4001, clientId: Math.max(0, Math.round(+cid.value) || 0) };
    const st = await MD.ibkr.configure(cfg);
    showStatus(st);
    return st;
  };
  footer.push(
    h('button', { class: 'btn', onclick: async () => {
      result.className = 'td-result muted'; result.textContent = 'Connecting…';
      try {
        await saveIb();
        // wait up to 8 s for IB Gateway to answer
        let st = ibk;
        for (let i = 0; i < 16 && on.checked && !st.connected && st.status !== 'error'; i++) { await new Promise((r) => setTimeout(r, 500)); st = await MD.ibkr.status(); showStatus(st); }
        result.className = 'td-result ' + (st.connected ? 'ok' : 'bad');
        result.textContent = !on.checked ? 'Interactive Brokers is off.' : st.connected ? '✓ Connected to IB Gateway.' : '✗ ' + (st.message || 'No answer from IB Gateway.');
        if (st.connected) reloadIb();
      } catch (e) { result.className = 'td-result bad'; result.textContent = '✗ ' + e.message; }
    } }, 'Save & test'),
    h('span', { class: 'spacer' }),
    h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Close'),
    h('button', { class: 'btn primary', onclick: async () => {
      try {
        const st = await saveIb();
        m.close();
        toast(st.enabled ? 'Interactive Brokers turned on' : 'Interactive Brokers turned off', 'info', 2500);
        setTimeout(reloadIb, 1500);
        if (after && st.enabled) after();
      } catch (e) { result.className = 'td-result bad'; result.textContent = '✗ ' + e.message; }
    } }, 'Save'));
  m = openModal('Interactive Brokers', body, { footer, onClose: () => clearInterval(poll) });
  const close0 = m.close;
  m.close = () => { clearInterval(poll); close0(); };
  MD.ibkr.status().then((st) => {
    on.checked = st.enabled; host.value = st.host; port.value = st.port; cid.value = st.clientId;
    showStatus(st);
    poll = setInterval(() => { if (!statusLine.isConnected) { clearInterval(poll); return; } MD.ibkr.status().then(showStatus, () => {}); }, 3000);
  }, (e) => {
    statusLine.className = 'ib-status bad';
    statusLine.textContent = e.status === 401 ? 'The Baizak Charts server needs its access token first (Alert server button).' : 'Could not ask the Baizak Charts server: ' + e.message;
  });
}

// ---- stock & forex data settings (Twelve Data key, plan limits, usage)
function openStockSettings(after) {
  const keyInput = h('input', { type: 'password', id: 'tdKey', value: state.stocks.key, placeholder: 'Paste your Twelve Data API key', autocomplete: 'off', spellcheck: 'false' });
  const perMin = h('input', { type: 'number', id: 'tdPerMin', value: state.stocks.perMin, min: 1, step: 1 });
  const perDay = h('input', { type: 'number', id: 'tdPerDay', value: state.stocks.perDay, min: 1, step: 1 });
  const result = h('p', { class: 'td-result', role: 'status' });
  const u = MD.stockUsage();
  const body = h('div', { class: 'form td-dialog' },
    h('p', {}, 'Stocks, ETFs and forex come from Twelve Data. Their free plan needs an API key: sign up (free, about a minute) and copy the key from your dashboard.'),
    h('a', { href: 'https://twelvedata.com/pricing', target: '_blank', rel: 'noopener noreferrer', class: 'td-link' }, 'Get a free Twelve Data key ↗'),
    h('label', { for: 'tdKey' }, h('span', {}, 'API key'), keyInput),
    h('div', { class: 'td-demo' }, h('span', { class: 'muted' }, 'Just trying it out?'),
      h('button', { class: 'btn small-btn', onclick: () => { keyInput.value = 'demo'; result.className = 'td-result muted'; result.textContent = 'The demo key only works for AAPL and EUR/USD.'; } }, 'Use the demo key')),
    h('details', { class: 'td-limits' }, h('summary', {}, 'Plan limits'),
      h('p', { class: 'muted' }, 'Only change these if you have a paid Twelve Data plan. Baizak Charts spreads chart updates across the day to stay within them.'),
      h('label', { for: 'tdPerMin' }, h('span', {}, 'Requests per minute'), perMin),
      h('label', { for: 'tdPerDay' }, h('span', {}, 'Requests per day'), perDay)),
    h('p', { class: 'muted' }, `Used today: ${u.used} of ${u.perDay} requests (resets at midnight UTC). Charts of stocks refresh every minute or two while the market is open, and slower when you have many open.`),
    h('p', { class: 'muted' }, 'Your key is kept in this browser and, when the alert server runs, on the server so it can check stock alerts. Twelve Data’s free plan is meant for personal use.'),
    result);
  const apply = () => {
    state.stocks = { key: keyInput.value.trim(), perMin: Math.max(1, +perMin.value || 8), perDay: Math.max(1, +perDay.value || 800) };
    MD.stockConfig(state.stocks);
    save();
    pushStockKeyToServer();
  };
  const m = openModal('Stocks & forex data', body, {
    footer: [
      h('button', { class: 'btn', onclick: async () => {
        if (!keyInput.value.trim()) { result.className = 'td-result bad'; result.textContent = 'Paste a key first.'; return; }
        MD.stockConfig({ key: keyInput.value.trim() });
        result.className = 'td-result muted';
        result.textContent = 'Checking…';
        try {
          const r = await MD.checkStockKey();
          result.className = 'td-result ok';
          result.textContent = `✓ The key works (plan: ${r.plan}).`;
        } catch (e) {
          result.className = 'td-result bad';
          result.textContent = '✗ ' + (e.code === 401 || e.code === 403 ? 'Twelve Data did not accept this key.' : e.message);
        } finally { MD.stockConfig({ key: state.stocks.key }); }
      } }, 'Check key'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'),
      h('button', { class: 'btn primary', onclick: () => {
        apply();
        m.close();
        toast(state.stocks.key ? 'Stock data key saved' : 'Stock data key removed', 'info', 2000);
        for (const sl of slots) if (isStock(sl.symbol) && ['needskey', 'error', 'limit'].includes(sl.status)) sl.load(sl.symbol, sl.tf);
        startTickers();
        syncMarkerFeeds();
        if (after && state.stocks.key) after();
      } }, 'Save'),
    ],
  });
  keyInput.focus();
}

$('#csvInput').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const { bars, interval, rejected, duplicates } = MD.parseCSV(await f.text());
    const name = 'CSV:' + f.name.replace(/\.[^.]+$/, '').toUpperCase().replace(/[^A-Z0-9._-]/g, '_');
    csvData[name] = { bars, interval };
    closeModal();
    if (rejected.length || duplicates) {
      // say exactly what was left out, so a bad row can't quietly change a backtest
      const list = rejected.slice(0, 8).map((r) => h('li', {}, `Line ${r.line}: ${r.reason}`));
      if (rejected.length > 8) list.push(h('li', { class: 'muted' }, `…and ${rejected.length - 8} more`));
      const m = openModal('CSV imported with skipped rows', h('div', { class: 'form' },
        h('p', {}, `${bars.length} candles imported from ${f.name}.`),
        rejected.length ? h('p', {}, `${rejected.length} row${rejected.length > 1 ? 's were' : ' was'} skipped because a price was missing or didn't fit the candle:`) : '',
        rejected.length ? h('ul', { class: 'small' }, list) : '',
        duplicates ? h('p', {}, `${duplicates} row${duplicates > 1 ? 's' : ''} had the same time as an earlier row; the later row in the file was used.`) : ''),
        { footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: () => m.close() }, 'OK')] });
    } else toast(`Imported ${bars.length} bars from ${f.name}`, 'info');
    if (csvTarget === 'compare') active.addCompare(name); else openSymbol(name);
    csvTarget = 'main';
  } catch (err) { toast('CSV import failed: ' + err.message, 'error', 7000); }
});
