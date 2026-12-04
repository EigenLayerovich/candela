# Markets and data

Crypto exchanges, stocks and forex, Interactive Brokers, crypto market cap and dominance, saved candles.

## Crypto exchanges: Binance, Bybit, OKX, Bitget, KuCoin, Gate.io, MEXC, HTX, Kraken, Coinbase, Bitfinex, Bitstamp, Hyperliquid (+ futures)

Binance is the default. Charts, watchlist, comparisons and alerts also work with **Bybit, OKX, Bitget,
KuCoin, Gate.io, MEXC, HTX, Kraken, Coinbase, Bitfinex and Bitstamp** spot markets: public data, no account or key.

- **Symbol search**: the chips under the search box pick where to look: *All*, one exchange, or
  *Stocks & forex*. *All* shows the best matches on every exchange once you type. Exchange symbols show
  as `BTC/USD` with a small tag (`BY` Bybit, `OK` OKX, `BG` Bitget, `KC` KuCoin, `GT` Gate.io,
  `MX` MEXC, `HX` HTX, `KR` Kraken, `CB` Coinbase, `BF` Bitfinex, `BS` Bitstamp, `HL` Hyperliquid, `HLS` Hyperliquid spot); the chart title
  names the exchange.
- **Across exchanges** (side panel, under the watchlist): the chart's coin on every exchange, with the
  last price, 24h change and the difference from the chart you're looking at, refreshed every 15
  seconds. Click a row to open that market. Handy for spotting premiums and gaps between exchanges.
  The **Exchanges** button in the top bar shows or hides it.
