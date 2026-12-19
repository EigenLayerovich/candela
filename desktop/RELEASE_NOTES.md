## New in 1.54.1

- **Fixed: charts not showing and not moving with the mouse** (in 1.54.0). Sorry about that. If a chart ever can't be drawn again, the app now says so instead of failing silently.
- **Favorite timeframes**: star (☆) any timeframe in the timeframe list to keep it as a button in the top bar, like 1H, 4H and 1D to start with. Click the star again to remove it. On a phone, the button shows the chart's timeframe.

## In 1.54.0

- **Timeframe menu**: one button in the top bar shows the chart's timeframe, and clicking it opens the whole list: seconds, minutes, hours, days and your own, with *Add custom interval…* at the top. It replaces the row of timeframe buttons. You can fold away groups you don't use.
- **The price scale fits the candles**: long moving averages far from the price (like a 200-week MA on an altcoin) no longer squeeze the candles into a thin line. They run off the chart instead. To fit them too, turn on Chart settings → *Fit indicators on the price too*.

## In 1.53.3

- **Drag the chart in any direction**: dragging moves the chart up and down as well as left and right, without first dragging the price axis. Moving it up or down turns auto-scale off. Double-click the price axis, or click **A** in its corner, to turn it back on.

## In 1.53.2

- **Chart type menu with icons**: each chart type has its own icon, in the menu and on the button, grouped as candles, lines, areas, high-low, order flow and price-only types. On a phone the button shows only the icon.

## In 1.53.1

- **Price axis**: the numbers on the price axis show the price's decimals, like 1,400.00 instead of 1,400.

## In 1.53.0

Fixes from a review of the app's security and of its trading simulation.

- **Mac updates are now installed by you**: *Download update* saves the new version in Downloads and opens it. Drag it into Applications. The app no longer replaces itself, because without an Apple Developer ID nothing could prove a download really came from Baizak Charts. macOS now checks the new app the first time it opens. Windows updates work as before.
- **The alert server needs its access key, also on your own computer**: other programs can't read your settings or turn on the AI connector. The desktop apps handle this by themselves. With `node server.js`, paste the key it prints, once.
- **The AI connector's token is hidden** until you click *Show token* or *Copy*.
- **Desktop app**: cloud sync reads and writes only in a folder you chose or a cloud folder it found, and only the app's own page can use the desktop features. The page also runs only its own scripts.
- **Strategy Tester and Bar Replay**: a candle that opens beyond a long's target is now a take profit at the open, not a stop, even if it later dips to the stop (the same for shorts). A stop or target placed during a candle no longer fills at that candle's earlier open.
- **Max drawdown in percent** is now the largest percent fall. Before, it could show a smaller one (10% instead of 20%).
- **CSV import** skips rows with a missing or broken price, or a high and low that don't fit the candle, and lists them. Before, an empty low was read as 0. Rows with the same time keep the later one. Prices like `"1,234.5"` and `1234,5` (with `;` between columns) are now read correctly.

## In 1.52.0

- **Annotation tools**: a new group in the left toolbar with Text, Note, Price note, Pin, Table, Callout, Comment, Price label, Signpost and Flag mark, plus Image (a picture on the chart) and Post or link (a card that opens a post, article or video). Double-click one to edit it.
- **Emojis, stickers and icons**: the smiley button in the left toolbar opens a picker with emojis, badges like BUY, SELL, HODL and TO THE MOON, and simple icons. Pick one, then click the chart. Recently used ones stay at the top.
- **AI connector**: the assistant can also add notes, callouts, price notes, pins, signposts, flag marks, price labels and tables.

## In 1.51.1

- **Calendar flags on charts are off by default**: turn them on in Market → Calendar. When they're on, each event has only a short marker above the time axis instead of a dashed line across the whole chart.

## In 1.51.0

- **Languages**: the menus, buttons, panels, chart types, Strategy Tester and paper trading now come in Español, Português, Deutsch, Français, Italiano, Русский, Українська, Türkçe, Polski, 中文, 日本語 and 한국어. The app follows your system's language the first time. Change it in Chart settings → *Language*. Longer help texts stay in English for now.

