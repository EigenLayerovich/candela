# Charts

Everything on the chart: features, chart types, timeframes, drawing tools, controls.

## Features

- **Live data**: every Binance spot pair (BTC, ETH, SOL, ~3,000 pairs), real-time via WebSocket,
  with a bar-close countdown; plus Bybit, OKX, Bitget, KuCoin, Gate.io, MEXC, HTX, Kraken, Coinbase, Bitfinex and Bitstamp, and Binance and
  Bybit perpetual futures with funding rate and open interest (see above). **Stocks and ETFs** as Binance bStocks (free, live, no key) or via
  Twelve Data with forex too (free key); see above.
  Scroll or zoom left and older history loads automatically.
- **Timeframes**: your **favorite** timeframes are buttons in the top bar (1H, 4H and 1D to start with):
  star (☆) any timeframe in the list to add it, click the star again to remove it. The timeframe button
  next to them (it shows the chart's timeframe when that isn't a favorite) opens the list:
  seconds, minutes, hours and days (1m 3m 5m 15m 30m 1H 2H 4H 6H 8H 12H 1D 3D 1W 1M), plus **your own**
  (2D, 3H, 2W, 45m, 3M…): see *Custom timeframes* below. Click a group's heading to fold it away. Works
  on every exchange. **Seconds** (1s, 5s, 15s, 30s, or your own like 10s) on Binance spot pairs, live.
- **Price scale fits the candles**: auto-scale fits the candles you see, so a moving average far from the
  price (a 200-week MA on an altcoin) runs off the chart instead of squeezing the candles flat. To fit the
  indicators drawn over the price too: Chart settings → *Fit indicators on the price too*.
- **Indicators on another timeframe**: any built-in indicator can be calculated on a fixed timeframe
  (e.g. a 200-day SMA that stays the same on 4H, weekly or monthly charts); see below.
- **Multi-chart layouts**: 1 to 16 charts side by side, stacked, or in grids (2×2, 3×2, 4×2, 3×3, 4×3, 4×4, one large + two,
  and more). Each chart has its own symbol, timeframe, chart type, indicators and live feed. Optional
  sync of symbol, timeframe, crosshair and date range across charts. Click a chart (or `Alt+1`…`Alt+9`)
  to make it the one the top bar controls; drag the dividers between charts to resize them (double-click a
  divider to make its two sides equal); right-click → *Maximize this chart* to go back to one.
- **Symbol comparison**: overlay up to 5 other symbols on a chart (*Compare* button, or right-click →
  *Compare symbol…*). The price scale switches to percent change from the first visible bar so
  different-priced assets line up; each comparison has its own color and can be hidden or removed from
  the legend. Works with imported CSV data too (e.g. a stock vs BTC). The **%** button turns on the
  percent scale without comparing; click it again for a scale **indexed to 100** at the first bar on screen
  (shown as **100**), and once more to go back to prices.
- **Chart types**: candles, hollow candles, Heikin Ashi, bars, line, area, baseline (green above, red below
  the first bar on screen), step line, high-low, volume candles (wider candles for more volume), and
  **Renko, Kagi, Point & Figure, Line break and Range bars** (see below)
- **Custom indicators** with Baizak Script, a small language with an editor, examples and reference
  (see below), or **TradingView Pine Script** pasted as-is (see the Baizak Script page).