- **Every timeframe works everywhere.** Where an exchange lacks one (Coinbase has no 4H, Kraken no 2H,
  Gate.io no 2H or weekly; HTX's daily candles start at 16:00 UTC, so its days and weeks are built too), Baizak Charts builds it from smaller candles. Weeks start on Monday on every exchange.
- **Live updates**: WebSocket on Bybit, OKX, Bitget, Gate.io, HTX, Kraken and Bitfinex; Coinbase and Bitstamp build the current candle from live trades;
  KuCoin and MEXC refresh every 3–4 seconds.
- **Alerts** (price, conditions, drawn lines and script markers) work on every exchange, in the browser and on the alert server.

Things to know:

- **KuCoin, MEXC and Bitfinex** don't let web pages load their data, so they work in the **Windows app** or when
  you open Baizak Charts from `node server.js` (the server relays their public market data, nothing else). In a
  plain browser tab it says so.
- **Bybit** blocks some countries, including the US. Where it's blocked, the search and the panel say
  so; elsewhere it works like the others.
- **Kraken** only gives the latest 720 candles of each timeframe (e.g. 30 days of 1H), and **HTX** the
  latest 2,000 (daily and weekly charts reach back about 330 days), so you can't scroll back further there.
- **Bitstamp** works in every version, the web version included, with history back to 2011 for BTC/USD. Its
  perpetual futures aren't included (spot only).
- Bitfinex calls Tether **UST** and USD Coin **UDC**; Baizak Charts shows them as USDT and USDC.
- Coinbase's candle history can lag a minute behind; the live feed fills in the current candle.


### Perpetual futures: Binance and Bybit

USDT- and USDC-margined perpetual futures from **Binance Futures** and **Bybit Futures** (Binance's list
includes its stock and commodity "TradFi" perpetuals). Pick the *Binance Futures* or *Bybit Futures*
chip in the symbol search; they show as `BTC/USDT PERP`. Everything works on them as on spot: every
timeframe (custom ones too), indicators, watchlist, comparisons, alerts.

- Under the chart title: the **funding rate** and time to the next funding, **mark** and **index** price,
  and **open interest** (in dollars), refreshed every 15 seconds.
- The *Across exchanges* panel lists the perpetuals too ("Binance perp", "Bybit perp"), so you can see
  the premium of the perpetual over spot at a glance.
- Both exchanges block some countries, including the US. Where they're blocked, the search and the panel
  say so.
- If the live feed stops (some networks block it), Baizak Charts switches to refreshing every 4 seconds.

### Stocks, forex, metals and commodities on crypto exchanges

Many crypto exchanges list **perpetuals that track stocks, ETFs, stock indices, currencies, metals and
energy** (USDT-settled, trading around the clock), and some list **tokenized stocks** (xStocks such as
TSLAX, Ondo tokens such as TSLAON). Baizak Charts shows them all, live and free, from Binance Futures,
Hyperliquid (HIP-3 markets), Bitget, OKX, Gate.io and MEXC Futures (MEXC needs the Windows app or
`node server.js`), with funding, mark and index price and open interest under the title.

The symbol search sorts every market by kind:

- **Stocks**: Binance bStocks, Twelve Data stocks and ETFs (with a key), stock, ETF and index
  perpetuals, and tokenized stocks.
- **Forex**: currency perpetuals (EURUSD, USDJPY, DXY…) and Twelve Data forex.
- **Metals**: gold, silver, platinum, palladium, copper and aluminum (plus nickel, lead, zinc, and gold
  ETFs and gold tokens such as PAXG and XAUT) from every exchange that lists them, and Twelve Data's metals.
  Search "gold" or "XAU" either way.
- **Commodities**: crude oil (WTI, Brent) and natural gas.
- The exchange chips (Binance, Bitget Futures, Hyperliquid…) list crypto only.

These perpetuals are derivatives priced by each exchange, not shares or the metal itself: they track the
real market but can drift from it, especially when the real market is closed.

### Hyperliquid

Pick the *Hyperliquid* chip in the symbol search for its perpetuals, or *Hyperliquid Spot* for spot pairs
(HYPE/USDC and the rest). No account or key, it works in a plain browser tab too, with live updates.

- **Perpetuals** show as `BTC/USDC PERP`. Under the title: the funding rate (Hyperliquid pays funding
  **every hour**, so the rate is per hour), mark and oracle (index) price, and open interest.
- **HIP-3 markets**, the perpetuals other teams run on Hyperliquid (stocks, indexes and commodities
  such as TSLA, NVDA or GOLD), are included. They're written with the market's name in front, e.g.
  `XYZ.TSLA/USDC PERP` for Hyperliquid's `xyz:TSLA`; searching `TSLA` finds them.
- Coins Hyperliquid trades in thousands show their real names: `KPEPE` is Hyperliquid's kPEPE (1,000 PEPE);
  searching `PEPE` finds it.
- Hyperliquid gives the latest **5,000 candles** of each timeframe (about 3½ days of 1-minute candles,
  7 months of 1H, years of daily), so you can't scroll further back than that. 6H is built from smaller
  candles.
- Watchlist, comparisons, *Across exchanges* ("Hyperliquid perp" and "Hyperliquid spot"), alerts (also on
  the alert server), paper trading and every indicator work as on the other exchanges.
- **Order book and trades** (also on Binance, Binance Futures, Bybit and Bybit Futures charts, see *Order book
  and trades* below): on a Hyperliquid chart the **Book** button (top bar) opens a column next to
  the chart with the live order book (12 levels a side, sizes, running totals and depth bars, the spread,
  and the bid/ask balance; group prices by 1, 2, 5, 10, 100…) and a **Trades** tab with every trade as it
  happens (buys green, sells red, big trades highlighted from a size you pick, and the last minute's buy
  and sell volume). Sizes in the coin or in dollars. Click a price in the book to place a paper order there.
- Hyperliquid limits how many requests one computer makes per minute; if a burst hits the limit, Baizak Charts
  waits a moment and tries again.

## Stocks, ETFs and forex

There are two sources, and the symbol search shows both.

### Binance bStocks: free, live, no key

Binance lists about 110 tokenized US stocks and ETFs ("bStocks", e.g. `NVDAB`, `TSLAB`, `AAPLB`, `SPYB`,
`QQQB`), each backed 1:1 by a real share. They trade as ordinary Binance pairs, so Baizak Charts charts them
like crypto: live over WebSocket, every timeframe, no key and no request limits. Search for the ticker
(`NVDA`) and pick the *bStocks* result.

What to keep in mind (measured for AAPL over six weeks):

- **Price**: during US market hours it tracks the real stock closely (typically within about 0.1%,
  at worst about 0.5%).
- **Nights and weekends**: bStocks keep trading while the stock market is closed, so those candles are
  Binance prices, not the stock's. They can drift a few percent before the market reopens.
- **Volume** is only Binance trading (a tiny fraction of the real stock's), so volume bars and
  volume-based indicators (VWAP, OBV, MFI) don't reflect the stock market.
- **History** starts at the Binance listing (mid-2026), so long averages like a 200-day MA aren't
  available yet.
- Only the listed tickers are covered. Binance restricts *trading* bStocks in some countries (including
  the US); the market data Baizak Charts reads is public.

### Twelve Data: the real exchange data (free key)

For the actual exchange prices and volume, any US stock or ETF, forex, and decades of history, use
[Twelve Data](https://twelvedata.com/pricing). Its free plan needs an API key:

1. Sign up at twelvedata.com (free) and copy your API key from the dashboard.
2. In Baizak Charts, search for a stock (e.g. `AAPL`, `SPY`, `EUR/USD`) and pick it; the first time, Baizak Charts
   asks for the key (also under *Symbol search → Stock data…*). *Check key* confirms it works.
3. Just trying it out? *Use the demo key* works for AAPL and EUR/USD only.

Stocks work everywhere crypto does: multi-chart layouts, indicators and scripts, comparison (e.g. AAPL
vs BTC), the watchlist, and alerts, including on the alert server.

**About the free plan.** It allows 8 requests a minute and 800 a day, so Baizak Charts budgets them:

- Loading a chart or older history costs one request (up to 5,000 bars).
- Open stock charts refresh every minute or two while the market is open (the status at the top
  right says how often), spread out so all open charts together stay within the daily limit, and only
  occasionally while the market is closed. Forex trades around the clock on weekdays.
- Chart loads come first; live updates next; watchlist prices and background alerts last.
- The alert server checks stock alerts every few minutes (marker alerts on closed bars every 2 minutes,
  price alerts against each minute's high and low, so a quick spike still counts).
- If you have a paid Twelve Data plan, raise the limits under *Stock data… → Plan limits*.

Timeframes for stocks: 1m, 5m, 15m, 30m, 1H, 2H, 4H, 1D, 1W (3m, 6H, 12H and 3D are crypto only).
US listings work on the free plan; other exchanges may need a paid Twelve Data plan. The free plan
is meant for personal use.

### Interactive Brokers (your IBKR account, through IB Gateway)

With an Interactive Brokers account, Baizak Charts can chart stocks, ETFs, indices, futures, forex and
metals with IBKR's data, live. It works in the Windows app or with `node server.js`, on the computer
where IB Gateway runs. Baizak Charts only reads prices: it connects to IB Gateway's API, never sees your
password, and has no way to place orders (tick *Read-Only API* to be sure).

1. Install **IB Gateway** (the "stable" version) from interactivebrokers.com. Start it and log in with
   *IB API* and *Live Trading* selected.
2. In IB Gateway: *Configure → Settings → API → Settings*: tick **Read-Only API**; the socket port is
   **4001** (paper trading: 4002). Leave *Allow connections from localhost only* ticked (further down
   the same page). IB Gateway's API is always on; in TWS also tick *Enable ActiveX and Socket Clients*.
3. *Configure → Settings → Lock and Exit*: choose **Auto restart**, so it survives IBKR's daily restart
   (you log in again once a week).
4. In Baizak Charts: *Symbol search → Interactive Brokers…* (or *Alert server → Interactive Brokers*): tick
   *Use Interactive Brokers* and *Save & test*. Then search under the **Interactive Brokers** tab, or
   under Stocks, Forex, Metals and Commodities, where IBKR results come first.

Searching `ES`, `NQ`, `GC` or `CL` also offers the front-month future. Every timeframe from 1m to 1M
works (others are built from those), with history to scroll back through, live updates, the
watchlist, comparisons, paper trading and alerts (the alert server checks IBKR alerts too).

**Market data.** Without subscriptions IBKR still gives free real-time US stock quotes (Cboe One and
IEX), forex and metals; other markets show delayed data. Full US exchange data is the "US Securities
Snapshot and Futures Value Bundle" in Client Portal (about $10 a month, waived with $30 of monthly
commissions); futures need their exchange's subscription.

**Limits.** IBKR allows about 60 history requests every 10 minutes and usually 100 live symbols at
once (watchlist rows count); Baizak Charts queues and caches requests. You can only be logged in to IBKR in
one place: logging in on your phone or in TWS with the same username logs IB Gateway out. A second
username for the same account avoids that. TWS works instead of IB Gateway too (ports 7496 live,
7497 paper).

## Crypto market cap and dominance (TOTAL, TOTAL2, BTC.D…)

Baizak Charts calculates crypto market-cap indices the way TradingView builds its `CRYPTOCAP` symbols.
They're under the **Market cap** chip in the symbol search, or type `TOTAL`, `OTHERS`, `BTC.D`,
`dominance`:

| Symbol | What it is |
|---|---|
| TOTAL | the combined market cap of the top 125 coins |
| TOTAL2 / TOTAL3 | without BTC / without BTC and ETH |
| OTHERS | without the top 10 |
| TOTALE50 / TOTALE100 | coins ranked 51–125 / 101–125 |
| BTC.D, ETH.D, USDT.D, USDC.D, OTHERS.D, TOTAL2.D, TOTAL3.D | dominance: that part ÷ TOTAL × 100 |
| SOL, SOL.D (any of the 125) | one coin's market cap, or its dominance |

TOTAL and BTC.D are at the top of the watchlist to start with (remove them like any symbol).

How it's built: a coin's market cap is its price × circulating supply. The 125 coins and their supply
come from CoinGecko (CoinPaprika if CoinGecko can't be reached): the biggest coins that trade on an
exchange Baizak Charts supports (funds, tokenized securities and stocks aren't coins and are left out).
Prices come from those exchanges' candles, Binance first, so every timeframe works, with indicators,
drawings, the watchlist and alerts (also on the alert server). Live values update every 20 seconds.

Differences from TradingView's numbers: history uses today's circulating supply (close for most coins,
since supply changes slowly), except the big stablecoins, whose market-cap history comes from CoinGecko
because their supply changes a lot; and today's 125 coins are used for the whole history, while
TradingView adds and drops coins as they enter or leave its top 125. The first chart takes a little
while (it adds up 125 coins); the coin list is then remembered.

## Faster charts: candles saved on the device

Every chart's candles are saved on your device (in the browser's storage; in the apps, with your other
data). A chart you opened before shows at once: only the candles since then are downloaded, and
scrolling back reads saved candles first. The market-cap indices (TOTAL, BTC.D…) benefit most: their
125 coins load from the device and the newest values come from live prices. Up to 10,000 candles per
symbol and timeframe are kept, for the 800 charts used most recently. *Chart settings → Candles saved on
this device → Clear* empties it.
