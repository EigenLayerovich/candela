/* Baizak Charts — The context menu, snapshots, keyboard shortcuts, the phone layout and start-up.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ------------------------------------------------------------------ context menu
function showContextMenu(slot, info) {
  const chart = slot.chart, menu = $('#ctxMenu');
  menu.innerHTML = '';
  const item = (label, fn, cls = '') => menu.appendChild(h('button', { class: 'ctx-item ' + cls, onclick: () => { hideMenus(); fn(); } }, label));
  if (info.alert) {
    const a = info.alert;
    menu.appendChild(h('div', { class: 'ctx-label' }, alertTitle(a)));
    item('Edit alert…', () => editAlertDialog(a));
    item('Remove alert', () => deleteAlert(a), 'danger');
    menu.appendChild(h('div', { class: 'ctx-sep' }));
  }
  if (info.tradeLine) {
    const l = info.tradeLine, acc = paperAccFor(slot);
    menu.appendChild(h('div', { class: 'ctx-label' }, l.label));
    if (l.kind === 'pos') {
      item('Close position', () => paperClose(acc, slot.symbol), 'danger');
      item('Take profit / stop loss…', () => editBrackets(slot, slot.symbol, acc));
    } else if (l.kind === 'order') item('Cancel order', () => paperCancel(acc, l.id), 'danger');
    else item(l.kind === 'sl' || l.kind === 'osl' ? 'Remove stop loss' : 'Remove take profit', () => paperRemoveBracket(slot, l), 'danger');
    if (l.drag) menu.appendChild(h('div', { class: 'ctx-label muted' }, 'Drag the line to move it'));
    menu.appendChild(h('div', { class: 'ctx-sep' }));
  }
  if (info.drawing) {
    item('Delete drawing', () => chart.deleteSelected(), 'danger');
    menu.appendChild(h('div', { class: 'ctx-sep' }));
  }
  if (info.price != null) {
    const p = chart.fmtPrice(info.price);
    item(`Add alert at ${p}`, () => addAlert(slot.symbol, +p));
    if (!slot.symbol.startsWith('CSV:')) {
      // buy below the price = limit, above = stop (and the reverse for selling)
      const last = paperPrice(paperAccFor(slot), slot.symbol) ?? chart.raw[chart.raw.length - 1]?.c;
      if (last) {
        const bt = +p < last ? 'limit' : 'stop', st = +p > last ? 'limit' : 'stop';
        item(`Buy ${bt} at ${p}…`, () => openOrderTicket(slot, { side: 'buy', type: bt, price: +p }));
        item(`Sell ${st} at ${p}…`, () => openOrderTicket(slot, { side: 'sell', type: st, price: +p }));
      }
    }
    item(`Horizontal line at ${p}`, () => {
      const d = { id: Math.random().toString(36).slice(2), type: 'hline', pts: [{ t: chart.bars[chart.bars.length - 1]?.t || 0, p: +p }], width: 1.5 };
      chart.drawings.push(d);
      chart.select(d);
      chart.onDrawingsChange();
    });
    menu.appendChild(h('div', { class: 'ctx-sep' }));
  }
  item('Reset chart view', () => chart.resetView());
  item('Chart settings… (colors, background)', openChartSettings);
  item('Keyboard shortcuts (?)', openShortcuts);
  item('Documentation', () => openDocs());
  item('Add indicator…', openIndicatorPicker);
  item('Compare symbol…', () => openCompareSearch());
  if (slots.length > 1) item('Maximize this chart', () => { state.charts.splice(0, 0, ...state.charts.splice(slots.indexOf(slot), 1)); rebuildSlots('1'); });
  item('Copy chart image', copySnapshot);
  if (!PREVIEW) item('Save chart image (PNG)', snapshot); // the hosted preview can't download files
  if (chart.drawings.length) item('Remove all drawings', removeAllDrawings, 'danger');
  menu.classList.remove('hidden');
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(info.clientX, window.innerWidth - r.width - 8) + 'px';
  menu.style.top = Math.min(info.clientY, window.innerHeight - r.height - 8) + 'px';
}
function hideMenus() { $('#ctxMenu').classList.add('hidden'); $('#layoutMenu').classList.add('hidden'); }
document.addEventListener('mousedown', (e) => {
  if (!e.target.closest('#ctxMenu')) $('#ctxMenu').classList.add('hidden');
  if (!e.target.closest('#layoutMenu, #layoutBtn')) $('#layoutMenu').classList.add('hidden');
});

// Re-create all charts (used when the chart order changes, e.g. "maximize").
function rebuildSlots(layout) {
  while (slots.length) slots.pop().destroy();
  active = null;
  state.active = 0;
  applyLayout(layout);
}

// ------------------------------------------------------------------ misc
// ---- snapshots: the whole layout as one PNG, saved as a file or copied to the clipboard (to paste
// into Telegram, Discord, any chat)
function layoutImage() {
  const grid = $('#charts'), gr = grid.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  const cv = document.createElement('canvas');
  cv.width = Math.round(gr.width * d);
  cv.height = Math.round(gr.height * d);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--border').trim() || '#222';
  ctx.fillRect(0, 0, cv.width, cv.height);
  for (const s of slots) {
    const r = s.el.getBoundingClientRect();
    ctx.drawImage(s.chart.snapshotCanvas(), Math.round((r.left - gr.left) * d), Math.round((r.top - gr.top) * d));
  }
  return cv;
}
function snapshot() {
  const cv = layoutImage();
  const a = document.createElement('a');
  const names = slots.map((s) => bare(s.symbol)).filter((v, i, arr) => arr.indexOf(v) === i).join('-');
  a.download = `${names}_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`;
  a.href = cv.toDataURL('image/png');
  a.click();
}
async function copySnapshot() {
  const cv = layoutImage();
  try {
    // the Windows app copies through Windows itself; a browser (or the app, if that fails) through the page's clipboard
    let done = false;
    if (window.candelaDesktop && window.candelaDesktop.copyImage) { try { done = !!(await window.candelaDesktop.copyImage(cv.toDataURL('image/png'))); } catch (e) { done = false; } }
    if (!done) {
      if (!navigator.clipboard || typeof ClipboardItem === 'undefined') throw new Error('no clipboard');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise((res) => cv.toBlob(res, 'image/png')) })]);
    }
    toast('Chart image copied. Paste it into Telegram or any chat with Ctrl+V.', 'info', 3500);
  } catch (e) {
    toast('This browser didn\'t allow copying the image. Use "Save image" instead.', 'warn', 5000);
  }
}
// the camera button: copy or save
function openSnapMenu(btn) {
  const menu = $('#ctxMenu');
  menu.innerHTML = '';
  const item = (label, keys, fn) => menu.appendChild(h('button', { class: 'ctx-item', onclick: () => { hideMenus(); fn(); } }, label, h('span', { class: 'ctx-keys muted' }, keys)));
  item('Copy image to clipboard', 'Alt+S', copySnapshot);
  if (!PREVIEW) item('Save image (PNG)…', 'Alt+Shift+S', snapshot);
  menu.classList.remove('hidden');
  const b = btn.getBoundingClientRect(), r = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(b.right - r.width, window.innerWidth - r.width - 8)) + 'px';
  menu.style.top = b.bottom + 4 + 'px';
}

document.addEventListener('keydown', (e) => {
  const typing = e.target.matches('input, select, textarea');
  if (e.key === 'Enter' && e.altKey && !typing && !modalOpen()) { e.preventDefault(); const f = state.wl.flags[active.symbol]; setFlag(active.symbol, f ? null : state.wl.lastFlag || 'red'); toast(`${bare(active.symbol)} ${f ? 'unflagged' : 'flagged'}`, 'info', 1500); return; }
  if (e.key === 'Enter' && !typing && !modalOpen() && active.chart.finishCreating()) { e.preventDefault(); return; } // finish a path / polyline
  if ((e.ctrlKey || e.metaKey) && !typing && !modalOpen()) {
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undoRedo(-1); return; }
    if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); undoRedo(1); return; }
  }
  if (e.key === 'ArrowRight' && e.shiftKey && !typing && !modalOpen() && active.replay) { e.preventDefault(); active.pauseReplay(); active.replayStep(); return; }
  if (e.key === 'Escape' && active && active.chart.cancelPick()) { updateHeader(); return; }
  if (e.key === 'Escape') {
    if (document.querySelector('.tool-menu')) { closeToolMenu(); return; }
    if (modalOpen()) { $('#modalRoot .backdrop')._close(); return; }
    hideMenus();
    if (!active.chart.cancelCreating()) active.chart.select(null);
    setActiveTool('cursor');
    return;
  }
  if (typing || modalOpen()) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && active.chart.selected) { active.chart.deleteSelected(); e.preventDefault(); return; }
  if (e.altKey) {
    const map = { KeyT: 'trend', KeyH: 'hline', KeyV: 'vline', KeyF: 'fib', KeyM: 'measure', KeyJ: 'hray', KeyC: 'crossline' };
    if (e.shiftKey && e.code === 'KeyR') { setActiveTool('rect'); e.preventDefault(); return; }
    if (map[e.code]) { setActiveTool(map[e.code]); e.preventDefault(); return; }
    if (e.code === 'KeyA') { openAlertDialog(); e.preventDefault(); return; }
    if (e.code === 'KeyS') { if (e.shiftKey) { if (!PREVIEW) snapshot(); } else copySnapshot(); e.preventDefault(); return; }
    if (e.code === 'KeyR') { active.chart.resetView(); e.preventDefault(); return; }
    // Alt+1…9 focuses a chart in the layout
    const n = /^Digit([1-9])$/.exec(e.code);
    if (n && slots[+n[1] - 1]) { setActive(slots[+n[1] - 1]); e.preventDefault(); }
    return;
  }
  if (e.ctrlKey || e.metaKey) return;
  if (e.key === '/') { e.preventDefault(); openIndicatorPicker(); return; }
  if (e.key === '?') { e.preventDefault(); openShortcuts(); return; }
  if (/^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); openSymbolSearch(e.key.toUpperCase()); return; }
  if (/^[1-9]$/.test(e.key)) { e.preventDefault(); openCustomTfDialog(e.key); } // type a timeframe: 2D, 4H…
});

// keep the bar-close countdowns ticking
setInterval(() => { for (const s of slots) if (s.chart.live) s.chart.invalidate(); }, 1000);

// ------------------------------------------------------------------ phone layout
// On a phone (a narrow screen, or a phone held sideways) the app gets a bottom tab bar: the chart, the
// watchlist and the alerts each fill the screen; the less used buttons move under "More".
const phoneMQ = window.matchMedia('(max-width: 700px), (max-height: 500px) and (pointer: coarse)');
let phoneView = 'chart';
function isPhone() { return document.documentElement.classList.contains('phone'); }
function setPhoneView(v) {
  phoneView = v;
  document.documentElement.dataset.pview = v;
  document.documentElement.classList.remove('book-open');
  for (const b of document.querySelectorAll('#phoneTabs .ptab')) b.classList.toggle('on', b.dataset.v === v);
  if (v !== 'chart') hideMenus();
}
const SVG = {
  chart: '<svg viewBox="0 0 24 24"><path d="M6 4v16M12 2v20M18 6v12"/><rect x="4" y="8" width="4" height="7"/><rect x="10" y="6" width="4" height="10"/><rect x="16" y="9" width="4" height="5"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  market: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><path d="M14 20l2.5-3 2 1.5 2-3.5"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
};
function buildPhoneTabs() {
  const nav = h('nav', { id: 'phoneTabs', 'aria-label': 'Sections' });
  for (const [v, label, svg, fn] of [['chart', 'Chart', SVG.chart], ['watchlist', 'Watchlist', SVG.list], ['alerts', 'Alerts', SVG.bell], ['market', 'Market', SVG.market, () => openMarket()], ['more', 'More', SVG.more, openPhoneMore]]) {
    const b = h('button', { class: 'ptab', 'data-v': v, type: 'button', onclick: fn || (() => setPhoneView(v)) });
    b.innerHTML = svg + `<span>${label}</span>`;
    nav.appendChild(b);
  }
  document.body.appendChild(nav);
}
function applyPhone() {
  const on = phoneMQ.matches;
  document.documentElement.classList.toggle('phone', on);
  if (!on) document.documentElement.classList.remove('draw-open');
  setPhoneView(on ? phoneView : 'chart');
}
function toggleDrawTools() { document.documentElement.classList.toggle('draw-open'); $('#drawBtn').classList.toggle('active', document.documentElement.classList.contains('draw-open')); }
// everything not in the top bar or the tabs
function openPhoneMore() {
  const click = (id) => () => { const b = document.getElementById(id); if (b) b.click(); };
  const groups = [
    ['Chart', [['Indicators', click('indBtn')], ['Compare with another symbol', click('compareBtn')], ['Drawing tools', toggleDrawTools], ['Chart layout and sync', () => toggleLayoutMenu()],
      ['Bar Replay', click('replayBtn')], ['Percent scale', click('pctBtn')], ['Logarithmic scale', click('logBtn')], ['Reset the view', click('autoBtn')], ['Undo', click('undoBtn')], ['Redo', click('redoBtn')]]],
    ['Trade and analyze', [['Strategy Tester', click('testerBtn')], ['Paper trading', click('tradeBtn')], ...($('#bookBtn').hidden ? [] : [['Order book, trades and liquidations', () => { state.flow.open = true; save(); updateFlow(); document.documentElement.classList.add('book-open'); }]]),
      ['Custom indicators (scripts)', click('scriptBtn')], ['Market: screener, matrix, funding', () => openMarket()], ['Screener alerts', () => openScreenAlerts()]]],
    ['Share', [['Copy chart image', copySnapshot], ...(PREVIEW ? [] : [['Save chart image', snapshot]])]],
    ['App', [['Chart settings', click('settingsBtn')], ['Theme', openThemes], ['Language', () => { const sel = h('select', {}, Object.entries(I18N_NAMES).map(([k, n]) => h('option', { value: k, selected: k === state.lang }, n))); sel.addEventListener('change', () => setLanguage(sel.value)); openModal('Language', h('div', { class: 'form' }, h('label', {}, h('span', {}, 'Language'), sel))); }], ['Alert server and notifications', click('serverBtn')]]],
    ['Help', [['Documentation', () => openDocs()], ['Backup and sync', openBackupSync], ['Report a problem', openReport]]],
  ];
  let m;
  const body = h('div', { class: 'pm-list' }, groups.map(([title, items]) => h('div', { class: 'pm-group' }, h('div', { class: 'menu-label' }, title),
    items.map(([label, fn]) => h('button', { class: 'pm-item', type: 'button', onclick: () => { m.close(); setPhoneView('chart'); setTimeout(fn, 0); } }, label)))));
  m = openModal('More', body, { cls: 'pm-modal' });
}

// ------------------------------------------------------------------ boot
// the web version (served over https, e.g. GitHub Pages): installable, and notifications on phones
let swReg = null;
if (location.protocol === 'https:' && 'serviceWorker' in navigator && !window.candelaDesktop && !PREVIEW) {
  navigator.serviceWorker.register('sw.js').then((r) => { swReg = r; }, () => {});
}
buildHeader();
buildToolbar();
buildPhoneTabs();
applyPhone();
phoneMQ.addEventListener('change', applyPhone);
$('#drawBtn').addEventListener('click', toggleDrawTools);
$('#flowToggle').addEventListener('click', () => document.documentElement.classList.remove('book-open'));
if (PREVIEW) {
  toast('Preview: simulated price feed. Download the app for live Binance data. Every tool and indicator works here.', 'info', 9000);
}
$('#wlAdd').addEventListener('click', () => addToWatchlist());
$('#wlMore').addEventListener('click', (e) => { e.stopPropagation(); showWlMoreMenu(e.currentTarget); });
$('#wlTitle').addEventListener('click', (e) => { e.stopPropagation(); showWatchlistMenu(e.currentTarget); });
$('#acrossToggle').addEventListener('click', () => { state.showAcross = !state.showAcross; save(); updateAcross(); refreshAcross(acrossGen); });
// the top bar's "Exchanges" button shows or hides the panel (and opens the side panel if it's closed)
$('#acrossBtn').addEventListener('click', () => {
  if (!state.sideOpen) { state.sideOpen = true; state.acrossHidden = false; updateHeader(); }
  else state.acrossHidden = !state.acrossHidden;
  if (!state.acrossHidden) state.showAcross = true;
  save(); updateAcross(); refreshAcross(acrossGen);
});
$('#flowToggle').addEventListener('click', () => { state.flow.open = false; save(); updateFlow(); });
$('#marketBtn').addEventListener('click', () => openMarket());
$('#bookBtn').addEventListener('click', () => { state.flow.open = !state.flow.open; save(); updateFlow(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && acrossKey) refreshAcross(acrossGen); });
$('#serverBtn').addEventListener('click', () => openServerDialog());
$('#alertLogBtn').addEventListener('click', openAlertLog);
$('#charts').appendChild(h('div', { id: 'dividers', class: 'dividers' }));
new ResizeObserver(() => positionDividers()).observe($('#charts'));
applyLayout(state.layout);
setActiveTool('cursor');
renderWatchlist();
refreshAlerts();
updateHeader();
paperSymsKey = paperSyms().sort().join(',');
startTickers();
syncMarkerFeeds();
probeServer();
if (state.tester.open) openTester();
else if (state.paper.open) openTrading();
refreshTradeLines();
buildRangeBar();
renderObjTree();
updateUndoButtons();
setTimeout(checkForUpdate, 4000);
setInterval(checkForUpdate, 6 * 3600e3);
if (!PREVIEW) MD.loadBStocks().then(() => {
  for (const sl of slots) if (MD.isBStock(sl.symbol)) { sl.chart.title = sl.title(); sl.chart._legendIdx = -2; sl.chart._updateLegendValues(); }
  renderWatchlist(); updateHeader(); refreshAlerts();
}).catch(() => { /* offline: bStocks just show as Binance pairs */ });

// a link like …/?symbol=BTCUSDT&tf=15m (from an alert in Telegram) opens that chart
(function openFromLink() {
  const q = new URLSearchParams(location.search), sym = (q.get('symbol') || '').trim(), tf = (q.get('tf') || '').trim();
  if (!sym && !tf) return;
  history.replaceState(null, '', location.pathname + location.hash);
  if (sym && sym.length <= 60) active.load(sym, tf && MD.ensureTf(tf) && MD.supportsTf(sym, tf) ? tf : active.tf).then(updateHeader).catch(() => {});
  else if (tf && MD.ensureTf(tf)) changeTf(tf);
})();

// handy for the devtools console
window.candela = { markerFeeds, evaluateMarkerAlert, runLocalScreens, state, get slots() { return slots; }, get active() { return active; }, get chart() { return active.chart; }, applyLayout };