- **Indicators (124)**, all free:
  - *Moving averages and overlays*: SMA, EMA, WMA, Hull, DEMA, TEMA, VWMA, ALMA, SMMA, KAMA, Least Squares,
    McGinley Dynamic, MA Ribbon, MA Cross, Envelopes, Bollinger Bands, Keltner, Donchian, VWAP, Supertrend,
    Parabolic SAR, Ichimoku, Chandelier Exit, Williams Alligator, Williams Fractals, Zig Zag, Pivot Points
    (Traditional, Fibonacci, Woodie, Camarilla; daily/weekly/monthly/yearly), Volume.
  - *Oscillators*: RSI, Connors RSI, MACD, PPO, Stochastic, Stochastic RSI, CCI, Williams %R, MFI, ADX/DMI,
    Aroon, Awesome and Accelerator Oscillators, Ultimate Oscillator, TRIX, KST, Fisher Transform, Momentum,
    ROC, DPO, Coppock Curve, Vortex, True Strength Index, Chande Momentum, Balance of Power.
  - *Volume and volatility*: OBV, Accumulation/Distribution, Chaikin Money Flow, Chaikin Oscillator, Elder
    Force Index, Ease of Movement, Price Volume Trend, Volume Oscillator, ATR, Standard Deviation, Historical
    Volatility, Bollinger %B and BandWidth, Choppiness Index, Mass Index.
  - *Order flow and smart money*: Volume Delta, Cumulative Volume Delta, Volume Profile (Visible Range),
    Fair Value Gaps, Order Blocks, Liquidity Levels, Market Structure (BOS / CHoCH); see below.
  - *Derivatives*: Open Interest, Funding Rate, Long/Short Ratio; see below.
  - *More trend and overlays*: Bull Bear Index, Chande Kroll Stop, Volatility Stop, Median (with ATR bands),
    TWAP, Linear Regression Channel, Pivot Points High Low, Gaps, Hull Trend, Kernel Regression Envelope
    (Nadaraya–Watson, non-repainting), Range Filter, HalfTrend, ATR Trailing Stop, Trading Sessions (Tokyo,
    London, New York, or the ICT killzones, in each market's local time), Volume Profile per day/week/month.
  - *More oscillators*: Aroon Oscillator, KDJ, Bias, BRAR, CR, Psychological Line, Bull Bear Power, Relative
    Vigor Index, SMI Ergodic, Woodies CCI, Rank Correlation Index (ribbon), Chop Zone, Stochastic Momentum
    Index, Price Momentum Oscillator, Pring's Special K, RSI Divergence, Relative Volatility Index, Squeeze
    Momentum, WaveTrend, QQE, Williams Vix Fix, Different of Moving Average.
  - *More volume and volatility*: Average Daily Range, BBTrend, Ulcer Index, Volume Ratio, Klinger
    Oscillator, Percentage Volume Oscillator, Negative and Positive Volume Index, Relative Volume at Time.
  Several popular community indicators (Squeeze Momentum, WaveTrend, QQE, HalfTrend, Range Filter, the
  Hull and kernel envelopes, Vix Fix) are Baizak Charts' own implementations of their published formulas.
  Every input and color is editable; oscillators get their own resizable, reorderable panes.
- **Drawing tools (77)**: lines, channels, pitchforks, Fibonacci and Gann tools, chart patterns, Elliott
  waves, cycles, long/short positions, forecasts, volume profiles, fair value gap and order block zones, measurers, brushes, arrows and shapes;
  see *Drawing tools* below.
- **Alerts** with sound, on-screen and desktop notifications, and with the included server also when
  the browser is closed, via phone push (ntfy), Telegram or Discord/Slack webhooks:
  - *Price crossing* a level (either way, or only up / only down), for any symbol.
  - *Conditions* (Alert dialog, or the bell on any indicator's legend row): the price or any indicator line
    *crossing*, *crossing up*, *crossing down*, *greater than* or *less than* a value or another line. For
    example RSI crossing up 30, EMA 20 crossing EMA 50, price greater than SMA 200, MACD crossing its
    signal. Checked when the bar closes or as soon as it happens, every time (once per bar) or only once.
    **+ Add condition** combines up to four conditions: all true on the same candle, or any one of them
    (e.g. RSI below 30 *and* price above the 200-day SMA).
    Indicators set to another timeframe are calculated on the alert's timeframe.
  - *Drawn lines*: select a trend line, ray, extended line or parallel channel and click **Alert** in its
    toolbar: fires when the price crosses the line (or only up / only down). Moving the line moves the alert.
  - *Positions and Fibonacci*: select a long or short position and click **Alert**: fires when the price
    reaches its target or its stop (the message says which). On a Fibonacci retracement it fires when the
    price crosses any of its levels, and names the level.
  - *Script markers*: fire when a custom script's `mark` appears, either when the bar closes (no false
    alarms) or as soon as it appears, every time or only once. Create one from the bell on the script's
    legend row or the Alert dialog. Each alert watches its own symbol and timeframe with the settings
    it was created with, even if the chart shows something else, and only new markers fire (not ones
    already on the chart).
  - *Zones*: select a rectangle and click **Alert**: fires when the price enters and/or leaves its price
    range, or goes above its top or below its bottom. Moving or resizing the rectangle moves the alert.
  - *Options* for every alert (*Expiry, active hours* in the dialog, or right-click → *Edit alert*): an
    **expiry** (in 1 hour … 1 month, or a date), **active hours** (e.g. 09:00–17:00, Monday to Friday, in
    your time zone; outside them the alert doesn't fire) and, with the server, which channels to notify.
  - **Alert log** (*Log* next to the Alerts title): every alert that fired, here or on the server, with the
    message saying what happened (price, level, indicator values), and every expiry.
- **Paper trading** with virtual money: market, limit and stop orders, take profit and stop loss as
  draggable lines on the chart, a trade journal, and trading during Bar Replay; see below.
- **Watchlist** with live prices and 24h change.
- **CSV import** for anything else: Date, Open, High, Low, Close, Volume (Yahoo Finance-style exports
  work; with `;` between columns, `1234,5` is read as 1234.5). Rows with an empty or broken price, or a high
  and low that don't contain the open and close, are skipped, and a list says which lines and why. If two
  rows have the same time, the later one in the file is used.
- Look: the interface uses your system font (Trebuchet MS on Windows, San Francisco on Mac and iPhone, Roboto on Android). Prices on the axis, the axis labels and the chart legend have thousands separators (1,386.47), the numbers on the price axis keep the price's decimals (1,400.00), and the price axis widens for long prices.
- **Language**: English, Español, Português, Deutsch, Français, Italiano, Русский, Українська, Türkçe, Polski, 中文, 日本語 and 한국어 for the menus, buttons, panels, chart types, the Strategy Tester and paper trading (longer help texts stay in English). It follows your system's language the first time; change it in Chart settings → *Language* (on a phone: More → *Language*).
- Themes: Black (the default dark theme, true black), Dark blue, Ocean (deep blue), Slate (dark grey), Gray (medium), Light and Paper (warm beige). Pick one from the preview cards in Chart settings, by right-clicking the moon button, or on a phone in More → *Theme*. In Chart settings, *Red up, green down* swaps the colors everywhere; the moon button switches between your light and dark one. Snapshots of the whole layout (camera button): *Copy image to clipboard* (Alt+S) to paste straight into Telegram or any chat, or *Save image* (Alt+Shift+S) as a PNG file. Everything is persisted in your browser.
- Offline fallback: if Binance is unreachable it switches to a simulated demo feed.

## Working with charts

- **Undo / redo** (`Ctrl+Z`, `Ctrl+Y` or `Ctrl+Shift+Z`, or the arrows at the top): drawings and indicators,
  per chart.
- **Scale buttons** in each chart's bottom-right corner, under the price scale: **%** (percent scale; again
  for indexed to 100), **L** (logarithmic; off means arithmetic) and **A** (auto-fit the price scale again
  after you dragged it). They match the % and log buttons at the top.
- **Percent from the last price**: while you move the mouse over a chart, the price scale shows the price
  under the cursor and, below it, how far that is from the latest price (green above, red below). On a
  touch screen, tap the chart. It can be turned off in Chart settings.
- **Object tree** (list button in the left toolbar): every indicator and drawing on the chart. Show or hide,
  lock, delete, open an indicator's settings, or click a drawing to jump to it.
- **Bottom bar**: date ranges **1D 5D 1M 3M 6M YTD 1Y 5Y All** (each picks a fitting timeframe and loads
  the history it needs), **Go to date** (calendar button), the current time and the **time zone** of the time
  axis (your computer, UTC, or a market city).
- **Measure**: `Shift` + click on the chart (or the ruler in the left toolbar), move, click again: price change, %,
  candles and time. Nothing is saved; the next click or `Esc` removes it.
- **Alerts on the chart**: drag a price alert's dashed line to move it; right-click it (or the alert in the
  Alerts list) to edit or remove it.
