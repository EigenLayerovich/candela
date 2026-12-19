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

// ---- the timeframe menu: one button showing the chart's timeframe; the list opens when you click it
const TF_SECTIONS = [
  ['s', 'Seconds', ['1s', '5s', '15s', '30s']],
  ['m', 'Minutes', ['1m', '3m', '5m', '15m', '30m']],
  ['h', 'Hours', ['1h', '2h', '4h', '6h', '8h', '12h']],
  ['d', 'Days', ['1d', '3d', '1w', '1M']],
];
const TF_UNITS = { s: 'second', m: 'minute', h: 'hour', d: 'day', w: 'week', M: 'month' };
// "5 minutes", "1 hour", in the interface's language (the browser knows the units' names)
function tfLong(tf) {
  const m = /^(\d+)([smhdwM])$/.exec(tf);
  if (!m) return tfName(tf);
  try { return new Intl.NumberFormat(state.lang || 'en', { style: 'unit', unit: TF_UNITS[m[2]], unitDisplay: 'long' }).format(+m[1]); } catch (e) { return tfName(tf); }
}
// favorite timeframes: buttons next to the timeframe menu (star them in the list), shortest first
const favTfs = () => (Array.isArray(state.favTfs) ? state.favTfs : (state.favTfs = ['1h', '4h', '1d'])).filter((tf) => MD.TF[tf] || MD.ensureTf(tf)).sort(byLength);
function renderTfFavs() {
  const g = $('#tfGroup');
  g.innerHTML = '';
  for (const tf of favTfs()) g.appendChild(h('button', { class: 'tf', 'data-tf': tf, title: tfLong(tf), onclick: () => changeTf(tf) }, tfName(tf)));
  g.hidden = !g.children.length;
}
function toggleFavTf(tf) {
  const f = favTfs();
  state.favTfs = f.includes(tf) ? f.filter((x) => x !== tf) : [...f, tf];
  save();
  renderTfFavs();
  updateHeader();
}
function syncTfBtn() {
  const btn = $('#tfBtn');
  if (!btn || !active) return;
  const csv = active.symbol.startsWith('CSV:');
  // a favorite shows as its own button: then the menu button is only the arrow
  const fav = !csv && favTfs().includes(active.tf);
  btn.classList.toggle('only-caret', fav);
  btn.firstChild.textContent = csv ? 'CSV' : tfName(active.tf); // (hidden while its favorite button shows, except on a phone)
  btn.title = csv ? 'Imported CSV data has a fixed timeframe' : tfLong(active.tf);
}
function openTfMenu(anchor) {
  const was = document.querySelector('.tf-menu');
  closeToolMenu();
  if (was) return; // a second click closes it
  const sym = active.symbol, cur = active.tf;
  state.tfClosed = Array.isArray(state.tfClosed) ? state.tfClosed : [];
  const menu = h('div', { class: 'tool-menu tf-menu', role: 'menu' });
  const close = () => { menu.remove(); };
  const item = (tf, extra) => {
    const ok = MD.supportsTf(sym, tf);
    const b = h('button', { class: 'tm-item' + (tf === cur ? ' on' : '') + (ok ? '' : ' na'), role: 'menuitemradio', 'aria-checked': String(tf === cur),
      title: ok ? '' : 'Not available for this symbol', onclick: () => { close(); if (tf !== cur) changeTf(tf); } }, h('span', { class: 'tm-name' }, tfLong(tf)));
    if (extra) b.appendChild(extra);
    // ★: keep it in the top bar
    const starred = favTfs().includes(tf);
    const star = h('span', { class: 'tm-star' + (starred ? ' on' : ''), role: 'button', title: starred ? 'Remove from favorites' : 'Add to favorites (a button in the top bar)', onclick: (e) => {
      e.stopPropagation();
      toggleFavTf(tf);
      const now = favTfs().includes(tf);
      star.classList.toggle('on', now);
      star.textContent = now ? '★' : '☆';
      star.title = now ? 'Remove from favorites' : 'Add to favorites (a button in the top bar)';
    } }, starred ? '★' : '☆');
    b.appendChild(star);
    return b;
  };
  menu.appendChild(h('button', { class: 'tm-item tf-add', onclick: () => { close(); openCustomTfDialog(); } }, h('span', { class: 'tf-plus', 'aria-hidden': 'true' }, '+'), h('span', { class: 'tm-name' }, 'Add custom interval…')));
  const custom = [...new Set([...state.customTfs, ...(STD_TFS.includes(cur) ? [] : [cur])])].sort(byLength);
  const sections = [...TF_SECTIONS, ...(custom.length ? [['c', 'Custom', custom]] : [])];
  for (const [id, title, list] of sections) {
    const shut = state.tfClosed.includes(id) && !list.includes(cur);
    const body = h('div', { class: 'tf-sec' + (shut ? ' shut' : '') });
    const head = h('button', { class: 'tm-head tf-head', 'aria-expanded': String(!shut), onclick: () => {
      const now = !body.classList.toggle('shut');
      head.setAttribute('aria-expanded', String(now));
      state.tfClosed = now ? state.tfClosed.filter((x) => x !== id) : [...state.tfClosed, id];
      save();
    } }, h('span', {}, title), h('span', { class: 'tf-chev', 'aria-hidden': 'true' }, '⌃'));
    for (const tf of list) {
      // your own timeframes can be removed again
      const rm = id === 'c' && state.customTfs.includes(tf) ? h('span', { class: 'tf-rm', role: 'button', title: 'Remove from the list', onclick: (e) => {
        e.stopPropagation();
        state.customTfs = state.customTfs.filter((x) => x !== tf); save(); fillMoreTfs(); close(); openTfMenu(anchor);
      } }, '×') : null;
      body.appendChild(item(tf, rm));
    }
    menu.append(head, body);
  }
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = r.bottom + 4 + 'px';
  menu.style.maxHeight = `calc(100vh - ${Math.round(r.bottom) + 12}px)`;
  const on = menu.querySelector('.tm-item.on');
  if (on) { on.scrollIntoView({ block: 'nearest' }); on.focus(); }
  const away = (e) => { if (!menu.isConnected) return done(); if (!menu.contains(e.target) && !anchor.contains(e.target)) { close(); done(); } };
  const keys = (e) => {
    if (!menu.isConnected) return done();
    const items = [...menu.querySelectorAll('.tf-sec:not(.shut) .tm-item, .tf-add')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); close(); anchor.focus(); done(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = items.length; items[(i + (e.key === 'ArrowDown' ? 1 : n - 1) + n) % n].focus(); }
  };
  function done() { document.removeEventListener('mousedown', away, true); document.removeEventListener('keydown', keys, true); }
  setTimeout(() => { document.addEventListener('mousedown', away, true); document.addEventListener('keydown', keys, true); }, 0);
}

