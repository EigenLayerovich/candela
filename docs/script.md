# Baizak Script

Write your own indicators and strategies.

## Custom indicators: Baizak Script

Click **Scripts** in the top bar (or *Write a new script…* in the Indicators dialog) to open the editor.
It has syntax highlighting, live error checking with line numbers, six example scripts, and a built-in
reference. Saved scripts appear under *My scripts* in the Indicators dialog, get a normal settings
dialog for their inputs and colors, and editing a script updates every chart that uses it.

```
// Fast/slow moving average cross with a trend-colored band
name "MA Cross"
overlay
input fast = 9 "Fast length" min 1
input slow = 21 "Slow length" min 1

f = ema(close, fast)
s = sma(close, slow)

fill f, s color f > s ? fade(green, 0.15) : fade(red, 0.15)
plot f "Fast" color blue width 2
plot s "Slow" color orange width 2
mark crossover(f, s) "Buy" below color green
mark crossunder(f, s) "Sell" above color red
```

**How it works.** Every value is a series (one number per bar), and operators work bar by bar:
`close - open`, `close > open ? green : red`, and `x[1]` for the previous bar. There are no loops, so
every script finishes, and scripts run in Baizak Charts' own interpreter: they can't touch the page, the
network or your data.

| Statement | Meaning |
| --- | --- |
| `name "Title"` / `short "Abbr"` | Name in the legend |
| `overlay` | Draw on the price chart (default: own pane) |
| `input len = 14 "Label" min 1 max 200` | A setting; defaults can be a number, `true`/`false`, or a source like `close` |
| `x = expression` | Name a calculation |
| `plot x "Label" color red width 2 style histogram` | Draw a series (`line`, `histogram`, `dots`); color can change per bar |
| `mark condition "Buy" below color green` | Marker on bars where the condition is true; can trigger alerts |
| `level 70` | Dashed horizontal line |
| `fill a, b color fade(blue, 0.1)` | Shade between two series or two levels |

Built-ins: `open high low close volume hl2 hlc3 ohlc4 time bar_index hour minute dayofweek dayofmonth
month year`, and functions `sma ema wma rma hma vwma linreg rsi stoch cci atr tr stdev highest lowest
change roc sum cum crossover crossunder cross rising falling barssince valuewhen if nz isna abs sqrt
log log10 exp floor ceil sign round pow min max avg clamp rgba rgb fade`. The editor's reference panel
documents each one.

## Pine Script (TradingView scripts)

Paste a TradingView Pine Script® into the script editor (Scripts in the top bar, *+ New script*) and it runs
as-is: Baizak Charts has its own Pine engine. Versions 4, 5 and 6 work. Two examples are in the editor's list.

- **What runs**: `indicator()`, `strategy()` and v4's `study()`; every `input.*` (they get a normal settings
  dialog: numbers, on/off, lists, sources, colors, timeframes, text); `plot` (lines, step lines, histograms,
  columns, circles, areas, per-bar colors, offsets), `hline`, `fill`, `bgcolor`, `plotshape`, `plotchar`,
  `plotarrow`, `plotcandle`, `plotbar`; `label`, `line`, `box`, `linefill` and `table` drawings; `var` and
  `varip`, `if`/`else`, `switch`, `for`, `for … in`, `while`, your own functions, `method`s and types
  (`type`), tuples; arrays and maps; about 170 built-ins: the `ta.*` indicators (sma, ema, rma, rsi, macd, bb,
  atr, supertrend, sar, dmi, stoch, pivots, vwap, valuewhen, barssince…), `math.*`, `str.*`, `color.*`,
  `timeframe.*`, `syminfo.*`, `barstate.*`, time functions and sessions.
- **request.security** works for this chart's symbol on a higher timeframe (a daily average on a 1H chart),
  with Pine's usual lookahead and gaps rules.
- **Alerts**: every `plotshape`, `plotchar`, `alertcondition` and `alert()` can be an alert (the bell on the
  script's legend row), also on the alert server with the browser closed.
- **Strategies** run in the Strategy Tester: `strategy.entry`, `strategy.close`, `strategy.close_all`,
  `strategy.order`, and `strategy.exit` with stop and limit prices or profit and loss in ticks, plus
  `strategy.position_size`, `position_avg_price`, `equity`, `netprofit` and the trade counts. Orders fill at
  the next candle's open, like the Strategy Tester's own rules. The order size is a percentage of equity
  (`default_qty_type=strategy.percent_of_equity`); other sizes use 100%, which you can change in Properties.
- **Not yet**: libraries (`import`), `request.security` for other symbols or lower timeframes, matrices,
  `polyline`, `chart.point`, trailing stops in `strategy.exit`, pyramiding. `barcolor` is ignored. The editor
  says which line uses something that isn't supported, or what was ignored.
- `ta.*` functions called only on some candles (inside an `if`, or only on the last candle) are worked out
  from the full price history, so a table showing `ta.rsi(close, 14)` on the last candle shows the RSI.

Pine Script is a trademark of TradingView, Inc. Baizak Charts' engine is its own, written from the public
language reference.

## Adding a built-in indicator in JavaScript

Indicators live in `js/indicators.js` as plain objects. Add one to `DEFS`:

```js
{
  id: 'mom', name: 'Momentum', short: 'MOM', overlay: false,
  inputs: [{ key: 'length', label: 'Length', type: 'int', def: 10, min: 1 }],
  plots: [{ key: 'mom', name: 'Momentum', color: '#3D8BFD' }],
  levels: [0],
  calc: (bars, p) => ({ mom: bars.map((b, i) => i >= p.length ? b.c - bars[i - p.length].c : NaN) }),
}
```

It shows up in the Indicators dialog automatically, with a settings panel generated from `inputs`.