- **Indicator colors with opacity**: every color in an indicator's *Style* tab has an opacity slider, from
  0% (invisible) to 100% (solid).
- **Chart settings** (gear at the top): (also in the chart's right-click menu) up/down candle colors, background, grid lines, watermark (none, the symbol, or the symbol and Baizak Charts),
  last price line, candle countdown, time zone. They apply to every chart; *Defaults* resets them.
- **Saved layouts** (layout menu → *Save this layout as…*): keep named sets of charts (symbols, timeframes,
  indicators, chart types and arrangement) and switch between them. **Export to file** saves the current
  layout with its drawings and the scripts it uses as a `.json` file; **Import file…** opens one (on another
  computer, say) and adds it to your saved layouts. Drawings you already have are kept.
- **Up to 16 charts**: the layout menu has 4×2, 3×3, 4×3 and 4×4 grids.
- **Several watchlists**: click the watchlist's name for your lists, *New list…*, *Copy this list…*,
  *Rename…* and *Delete*.
- **Up to three watchlists side by side**: ⋯ (or the watchlist's name) → *Side by side* → *Show "…" beside*
  or *New list beside…*. Each list gets its own column left of the side panel, with its own tabs, sorting,
  **+** and ⋯ menu; drag a column's left edge to resize it. Picking a list that another column shows swaps the
  two. ⋯ → *Close this pane* hides a column (the list is kept). On phones and narrow windows only the side
  panel's list is shown.
- **Watchlist**: each row has the symbol's logo, the last price, the 24h change and the change in percent;
  the digits that changed with the last tick light up green or red. *All / Gainers / Losers / Flagged* tabs,
  and sorting by any column (click its header; again to reverse; a third time for your own order). The **⋯**
  button picks the columns (a 24h volume column too) and turns the logos on or off.
- **Sections**: ⋯ → *Add section…* (or right-click a symbol → *Add section*, which starts it above that symbol) groups symbols under a
  header such as *Major crypto* or *Metals*. Click a header to fold it; right-click it to rename it, add a
  symbol to it or remove it (its symbols stay). Drag a header to move the whole section; sorting sorts
  within each section.
- **Flags**: click the left edge of a row to flag it, or right-click it and pick one of seven colors.
  `Alt+Enter` flags or unflags the symbol on the active chart. The *Flagged* tab shows only flagged symbols;
  right-click → *Unflag all symbols* clears them.
- **Right-click a symbol** in the watchlist for: *Open*, *Flag / Unflag* and the color dots, *Unflag all
  symbols*, *Add to watchlist ›* (your other lists, a ✓ where it's in already, or *New list…*), *Add to
  compare* (overlays it on the active chart), *Add note*, *Add section*, *Add symbol* (the new symbol goes
  right below this one), *Move to top / bottom* and *Remove from watchlist*.
- **Notes**: right-click a symbol → *Add note* to keep a few lines with it (levels to watch, why you hold
  it). A small note icon appears in its row: hover it to read the note, click it to edit or delete it.
- **A wider or narrower side panel**: drag its left edge (double-click it for the default width). Columns
  that don't fit are left out until there's room.
- **TradingView watchlists**: ⋯ → *Import a TradingView watchlist (.txt)…* reads the file TradingView's
  *Export list…* saves, sections included, as a new list (BINANCE:BTCUSDT, BYBIT:ETHUSDT.P, COINBASE:BTCUSD,
  CRYPTOCAP:BTC.D, NASDAQ:AAPL, FX:EURUSD…; the toast lists any symbol it couldn't place). *Export for
  TradingView (.txt)* saves the list the other way round, for TradingView's *Import list…*.
- **Arrange the watchlist**: drag a symbol up or down (on a phone or tablet, by the ⋮⋮ grip at its left
  edge), or right-click it → *Move to top* / *Move to bottom*. Dragging while the list is sorted keeps the
  order you see and turns sorting off.
- **Keyboard shortcuts**: press `?` (or right-click the chart → *Keyboard shortcuts*) for the full list.
- **Indicator templates** (Indicators → *Templates*): save a chart's indicators under a name and apply them
  to any chart in one click.

## Custom timeframes

Open the timeframe menu → *Add custom interval…*, or just type a number on the chart (`2` → `2D` → Enter).
Write a number and a unit: `m` minutes, `H` hours, `D` days, `W` weeks, `M` months; a plain number
means minutes. Examples: `2D`, `3H`, `12H`, `2W`, `45`, `1M`, `3M` (quarters). Your timeframes are
listed under *Custom* in the timeframe menu; remove one with its **×** (or in the same dialog).

When an exchange doesn't offer a timeframe, Baizak Charts builds it from smaller candles (a 2D candle from two
1D candles, a month from daily candles), live updates included. Days start at midnight UTC, weeks on
Monday, months on the 1st. Intraday lengths that don't divide a day evenly (5H, 7H…) restart at midnight,
so the last candle of each day is shorter. Stocks and forex can use custom timeframes of a day or more.

## Indicators on another timeframe

Every built-in indicator except Volume has a **Timeframe** setting (click its name in the legend):
*Same as chart* (the default), any standard timeframe, or a custom one.

Example: on a weekly Bitcoin chart, add *Moving Average (SMA)*, set Length to **200** and Timeframe
to **1D**. The line is the 200-day average, and it stays the 200-day average when you switch the chart
to 4H, 1D or 1M. The legend shows it as `SMA 200 · 1D`.

How it's placed on the chart: each chart candle shows the value of the latest indicator-timeframe
candle that started before it ended. On a 4H chart a daily SMA steps once a day; on a weekly chart each
week shows the daily SMA as of its last day. On a lower-timeframe chart the current day's value moves
with the live price until the day closes, as on other charting apps. It works for oscillators too
(an RSI on 1D below a 1H chart). Custom scripts always use the chart's timeframe.

## Renko, Kagi, Point & Figure, Line break and Range bars

Pick them in the chart-type menu. They ignore time: a new brick, line or column appears only when the
price moves enough, so quiet periods take no space. They're built from the closes of the chart's
timeframe (a 1H Renko chart uses 1-hour closes).

- **Renko**: a brick each time the close moves a full box beyond the last brick; two boxes to turn around.
- **Kagi**: a line that turns when price reverses by the reversal amount; thick and green (yang) after it
  rises above the previous high, thin and red (yin) after it falls below the previous low.
- **Point & Figure**: columns of X (rising) and O (falling), one mark per box; a new column after the
  reversal number of boxes (3 by default).
- **Line break**: a new line when the close goes beyond the last line in the trend's direction; the trend
  turns only when the close goes beyond the high or low of the last 3 lines (set the number in *Box…*).
- **Range bars**: every bar spans the same price range (ATR 14 or a fixed range). They're built from each
  candle's open, high, low and close, so the order of moves inside one candle is assumed.

**Box…** next to the menu sets the size: *Auto* uses the 14-bar Average True Range rounded to a round
number (shown in the title, e.g. `Renko · box 500 (ATR 14)`), or a fixed size; Kagi can also reverse by a
percentage. Indicators, comparisons and drawings follow the bricks, as on other charting apps. Alerts keep
using the real candles, so they behave the same whatever the chart type.

## Heatmaps, footprint and TPO

- **Liquidation Heatmap (estimated)** (indicator, Derivatives): where leveraged positions would be
  liquidated. Each rise in open interest (Binance, OKX or Bybit; the chart's own exchange for futures) is
  taken as new positions at that candle's price, split between longs and shorts by the candle's buying
  and selling, and spread over typical leverage (5× to 100×, or a high or low mix). Their liquidation
  prices form bands that stay until the price trades through them; falling open interest fades them all.
  The bars at the right edge are the levels still open now. It is a model, not the exchanges' real
  positions (nobody publishes those), so read it as where liquidations are likely to cluster.
- **Liquidity Heatmap (order book)** (indicator, Derivatives): the resting limit orders at each price over
  time, recorded from the live order book every 2 seconds while the chart is open (Binance, Binance
  Futures, Bybit and Hyperliquid markets), for up to 3 hours. It starts empty and builds up; switching to
  another chart and back keeps what was recorded for 30 minutes. Bright bands are large orders.
- Both heatmaps have color palettes (Thermal, Ice, Gold, Viridis, Ember, Mono), brightness and row height.
- **Footprint** (chart type): each candle split into price rows, with the volume sold by aggressive sellers
  on the left and bought by aggressive buyers on the right, shaded by size. Bold numbers are imbalances
  (three times the other side one row away), the busiest row is outlined, and the candle's delta (buys
  minus sells) and volume are below it. On Binance and Binance Futures the last 30,000–60,000 trades are
  loaded, so recent candles have footprints at once; on Bybit and Hyperliquid, which only publish their
  latest trades, footprints fill in from when the chart is opened. Older candles show as plain candles.
  Zoom in for the numbers; *Rows…* sets the row size (automatic follows the zoom). *Rows…* also chooses what
  each row shows (sells × buys, delta, or a volume profile) and three markings: **stacked imbalances** (three
  or more imbalanced rows in a row, shaded to the right, where price often reacts), **unfinished auctions** (an
  orange marker where both sides traded at a candle's very top or bottom) and **untouched points of control**
  (each candle's busiest price as a dashed line until price trades through it).
- **TPO** (chart type, market profile): each session (a day for candles up to 1 hour, a week for 2–4 hours,
  a month for daily candles) as a profile. Every candle is a letter (A, B, C…) at each price row it traded,
  stacked from the session's start; the widest row is the point of control (orange), the brighter rows the
  value area (70% of the letters, adjustable), the blue bar the initial balance (the first two candles),
  and arrows mark the open and the close. A 30-minute chart gives the classic profile. **Single prints**
  (rows only one period traded at) get a blue bar at the left, and *Rows…* → *Profiles* merges 2 to 20
  sessions into one **composite** profile.

**Whale positions (Hyperliquid)** (indicator, Derivatives): Hyperliquid is an on-chain exchange, so every
account's positions are public. This reads the open positions of its 150 largest accounts on the chart's coin
and draws each one's real liquidation price at the right edge (long positions red, short positions green,
longer bars for bigger positions, the biggest labelled with size, leverage and price), with small ticks at
their entry prices. It refreshes every minute (the list of accounts every 12 hours; with the desktop app the
alert server keeps it).

## Drawing tools

The left toolbar has six groups. Click a group to use the tool it shows; hover it and click the small
arrow on its right edge (or right-click it) for the whole menu. A group remembers the tool you picked.
Star tools (★ in the menus) to collect them under the **heart** button.

- **Magnet** (left toolbar): click once for *weak* (points snap to a candle's open, high, low or close when
  the mouse is close to one), again for *strong* (always snaps), again for off. The button shows W or S.
- **Shift** while drawing or dragging a point keeps the line horizontal, vertical or at 45°.
- **Visibility**: select a drawing, click *Visibility* in its toolbar and pick the timeframes it shows on
  (minutes, hours, days, weeks, months), e.g. weekly levels that stay off your 5-minute charts.
- **Fibonacci levels**: select a Fib retracement, extension or channel and click *Levels*: pick a set
  (classic, with extensions, OTE 0.5 / 0.618 / 0.705 / 0.79) or type your own ratios, extend the lines to
  the right, shade between levels or not.

- **Lines**: Trend line, Ray, Info line (change, %, bars and angle), Extended line, Trend angle, Horizontal
  line, Horizontal ray, Vertical line, Crossline. **Channels**: Parallel channel, Regression trend (with
  ±2 standard deviations), Flat top/bottom, Disjoint channel. **Pitchforks**: Pitchfork, Schiff, Modified
  Schiff, Inside pitchfork.
- **Fibonacci**: Retracement, Trend-based extension, Channel, Time zone, Speed resistance fan, Trend-based
  time, Circles, Spiral, Speed resistance arcs, Wedge, Pitchfan. **Gann**: Box, Square fixed, Square, Fan.
- **Patterns**: XABCD, Cypher, Head and shoulders, ABCD, Triangle, Three drives (with the ratios between
  legs). **Elliott waves**: Impulse (1-5), Correction (A-C), Triangle (A-E), Double combo (W-X-Y), Triple
  combo (W-X-Y-X-Z). **Cycles**: Cyclic lines, Time cycles, Sine line.
- **Forecasting**: Long and Short position (drag target, stop and end; shows risk/reward and whether the
  target or the stop was hit), Position forecast, Bars pattern (copies the candles of a range to where you
  click), Ghost feed (sketch future candles), Sector. **Volume**: Anchored VWAP, Fixed range volume
  profile, Anchored volume profile (with point of control and the 70% value area). **Smart money**: Fair
  value gap (click the middle candle of a three-candle gap; the box runs right until the price fills it) and
  Order block (click a candle; it holds until a close through its far side). **Measurers**: Price
  range, Date range, Date and price range. Each shows its two end prices (beside the box) and its two end
  dates (above or below it) as well as the change, the bars and the time; select one and its price span and
  time span are highlighted on the axes with both ends labeled. The quick measurement (`Shift` + click) does the
  same.
- **Brushes**: Brush, Highlighter. **Arrows**: Arrow marker, Arrow, Arrow mark up/down (with optional text).
  **Shapes**: Rectangle, Rotated rectangle, Path, Circle, Ellipse, Polyline, Triangle, Arc, Curve, Double curve.
- **Annotations**: Text, Note (a text box on a stem), Price note (the price of a point and your text),
  Pin (with optional text), Table (one row per line, columns split by `|` or a tab, so cells pasted from a
  spreadsheet work; the first row is the header), Callout (a box with a pointer: click what it points at, then
  where the box goes), Comment (a speech bubble), Price label, Signpost, Flag mark. **Content**: Image (pick a
  picture; it's kept with the layout, up to 800 px, and the size menu in its toolbar resizes it) and Post or
  link (a card for a post, article or video; *Open* in its toolbar opens it). Double-click any of them, or
  click *Edit* in its toolbar, to change the text, table, link or picture.
- **Emojis, stickers and icons** (the smiley button): *Emojis* in eight groups, *Stickers* (badges like BUY,
  SELL, HODL, TO THE MOON, TP HIT, SL HIT) and *Icons* (symbols, market, arrows and currency signs; they take
  the drawing's color). Pick one, then click the chart to place it; *Recently used* keeps your last picks.
  Select one to change its size. Pictures stay out of share links, which would get too long; a layout file
  keeps them.

How to draw: most tools take 2 clicks (or press, drag and release); tools with more points take one click
per point (a pitchfork 3, XABCD 5, head and shoulders 7). *Path*, *Polyline* and *Ghost feed* take as many
points as you like: double-click or press Enter to finish. Brushes draw while you hold the mouse button.
Long/Short position, horizontal and vertical lines, arrow marks and anchored tools take one click. `Esc`
cancels. Select a drawing to drag it or its points, change its color, width and dash, lock it, or delete it.
Shortcuts: `Alt+T` trend line, `Alt+H` horizontal line, `Alt+J` horizontal ray, `Alt+V` vertical line,
`Alt+C` crossline, `Alt+F` Fib retracement, `Alt+M` date and price range, `Alt+Shift+R` rectangle.

**Groups in the object tree** (list button in the left toolbar): *+ Group* makes a group, the folder button
on a drawing (or on a group) moves it into one, and groups can hold groups. A group hides, shows, locks or
unlocks everything in it at once; deleting a group keeps its drawings.

**Share as a link**: the layout menu's *Share as a link…* (charts, their drawings and scripts) and the script
editor's *Share…* make a link with everything inside it, compressed: nothing is uploaded. It opens the web
version, which asks before adding anything; in the apps, Help → *Open a shared link…* takes it too.

## Line style

In an indicator's settings, the **Style** tab has, for every line: its color, a **thickness** from 1 to 4,
and a line-type menu with **Price line** (a dotted line across the chart at the latest value) and the
line types *Line*, *Line with breaks*, *Step line*, *Step line with breaks* and *Step line with diamonds*.
Step lines suit indicators on another timeframe (a daily SMA on a 4H chart), and the diamonds mark each
new value. *Line* joins over missing values; the *with breaks* types leave a gap.

## Controls

| Action | How |
| --- | --- |
| Pan | drag the chart left/right and up/down (moving it up or down turns auto-scale off; double-click the price axis or press **A** in its corner to turn it back on), or horizontal scroll |
| Zoom time | mouse wheel, or drag the time axis |
| Zoom price | drag / wheel on the price axis (double-click it to re-enable auto-scale) |
| Reset view | `Alt+R`, double-click time axis, or the **reset** button |
| Symbol search | just start typing a ticker |
| Indicators | `/` |
| Custom timeframe | type a number (`2`, then `D`, Enter = 2 days) |
| Tools | `Alt+T` trend, `Alt+H` horizontal, `Alt+J` horizontal ray, `Alt+V` vertical, `Alt+C` crossline, `Alt+F` fib, `Alt+M` measure, `Alt+Shift+R` rectangle |
| Finish a path / polyline | double-click or `Enter` |
| Bar Replay: next candle | `Shift+→` |
| Undo / redo | `Ctrl+Z` / `Ctrl+Y` (or `Ctrl+Shift+Z`) |
| Measure | `Shift` + click on the chart (or the ruler in the left toolbar), then click again; the next click removes it |
| Move a price alert | drag its dashed line up or down |
| Edit or remove an alert | right-click its line on the chart, or the alert in the Alerts list |
| Alert | `Alt+A`, or right-click the chart → *Add alert at …* |
| Paper order at a price | right-click the chart → *Buy limit / stop at …* or *Sell …* |
| Move a paper order, stop loss or take profit | drag its line on the chart |
| Delete drawing | select it, then `Del` |
| Focus chart N in a layout | `Alt+1` … `Alt+9` |
| All keyboard shortcuts | `?` |
| Keep a drawing line horizontal, vertical or at 45° | hold `Shift` while drawing or dragging a point |
| Cancel | `Esc` |
