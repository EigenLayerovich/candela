// Checks of the trading simulation and the CSV import (run by CI before the web version is published):
// stop loss / take profit on gaps, the largest drawdown in percent, and rejected or repeated CSV rows.
//   node .github/scripts/sim-test.js
'use strict';
const path = require('path');
const root = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
require(root + '/js/backtest.js'); require(root + '/js/paper.js'); require(root + '/js/data.js');
const { backtest } = globalThis.CandelaBacktest, P = globalThis.CandelaPaper;
const bar = (t, o, h, l, c) => ({ t, o, h, l, c, v: 1 });
let fails = 0; const ok = (name, cond, got) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  got ' + JSON.stringify(got))); if (!cond) fails++; };

// 4a. backtest: long entered at 100, target 105 (5%), stop 95 (5%); next candle opens 110 then dips to 94
{
  const bars = [bar(1, 100, 100, 100, 100), bar(2, 100, 101, 99, 100), bar(3, 110, 112, 94, 100), bar(4, 100, 100, 100, 100)];
  const r = backtest(bars, { $buy: [1, 0, 0, 0] }, { capital: 10000, size: 100, commission: 0, slippage: 0, stop: 5, target: 5 });
  const t = r.trades[0];
  ok('backtest gap above target = take profit at the open (110)', t && t.reason === 'Take profit' && Math.abs(t.exitPrice - 110) < 1e-9, t && [t.reason, t.exitPrice]);
}
// 4b. backtest: gap below stop = stop at the open
{
  const bars = [bar(1, 100, 100, 100, 100), bar(2, 100, 101, 99, 100), bar(3, 90, 106, 88, 100), bar(4, 100, 100, 100, 100)];
  const t = backtest(bars, { $buy: [1, 0, 0, 0] }, { capital: 10000, size: 100, commission: 0, slippage: 0, stop: 5, target: 5 }).trades[0];
  ok('backtest gap below stop = stop at the open (90)', t && t.reason === 'Stop loss' && t.exitPrice === 90, t && [t.reason, t.exitPrice]);
}
// 4c. both inside the candle, opening between: stop first, at the stop price
{
  const bars = [bar(1, 100, 100, 100, 100), bar(2, 100, 101, 99, 100), bar(3, 100, 106, 94, 100), bar(4, 100, 100, 100, 100)];
  const t = backtest(bars, { $buy: [1, 0, 0, 0] }, { capital: 10000, size: 100, commission: 0, slippage: 0, stop: 5, target: 5 }).trades[0];
  ok('backtest both touched inside = stop at 95', t && t.reason === 'Stop loss' && Math.abs(t.exitPrice - 95) < 1e-9, t && [t.reason, t.exitPrice]);
}
// 4d. short mirror: gap below a short's target = take profit at the open
{
  const bars = [bar(1, 100, 100, 100, 100), bar(2, 100, 101, 99, 100), bar(3, 90, 106, 88, 100), bar(4, 100, 100, 100, 100)];
  const t = backtest(bars, { $sellshort: [1, 0, 0, 0] }, { capital: 10000, size: 100, commission: 0, slippage: 0, stop: 5, target: 5 }).trades[0];
  ok('backtest short gap below target = take profit at 90', t && t.reason === 'Take profit' && t.exitPrice === 90, t && [t.reason, t.exitPrice]);
}
// 4e. paper replay: an existing long with TP 105 / SL 95, the candle opens 110 and dips to 94
{
  const acc = P.newAccount('t', 100000);
  P.placeOrder(acc, { sym: 'X', side: 'buy', type: 'market', qty: 1, tp: 105, sl: 95 }, 100, 1);
  const f = P.onBar(acc, 'X', bar(2, 110, 112, 94, 100));
  const c = f.find((x) => x && /Stop|Take/.test(x.reason));
  ok('paper gap above TP = take profit at 110', c && c.reason === 'Take profit' && c.price === 110, c && [c.reason, c.price]);
}
// 4f. paper replay: a limit buy filled during the candle at 100 with SL 95 / TP 105; the candle opened at 110,
//     so its bracket must not use that open: the low 94 touches the stop at 95 (not 110)
{
  const acc = P.newAccount('t', 100000);
  P.placeOrder(acc, { sym: 'X', side: 'buy', type: 'limit', price: 100, qty: 1, tp: 105, sl: 95 }, 111, 1);
  const f = P.onBar(acc, 'X', bar(2, 110, 112, 94, 100));
  const c = f.find((x) => x && /Stop|Take/.test(x.reason));
  ok('paper bracket made mid-candle exits at its level (95), not the open', c && c.reason === 'Stop loss' && c.price === 95, c && [c.reason, c.price]);
}
// 5. drawdown: 100 → 80 → 300 → 270 is 20% (not 10%)
{
  const closes = [100, 80, 300, 270];
  const bars = closes.map((c, i) => bar(i + 1, c, c, c, c));
  // hold a long from the first open: buy signal on a dummy first bar
  const bars2 = [bar(0, 100, 100, 100, 100), ...bars];
  const r = backtest(bars2, { $buy: [1, 0, 0, 0, 0] }, { capital: 100, size: 100, commission: 0, slippage: 0 });
  ok('max drawdown % = 20 (equity ' + r.equity.map((e) => Math.round(e)).join(' → ') + ')', Math.abs(r.stats.maxDrawdownPct - 20) < 1e-9, r.stats.maxDrawdownPct);
  ok('max drawdown money = 30', Math.abs(r.stats.maxDrawdown - 30) < 1e-9, r.stats.maxDrawdown);
}
const csv = `Date,Open,High,Low,Close,Volume
2026-01-01,100,110,90,105,10
2026-01-02,105,112,,108,11
2026-01-03,108,115,100,110,12
2026-01-03,108,116,101,111,13
2026-01-04,110,109,100,105,5
2026-01-05,105,abc,100,104,
2026-01-06,104,108,99,107,1`;
const MD = globalThis.MarketData;
let r; try { r = MD.parseCSV(csv); } catch (e) { r = { err: e.message }; }
ok('no candle with a 0 low', r.bars && r.bars.every((b) => b.l > 0), r.bars);
ok('one candle per time', r.bars && new Set(r.bars.map((b) => b.t)).size === r.bars.length, r.bars && r.bars.map((b) => b.t));
ok('the later duplicate row is kept (close 111)', r.bars && r.bars.find((b) => b.t === Date.parse('2026-01-03T00:00')) && r.bars.find((b) => b.t === Date.parse('2026-01-03T00:00')).c === 111, r.bars);
ok('blank low, high below open/close and a text high are reported', r.rejected && r.rejected.map((x) => x.line).join() === '3,6,7', r.rejected);
ok('duplicates counted', r.duplicates === 1, r.duplicates);
ok('3 good candles', r.bars && r.bars.length === 3, r.bars && r.bars.length);
const eu = MD.parseCSV('Date;Open;High;Low;Close\n2026-01-01;1234,5;1240,0;1230,25;1235,75\n2026-01-02;1235,75;1250;1233;1249,5');
ok('decimal commas with ";"', eu.bars[0].o === 1234.5 && eu.bars[0].l === 1230.25, eu.bars[0]);
const us = MD.parseCSV('Date,Open,High,Low,Close\n2026-01-01,"1,234.5","1,240.0","1,230.25","1,235.75"\n2026-01-02,1235.75,1250,1233,1249.5');
ok('thousands commas with ","', us.bars[0].o === 1234.5, us.bars[0]);
process.exit(fails ? 1 : 0);
