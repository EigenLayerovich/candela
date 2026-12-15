/* Baizak Charts — AI connector (Model Context Protocol server).
 *
 * Lets an AI assistant you run yourself (Claude Desktop, Claude Code, Cursor, any MCP client) read your
 * market data, watchlists, charts and alerts, run indicators and Pine Script / Baizak Script on any
 * symbol, create and delete alerts, add indicators and drawings, and look at your charts. It can't trade:
 * there are no order tools at all (and Interactive Brokers stays read-only).
 *
 * Served by the alert server at  http://127.0.0.1:<port>/mcp  (Streamable HTTP, JSON replies), off until
 * you turn it on in the app (Help → Connect an AI assistant…). Every request needs the connector's own
 * access token (Authorization: Bearer …) and requests from web pages (with an Origin header) are refused,
 * so websites open in your browser can't use it. desktop/mcp-stdio.js bridges it for clients that only
 * start local programs (Claude Desktop).
 *
 * Tools that only need market data run in the server. Tools about your watchlists, charts and drawings
 * are passed to the open Baizak Charts window (it may be hidden in the tray) and answered there. */
'use strict';
const crypto = require('crypto');

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];

function createMcp(ctx) {
  const { MD, IND, CS, SCR, BT, AL, log, version } = ctx;

  // ---------------------------------------------------------------- helpers
  const fail = (msg) => { throw Object.assign(new Error(msg), { tool: true }); };
  const tfOf = (tf) => {
    const t = MD.normalizeTf(tf || '1h') || tf;
    if (!MD.ensureTf(t)) fail(`"${tf}" isn't a timeframe Baizak Charts knows. Use 1m, 5m, 15m, 30m, 1h, 4h, 1d, 1w, 1M or your own like 2h or 3d.`);
    return t;
  };
  const symOf = (s) => {
    const v = String(s || '').trim();
    if (!v || v.length > 60) fail('Give a symbol, e.g. BTCUSDT (Binance), BYBIT:ETH/USDT, BINANCEF:BTC/USDT (perpetual), CAP:TOTAL, or a stock like AAPL');
    return /^[a-z0-9]+$/i.test(v) ? v.toUpperCase() : v;
  };
  const clampN = (n, d, max) => Math.max(1, Math.min(max, Math.round(+n || d)));
  const iso = (t) => new Date(t).toISOString().replace('.000Z', 'Z');
  const r6 = (v) => (typeof v === 'number' && isFinite(v) ? +v.toPrecision(8) : v === v ? v : null);
  async function candles(symbol, timeframe, count) {
    const sym = symOf(symbol), tf = tfOf(timeframe);
    let bars;
    try { bars = await MD.history(sym, tf, { limit: Math.max(count, 300) }); } catch (e) { fail(`Couldn't get ${sym} ${tf} candles: ${e.message}`); }
    if (!bars || !bars.length) fail(`No ${tf} candles for ${sym}`);
    return { sym, tf, bars };
  }
  const findIndicator = (q) => {
    const s = String(q || '').toLowerCase().trim();
    return IND.DEFS.find((d) => d.id.toLowerCase() === s) || IND.DEFS.find((d) => d.name.toLowerCase() === s) || IND.DEFS.find((d) => (d.short || '').toLowerCase() === s)
      || IND.DEFS.find((d) => d.name.toLowerCase().includes(s));
  };
  function series(def, out, bars, count) {
    const n = bars.length, from = Math.max(0, n - count), rows = [];
    const lines = def.plots.filter((p) => p.style !== 'mark' && out[p.key]);
    for (let i = from; i < n; i++) {
      const row = { time: iso(bars[i].t) };
      for (const p of lines) row[p.name || p.key] = r6(out[p.key][i]);
      rows.push(row);
    }
    const markers = [];
    for (const p of def.plots.filter((x) => x.style === 'mark' && out[x.key])) {
      for (let i = n - 1; i >= 0 && markers.length < 30; i--) if (out[p.key][i]) markers.push({ marker: p.name || p.text || p.key, time: iso(bars[i].t), close: r6(bars[i].c) });
    }
    return { values: rows, markers: markers.sort((a, b) => (a.time < b.time ? 1 : -1)).slice(0, 20) };
  }
  const text = (obj) => ({ content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 1) }] });

  // ---------------------------------------------------------------- tools
  const S = (props, req = []) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
  const SYMBOL = { type: 'string', description: 'Symbol as Baizak Charts writes it: BTCUSDT (Binance spot), BINANCEF:BTC/USDT (Binance perpetual), BYBIT:ETH/USDT, OKX:SOL/USDT, HYPERLIQUID:BTC/USD, CAP:TOTAL or CAP:BTC.D (market cap, dominance), a stock like AAPL' };
  const TF = { type: 'string', description: 'Timeframe: 1m, 5m, 15m, 30m, 1h, 2h, 4h, 1d, 1w, 1M, or your own like 3h or 2d. Default 1h.' };
  const CHART = { type: 'integer', description: 'Which chart in the layout (1 = top left). Default: the active chart.' };
  const RO = { readOnlyHint: true, destructiveHint: false, openWorldHint: true };
  const TOOLS = [
    {
      name: 'get_price', title: 'Latest price', annotations: RO,
      description: 'The latest price of a symbol, with its change over the last 24 hours and the 24-hour high and low.',
      inputSchema: S({ symbol: SYMBOL }, ['symbol']),
      async run(a) {
        const { sym, bars } = await candles(a.symbol, '1h', 30);
        const last = bars[bars.length - 1], day = bars.slice(-24), first = day[0];
        return text({ symbol: sym, price: last.c, time: iso(last.t), change24h: r6(last.c - first.o), change24hPct: r6((last.c / first.o - 1) * 100), high24h: Math.max(...day.map((b) => b.h)), low24h: Math.min(...day.map((b) => b.l)), volume24h: r6(day.reduce((s, b) => s + (b.v || 0), 0)) });
      },
    },
    {
      name: 'get_candles', title: 'Candles (OHLCV)', annotations: RO,
      description: 'Recent candles of a symbol: time (UTC), open, high, low, close, volume. Newest last.',
      inputSchema: S({ symbol: SYMBOL, timeframe: TF, count: { type: 'integer', description: 'How many candles, newest last (1-1000, default 100)' } }, ['symbol']),
      async run(a) {
        const n = clampN(a.count, 100, 1000), { sym, tf, bars } = await candles(a.symbol, a.timeframe, n);
        return text({ symbol: sym, timeframe: tf, columns: ['time', 'open', 'high', 'low', 'close', 'volume'], candles: bars.slice(-n).map((b) => [iso(b.t), b.o, b.h, b.l, b.c, r6(b.v || 0)]) });
      },
    },
    {
      name: 'list_indicators', title: 'Built-in indicators', annotations: { readOnlyHint: true },
      description: 'The built-in indicators (id, name, inputs) that calculate_indicator and add_indicator understand, and the scripts saved in Baizak Charts.',
      inputSchema: S({ search: { type: 'string', description: 'Only indicators whose name contains this' } }),
      async run(a) {
        const q = String(a.search || '').toLowerCase();
        const list = IND.DEFS.filter((d) => !q || d.name.toLowerCase().includes(q) || d.id.includes(q)).map((d) => ({ id: d.id, name: d.name, inputs: (d.inputs || []).map((i) => `${i.key}=${i.def}`).join(', '), lines: d.plots.filter((p) => p.style !== 'mark').map((p) => p.name).join(', ') }));
        return text({ indicators: list, scripts: (ctx.scripts() || []).map((s) => s.name) });
      },
    },
    {
      name: 'calculate_indicator', title: 'Calculate an indicator', annotations: RO,
      description: 'Calculate a built-in indicator (RSI, MACD, EMA, Bollinger Bands, Supertrend, VWAP… see list_indicators) on any symbol and timeframe. Returns its values for the last candles.',
      inputSchema: S({
        symbol: SYMBOL, timeframe: TF, indicator: { type: 'string', description: 'Indicator id or name, e.g. rsi, macd, ema, bb, supertrend' },
        params: { type: 'object', description: 'Inputs to change, e.g. {"length": 21}. See list_indicators for the names.', additionalProperties: true },
        count: { type: 'integer', description: 'How many recent candles to return (default 20, max 500)' },
      }, ['symbol', 'indicator']),
      async run(a) {
        const def = findIndicator(a.indicator);
        if (!def) fail(`No built-in indicator called "${a.indicator}". Call list_indicators to see them.`);
        if (def.ext || def.live) fail(`${def.name} needs live data from the app; add it to a chart with add_indicator instead.`);
        const n = clampN(a.count, 20, 500), { sym, tf, bars } = await candles(a.symbol, a.timeframe, n + 300);
        const out = def.calc(bars, { ...IND.defaults(def), ...(a.params || {}) }) || {};
        return text({ symbol: sym, timeframe: tf, indicator: def.name, params: { ...IND.defaults(def), ...(a.params || {}) }, ...series(def, out, bars, n) });
      },
    },
    {
      name: 'run_script', title: 'Run a Pine Script or Baizak Script', annotations: RO,
      description: 'Run a TradingView Pine Script (v4-v6) or Baizak Script on any symbol and timeframe without adding it to a chart. Returns the values of its plots, when its markers / plotshape / alertcondition fired, and for a strategy the backtest results (net profit, win rate, drawdown, trades). Use it to check an idea or a strategy.',
      inputSchema: S({
        symbol: SYMBOL, timeframe: TF, code: { type: 'string', description: 'The whole script' },
        count: { type: 'integer', description: 'How many recent candles of values to return (default 20, max 300)' },
        candles: { type: 'integer', description: 'How many candles to run on (default 1000, max 5000)' },
      }, ['symbol', 'code']),
      async run(a) {
        let def;
        try { def = CS.compile(String(a.code || ''), 'mcp'); } catch (e) { fail(`The script doesn't compile: line ${e.line || '?'}: ${e.message}`); }
        const total = clampN(a.candles, 1000, 5000), n = clampN(a.count, 20, 300);
        const { sym, tf, bars } = await candles(a.symbol, a.timeframe, total);
        let out;
        try { out = def.calc(bars, IND.defaults(def), { symbol: sym, interval: MD.TF[tf] }) || {}; } catch (e) { fail(`The script stopped: ${e.line ? 'line ' + e.line + ': ' : ''}${e.message}`); }
        const res = { symbol: sym, timeframe: tf, script: def.name, language: def.pine ? 'Pine Script' : 'Baizak Script', candles: bars.length, ...series(def, out, bars, n) };
        if ((def.warnings || []).length) res.notes = def.warnings.map((w) => (w.line ? `line ${w.line}: ` : '') + w.msg);
        if (def.strategy && BT) {
          const r = BT.backtest(bars, out, def.strategy), s = r.stats;
          res.backtest = {
            netProfit: r6(s.netProfit), netProfitPct: r6(s.netProfitPct), trades: s.trades, winRatePct: r6(s.winRate), profitFactor: r6(s.profitFactor), maxDrawdownPct: r6(s.maxDrawdownPct), buyAndHoldPct: r6(s.buyHoldPct),
            settings: r.options, lastTrades: r.trades.slice(-10).map((t) => ({ side: t.dir > 0 ? 'long' : 'short', entry: iso(t.entryT), entryPrice: r6(t.entryPrice), exit: iso(t.exitT), exitPrice: r6(t.exitPrice), pnlPct: r6(t.pnlPct), reason: t.reason })),
            openTrade: r.openTrade ? { side: r.openTrade.dir > 0 ? 'long' : 'short', entry: iso(r.openTrade.entryT), entryPrice: r6(r.openTrade.entryPrice), pnlPct: r6(r.openTrade.pnlPct) } : null,
          };
        }
        return text(res);
      },
    },
    {
      name: 'screener', title: 'Futures screener', annotations: RO,
      description: 'Scan perpetual futures (Binance, Bybit, OKX or Hyperliquid): price change, relative volume, open interest change, funding, RSI and the open-interest signal (longs/shorts opening or closing). Pick a preset or sort by a column.',
      inputSchema: S({
        exchange: { type: 'string', enum: ['binance', 'bybit', 'okx', 'hyperliquid'], description: 'Default binance' },
        preset: { type: 'string', description: 'One of: ' + SCR.PRESETS.map((p) => p[0]).join('; ') },
        limit: { type: 'integer', description: 'Rows to return (default 20, max 100)' },
      }),
      async run(a) {
        const venue = { binance: 'BINANCEF', bybit: 'BYBITF', okx: 'OKXF', hyperliquid: 'HYPERLIQUID' }[String(a.exchange || 'binance').toLowerCase()] || 'BINANCEF';
        const preset = SCR.PRESETS.find((p) => p[0].toLowerCase() === String(a.preset || 'All markets').toLowerCase()) || SCR.PRESETS.find((p) => p[0].toLowerCase().includes(String(a.preset || '').toLowerCase())) || SCR.PRESETS[0];
        let rows;
        try { rows = await SCR.scanFor(venue, 100); } catch (e) { fail(`The ${venue} screener couldn't load: ${e.message}`); }
        const [name, test, col, desc] = preset;
        const list = rows.filter((r) => !test || test(r)).sort((x, y) => ((y[col] ?? -Infinity) - (x[col] ?? -Infinity)) * (desc ? 1 : -1)).slice(0, clampN(a.limit, 20, 100));
        const pick = (r) => ({ coin: r.coin, symbol: r.id, price: r6(r.last), chg1h: r6(r.chg1h), chg4h: r6(r.chg4h), chg24h: r6(r.chg24), turnover24h: r6(r.turnover), relVolume: r6(r.relvol), openInterest: r6(r.oi), oiChg1h: r6(r.oi1h), oiChg24h: r6(r.oi24h ?? r.oi24), funding8h: r6(r.fund8), rsi1h: r6(r.rsi), takerBuyPct1h: r6(r.buy1h), signal: r.signal || null });
        return text({ exchange: venue, preset: name, rows: list.map(pick) });
      },
    },
    {
      name: 'whale_positions', title: 'Large Hyperliquid positions', annotations: RO,
      description: 'Open positions of Hyperliquid\'s largest accounts on a coin (public on-chain data): side, size in dollars, entry price, liquidation price and leverage, biggest first. Shows where real liquidations sit.',
      inputSchema: S({ coin: { type: 'string', description: 'Coin, e.g. BTC, ETH, SOL, HYPE' }, limit: { type: 'integer', description: 'Positions to return (default 20, max 100)' } }, ['coin']),
      async run(a) {
        const coin = String(a.coin || '').trim().replace(/USDT?$|USDC$|PERP$/i, '').toUpperCase();
        if (!coin) fail('Give a coin, e.g. BTC');
        let list;
        try { list = await globalThis.CandelaWhales.forCoin(coin); } catch (e) { fail('Hyperliquid didn\'t answer: ' + e.message); }
        const L = list.filter((x) => x.side === 'long'), Sh = list.filter((x) => x.side === 'short'), sum = (xs) => r6(xs.reduce((s2, x) => s2 + x.value, 0));
        return text({ coin, accountsChecked: globalThis.CandelaWhales.TOP, longs: { count: L.length, value: sum(L) }, shorts: { count: Sh.length, value: sum(Sh) },
          positions: list.slice(0, clampN(a.limit, 20, 100)).map((x) => ({ side: x.side, value: r6(x.value), size: r6(x.size), entry: r6(x.entry), liquidation: r6(x.liq), leverage: x.lev, unrealizedPnl: r6(x.upnl), account: x.addr.slice(0, 6) + '…' + x.addr.slice(-4) })) });
      },
    },
    {
      name: 'news', title: 'Crypto news', annotations: RO,
      description: 'The latest crypto headlines (CoinDesk, Cointelegraph, Decrypt), the ones about a coin first, with links.',
      inputSchema: S({ coin: { type: 'string', description: 'Coin to look for, e.g. BTC, ETH, SOL (optional)' } }),
      async run(a) {
        let n;
        try { n = await globalThis.CandelaNews.news(String(a.coin || '').toUpperCase().replace(/USDT?$/, '')); } catch (e) { fail(e.message); }
        const f = (x) => ({ time: iso(x.t), source: x.source, title: x.title, link: x.link });
        return text({ coin: n.coin || null, aboutTheCoin: n.about.map(f), latest: n.latest.slice(0, 15).map(f) });
      },
    },
    {
      name: 'economic_calendar', title: 'Economic calendar', annotations: RO,
      description: 'This week\'s economic events (central banks, inflation, jobs…): time (UTC), currency, impact, forecast and previous value.',
      inputSchema: S({ impact: { type: 'string', enum: ['high', 'medium', 'all'], description: 'Smallest impact to include (default high)' }, currency: { type: 'string', description: 'Only one currency, e.g. USD' } }),
      async run(a) {
        let list;
        try { list = await globalThis.CandelaNews.calendar(); } catch (e) { fail(e.message); }
        const want = a.impact === 'all' ? null : a.impact === 'medium' ? ['High', 'Medium'] : ['High'];
        list = list.filter((e) => (!want || want.includes(e.impact)) && (!a.currency || e.country === String(a.currency).toUpperCase()));
        return text({ events: list.map((e) => ({ time: iso(e.t), currency: e.country, impact: e.impact, event: e.title, forecast: e.forecast || null, previous: e.previous || null, upcoming: e.t > Date.now() })) });
      },
    },
    {
      name: 'list_alerts', title: 'Your alerts', annotations: { readOnlyHint: true },
      description: 'The alerts running in the Baizak Charts alert server (price, line, zone, indicator-condition and script-marker alerts), and the most recent alerts that fired.',
      inputSchema: S({}),
      async run() {
        const db = ctx.db();
        const desc = (x) => (AL.isMarker(x) ? AL.markerTitle(x) : AL.isCond(x) ? AL.condTitle(x) : AL.isLine(x) ? AL.lineTitle(x) : x.kind === 'rect' ? `${x.symbol} zone ${x.box.bot}–${x.box.top}` : `${x.symbol} crossing ${x.price}${x.dir ? ' (' + x.dir + ')' : ''}`);
        return text({ alerts: db.alerts.map((x) => ({ id: x.id, alert: desc(x), active: !!x.active, fires: x.fires || 0, lastFired: x.lastFired ? iso(x.lastFired) : null })), recentlyFired: db.events.slice(0, 15).map((e) => ({ time: iso(e.t), message: e.message })) });
      },
    },
    {
      name: 'create_price_alert', title: 'Create a price alert', annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      description: 'Alert when the price of a symbol crosses a level. It runs in the alert server around the clock and notifies on the channels set up in Baizak Charts (phone, Telegram, Discord…). It never places orders.',
      inputSchema: S({ symbol: SYMBOL, price: { type: 'number' }, direction: { type: 'string', enum: ['up', 'down', 'either'], description: 'Crossing up, down, or either way (default)' } }, ['symbol', 'price']),
      async run(a) {
        if (!(+a.price > 0)) fail('price must be more than 0');
        const sym = symOf(a.symbol);
        let ref;
        try { const b = await MD.history(sym, '1m', { limit: 2 }); ref = b.length ? b[b.length - 1].c : undefined; } catch (e) { /* checked by the server */ }
        const al = await ctx.addAlert({ symbol: sym, price: +a.price, ...(a.direction === 'up' || a.direction === 'down' ? { dir: a.direction } : {}), ...(ref ? { refPrice: ref } : {}) });
        return text({ created: al.id, alert: `${sym} crossing ${al.price}${al.dir ? ' (' + al.dir + ')' : ''}`, currentPrice: ref ?? null });
      },
    },
    {
      name: 'create_indicator_alert', title: 'Create an indicator alert', annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      description: 'Alert when a built-in indicator line crosses (or is above/below) a value or the price, on a symbol and timeframe, e.g. RSI 14 on BTCUSDT 4h crossing down 30, or price crossing up EMA 200. Runs in the alert server around the clock.',
      inputSchema: S({
        symbol: SYMBOL, timeframe: TF, indicator: { type: 'string', description: 'Indicator id or name (see list_indicators)' },
        line: { type: 'string', description: 'Which of its lines, by name (e.g. "MACD", "Signal"); default its first line' },
        params: { type: 'object', additionalProperties: true, description: 'Indicator inputs, e.g. {"length": 14}' },
        condition: { type: 'string', enum: ['crossing', 'crossing_up', 'crossing_down', 'greater_than', 'less_than'] },
        value: { type: 'number', description: 'The level to compare with. Leave out to compare with the price.' },
        when: { type: 'string', enum: ['close', 'bar'], description: 'Check when the candle closes (default) or as soon as it happens' },
      }, ['symbol', 'indicator', 'condition']),
      async run(a) {
        const def = findIndicator(a.indicator);
        if (!def) fail(`No built-in indicator called "${a.indicator}"`);
        const lines = def.plots.filter((p) => p.style !== 'mark');
        const pl = a.line ? lines.find((p) => p.name.toLowerCase() === String(a.line).toLowerCase()) : lines[0];
        if (!pl) fail(`${def.name} has no line "${a.line}". Its lines: ${lines.map((p) => p.name).join(', ')}`);
        const op = { crossing: 'cross', crossing_up: 'crossup', crossing_down: 'crossdown', greater_than: 'gt', less_than: 'lt' }[a.condition];
        if (!op) fail('Unknown condition');
        const params = { ...IND.defaults(def), ...(a.params || {}) }, tf = tfOf(a.timeframe);
        const label = `${def.short || def.name} ${(def.inputs || []).filter((i) => typeof params[i.key] === 'number').map((i) => params[i.key]).join(' ')}`.trim() + (lines.length > 1 ? ' ' + pl.name : '');
        const al = await ctx.addAlert({ symbol: symOf(a.symbol), kind: 'cond', tf, left: { src: 'ind', type: def.id, key: pl.key, label, params }, op, right: typeof a.value === 'number' ? { src: 'value', value: a.value } : { src: 'price' }, when: a.when === 'bar' ? 'bar' : 'close', repeat: 'every' });
        return text({ created: al.id, alert: AL.condTitle(al) });
      },
    },
    {
      name: 'delete_alert', title: 'Delete an alert', annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
      description: 'Delete one of your alerts by its id (from list_alerts).',
      inputSchema: S({ id: { type: 'string' } }, ['id']),
      async run(a) { if (!ctx.deleteAlert(String(a.id))) fail(`No alert with id ${a.id}`); return text({ deleted: a.id }); },
    },
    // ---- these are answered by the Baizak Charts window
    app('get_watchlists', 'Your watchlists', 'Your watchlists: their names, sections and symbols, flags (colors) and notes.', S({}), true),
    app('add_to_watchlist', 'Add to a watchlist', 'Add a symbol to a watchlist (the current one by default), optionally under a section.', S({ symbol: SYMBOL, list: { type: 'string', description: 'Watchlist name (default: the one shown)' }, section: { type: 'string', description: 'Section name inside the list' } }, ['symbol'])),
    app('remove_from_watchlist', 'Remove from a watchlist', 'Remove a symbol from a watchlist (the current one by default).', S({ symbol: SYMBOL, list: { type: 'string' } }, ['symbol']), false, true),
    app('get_charts', 'Your charts', 'The charts on screen: layout, and for each chart its symbol, timeframe, chart type, indicators (with inputs and latest values) and drawings.', S({}), true),
    app('set_chart', 'Change a chart', 'Show another symbol and/or timeframe on a chart.', S({ symbol: SYMBOL, timeframe: TF, chart: CHART })),
    app('add_indicator', 'Add an indicator', 'Add a built-in indicator (see list_indicators) or one of your saved scripts to a chart.', S({ indicator: { type: 'string', description: 'Indicator id or name, or the name of a saved script' }, params: { type: 'object', additionalProperties: true }, chart: CHART }, ['indicator'])),
    app('remove_indicator', 'Remove an indicator', 'Remove an indicator from a chart by its name (as get_charts shows it).', S({ indicator: { type: 'string' }, chart: CHART }, ['indicator']), false, true),
    app('add_script', 'Save a script', 'Save a Pine Script or Baizak Script in Baizak Charts (it appears under My scripts) and add it to a chart.', S({ code: { type: 'string' }, add_to_chart: { type: 'boolean', description: 'Default true' }, chart: CHART }, ['code'])),
    app('draw', 'Draw on a chart', 'Add a drawing to a chart: horizontal line, horizontal ray, vertical line, trend line, ray, rectangle (zone), Fibonacci retracement, arrow, text, note, callout (two points: what it points at, then where the box goes), price note, pin, signpost, flag mark, price label or table (text: one row per line, columns split by |). Points are a time (ISO date or unix ms; default the latest candle) and a price.',
      S({
        type: { type: 'string', enum: ['horizontal_line', 'horizontal_ray', 'vertical_line', 'trend_line', 'ray', 'rectangle', 'fibonacci', 'arrow', 'text', 'note', 'callout', 'price_note', 'pin', 'signpost', 'flag_mark', 'price_label', 'table'] },
        points: { type: 'array', items: { type: 'object', properties: { time: { type: ['string', 'number'] }, price: { type: 'number' } }, additionalProperties: false }, description: 'One point for horizontal/vertical lines, text and the notes; two for the others (callout, price note, lines, zones)' },
        text: { type: 'string', description: 'For text, notes, callouts, pins, signposts and tables, or a label' }, color: { type: 'string', description: 'CSS color like #F5A623' }, chart: CHART,
      }, ['type', 'points'])),
    app('list_drawings', 'List drawings', 'The drawings on a chart\'s symbol (id, type, points, text).', S({ chart: CHART }), true),
    app('remove_drawing', 'Remove drawings', 'Remove a drawing by id (see list_drawings), or all drawings the assistant made on a chart with all_from_assistant.', S({ id: { type: 'string' }, all_from_assistant: { type: 'boolean' }, chart: CHART }), false, true),
    app('get_chart_image', 'Look at the charts', 'A picture (PNG) of the charts as they are on screen, with indicators and drawings, so you can see them.', S({ chart: CHART }), true),
  ];
  function app(name, title, description, inputSchema, readOnly = false, destructive = false) {
    return {
      name, title, description: description + ' Needs Baizak Charts open (the window may be hidden).', inputSchema,
      annotations: { readOnlyHint: readOnly, destructiveHint: destructive, openWorldHint: false },
      async run(a) {
        const r = await ctx.askApp(name, a || {});
        if (r && r.image) return { content: [{ type: 'image', data: r.image, mimeType: 'image/png' }, ...(r.caption ? [{ type: 'text', text: r.caption }] : [])] };
        return text(r);
      },
    };
  }
  const byName = new Map(TOOLS.map((t) => [t.name, t]));

  // ---------------------------------------------------------------- JSON-RPC
  async function handleMessage(msg) {
    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return msg && msg.id !== undefined ? rpcError(msg.id, -32600, 'Invalid request') : null;
    const isNote = msg.id === undefined || msg.id === null;
    const ok = (result) => (isNote ? null : { jsonrpc: '2.0', id: msg.id, result });
    switch (msg.method) {
      case 'initialize': {
        const want = msg.params && msg.params.protocolVersion;
        return ok({
          protocolVersion: PROTOCOLS.includes(want) ? want : PROTOCOLS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'baizak-charts', title: 'Baizak Charts', version },
          instructions: 'Baizak Charts is the user\'s own charting app. Use these tools to read market data, run indicators and Pine Script, and to read or change the user\'s watchlists, charts, drawings and alerts. There are no trading tools. Symbols: BTCUSDT for Binance spot, EXCHANGE:BASE/QUOTE for other exchanges (BYBIT:ETH/USDT), BINANCEF:BTC/USDT for perpetuals.',
        });
      }
      case 'notifications/initialized': case 'notifications/cancelled': return null;
      case 'ping': return ok({});
      case 'tools/list': return ok({ tools: TOOLS.map(({ run, ...t }) => t) });
      case 'tools/call': {
        const p = msg.params || {}, tool = byName.get(p.name);
        if (!tool) return rpcError(msg.id, -32602, `Unknown tool: ${p.name}`);
        try {
          log && log('AI connector:', p.name);
          return ok(await tool.run(p.arguments || {}));
        } catch (e) {
          if (!e.tool && !e.app) log && log('AI connector tool failed:', p.name, e);
          return ok({ content: [{ type: 'text', text: e.message || String(e) }], isError: true });
        }
      }
      case 'resources/list': return ok({ resources: [] });
      case 'prompts/list': return ok({ prompts: [] });
      default: return isNote ? null : rpcError(msg.id, -32601, `Method not found: ${msg.method}`);
    }
  }
  const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

  // POST /mcp: one JSON-RPC message or a batch; replies as JSON
  async function handle(req, res, body) {
    const msgs = Array.isArray(body) ? body : [body];
    const replies = [];
    for (const m of msgs) { const r = await handleMessage(m); if (r) replies.push(r); }
    if (!replies.length) { res.writeHead(202, { 'cache-control': 'no-store' }); return res.end(); }
    const out = JSON.stringify(Array.isArray(body) ? replies : replies[0]);
    const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
    if (msgs.some((m) => m && m.method === 'initialize')) headers['mcp-session-id'] = crypto.randomUUID();
    res.writeHead(200, headers);
    res.end(out);
  }
  return { handle, TOOLS };
}

module.exports = { createMcp };
