# Practice and backtest

Bar Replay, paper trading and the Strategy Tester.

## Bar Replay

**Replay** (top bar) plays history back as if it were live, to practise reading the chart. Click it, then
click the candle where the replay should start (scroll left first to start further back). Everything after
that candle disappears; the controls at the bottom play the candles back (0.5 to 30 per second), step one
candle at a time (or `Shift+→`), or pick a new start. Indicators, drawings and the Strategy Tester follow the
replay, and indicators set to another timeframe only see the past. Alerts don't fire during a replay.
**Exit replay** returns to live data.

**All charts** (in the replay bar, with more than one chart in the layout) replays every chart on the same
clock: the chart you started on leads (play, step and speed there, or press Shift+→ on any of them), and the
others show only the candles that had closed by then, so a 15-minute chart next to a 1-hour one never shows
the future. Exiting the replay on the leading chart ends it everywhere.

## Paper trading

Practise trading with virtual money. Click **Trade** (top bar) to open the trading panel under the charts.
Each paper account starts with $100,000 (up to 5 accounts; rename, reset with any balance, or delete them in
the *Account* tab).

- **Orders**: *Buy* / *Sell* in the panel opens an order ticket: market, limit or stop, a quantity or an
  amount in dollars (or 10/25/50/100% of equity), and an optional take profit and stop loss. Right-click the
  chart at a price for *Buy limit / stop at …* and *Sell limit / stop at …* (a limit below the price buys
  cheaper, a stop above it buys on a breakout; the reverse for selling).
- **On the chart**: your position (with its open P&L), waiting orders, stop loss and take profit are lines
  with labels. Drag an order, stop loss or take profit line to move it; right-click a line to cancel the
  order, close the position or remove the stop.
- **Panel tabs**: *Positions* (close, edit TP/SL), *Orders* (cancel), *History* (every fill, with a note
  field for each), *Journal* (win rate, profit factor, best and worst trade, fees, and your own journal
  entries), *Account* (commission, leverage, starting balance, lines on/off).
- **Fills**: market orders fill at the last price; limit and stop orders, stops and targets fill when a price
  update reaches them (from the charts, the watchlist or alert feeds; Baizak Charts follows the symbols you have
  positions or orders in by itself). Commission defaults to 0.05% per fill. Leverage 1 means positions can be
  worth up to your equity; raise it in the Account tab. Buying while short reduces the short first.
- **In Bar Replay** the replaying chart trades on its own practice account (shown as *Replay practice*):
  orders, stops and targets fill candle by candle: at their price, or at the open if the candle opens past
  it (a candle that opens above a long's target is a take profit at the open, even if it then falls to the
  stop). If both are touched inside one candle, the stop counts. A stop or target placed by an order that
  fills during the candle is only checked at its own price, never at that candle's earlier open. When the replay ends you get the results:
  return, win rate, every fill, and a button to save the summary to your journal.

Everything is saved in the browser (or the Windows app). It is practice only: real fills differ (spread,
slippage, liquidity), and orders only fill while Baizak Charts is open.

## Strategy Tester (backtesting)

A strategy is a Baizak Script with trading rules:

```
name "EMA cross strategy"
strategy capital 10000 size 100 commission 0.1 stop 5
fast = ema(close, 9)
slow = ema(close, 21)
buy crossover(fast, slow)
sell crossunder(fast, slow)
```

- `buy` opens a long position (or turns a short into a long), `sell` closes it; `sellshort` opens a short
  (or turns a long into a short), `cover` closes it.
- The optional `strategy` line sets defaults: starting `capital`, order `size` (% of equity), `commission`
  (% per order), `stop` loss and take profit `target` (% from the entry; 0 = off), and `slippage` (% per fill:
  buys fill that much higher, sells that much lower).
- Rules are checked when a candle closes and orders fill at the next candle's open, so the test never looks
  ahead. Stops and targets are checked at each candle's open first (a gap past either fills there), then
  inside the candle; if one candle touches both, the stop counts. *Max drawdown* in money and in percent are
  each the largest on their own (the biggest fall in money isn't always the biggest in percent).

Add a strategy to a chart and the **Strategy Tester** opens below it (or click **Strategy** at the top):
*Overview* (net profit, win rate, profit factor, max drawdown, average trade, buy & hold, commission, and
the equity curve against buy & hold), *Long / short* (every statistic for all, long and short trades side
by side), *By day* (profit by weekday and day by day, in your time zone), *Monte Carlo* (1,000 made-up
histories drawn at random from the strategy's trades: the range of returns and drawdowns, and how often it
lost money), *Prop firm* (see below), *List of trades* (click one to see it on the chart), and *Properties* (change capital, size,
commission, stop, target and slippage without editing the script). The trades are marked on the
chart. It tests the candles loaded on the chart: scroll left to load more history. Two examples are in the
script editor: *Strategy: EMA cross* and *Strategy: RSI long/short*.

**How sure can you be?** The Overview gives a 95% range for the win rate and for the average trade's result
(*Edge per trade*): when the whole range is above zero the strategy likely has a real edge on these candles;
when it spans zero, the result could be luck.

**Prop firm** checks the backtest against a funded-account challenge: a profit target, a maximum daily loss,
a maximum total loss (both from the starting balance, open trades included) and a minimum number of trading
days. It says *Passed* (and when), *Failed* (which rule broke, and when), or *Not decided*, with the trading
days, the worst day and the deepest drop below the start. Set the four numbers to your firm's rules.
