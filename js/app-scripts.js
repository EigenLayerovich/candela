/* Baizak Charts — The Baizak Script editor.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ------------------------------------------------------------------ custom scripts: editor
const NEW_SCRIPT = `// My indicator: edit it, then press Save (Ctrl+S) or Add to chart (Ctrl+Enter)
name "My indicator"
overlay
input length = 20 "Length" min 1

basis = sma(close, length)
plot basis "Average" color blue width 2
`;

const EXAMPLES = [
  {
    title: 'Pine Script: Supertrend', desc: 'TradingView Pine Script runs as-is: paste any indicator or strategy',
    code: `//@version=5
// Pine Script® from TradingView runs here as-is: paste a script and press Add to chart.
indicator("Supertrend", overlay = true)
atrPeriod = input.int(10, "ATR Length", minval = 1)
factor = input.float(3.0, "Factor", minval = 0.01, step = 0.01)
[supertrend, direction] = ta.supertrend(factor, atrPeriod)
supertrend := barstate.isfirst ? na : supertrend
upTrend = plot(direction < 0 ? supertrend : na, "Up Trend", color = color.green, style = plot.style_linebr)
downTrend = plot(direction < 0 ? na : supertrend, "Down Trend", color = color.red, style = plot.style_linebr)
bodyMiddle = plot(barstate.isfirst ? na : (open + close) / 2, "Body Middle", display = display.none)
fill(bodyMiddle, upTrend, color.new(color.green, 90))
fill(bodyMiddle, downTrend, color.new(color.red, 90))
plotshape(direction < 0 and direction[1] > 0 ? supertrend : na, "Buy", shape.labelup, location.absolute, color.green, text = "Buy", textcolor = color.white)
plotshape(direction > 0 and direction[1] < 0 ? supertrend : na, "Sell", shape.labeldown, location.absolute, color.red, text = "Sell", textcolor = color.white)
alertcondition(direction[1] > direction, "Downtrend to uptrend")
alertcondition(direction[1] < direction, "Uptrend to downtrend")
`,
  },
  {
    title: 'Pine Script: strategy', desc: 'A Pine strategy with stop loss and take profit, backtested in the Strategy Tester',
    code: `//@version=5
strategy("MA cross with exits", overlay = true, initial_capital = 10000, default_qty_type = strategy.percent_of_equity, default_qty_value = 100, commission_type = strategy.commission.percent, commission_value = 0.1)
fastLen = input.int(10, "Fast MA", minval = 1)
slowLen = input.int(30, "Slow MA", minval = 2)
stopPct = input.float(3.0, "Stop loss %", step = 0.5) / 100
takePct = input.float(6.0, "Take profit %", step = 0.5) / 100
fast = ta.sma(close, fastLen)
slow = ta.sma(close, slowLen)
if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("Long")
if strategy.position_size > 0
    strategy.exit("Exit", "Long", stop = strategy.position_avg_price * (1 - stopPct), limit = strategy.position_avg_price * (1 + takePct))
plot(fast, "Fast", color.blue)
plot(slow, "Slow", color.orange)
`,
  },
  {
    title: 'Strategy: EMA cross', desc: 'Backtest: buy when the fast EMA crosses above the slow one, with a stop loss',
    code: `// A strategy: Baizak Charts buys and sells on these signals and shows the result in the
// Strategy Tester (button "Strategy" at the top). Orders fill at the next candle's open.
name "EMA cross strategy"
strategy capital 10000 size 100 commission 0.1 stop 5
input fastLen = 9 "Fast EMA" min 1
input slowLen = 21 "Slow EMA" min 2

fast = ema(close, fastLen)
slow = ema(close, slowLen)

buy crossover(fast, slow)
sell crossunder(fast, slow)

plot fast "Fast" color blue
plot slow "Slow" color orange
`,
  },
  {
    title: 'Strategy: RSI long/short', desc: 'Backtest: long when RSI leaves oversold, short when it leaves overbought',
    code: `// Long when RSI climbs back above 30, short when it falls back below 70.
// Each signal also closes the opposite position.
name "RSI reversal strategy"
strategy capital 10000 size 100 commission 0.1 stop 4 target 8
input length = 14 "RSI length" min 2

r = rsi(close, length)
buy crossover(r, 30)
sellshort crossunder(r, 70)
`,
  },
  {
    title: 'RSI with signal line', desc: 'Oscillator with a smoothed signal, zones and cross markers',
    code: `// RSI with a smoothed signal line, an overbought/oversold zone,
// and markers where RSI leaves the oversold zone.
name "RSI + Signal"
input length = 14 "RSI length" min 1
input smooth = 9 "Signal length" min 1
input source = close "Source"

r = rsi(source, length)
s = ema(r, smooth)

level 70
level 30
fill 70, 30 color fade(purple, 0.08)
plot r "RSI" color purple width 2
plot s "Signal" color orange
mark crossover(r, 30) "Up" below color green
mark crossunder(r, 70) "Down" above color red
`,
  },
  {
    title: 'Moving average cross', desc: 'Two averages, shaded by trend, with buy/sell markers',
    code: `// Fast/slow moving average cross with a trend-colored band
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
`,
  },
  {
    title: 'MACD with 4-color histogram', desc: 'Histogram colored by direction and momentum',
    code: `// MACD where the histogram color shows direction (green/red)
// and whether momentum is growing (strong) or fading (light).
name "MACD Pro"
input fast = 12 "Fast length" min 1
input slow = 26 "Slow length" min 1
input signal = 9 "Signal length" min 1

m = ema(close, fast) - ema(close, slow)
s = ema(m, signal)
h = m - s

up = h >= 0
growing = up ? h > h[1] : h < h[1]
plot h "Histogram" style histogram color up ? (growing ? #22AB94 : #9FDCCF) : (growing ? #F7525F : #FAB3B9)
plot m "MACD" color blue width 1.5
plot s "Signal" color orange width 1.5
level 0
`,
  },
  {
    title: 'Bollinger %B', desc: 'Where price sits inside the Bollinger Bands',
    code: `// %B = 0 at the lower band, 1 at the upper band
name "Bollinger %B"
short "%B"
input length = 20 "Length" min 1
input mult = 2.0 "Std dev" min 0.1

basis = sma(close, length)
dev = mult * stdev(close, length)
pb = (close - (basis - dev)) / (2 * dev)

level 1
level 0.5
level 0
fill 1, 0 color fade(teal, 0.06)
plot pb "%B" color pb > 1 ? red : pb < 0 ? green : teal width 2
`,
  },
  {
    title: 'Volume spikes', desc: 'Marks candles with unusually high volume',
    code: `// Flags bars whose volume is far above its recent average
name "Volume Spikes"
overlay
input length = 20 "Average length" min 1
input factor = 2.5 "Spike factor" min 1

spike = volume > sma(volume, length) * factor
mark spike and close >= open "Vol" below color green
mark spike and close < open "Vol" above color red
`,
  },
  {
    title: 'ATR trailing stop', desc: 'Volatility stop line that flips with the trend',
    code: `// A simple volatility channel: price above the line is an uptrend
name "ATR Stop"
overlay
input length = 14 "ATR length" min 1
input mult = 3.0 "Multiplier" min 0.1

a = atr(length) * mult
longStop = highest(close, length) - a
shortStop = lowest(close, length) + a
trend = close > shortStop[1] ? 1 : close < longStop[1] ? -1 : 0
dir = valuewhen(trend != 0, trend)
stopLine = dir > 0 ? longStop : shortStop

plot stopLine "Stop" color dir > 0 ? green : red width 2
mark cross(dir, 0) and dir > 0 "Long" below color green
mark cross(dir, 0) and dir < 0 "Short" above color red
`,
  },
];

const scriptById = (id) => state.scripts.find((s) => s.id === id);

// Push a saved script to every chart that uses it (moving it between pane and price chart if needed).
function applyScriptToCharts(id, def) {
  const defId = 'script:' + id;
  for (const s of slots) {
    const c = s.chart;
    let changed = false;
    for (const ind of [...c.indicators]) {
      if (ind.def.id !== defId || (ind.pane === c.main) === !!def.overlay) continue;
      const keep = { params: ind.params, colors: ind.colors, visible: ind.visible, styles: ind.styles, tf: ind.tf };
      c.removeIndicator(ind.id);
      c.addIndicator(def, keep.params, { colors: keep.colors, visible: keep.visible, styles: keep.styles, tf: keep.tf });
      changed = true;
    }
    if (c.replaceDef(defId, def) || changed) s.persistIndicators();
  }
}

function removeScriptFromCharts(id) {
  for (const s of slots) {
    const doomed = s.chart.indicators.filter((i) => i.def.id === 'script:' + id);
    for (const ind of doomed) s.chart.removeIndicator(ind.id);
    if (doomed.length) s.persistIndicators();
  }
  // charts not currently shown in the layout
  for (const cfg of state.charts) if (cfg.indicators) cfg.indicators = cfg.indicators.filter((i) => i.type !== 'script:' + id);
}

const LINE_H = 20, PAD_TOP = 10;

function openScriptEditor(startId) {
  let cur = { id: null };
  let result = null; // last check: { ok, def } or { ok: false, error }
  let deleteArmed = false;

  const ta = h('textarea', { class: 'code-input', id: 'scriptCode', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', wrap: 'off', 'aria-label': 'Script code' });
  const hl = h('pre', { class: 'code-hl', 'aria-hidden': 'true' });
  const gutter = h('div', { class: 'code-gutter', 'aria-hidden': 'true' });
  const errLine = h('div', { class: 'code-errline' });
  errLine.hidden = true;
  const area = h('div', { class: 'code-area' }, hl, errLine, ta);
  const status = h('div', { class: 'se-status', role: 'status' });
  const list = h('div', { class: 'se-list' });

  const saveBtn = h('button', { class: 'btn', title: 'Save (Ctrl+S)', onclick: () => doSave() }, 'Save');
  const addBtn = h('button', { class: 'btn primary', title: 'Add to the active chart (Ctrl+Enter)', onclick: () => addToChart() }, 'Add to chart');
  const delBtn = h('button', { class: 'btn ghost danger-text', onclick: () => doDelete() }, 'Delete');
  const shareBtn = h('button', { class: 'btn ghost', title: 'Share this script as a link', onclick: () => { const sc = cur.id && scriptById(cur.id); if (sc) shareScript(sc); else toast('Save the script first', 'info'); } }, 'Share…');

  // ---- reference panel
  const R = CS.reference();
  const refRow = (code, doc, insert) => {
    const row = h('div', { class: 'ref-row' + (insert ? ' ins' : '') }, h('code', {}, code), h('span', {}, doc));
    if (insert) { row.title = 'Click to insert'; row.addEventListener('click', () => insertText(insert)); }
    return row;
  };
  const section = (title, rows, open = false) => {
    const d = h('details', { class: 'ref-sec' }, h('summary', {}, title), ...rows);
    d.open = open;
    return d;
  };
  const ref = h('div', { class: 'se-ref' },
    h('div', { class: 'se-ref-head' }, 'Reference'),
    section('Pine Script (TradingView)', [h('p', { class: 'muted ref-note' }, 'Paste a TradingView Pine Script (v4, v5 or v6) and it runs as-is: inputs, plots, fills, shapes, labels, lines, boxes, tables, user functions and types, arrays and maps, request.security on this symbol\'s higher timeframes, alertcondition, and strategies in the Strategy Tester. Not yet: libraries (import), other symbols in request.security, lower timeframes, matrices and trailing stops. Pine Script is a trademark of TradingView, Inc.')], false),
    section('Statements', R.statements.map(([c, d]) => refRow(c, d)), true),
    section('Operators', R.operators.map(([c, d]) => refRow(c, d))),
    section('Built-in values', R.series.map(([c, d]) => refRow(c, d))),
    ...Object.entries(R.functions).map(([g, fns]) => section(g, fns.map(([sig, d, name]) => refRow(sig, d, name + '(')))),
    section('Colors', [h('div', { class: 'ref-colors' }, R.colors.map(([n, c]) => {
      const b = h('button', { class: 'ref-color', title: c, onclick: () => insertText(n) }, h('i', { style: `background:${c}` }), n);
      return b;
    })), h('p', { class: 'muted' }, 'Also #RRGGBB, rgba(r, g, b, a) and fade(color, opacity).')]));

  const body = h('div', { class: 'se' },
    h('div', { class: 'se-side' }, list),
    h('div', { class: 'se-main' }, h('div', { class: 'code-wrap' }, gutter, area), status),
    ref);
  const m = openModal('Script editor', body, { cls: 'xwide', footer: [delBtn, shareBtn, h('span', { class: 'spacer' }), h('span', { class: 'muted se-hint' }, 'Ctrl+S saves · Ctrl+Enter adds to chart'), saveBtn, addBtn] });

  // ---- editor state
  const savedCode = () => (cur.id ? (scriptById(cur.id) || {}).code : null);
  const isDirty = () => ta.value !== savedCode();
  const draftKey = () => cur.id || '__new__';

  function load(id) {
    cur = { id };
    const sc = id && scriptById(id);
    ta.value = id ? state.scriptDrafts[id] ?? sc.code : state.scriptDrafts.__new__ ?? NEW_SCRIPT;
    deleteArmed = false;
    ta.scrollTop = 0;
    ta.setSelectionRange(0, 0);
    refresh(true);
    renderList();
  }

  function loadExample(ex) {
    cur = { id: null };
    ta.value = ex.code;
    ta.scrollTop = 0;
    refresh(true);
    renderList();
    ta.focus();
    ta.setSelectionRange(0, 0);
  }

  function renderList() {
    list.innerHTML = '';
    list.appendChild(h('button', { class: 'btn se-new', onclick: () => { delete state.scriptDrafts.__new__; save(); load(null); ta.focus(); } }, '+ New script'));
    list.appendChild(h('div', { class: 'menu-label' }, 'My scripts'));
    const items = [];
    if (!cur.id) items.push({ id: null, name: (result && result.ok && result.def.name) || 'Untitled', unsaved: true });
    else if (state.scriptDrafts.__new__) items.push({ id: null, name: 'Untitled', unsaved: true });
    for (const sc of state.scripts) items.push({ id: sc.id, name: sc.name || 'Untitled', unsaved: !!state.scriptDrafts[sc.id] });
    if (!items.length) list.appendChild(h('div', { class: 'muted se-empty' }, 'Nothing saved yet.'));
    for (const it of items) {
      const row = h('button', { class: 'se-item' + (it.id === cur.id ? ' active' : ''), onclick: () => { if (it.id !== cur.id) load(it.id); } },
        h('span', {}, it.name), it.unsaved ? h('i', { class: 'se-dot', title: 'Unsaved changes' }) : null);
      list.appendChild(row);
    }
    list.appendChild(h('div', { class: 'menu-label' }, 'Examples'));
    for (const ex of EXAMPLES) list.appendChild(h('button', { class: 'se-item ex', title: ex.desc, onclick: () => loadExample(ex) }, h('span', {}, ex.title), h('small', {}, ex.desc)));
  }

  let checkTimer = null;
  function refresh(immediate) {
    hl.innerHTML = CS.highlight(ta.value);
    const lines = ta.value.split('\n').length;
    if (gutter.childElementCount !== lines) gutter.innerHTML = Array.from({ length: lines }, (_, i) => `<div>${i + 1}</div>`).join('');
    syncScroll();
    // keep unsaved edits so closing the editor never loses work
    if (isDirty() && !(cur.id === null && ta.value === NEW_SCRIPT)) state.scriptDrafts[draftKey()] = ta.value;
    else delete state.scriptDrafts[draftKey()];
    save();
    clearTimeout(checkTimer);
    if (immediate) check(); else checkTimer = setTimeout(check, 220);
    updateButtons();
  }

  function check() {
    errLine.hidden = true;
    status.innerHTML = '';
    try {
      const def = CS.compile(ta.value, cur.id || 'draft');
      const testBars = active && active.chart.raw.length ? active.chart.raw : MD.demoBars('1h', 500);
      const t0 = performance.now();
      const ran = def.calc(testBars, IND.defaults(def), def.pine && active ? { symbol: active.symbol, interval: active.chart.rawInterval } : undefined) || {};
      const ms = performance.now() - t0;
      result = { ok: true, def };
      const where = (def.pine ? 'Pine Script · ' : '') + (def.overlay ? 'on the price chart' : 'in its own pane');
      const what = [
        def.plots.filter((p) => p.style !== 'mark').length && `${def.plots.filter((p) => p.style !== 'mark').length} plot${def.plots.filter((p) => p.style !== 'mark').length > 1 ? 's' : ''}`,
        def.plots.filter((p) => p.style === 'mark').length && `${def.plots.filter((p) => p.style === 'mark').length} marker type${def.plots.filter((p) => p.style === 'mark').length > 1 ? 's' : ''}`,
        def.inputs.length && `${def.inputs.length} input${def.inputs.length > 1 ? 's' : ''}`,
      ].filter(Boolean).join(', ');
      status.className = 'se-status ok';
      status.append(h('b', {}, '✓ Ready'), ` ${def.name} · ${where}${what ? ' · ' + what : ''} · ran on ${testBars.length} bars in ${ms < 1 ? '<1' : Math.round(ms)} ms`);
      // Pine features that are ignored or only approximated: say so, with the line
      const notes = (def.warnings || []).concat(((ran.$pine || {}).warns || []).map((msg) => ({ msg })));
      for (const w of notes) {
        const row = h('div', { class: 'se-warn' }, '⚠ ');
        if (w.line) row.append(h('button', { class: 'linklike', onclick: () => goTo(w.line, 1) }, `Line ${w.line}`), ': ');
        row.append(w.msg);
        status.append(row);
      }
    } catch (e) {
      const line = e.line || 1, col = e.col || 1;
      result = { ok: false, error: e };
      status.className = 'se-status err';
      const go = h('button', { class: 'linklike', onclick: () => goTo(line, col) }, `Line ${line}, column ${col}`);
      status.append(h('b', {}, '✗ '), go, ': ' + (e instanceof CS.ScriptError ? e.message : 'Unexpected error: ' + e.message));
      if (!(e instanceof CS.ScriptError)) console.error(e);
      errLine.dataset.line = line;
      errLine.hidden = false;
      syncScroll();
    }
    if (!cur.id) renderList();
    updateButtons();
  }

  function updateButtons() {
    const ok = !!(result && result.ok);
    const dirty = isDirty();
    saveBtn.disabled = !ok || !dirty;
    saveBtn.textContent = cur.id && !dirty ? 'Saved' : 'Save';
    addBtn.disabled = !ok;
    addBtn.textContent = dirty ? 'Save & add to chart' : 'Add to chart';
    delBtn.hidden = !cur.id;
    shareBtn.hidden = !cur.id;
    delBtn.textContent = deleteArmed ? 'Click again to delete' : 'Delete';
  }

  function offsetOf(line, col) {
    const lines = ta.value.split('\n');
    let off = 0;
    for (let i = 0; i < line - 1 && i < lines.length; i++) off += lines[i].length + 1;
    return Math.min(ta.value.length, off + col - 1);
  }
  function goTo(line, col) {
    const off = offsetOf(line, col);
    ta.focus();
    ta.setSelectionRange(off, off);
    ta.scrollTop = Math.max(0, (line - 4) * LINE_H);
    syncScroll();
  }

  function syncScroll() {
    hl.scrollTop = ta.scrollTop;
    hl.scrollLeft = ta.scrollLeft;
    gutter.scrollTop = ta.scrollTop;
    if (!errLine.hidden) errLine.style.top = PAD_TOP + (errLine.dataset.line - 1) * LINE_H - ta.scrollTop + 'px';
  }

  function insertText(text) {
    ta.focus();
    ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
    refresh();
  }

  function doSave() {
    if (!result || !result.ok) return null;
    let sc = cur.id && scriptById(cur.id);
    if (!sc) {
      sc = { id: uid(), code: '' };
      state.scripts.push(sc);
      delete state.scriptDrafts.__new__;
      cur.id = sc.id;
    }
    sc.code = ta.value;
    sc.name = result.def.name;
    delete state.scriptDrafts[sc.id];
    const def = compileSaved(sc);
    if (def) applyScriptToCharts(sc.id, def);
    recheckMarkerAlerts();
    pushScriptToServer(sc);
    save();
    renderList();
    updateButtons();
    toast(`Saved "${sc.name}"`, 'info', 1800);
    return def;
  }

  function addToChart() {
    const def = isDirty() || !cur.id ? doSave() : scriptDefs.get(cur.id);
    if (!def) return;
    active.chart.addIndicator(def);
    active.persistIndicators();
    toast(`Added "${def.name}" to ${bare(active.symbol)}`, 'info', 2200);
  }

  function doDelete() {
    if (!cur.id) return;
    if (!deleteArmed) { deleteArmed = true; updateButtons(); setTimeout(() => { deleteArmed = false; updateButtons(); }, 3000); return; }
    const sc = scriptById(cur.id);
    removeScriptFromCharts(cur.id);
    state.scripts = state.scripts.filter((s) => s.id !== cur.id);
    delete state.scriptDrafts[cur.id];
    scriptDefs.delete(cur.id);
    recheckMarkerAlerts();
    deleteScriptOnServer(cur.id);
    save();
    toast(`Deleted "${sc ? sc.name : 'script'}"`, 'info', 2000);
    load(state.scripts.length ? state.scripts[0].id : null);
  }

  // ---- editing behavior
  ta.addEventListener('input', () => { deleteArmed = false; refresh(); });
  ta.addEventListener('scroll', syncScroll);
  // shortcuts work while the editor is open, wherever the focus is (saving rebuilds the script
  // list, which can drop focus to the page)
  const onKey = (e) => {
    if (!m.dlg.isConnected) { document.removeEventListener('keydown', onKey, true); return; }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopPropagation(); doSave(); }
    else if (mod && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); addToChart(); }
  };
  document.addEventListener('keydown', onKey, true);
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return; // closes the editor (drafts are kept)
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key.toLowerCase() === 's' || e.key === 'Enter')) return; // handled above
    e.stopPropagation();
    if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); insertText('  '); return; }
    if (e.key === 'Enter' && !mod) {
      // keep the current line's indentation
      const before = ta.value.slice(0, ta.selectionStart), indent = before.slice(before.lastIndexOf('\n') + 1).match(/^[ \t]*/)[0];
      if (indent) { e.preventDefault(); insertText('\n' + indent); }
    }
  });

  const startWith = startId && scriptById(startId) ? startId : !state.scriptDrafts.__new__ && state.scripts.length && startId !== null ? state.scripts[0].id : null;
  load(startWith);
  ta.focus();
  return m;
}
