# Baizak Charts

A free, self-hosted charting app: live crypto, stocks, ETFs and forex, candles, drawing tools,
price alerts and **every indicator unlocked** — no account, no subscription, no limits
on how many indicators you stack.

**[Open the web version](https://eigenlayerovich.github.io/candela/)** ·
**[Documentation](https://eigenlayerovich.github.io/candela/docs/)** ·
**[Downloads](../../releases/latest)**

## Get it

| | |
|---|---|
| **Windows** 10/11 | `Baizak-Charts-Setup-x.y.z.exe` (installer) or `Baizak-Charts-x.y.z-portable.exe` from [Releases](../../releases/latest). Click *More info → Run anyway* the first time (the app isn't code-signed). |
| **Mac** (Apple silicon and Intel, macOS 12+) | `Baizak-Charts-x.y.z-mac.dmg` from [Releases](../../releases/latest), drag it into *Applications*, then *System Settings → Privacy & Security → Open Anyway* the first time. |
| **iPhone and iPad** | Build it from `ios/` with Xcode onto your own device ([how](https://eigenlayerovich.github.io/candela/docs/install.html#iphone-and-ipad-app)), or add the web version to the home screen. |
| **Browser**, computer or phone | [eigenlayerovich.github.io/candela](https://eigenlayerovich.github.io/candela/): nothing to install. |
| **Self-hosted** | `node server.js` (Node.js 18+), then open http://localhost:8000. The server also keeps alerts running with the browser closed. |

The desktop apps update themselves (*Update* in the notice at the top when a new version is out).

## What's in it

- **Markets**: Binance, Bybit, OKX, Bitget, KuCoin, Gate.io, MEXC, HTX, Kraken, Coinbase, Bitfinex,
  Bitstamp and Hyperliquid (spot and futures, public data, no account); stocks, ETFs and forex (Twelve Data or Interactive
  Brokers through IB Gateway, read-only); crypto market cap and dominance indices (TOTAL, TOTAL2, TOTAL3,
  OTHERS, BTC.D…) built from live prices.
- **Charts**: candles, Heikin Ashi, Renko, Kagi, Point & Figure, Line break, Range bars, footprint and TPO;
  any custom timeframe; layouts of up to 8 synced charts; drawing tools; 100+ indicators, on any timeframe.
- **Order flow and derivatives**: volume delta, order book and liquidity heatmaps, open interest, funding,
  liquidations, long/short ratios, a screener and the Market window.
- **Alerts**: price, indicator conditions, drawn lines, script markers and **screener alerts**; as
  notifications on the desktop, on your phone (ntfy) or in Telegram and Discord.
- **Practice and backtest**: Bar Replay, paper trading and the Strategy Tester.
- **Baizak Script**: write your own indicators, alerts and strategies.

Everything is explained in the **[documentation](https://eigenlayerovich.github.io/candela/docs/)**
(its source is in [`docs/`](docs/)).

## Building it

- Plain HTML and JavaScript, no build step: open `index.html`, or run `node server.js`.
- Desktop apps (Electron): `npm install`, then `npm start` to run it, `npm run dist:win` (on Windows) or
  `npm run dist:mac` (on a Mac) to package it into `dist/`.
- Every push to `main` builds and tests the Windows, Mac and iPhone apps (*Desktop build* workflow), publishes
  the Windows and Mac files on [Releases](../../releases/latest), and deploys the web version and the
  documentation to GitHub Pages (*Web version* workflow).
- How the code is laid out: [Reference → Files](https://eigenlayerovich.github.io/candela/docs/reference.html#files).
