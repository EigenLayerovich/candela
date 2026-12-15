# Order flow and derivatives

Volume delta, smart-money indicators, the order book, open interest, funding, liquidations and the Market window.

## Order flow and smart-money indicators

- **Volume Delta**: buy volume minus sell volume for each candle. **Cumulative Volume Delta (CVD)**: the
  running total, optionally restarting each day, week or month. On Binance (spot and futures) these use the
  exchange's real taker-buy volume. Other exchanges don't publish it per candle, so there it is estimated
  from where each candle closed in its range; that estimate only roughly follows real buying and selling.
- **Volume Profile (Visible Range)**: the volume traded at each price over the candles on screen, split into
  buying and selling, with the point of control (busiest price) and the value area (70% of the volume, set
  in its inputs). It updates as you scroll and zoom.
- **Fair Value Gaps**: three-candle gaps where the first candle's high and the third candle's low don't
  overlap (or the reverse). Shown as boxes until the price fills them (at the far edge, the middle or the
  near edge; your choice), with a minimum size and how many to show.
- **Order Blocks**: when a close breaks the last swing high, the lowest down candle since that swing is a
  bullish block (the reverse for bearish blocks). Shown until a candle closes through it.
- **Liquidity Levels**: swing highs (buy-side liquidity, BSL) and swing lows (sell-side, SSL) where stops
  tend to sit; equal highs and lows (EQH / EQL) highlighted; a level is marked ✓ swept once the price
  trades through it.
- **Market Structure**: breaks of a swing high or low in the trend's direction (BOS) and against it
  (CHoCH).

These are Baizak Charts' own versions of widely used ideas; settings and colors are in each indicator's dialog.

## Order book and trades

The **Book** button (top bar) opens a column next to the chart with the live **order book** and **trades** on
Binance (spot), Binance Futures, Bybit, Bybit Futures, Bitstamp and Hyperliquid, plus **liquidations** for any crypto
coin. The book shows 12 levels a side with sizes, running totals and depth bars, the spread and the bid/ask
balance; group prices by 1, 2, 5, 10, 100… (on Binance the book is kept from a 1,000-level snapshot plus live
changes, on Bybit 200 levels, on Bitstamp 100). Trades show each fill as it happens (buys green, sells red, big ones
highlighted from a size you pick) and the last minute's buy and sell volume. Click a price in the book to
place a paper order there. Where Binance Futures can't be reached for the full snapshot, the book shows
the top 20 levels instead.

- **Ladder** (the *Ladder* tab next to *Book*): every price level around the price with the book's bids and
  asks, the last price highlighted, your paper position's average price outlined and your paper orders in
  their rows. Set a quantity at the top, then click **Buy** or **Sell** at a price for a paper order at once
  (a limit order below the price for buys and above it for sells, a stop order on the other side); × on an
  order cancels it. The ladder stays put so your click lands where you aimed, and recenters when the price
  nears its edge.

## Derivatives data and the Market window

- **Open Interest**, **Funding Rate** and **Long/Short Ratio** indicators (Indicators → search "open
  interest", "funding", "long/short"): their history under the chart, for any crypto chart. The data comes
  from the chart's own exchange when it's a perpetual (Binance Futures, Bybit Futures; Hyperliquid for
  funding, which it pays every hour), otherwise from the coin's USDT perpetual on Binance, then OKX, then
  Bybit, whichever answers (some block some countries). The legend names the source. Open interest is in
  dollars (or its change per candle); funding per payment, per 8 hours or per year; long/short is long
  accounts divided by short accounts. They refresh every minute. Binance keeps 30 days of open interest and
  long/short history, OKX and Bybit a few hundred periods, so older candles have no value.
- **Liquidations**: the **Book** button on any crypto chart opens a *Liquidations* tab: the coin's
  liquidations on Binance, Bybit and OKX as they happen (longs liquidated red, shorts green, big ones
  highlighted) and the last hour's total for each side.
- **Market** (top bar):
  - *Funding rates*: the current funding of your coins (the chart's, your watchlist's and 30 majors) on
    Binance, Bybit, OKX, Bitget, Gate.io, MEXC, HTX, KuCoin and Hyperliquid side by side, in % per 8 hours,
    with the average and what it comes to over a year; or the 30 highest and lowest across all coins.
    Click a row to open the coin. MEXC, HTX and KuCoin need the Windows app or `node server.js`.
  - *RSI heatmap*: RSI 14 of the top 40 coins on Binance (or your watchlist) on 15m, 1H, 4H or 1D, placed
    on a 0–100 scale with the overbought and oversold zones. Click a coin to open it.
  - *News*: the latest headlines from CoinDesk, Cointelegraph and Decrypt, the ones about the chart's coin
    first; click one to open it.
  - *Calendar*: this week's economic events (ForexFactory's calendar) by day, in your time zone, with impact,
    forecast and previous value; pick the currencies and the impact. *Remind me* sends a notification ten
    minutes before (on your phone or in chat too, like alerts), and *on charts* (off until you choose it) puts high
    (and medium) impact events as small flags above every chart's time axis; hover a flag to see what it is. News and the calendar come
    through the alert server (the desktop apps, or node server.js).
  - *Fear & Greed*: the Crypto Fear & Greed Index (alternative.me) today, compared with yesterday, last
    week, last month and a year ago, with its history.
  - *Screener*: every perpetual on Binance Futures, Bybit, OKX or Hyperliquid with price, 1h / 4h / 24h
    change, 24h volume, relative volume (the last hour against the average hour of the day before), open
    interest and its 1h and 24h change, funding (per 8 hours), RSI 1h, the share of taker buying (Binance)
    and the 24h range. The **OI signal** reads price and open interest over the hour together: both up,
    longs opening; price down and OI up, shorts opening; price up and OI down, shorts covering; both down,
    longs closing. The **Candle 1h** column names the last full hour's candle pattern against the hour before (bullish or bearish engulfing, hammer, shooting star, doji). 26 presets (top gainers and losers, volume spikes, OI surges and drops, negative or high
    funding, the four OI signals, stacked buying or selling, overbought and oversold, near the 24h high or
    low, most volatile, largest open interest, and the five candle patterns), a filter, and any column to sort by. *☆ Pin* keeps the screens you use as buttons above the table. Hourly numbers are
    for the busiest 50, 100 or 200 markets. Hyperliquid publishes no open-interest history, so Baizak Charts
    keeps its own samples while the screener is open: its OI change appears after an hour.
  - **Screener alerts**: *🔔 Alert on this screen* (or *Alerts* panel → *Screener alerts*) tells you when a
    coin **enters** a screen: choose the exchange, the busiest 50/100/200 markets, and conditions on any
    column (start from a preset and change it: "relative volume ≥ 2 and 1h change ≥ 3%", "OI signal is
    longs opening", "funding ≤ −0.01%"…), all or any of them, how often to check (5–60 minutes) and how
    often at most per coin (an hour to a day). The coins that match when you create it are only noted;
    you're told about the ones that match from then on, several in one notification. With the alert
    server they run there around the clock and notify you on your phone or in chat; without it, while
    Baizak Charts is open.
  - *Market matrix*: the busiest 24 to 100 markets as tiles sized by 24h volume and colored by 1h change,
    24h change, open interest change or funding. Click a tile to open it.