## In 1.50.0

- **Whale positions (Hyperliquid)**: a new indicator shows the open positions of Hyperliquid's 150 largest accounts on your coin. Each one's real liquidation price appears at the right edge of the chart, longs in red and shorts in green, with the biggest labelled.
- **News and economic calendar**: new *News* and *Calendar* tabs in the Market window. *Remind me* sends a notification before an event, and important events can show as flags on your charts' time axis.
- **Order-book ladder**: a *Ladder* tab next to the order book shows every price level with bids and asks, your paper orders and your position. One click places a paper order at any price.
- **Deeper footprint and TPO**: footprints can show delta or a volume profile per row, and mark stacked imbalances, unfinished auctions and untouched points of control. TPO marks single prints and can merge several sessions into one composite profile.
- **Groups in the object tree**: put drawings in groups (groups can hold groups), then hide, show or lock a whole group at once.
- **Share as a link**: share a script, or a whole layout with its drawings and scripts, as a link. Everything travels inside the link, so nothing is uploaded.

## In 1.49.0

- **Seconds charts**: 1s, 5s, 15s and 30s (or your own, like 10s) on Binance pairs, live.
- **Telegram alerts with a chart**: each alert comes with a picture of the chart and its level, plus two buttons. *Open chart* opens that chart, and *Stop alert* switches the alert off from your phone.
- **TradingView watchlists**: import a list exported from TradingView (sections included), or export yours for TradingView. It's in the watchlist's ⋯ menu.
- **More drawing alerts**: alerts on long and short positions (target or stop reached), on every level of a Fibonacci retracement, and on a rectangle going above its top or below its bottom.
- **Replay all charts together**: *All charts* in the replay bar plays every chart in the layout on one clock, without showing any chart's future.
- **Strategy Tester**: a *Prop firm* tab checks a backtest against a funded-account challenge (profit target, daily and total loss limits, trading days). The Overview now shows 95% ranges for the win rate and the edge per trade.
- **Screener**: a *Candle 1h* column with presets for engulfing, hammer, shooting star and doji candles, and *Pin* to keep your favorite screens one click away.

## In 1.48.0

- **Pine Script runs here**: paste a TradingView Pine Script (v4, v5 or v6) into the script editor and it works as-is. That covers inputs, plots, fills, shapes, labels, lines, boxes, tables, your own functions and types, arrays, higher-timeframe request.security, and alerts on alertcondition and plotshape. Strategies run in the Strategy Tester. The editor says if a line uses something that isn't supported yet.
- **Connect an AI assistant**: Help → *Connect an AI assistant…* lets Claude Desktop, Claude Code or another MCP app work with Baizak Charts. It can read prices, run indicators and Pine scripts, backtest, use the screener, change your watchlists, charts and drawings, look at your charts, and create alerts. It can't trade.

## In 1.47.0

- **New look, closer to the charting apps you know**: the app now uses your system's own interface font (Trebuchet MS on Windows, San Francisco on Mac and iPhone). It also has lighter text, a slimmer top bar, larger drawing-tool icons, denser watchlist rows, and teal/red candles on the dark themes.
- **Thousands separators**: the price axis, price labels and chart legend show 1,386.47 instead of 1386.47. The price axis widens by itself for long prices.

## In 1.46.0

