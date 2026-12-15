# Reference

The project's files, and the limits to know about.

## Files

- `js/chart.js`: canvas chart engine (panes, axes, rendering, crosshair, interaction)
- `js/glyphs.js`: the emojis, stickers and icons for the smiley button, and how each is drawn
- `js/drawings.js`: the drawing tools (each tool's points and how it's drawn; also used for selecting them)
- `js/indicators.js`: indicator math + definitions
- `js/script.js`: Baizak Script: lexer, parser, checker, interpreter, built-in functions
- `js/pine.js`, `js/pine-lib.js`, `js/pine-run.js`: the Pine Script engine (parser; the ta/math/str/array/drawing
  library; compiler, per-candle runtime, strategy orders and drawing of labels, lines, boxes and tables)
- `js/alerts-core.js`: alert rules shared by the browser and the server
- `js/backtest.js`: the Strategy Tester's backtest engine
- `js/paper.js`: paper trading: accounts, orders, fills, P&L
- `js/derivs.js`: open interest, funding and long/short history, liquidations, funding across exchanges
- `js/screener.js`: the screener and market matrix data; `js/flowrec.js`: trades and order books recorded for
  footprints and the liquidity heatmap
- `js/data.js`: Binance REST/WebSocket, Twelve Data, demo feed, CSV parser
- `js/whales.js`: large Hyperliquid positions; `js/news.js`: news headlines and the economic calendar;
  `chartpng.js`: the chart pictures in Telegram alerts
- `js/exchanges.js`: Bybit, OKX, Bitget, KuCoin, Gate.io, MEXC, HTX, Kraken, Coinbase, Bitfinex, Bitstamp, Binance and
  Bybit futures, and building missing timeframes
- `server.js`: the alert server (also serves the app)
- `ibkr.js`: the server's connection to IB Gateway (Interactive Brokers); `js/ibkr.js` is the app's side
- `mcp.js`: the AI connector (an MCP server inside the alert server); `desktop/mcp-stdio.js` bridges it for
  Claude Desktop, and `js/app-ai.js` answers its requests about watchlists, charts and drawings in the app
- `desktop/`: the Windows and Mac app (Electron): `main.js` (window, tray, notifications, updates),
  `preload.js`, `sync.js` (cloud folder sync), `macupdate.js` (the Mac app replacing itself with an update), icons
- `ios/`: the iPhone and iPad app (Xcode): `WebViewController.swift` (the page and what it can ask of the
  phone), `LocalScheme.swift` (serves the app, relays market data), `CloudSync.swift` (cloud folder sync)
- `js/app-*.js`: the app shell, in 16 files loaded in order, with `js/i18n.js` (the interface languages) after core (core, slots, layout-ui, toolbar-dialogs, search,
  indicators-ui, scripts, watchlist-market, flow, alerts, trading, server, backup, ai, news, boot): chart layouts and sync,
  the top bar, dialogs, watchlist, Market window, alerts, paper trading, Strategy Tester, backup and cloud
  sync, the phone layout

## Limits

- Stocks and forex need a free Twelve Data key, and its free plan limits how often charts can refresh
  (every minute or two, slower with many stock charts open). There is no pre-market or after-hours data.
- KuCoin, MEXC and Bitfinex need the Windows app or `node server.js`; Bybit is unavailable where Bybit
  blocks access (e.g. the US); Kraken charts stop at 720 candles back, HTX charts at 2,000.
- Without the server, alerts only run while the tab is open. With it, the server has to stay running.

## Help and reporting a problem

The **?** button in the top bar (on a phone: *More → Help*) opens this documentation, the keyboard
shortcuts, what's new in each version, and **Report a problem**.

*Report a problem* puts together what helps track a problem down: the Baizak Charts version and which app
it is, the system, the window size, the active chart, whether the alert server is connected, and the last
errors the app ran into (in the Windows and Mac apps also the end of the update log). You see the whole
report before it goes anywhere, and nothing is sent by itself: **Copy** it into a message, **Save** it as a
file, or **Open a GitHub issue** with it filled in (needs a free GitHub account). API keys, tokens,
passwords and your user name are taken out of it.
