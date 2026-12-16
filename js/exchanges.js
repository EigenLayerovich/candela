/* Baizak Charts — more crypto exchanges: Bybit, OKX, Bitget, KuCoin, Gate.io, MEXC, HTX, Kraken, Coinbase, Bitfinex and Bitstamp,
 * Hyperliquid (perpetuals and spot), plus Binance and Bybit perpetual futures (Binance spot lives in data.js).
 *
 * Symbols are written EXCHANGE:BASE/QUOTE, e.g. "KRAKEN:BTC/USD", "KUCOIN:ETH/USDT". Every exchange gets
 * the same five operations: symbol list, candle history, live updates, a 24-hour ticker, and the candle
 * intervals it offers. Timeframes an exchange lacks (Coinbase has no 4H, Kraken no 2H…) are built from
 * smaller candles, so every exchange supports every timeframe.
 *
 * Browser access: most exchanges allow web pages to call them (Bitstamp: all but two addresses, see there). KuCoin, MEXC and Bitfinex don't, so they go through
 * the Baizak Charts server (the Windows app and `node server.js` have one); Bybit is tried directly first. */
(function (root) {
  'use strict';
  const MD = root.MarketData;
  const TF = MD.TF;
  const inBrowser = typeof document !== 'undefined';
  let proxyBase = null; // e.g. "/api/proxy" when the page is served by the Baizak Charts server
  // the alert server's access token: the desktop app hands its window a new one each session; with
  // node server.js you enter the key it printed once (kept in this browser)
  const serverToken = () => {
    const d = typeof window !== 'undefined' && window.candelaDesktop && window.candelaDesktop.serverToken;
    if (d) return d;
    try { return localStorage.getItem('candela.serverToken') || ''; } catch (e) { return ''; }
  };

  const err = (msg, extra) => Object.assign(new Error(msg), extra || {});

  // ---------------------------------------------------------------- HTTP with the CORS fallback
  async function readJSON(r, ex) {
    if (r.status === 403 || r.status === 451) {
      throw err(`${ex.name} refused the request (HTTP ${r.status}). ${ex.name} blocks some countries, for example the US.`, { fatal: true, geo: true });
    }
    const j = await r.json().catch(() => null);
    if (!j) throw err(`${ex.name}: HTTP ${r.status}`);
    if (!r.ok && !j.data && !j.result) throw err(`${ex.name}: ${j.message || j.msg || j.error || 'HTTP ' + r.status}`, { fatal: r.status === 400 || r.status === 404 });
    return j;
  }
  // (the token goes in a header, never in the address)
  const viaProxy = (url) => { const t = serverToken(); return fetch(`${proxyBase}?url=${encodeURIComponent(url)}`, t ? { headers: { authorization: 'Bearer ' + t } } : undefined); };

  async function get(ex, url) {
    if (!inBrowser || ex.cors === true) return readJSON(await fetch(url), ex);
    if (ex.cors === false) {
      if (!proxyBase) throw err(`${ex.name} doesn't let web pages load its data directly. Use the Baizak Charts desktop app (Windows or Mac), or open Baizak Charts from node server.js.`, { fatal: true, needsServer: true });
      return readJSON(await viaProxy(url), ex);
    }
    // not sure: try directly, then through the server
    try { return await readJSON(await fetch(url), ex); } catch (e) {
      if (!proxyBase && e instanceof TypeError) throw err(`Couldn't load ${ex.name} data here: it may not allow web pages, or blocks your region. The Baizak Charts Windows app can try through its own connection.`, { needsServer: true });
      if (!proxyBase || (e.fatal && !e.geo)) throw e;
      return readJSON(await viaProxy(url), ex);
    }
  }

  // ---------------------------------------------------------------- reconnecting WebSocket
  // gzip: messages arrive compressed (HTX). answer(m) may return a reply to send at once (HTX's pings).
  const gunzip = (buf) => new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  function socket(url, { onOpen, onMessage, onStatus, ping, gzip, answer }) {
    let ws, closed = false, tries = 0, timer = null, pinger = null;
    const open = () => {
      if (closed) return;
      onStatus && onStatus('connecting');
      try { ws = new WebSocket(url); } catch (e) { return retry(); }
      ws.onopen = () => {
        tries = 0;
        onStatus && onStatus('live');
        onOpen((m) => { try { ws.send(JSON.stringify(m)); } catch (e) { /* closing */ } });
        if (ping) pinger = setInterval(() => { try { ws.send(typeof ping.msg === 'string' ? ping.msg : JSON.stringify(ping.msg)); } catch (e) { /* closing */ } }, ping.every);
      };
      const sock = ws;
      const handle = (txt) => {
        let m;
        try { m = JSON.parse(txt); } catch (e) { return; }
        const reply = answer && answer(m);
        if (reply) { try { sock.send(JSON.stringify(reply)); } catch (e) { /* closing */ } }
        onMessage(m);
      };
      let chain = Promise.resolve(); // decompress in order
      if (gzip) ws.binaryType = 'arraybuffer';
      ws.onmessage = (ev) => {
        if (gzip && typeof ev.data !== 'string') chain = chain.then(() => gunzip(ev.data)).then((txt) => { if (!closed && ws === sock) handle(txt); }, () => {});
        else handle(ev.data);
      };
      ws.onclose = () => { clearInterval(pinger); if (!closed) { onStatus && onStatus('reconnecting'); retry(); } };
      ws.onerror = () => { try { ws.close(); } catch (e) { /* ignore */ } };
    };
    const retry = () => { tries++; timer = setTimeout(open, Math.min(30000, 1000 * 2 ** Math.min(tries, 5))); };
    open();
    return () => {
      closed = true;
      clearTimeout(timer);
      clearInterval(pinger);
      if (!ws) return;
      ws.onclose = null;
      ws.onmessage = null;
      if (ws.readyState === 0) ws.onopen = () => ws.close(); else try { ws.close(); } catch (e) { /* ignore */ }
    };
  }

  // poll the last few candles (KuCoin; also the fallback for others)
  function poller(ex, b, q, tf, onBar, onStatus, every) {
    let stopped = false, timer = null;
    const tick = async () => {
      if (stopped) return;
      try {
        for (const bar of await ex.history(b, q, tf, { limit: 3 })) onBar(bar);
        onStatus && onStatus('live');
      } catch (e) { onStatus && onStatus('reconnecting'); }
      if (!stopped) timer = setTimeout(tick, every);
    };
    onStatus && onStatus('live'); // the chart was just loaded
    timer = setTimeout(tick, every);
    return () => { stopped = true; clearTimeout(timer); };
  }

  // A live WebSocket feed that switches to polling if no candle arrives for 30 seconds (the socket is
  // blocked on this network, or the exchange moved it).
  function liveOrPoll(ex, b, q, tf, onBar, onStatus, openSocket) {
    let last = Date.now(), stopWs = null, stopPoll = null;
    stopWs = openSocket((bar) => { last = Date.now(); onBar(bar); }, (st) => { if (!stopPoll && onStatus) onStatus(st); });
    const watchdog = setInterval(() => {
      if (Date.now() - last < 30000) return;
      clearInterval(watchdog);
      stopWs();
      stopPoll = poller(ex, b, q, tf, onBar, onStatus, 4000);
    }, 5000);
    return () => { clearInterval(watchdog); stopWs(); if (stopPoll) stopPoll(); };
  }

  const sortAsc = (bars) => bars.sort((a, b) => a.t - b.t);
  // fetch `limit` candles ending at `endTime`, `per` at a time, walking backwards
  async function pages({ limit = 1000, endTime } = {}, per, fetchPage) {
    const out = new Map();
    let end = endTime;
    const perPage = (e) => (typeof per === 'function' ? per(e) : per); // may differ for the latest page
    for (let k = 0, max = Math.min(12, Math.ceil(limit / perPage(1)) + 1); out.size < limit && k < max; k++) {
      const n = Math.min(perPage(end), limit - out.size), rows = await fetchPage(n, end);
      let oldest = Infinity;
      for (const r of rows) { if (!endTime || r.t <= endTime) out.set(r.t, r); oldest = Math.min(oldest, r.t); }
      // a short page from the archive means the start of the history (the latest page can be short on some exchanges)
      if (!isFinite(oldest) || (end && rows.length < n - 1)) break;
      end = oldest - 1;
    }
    return sortAsc([...out.values()]).slice(-limit);
  }

  // ---------------------------------------------------------------- Bybit
  // spot and USDT/USDC perpetual futures ("linear") share one API
  function bybit(category) {
    const futures = category === 'linear';
    return {
      id: futures ? 'BYBITF' : 'BYBIT', name: futures ? 'Bybit Futures' : 'Bybit', short: futures ? 'Bybit perp' : 'Bybit',
      tag: futures ? 'BYF' : 'BY', futures, cors: 'unknown', rest: 'https://api.bybit.com',
      tfs: { '1m': '1', '3m': '3', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '2h': '120', '4h': '240', '6h': '360', '12h': '720', '1d': 'D', '1w': 'W', '1M': 'M' },
      symOf: null, // "BTC/USDC" -> "BTCPERP": not every futures symbol is base + quote
      async pairs() {
        const out = [], symOf = {};
        let cursor = '';
        for (let k = 0; k < 5; k++) {
          const j = await get(this, `${this.rest}/v5/market/instruments-info?category=${category}&limit=1000${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`);
          if (j.retCode !== 0) throw err(`${this.name}: ${j.retMsg}`);
          for (const x of j.result.list || []) {
            if (x.status !== 'Trading' || (futures && x.contractType !== 'LinearPerpetual')) continue;
            out.push([x.baseCoin, x.quoteCoin]);
            symOf[`${x.baseCoin}/${x.quoteCoin}`.toUpperCase()] = x.symbol;
          }
          cursor = j.result.nextPageCursor;
          if (!cursor) break;
        }
        this.symOf = symOf;
        return out;
      },
      async symbol(b, q) {
        if (!futures || q === 'USDT') return b + q;
        if (!this.symOf) { try { await pairs(this.id); } catch (e) { /* guess */ } }
        return (this.symOf && this.symOf[`${b}/${q}`]) || b + q;
      },
      history(b, q, tf, opts) {
        return pages(opts, 1000, async (n, end) => {
          let url = `${this.rest}/v5/market/kline?category=${category}&symbol=${await this.symbol(b, q)}&interval=${this.tfs[tf]}&limit=${n}`;
          if (end) url += `&end=${Math.floor(end)}`;
          const j = await get(this, url);
          if (j.retCode !== 0) throw err(`${this.name}: ${j.retMsg}`, { fatal: /symbol|not ?support|invalid/i.test(j.retMsg || '') });
          // [start(ms), open, high, low, close, volume, turnover], newest first
          return (j.result.list || []).map((r) => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }));
        });
      },
      stream(b, q, tf, onBar, onStatus) {
        const open = (bar, status) => {
          let stop = null, stopped = false;
          this.symbol(b, q).then((name) => {
            if (stopped) return;
            const topic = `kline.${this.tfs[tf]}.${name}`;
            stop = socket(`wss://stream.bybit.com/v5/public/${category}`, {
              onOpen: (send) => send({ op: 'subscribe', args: [topic] }),
              onMessage: (m) => { if (m.topic === topic) for (const d of m.data || []) bar({ t: +d.start, o: +d.open, h: +d.high, l: +d.low, c: +d.close, v: +d.volume }); },
              onStatus: status, ping: { every: 20000, msg: { op: 'ping' } },
            });
          });
          return () => { stopped = true; if (stop) stop(); };
        };
        return futures ? liveOrPoll(this, b, q, tf, onBar, onStatus, open) : open(onBar, onStatus);
      },
      async ticker(b, q) {
        const r = (await get(this, `${this.rest}/v5/market/tickers?category=${category}&symbol=${await this.symbol(b, q)}`)).result.list[0];
        const t = { c: +r.lastPrice, o: +r.prevPrice24h, vq: +r.turnover24h };
        if (futures) Object.assign(t, { funding: +r.fundingRate, nextFunding: +r.nextFundingTime, mark: +r.markPrice, index: +r.indexPrice, oiValue: +r.openInterestValue });
        return t;
      },
    };
  }
  const BYBIT = bybit('spot');
  const BYBITF = bybit('linear');

  // ---------------------------------------------------------------- Binance USDⓈ-M perpetual futures
  // (Binance spot lives in data.js.) Same candle format as spot.
  const BINANCEF = {
    id: 'BINANCEF', name: 'Binance Futures', short: 'Binance perp', tag: 'BNF', futures: true, cors: 'unknown', rest: 'https://fapi.binance.com',
    tfs: Object.fromEntries(['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M'].map((x) => [x, x])),
    async pairs() {
      const j = await get(this, `${this.rest}/fapi/v1/exchangeInfo`);
      // perpetuals only (crypto, and the stock / commodity "TradFi" perpetuals)
      const U = { COMMODITY: 'commodity', FX: 'forex' };
      return (j.symbols || []).filter((x) => x.status === 'TRADING' && /PERPETUAL$/.test(x.contractType) && x.symbol === x.baseAsset + x.quoteAsset)
        .map((x) => [x.baseAsset, x.quoteAsset, null, x.underlyingType === 'COIN' || (x.underlyingSubType || []).includes('Crypto') || !x.underlyingType
          ? classify(x.baseAsset, null) : classify(x.baseAsset, U[x.underlyingType] || 'stock')]);
    },
    history(b, q, tf, opts) {
      return pages(opts, 1500, async (n, end) => {
        let url = `${this.rest}/fapi/v1/klines?symbol=${b}${q}&interval=${tf}&limit=${n}`;
        if (end) url += `&endTime=${Math.floor(end)}`;
        const rows = await get(this, url);
        if (!Array.isArray(rows)) throw err(`Binance Futures: ${rows.msg || 'unexpected reply'}`, { fatal: true });
        return rows.map((r) => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5], bv: +r[9] }));
      });
    },
    stream(b, q, tf, onBar, onStatus) {
      return liveOrPoll(this, b, q, tf, onBar, onStatus, (bar, status) => socket(`wss://fstream.binance.com/market/ws/${(b + q).toLowerCase()}@kline_${tf}`, { // market streams moved under /market
        onOpen: () => {},
        onMessage: (m) => { const k = m.k; if (k) bar({ t: k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: +k.v, bv: +k.V }); },
        onStatus: status,
      }));
    },
    async ticker(b, q) {
      const [t, p, oi] = await Promise.all([
        get(this, `${this.rest}/fapi/v1/ticker/24hr?symbol=${b}${q}`),
        get(this, `${this.rest}/fapi/v1/premiumIndex?symbol=${b}${q}`).catch(() => null),
        get(this, `${this.rest}/fapi/v1/openInterest?symbol=${b}${q}`).catch(() => null),
      ]);
      const out = { c: +t.lastPrice, o: +t.openPrice, vq: +t.quoteVolume };
      if (p) Object.assign(out, { funding: +p.lastFundingRate, nextFunding: +p.nextFundingTime, mark: +p.markPrice, index: +p.indexPrice });
      if (p && oi) out.oiValue = +oi.openInterest * +p.markPrice;
      return out;
    },
  };

  // ---------------------------------------------------------------- KuCoin
  const KUCOIN = {
    id: 'KUCOIN', name: 'KuCoin', tag: 'KC', cors: false, rest: 'https://api.kucoin.com',
    tfs: { '1m': '1min', '3m': '3min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '1hour', '2h': '2hour', '4h': '4hour', '6h': '6hour', '12h': '12hour', '1d': '1day', '1w': '1week' },
    ok(j) { if (j.code !== '200000') throw err(`KuCoin: ${j.msg || j.code}`, { fatal: true }); return j.data; },
    async pairs() {
      return this.ok(await get(this, `${this.rest}/api/v2/symbols`)).filter((s) => s.enableTrading).map((s) => [s.baseCurrency, s.quoteCurrency]);
    },
    history(b, q, tf, opts) {
      const iv = TF[tf] / 1000;
      return pages(opts, 1500, async (n, endMs) => {
        const end = endMs ? Math.floor(endMs / 1000) : Math.floor(Date.now() / 1000) + iv;
        const url = `${this.rest}/api/v1/market/candles?type=${this.tfs[tf]}&symbol=${b}-${q}&startAt=${end - n * iv}&endAt=${end}`;
        // [time(s), open, close, high, low, volume, turnover], newest first
        return this.ok(await get(this, url)).map((r) => ({ t: r[0] * 1000, o: +r[1], h: +r[3], l: +r[4], c: +r[2], v: +r[5] }));
      });
    },
    stream(b, q, tf, onBar, onStatus) { return poller(this, b, q, tf, onBar, onStatus, 4000); },
    async ticker(b, q) {
      const d = this.ok(await get(this, `${this.rest}/api/v1/market/stats?symbol=${b}-${q}`));
      return { c: +d.last, o: +d.last / (1 + +d.changeRate), vq: +d.volValue };
    },
  };

  // ---------------------------------------------------------------- Kraken
  // Kraken calls Bitcoin XBT and Dogecoin XDG; Baizak Charts uses BTC and DOGE (Kraken's newer API does too).
  const KR_NAMES = { XBT: 'BTC', XDG: 'DOGE' };
  const KRAKEN = {
    id: 'KRAKEN', name: 'Kraken', tag: 'KR', cors: true, quotes: ['USD', 'USDT', 'USDC', 'EUR'], rest: 'https://api.kraken.com',
    // (Kraken's own weekly candles start on Thursdays; Baizak Charts builds Monday weeks from daily candles)
    tfs: { '1m': 1, '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240, '1d': 1440 },
    historyNote: 'Kraken only provides the latest 720 candles for each timeframe.',
    ok(j) { if (j.error && j.error.length) throw err(`Kraken: ${j.error.join(', ')}`, { fatal: /Unknown asset pair|Invalid/i.test(j.error.join(' ')) }); return j.result; },
    async pairs() {
      const r = this.ok(await get(this, `${this.rest}/0/public/AssetPairs`));
      return Object.values(r).filter((p) => p.wsname && (!p.status || p.status === 'online')).map((p) => p.wsname.split('/').map((x) => KR_NAMES[x] || x));
    },
    async history(b, q, tf, { limit = 1000, endTime } = {}) {
      if (endTime) return []; // no older history on Kraken
      const r = this.ok(await get(this, `${this.rest}/0/public/OHLC?pair=${encodeURIComponent(b + '/' + q)}&interval=${this.tfs[tf]}`));
      const rows = r[Object.keys(r).find((k) => k !== 'last')] || [];
      // [time(s), open, high, low, close, vwap, volume, count]
      return rows.slice(-limit).map((x) => ({ t: x[0] * 1000, o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[6] }));
    },
    stream(b, q, tf, onBar, onStatus) {
      const symbol = `${b}/${q}`, interval = this.tfs[tf];
      return socket('wss://ws.kraken.com/v2', {
        onOpen: (send) => send({ method: 'subscribe', params: { channel: 'ohlc', symbol: [symbol], interval, snapshot: false } }),
        onMessage: (m) => {
          if (m.channel !== 'ohlc') return;
          for (const d of m.data || []) if (d.symbol === symbol) onBar({ t: Date.parse(d.interval_begin), o: d.open, h: d.high, l: d.low, c: d.close, v: d.volume });
        },
        onStatus,
      });
    },
    async ticker(b, q) {
      const r = this.ok(await get(this, `${this.rest}/0/public/Ticker?pair=${encodeURIComponent(b + '/' + q)}`));
      const t = r[Object.keys(r)[0]];
      return { c: +t.c[0], o: +t.o, vq: +t.v[1] * +t.p[1] }; // change since Kraken's daily open (midnight UTC)
    },
  };

  // ---------------------------------------------------------------- Coinbase
  const COINBASE = {
    id: 'COINBASE', name: 'Coinbase', tag: 'CB', cors: true, quotes: ['USD', 'USDC', 'USDT', 'EUR'], rest: 'https://api.exchange.coinbase.com',
    tfs: { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '6h': 21600, '1d': 86400 },
    async pairs() {
      const list = await get(this, `${this.rest}/products`);
      return list.filter((p) => p.status === 'online' && !p.trading_disabled).map((p) => [p.base_currency, p.quote_currency]);
    },
    // 300 candles per request: page backwards until `limit` candles or the start of the history
    async history(b, q, tf, { limit = 1000, endTime } = {}) {
      const iv = TF[tf], out = new Map();
      let end = endTime || Date.now() + iv;
      for (let page = 0; out.size < limit && page < Math.ceil(limit / 300) + 1; page++) {
        const start = end - 300 * iv;
        const rows = await get(this, `${this.rest}/products/${b}-${q}/candles?granularity=${this.tfs[tf]}&start=${new Date(start).toISOString()}&end=${new Date(end).toISOString()}`);
        if (!Array.isArray(rows)) throw err(`Coinbase: ${rows.message || 'unexpected reply'}`, { fatal: /NotFound|not found/i.test(rows.message || '') });
        // [time(s), low, high, open, close, volume], newest first
        for (const r of rows) if (r[0] * 1000 <= (endTime || Infinity)) out.set(r[0] * 1000, { t: r[0] * 1000, o: r[3], h: r[2], l: r[1], c: r[4], v: r[5] });
        if (!rows.length) break; // before the product existed
        end = start - 1;
      }
      return sortAsc([...out.values()]).slice(-limit);
    },
    // Coinbase has no live candle feed: build the current candle from live trades, and re-sync each minute
    stream(b, q, tf, onBar, onStatus) {
      const iv = TF[tf], id = `${b}-${q}`;
      let cur = null, stopped = false;
      const sync = async () => {
        try { for (const bar of await this.history(b, q, tf, { limit: 2 })) { if (!cur || bar.t >= cur.t) cur = { ...bar }; onBar({ ...bar }); } } catch (e) { /* next time */ }
      };
      sync();
      const resync = setInterval(sync, 60000);
      const stop = socket('wss://ws-feed.exchange.coinbase.com', {
        onOpen: (send) => send({ type: 'subscribe', product_ids: [id], channels: ['matches'] }),
        onMessage: (m) => {
          if ((m.type !== 'match' && m.type !== 'last_match') || m.product_id !== id || !cur) return;
          const p = +m.price, size = +m.size, t = Math.floor(Date.parse(m.time) / iv) * iv;
          if (t > cur.t) cur = { t, o: p, h: p, l: p, c: p, v: size };
          else if (t === cur.t) { cur.h = Math.max(cur.h, p); cur.l = Math.min(cur.l, p); cur.c = p; cur.v += size; } else return;
          onBar({ ...cur });
        },
        onStatus,
      });
      return () => { stopped = true; clearInterval(resync); stop(); };
    },
    async ticker(b, q) {
      const s = await get(this, `${this.rest}/products/${b}-${q}/stats`);
      return { c: +s.last, o: +s.open, vq: +s.volume * +s.last };
    },
  };

  // ---------------------------------------------------------------- OKX
  const OKX = {
    id: 'OKX', name: 'OKX', tag: 'OK', cors: true, rest: 'https://www.okx.com',
    // the "utc" bars start at midnight UTC (OKX's plain 1D starts at midnight Hong Kong time)
    tfs: { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '2h': '2H', '4h': '4H', '6h': '6Hutc', '12h': '12Hutc', '1d': '1Dutc', '1w': '1Wutc' },
    ok(j) { if (j.code !== '0') throw err(`OKX: ${j.msg || j.code}`, { fatal: j.code === '51001' || /exist|invalid/i.test(j.msg || '') }); return j.data; },
    async pairs() {
      return this.ok(await get(this, `${this.rest}/api/v5/public/instruments?instType=SPOT`)).filter((p) => p.state === 'live').map((p) => [p.baseCcy, p.quoteCcy]);
    },
    // [ts(ms), open, high, low, close, volume, …], newest first; the latest candles, then the archive (300 per request)
    history(b, q, tf, opts) {
      return pages(opts, 300, async (n, end) => {
        const url = end
          ? `${this.rest}/api/v5/market/history-candles?instId=${b}-${q}&bar=${this.tfs[tf]}&limit=${n}&after=${Math.floor(end) + 1}`
          : `${this.rest}/api/v5/market/candles?instId=${b}-${q}&bar=${this.tfs[tf]}&limit=${n}`;
        return this.ok(await get(this, url)).map((r) => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }));
      });
    },
    stream(b, q, tf, onBar, onStatus) {
      const arg = { channel: 'candle' + this.tfs[tf], instId: `${b}-${q}` };
      return socket('wss://ws.okx.com/ws/v5/business', {
        onOpen: (send) => send({ op: 'subscribe', args: [arg] }),
        onMessage: (m) => {
          if (!m.arg || m.arg.channel !== arg.channel || m.arg.instId !== arg.instId || !m.data) return;
          for (const r of m.data) onBar({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] });
        },
        onStatus, ping: { every: 25000, msg: 'ping' },
      });
    },
    async ticker(b, q) {
      const t = this.ok(await get(this, `${this.rest}/api/v5/market/ticker?instId=${b}-${q}`))[0];
      return { c: +t.last, o: +t.open24h, vq: +t.volCcy24h };
    },
  };

  // ---------------------------------------------------------------- Gate.io
  const GATE = {
    id: 'GATE', name: 'Gate.io', tag: 'GT', cors: true, rest: 'https://api.gateio.ws',
    tfs: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1d': '1d' },
    async check(r) {
      if (r && !Array.isArray(r) && r.label) throw err(`Gate.io: ${r.message || r.label}`, { fatal: /INVALID|NOT_FOUND/.test(r.label) });
      return r;
    },
    async pairs() {
      const list = await this.check(await get(this, `${this.rest}/api/v4/spot/currency_pairs`));
      return list.filter((p) => p.trade_status === 'tradable').map((p) => [p.base, p.quote]);
    },
    // [time(s), quote volume, close, high, low, open, volume, closed], oldest first
    history(b, q, tf, opts) {
      return pages(opts, 1000, async (n, end) => {
        let url = `${this.rest}/api/v4/spot/candlesticks?currency_pair=${b}_${q}&interval=${this.tfs[tf]}&limit=${n}`;
        if (end) url += `&to=${Math.floor(end / 1000)}`;
        const rows = await this.check(await get(this, url));
        return rows.map((r) => ({ t: r[0] * 1000, o: +r[5], h: +r[3], l: +r[4], c: +r[2], v: +r[6] }));
      });
    },
    stream(b, q, tf, onBar, onStatus) {
      const name = `${this.tfs[tf]}_${b}_${q}`;
      const now = () => Math.floor(Date.now() / 1000);
      return socket('wss://api.gateio.ws/ws/v4/', {
        onOpen: (send) => send({ time: now(), channel: 'spot.candlesticks', event: 'subscribe', payload: [this.tfs[tf], `${b}_${q}`] }),
        onMessage: (m) => {
          const d = m.result;
          if (m.channel !== 'spot.candlesticks' || m.event !== 'update' || !d || d.n !== name) return;
          onBar({ t: d.t * 1000, o: +d.o, h: +d.h, l: +d.l, c: +d.c, v: +d.a });
        },
        onStatus, ping: { every: 20000, msg: { channel: 'spot.ping' } },
      });
    },
    async ticker(b, q) {
      const t = (await this.check(await get(this, `${this.rest}/api/v4/spot/tickers?currency_pair=${b}_${q}`)))[0];
      return { c: +t.last, o: +t.last / (1 + +t.change_percentage / 100), vq: +t.quote_volume };
    },
  };

  // ---------------------------------------------------------------- Bitget
  const BITGET = {
    id: 'BITGET', name: 'Bitget', tag: 'BG', cors: true, rest: 'https://api.bitget.com',
    // the "utc" candles start at midnight UTC
    tfs: { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '1h', '4h': '4h', '6h': '6Hutc', '12h': '12Hutc', '1d': '1Dutc', '1w': '1Wutc' },
    ws: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '4h': '4H', '6h': '6Hutc', '12h': '12Hutc', '1d': '1Dutc', '1w': '1Wutc' },
    ok(j) { if (j.code !== '00000') throw err(`Bitget: ${j.msg || j.code}`, { fatal: true }); return j.data; },
    async pairs() {
      return this.ok(await get(this, `${this.rest}/api/v2/spot/public/symbols`)).filter((p) => p.status === 'online').map((p) => [p.baseCoin, p.quoteCoin]);
    },
    // [ts(ms), open, high, low, close, volume, …], oldest first: up to 1000 recent candles, then 200 per request from the archive
    history(b, q, tf, opts) {
      return pages(opts, (end) => (end ? 200 : 1000), async (n, end) => {
        const url = end
          // (the archive leaves out the candle that endTime falls in, so point just past it)
          ? `${this.rest}/api/v2/spot/market/history-candles?symbol=${b}${q}&granularity=${this.tfs[tf]}&limit=${n}&endTime=${bucketOf(end, tf) + TF[tf]}`
          : `${this.rest}/api/v2/spot/market/candles?symbol=${b}${q}&granularity=${this.tfs[tf]}&limit=${n}`;
        return this.ok(await get(this, url)).map((r) => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }));
      });
    },
    stream(b, q, tf, onBar, onStatus) {
      const arg = { instType: 'SPOT', channel: 'candle' + this.ws[tf], instId: b + q };
      return socket('wss://ws.bitget.com/v2/ws/public', {
        onOpen: (send) => send({ op: 'subscribe', args: [arg] }),
        onMessage: (m) => {
          if (!m.arg || m.arg.channel !== arg.channel || m.arg.instId !== arg.instId || !Array.isArray(m.data)) return;
          // the first message holds many past candles; the chart already has them
          const rows = m.action === 'snapshot' ? m.data.slice().sort((x, y) => x[0] - y[0]).slice(-2) : m.data;
          for (const r of rows) onBar({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] });
        },
        onStatus, ping: { every: 25000, msg: 'ping' },
      });
    },
    async ticker(b, q) {
      const t = this.ok(await get(this, `${this.rest}/api/v2/spot/market/tickers?symbol=${b}${q}`))[0];
      return { c: +t.lastPr, o: +t.open, vq: +t.quoteVolume };
    },
  };

  // ---------------------------------------------------------------- MEXC
  // Its live feed needs a binary decoder, so Baizak Charts refreshes the latest candles every 3 seconds instead.
  const MEXC = {
    id: 'MEXC', name: 'MEXC', tag: 'MX', cors: false, rest: 'https://api.mexc.com',
    tfs: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '60m', '4h': '4h', '1d': '1d', '1w': '1W' },
    async pairs() {
      const j = await get(this, `${this.rest}/api/v3/exchangeInfo`);
      return (j.symbols || []).filter((p) => p.status === '1' && p.isSpotTradingAllowed !== false).map((p) => [p.baseAsset, p.quoteAsset]);
    },
    // like Binance: [open time, open, high, low, close, volume, …], oldest first, 500 per request.
    // Older candles need both startTime and endTime.
    history(b, q, tf, opts) {
      return pages(opts, 500, async (n, end) => {
        let url = `${this.rest}/api/v3/klines?symbol=${b}${q}&interval=${this.tfs[tf]}&limit=${n}`;
        if (end) url += `&startTime=${Math.floor(end - n * TF[tf]) + 1}&endTime=${Math.floor(end)}`;
        const rows = await get(this, url);
        if (!Array.isArray(rows)) throw err(`MEXC: ${rows.msg || 'unexpected reply'}`, { fatal: true });
        return rows.map((r) => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }));
      });
    },
    stream(b, q, tf, onBar, onStatus) { return poller(this, b, q, tf, onBar, onStatus, 3000); },
    async ticker(b, q) {
      const t = await get(this, `${this.rest}/api/v3/ticker/24hr?symbol=${b}${q}`);
      return { c: +t.lastPrice, o: +t.openPrice, vq: +t.quoteVolume };
    },
  };


  // ---------------------------------------------------------------- stocks, forex, metals and commodities
  // Crypto exchanges also list perpetuals that track stocks, ETFs, stock indices, currencies, metals and
  // commodities ("TradFi" perps). Each market gets a class: 'stock', 'forex', 'metal', 'commodity', or null
  // (crypto). The exchanges' own labels say which markets are TradFi; the names say which kind.
  const METALS = {
    XAU: 'Gold', GOLD: 'Gold', XAUT: 'Gold (Tether Gold token)', PAXG: 'Gold (PAX Gold token)', IAU: 'Gold ETF', GLD: 'Gold ETF',
    XAG: 'Silver', SILVER: 'Silver', SLV: 'Silver ETF', XPT: 'Platinum', PLATINUM: 'Platinum', XPD: 'Palladium', PALLADIUM: 'Palladium',
    XCU: 'Copper', COPPER: 'Copper', HG: 'Copper', XAL: 'Aluminum', ALUMINUM: 'Aluminum', ALUMINIUM: 'Aluminum',
    XNI: 'Nickel', NICKEL: 'Nickel', XPB: 'Lead', LEAD: 'Lead', XZN: 'Zinc', ZINC: 'Zinc',
  };
  const COMMODITIES = {
    CL: 'Crude oil (WTI)', WTI: 'Crude oil (WTI)', USOIL: 'Crude oil (WTI)', OIL: 'Crude oil', BZ: 'Brent crude oil', BRENT: 'Brent crude oil', UKOIL: 'Brent crude oil',
    NG: 'Natural gas', NGAS: 'Natural gas', NATGAS: 'Natural gas', GAS: 'Natural gas',
    CORN: 'Corn', WHEAT: 'Wheat', SOYBEAN: 'Soybeans', COFFEE: 'Coffee', COCOA: 'Cocoa', SUGAR: 'Sugar', COTTON: 'Cotton',
  };
  const FIAT = new Set(['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD', 'NZD', 'CNH', 'CNY', 'HKD', 'SGD', 'BRL', 'TRY', 'MXN', 'ZAR', 'KRW', 'INR', 'SEK', 'NOK', 'PLN', 'TWD', 'THB', 'IDR']);
  const isFxName = (b) => b === 'DXY' || (b.length === 6 && FIAT.has(b.slice(0, 3)) && FIAT.has(b.slice(3)));
  // hint: what the exchange says ('tradfi' = some traditional market; or 'stock', 'metal', 'forex', 'commodity'), null for crypto
  function classify(base, hint) {
    const b = String(base).toUpperCase().replace(/^[A-Z]+\./, ''); // XYZ.GOLD -> GOLD
    if (!hint) return b === 'PAXG' || b === 'XAUT' ? 'metal' : null; // gold tokens trade on crypto markets too
    if (hint === 'metal' || METALS[b]) return METALS[b] || hint === 'metal' ? 'metal' : null;
    if (hint === 'forex' || isFxName(b) || (FIAT.has(b) && hint === 'tradfi')) return 'forex';
    if (COMMODITIES[b] || hint === 'commodity') return 'commodity';
    return 'stock'; // stocks, ETFs, stock indices, pre-IPO shares
  }
  const classLabel = (base, cls) => {
    const b = String(base).toUpperCase().replace(/^[A-Z]+\./, '');
    return cls === 'metal' ? METALS[b] || null : cls === 'commodity' ? COMMODITIES[b] || null : null;
  };

  // ---------------------------------------------------------------- perpetual futures on OKX, Bitget, Gate.io and MEXC
  // (Their spot markets are above; Binance, Bybit and Hyperliquid perpetuals are elsewhere in this file.)
  const futInfo = (o) => o; // funding, mark, index and open interest for the title line (see app-core.js futuresInfo)
  const OKXF = {
    id: 'OKXF', name: 'OKX Futures', short: 'OKX perp', tag: 'OKF', futures: true, cors: true, rest: 'https://www.okx.com',
    tfs: OKX.tfs,
    ok: OKX.ok,
    async pairs() {
      // instCategory 3: stocks and ETFs, 4: commodities and metals (1: crypto)
      return this.ok(await get(this, `${this.rest}/api/v5/public/instruments?instType=SWAP`)).filter((p) => p.state === 'live' && /-(USDT|USDC)-SWAP$/.test(p.instId)).map((p) => {
        const [b, q] = p.instFamily.split('-');
        return [b, q, null, p.instCategory === '3' ? classify(b, 'stock') : p.instCategory === '4' ? classify(b, 'commodity') : classify(b, null)];
      });
    },
    history(b, q, tf, opts) {
      return pages(opts, 300, async (n, end) => {
        const url = end
          ? `${this.rest}/api/v5/market/history-candles?instId=${b}-${q}-SWAP&bar=${this.tfs[tf]}&limit=${n}&after=${Math.floor(end) + 1}`
          : `${this.rest}/api/v5/market/candles?instId=${b}-${q}-SWAP&bar=${this.tfs[tf]}&limit=${n}`;
        // swaps: r[5] is in contracts, r[6] in the base asset
        return this.ok(await get(this, url)).map((r) => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[6] }));
      });
    },
    stream(b, q, tf, onBar, onStatus) {
      const arg = { channel: 'candle' + this.tfs[tf], instId: `${b}-${q}-SWAP` };
      return liveOrPoll(this, b, q, tf, onBar, onStatus, (bar, status) => socket('wss://ws.okx.com/ws/v5/business', {
        onOpen: (send) => send({ op: 'subscribe', args: [arg] }),
        onMessage: (m) => { if (m.arg && m.arg.channel === arg.channel && m.arg.instId === arg.instId && m.data) for (const r of m.data) bar({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[6] }); },
        onStatus: status, ping: { every: 25000, msg: 'ping' },
      }));
    },
    async ticker(b, q) {
      const id = `${b}-${q}-SWAP`;
      const [t, f, oi, mk] = await Promise.all([
        get(this, `${this.rest}/api/v5/market/ticker?instId=${id}`).then((j) => this.ok(j)[0]),
        get(this, `${this.rest}/api/v5/public/funding-rate?instId=${id}`).then((j) => this.ok(j)[0]).catch(() => null),
        get(this, `${this.rest}/api/v5/public/open-interest?instType=SWAP&instId=${id}`).then((j) => this.ok(j)[0]).catch(() => null),
        get(this, `${this.rest}/api/v5/public/mark-price?instType=SWAP&instId=${id}`).then((j) => this.ok(j)[0]).catch(() => null),
      ]);
      const out = { c: +t.last, o: +t.open24h, vq: +t.volCcy24h * +t.last };
      if (f) Object.assign(out, { funding: +f.fundingRate, nextFunding: +f.fundingTime });
      if (mk) out.mark = +mk.markPx;
      if (oi) out.oiValue = +oi.oiUsd;
      return futInfo(out);
    },
  };
  const BITGETF = {
    id: 'BITGETF', name: 'Bitget Futures', short: 'Bitget perp', tag: 'BGF', futures: true, cors: true, rest: 'https://api.bitget.com',
    tfs: { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '2h': '2H', '4h': '4H', '6h': '6Hutc', '12h': '12Hutc', '1d': '1Dutc', '1w': '1Wutc' },
    ok: BITGET.ok,
    async pairs() {
      // isRwa: real-world assets (stocks, ETFs, indices, currencies, metals, energy)
      return this.ok(await get(this, `${this.rest}/api/v2/mix/market/contracts?productType=usdt-futures`)).filter((p) => p.symbolStatus === 'normal' && p.symbolType === 'perpetual')
        .map((p) => [p.baseCoin, p.quoteCoin, null, classify(p.baseCoin, p.isRwa === 'YES' ? 'tradfi' : null)]);
    },
    history(b, q, tf, opts) {
      return pages(opts, (end) => (end ? 200 : 1000), async (n, end) => {
        const url = end
          ? `${this.rest}/api/v2/mix/market/history-candles?symbol=${b}${q}&productType=usdt-futures&granularity=${this.tfs[tf]}&limit=${n}&endTime=${bucketOf(end, tf) + TF[tf]}`
          : `${this.rest}/api/v2/mix/market/candles?symbol=${b}${q}&productType=usdt-futures&granularity=${this.tfs[tf]}&limit=${n}`;
        return this.ok(await get(this, url)).map((r) => ({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }));
      });
    },
    stream(b, q, tf, onBar, onStatus) {
      const arg = { instType: 'USDT-FUTURES', channel: 'candle' + this.tfs[tf], instId: b + q };
      return liveOrPoll(this, b, q, tf, onBar, onStatus, (bar, status) => socket('wss://ws.bitget.com/v2/ws/public', {
        onOpen: (send) => send({ op: 'subscribe', args: [arg] }),
        onMessage: (m) => {
          if (!m.arg || m.arg.channel !== arg.channel || m.arg.instId !== arg.instId || !Array.isArray(m.data)) return;
          const rows = m.action === 'snapshot' ? m.data.slice().sort((x, y) => x[0] - y[0]).slice(-2) : m.data;
          for (const r of rows) bar({ t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] });
        },
        onStatus: status, ping: { every: 25000, msg: 'ping' },
      }));
    },
    async ticker(b, q) {
      const t = this.ok(await get(this, `${this.rest}/api/v2/mix/market/ticker?symbol=${b}${q}&productType=usdt-futures`))[0];
      return futInfo({ c: +t.lastPr, o: +t.open24h, vq: +t.quoteVolume, funding: +t.fundingRate, mark: +t.markPrice, index: +t.indexPrice, oiValue: +t.holdingAmount * +t.markPrice });
    },
  };
  const GATEF = {
    id: 'GATEF', name: 'Gate.io Futures', short: 'Gate perp', tag: 'GTF', futures: true, cors: true, rest: 'https://api.gateio.ws',
    tfs: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '8h': '8h', '1d': '1d', '1w': '7d' },
    check: GATE.check,
    mult: {}, // contract size (base units per contract), for volumes and open interest
    async pairs() {
      const H = { stocks: 'stock', indices: 'stock', metals: 'metal', forex: 'forex', commodities: 'commodity' };
      const list = await this.check(await get(this, `${this.rest}/api/v4/futures/usdt/contracts`));
      const out = [];
      for (const c of list) {
        if (c.in_delisting || c.status !== 'trading' || c.is_pre_market) continue;
        const [b, q] = c.name.split('_');
        if (b === 'USDC') continue; // a stablecoin, not a currency pair
        this.mult[c.name] = +c.quanto_multiplier || 1;
        out.push([b, q, null, classify(b, H[c.contract_type] || null)]);
      }
      return out;
    },
    async multOf(b, q) { if (this.mult[`${b}_${q}`] == null) { try { await pairs(this.id); } catch (e) { /* 1 */ } } return this.mult[`${b}_${q}`] || 1; },
    history(b, q, tf, opts) {
      return pages(opts, 1000, async (n, end) => {
        const m = await this.multOf(b, q);
        let url = `${this.rest}/api/v4/futures/usdt/candlesticks?contract=${b}_${q}&interval=${this.tfs[tf]}&limit=${n}`;
        if (end) url = `${this.rest}/api/v4/futures/usdt/candlesticks?contract=${b}_${q}&interval=${this.tfs[tf]}&from=${Math.floor((end - n * TF[tf]) / 1000) + 1}&to=${Math.floor(end / 1000)}`;
        const rows = await this.check(await get(this, url));
        return rows.map((r) => ({ t: r.t * 1000, o: +r.o, h: +r.h, l: +r.l, c: +r.c, v: +r.v * m }));
      });
    },
    stream(b, q, tf, onBar, onStatus) {
      const name = `${this.tfs[tf]}_${b}_${q}`, now = () => Math.floor(Date.now() / 1000);
      return liveOrPoll(this, b, q, tf, onBar, onStatus, (bar, status) => {
        let m = this.mult[`${b}_${q}`] || 1;
        this.multOf(b, q).then((x) => { m = x; });
        return socket('wss://fx-ws.gateio.ws/v4/ws/usdt', {
          onOpen: (send) => send({ time: now(), channel: 'futures.candlesticks', event: 'subscribe', payload: [this.tfs[tf], `${b}_${q}`] }),
          onMessage: (msg) => { if (msg.channel === 'futures.candlesticks' && msg.event === 'update' && Array.isArray(msg.result)) for (const d of msg.result) if (d.n === name) bar({ t: d.t * 1000, o: +d.o, h: +d.h, l: +d.l, c: +d.c, v: +d.v * m }); },
          onStatus: status, ping: { every: 20000, msg: { time: 0, channel: 'futures.ping' } },
        });
      });
    },
    async ticker(b, q) {
      const [t] = await this.check(await get(this, `${this.rest}/api/v4/futures/usdt/tickers?contract=${b}_${q}`));
      const m = await this.multOf(b, q);
      return futInfo({ c: +t.last, o: +t.last / (1 + +t.change_percentage / 100), vq: +t.volume_24h_quote, funding: +t.funding_rate, mark: +t.mark_price, index: +t.index_price, oiValue: +t.total_size * m * +t.mark_price });
    },
  };
  // MEXC names some stock contracts its own way (NVIDIA_USDT shows as NVDA): the map keeps both
  const MEXCF = {
    id: 'MEXCF', name: 'MEXC Futures', short: 'MEXC perp', tag: 'MXF', futures: true, cors: false, rest: 'https://contract.mexc.com',
    tfs: { '1m': 'Min1', '5m': 'Min5', '15m': 'Min15', '30m': 'Min30', '1h': 'Min60', '4h': 'Hour4', '8h': 'Hour8', '1d': 'Day1', '1w': 'Week1' },
    names: null,
    ok(j) { if (!j || j.success === false) throw err(`MEXC: ${(j && j.message) || 'error'}`, { fatal: j && j.code === 1001 }); return j.data; },
    async pairs() {
      const names = {}, out = [];
      for (const c of this.ok(await get(this, `${this.rest}/api/v1/contract/detail`))) {
        if (c.state !== 0 || c.isHidden || !c.apiAllowed) continue;
        const tags = (c.conceptPlate || []).join(' '), shown = String(c.displayNameEn || '').split(/[_ ]/)[0] || c.baseCoin, q = c.quoteCoin;
        const hint = /metals/i.test(tags) ? 'metal' : /forex/i.test(tags) ? 'forex' : /Commodities/.test(tags) ? 'commodity' : /Stock|ETF|stockindex|tradfi/.test(tags) ? 'stock' : null;
        // stocks under MEXC's own names (NVIDIA_USDT) take their ticker (NVDA); metals keep the plain name (XAU, not GOLD(XAU))
        const b = hint === 'stock' && /^[A-Z0-9.]+$/.test(shown.toUpperCase()) ? shown.toUpperCase() : c.baseCoin;
        if (names[`${b}/${q}`]) continue;
        names[`${b}/${q}`] = c.symbol;
        out.push([b, q, null, classify(b, hint)]);
      }
      this.names = names;
      return out;
    },
    async sym(b, q) {
      if (!this.names) { try { await pairs(this.id); } catch (e) { /* guess */ } }
      return (this.names && this.names[`${b}/${q}`]) || `${b}_${q}`;
    },
    history(b, q, tf, opts) {
      return pages(opts, 1000, async (n, end) => {
        const s = await this.sym(b, q), to = Math.floor((end || Date.now()) / 1000), from = to - Math.floor((n * TF[tf]) / 1000);
        const d = this.ok(await get(this, `${this.rest}/api/v1/contract/kline/${s}?interval=${this.tfs[tf]}&start=${from}&end=${to}`));
        return (d.time || []).map((t, i) => ({ t: t * 1000, o: d.open[i], h: d.high[i], l: d.low[i], c: d.close[i], v: d.vol[i] }));
      });
    },
    stream(b, q, tf, onBar, onStatus) {
      return liveOrPoll(this, b, q, tf, onBar, onStatus, (bar, status) => {
        let stop = null, stopped = false;
        this.sym(b, q).then((s) => {
          if (stopped) return;
          stop = socket('wss://contract.mexc.com/edge', {
            onOpen: (send) => send({ method: 'sub.kline', param: { symbol: s, interval: this.tfs[tf] } }),
            onMessage: (m) => { const d = m.data; if (m.channel === 'push.kline' && d && d.symbol === s) bar({ t: d.t * 1000, o: +d.o, h: +d.h, l: +d.l, c: +d.c, v: +d.q }); },
            onStatus: status, ping: { every: 15000, msg: { method: 'ping' } },
          });
        });
        return () => { stopped = true; if (stop) stop(); };
      });
    },
    async ticker(b, q) {
      const t = this.ok(await get(this, `${this.rest}/api/v1/contract/ticker?symbol=${await this.sym(b, q)}`));
      return futInfo({ c: +t.lastPrice, o: +t.lastPrice / (1 + +t.riseFallRate), vq: +t.amount24, funding: +t.fundingRate, mark: +t.fairPrice, index: +t.indexPrice });
    },
  };

  // ---------------------------------------------------------------- HTX (Huobi)
  const HTX = {
    id: 'HTX', name: 'HTX', tag: 'HX', cors: true, rest: 'https://api.huobi.pro',
    // HTX's own daily and weekly candles start at midnight in Singapore (16:00 UTC), so Baizak Charts builds
    // UTC days and Monday weeks from its 4-hour candles instead
    tfs: { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '60min', '4h': '4hour' },
    historyNote: 'HTX only provides the latest 2,000 candles for each timeframe (daily and weekly charts are built from 4-hour candles: about 330 days).',
    ok(j) { if (j.status !== 'ok') throw err(`HTX: ${j['err-msg'] || j['err-code'] || 'error'}`, { fatal: /symbol|invalid/i.test(j['err-msg'] || '') }); return j; },
    async pairs() {
      const j = this.ok(await get(this, `${this.rest}/v1/common/symbols`));
      return j.data.filter((p) => p.state === 'online').map((p) => [p['base-currency'], p['quote-currency']]);
    },
    async history(b, q, tf, { limit = 1000, endTime } = {}) {
      if (endTime) return []; // no older history on HTX
      const j = this.ok(await get(this, `${this.rest}/market/history/kline?symbol=${(b + q).toLowerCase()}&period=${this.tfs[tf]}&size=${Math.min(2000, limit)}`));
      // { id (s), open, close, low, high, amount (volume), vol (quote volume) }, newest first
      return sortAsc(j.data.map((d) => ({ t: d.id * 1000, o: d.open, h: d.high, l: d.low, c: d.close, v: d.amount })));
    },
    stream(b, q, tf, onBar, onStatus) {
      const ch = `market.${(b + q).toLowerCase()}.kline.${this.tfs[tf]}`;
      return socket('wss://api.huobi.pro/ws', {
        gzip: true,
        answer: (m) => (m.ping ? { pong: m.ping } : null),
        onOpen: (send) => send({ sub: ch, id: 'candela' }),
        onMessage: (m) => { const d = m.tick; if (m.ch === ch && d) onBar({ t: d.id * 1000, o: d.open, h: d.high, l: d.low, c: d.close, v: d.amount }); },
        onStatus,
      });
    },
    async ticker(b, q) {
      const t = this.ok(await get(this, `${this.rest}/market/detail?symbol=${(b + q).toLowerCase()}`)).tick;
      return { c: t.close, o: t.open, vq: t.vol };
    },
  };

  // ---------------------------------------------------------------- Bitfinex
  // Bitfinex has its own short names for some coins (UST is Tether's USDT, UDC is USDC…)
  const BFX_NAMES = { UST: 'USDT', UDC: 'USDC', ALG: 'ALGO', DSH: 'DASH', IOT: 'IOTA', OPX: 'OP', WBT: 'WBTC' };
  const BFX_CODES = Object.fromEntries(Object.entries(BFX_NAMES).map(([k, v]) => [v, k]));
  const bfxPair = (b, q) => {
    const B = BFX_CODES[b] || b, Q = BFX_CODES[q] || q;
    return B.length > 3 || Q.length > 3 ? `${B}:${Q}` : B + Q; // "BTCUSD", "AVAX:UST"
  };
  const BITFINEX = {
    id: 'BITFINEX', name: 'Bitfinex', tag: 'BF', cors: false, rest: 'https://api-pub.bitfinex.com', quotes: ['USD', 'USDT', 'USDC', 'EUR'],
    tfs: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '6h': '6h', '12h': '12h', '1d': '1D', '1w': '1W' },
    async pairs() {
      const [list] = await get(this, `${this.rest}/v2/conf/pub:list:pair:exchange`);
      return list.filter((p) => !/^TEST/.test(p)).map((p) => {
        const [b, q] = p.includes(':') ? p.split(':') : [p.slice(0, 3), p.slice(3)];
        return [BFX_NAMES[b] || b, BFX_NAMES[q] || q];
      });
    },
    // [time(ms), open, close, high, low, volume], newest first; up to 10,000 per request
    history(b, q, tf, opts) {
      return pages(opts, 10000, async (n, end) => {
        let url = `${this.rest}/v2/candles/trade:${this.tfs[tf]}:t${bfxPair(b, q)}/hist?limit=${n}&sort=-1`;
        if (end) url += `&end=${Math.floor(end)}`;
        const rows = await get(this, url);
        if (!Array.isArray(rows) || rows[0] === 'error') throw err(`Bitfinex: ${rows[2] || 'unexpected reply'}`);
        return rows.map((r) => ({ t: r[0], o: r[1], h: r[3], l: r[4], c: r[2], v: r[5] }));
      });
    },
    stream(b, q, tf, onBar, onStatus) {
      const key = `trade:${this.tfs[tf]}:t${bfxPair(b, q)}`;
      let chan = null;
      const bar = (r) => ({ t: r[0], o: r[1], h: r[3], l: r[4], c: r[2], v: r[5] });
      return socket('wss://api-pub.bitfinex.com/ws/2', {
        onOpen: (send) => { chan = null; send({ event: 'subscribe', channel: 'candles', key }); },
        onMessage: (m) => {
          if (!Array.isArray(m)) { if (m.event === 'subscribed' && m.key === key) chan = m.chanId; return; }
          if (m[0] !== chan || !Array.isArray(m[1])) return; // heartbeats are "hb"
          if (Array.isArray(m[1][0])) { for (const r of m[1].slice().sort((x, y) => x[0] - y[0]).slice(-2)) onBar(bar(r)); } // first message: past candles
          else onBar(bar(m[1]));
        },
        onStatus, ping: { every: 20000, msg: { event: 'ping', cid: 1 } },
      });
    },
    async ticker(b, q) {
      const t = await get(this, `${this.rest}/v2/ticker/t${bfxPair(b, q)}`);
      if (!Array.isArray(t) || t[0] === 'error') throw err('Bitfinex: no price');
      return { c: t[6], o: t[6] - t[4], vq: t[7] * t[6] };
    },
  };

  // ---------------------------------------------------------------- Bitstamp
  // Spot markets (Bitstamp's perpetuals are left out). Candles from REST, 1,000 per request, back to 2011 for
  // BTC/USD; no live candle feed, so the current candle is built from live trades (like Coinbase).
  const BITSTAMP = {
    id: 'BITSTAMP', name: 'Bitstamp', tag: 'BS', cors: true, rest: 'https://www.bitstamp.net', quotes: ['USD', 'USDT', 'USDC', 'EUR'],
    tfs: { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600, '12h': 43200, '1d': 86400 },
    sym: (b, q) => (b + q).toLowerCase(),
    async pairs() {
      const list = await get(this, `${this.rest}/api/v2/markets/`);
      return list.filter((p) => p.market_type === 'SPOT' && p.trading === 'Enabled').map((p) => [p.base_currency, p.counter_currency]);
    },
    // { timestamp(s), open, high, low, close, volume }, oldest first
    history(b, q, tf, opts) {
      return pages(opts, 1000, async (n, end) => {
        let url = `${this.rest}/api/v2/ohlc/${this.sym(b, q)}/?step=${this.tfs[tf]}&limit=${n}`;
        if (end) url += `&end=${Math.floor(end / 1000)}`;
        const j = await get(this, url).catch((e) => { throw /HTTP 404/.test(e.message) ? err(`Bitstamp has no ${b}/${q} market`, { fatal: true }) : e; });
        if (!j.data || !Array.isArray(j.data.ohlc)) throw err(`Bitstamp: ${j.reason || j.message || 'no ' + b + '/' + q + ' market'}`, { fatal: true });
        return j.data.ohlc.map((r) => ({ t: r.timestamp * 1000, o: +r.open, h: +r.high, l: +r.low, c: +r.close, v: +r.volume }));
      });
    },
    // the current candle from live trades, re-synced with the REST candles every minute
    stream(b, q, tf, onBar, onStatus) {
      const iv = TF[tf], channel = 'live_trades_' + this.sym(b, q);
      let cur = null;
      const sync = async () => {
        try { for (const bar of await this.history(b, q, tf, { limit: 2 })) { if (!cur || bar.t >= cur.t) cur = { ...bar }; onBar({ ...bar }); } } catch (e) { /* next time */ }
      };
      sync();
      const resync = setInterval(sync, 60000);
      const stop = socket('wss://ws.bitstamp.net', {
        onOpen: (send) => send({ event: 'bts:subscribe', data: { channel } }),
        onMessage: (m) => {
          if (m.event !== 'trade' || m.channel !== channel || !cur || !m.data) return;
          const p = +m.data.price, size = +m.data.amount, t = Math.floor(+m.data.microtimestamp / 1000 / iv) * iv;
          if (t > cur.t) cur = { t, o: p, h: p, l: p, c: p, v: size };
          else if (t === cur.t) { cur.h = Math.max(cur.h, p); cur.l = Math.min(cur.l, p); cur.c = p; cur.v += size; } else return;
          onBar({ ...cur });
        },
        onStatus, ping: { every: 30000, msg: { event: 'bts:heartbeat' } },
      });
      return () => { clearInterval(resync); stop(); };
    },
    // Every pair's 24-hour ticker comes in one reply, but that address only sometimes lets web pages read it;
    // where it doesn't, the same numbers come from the last 24 hourly candles (which always can be read).
    tickCache: null,
    async ticker(b, q) {
      if (!this.tickCache || Date.now() - this.tickCache.t > 10000) {
        const p = get({ name: 'Bitstamp', cors: 'unknown' }, `${this.rest}/api/v2/ticker/`).then((list) => Object.fromEntries(list.map((x) => [x.pair, x])));
        this.tickCache = { t: Date.now(), p };
        p.catch(() => { if (this.tickCache && this.tickCache.p === p) this.tickCache = { t: Date.now() + 50000, p: Promise.resolve(null) }; }); // try again in a minute
      }
      const all = await this.tickCache.p.catch(() => null), x = all && all[`${b}/${q}`];
      if (x) return { c: +x.last, o: +x.open_24, vq: +x.volume * +x.last };
      const bars = await this.history(b, q, '1h', { limit: 25 });
      if (!bars.length) throw err(`Bitstamp: no price for ${b}/${q}`);
      const day = bars.slice(-24), last = day[day.length - 1];
      return { c: last.c, o: day[0].o, vq: day.reduce((sum, k) => sum + k.v * k.c, 0) };
    },
    // the top 100 levels a side, sent whole on every change
    book(b, q, opts, onBook, onStatus) {
      const st = newBook(), out = bookEmitter(st, opts, onBook), channel = 'order_book_' + this.sym(b, q);
      const stop = socket('wss://ws.bitstamp.net', {
        onOpen: (send) => send({ event: 'bts:subscribe', data: { channel } }),
        onMessage: (m) => {
          if (m.event !== 'data' || m.channel !== channel || !m.data || !m.data.bids) return;
          st.bids.clear(); st.asks.clear();
          setLevels(st.bids, m.data.bids); setLevels(st.asks, m.data.asks);
          out.emit();
        },
        onStatus, ping: { every: 30000, msg: { event: 'bts:heartbeat' } },
      });
      return () => { out.stop(); stop(); };
    },
    // type 0 = the buyer took the offer, 1 = the seller hit the bid
    trades(b, q, onTrades, onStatus) {
      let stopped = false;
      const channel = 'live_trades_' + this.sym(b, q);
      // the recent trades address doesn't allow web pages: directly where it can, else through the Baizak Charts server
      get({ name: 'Bitstamp', cors: 'unknown' }, `${this.rest}/api/v2/transactions/${this.sym(b, q)}/?time=minute`).then((r) => {
        if (!stopped && Array.isArray(r)) onTrades(r.slice(0, 100).map((x) => ({ t: x.date * 1000, px: +x.price, sz: +x.amount, buy: String(x.type) === '0', id: +x.tid })).sort((x, y) => x.t - y.t));
      }, () => {});
      const stop = socket('wss://ws.bitstamp.net', {
        onOpen: (send) => send({ event: 'bts:subscribe', data: { channel } }),
        onMessage: (m) => {
          const d = m.data;
          if (m.event === 'trade' && m.channel === channel && d) onTrades([{ t: Math.floor(+d.microtimestamp / 1000), px: +d.price, sz: +d.amount, buy: d.type === 0, id: d.id }]);
        },
        onStatus, ping: { every: 30000, msg: { event: 'bts:heartbeat' } },
      });
      return () => { stopped = true; stop(); };
    },
  };

  // ---------------------------------------------------------------- Hyperliquid
  // One POST endpoint for everything ({ type: … }); candles go back 5,000 candles per timeframe. Perpetuals are
  // the main market, plus the HIP-3 markets other teams run on it (stock, index and commodity perps such as
  // xyz:TSLA, written XYZ.TSLA here), and spot (HYPE/USDC…). Coin names in the API differ from what we show
  // (kPEPE, xyz:TSLA, @107 for a spot pair), so each adapter keeps a map.
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  async function hlPost(ex, body, tries = 0) {
    const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 403 || r.status === 451) throw err(`Hyperliquid refused the request (HTTP ${r.status}).`, { fatal: true, geo: true });
    // a request budget per minute: wait and try again (1.5 s, 3 s, 6 s)
    if (r.status === 429) {
      if (tries < 3) { await sleep(1500 * 2 ** tries); return hlPost(ex, body, tries + 1); }
      throw err('Hyperliquid: too many requests, try again in a moment');
    }
    const j = await r.json().catch(() => undefined);
    if (j === undefined || !r.ok) throw err(`Hyperliquid: HTTP ${r.status}`);
    return j;
  }
  let hlSpotMeta = null; // shared by the spot list and the perps' collateral names
  const spotMeta = (ex) => (hlSpotMeta = hlSpotMeta || hlPost(ex, { type: 'spotMeta' }).catch((e) => { hlSpotMeta = null; throw e; }));
  function hyperliquid(spot) {
    return {
      id: spot ? 'HYPERLIQUIDS' : 'HYPERLIQUID', name: spot ? 'Hyperliquid Spot' : 'Hyperliquid', short: spot ? 'Hyperliquid spot' : 'Hyperliquid perp',
      tag: spot ? 'HLS' : 'HL', futures: !spot, cors: true, quotes: ['USDC', 'USDT0', 'USDH', 'USDE'],
      tfs: Object.fromEntries(['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '8h', '12h', '1d', '3d', '1w', '1M'].map((x) => [x, x])),
      coins: null, // "BTC/USDC" -> API coin name
      dexes: null, // HIP-3 market names: ['xyz', 'flx', …]
      async pairs() {
        const out = [], coins = {};
        if (spot) {
          const m = await spotMeta(this), names = Object.fromEntries(m.tokens.map((t) => [t.index, t.name]));
          for (const u of m.universe) {
            const b = String(names[u.tokens[0]] || '').toUpperCase(), q = String(names[u.tokens[1]] || '').toUpperCase();
            if (!b || !q || coins[`${b}/${q}`]) continue;
            coins[`${b}/${q}`] = u.name;
            out.push([b, q]);
          }
        } else {
          const dexes = ((await hlPost(this, { type: 'perpDexs' })) || []).filter(Boolean).map((d) => d.name);
          this.dexes = dexes;
          const tokenNames = await spotMeta(this).then((m) => Object.fromEntries(m.tokens.map((t) => [t.index, t.name])), () => ({}));
          const metas = await Promise.all([null, ...dexes].map((dex) => hlPost(this, dex ? { type: 'meta', dex } : { type: 'meta' }).catch(() => null)));
          metas.forEach((m, i) => {
            if (!m || !m.universe) return;
            const q = i && m.collateralToken != null && tokenNames[m.collateralToken] ? String(tokenNames[m.collateralToken]).toUpperCase() : 'USDC';
            for (const u of m.universe) {
              if (u.isDelisted) continue;
              const b = u.name.toUpperCase().replace(':', '.'); // kPEPE -> KPEPE, xyz:TSLA -> XYZ.TSLA
              coins[`${b}/${q}`] = u.name;
              const tail = u.name.includes(':') ? u.name.split(':')[1] : null, cryptoIndex = /^(TOTAL\d?|OTHERS|BTCD|ETHD|USDTD|BVIV|EVIV)$/.test(tail || '');
              out.push([b, q, tail || (/^k[A-Z]/.test(u.name) ? u.name.slice(1) : null), tail && !cryptoIndex ? classify(tail, 'tradfi') : classify(tail || b, null)]); // found as TSLA, PEPE
            }
          });
        }
        this.coins = coins;
        return out;
      },
      async coin(b, q) {
        if (!this.coins) { try { await pairs(this.id); } catch (e) { /* guess below */ } }
        const c = this.coins && this.coins[`${b}/${q}`];
        if (c) return c;
        if (spot || this.coins) throw err(`Hyperliquid has no ${b}/${q}${spot ? ' spot' : ''} market`, { fatal: true });
        return b.includes('.') ? b.replace('.', ':').replace(/^[^:]+/, (d) => d.toLowerCase()) : b;
      },
      history(b, q, tf, opts) {
        return pages(opts, 5000, async (n, end) => {
          const coin = await this.coin(b, q), endT = end || Date.now();
          const rows = await hlPost(this, { type: 'candleSnapshot', req: { coin, interval: tf, startTime: Math.floor(endT - n * TF[tf]), endTime: Math.floor(endT) } });
          if (rows === null) throw err(`Hyperliquid has no ${b}/${q} market`, { fatal: true });
          return (rows || []).map((r) => ({ t: r.t, o: +r.o, h: +r.h, l: +r.l, c: +r.c, v: +r.v }));
        });
      },
      stream(b, q, tf, onBar, onStatus) {
        return liveOrPoll(this, b, q, tf, onBar, onStatus, (bar, status) => {
          let stop = null, stopped = false;
          this.coin(b, q).then((coin) => {
            if (stopped) return;
            stop = socket('wss://api.hyperliquid.xyz/ws', {
              onOpen: (send) => send({ method: 'subscribe', subscription: { type: 'candle', coin, interval: tf } }),
              onMessage: (m) => { const d = m.data; if (m.channel === 'candle' && d && d.s === coin && d.i === tf) bar({ t: d.t, o: +d.o, h: +d.h, l: +d.l, c: +d.c, v: +d.v }); },
              onStatus: status, ping: { every: 30000, msg: { method: 'ping' } },
            });
          }, () => status && status('reconnecting'));
          return () => { stopped = true; if (stop) stop(); };
        });
      },
      // ---- live order book and trades (one WebSocket each; reconnects by itself)
      // onBook({ bids: [[px, sz, n]…], asks: […], t }) with up to 20 levels a side, grouped to `sigFigs`
      // significant figures (2–5; 5 = no grouping), optionally `mantissa` 2 or 5 at 5 figures
      book(b, q, { sigFigs = 5, mantissa = null } = {}, onBook, onStatus) {
        let stop = null, stopped = false;
        this.coin(b, q).then((coin) => {
          if (stopped) return;
          const sub = { type: 'l2Book', coin, nSigFigs: sigFigs };
          if (sigFigs === 5 && mantissa) sub.mantissa = mantissa;
          const lv = (arr) => (arr || []).map((x) => [+x.px, +x.sz, x.n]);
          stop = socket('wss://api.hyperliquid.xyz/ws', {
            onOpen: (send) => send({ method: 'subscribe', subscription: sub }),
            onMessage: (m) => { if (m.channel === 'l2Book' && m.data && m.data.coin === coin) onBook({ bids: lv(m.data.levels[0]), asks: lv(m.data.levels[1]), t: m.data.time }); },
            onStatus, ping: { every: 30000, msg: { method: 'ping' } },
          });
        }, (e) => onStatus && onStatus('error', e.message));
        return () => { stopped = true; if (stop) stop(); };
      },
      // onTrades([{ t, px, sz, buy }]) newest last; the first call has the recent trades
      trades(b, q, onTrades, onStatus) {
        let stop = null, stopped = false;
        this.coin(b, q).then(async (coin) => {
          if (stopped) return;
          const map = (x) => ({ t: x.time, px: +x.px, sz: +x.sz, buy: x.side === 'B', id: x.tid });
          try { const r = await hlPost(this, { type: 'recentTrades', coin }); if (!stopped && Array.isArray(r)) onTrades(r.map(map).sort((a, c) => a.t - c.t)); } catch (e) { /* the stream still comes */ }
          if (stopped) return;
          stop = socket('wss://api.hyperliquid.xyz/ws', {
            onOpen: (send) => send({ method: 'subscribe', subscription: { type: 'trades', coin } }),
            onMessage: (m) => { if (m.channel === 'trades' && Array.isArray(m.data)) onTrades(m.data.filter((x) => x.coin === coin).map(map)); },
            onStatus, ping: { every: 30000, msg: { method: 'ping' } },
          });
        }, (e) => onStatus && onStatus('error', e.message));
        return () => { stopped = true; if (stop) stop(); };
      },
      // every market's prices come in one reply; keep it a few seconds for watchlists with many symbols
      ctxCache: {},
      async contexts(dex) {
        const k = dex || '', c = this.ctxCache[k];
        if (c && Date.now() - c.t < 3000) return c.p;
        const p = hlPost(this, spot ? { type: 'spotMetaAndAssetCtxs' } : dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }).then(([meta, ctxs]) => {
          const by = {};
          if (spot) for (const x of ctxs) by[x.coin] = x;
          else meta.universe.forEach((u, i) => { by[u.name] = ctxs[i]; });
          return by;
        });
        this.ctxCache[k] = { t: Date.now(), p };
        p.catch(() => { delete this.ctxCache[k]; });
        return p;
      },
      async ticker(b, q) {
        const coin = await this.coin(b, q), dex = !spot && coin.includes(':') ? coin.split(':')[0] : null;
        const x = (await this.contexts(dex))[coin];
        if (!x) throw err(`Hyperliquid: no price for ${b}/${q}`);
        const c = +(x.midPx || x.markPx), t = { c, o: +x.prevDayPx || c, vq: +x.dayNtlVlm };
        if (!spot) {
          // funding is paid every hour on Hyperliquid
          const hr = 3600e3;
          Object.assign(t, { funding: +x.funding, fundingHours: 1, nextFunding: Math.ceil(Date.now() / hr) * hr, mark: +x.markPx, index: +x.oraclePx, oiValue: +x.openInterest * +x.markPx });
        }
        return t;
      },
    };
  }
  const HYPERLIQUID = hyperliquid(false);
  const HYPERLIQUIDS = hyperliquid(true);

  const EXCHANGES = { BYBIT, OKX, BITGET, KUCOIN, GATE, MEXC, HTX, KRAKEN, COINBASE, BITFINEX, BITSTAMP, BINANCEF, BYBITF, OKXF, BITGETF, GATEF, MEXCF, HYPERLIQUID, HYPERLIQUIDS };
  const ID_RE = /^(BYBIT|OKX|BITGET|KUCOIN|GATE|MEXC|HTX|KRAKEN|COINBASE|BITFINEX|BITSTAMP|BINANCEF|BYBITF|OKXF|BITGETF|GATEF|MEXCF|HYPERLIQUID|HYPERLIQUIDS):([A-Z0-9.]+)\/([A-Z0-9.]+)$/;
  function parse(sym) {
    const m = ID_RE.exec(sym || '');
    return m ? { ex: EXCHANGES[m[1]], b: m[2], q: m[3] } : null;
  }

  // Timeframes an exchange doesn't offer are built from smaller candles by data.js (history / stream).
  const bucketOf = MD.bucketOf;

  // ---------------------------------------------------------------- symbol lists & search
  const lists = {}, loaded = {}, clsMap = {};
  // spot tokens of stocks (xStocks such as TSLAX, Ondo's TSLAON) on crypto exchanges: a ticker some exchange
  // lists as a stock, plus X or ON, and not a coin Binance trades (AVAX is not Avista)
  let coinBases = null;
  const SHORT_TICKERS = new Set(['V', 'MA', 'KO', 'GE', 'BA', 'PG', 'MO', 'HD', 'GS', 'MS', 'JD', 'MU', 'PM', 'T', 'C', 'F']);
  function markTokenized() {
    const stocks = new Set();
    for (const l of Object.values(loaded)) for (const p of l) if (p.cls === 'stock') stocks.add(p.base.replace(/^[A-Z]+\./, ''));
    if (!stocks.size || !coinBases) return;
    for (const [exId, l] of Object.entries(loaded)) {
      if (EXCHANGES[exId].futures) continue;
      for (const p of l) {
        if (p.cls) continue;
        const m = /^([A-Z0-9]{1,6}?)(X|ON)$/.exec(p.base);
        if (!m || !stocks.has(m[1]) || coinBases.has(p.base)) continue;
        // short tickers clash with coin names (SOON, LION, TMX): only the big ones, and only as xStocks (KOX, VX)
        if (m[1].length < 3 && !(m[2] === 'X' && SHORT_TICKERS.has(m[1]))) continue;
        p.cls = 'stock'; p.label = `Tokenized ${m[1]}`; p.alt = m[1];
        clsMap[p.id] = 'stock';
      }
    }
  }
  function pairs(exId) {
    if (!lists[exId]) {
      if (!coinBases) MD.allSymbols().then((all) => { coinBases = new Set(); for (const x of all) { const s = splitBinance(x); if (s) coinBases.add(s.base); } markTokenized(); }).catch(() => { coinBases = new Set(); });
      lists[exId] = EXCHANGES[exId].pairs().then((ps) => {
        const seen = new Set(), out = [];
        for (const [b, q, alias, cls0] of ps) {
          const B = String(b).toUpperCase(), Q = String(q).toUpperCase(), id = `${exId}:${B}/${Q}`;
          if (!/^[A-Z0-9.]+$/.test(B) || !/^[A-Z0-9.]+$/.test(Q) || seen.has(id)) continue;
          seen.add(id);
          const cls = cls0 !== undefined ? cls0 : classify(B, null);
          out.push({ id, base: B, quote: Q, key: B + Q, alt: alias ? String(alias).toUpperCase() : B.replace(/^\d+/, ''), cls, label: classLabel(B, cls) }); // alt: PEPE for futures' 1000PEPE (or the exchange's own alias)
          clsMap[id] = cls;
        }
        loaded[exId] = out;
        markTokenized();
        return out;
      }).catch((e) => {
        // blocked here (country, or no server for KuCoin): don't ask again for a while
        setTimeout(() => { delete lists[exId]; }, e.geo || e.needsServer ? 10 * 60e3 : 0);
        throw e;
      });
    }
    return lists[exId];
  }
  // the usual quote currencies first: US dollar on Kraken and Coinbase, USDT elsewhere
  const QUOTE_RANK = ['USDT', 'USD', 'USDC', 'EUR', 'BTC', 'ETH'];
  function searchPairs(list, query) {
    const ex = list.length ? EXCHANGES[list[0].id.split(':')[0]] : null;
    const order = ex && ex.quotes ? [...ex.quotes, 'BTC', 'ETH'] : QUOTE_RANK;
    const qrank = (x) => { const i = order.indexOf(x); return i < 0 ? 99 : i; };
    const q = String(query || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const hits = q ? list.filter((p) => p.key.startsWith(q) || p.base === q || (p.alt !== p.base && p.alt.startsWith(q))) : list.filter((p) => qrank(p.quote) < 3);
    return hits.sort((a, b) => (b.base === q) - (a.base === q) || qrank(a.quote) - qrank(b.quote) || a.key.length - b.key.length || a.key.localeCompare(b.key));
  }

  // ---------------------------------------------------------------- the same coin on every exchange
  // Binance symbols carry no separator, so split them by known quote currencies.
  const BINANCE_QUOTES = ['FDUSD', 'USD1', 'USDT', 'USDC', 'TUSD', 'BUSD', 'USDP', 'AEUR', 'DAI', 'USD', 'EUR', 'TRY', 'BRL', 'JPY', 'GBP', 'AUD', 'BIDR', 'IDR', 'UAH', 'ARS', 'ZAR', 'PLN', 'RON', 'MXN', 'COP', 'CZK', 'BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'TRX'];
  function splitBinance(sym) {
    for (const q of BINANCE_QUOTES) if (sym.endsWith(q) && sym.length > q.length) return { base: sym.slice(0, -q.length), quote: q };
    return null;
  }
  // base and quote of any crypto symbol (Binance or another exchange), or null for stocks, CSV, demo…
  function baseQuote(sym) {
    const s = parse(sym);
    if (s) return { base: s.b, quote: s.q };
    if (MD.isStock(sym) || MD.isBStock(sym) || /^(CSV:|DEMO)/.test(sym)) return null;
    return splitBinance(sym);
  }
  async function binanceTicker(sym) {
    const r = await MD.tickers24([sym]);
    if (!r.length) throw err('No price');
    return { c: r[0].c, o: r[0].o, vq: r[0].vq };
  }
  // For one coin: the best matching pair on each exchange (same quote if possible, else USDT/USD/USDC).
  async function samePairs(base, quote) {
    const prefs = [quote, 'USDT', 'USD', 'USDC'].filter((x, i, a) => x && a.indexOf(x) === i);
    const out = [];
    let binance = [];
    try { binance = await MD.allSymbols(); } catch (e) { /* offline */ }
    // (Binance's few …USD pairs are leftovers that barely trade)
    const bq = prefs.filter((q) => q !== 'USD').concat('FDUSD').find((q) => binance.includes(base + q));
    out.push({ ex: 'BINANCE', name: 'Binance', id: bq ? base + bq : null, quote: bq || null });
    await Promise.all(Object.keys(EXCHANGES).map(async (exId) => {
      let list = null, problem = null;
      try { list = await pairs(exId); } catch (e) { problem = e; }
      const p = list && prefs.map((q) => list.find((x) => x.base === base && x.quote === q)).find(Boolean);
      out.push({ ex: exId, name: EXCHANGES[exId].short || EXCHANGES[exId].name, id: p ? p.id : null, quote: p ? p.quote : null, problem });
    }));
    const order = ['BINANCE', ...Object.keys(EXCHANGES)];
    return out.sort((a, b) => order.indexOf(a.ex) - order.indexOf(b.ex));
  }
  function ticker(sym) {
    if (/^IB:/.test(sym || '') && MD.ibQuote) return MD.ibQuote(sym);
    if (/^CAP:/.test(sym || '') && MD.capQuote) return MD.capQuote(sym); // crypto market cap indices (cryptocap.js)
    const s = parse(sym);
    return s ? s.ex.ticker(s.b, s.q) : binanceTicker(sym);
  }

  // 'stock', 'forex', 'metal', 'commodity' or 'crypto' for any symbol (exchange lists that aren't loaded yet are
  // judged by the name: HIP-3 markets, gold tokens)
  function assetClass(sym) {
    const s = parse(sym);
    if (s) {
      if (clsMap[sym] !== undefined) return clsMap[sym] || 'crypto';
      if (s.ex.id === 'HYPERLIQUID' && s.b.includes('.')) return classify(s.b, 'tradfi');
      return classify(s.b, null) || 'crypto';
    }
    if (MD.isStock(sym)) {
      const name = MD.stockLabel(sym);
      if (!name.includes('/')) return 'stock';
      const b = name.split('/')[0];
      return METALS[b] ? 'metal' : COMMODITIES[b] ? 'commodity' : 'forex';
    }
    if (MD.isBStock && MD.isBStock(sym)) return 'stock';
    if (/^CAP:/.test(sym || '')) return 'crypto';
    const ib = /^IB:([A-Z]+):([A-Z0-9.]+):\d+$/.exec(sym || '');
    if (ib) return ibClass(ib[1], ib[2]);
    const bq = splitBinance(sym || '');
    return bq ? classify(bq.base, null) || 'crypto' : 'crypto';
  }
  const loadedPairs = () => loaded;
  // Interactive Brokers: by security type, and for futures and commodities by the underlying (ESZ6 -> ES)
  const FUT_METAL = /^(GC|MGC|SI|SIL|HG|MHG|PL|PA|QO|QI)$/, FUT_STOCK = /^(ES|MES|NQ|MNQ|YM|MYM|RTY|M2K|NKD|FDAX|FESX|VX|EMD)$/, FUT_FX = /^(6[ABCEJMNS]|M6[ABE]|E7|J7|DX)$/;
  function ibClass(sec, label) {
    if (sec === 'STK' || sec === 'IND') return 'stock';
    if (sec === 'CASH') return 'forex';
    if (sec === 'CRYPTO') return 'crypto';
    const root = sec === 'FUT' ? label.replace(/[FGHJKMNQUVXZ]\d{1,2}$/, '') : label;
    if (sec === 'CMDTY') return /^(XAU|XAG|XPT|XPD)/.test(root) ? 'metal' : 'commodity';
    return FUT_METAL.test(root) ? 'metal' : FUT_STOCK.test(root) ? 'stock' : FUT_FX.test(root) ? 'forex' : 'commodity';
  }
  const exchangeOf = (sym) => { const s = parse(sym); return s ? s.ex : null; };
  // "BTC/USD"; perpetual futures: "BTC/USDT PERP"
  const exDisplay = (sym) => { const s = parse(sym); return s ? `${s.b}/${s.q}${s.ex.futures ? ' PERP' : ''}` : null; };
  // name for messages and lists: "BTC/USD (Kraken)", "NVDAB", "AAPL", "BTCUSDT"
  function displayName(sym) {
    const s = parse(sym);
    if (s) return `${exDisplay(sym)} (${s.ex.name})`;
    if (MD.isBStock && MD.isBStock(sym)) return sym.replace(/USDT$/, '');
    return sym.replace(/^(CSV|TD):/, '').replace(/@.*$/, '');
  }
  const setProxy = (base) => { proxyBase = base; };


  // ---------------------------------------------------------------- order books and trades (Binance, Bybit)
  // A book is kept as two price → size maps, built from a snapshot and live changes, and handed out grouped:
  // the price step is the mid price rounded to `sigFigs` significant figures (× `mantissa`), as on Hyperliquid.
  const newBook = () => ({ bids: new Map(), asks: new Map() });
  function setLevels(map, levels) { for (const [p, q] of levels) { const px = +p, sz = +q; if (sz > 0) map.set(px, sz); else map.delete(px); } }
  function groupedBook(st, { sigFigs = 5, mantissa = null, levels = 20 } = {}, n = levels) {
    const bids = [...st.bids.entries()].sort((x, y) => y[0] - x[0]), asks = [...st.asks.entries()].sort((x, y) => x[0] - y[0]);
    if (!bids.length || !asks.length) return null;
    const mid = (bids[0][0] + asks[0][0]) / 2, tick = Math.pow(10, Math.floor(Math.log10(mid)) - sigFigs + 1) * (sigFigs === 5 && mantissa ? mantissa : 1);
    const group = (list, down) => {
      const out = [];
      for (const [px, sz] of list) {
        const k = +((down ? Math.floor(px / tick + 1e-9) : Math.ceil(px / tick - 1e-9)) * tick).toPrecision(12), last = out[out.length - 1];
        if (last && last[0] === k) { last[1] += sz; last[2]++; continue; }
        if (out.length >= n) break;
        out.push([k, sz, 1]);
      }
      return out;
    };
    return { bids: group(bids, true), asks: group(asks, false), t: Date.now() };
  }
  // hand the grouped book out at most 5 times a second
  function bookEmitter(st, opts, onBook) {
    let timer = null;
    return {
      emit() { if (!timer) timer = setTimeout(() => { timer = null; const g = groupedBook(st, opts); if (g) onBook(g); }, 200); },
      stop() { clearTimeout(timer); },
    };
  }

  // Binance (spot and USDⓈ-M futures): a 1,000-level snapshot plus the change stream, checked for gaps
  // (a gap means a new snapshot). Where the snapshot is blocked, the 20-level stream is used instead.
  function binanceBook({ wsDiff, wsTop, snapshot, futures, name }, opts, onBook, onStatus) {
    const st = newBook(), out = bookEmitter(st, opts, onBook);
    let stopped = false, ready = false, synced = false, lastU = 0, buffer = [], stopWs = null, loading = false;
    const apply = (ev) => {
      if (ev.u <= lastU) return true;
      const ok = synced ? (futures ? ev.pu === lastU : ev.U === lastU + 1) : futures ? ev.U <= lastU && ev.u >= lastU : ev.U <= lastU + 1 && ev.u >= lastU + 1;
      if (!ok) return false;
      setLevels(st.bids, ev.b);
      setLevels(st.asks, ev.a);
      lastU = ev.u;
      synced = true;
      return true;
    };
    const resync = async () => {
      if (loading || stopped) return;
      loading = true; ready = false; synced = false;
      try {
        const snap = await snapshot();
        if (stopped) return;
        st.bids.clear(); st.asks.clear();
        setLevels(st.bids, snap.bids); setLevels(st.asks, snap.asks);
        lastU = snap.lastUpdateId;
        ready = true;
        const queued = buffer; buffer = [];
        for (const ev of queued) if (!apply(ev)) { loading = false; return resync(); }
        out.emit();
      } catch (e) {
        if (stopped) return;
        // no snapshot here (blocked, or a web page without the Baizak Charts server): the top 20 levels, refreshed by the exchange
        if (stopWs) stopWs();
        stopWs = socket(wsTop, {
          onOpen: () => {},
          onMessage: (m) => { const b = m.bids || m.b, a = m.asks || m.a; if (!b || !a) return; st.bids.clear(); st.asks.clear(); setLevels(st.bids, b); setLevels(st.asks, a); out.emit(); },
          onStatus,
        });
      } finally { loading = false; }
    };
    stopWs = socket(wsDiff, {
      onOpen: () => { synced = false; buffer = []; resync(); },
      onMessage: (ev) => {
        if (ev.e !== 'depthUpdate') return;
        if (!ready) { buffer.push(ev); if (buffer.length > 500) buffer.shift(); return; }
        if (!apply(ev)) { buffer = [ev]; resync(); return; }
        out.emit();
      },
      onStatus,
    });
    void name;
    return () => { stopped = true; out.stop(); if (stopWs) stopWs(); };
  }
  // Binance trades: the latest ones first, then each one live (aggregated: one row per taker order and price)
  function binanceTrades({ ws, recent }, onTrades, onStatus) {
    let stopped = false, stop = null;
    const row = (x) => ({ t: x.T, px: +x.p, sz: +x.q, buy: !x.m, id: x.a });
    recent().then((r) => { if (!stopped && Array.isArray(r)) onTrades(r.map(row)); }, () => {});
    stop = socket(ws, { onOpen: () => {}, onMessage: (m) => { if (m.e === 'aggTrade') onTrades([row(m)]); }, onStatus });
    return () => { stopped = true; stop(); };
  }
  // Binance: older aggregated trades, walking back 1,000 at a time from now until `since` (or `maxPages`);
  // onChunk(trades) for each page, oldest first within it. Returns a stop function.
  function binanceTradeHistory(fetchPage, since, maxPages, onChunk, onDone) {
    let stopped = false;
    (async () => {
      let fromId = null, pages = 0;
      try {
        while (!stopped && pages < maxPages) {
          const r = await fetchPage(fromId);
          pages++;
          if (stopped || !Array.isArray(r) || !r.length) break;
          onChunk(r.map((x) => ({ t: x.T, px: +x.p, sz: +x.q, buy: !x.m, id: x.a })));
          if (r[0].T <= since || r[0].a <= 0) break;
          fromId = Math.max(0, r[0].a - 1000);
          await new Promise((res) => setTimeout(res, 120)); // gently: Binance weighs these requests
        }
        onDone && onDone(null, pages);
      } catch (e) { onDone && onDone(e, pages); }
    })();
    return () => { stopped = true; };
  }
  const BV_REST = 'https://data-api.binance.vision', BV_WS = 'wss://data-stream.binance.vision/ws/';
  const binanceSpotFlow = (sym) => ({
    book: (opts, onBook, onStatus) => binanceBook({
      wsDiff: `${BV_WS}${sym.toLowerCase()}@depth@100ms`, wsTop: `${BV_WS}${sym.toLowerCase()}@depth20@100ms`,
      snapshot: () => get({ name: 'Binance', cors: true }, `${BV_REST}/api/v3/depth?symbol=${sym}&limit=1000`), futures: false,
    }, opts, onBook, onStatus),
    trades: (onTrades, onStatus) => binanceTrades({ ws: `${BV_WS}${sym.toLowerCase()}@aggTrade`, recent: () => get({ name: 'Binance', cors: true }, `${BV_REST}/api/v3/aggTrades?symbol=${sym}&limit=100`) }, onTrades, onStatus),
    tradeHistory: (since, maxPages, onChunk, onDone) => binanceTradeHistory((fromId) => get({ name: 'Binance', cors: true }, `${BV_REST}/api/v3/aggTrades?symbol=${sym}&limit=1000${fromId !== null ? '&fromId=' + fromId : ''}`), since, maxPages, onChunk, onDone),
  });
  // Bybit (spot and perpetuals): a 200-level snapshot, then changes, on one WebSocket
  function bybitBook(ex, b, q, opts, onBook, onStatus) {
    const st = newBook(), out = bookEmitter(st, opts, onBook);
    let stop = null, stopped = false;
    ex.symbol(b, q).then((name) => {
      if (stopped) return;
      const topic = `orderbook.200.${name}`;
      stop = socket(`wss://stream.bybit.com/v5/public/${ex.futures ? 'linear' : 'spot'}`, {
        onOpen: (send) => send({ op: 'subscribe', args: [topic] }),
        onMessage: (m) => {
          if (m.topic !== topic || !m.data) return;
          if (m.type === 'snapshot') { st.bids.clear(); st.asks.clear(); }
          setLevels(st.bids, m.data.b || []);
          setLevels(st.asks, m.data.a || []);
          out.emit();
        },
        onStatus, ping: { every: 20000, msg: { op: 'ping' } },
      });
    });
    return () => { stopped = true; out.stop(); if (stop) stop(); };
  }
  function bybitTrades(ex, b, q, onTrades, onStatus) {
    let stop = null, stopped = false;
    const cat = ex.futures ? 'linear' : 'spot', row = (x) => ({ t: +(x.T || x.time), px: +(x.p || x.price), sz: +(x.v || x.size), buy: (x.S || x.side) === 'Buy', id: x.i || x.execId });
    ex.symbol(b, q).then(async (name) => {
      if (stopped) return;
      try { const j = await get(ex, `${ex.rest}/v5/market/recent-trade?category=${cat}&symbol=${name}&limit=100`); if (!stopped && j.retCode === 0) onTrades((j.result.list || []).map(row).sort((x, y) => x.t - y.t)); } catch (e) { /* the stream still comes */ }
      if (stopped) return;
      const topic = `publicTrade.${name}`;
      stop = socket(`wss://stream.bybit.com/v5/public/${cat}`, {
        onOpen: (send) => send({ op: 'subscribe', args: [topic] }),
        onMessage: (m) => { if (m.topic === topic && Array.isArray(m.data)) onTrades(m.data.map(row)); },
        onStatus, ping: { every: 20000, msg: { op: 'ping' } },
      });
    });
    return () => { stopped = true; if (stop) stop(); };
  }
  for (const ex of [BYBIT, BYBITF]) {
    ex.book = (b, q, opts, onBook, onStatus) => bybitBook(ex, b, q, opts, onBook, onStatus);
    ex.trades = (b, q, onTrades, onStatus) => bybitTrades(ex, b, q, onTrades, onStatus);
  }
  BINANCEF.book = (b, q, opts, onBook, onStatus) => binanceBook({
    wsDiff: `wss://fstream.binance.com/public/ws/${(b + q).toLowerCase()}@depth@100ms`, wsTop: `wss://fstream.binance.com/public/ws/${(b + q).toLowerCase()}@depth20@100ms`,
    snapshot: () => get(BINANCEF, `${BINANCEF.rest}/fapi/v1/depth?symbol=${b}${q}&limit=1000`), futures: true,
  }, opts, onBook, onStatus);
  BINANCEF.trades = (b, q, onTrades, onStatus) => binanceTrades({
    ws: `wss://fstream.binance.com/market/ws/${(b + q).toLowerCase()}@aggTrade`, recent: () => get(BINANCEF, `${BINANCEF.rest}/fapi/v1/aggTrades?symbol=${b}${q}&limit=100`),
  }, onTrades, onStatus);
  BINANCEF.tradeHistory = (b, q, since, maxPages, onChunk, onDone) => binanceTradeHistory((fromId) => get(BINANCEF, `${BINANCEF.rest}/fapi/v1/aggTrades?symbol=${b}${q}&limit=1000${fromId !== null ? '&fromId=' + fromId : ''}`), since, maxPages, onChunk, onDone);
  // the order book and trades of any symbol that has them: { unit, book(opts, onBook, onStatus), trades(onTrades, onStatus) }
  function flowFor(sym) {
    const s = parse(sym);
    if (s) return s.ex.book && s.ex.trades ? { unit: s.b.replace(/^[A-Z]+\./, ''), ex: s.ex.id, book: (o, cb, st) => s.ex.book(s.b, s.q, o, cb, st), trades: (cb, st) => s.ex.trades(s.b, s.q, cb, st),
      tradeHistory: s.ex.tradeHistory ? (since, n, cb, done) => s.ex.tradeHistory(s.b, s.q, since, n, cb, done) : null } : null;
    if (MD.isStock(sym) || /^(CSV:|DEMO)/.test(sym || '')) return null;
    const bq = splitBinance(sym);
    return bq ? { unit: bq.base, ex: 'BINANCE', ...binanceSpotFlow(sym) } : null;
  }

  // for other modules (derivatives data): a GET with the same CORS fallback, and Hyperliquid's info endpoint
  const getJSON = (url, name, cors = 'unknown') => get({ name, cors }, url);
  const hlInfo = (body) => hlPost(HYPERLIQUID, body);
  Object.assign(MD, { assetClass, loadedPairs, classLabel, METALS, flowFor, EXCHANGES, exchangeOf, exDisplay, displayName, exPairs: pairs, searchPairs, samePairs, baseQuote, ticker, setProxy, serverToken, getJSON, hlInfo, exSocket: socket });
  MD.registerSource((sym) => !!parse(sym), {
    tfs: (sym) => Object.keys(parse(sym).ex.tfs),
    history: (sym, tf, opts) => { const s = parse(sym); return s.ex.history(s.b, s.q, tf, opts); },
    stream: (sym, tf, onBar, onStatus) => { const s = parse(sym); return s.ex.stream(s.b, s.q, tf, onBar, onStatus); },
  });
})(typeof window !== 'undefined' ? window : globalThis);