- **The app updates itself**: Windows and Mac now download new versions in the background. If the app is only in the tray or menu bar, it restarts on the new version by itself. With the window open, you get *Restart now*, or it installs when you quit. Help → *Check for updates* looks right away; untick *Update automatically* in the tray menu to choose yourself.
- **Mac: no more dragging into Applications**: the Mac app now replaces itself with the new version and opens again (when it's in a folder it can write to, like Applications).

## In 1.45.0

- **Cloud sync on iPhone and iPad**: the iPhone app now syncs your watchlists, drawings, layouts, alerts, scripts, notes and settings with your Windows PC and Mac. Turn sync on in the computer app, then on the iPhone tap More → Backup and sync → Choose the folder… and pick the *Baizak Charts* folder in Files (iCloud Drive › Baizak Charts). It saves when you switch away from the app and loads the computers' changes when you come back.
- **Sync saves when you switch away**: every version now saves pending changes the moment the app goes to the background.

## In 1.44.0

- **Backup and sync between computers**: the new cloud button in the top bar keeps your watchlists, drawings, layouts, alerts, scripts, paper trading, notes and settings the same on your Windows PC and your Mac. It syncs through the iCloud Drive, OneDrive, Dropbox or Google Drive folder you already have: pick the same one on both computers. Changes sync on their own, hourly backups are kept, and if both computers changed things you choose which to keep.
- **Backup files**: save everything in one file and restore it on any device, the web version too. A restore can be undone.

## In 1.43.0

- **Up to three watchlists side by side**: ⋯ → *Side by side* → *Show "…" beside* (or *New list beside…*). Each column has its own tabs, sorting, + and ⋯, and can be resized; *Close this pane* hides it again.
- **Measurers show their ends**: *Price range*, *Date range* and *Date and price range* (and the Shift+click measurement) now label both end prices and both end dates, and a selected one is highlighted on the price and time axes.

## In 1.42.0

- **Black theme**, now the default dark theme: a true black background. The dark blue one is still there as *Dark blue*.
- **Pick a theme from previews**: Chart settings shows each theme as a small chart; right-click the moon button for the same picker (on a phone: More → *Theme*).
- **Right-click a watchlist symbol** for more: *Flag / Unflag* (`Alt+Enter` for the chart's symbol), color dots, *Unflag all symbols*, *Add to watchlist ›* (your other lists or a new one), *Add to compare*, *Add note*, *Add section* and *Add symbol* (goes right below it).
- **Notes on symbols**: a few lines kept with a symbol, shown as a small icon in its row; hover to read, click to edit.

## In 1.41.0

- **New watchlist look**: coin logos, *Last*, *Chg* and *Chg%* columns with thousands separators, and the digits that changed light up green or red on every tick. Pick the columns (volume too) with the **⋯** button.
- **Sections** in the watchlist (*Major crypto*, *Metals*…): fold them, rename them, drag a whole section. ⋯ → *Add section…*
- **Flags**: click a row's left edge to flag it, right-click for seven colors, and a *Flagged* tab.
- **Resizable side panel**: drag its left edge; it's a little wider to start with.

## In 1.40.0

- **Bitstamp** added: every Bitstamp spot market (BTC/USD back to 2011, ETH, XRP, SOL… in USD, EUR, USDT and USDC) with every timeframe, live candles, the live order book and trades, watchlist, comparisons, alerts and the *Across exchanges* panel. Works in the web version too. Pick the **Bitstamp** chip in symbol search.

## In 1.39.0

- **Help button** (the **?** in the top bar; on a phone *More → Help*): the documentation, keyboard shortcuts, what's new, and **Report a problem**, which puts together the version, system and recent errors so a problem can be tracked down. You see it all first, nothing is sent by itself, and keys and passwords are left out.
- **Documentation website** with a page per topic, next to the web version: https://eigenlayerovich.github.io/candela/docs/
- **Phone layout**: long menus and dialogs (such as *More*) now scroll, so their last items can be reached.

## In 1.38.0

- **Screener alerts**: be told when a coin enters a screen (volume spikes, OI surges, funding, the OI signals, RSI, or your own conditions on any screener column), on Binance Futures, Bybit, OKX or Hyperliquid. Market → Screener → 🔔 Alert on this screen. They run on the alert server around the clock (phone, Telegram, Discord…) or in the app while it's open.

## In 1.37.0

- **Phone layout** (iPhone app and the web version on a phone): tabs at the bottom (Chart, Watchlist, Alerts, Market, More), a compact top bar with a pencil for the drawing tools, full-screen watchlist, alerts and dialogs, taller rows that are easier to tap.

## In 1.36.0

- **Charts open faster**: candles are saved on your device, so a chart you opened before shows at once and only downloads what's new; scrolling back reads saved candles. TOTAL, BTC.D and the other market-cap indices open in under a second after the first time.
- **More accurate market-cap indices**: coins delisted on Binance (such as XMR) are now priced from exchanges where they still trade, and a coin is only matched to a market whose price agrees (two coins can share a ticker).

## In 1.35.1

- **TOTAL and BTC.D in the watchlist**: added at the top (once; remove them like any symbol if you don't want them).
- **Exchanges button** in the top bar shows or hides the "across exchanges" panel.

## In 1.35.0

- **Crypto market cap and dominance**: TOTAL, TOTAL2, TOTAL3, OTHERS, TOTALE50, TOTALE100, and BTC.D, ETH.D, USDT.D, OTHERS.D and any top-125 coin's market cap or dominance, calculated like TradingView's CRYPTOCAP symbols. Symbol search → Market cap. Every timeframe, with indicators, the watchlist and alerts.

## In 1.34.0

- **Update from inside the app** (Windows): the update notice now has **Update now**: Baizak Charts downloads the new version, then **Restart and update** installs it and opens it again. This first time, install 1.34.0 by hand; from then on updates come through the app.
- **Mac**: **Download update** fetches the new .dmg and opens it, ready to drag into Applications.

## In 1.33.1

- **Arrange your watchlist**: drag symbols up and down (on phones and tablets by the grip at the left of each row), or right-click a symbol → Move to top / Move to bottom.

## In 1.33.0

- **New icon**: a gold B whose stem is a green candle, with a rising gold arrow. On Windows (program, taskbar, tray), Mac (Dock, menu bar), iPhone, the web version (browser tab, home screen) and in the app's top bar.

## In 1.32.1

- Fixes the blank icon of a taskbar pin (or desktop / Start menu shortcut) left over from before the rename: Baizak Charts now points old shortcuts at itself when it starts.

## In 1.32.0

- **Web version**: https://eigenlayerovich.github.io/candela/ opens Baizak Charts in any browser, on a computer or a phone, and can be installed on the home screen (iPhone: Share → Add to Home Screen) to open full screen like an app.

## In 1.31.0

- **iPhone and iPad app** (the `ios` folder, an Xcode project): install Baizak Charts on your own iPhone from a Mac with Xcode and a free Apple ID; see the README. Copying chart images goes to the iPhone clipboard, saved files open the share sheet, alerts show as iPhone notifications while the app is open.

## In 1.30.0

- **Baizak Charts for Mac**: Baizak-Charts-1.30.0-mac.dmg, one app for Apple silicon and Intel Macs, with the alert server built in, a menu-bar icon, the usual ⌘ shortcuts, notifications and *Open at login*. The first time, macOS asks you to allow it: System Settings → Privacy & Security → Open Anyway.

## In 1.29.1

- Fixes *Copy image to clipboard* in the Windows app ("This browser didn't allow copying the image").

## In 1.29.0

- **Candela is now Baizak Charts.** Updating keeps your charts, alerts, scripts and settings (they stay in the same folder). Quit the old app from the tray icon before running the new installer.
- **Copy a chart image to the clipboard**: the camera button now offers *Copy image to clipboard* (Alt+S), to paste straight into Telegram or any chat, and *Save image* (Alt+Shift+S) as before.
- **Watermark** in Chart settings: none, the symbol, or the symbol with Baizak Charts.

## In 1.28.0

- **Liquidation Heatmap** (estimated from open interest) and **Liquidity Heatmap** (the order book, recorded live) indicators, with color palettes.
- **Footprint** chart type: buy and sell volume at every price of each candle, imbalances, delta. Binance loads recent trades; Bybit and Hyperliquid fill in live.
- **TPO** chart type (market profile) with point of control, value area and initial balance.
- **Screener** (Market window): every perpetual on Binance Futures, Bybit, OKX or Hyperliquid with 15 metrics, an open-interest signal and 21 presets; and a **Market matrix** of the busiest markets.
- **Gray** theme, and a *Red up, green down* option in Chart settings.

## In 1.27.1

- Fixes Interactive Brokers in the Windows app ("The Interactive Brokers module is missing"): a part of the IBKR library was left out of 1.27.0.
- Corrected setup steps: IB Gateway has no "Enable ActiveX and Socket Clients" setting (its API is always on); only TWS does.

## In 1.27.0

- **Interactive Brokers**: chart stocks, ETFs, indices, futures, forex and metals from your IBKR account, live, through IB Gateway on your computer (read-only: Baizak Charts never places orders). Symbol search → Interactive Brokers… to set it up; IBKR results then come first under Stocks, Forex, Metals and Commodities. Watchlist, alerts (also on the alert server), comparisons and paper trading work with them too.

## In 1.26.0

- **Stock, forex, metal and commodity perpetuals** from more exchanges: OKX, Bitget, Gate.io and MEXC Futures join Binance Futures and Hyperliquid (with funding, mark price and open interest), plus tokenized stocks (xStocks, Ondo) on spot exchanges.
- **New search categories**: Stocks, Forex, Metals (gold, silver, platinum, palladium, copper, aluminum…) and Commodities, gathering every exchange. Exchange chips now list crypto only.

## In 1.25.0

- **Scale buttons** in each chart's bottom-right corner: % (percent / indexed to 100), L (logarithmic or arithmetic) and A (auto-fit).
- **Percent from the last price** at the mouse: the price scale shows how far the price under the cursor is from the current price (tap on touch screens).

## In 1.24.0

- **Order book and trades for Binance, Binance Futures, Bybit and Bybit Futures** charts (Book button), like Hyperliquid's: live book with grouping, depth and bid/ask balance; every trade with big ones highlighted.

## In 1.23.0

- **46 more indicators (124 in all)**: KDJ, Squeeze Momentum, WaveTrend, QQE, HalfTrend, Range Filter, ATR Trailing Stop, Chande Kroll Stop, Volatility Stop, RSI Divergence, Kernel Regression Envelope, Linear Regression Channel, Trading Sessions and ICT killzones, Volume Profile per day/week/month, Ulcer Index, Klinger, PVO, Williams Vix Fix and more.
- **Alerts with several conditions**: "+ Add condition" in the alert dialog; all true at once, or any one.

## In 1.22.0

- **Open Interest, Funding Rate and Long/Short Ratio** indicators with history, on any crypto chart (Binance, OKX or Bybit data; Hyperliquid's own hourly funding).
- **Live liquidations** from Binance, Bybit and OKX (Book button → Liquidations).
- **Market** window: funding rates on 9 exchanges side by side, an RSI heatmap of the top 40 coins, and the Fear & Greed index.

## In 1.21.0

- **New chart types**: Baseline, Step line, High-low, Volume candles, Line break and Range bars.
- **Indexed to 100** price scale (click the % button twice).
- **Several watchlists**: click the watchlist's name to switch, add, copy, rename or delete lists.
- **Themes**: Ocean, Slate and Paper next to Dark and Light (Chart settings).

## In 1.20.0

- **Hyperliquid order book and trades**: the **Book** button opens a live order book (grouping, depth bars, spread, bid/ask balance) and a trades feed (big trades highlighted, last minute's buy/sell volume) next to the chart. Click a price in the book to place a paper order there.

## In 1.19.0

- **Hyperliquid**: perpetuals (with hourly funding, mark and oracle price, open interest), the HIP-3 stock, index and commodity perps (TSLA, NVDA, GOLD…), and spot pairs (HYPE/USDC…). Live charts, every timeframe, watchlist, alerts and paper trading. No key needed.

## In 1.18.0

- **Alerts**: an expiry date, active hours (e.g. 09:00–17:00 Mon–Fri), zone alerts on rectangles (price enters or leaves), an **alert log** of everything that fired and why, and dedicated **Discord** and **Slack** channels on the alert server (each alert can pick its channels).
- **Strategy Tester**: Long / short breakdown, profit by weekday and by day, **Monte Carlo** (1,000 resampled histories: range of returns and drawdowns), and **slippage**.

To update the alert server too, restart `node server.js` (or the Windows app) after updating.

## In 1.17.0

- **Up to 16 charts** (4×2, 3×3, 4×3 and 4×4 grids) and **layout files**: export the current layout with its drawings and scripts, import it anywhere.
- **Drawings**: show a drawing only on some timeframes (Visibility); weak or strong magnet; hold Shift for horizontal, vertical or 45° lines; Fibonacci level sets (classic, extensions, OTE) and your own levels.
- **Watchlist**: All / Gainers / Losers tabs, 24h volume column, sort by any column.
- Press **?** for all keyboard shortcuts.

## In 1.16.0

- **Order flow**: Volume Delta and Cumulative Volume Delta (real taker volume on Binance, estimated elsewhere), and a **Volume Profile** of the visible range with point of control and value area.
- **Smart-money indicators**: Fair Value Gaps, Order Blocks, Liquidity Levels (buy/sell-side, equal highs/lows, swept levels) and Market Structure (BOS / CHoCH).
- **Fair value gap and Order block drawing tools** (Forecasting menu → Smart money): click a candle and the zone runs until it is filled or broken.

## In 1.15.0

- **Paper trading**: practise with a virtual $100,000 account (Trade button). Market, limit and stop orders with take profit and stop loss; up to 5 accounts; commission and leverage settings.
- Positions, orders, stops and targets are **lines on the chart**: drag them to move, right-click to cancel or close. Right-click the chart at a price to place a limit or stop order there.
- **Trade journal**: notes on each fill, journal entries, and stats (win rate, profit factor, best and worst trade).
- **Trade during Bar Replay** on a practice account, filled candle by candle, with a results card when the replay ends.

## In 1.14.0

- **Measure**: Shift + click on the chart (or the ruler in the toolbar) for a quick price/%/time measurement.
- **Alerts**: drag a price alert's line to move it; right-click an alert (on the chart or in the list) to edit or remove it.
- **Opacity** for every indicator color (0–100%), in the indicator's Style tab.
- Chart settings (background, colors) are also in the chart's right-click menu.

## In 1.13.0

- **45 more indicators (68 in all)**: Hull, DEMA, TEMA, VWMA, ALMA, KAMA, McGinley and other moving averages, Pivot Points (Traditional/Fibonacci/Woodie/Camarilla), Zig Zag, Williams Alligator and Fractals, MA Cross, Chandelier Exit, Envelopes, Awesome/Accelerator Oscillators, Aroon, Ultimate Oscillator, TRIX, KST, Fisher Transform, PPO, Connors RSI, Coppock, Vortex, TSI, Chaikin Money Flow and Oscillator, Accumulation/Distribution, Force Index, Ease of Movement, Choppiness, Historical Volatility, Bollinger %B and BandWidth, Mass Index and more.

## In 1.12.0

- **Condition alerts**: price or any indicator line crossing, crossing up/down, greater or less than a value or another line (RSI crossing 30, EMA 20 crossing EMA 50, price above SMA 200…). The bell on every indicator's legend opens them.
- **Alerts on drawn lines**: trend lines, rays, extended lines and parallel channels (Alert in the line's toolbar). Moving the line moves the alert.
- Price alerts can fire only when crossing up or only when crossing down.
- All of them also run on the alert server, with the app closed.

## In 1.11.0

- **Undo / redo** for drawings and indicators (Ctrl+Z / Ctrl+Y).
- **Object tree**: list, hide, lock and delete the indicators and drawings on a chart.
- **Bottom bar**: 1D 5D 1M 3M 6M YTD 1Y 5Y All date ranges, Go to date, clock and **time zone** setting.
- **Chart settings**: candle colors, background, grid, watermark, price line, countdown.
- **Saved layouts** and **indicator templates**.

## In 1.10.0

- **Bar Replay**: play history back candle by candle (Replay, top bar), with play/pause, speed and step.
- **Strategy Tester**: write a strategy in Baizak Script (buy / sell / sellshort / cover rules, optional stop and target) and backtest it: net profit, win rate, profit factor, drawdown, equity curve vs buy & hold, list of trades, trades marked on the chart. Two example strategies are in the script editor.

## In 1.9.0

- **Renko, Kagi and Point & Figure** chart types (with Auto/fixed box size and reversal under *Box…*). Heikin Ashi was already there.

## In 1.8.0

- **75 drawing tools** in five toolbar menus: lines, channels and pitchforks; Fibonacci and Gann; chart patterns, Elliott waves and cycles; long/short positions, forecasts, volume profiles and measurers; brushes, arrows and shapes. Star your favorites to keep them under the heart button.

## In 1.7.0

- **Line style for indicator lines**: thickness 1–4, Line / Line with breaks / Step line / Step line with breaks / Step line with diamonds, and a Price line option (indicator settings → Style).
- **New version notice**: Baizak Charts tells you when a newer release is out, with what's new and a Download button.

## In 1.6.0

- **Perpetual futures from Binance and Bybit**: charts (every timeframe, custom ones too), indicators, watchlist, comparisons and alerts. Under the chart title: funding rate and next funding time, mark and index price, open interest. The *Across exchanges* panel shows the perpetuals next to spot. Both exchanges block some countries, including the US.

## In 1.5.0

- **Indicators on another timeframe**: every built-in indicator (SMA, EMA, WMA, Bollinger Bands, RSI, MACD…) has a *Timeframe* setting. Set an SMA 200 to 1D and it shows the 200-day average on any chart: 4H, weekly, monthly.
- **Custom timeframes**: 2D, 3H, 12H, 2W, 45m, 1M, 3M… from the ⋯ timeframe menu → *Custom…*, or type a number on the chart. They work on every exchange, live.
- New standard timeframes: 8H and 1M (monthly).

## In 1.4.0

- **HTX and Bitfinex** added, for eleven crypto exchanges in all: charts with every timeframe, live updates, watchlist, comparisons, alerts, and the *Across exchanges* panel. Bitfinex, like KuCoin and MEXC, works in this app but not in a plain browser tab. HTX keeps only its latest 2,000 candles per timeframe.

## In 1.3.0

- **Bitget and MEXC** added, for nine crypto exchanges in all: charts with every timeframe, live updates, watchlist, comparisons, alerts, and the *Across exchanges* panel. MEXC, like KuCoin, works in this app but not in a plain browser tab.

## In 1.2.0

- **OKX and Gate.io** join Binance, Bybit, KuCoin, Kraken and Coinbase: charts with every timeframe, live updates, watchlist, comparisons, alerts, and the *Across exchanges* panel.

## In 1.1.0

- **More crypto exchanges**: Bybit, KuCoin, Kraken and Coinbase, next to Binance. Pick an exchange with the chips in the symbol search. Charts, every timeframe, watchlist, comparisons and alerts all work on them.
- **Across exchanges** panel: the chart's coin on every exchange, with price, 24h change and the gap to your chart.
- Bybit is blocked in some countries (for example the US); KuCoin works in this app but not in a plain browser tab.

## Download

- **Baizak-Charts-Setup-x.y.z.exe**: installer (recommended). Installs for your user only, no administrator rights needed.
- **Baizak-Charts-x.y.z-portable.exe**: a single file you can run from anywhere, no install.

Windows 10 or 11, 64-bit.

**"Windows protected your PC"**: the app isn't signed with a paid certificate, so Windows SmartScreen warns the first time. Click **More info → Run anyway**.

Closing the window keeps Baizak Charts running in the system tray so your alerts keep working; right-click the tray icon to quit or to turn on *Start with Windows*. See the README for everything else.

This build was made and tested (install, start, uninstall) on GitHub's Windows machines.
