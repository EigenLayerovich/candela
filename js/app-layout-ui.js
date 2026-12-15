/* Baizak Charts — Resizable dividers, the status pill and toasts, actions on the active chart, the top bar, box/row settings and the layout menu.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ------------------------------------------------------------------ resizable dividers
// Sizes are kept per layout as relative track weights: { cols: [..], rows: [..] }.
const MIN_TRACK = { cols: 160, rows: 110 }; // smallest chart size in px

function sizesFor(key) {
  const L = LAYOUTS[key], sz = state.layoutSizes && state.layoutSizes[key];
  const ok = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => v > 0 && isFinite(v));
  return sz && ok(sz.cols, L.cols) && ok(sz.rows, L.rows) ? sz : { cols: Array(L.cols).fill(1), rows: Array(L.rows).fill(1) };
}
const isEqual = (sz) => [sz.cols, sz.rows].every((t) => t.every((v) => Math.abs(v - t[0]) < 1e-6));

function setSizes(sz) {
  state.layoutSizes = state.layoutSizes || {};
  if (isEqual(sz)) delete state.layoutSizes[state.layout];
  else state.layoutSizes[state.layout] = sz;
  applyTracks();
}

function applyTracks() {
  const grid = $('#charts'), sz = sizesFor(state.layout);
  grid.style.gridTemplateColumns = sz.cols.map((f) => `minmax(0, ${f}fr)`).join(' ');
  grid.style.gridTemplateRows = sz.rows.map((f) => `minmax(0, ${f}fr)`).join(' ');
  positionDividers();
}

// Parts of track boundary k (between track k-1 and k) that actually separate two charts:
// e.g. in "1 large + 2" the row boundary only exists in the right-hand column.
function boundarySegments(L, axis, k) {
  const n = axis === 'cols' ? L.rows : L.cols, segs = [];
  let start = null;
  for (let i = 0; i < n; i++) {
    const crossed = L.cells.some(([c, r, cs, rs]) => (axis === 'cols'
      ? r <= i && i < r + rs && c < k && c + cs > k
      : c <= i && i < c + cs && r < k && r + rs > k));
    if (!crossed && start === null) start = i;
    if (start !== null && crossed) { segs.push([start, i]); start = null; }
    else if (start !== null && i === n - 1) segs.push([start, n]);
  }
  return segs;
}

// Pixel offsets where each track starts (grid has a 1px gap between tracks).
function trackEdges(tracks, total) {
  const sum = tracks.reduce((a, b) => a + b, 0), avail = total - (tracks.length - 1), edges = [0];
  let acc = 0;
  tracks.forEach((f, i) => { acc += (f / sum) * avail + (i < tracks.length - 1 ? 1 : 0); edges.push(acc); });
  return edges;
}

function buildDividers() {
  const layer = $('#dividers'), L = LAYOUTS[state.layout];
  layer.innerHTML = '';
  for (const axis of ['cols', 'rows']) {
    const count = axis === 'cols' ? L.cols : L.rows;
    for (let k = 1; k < count; k++) {
      for (const seg of boundarySegments(L, axis, k)) {
        const el = h('div', {
          class: 'divider ' + (axis === 'cols' ? 'v' : 'h'), role: 'separator', tabindex: '0',
          'aria-orientation': axis === 'cols' ? 'vertical' : 'horizontal',
          'aria-label': 'Resize charts', title: 'Drag to resize · double-click to make equal',
        });
        el._d = { axis, k, seg };
        bindDivider(el);
        layer.appendChild(el);
      }
    }
  }
  applyTracks();
}

function positionDividers() {
  const grid = $('#charts'), sz = sizesFor(state.layout);
  const xe = trackEdges(sz.cols, grid.clientWidth), ye = trackEdges(sz.rows, grid.clientHeight);
  for (const el of $('#dividers').children) {
    const { axis, k, seg } = el._d;
    if (axis === 'cols') {
      el.style.left = xe[k] - 0.5 + 'px';
      el.style.top = ye[seg[0]] + 'px';
      el.style.height = ye[seg[1]] - ye[seg[0]] + 'px';
    } else {
      el.style.top = ye[k] - 0.5 + 'px';
      el.style.left = xe[seg[0]] + 'px';
      el.style.width = xe[seg[1]] - xe[seg[0]] + 'px';
    }
  }
}

// Move boundary k by `delta` px, keeping both neighbouring charts above the minimum size.
function resizeBoundary(base, axis, k, delta) {
  const grid = $('#charts'), sz = clone(base), t = sz[axis];
  const total = axis === 'cols' ? grid.clientWidth : grid.clientHeight;
  const sum = t.reduce((a, b) => a + b, 0), avail = total - (t.length - 1);
  const minFr = Math.min((MIN_TRACK[axis] / avail) * sum, (t[k - 1] + t[k]) / 2);
  const d = clamp((delta / avail) * sum, minFr - t[k - 1], t[k] - minFr);
  t[k - 1] += d;
  t[k] -= d;
  setSizes(sz);
}

function bindDivider(el) {
  const { axis, k } = el._d;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const base = clone(sizesFor(state.layout)), start = axis === 'cols' ? e.clientX : e.clientY;
    el.classList.add('dragging');
    document.body.classList.add(axis === 'cols' ? 'resizing-x' : 'resizing-y');
    const move = (ev) => resizeBoundary(base, axis, k, (axis === 'cols' ? ev.clientX : ev.clientY) - start);
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.classList.remove('dragging');
      document.body.classList.remove('resizing-x', 'resizing-y');
      save();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  });
  el.addEventListener('dblclick', () => {
    const sz = clone(sizesFor(state.layout)), t = sz[axis], m = (t[k - 1] + t[k]) / 2;
    t[k - 1] = t[k] = m;
    setSizes(sz);
    save();
  });
  el.addEventListener('keydown', (e) => {
    const back = axis === 'cols' ? 'ArrowLeft' : 'ArrowUp', fwd = axis === 'cols' ? 'ArrowRight' : 'ArrowDown';
    if (e.key !== back && e.key !== fwd) return;
    e.preventDefault();
    e.stopPropagation();
    resizeBoundary(sizesFor(state.layout), axis, k, (e.key === fwd ? 1 : -1) * (e.shiftKey ? 80 : 20));
    save();
  });
}

// ------------------------------------------------------------------ status / toasts
function renderStatus() {
  if (!active) return;
  const s = active.status, el = $('#status');
  const mins = (ms) => (ms >= 90e3 ? Math.round(ms / 60e3) + ' min' : '1 min');
  const labels = {
    live: 'Live', connecting: 'Connecting', reconnecting: 'Reconnecting', demo: 'Demo data', static: 'CSV data', loading: 'Loading', replay: 'Replay',
    polling: `Updates every ${mins(active.statusDetail || 60e3)}`, closed: 'Market closed', limit: 'Daily data limit', needskey: 'Needs API key', error: 'No data',
  };
  const tips = {
    polling: 'Stock and forex charts refresh on a schedule that keeps all your charts within the free Twelve Data plan (8 requests a minute, 800 a day).',
    closed: 'The market is closed. The chart checks for updates now and then.',
    limit: 'The free Twelve Data plan allows 800 requests a day. Charts update again after midnight UTC. Click for details.',
    needskey: 'Stocks and forex need a free Twelve Data API key. Click to add it.',
  };
  el.dataset.state = s;
  el.title = tips[s] || (typeof active.statusDetail === 'string' && active.statusDetail) || 'Data connection';
  el.classList.toggle('clickable', s === 'needskey' || s === 'limit' || s === 'polling');
  $('span', el).textContent = labels[s] || s;
}

function toast(msg, kind = 'info', ms = 4000) {
  const el = h('div', { class: 'toast ' + kind }, msg);
  el.addEventListener('click', () => el.remove());
  $('#toasts').appendChild(el);
  if (ms) setTimeout(() => el.remove(), ms);
  // keep the stack short: busy alerts shouldn't bury the screen
  const all = $('#toasts').children;
  while (all.length > 5) all[0].remove();
}

function updateDocTitle() {
  if (!active) return;
  const b = active.chart.raw[active.chart.raw.length - 1];
  document.title = b ? `${bare(active.symbol)} ${active.chart.fmtPrice(b.c)} — Baizak Charts` : 'Baizak Charts';
}

// ------------------------------------------------------------------ actions on the active chart (+ synced charts)
function openSymbol(sym) {
  const targets = state.sync.symbol ? slots : [active];
  for (const s of targets) s.load(sym, s.tf);
  if (isPhone() && phoneView !== 'chart') setPhoneView('chart'); // a symbol picked from the watchlist: show its chart
}

function changeTf(tf) {
  const targets = state.sync.interval ? slots : [active];
  let skipped = false;
  let noStock = false;
  for (const s of targets) {
    if (s.symbol.startsWith('CSV:')) { skipped = true; continue; }
    if (!MD.supportsTf(s.symbol, tf)) { noStock = true; continue; }
    s.load(s.symbol, tf);
  }
  if (skipped) toast('Imported CSV data has a fixed timeframe.', 'warn');
  if (noStock) toast(`${tfName(tf)} isn't available for stocks and forex. They have 1m, 5m, 15m, 30m, 1H, 2H, 4H, 1D, 1W, 1M, and custom timeframes of a day or more (2D, 2W, 3M…).`, 'warn', 6000);
  updateHeader();
}

// ------------------------------------------------------------------ header
const MAIN_TFS = ['1m', '5m', '15m', '1h', '4h', '1d', '1w'];
const MORE_TFS = ['1s', '5s', '15s', '30s', '3m', '30m', '2h', '6h', '8h', '12h', '3d', '1M']; // (seconds: Binance spot)
const STD_TFS = [...MAIN_TFS, ...MORE_TFS];
const tfName = (tf) => MD.tfLabel(tf);
const byLength = (a, b) => MD.TF[a] - MD.TF[b];

// the ⋯ menu: more timeframes, your own ones, and "Custom…"
function fillMoreTfs() {
  const more = $('#tfMore');
  more.innerHTML = '';
  more.appendChild(h('option', { value: '' }, '⋯'));
  for (const tf of MORE_TFS) more.appendChild(h('option', { value: tf }, tfName(tf)));
  // custom timeframes, plus any a chart uses that was since removed from the list
  const extra = [...new Set([...state.customTfs, ...slots.map((s) => s.tf)])].filter((tf) => !STD_TFS.includes(tf)).sort(byLength);
  if (extra.length) more.appendChild(h('optgroup', { label: 'Custom' }, extra.map((tf) => h('option', { value: tf }, tfName(tf)))));
  more.appendChild(h('option', { value: '__custom' }, 'Custom…'));
}
function addCustomTf(tf) {
  MD.ensureTf(tf);
  if (STD_TFS.includes(tf) || state.customTfs.includes(tf)) return;
  state.customTfs.push(tf);
  state.customTfs.sort(byLength);
  if (state.customTfs.length > 24) state.customTfs.shift();
  save();
  fillMoreTfs();
  updateHeader();
}
// "Custom timeframe" dialog. onPick (optional) receives the timeframe instead of switching the chart to it.
function openCustomTfDialog(prefill = '', onPick = null) {
  const input = h('input', { class: 'search', value: prefill, placeholder: 'e.g. 2D, 3H, 12H, 2W, 45 (minutes), 1M (month)', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Timeframe' });
  const msg = h('p', { class: 'muted tf-help' }, 'A number and a unit: m minutes, H hours, D days, W weeks, M months. A plain number means minutes.');
  const list = h('div', { class: 'tf-chips' });
  const pick = (tf) => { close(); if (onPick) onPick(tf); else changeTf(tf); };
  const renderList = () => {
    list.innerHTML = '';
    if (!state.customTfs.length) { list.appendChild(h('span', { class: 'muted' }, 'None yet.')); return; }
    for (const tf of state.customTfs) {
      list.appendChild(h('span', { class: 'tf-chip' },
        h('button', { class: 'chip', title: onPick ? `Use ${tfName(tf)}` : `Show ${tfName(tf)}`, onclick: () => pick(tf) }, tfName(tf)),
        h('button', { class: 'tf-chip-x', title: 'Remove from the list', onclick: () => {
          state.customTfs = state.customTfs.filter((x) => x !== tf);
          save(); fillMoreTfs(); updateHeader(); renderList();
        } }, '✕')));
    }
  };
  const preview = () => {
    const tf = MD.normalizeTf(input.value);
    msg.classList.toggle('err', !!input.value.trim() && !tf);
    msg.textContent = !input.value.trim() ? 'A number and a unit: m minutes, H hours, D days, W weeks, M months. A plain number means minutes.'
      : tf ? `${tfName(tf)}: ${describeTf(tf)}` : `Baizak Charts doesn't understand "${input.value.trim()}". Try 2D, 3H, 2W or 1M (up to 1440m, 168H, 365D, 52W, 12M).`;
  };
  const add = () => {
    const tf = MD.normalizeTf(input.value);
    if (!tf) { preview(); input.focus(); return; }
    addCustomTf(tf);
    pick(tf);
  };
  input.addEventListener('input', preview);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
  renderList();
  const { close } = openModal('Custom timeframe', h('div', {}, input, msg, h('div', { class: 'list-group' }, 'Your timeframes'), list), {
    footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: add }, onPick ? 'Use' : 'Show chart')],
  });
  preview();
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}
function describeTf(tf) {
  const p = MD.parseTf(tf), unit = { m: 'minute', h: 'hour', d: 'day', w: 'week', M: 'month' }[p.unit];
  const what = `${p.n} ${unit}${p.n > 1 ? 's' : ''} per candle`;
  if (p.unit === 'M') return what + (p.n === 3 ? ' (quarters)' : '') + ', starting on the 1st';
  if (p.unit === 'w') return what + ', starting on Mondays';
  if (p.unit === 'd' && p.n > 1) return what;
  if (p.unit === 'd') return what + ', midnight to midnight UTC';
  if (86400e3 % p.ms !== 0) return what + ' (the last one each day is shorter: candles restart at midnight UTC)';
  return what;
}

function buildHeader() {
  const g = $('#tfGroup');
  for (const tf of MAIN_TFS) g.appendChild(h('button', { class: 'tf', 'data-tf': tf, onclick: () => changeTf(tf) }, tfName(tf)));
  const more = $('#tfMore');
  fillMoreTfs();
  more.addEventListener('change', () => {
    const v = more.value;
    if (v === '__custom') { updateHeader(); openCustomTfDialog(); }
    else if (v) changeTf(v);
    more.blur();
  });

  $('#symbolBtn').addEventListener('click', () => openSymbolSearch());
  $('#status').addEventListener('click', () => { if (['needskey', 'limit', 'polling'].includes(active.status)) openStockSettings(); });
  $('#chartType').addEventListener('change', (e) => {
    active.cfg.chartType = e.target.value;
    active.chart.setChartType(e.target.value);
    active.syncFlowRec();
    save();
    updateHeader();
    e.target.blur();
    if (e.target.value === 'footprint') {
      const sym = active.symbol;
      if (!MD.flowFor(sym)) toast(`Footprints need trade data: they work on Binance, Binance Futures, Bybit and Hyperliquid charts. ${bare(sym)} shows plain candles.`, 'warn', 8000);
      else if (!state.fpNoteSeen) { state.fpNoteSeen = true; save(); toast('Footprint: each candle split into price rows, sellers (left) and buyers (right), the busiest row outlined, and the candle\'s delta below. Binance markets load the last ~30–60k trades; elsewhere footprints fill in from now on. Zoom in for the numbers; "Rows…" sets the row size.', 'info', 12000); }
    }
    if (e.target.value === 'tpo' && !state.tpoNoteSeen) { state.tpoNoteSeen = true; save(); toast('TPO: every session (a day for up-to-1-hour candles, a week for 2–4 hours, a month for days) as a market profile. Each candle is a letter at every price it traded; the widest row is the point of control (orange), the bright rows the value area, the blue bar on the left the initial balance. "Rows…" sets the row size.', 'info', 12000); }
    if (active.chart.isBrick && !state.brickNoteSeen) {
      state.brickNoteSeen = true;
      save();
      toast('Renko, Kagi, Point & Figure, Line break and Range bars ignore time: a new brick, line, column or bar appears only when price moves enough. Indicators and drawings follow them. "Box…" next to the menu sets the size.', 'info', 9000);
    }
  });
  $('#brickBtn').addEventListener('click', openBrickSettings);
  $('#indBtn').addEventListener('click', openIndicatorPicker);
  $('#scriptBtn').addEventListener('click', () => openScriptEditor());
  $('#compareBtn').addEventListener('click', () => openCompareSearch());
  $('#pctBtn').addEventListener('click', () => {
    // off → percent → indexed to 100 → off (while comparing: percent ↔ indexed)
    const comparing = active.chart.compares.some((c) => c.visible), cur = active.cfg.percent === 'index' ? 'index' : active.cfg.percent ? 'pct' : 'off';
    const next = comparing ? (cur === 'index' ? 'pct' : 'index') : { off: 'pct', pct: 'index', index: 'off' }[cur];
    active.cfg.percent = next === 'off' ? false : next === 'index' ? 'index' : true;
    active.chart.percentMode = !!active.cfg.percent;
    active.chart.indexMode = active.cfg.percent === 'index';
    toast(next === 'pct' ? 'Percent scale: change from the first bar on screen' : next === 'index' ? 'Indexed to 100 at the first bar on screen' : 'Price scale', 'info', 1500);
    active.chart.main.auto = true;
    active.chart.invalidate();
    updateHeader();
    save();
  });
  $('#alertBtn').addEventListener('click', () => openAlertDialog());
  $('#undoBtn').addEventListener('click', () => undoRedo(-1));
  $('#redoBtn').addEventListener('click', () => undoRedo(1));
  $('#settingsBtn').addEventListener('click', openChartSettings);
  $('#replayBtn').addEventListener('click', () => { if (active.replay) active.exitReplay(); else if (active.chart.picking) { active.chart.cancelPick(); updateHeader(); } else active.startReplayPick(); });
  $('#testerBtn').addEventListener('click', () => (state.tester.open ? closeTester() : openTester()));
  $('#tradeBtn').addEventListener('click', () => (state.paper.open ? closeTrading() : openTrading()));
  $('#logBtn').addEventListener('click', () => {
    const c = active.chart;
    active.cfg.log = !active.cfg.log;
    c.main.log = active.cfg.log;
    c.main.auto = true;
    c.invalidate();
    updateHeader();
    save();
  });
  $('#autoBtn').addEventListener('click', () => active.chart.resetView());
  $('#snapBtn').addEventListener('click', (e) => { e.stopPropagation(); openSnapMenu(e.currentTarget); });
  $('#themeBtn').addEventListener('contextmenu', (e) => { e.preventDefault(); openThemes(); });
  $('#helpBtn').addEventListener('click', (e) => { e.stopPropagation(); openHelpMenu(e.currentTarget); });
  $('#themeBtn').addEventListener('click', () => {
    // light ↔ dark, keeping the variant picked in Chart settings
    applyTheme(toneOf(state.theme) === 'dark' ? state.lightTheme || 'light' : state.darkTheme || 'black');
    save();
  });
  $('#sideBtn').addEventListener('click', () => { state.sideOpen = !state.sideOpen; updateHeader(); save(); });
  $('#layoutBtn').addEventListener('click', toggleLayoutMenu);
}

function updateHeader() {
  if (!active) return;
  const sym = active.symbol, tf = active.tf, csv = sym.startsWith('CSV:');
  $('#symbolName').textContent = bare(sym);
  $('#symbolEx').textContent = exOf(sym) ? exOf(sym).name.toUpperCase() : '';
  for (const b of document.querySelectorAll('#tfGroup .tf')) {
    b.classList.toggle('active', !csv && b.dataset.tf === tf);
    b.classList.toggle('na', !MD.supportsTf(sym, b.dataset.tf));
  }
  const more = $('#tfMore');
  if (!csv && !STD_TFS.includes(tf) && ![...more.options].some((o) => o.value === tf)) fillMoreTfs();
  for (const o of more.options) if (o.value && o.value !== '__custom') o.disabled = !csv && !MD.supportsTf(sym, o.value);
  const inMore = !csv && !MAIN_TFS.includes(tf);
  more.value = inMore ? tf : '';
  more.classList.toggle('active', inMore);
  more.classList.toggle('wide', inMore && tfName(tf).length > 3);
  $('#chartType').value = active.cfg.chartType || 'candles';
  $('#brickBtn').hidden = !active.chart.isBrick && !['tpo', 'footprint'].includes(active.cfg.chartType);
  $('#brickBtn').textContent = ['tpo', 'footprint'].includes(active.cfg.chartType) ? 'Rows…' : 'Box…';
  $('#replayBtn').classList.toggle('active', !!active.replay || !!active.chart.picking);
  $('#replayBtn span').textContent = active.replay ? 'Exit replay' : 'Replay';
  $('#replayBtn').title = active.replay ? 'Exit the replay and go back to live data' : 'Bar Replay: play history back candle by candle';
  $('#testerBtn').classList.toggle('active', !!state.tester.open);
  $('#tradeBtn').classList.toggle('active', !!state.paper.open);
  $('#logBtn').classList.toggle('active', !!active.cfg.log);
  const comparing = active.chart.compares.some((c) => c.visible);
  $('#pctBtn').classList.toggle('active', comparing || !!active.cfg.percent);
  $('#pctBtn').textContent = active.cfg.percent === 'index' ? '100' : '%';
  $('#pctBtn').title = comparing ? 'Percent scale (on while comparing symbols)' : 'Percent scale: change from the first visible bar';
  const nc = (active.cfg.compares || []).length;
  $('#compareBtn span').textContent = nc ? `Compare (${nc})` : 'Compare';
  $('#side').classList.toggle('closed', !state.sideOpen);
  for (const x of document.querySelectorAll('.wl-extra')) x.classList.toggle('closed', !state.sideOpen); // watchlists beside it
  $('#sideBtn').classList.toggle('active', state.sideOpen);
  for (const r of document.querySelectorAll('.wl-row')) r.classList.toggle('active', r.dataset.sym === sym);
  updateAcross();
  updateFlow();
}

// ---- Renko / Kagi / Point & Figure settings: box size (Auto = 14-bar ATR, or fixed), reversal
function openBrickSettings() {
  const slot = active, c = slot.chart, type = slot.cfg.chartType;
  const profile = type === 'tpo' || type === 'footprint';
  if (!c.isBrick && !profile) return;
  const orig = clone(slot.cfg.brick || {}), all = clone(orig), o = all[type] || (all[type] = {});
  const apply = () => { c.setBrickOptions(all); };
  const auto = c.brickSize;
  const form = h('div', { class: 'form' });
  const num = (value, step) => h('input', { type: 'number', value, min: 0, step: step || 'any' });
  const row = (label, ...ctl) => form.appendChild(h('label', {}, h('span', {}, label), h('span', { class: 'tf-pick' }, ...ctl)));
  if (profile) {
    // row height in price: automatic (about 13–15 pixels, following the zoom) or fixed
    const cur = type === 'tpo' ? c.tpoRowSize(c.main) : c.fpRowSize(c.main);
    const mode = h('select', {}, h('option', { value: 'auto' }, 'Auto (follows the zoom)'), h('option', { value: 'fixed' }, 'Fixed'));
    mode.value = o.mode === 'fixed' ? 'fixed' : 'auto';
    const size = num(o.size || +cur.toPrecision(4));
    const sync = () => { size.disabled = mode.value !== 'fixed'; o.mode = mode.value; if (mode.value === 'fixed') o.size = +size.value; apply(); };
    mode.addEventListener('change', sync);
    size.addEventListener('input', () => { if (+size.value > 0) { o.size = +size.value; apply(); } });
    size.disabled = mode.value !== 'fixed';
    row('Row size', mode, size);
    const check = (key, label, tip) => { const cb = h('input', { type: 'checkbox', checked: o[key] !== false }); cb.addEventListener('change', () => { o[key] = cb.checked; apply(); }); form.appendChild(h('label', { title: tip || '' }, h('span', {}, label), cb)); };
    if (type === 'footprint') {
      const view = h('select', {}, h('option', { value: 'bidask' }, 'Sells × buys'), h('option', { value: 'delta' }, 'Delta (buys − sells)'), h('option', { value: 'volume' }, 'Volume profile'));
      view.value = o.view || 'bidask';
      view.addEventListener('change', () => { o.view = view.value; apply(); });
      row('Show in each row', view);
      check('stacked', 'Stacked imbalances', 'Three or more imbalanced rows in a row: shaded to the right, where price often reacts');
      check('unfinished', 'Unfinished auctions', 'Both sides traded at the candle\'s top or bottom row (an orange marker)');
      check('naked', 'Untouched points of control', 'Each candle\'s busiest price, as a dashed line until price trades through it');
    }
    if (type === 'tpo') {
      const va = num(o.va || 70, 1);
      va.addEventListener('input', () => { const v = Math.round(+va.value); if (v >= 10 && v <= 100) { o.va = v; apply(); } });
      row('Value area (%)', va);
      const merge = h('select', {}, [1, 2, 3, 5, 10, 20].map((n) => h('option', { value: n }, n === 1 ? 'One session per profile' : `${n} sessions in one (composite)`)));
      merge.value = String(o.merge || 1);
      merge.addEventListener('change', () => { o.merge = +merge.value; apply(); });
      row('Profiles', merge);
      check('singles', 'Single prints', 'Rows only one period traded at: marked with a blue bar at the left');
    }
    form.appendChild(h('p', { class: 'muted' }, type === 'tpo'
      ? 'Each candle of a session is a letter (A, B, C…) at every price row it traded. The widest row is the point of control; the brighter rows hold the value area (70% of the letters). The blue bar left of each session is the initial balance (its first two candles); the arrows mark the open and the close.'
      : `Sellers (aggressive sells) on the left, buyers on the right of each row. Bold numbers are imbalances: three times the volume of the other side one row away. ${c.footprint && c.footprint.note ? c.footprint.note + '.' : ''}`));
  } else if (type === 'linebreak') {
    const lines = num(o.lines || 3, 1);
    lines.addEventListener('input', () => { const v = Math.round(+lines.value); if (v >= 1 && v <= 10) { o.lines = v; apply(); } });
    row('Lines to break', lines);
  } else if (type === 'renko' || type === 'pnf' || type === 'range') {
    const mode = h('select', {}, h('option', { value: 'atr' }, 'Auto (ATR 14)'), h('option', { value: 'fixed' }, 'Fixed'));
    const size = num(o.size || +(auto || 0).toPrecision(4));
    mode.value = o.mode === 'fixed' ? 'fixed' : 'atr';
    const sync = () => { size.disabled = mode.value !== 'fixed'; o.mode = mode.value; if (mode.value === 'fixed') o.size = +size.value; apply(); };
    mode.addEventListener('change', sync);
    size.addEventListener('input', () => { if (+size.value > 0) { o.size = +size.value; apply(); } });
    row(type === 'range' ? 'Range' : 'Box size', mode, size);
    size.disabled = mode.value !== 'fixed';
    if (type === 'pnf') {
      const rev = num(o.rev || 3, 1);
      rev.addEventListener('input', () => { if (+rev.value >= 1) { o.rev = Math.round(+rev.value); apply(); } });
      row('Reversal (boxes)', rev);
    }
  } else {
    const mode = h('select', {}, h('option', { value: 'atr' }, 'Auto (ATR 14)'), h('option', { value: 'pct' }, 'Percent'), h('option', { value: 'fixed' }, 'Fixed price'));
    mode.value = o.mode || 'atr';
    const value = num(o.value || (mode.value === 'pct' ? 1 : +(auto || 0).toPrecision(4)));
    const sync = () => {
      o.mode = mode.value;
      value.disabled = mode.value === 'atr';
      if (mode.value === 'pct' && !(o.value > 0 && o.value < 100)) value.value = 1;
      if (mode.value !== 'atr') o.value = +value.value;
      apply();
    };
    mode.addEventListener('change', sync);
    value.addEventListener('input', () => { if (+value.value > 0) { o.value = +value.value; apply(); } });
    value.disabled = mode.value === 'atr';
    row('Reversal', mode, value);
  }
  form.appendChild(h('p', { class: 'muted' }, type === 'renko'
    ? 'A new brick when the close moves one box beyond the last brick; it takes two boxes to turn around.'
    : profile ? ''
    : type === 'linebreak' ? 'A new line when the close goes beyond the last line in the trend\'s direction; the trend turns only when the close goes beyond the high or low of this many lines (3 is the classic three-line break).'
    : type === 'range' ? 'Every bar spans this price range, however long it takes. Built from the candles\' open, high, low and close, so the order of moves inside one candle is assumed.'
    : type === 'kagi' ? 'The line turns when price reverses by this amount. It is thick and green after rising above the previous high, thin and red after falling below the previous low.'
      : 'An X for each box price rises, an O for each box it falls; a new column after the reversal number of boxes.'));
  let ok = false;
  const m = openModal({ renko: 'Renko', kagi: 'Kagi', pnf: 'Point & Figure', linebreak: 'Line break', range: 'Range bars', tpo: 'TPO', footprint: 'Footprint' }[type] + ' settings', form, {
    footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'),
      h('button', { class: 'btn primary', onclick: () => { ok = true; slot.cfg.brick = all; save(); m.close(); } }, 'OK')],
    onClose: () => { if (!ok) c.setBrickOptions(orig); },
  });
}

// ---- layout menu
function toggleLayoutMenu() {
  const menu = $('#layoutMenu');
  if (!menu.classList.contains('hidden')) { menu.classList.add('hidden'); return; }
  menu.innerHTML = '';
  const grid = h('div', { class: 'layout-grid' });
  for (const key of LAYOUT_ORDER) {
    const b = h('button', { class: 'layout-opt' + (key === state.layout ? ' active' : ''), title: LAYOUTS[key].name, onclick: () => { applyLayout(key); menu.classList.add('hidden'); } });
    b.innerHTML = layoutIcon(key) + `<span>${LAYOUTS[key].name}</span>`;
    grid.appendChild(b);
  }
  const syncBox = h('div', { class: 'sync-box' }, h('div', { class: 'menu-label' }, 'Sync across charts'));
  const opts = [
    ['symbol', 'Symbol', 'Changing the symbol changes every chart'],
    ['interval', 'Timeframe', 'Changing the timeframe changes every chart'],
    ['crosshair', 'Crosshair', 'Show the hovered date on every chart'],
    ['time', 'Date range', 'Scrolling or zooming one chart moves the others'],
  ];
  for (const [key, label, hint] of opts) {
    const cb = h('input', { type: 'checkbox', id: 'sync-' + key });
    cb.checked = !!state.sync[key];
    cb.addEventListener('change', () => {
      state.sync[key] = cb.checked;
      save();
      if (key === 'crosshair' && !cb.checked) for (const s of slots) s.chart.setSyncTime(null);
      if (key === 'time' && cb.checked && active.chart.bars.length) active.chart.onViewChange();
      if (key === 'interval' && cb.checked) for (const s of slots) if (s !== active && s.tf !== active.tf && !s.symbol.startsWith('CSV:') && MD.supportsTf(s.symbol, active.tf)) s.load(s.symbol, active.tf);
      if (key === 'symbol' && cb.checked) for (const s of slots) if (s !== active && s.symbol !== active.symbol) s.load(active.symbol, s.tf);
    });
    syncBox.appendChild(h('label', { class: 'sync-opt', for: 'sync-' + key, title: hint }, cb, h('span', {}, label), h('small', {}, hint)));
  }
  const kids = [h('div', { class: 'menu-label' }, 'Layout'), grid];
  if (!isEqual(sizesFor(state.layout))) {
    kids.push(h('button', { class: 'btn ghost equal-btn', onclick: () => {
      const L = LAYOUTS[state.layout];
      setSizes({ cols: Array(L.cols).fill(1), rows: Array(L.rows).fill(1) });
      save();
      menu.classList.add('hidden');
    } }, 'Make all charts equal size'));
  }
  // named layouts: the charts (symbols, timeframes, indicators, chart types) and the arrangement
  const saved = h('div', { class: 'sync-box' }, h('div', { class: 'menu-label' }, 'Saved layouts'));
  for (const L of state.savedLayouts) {
    saved.appendChild(h('div', { class: 'saved-row' },
      h('button', { class: 'saved-name', title: 'Open this layout', onclick: () => { menu.classList.add('hidden'); openSavedLayout(L); } }, L.name, h('small', { class: 'muted' }, ` · ${LAYOUTS[L.layout] ? LAYOUTS[L.layout].name : ''}`)),
      h('button', { class: 'saved-x', title: 'Delete', onclick: () => { state.savedLayouts = state.savedLayouts.filter((x) => x !== L); save(); menu.classList.add('hidden'); toggleLayoutMenu(); } }, '✕')));
  }
  saved.appendChild(h('button', { class: 'btn ghost equal-btn', onclick: async () => {
    menu.classList.add('hidden');
    const name = await askText('Save layout', '', 'Name, e.g. "BTC multi-timeframe"');
    if (!name) return;
    const entry = { name: name.slice(0, 60), layout: state.layout, charts: clone(state.charts.slice(0, LAYOUTS[state.layout].cells.length)), sync: clone(state.sync), sizes: state.layoutSizes ? clone(state.layoutSizes[state.layout] || null) : null };
    const i = state.savedLayouts.findIndex((x) => x.name === entry.name);
    if (i >= 0) state.savedLayouts[i] = entry; else state.savedLayouts.push(entry);
    save();
    toast(`Layout "${entry.name}" saved`, 'info', 2000);
  } }, 'Save this layout as…'));
  if (!PREVIEW) saved.appendChild(h('div', { class: 'saved-file' },
    h('button', { class: 'btn ghost equal-btn', title: 'Save the charts, their drawings and scripts to a file', onclick: () => { menu.classList.add('hidden'); exportLayoutFile(); } }, 'Export to file'),
    h('button', { class: 'btn ghost equal-btn', title: 'A link with the charts, their drawings and scripts inside it', onclick: () => { menu.classList.add('hidden'); shareLayout(); } }, 'Share as a link…'),
    h('button', { class: 'btn ghost equal-btn', title: 'Open a layout file exported from Baizak Charts', onclick: () => { menu.classList.add('hidden'); importLayoutFile(); } }, 'Import file…')));
  menu.append(...kids, syncBox, saved);
  menu.classList.remove('hidden');
  const r = $('#layoutBtn').getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = r.bottom + 6 + 'px';
}

function openSavedLayout(L) {
  for (const s of slots) s.exitReplay(false);
  state.charts = clone(L.charts);
  state.sync = { ...state.sync, ...clone(L.sync || {}) };
  if (L.sizes) { state.layoutSizes = state.layoutSizes || {}; state.layoutSizes[L.layout] = clone(L.sizes); }
  rebuildSlots(L.layout);
  toast(`Opened "${L.name}"`, 'info', 1800);
}