function buildHeader() {
  const g = $('#tfGroup');
  renderTfFavs();
  const more = $('#tfMore');
  fillMoreTfs();
  more.addEventListener('change', () => {
    const v = more.value;
    if (v === '__custom') { updateHeader(); openCustomTfDialog(); }
    else if (v) changeTf(v);
    more.blur();
  });
  // favorite timeframes (★ in the list) are buttons in the top bar; the ⋯ list stays in the page, hidden:
  // the timeframe button opens the whole list instead
  more.hidden = true;
  const tfBtn = h('button', { id: 'tfBtn', class: 'hbtn tf-btn', 'aria-haspopup': 'menu', onclick: () => openTfMenu(tfBtn) }, h('span', { class: 'tf-cur' }, ''), h('span', { class: 'ctype-caret', 'aria-hidden': 'true' }, '▾'));
  more.after(tfBtn);

  $('#symbolBtn').addEventListener('click', () => openSymbolSearch());
  $('#status').addEventListener('click', () => { if (['needskey', 'limit', 'polling'].includes(active.status)) openStockSettings(); });
  // chart type: a menu with an icon for each type (the <select> stays, hidden, as the value everything reads)
  buildChartTypeMenu();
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

// ---- the chart type menu: icons (Baizak Charts' own, 24×24), grouped like the types they are
const CT_ICONS = {
  candles: '<path d="M8 3v4M8 17v4M16 4v3M16 15v5"/><rect x="5.5" y="7" width="5" height="10" rx=".6" fill="currentColor"/><rect x="13.5" y="7" width="5" height="8" rx=".6" fill="currentColor"/>',
  hollow: '<path d="M8 3v4M8 17v4M16 4v3M16 15v5"/><rect x="5.5" y="7" width="5" height="10" rx=".6"/><rect x="13.5" y="7" width="5" height="8" rx=".6"/>',
  volcandles: '<path d="M6 4v3M6 17v3M15.5 3v3M15.5 18v3"/><rect x="4.5" y="7" width="3" height="10" rx=".5"/><rect x="11" y="6" width="9" height="12" rx=".6"/>',
  heikin: '<path d="M5 13v-2M5 20v-1M12 9V7M12 17v-1M19 5V3M19 13v-1"/><rect x="3.2" y="13" width="3.6" height="6" rx=".5" fill="currentColor"/><rect x="10.2" y="9" width="3.6" height="7" rx=".5" fill="currentColor"/><rect x="17.2" y="5" width="3.6" height="7" rx=".5" fill="currentColor"/>',
  bars: '<path d="M8 3v17M5 7h3M8 15h3M16 4v15M13 13h3M16 8h3"/>',
  line: '<path d="M3 17l5-6 4 3 8-9"/>',
  stepline: '<path d="M3 18h5v-6h5V7h8"/>',
  area: '<path d="M3 17l5-6 4 3 8-9V20H3z" fill="currentColor" opacity=".22" stroke="none"/><path d="M3 17l5-6 4 3 8-9"/>',
  baseline: '<path d="M3 12h18" stroke-dasharray="1.5 2.5"/><path d="M3 16l4-6 4 5 4-9 6 10"/>',
  hilo: '<rect x="4.5" y="5" width="4" height="11" rx=".5"/><rect x="10.5" y="9" width="4" height="10" rx=".5"/><rect x="16.5" y="3" width="4" height="9" rx=".5"/>',
  footprint: '<path d="M6 3v18"/><rect x="4" y="6" width="4" height="12" rx=".5"/><path d="M11 7.5h9M11 10.5h6M11 13.5h9M11 16.5h5"/>',
  tpo: '<path d="M4 3v18h17"/><path d="M8 7h4M8 10.5h9M8 14h12M8 17.5h6"/>',
  renko: '<rect x="3" y="15" width="5" height="5" rx=".5"/><rect x="9.5" y="9.5" width="5" height="5" rx=".5"/><rect x="16" y="4" width="5" height="5" rx=".5"/>',
  linebreak: '<rect x="3" y="12" width="5" height="8" rx=".5"/><rect x="9.5" y="5" width="5" height="9" rx=".5" fill="currentColor"/><rect x="16" y="8" width="5" height="7" rx=".5"/>',
  kagi: '<path d="M3 20h2V9h5v8h4V4h5v11h2"/>',
  pnf: '<path d="M4 4l4 4M8 4L4 8M4 11l4 4M8 11l-4 4M4 18l2 2M6 18l-2 2"/><circle cx="16.5" cy="8" r="2.4"/><circle cx="16.5" cy="15" r="2.4"/>',
  range: '<path d="M6 4v10M3 7h3M6 11h3M12 9v10M9 12h3M12 16h3M18 4v10M15 6h3M18 12h3"/>',
};
// sections: [heading or '' (a line only), types]
const CT_GROUPS = [
  ['', ['candles', 'hollow', 'volcandles', 'heikin', 'bars']],
  ['', ['line', 'stepline']],
  ['', ['area', 'baseline']],
  ['', ['hilo']],
  ['Order flow', ['footprint', 'tpo']],
  ['Price-only (no time)', ['renko', 'linebreak', 'kagi', 'pnf', 'range']],
];
const ctSvg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${CT_ICONS[k] || CT_ICONS.candles}</svg>`;
const ctName = (k) => { const o = [...$('#chartType').options].find((x) => x.value === k); return o ? o.textContent : k; };
function buildChartTypeMenu() {
  const sel = $('#chartType');
  const btn = h('button', { id: 'chartTypeBtn', class: 'hbtn ctype-btn', title: 'Chart type', 'aria-haspopup': 'menu', onclick: () => openChartTypeMenu(btn) });
  sel.hidden = true;
  sel.after(btn);
  syncChartTypeBtn();
}
function syncChartTypeBtn() {
  const btn = $('#chartTypeBtn');
  if (!btn) return;
  const k = $('#chartType').value || 'candles';
  if (btn.dataset.type === k) return;
  btn.dataset.type = k;
  btn.innerHTML = ctSvg(k);
  btn.append(h('span', { class: 'ctype-name' }, ctName(k)), h('span', { class: 'ctype-caret', 'aria-hidden': 'true' }, '▾'));
}
function openChartTypeMenu(anchor) {
  const was = document.querySelector('.ctype-menu');
  closeToolMenu();
  if (was) return; // a second click closes it
  const sel = $('#chartType'), cur = sel.value;
  const menu = h('div', { class: 'tool-menu ctype-menu', role: 'menu' });
  CT_GROUPS.forEach(([title, keys], gi) => {
    if (title) menu.appendChild(h('div', { class: 'tm-head' }, title));
    else if (gi) menu.appendChild(h('div', { class: 'tm-sep' }));
    for (const k of keys) {
      if (![...sel.options].some((o) => o.value === k)) continue;
      const item = h('button', { class: 'tm-item' + (k === cur ? ' on' : ''), role: 'menuitemradio', 'aria-checked': String(k === cur), onclick: () => {
        menu.remove();
        if (sel.value !== k) { sel.value = k; sel.dispatchEvent(new Event('change')); }
      } });
      item.innerHTML = ctSvg(k);
      item.append(h('span', { class: 'tm-name' }, ctName(k)));
      menu.appendChild(item);
    }
  });
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = r.bottom + 4 + 'px';
  menu.style.maxHeight = `calc(100vh - ${Math.round(r.bottom) + 12}px)`;
  menu.querySelector('.tm-item.on')?.focus();
  const away = (e) => { if (!menu.isConnected) return done(); if (!menu.contains(e.target) && !anchor.contains(e.target)) { menu.remove(); done(); } };
  const keys = (e) => {
    if (!menu.isConnected) return done();
    const items = [...menu.querySelectorAll('.tm-item')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); menu.remove(); anchor.focus(); done(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
  };
  function done() { document.removeEventListener('mousedown', away, true); document.removeEventListener('keydown', keys, true); }
  setTimeout(() => { document.addEventListener('mousedown', away, true); document.addEventListener('keydown', keys, true); }, 0);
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
  syncChartTypeBtn();
  syncTfBtn();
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
