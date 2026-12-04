/* Baizak Charts — crypto market cap indices, calculated the way TradingView builds its CRYPTOCAP symbols:
 * the combined market cap (price × circulating supply) of the top 125 coins, and dominance (a coin's
 * or group's share of that total).
 *
 *   CAP:TOTAL      the top 125          CAP:TOTAL2   without BTC       CAP:TOTAL3   without BTC and ETH
 *   CAP:OTHERS     without the top 10   CAP:TOTALE50 ranks 51–125      CAP:TOTALE100 ranks 101–125
 *   CAP:BTC.D …    dominance: BTC (or ETH, USDT, any member, OTHERS…) ÷ TOTAL × 100
 *   CAP:SOL …      one coin's market cap
 *
 * The members and their circulating supply come from CoinGecko (CoinPaprika if it can't be reached):
 * the biggest coins that trade on an exchange Baizak Charts supports (funds, tokenized securities and
 * stocks are left out). Prices come from those exchanges' candles (Binance first). History uses today's
 * supply, except for the big stablecoins, whose market cap history comes from CoinGecko (their supply
 * changes a lot). Today's members are used for the whole history; TradingView adds and drops coins as
 * they enter or leave the top 125. Works in the browser and in the alert server. */
(function (root) {
  'use strict';
  const MD = root.MarketData;
  const N = 125, TOP_OTHERS = 10, HOUR = 3600e3, DAY = 86400e3;
  const ID_RE = /^CAP:([A-Z0-9]{1,15})(\.D)?$/;
  const GROUPS = {
    TOTAL: (m) => true,
    TOTAL2: (m) => m.sym !== 'BTC',
    TOTAL3: (m) => m.sym !== 'BTC' && m.sym !== 'ETH',
    OTHERS: (m) => m.rank > TOP_OTHERS,
    TOTALE50: (m) => m.rank > 50,
    TOTALE100: (m) => m.rank > 100,
  };
  const NAMES = {
    TOTAL: 'Total crypto market cap (top 125)', TOTAL2: 'Crypto market cap without BTC', TOTAL3: 'Crypto market cap without BTC and ETH',
    OTHERS: 'Crypto market cap without the top 10', TOTALE50: 'Market cap of coins ranked 51–125', TOTALE100: 'Market cap of coins ranked 101–125',
  };
  // not coins: funds, bonds, tokenized loans and stocks (they sit in CoinGecko's ranking, not on exchanges)
  const NOT_COINS = /\b(fund|heloc|securities|treasur|t-bills?|reinsurance|clo|bonds?|money market|financing|tokenized stock|bstocks|government|institutional|yield)\b/i;
  const STABLE = /^(usdt|usdc|dai|usds|usde|usd1|pyusd|rlusd|fdusd|tusd|usdd|gho|frax|usdg|usdf|bfusd|usd0|eurc|u|usat|usx|ousd|sofid|reusd|apxusd)$/;
  const isCap = (sym) => ID_RE.test(sym || '');
  const parse = (sym) => { const m = ID_RE.exec(sym || ''); return m ? { name: m[1], dom: !!m[2] } : null; };
  const store = { get(k) { try { return typeof localStorage !== 'undefined' ? JSON.parse(localStorage.getItem(k) || 'null') : null; } catch (e) { return null; } },
    set(k, v) { try { if (typeof localStorage !== 'undefined') localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full */ } } };
  const mem = {};

  // ---- the members: [{ sym, name, rank, supply, mcap, price, gecko, pair, stable }]
  async function rankedCoins() {
    try {
      const out = [];
      for (const page of [1, 2]) {
        const rows = await MD.getJSON(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${page}`, 'CoinGecko', true);
        for (const r of rows) if (r.market_cap > 0 && r.circulating_supply > 0) out.push({ sym: String(r.symbol).toUpperCase(), name: r.name, supply: +r.circulating_supply, mcap: +r.market_cap, price: +r.current_price, gecko: r.id });
      }
      return out;
    } catch (e) {
      // CoinPaprika: supply = market cap ÷ price
      const rows = await MD.getJSON('https://api.coinpaprika.com/v1/tickers?limit=500', 'CoinPaprika', true);
      return rows.filter((r) => r.quotes && r.quotes.USD && r.quotes.USD.market_cap > 0 && r.quotes.USD.price > 0).sort((a, b) => a.rank - b.rank)
        .map((r) => ({ sym: String(r.symbol).toUpperCase(), name: r.name, supply: r.quotes.USD.market_cap / r.quotes.USD.price, mcap: r.quotes.USD.market_cap, price: r.quotes.USD.price, gecko: null }));
    }
  }
  // where a coin trades: Binance first, then the other exchanges (spot), then Hyperliquid's perpetuals
  const VENUES = ['OKX', 'BYBIT', 'GATE', 'BITGET', 'COINBASE', 'KRAKEN', 'BITFINEX', 'BITSTAMP', 'KUCOIN', 'MEXC', 'HTX', 'HYPERLIQUID'];
  async function pairFinder() {
    const lists = {};
    let binance = null;
    // where each coin trades is remembered for a week (only the ranking and supply change often)
    const saved = mem.pairs || store.get('baizak.capPairs4');
    const known = saved && Date.now() - saved.at < 7 * DAY ? saved.map : {};
    const found = {};
    // a market for the coin whose price agrees with CoinGecko's (two coins can share a ticker: LIT is Lighter
    // on CoinGecko but was Litentry on Binance)
    const near = (px, ref) => !(ref > 0) || (px > 0 && Math.abs(px / ref - 1) < 0.3);
    const find = async (sym, ref) => {
      if (sym in known) return known[sym];
      if (!binance) binance = MD.liveSymbols().catch(() => new Map()); // (not delisted ones; loaded once, shared)
      const live = await binance;
      for (const q of ['USDT', 'USDC', 'FDUSD']) if (live.has(sym + q) && !MD.isBStock(sym + q) && near(live.get(sym + q), ref)) return sym + q;
      for (const v of VENUES) {
        if (!(v in lists)) lists[v] = MD.exPairs(v).catch(() => null);
        const l = await lists[v];
        if (!l) continue;
        const hit = ['USDT', 'USD', 'USDC'].map((q) => l.find((p) => p.base === sym && p.quote === q && !p.cls)).find(Boolean);
        if (!hit) continue;
        let px = null;
        try { px = (await MD.ticker(hit.id)).c; } catch (e) { px = null; }
        if (px === null || near(px, ref)) return hit.id;
      }
      return null;
    };
    const finder = async (sym, ref) => (found[sym] = await find(sym, ref));
    finder.save = () => { mem.pairs = { at: saved && known === saved.map ? saved.at : Date.now(), map: { ...known, ...found } }; store.set('baizak.capPairs4', mem.pairs); };
    return finder;
  }
  let membersP = null;
  function members() {
    const cached = mem.members || store.get('baizak.capMembers4');
    if (cached && Date.now() - cached.at < 6 * HOUR) return Promise.resolve(cached.list);
    if (membersP) return membersP;
    membersP = (async () => {
      const ranked = await rankedCoins(), find = await pairFinder(), list = [], seen = new Set();
      // candidates in order (one per ticker), their markets looked up several at a time
      const cands = [];
      for (const c of ranked) {
        if (seen.has(c.sym) || NOT_COINS.test(c.name) || !/^[A-Z0-9]{1,15}$/.test(c.sym)) continue;
        seen.add(c.sym);
        cands.push(c);
        if (cands.length >= N + 60) break;
      }
      const pairs = await pool(cands, 8, (c) => (c.sym === 'USDT' ? null : find(c.sym, c.price)));
      cands.forEach((c, i) => {
        if (list.length >= N || (!pairs[i] && c.sym !== 'USDT')) return; // not on an exchange we know: TradingView's screener wouldn't have it either
        list.push({ ...c, rank: list.length + 1, pair: pairs[i], stable: STABLE.test(c.sym.toLowerCase()) });
      });
      if (list.length < 20) throw Object.assign(new Error('Could not build the list of coins'), { fatal: true });
      find.save();
      mem.members = { at: Date.now(), list };
      store.set('baizak.capMembers4', mem.members);
      return list;
    })().finally(() => { membersP = null; });
    return membersP;
  }

  // ---- stablecoin market caps over time (CoinGecko, daily), for the biggest few
  async function stableHistory(m) {
    const key = 'baizak.capStable.' + m.gecko, cached = mem[key] || store.get(key);
    if (cached && Date.now() - cached.at < 12 * HOUR) return cached.rows;
    const j = await MD.getJSON(`https://api.coingecko.com/api/v3/coins/${m.gecko}/market_chart?vs_currency=usd&days=365&interval=daily`, 'CoinGecko', true);
    const rows = (j.market_caps || []).filter((r) => r[1] > 0);
    mem[key] = { at: Date.now(), rows };
    store.set(key, mem[key]);
    return rows;
  }
  const interp = (rows, t) => {
    if (!rows || !rows.length) return null;
    if (t <= rows[0][0]) return null; // before the history: use today's supply × price
    let lo = 0, hi = rows.length - 1;
    if (t >= rows[hi][0]) return rows[hi][1];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rows[mid][0] <= t) lo = mid; else hi = mid; }
    const [t0, v0] = rows[lo], [t1, v1] = rows[hi];
    return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  };

  // ---- candles of every member, shared by all the indices on a timeframe
  const barCache = new Map(); // "pair|tf|end" -> { at, p }
  function barsOf(pair, tf, end) {
    const k = `${pair}|${tf}|${end || ''}`, hit = barCache.get(k);
    if (hit && (end || Date.now() - hit.at < 60e3)) return hit.p;
    // saved candles (up to the previous candle) are fine: the live value comes from current prices
    const p = MD.history(pair, tf, { limit: 1000, endTime: end, priority: 'background', staleOk: !end }).catch(() => null);
    barCache.set(k, { at: Date.now(), p });
    if (barCache.size > 3000) barCache.delete(barCache.keys().next().value);
    return p;
  }
  async function pool(items, n, fn) {
    const out = new Array(items.length);
    let i = 0;
    await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
    return out;
  }

  // the parts an index needs: { num: members on top, all: members below (null if not a ratio) }
  function partsOf(sym, list) {
    const s = parse(sym);
    if (!s) throw Object.assign(new Error('Unknown symbol'), { fatal: true });
    let num;
    if (GROUPS[s.name]) num = list.filter(GROUPS[s.name]);
    else {
      const m = list.find((x) => x.sym === s.name);
      if (!m) throw Object.assign(new Error(`${s.name} isn't among the top ${N} coins`), { fatal: true });
      num = [m];
    }
    return { num, den: s.dom ? list : null };
  }

  async function history(sym, tf, opts = {}) {
    const list = await members();
    const { num, den } = partsOf(sym, list);
    const need = den || num;
    const end = opts.endTime ? Math.floor(opts.endTime) : undefined;
    const series = await pool(need, 14, async (m) => (m.pair ? barsOf(m.pair, tf, end) : null));
    const stables = {};
    await Promise.all(need.filter((m) => m.stable && m.gecko && m.mcap > 1e9).slice(0, 6).map(async (m) => { try { stables[m.sym] = await stableHistory(m); } catch (e) { /* today's supply */ } }));
    // the time axis: the member with the most candles (Bitcoin, normally)
    let ref = null;
    need.forEach((m, i) => { const s = series[i]; if (s && s.length && (!ref || s.length > ref.length)) ref = s; });
    if (!ref) throw new Error('No price data from the exchanges right now');
    const times = ref.map((b) => b.t);
    // each member's open/high/low/close in dollars at every time (null before its first candle)
    const cols = need.map((m, i) => {
      const s = series[i];
      const out = new Array(times.length).fill(null);
      if (m.sym === 'USDT' || (!s && m.stable)) {
        for (let k = 0; k < times.length; k++) { const v = interp(stables[m.sym], times[k] + (MD.TF[tf] || HOUR)) || m.mcap; out[k] = [v, v, v, v, 0]; }
        return out;
      }
      if (!s || !s.length) { for (let k = 0; k < times.length; k++) out[k] = [m.mcap, m.mcap, m.mcap, m.mcap, 0]; return out; } // no prices: today's value, flat
      const map = new Map(s.map((b) => [b.t, b]));
      let last = null;
      for (let k = 0; k < times.length; k++) {
        const b = map.get(times[k]);
        if (b) last = b;
        else if (!last) { if (times[k] < s[0].t) continue; } else { const c = last.c; last = { o: c, h: c, l: c, c, v: 0 }; } // a gap: carry the last close
        if (!last) continue;
        let sup = m.supply;
        if (stables[m.sym]) { const mc = interp(stables[m.sym], times[k] + (MD.TF[tf] || HOUR)); if (mc && last.c > 0) sup = mc / last.c; }
        out[k] = [last.o * sup, last.h * sup, last.l * sup, last.c * sup, (last.v || 0) * last.c];
      }
      return out;
    });
    const inNum = new Set(num.map((m) => m.sym));
    const bars = [];
    for (let k = 0; k < times.length; k++) {
      let o = 0, h = 0, l = 0, c = 0, v = 0, O = 0, H = 0, L = 0, C = 0, any = false;
      need.forEach((m, i) => {
        const x = cols[i][k];
        if (!x) return;
        if (inNum.has(m.sym)) { o += x[0]; h += x[1]; l += x[2]; c += x[3]; v += x[4]; any = true; }
        if (den) { O += x[0]; H += x[1]; L += x[2]; C += x[3]; }
      });
      if (!any) continue;
      if (den) {
        if (!(O > 0 && C > 0)) continue;
        // a share: its open and close exactly, the extremes from the parts' highs and lows
        const ro = (o / O) * 100, rc = (c / C) * 100, r1 = (h / H) * 100, r2 = (l / L) * 100;
        bars.push({ t: times[k], o: ro, h: Math.max(ro, rc, r1, r2), l: Math.min(ro, rc, r1, r2), c: rc, v: 0 });
      } else bars.push({ t: times[k], o, h: Math.max(h, o, c), l: Math.min(l, o, c), c, v });
    }
    return opts.limit ? bars.slice(-opts.limit) : bars;
  }

  // ---- the value now and 24 hours ago (watchlist, alerts, live candles)
  async function snapshot(sym) {
    const list = await members();
    const { num, den } = partsOf(sym, list);
    const need = den || num;
    const bin = need.filter((m) => m.pair && !m.pair.includes(':'));
    const px = {};
    try { for (const q of await MD.tickers24(bin.map((m) => m.pair))) px[q.s] = q; } catch (e) { /* each on its own below */ }
    await pool(need.filter((m) => m.pair && !px[m.pair]), 6, async (m) => { try { px[m.pair] = await MD.ticker(m.pair); } catch (e) { /* today's value */ } });
    let c = 0, o = 0, C = 0, O = 0, vq = 0;
    const inNum = new Set(num.map((m) => m.sym));
    for (const m of need) {
      const q = m.pair && px[m.pair];
      const now = q && q.c > 0 ? q.c * m.supply : m.mcap, ago = q && q.o > 0 ? q.o * m.supply : now;
      if (inNum.has(m.sym)) { c += now; o += ago; vq += (q && q.vq) || 0; }
      C += now; O += ago;
    }
    return den ? { c: (c / C) * 100, o: (o / O) * 100 } : { c, o, vq };
  }
  // live candles: the value every 20 seconds
  function stream(sym, tf, onBar, onStatus) {
    let stopped = false, timer = null, bar = null;
    const tick = async () => {
      if (stopped) return;
      try {
        const { c } = await snapshot(sym);
        if (stopped) return;
        const t = MD.bucketOf(Date.now(), tf);
        if (!bar || bar.t !== t) bar = { t, o: bar ? bar.c : c, h: c, l: c, c, v: 0 };
        else { bar.c = c; bar.h = Math.max(bar.h, c); bar.l = Math.min(bar.l, c); }
        onBar({ ...bar });
        onStatus && onStatus('live');
      } catch (e) { onStatus && onStatus('reconnecting'); }
      if (!stopped) timer = setTimeout(tick, 20e3);
    };
    onStatus && onStatus('connecting');
    // start from the last candle the chart has (the history), so the first update continues it
    history(sym, tf, { limit: 2 }).then((b) => { if (b.length) bar = { ...b[b.length - 1] }; }, () => {}).finally(tick);
    return () => { stopped = true; clearTimeout(timer); };
  }

  const TFS = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M'];
  MD.registerSource(isCap, { tfs: () => TFS, history, stream });
  // what the search offers, with a description
  const LIST = [...Object.keys(GROUPS).map((k) => ['CAP:' + k, NAMES[k]]),
    ['CAP:BTC.D', 'Bitcoin dominance (% of TOTAL)'], ['CAP:ETH.D', 'Ethereum dominance'], ['CAP:USDT.D', 'Tether dominance'], ['CAP:USDC.D', 'USDC dominance'],
    ['CAP:OTHERS.D', 'Dominance of all but the top 10'], ['CAP:TOTAL2.D', 'Altcoin dominance (all but BTC)'], ['CAP:TOTAL3.D', 'All but BTC and ETH, dominance'],
    ['CAP:BTC', 'Bitcoin market cap'], ['CAP:ETH', 'Ethereum market cap']];
  async function search(q) {
    const Q = String(q || '').toUpperCase().replace(/^CAP:|^CRYPTOCAP:/, '').trim();
    let out = LIST.filter(([id, d]) => !Q || id.slice(4).startsWith(Q) || d.toUpperCase().includes(Q) || (/DOMIN/.test(Q) && id.endsWith('.D')) || (/MARKET ?CAP|^CAP/.test(Q)));
    // any member's market cap or dominance: "SOL", "SOL.D"
    const coin = /^([A-Z0-9]{1,15})(\.D)?$/.exec(Q);
    if (coin && !GROUPS[coin[1]]) {
      try {
        const m = (await members()).find((x) => x.sym === coin[1]);
        if (m) for (const id of [`CAP:${m.sym}`, `CAP:${m.sym}.D`]) if (!out.some((x) => x[0] === id)) out.push([id, id.endsWith('.D') ? `${m.name} dominance (% of TOTAL)` : `${m.name} market cap`]);
      } catch (e) { /* list not available */ }
    }
    return out.map(([id, desc]) => ({ id, desc }));
  }
  const isDominance = (sym) => /\.D$/.test(sym || '');
  MD.capQuote = snapshot;
  Object.assign(MD, { isCap, capSearch: search, capMembers: members, capIsDominance: isDominance });
  root.CandelaCap = { isCap, members, history, snapshot, search, LIST };
})(typeof window !== 'undefined' ? window : globalThis);
