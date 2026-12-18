/* Baizak Charts — Price, condition, line and zone alerts, the alert log, the object tree, the bottom bar and chart settings.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ------------------------------------------------------------------ alerts
// Two kinds: price alerts ({ symbol, price }) and marker alerts on a script indicator
// ({ kind: 'marker', symbol, tf, scriptId, markKey, markName, params, when, repeat }).
const isMarkerAlert = (a) => a.kind === 'marker';
// alerts checked on every price update: price levels and drawn lines (the others are checked on candles)
const priceAlerts = () => state.alerts.filter((a) => AL.isTick(a));
const dirWord = (a) => (a.dir === 'up' ? ' up through' : a.dir === 'down' ? ' down through' : '');
// what an alert watches, after the symbol
function alertText(a) {
  if (AL.isMarker(a)) return ` ${tfName(a.tf)} · ${a.scriptName}: ${a.markName}`;
  if (AL.isCond(a)) return ` ${tfName(a.tf)} · ${AL.condTitle(a).split(' · ').slice(1).join(' · ')}`;
  if (AL.isLine(a)) return ` crossing${dirWord(a)} ${a.name || 'line'}`;
  if (AL.isRect(a)) return ` ${{ enter: 'entering', exit: 'leaving', above: 'going above', below: 'going below' }[a.on] || 'entering or leaving'} ${a.box.bot.toFixed(decimalsFor(a.box.bot))}–${a.box.top.toFixed(decimalsFor(a.box.top))}`;
  return ` crossing${dirWord(a)} ${a.price.toFixed(decimalsFor(a.price))}`;
}

function alertTitle(a) { return symLabel(a.symbol) + alertText(a); }
function refreshAlerts() {
  for (const s of slots) {
    s.chart.alerts = state.alerts.filter((a) => !a.kind && a.active && a.symbol === s.symbol); // level lines on the chart
    s.chart.invalidate();
  }
  renderServerStatus();
  const box = $('#alertList');
  box.innerHTML = '';
  const scr = allScreens();
  if (scr.length) box.appendChild(h('div', { class: 'al-row scr-row', title: 'Screener alerts: tell you when a coin enters a screen', onclick: () => openScreenAlerts() },
    h('b', {}, '🔔 Screener alerts'), h('span', { class: 'muted' }, `${scr.filter((r) => r.active).length} active of ${scr.length} ›`)));
  if (!state.alerts.length && scr.length) return;
  if (!state.alerts.length) { box.appendChild(h('div', { class: 'empty' }, 'No alerts. Right-click a chart, press Alt+A, or use the bell on a script with markers.')); return; }
  for (const a of [...state.alerts].reverse()) {
    let stateText = a.active ? 'active' : a.expiredAt ? 'expired' : 'triggered';
    if (AL.isBar(a) || AL.isLine(a) || AL.isRect(a)) {
      if (a.paused) stateText = 'paused';
      else if (a.active) stateText = a.fires ? `active · fired ${a.fires}×` : 'active';
    }
    if (a.active && !a.paused && srv.connected && !a.server) stateText += ' · this tab only';
    const tip = AL.isBar(a)
      ? `${a.when === 'close' ? `Fires when a bar closes with ${AL.isMarker(a) ? 'this marker' : 'this condition true'}` : `Fires as soon as ${AL.isMarker(a) ? 'this marker appears' : 'this condition is true'}`}, ${a.repeat === 'once' ? 'once' : 'every time (once per bar)'}.` +
        (a.lastFired ? `\nLast fired ${new Date(a.lastFired).toLocaleString()}.` : '') + (a.paused ? `\nPaused: ${a.paused}` : '')
      : AL.isLine(a) ? `Fires when the price crosses the ${a.name}${a.repeat === 'every' ? ', every time (at most once a minute)' : ', once'}.`
        : 'Fires once when the price crosses this level.';
    const where = !a.active ? '' : a.server && srv.connected ? '\nRuns on the alert server, even with the browser closed.'
      : srv.connected ? '\nRuns only while this tab is open (simulated and CSV data stay in the browser).' : '\nRuns while this page is open.';
    const row = h('div', { class: 'al-row' + (a.active && !a.paused ? '' : ' done') + (AL.isBar(a) ? ' marker' : ''), title: tip + where + '\nRight-click to edit or remove.', onclick: () => showAlertOnChart(a),
      oncontextmenu: (e) => { e.preventDefault(); showAlertMenu(a, e.clientX, e.clientY); } },
      h('span', { class: 'al-dot' }),
      h('span', { class: 'al-text' }, h('b', {}, symLabel(a.symbol)),
        alertText(a),
        a.paused ? h('small', { class: 'al-why' }, a.paused) : null,
        optionsText(a) ? h('small', { class: 'al-opt' }, optionsText(a)) : null),
      h('span', { class: 'muted al-state' }, stateText),
      h('button', { class: 'wl-x', title: 'Delete alert', onclick: (e) => {
        e.stopPropagation();
        deleteAlert(a);
      } }, '✕'));
    box.appendChild(row);
  }
}

function showAlertOnChart(a) {
  const match = slots.find((s) => s.symbol === a.symbol && (!AL.isBar(a) || s.tf === a.tf));
  if (match) { setActive(match); return; }
  if (AL.isBar(a)) active.load(a.symbol, a.tf);
  else if (!slots.some((s) => s.symbol === a.symbol)) active.load(a.symbol);
}

// right-click on an alert in the list
function showAlertMenu(a, x, y) {
  const menu = $('#ctxMenu');
  menu.innerHTML = '';
  const item = (label, fn, cls = '') => menu.appendChild(h('button', { class: 'ctx-item ' + cls, onclick: () => { hideMenus(); fn(); } }, label));
  menu.appendChild(h('div', { class: 'ctx-label' }, alertTitle(a)));
  item('Edit alert…', () => editAlertDialog(a));
  item('Show on the chart', () => showAlertOnChart(a));
  item('Remove alert', () => deleteAlert(a), 'danger');
  menu.classList.remove('hidden');
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(x, window.innerWidth - r.width - 8) + 'px';
  menu.style.top = Math.min(y, window.innerHeight - r.height - 8) + 'px';
}
// after an edit or a drag: save, and replace it on the alert server
async function resyncAlert(a) {
  save();
  refreshAlerts();
  syncMarkerFeeds();
  startTickers();
  if (!a.server) return; // runs in this tab (it goes to the server when that connects)
  if (srv.connected) {
    try {
      const saved = await srvApi('PUT', '/api/alerts/' + a.id, toServer(a));
      const i = state.alerts.findIndex((x) => x.id === a.id);
      if (i >= 0) state.alerts[i] = { ...saved, server: true };
    } catch (e) { toast(`The alert server did not take the change (${e.message}).`, 'warn', 6000); }
  } else {
    state.serverDeletes.push(a.id); // replace it when the server is back
    a.server = false;
  }
  save();
  refreshAlerts();
}
// a price alert's line was dragged on the chart
function alertMoved(a) {
  if (lastPx[a.symbol] != null) a.refPrice = lastPx[a.symbol];
  toast(`Alert moved: ${alertTitle(a)}`, 'info', 1800);
  resyncAlert(a);
}
function editAlertDialog(a) {
  const form = h('div', { class: 'form' }, h('label', {}, h('span', {}, 'Alert'), h('b', {}, alertTitle(a))));
  const sel = (options, value) => { const s = h('select', {}, options.map(([v, l]) => h('option', { value: v }, l))); s.value = value; return s; };
  const row = (label, ctl) => { form.appendChild(h('label', {}, h('span', {}, label), ctl)); return ctl; };
  let price, dir, op, value, when, repeat, on;
  if (AL.isRect(a)) {
    on = row('When the price', sel([['enter', 'Enters the zone'], ['exit', 'Leaves the zone'], ['both', 'Enters or leaves the zone'], ['above', 'Goes above the zone'], ['below', 'Goes below the zone']], a.on || 'both'));
    repeat = row('Repeat', sel([['once', 'Only once'], ['every', 'Every time (at most once a minute)']], a.repeat || 'once'));
  } else if (!a.kind || AL.isLine(a)) {
    if (!a.kind) { price = row('Price', h('input', { type: 'number', step: 'any', value: a.price })); }
    dir = row('Direction', sel([['', 'Crossing either way'], ['up', 'Crossing up'], ['down', 'Crossing down']], a.dir || ''));
    if (AL.isLine(a)) repeat = row('Repeat', sel([['once', 'Only once'], ['every', 'Every time (at most once a minute)']], a.repeat || 'once'));
  } else {
    if (AL.isCond(a)) {
      op = row('Condition', sel(Object.entries(AL.OPS).map(([k, l]) => [k, l[0].toUpperCase() + l.slice(1)]), a.op));
      if (a.right.src === 'value') value = row('Value', h('input', { type: 'number', step: 'any', value: a.right.value }));
    }
    when = row('Trigger', sel([['close', 'When the bar closes'], ['bar', 'As soon as it happens']], a.when || 'close'));
    repeat = row('Repeat', sel([['every', 'Every time (once per bar)'], ['once', 'Only once']], a.repeat || 'every'));
  }
  const opts = alertOptions(a);
  form.appendChild(opts.el);
  if (!a.active) form.appendChild(h('p', { class: 'muted' }, a.expiredAt ? 'This alert expired; saving turns it on again (pick a new expiry).' : 'This alert already fired; saving turns it on again.'));
  const m = openModal('Edit alert', form, {
    footer: [h('button', { class: 'btn ghost danger-text', onclick: () => { m.close(); deleteAlert(a); } }, 'Remove'), h('span', { class: 'spacer' }),
      h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'),
      h('button', { class: 'btn primary', onclick: () => {
        if (price) { const v = +price.value; if (!isFinite(v) || v <= 0) { price.focus(); return; } a.price = v; }
        if (value) { const v = +value.value; if (!isFinite(v)) { value.focus(); return; } a.right = { src: 'value', value: v }; }
        if (dir) { if (dir.value) a.dir = dir.value; else delete a.dir; }
        if (!opts.applyTo(a)) return;
        if (on) a.on = on.value;
        if (op) a.op = op.value;
        if (when) a.when = when.value;
        if (repeat) a.repeat = repeat.value;
        if (!a.kind && lastPx[a.symbol] != null) a.refPrice = lastPx[a.symbol];
        a.active = true;
        delete a.triggeredAt;
        delete a.paused;
        delete a.lastBarT;
        // conditions already true on the current bar don't fire for it
        if (AL.isBar(a)) { const s = slots.find((x) => x.symbol === a.symbol && x.tf === a.tf); if (s && s.chart.raw.length) evaluateMarkerAlert(a, s.chart.raw, true); }
        m.close();
        toast(`Alert changed: ${alertTitle(a)}`, 'info', 1800);
        resyncAlert(a);
      } }, 'Save')],
  });
}

function askNotificationPermission() {
  if (window.candelaDesktop) return; // the desktop app shows Windows notifications itself
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}

function addAlert(symbol, price, dir, opts = {}) {
  if (!isFinite(price)) return;
  const a = { id: uid(), symbol, price: +price, active: true, created: Date.now(), ...opts };
  if (dir === 'up' || dir === 'down') a.dir = dir;
  if (lastPx[symbol] != null) a.refPrice = lastPx[symbol]; // lets the server spot a crossing before its first price check
  state.alerts.push(a);
  registerAlert(a);
  toast(`Alert set: ${alertTitle(a)}`, 'info');
  askNotificationPermission();
}

// ---- alert options: expiry, active hours, which notification channels (server)
const myZone = () => (state.timeZone && state.timeZone.includes('/') ? state.timeZone : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
function alertOptions(a = {}) {
  const EXP = [['', 'Never'], ['1h', 'In 1 hour'], ['4h', 'In 4 hours'], ['1d', 'In 1 day'], ['1w', 'In 1 week'], ['1M', 'In 1 month'], ['date', 'On a date…']];
  const exp = h('select', {}, EXP.map(([v, l]) => h('option', { value: v }, l)));
  const pad = (n) => String(n).padStart(2, '0'), localInput = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const date = h('input', { type: 'datetime-local', hidden: true });
  if (a.expires) { exp.value = 'date'; date.value = localInput(a.expires); date.hidden = false; }
  exp.addEventListener('change', () => { date.hidden = exp.value !== 'date'; if (exp.value === 'date' && !date.value) date.value = localInput(Date.now() + 86400e3); });
  const hOn = h('input', { type: 'checkbox', checked: !!a.hours });
  const from = h('input', { type: 'time', value: a.hours ? a.hours.from : '09:00' }), to = h('input', { type: 'time', value: a.hours ? a.hours.to : '17:00' });
  const days = h('select', {}, h('option', { value: 'all' }, 'every day'), h('option', { value: 'weekdays' }, 'Monday to Friday'));
  days.value = a.hours ? a.hours.days : 'all';
  const tz = a.hours ? a.hours.tz : myZone();
  const syncHours = () => { for (const x of [from, to, days]) x.disabled = !hOn.checked; };
  hOn.addEventListener('change', syncHours);
  syncHours();
  const chans = srv.connected ? srv.channels : [];
  const chanBoxes = chans.map((c) => { const cb = h('input', { type: 'checkbox', checked: !a.channels || a.channels.includes(c) }); return [c, cb, h('label', { class: 'check-row inline' }, cb, h('span', {}, c[0].toUpperCase() + c.slice(1)))]; });
  const summary = () => [a.expires ? 'expires' : '', a.hours ? 'active hours' : '', a.channels ? 'some channels' : ''].filter(Boolean).join(', ');
  const el = h('details', { class: 'al-opts', open: !!(a.expires || a.hours || a.channels) },
    h('summary', {}, 'Expiry, active hours', chans.length ? ', notifications' : '', summary() ? h('small', { class: 'muted' }, ` (${summary()})`) : null),
    h('div', { class: 'form' },
      h('label', {}, h('span', {}, 'Expires'), h('span', { class: 'tf-pick' }, exp, date)),
      h('label', {}, h('span', {}, 'Active hours'), h('span', { class: 'al-hours' }, hOn, h('span', {}, 'only'), from, h('span', {}, 'to'), to, days)),
      h('small', { class: 'muted' }, `Times in ${tz}. Outside them the alert waits and doesn't fire.`),
      chans.length ? h('label', {}, h('span', {}, 'Notify via'), h('span', { class: 'al-chans' }, chanBoxes.map((x) => x[2]))) : null));
  const read = () => {
    const o = {};
    if (exp.value === 'date') { const t = new Date(date.value).getTime(); if (!(t > Date.now())) { toast('Pick an expiry date in the future', 'warn', 2500); date.focus(); return null; } o.expires = t; }
    else if (exp.value) o.expires = Date.now() + { '1h': 3600e3, '4h': 4 * 3600e3, '1d': 86400e3, '1w': 7 * 86400e3, '1M': 30 * 86400e3 }[exp.value];
    if (hOn.checked) {
      if (!from.value || !to.value || from.value === to.value) { toast('Pick a start and an end time for the active hours', 'warn', 2500); return null; }
      o.hours = { from: from.value, to: to.value, days: days.value, tz };
    }
    if (chanBoxes.length && chanBoxes.some(([, cb]) => !cb.checked)) o.channels = chanBoxes.filter(([, cb]) => cb.checked).map(([c]) => c);
    return o;
  };
  // for editing: set or clear the options on an alert
  const applyTo = (al) => {
    const o = read();
    if (!o) return false;
    for (const k of ['expires', 'hours', 'channels']) { if (o[k] !== undefined) al[k] = o[k]; else delete al[k]; }
    delete al.expiredAt;
    return true;
  };
  return { el, read, applyTo };
}
const fmtWhen = (t) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const optionsText = (a) => [a.expires ? (a.active ? `until ${fmtWhen(a.expires)}` : a.expiredAt ? 'expired' : '') : '', a.hours ? `${a.hours.from}–${a.hours.to}${a.hours.days === 'weekdays' ? ' Mon–Fri' : ''}` : '', a.channels ? `via ${a.channels.join(', ') || 'no channel'}` : ''].filter(Boolean).join(' · ');

// markers available on a chart: [{ ind, pl }] for every script indicator plot drawn as a marker
const chartMarkers = (chart) => chart.indicators.filter((i) => i.def.script).flatMap((ind) => ind.def.plots.filter((pl) => pl.style === 'mark').map((pl) => ({ ind, pl })));

function addMarkerAlert(slot, ind, pl, when, repeat, opts = {}) {
  const a = { ...opts,
    id: uid(), kind: 'marker', symbol: slot.symbol, tf: slot.tf,
    scriptId: ind.def.scriptId, scriptName: ind.def.name, markKey: pl.key, markName: pl.name,
    params: { ...ind.params }, when, repeat, active: true, fires: 0, created: Date.now(),
  };
  state.alerts.push(a);
  // record the markers already on the chart so only new ones fire
  if (slot.chart.raw.length) evaluateMarkerAlert(a, slot.chart.raw, true);
  registerAlert(a);
  toast(`Alert set: ${alertTitle(a)}`, 'info');
  askNotificationPermission();
}

// a condition alert: price or an indicator line against a value or another line, checked on candles
function addCondAlert(slot, left, op, right, when, repeat, opts = {}) {
  const a = { ...opts, id: uid(), kind: 'cond', symbol: slot.symbol, tf: slot.tf, left, op, right, when, repeat, active: true, fires: 0, created: Date.now() };
  state.alerts.push(a);
  if (slot.chart.raw.length) evaluateMarkerAlert(a, slot.chart.raw, true); // a condition already true on this bar doesn't fire for it
  registerAlert(a);
  toast(`Alert set: ${alertTitle(a)}`, 'info');
  askNotificationPermission();
}
// what a condition can watch on this chart: the price, and every line of every indicator
function alertSources(chart) {
  const out = [{ id: 'price', label: 'Price', spec: { src: 'price' } }];
  for (const ind of chart.indicators) {
    if (ind.def.ext) continue; // exchange data the alert server can't follow
    const lines = ind.def.plots.filter((pl) => pl.style !== 'mark');
    const base = chart.indicatorLabel({ ...ind, tf: null });
    for (const pl of lines) {
      const label = lines.length > 1 ? `${base} · ${pl.name}` : base;
      out.push({ id: `${ind.id}:${pl.key}`, ind, pl, label, spec: { src: 'ind', type: ind.def.id, params: { ...ind.params }, key: pl.key, label } });
    }
  }
  return out;
}
// preset: { ind, markKey } to open the dialog on an indicator or a script's marker (from the legend bell)
function openAlertDialog(price, preset) {
  const slot = active, chart = slot.chart, csv = slot.symbol.startsWith('CSV:');
  const last = chart.raw[chart.raw.length - 1];
  const markers = chartMarkers(chart), sources = alertSources(chart);
  const left = h('select', { id: 'alertCond' },
    sources.map((src) => h('option', { value: 's:' + src.id }, src.label)),
    markers.length ? h('optgroup', { label: 'Script markers' }, markers.map((m, i) => h('option', { value: 'm:' + i }, `${chart.indicatorLabel(m.ind)} · ${m.pl.name} marker`))) : null);
  if (preset) {
    const mi = markers.findIndex((m) => m.ind.id === preset.ind.id && (!preset.markKey || m.pl.key === preset.markKey));
    const si = sources.findIndex((x) => x.ind && x.ind.id === preset.ind.id);
    if (preset.markKey && mi >= 0) left.value = 'm:' + mi;
    else if (si >= 0) left.value = 's:' + sources[si].id;
    else if (mi >= 0) left.value = 'm:' + mi;
  }
  const op = h('select', {}, Object.entries(AL.OPS).map(([k, label]) => h('option', { value: k }, label[0].toUpperCase() + label.slice(1))));
  const right = h('select', {});
  const valueIn = h('input', { type: 'number', step: 'any', id: 'alertPrice' });
  const radio = (name, value, label, hint, checked) => h('label', { class: 'radio' },
    h('input', { type: 'radio', name, value, checked }), h('span', {}, h('b', {}, label), hint ? h('small', {}, hint) : null));
  const whenBox = h('div', { class: 'radio-group' },
    radio('alertWhen', 'close', 'When the bar closes', 'Confirmed only. No false alarms.', true),
    radio('alertWhen', 'bar', 'As soon as it happens', 'Faster, but it can undo itself before the bar closes.', false));
  const repeatBox = h('div', { class: 'radio-group' }, radio('alertRepeat', 'every', 'Every time', 'At most once per bar', true), radio('alertRepeat', 'once', 'Only once', null, false));
  const opRow = h('label', {}, h('span', {}, ''), op);
  const rightRow = h('label', {}, h('span', {}, 'Value'), h('span', { class: 'tf-pick' }, right, valueIn));
  const barRows = h('div', { class: 'form' }, h('div', { class: 'form-block' }, h('span', {}, 'Trigger'), whenBox), h('div', { class: 'form-block' }, h('span', {}, 'Repeat'), repeatBox));
  // more conditions (up to 3 more), all true on the same candle or any one of them
  const extras = [], moreBox = h('div', { class: 'al-more' });
  const join = h('select', {}, h('option', { value: 'and' }, 'All of them are true'), h('option', { value: 'or' }, 'Any one of them is true'));
  const joinRow = h('label', { hidden: true }, h('span', {}, 'Fire when'), join);
  const addBtn = h('button', { class: 'btn ghost small', type: 'button', onclick: () => addExtra() }, '+ Add condition');
  function addExtra() {
    if (extras.length >= 3) return;
    const l = h('select', {}, sources.map((src) => h('option', { value: src.id }, src.label)));
    const o = h('select', {}, Object.entries(AL.OPS).map(([k, label]) => h('option', { value: k }, label)));
    const r = h('select', {}, h('option', { value: 'value' }, 'Value'), sources.map((src) => h('option', { value: src.id }, src.label)));
    const v = h('input', { type: 'number', step: 'any' });
    const fill = () => { const src = sources.find((x) => x.id === l.value); v.value = (+lastValue(src)).toFixed(src && src.id !== 'price' ? 2 : chart.decimals); };
    l.addEventListener('change', fill);
    r.addEventListener('change', () => { v.hidden = r.value !== 'value'; });
    o.value = 'gt';
    if (sources[1]) l.value = sources[1].id;
    fill();
    const ex = { l, o, r, v };
    ex.el = h('div', { class: 'al-extra' }, h('span', { class: 'muted al-and' }, join.value === 'or' ? 'or' : 'and'), l, o,
      h('button', { class: 'icon-btn', type: 'button', title: 'Remove this condition', onclick: () => { extras.splice(extras.indexOf(ex), 1); ex.el.remove(); sync(); } }, '✕'),
      h('span', {}), r, v);
    extras.push(ex);
    moreBox.appendChild(ex.el);
    sync();
  }
  join.addEventListener('change', () => { for (const x of moreBox.querySelectorAll('.al-and')) x.textContent = join.value === 'or' ? 'or' : 'and'; });
  const note = h('p', { class: 'muted' });
  const leftSrc = () => sources.find((x) => 's:' + x.id === left.value);
  // the latest value of a source, to prefill the level
  const lastValue = (src) => {
    if (!src || src.id === 'price') return last ? last.c : 0;
    const arr = src.ind.out[src.pl.key];
    for (let i = (arr ? arr.length : 0) - 1; i >= 0; i--) if (isFinite(arr[i])) return arr[i];
    return 0;
  };
  let lastLeft = null;
  const sync = () => {
    const isMarker = left.value.startsWith('m:'), src = leftSrc();
    opRow.hidden = isMarker;
    rightRow.hidden = isMarker;
    // the other side: a value, or the price / another line
    if (!isMarker && lastLeft !== left.value) {
      const keep = right.value;
      right.innerHTML = '';
      right.appendChild(h('option', { value: 'value' }, 'Value'));
      for (const x of sources) if (x !== src) right.appendChild(h('option', { value: 's:' + x.id }, x.label));
      right.value = [...right.options].some((o) => o.value === keep) ? keep : 'value';
      const v = price != null && src && src.id === 'price' ? price : lastValue(src);
      valueIn.value = (+v).toFixed(src && src.id !== 'price' ? 2 : chart.decimals);
      lastLeft = left.value;
    }
    valueIn.hidden = right.value !== 'value';
    moreBox.hidden = isMarker;
    addBtn.hidden = isMarker || extras.length >= 3;
    joinRow.hidden = isMarker || !extras.length;
    const simplePrice = !isMarker && !extras.length && src && src.id === 'price' && right.value === 'value' && op.value.startsWith('cross');
    barRows.hidden = simplePrice;
    if (isMarker) note.textContent = csv ? 'Imported CSV data never updates, so this alert can’t fire on it.' : `Watches ${bare(slot.symbol)} on the ${tfName(slot.tf)} timeframe with this script's current settings, even if you switch the chart to something else.`;
    else if (simplePrice) note.textContent = 'A price alert: checked on every price update, fires once.';
    else {
      const htf = [src, leftSrc && sources.find((x) => 's:' + x.id === right.value)].filter((x) => x && x.ind && x.ind.tf && x.ind.tf !== slot.tf);
      note.textContent = `Checked on ${bare(slot.symbol)} ${tfName(slot.tf)} candles with the indicators' current settings.` +
        (htf.length ? ` Note: ${htf.map((x) => x.label).join(', ')} is set to another timeframe on the chart; the alert calculates it on ${tfName(slot.tf)}.` : '');
    }
    if (isDemo(slot.symbol) && !simplePrice) note.textContent += ` Simulated data only updates while ${bare(slot.symbol)} ${tfName(slot.tf)} is on a chart.`;
    note.textContent += srv.connected && !isDemo(slot.symbol) && !csv ? ' Runs on the alert server, even with the browser closed.' : ' Alerts run while this page is open.';
    createBtn.disabled = csv && !simplePrice;
  };
  const opts = alertOptions();
  const body = h('div', { class: 'form' },
    h('label', {}, h('span', {}, 'Symbol'), h('b', {}, `${bare(slot.symbol)}${csv ? '' : ' · ' + tfName(slot.tf)}`)),
    h('label', {}, h('span', {}, 'Condition'), left), opRow, rightRow, moreBox, h('div', { class: 'al-add' }, addBtn), joinRow, barRows, note, opts.el);
  const create = () => {
    const when = body.querySelector('input[name="alertWhen"]:checked').value, repeat = body.querySelector('input[name="alertRepeat"]:checked').value;
    const o = opts.read();
    if (!o) return;
    if (left.value.startsWith('m:')) { const mk = markers[+left.value.slice(2)]; addMarkerAlert(slot, mk.ind, mk.pl, when, repeat, o); m.close(); return; }
    const src = leftSrc(), rightSpec = right.value === 'value' ? { src: 'value', value: +valueIn.value } : sources.find((x) => 's:' + x.id === right.value).spec;
    if (rightSpec.src === 'value' && !isFinite(rightSpec.value)) { valueIn.focus(); return; }
    if (extras.length) {
      const more = [];
      for (const x of extras) {
        const ls = sources.find((y) => y.id === x.l.value).spec, rs = x.r.value === 'value' ? { src: 'value', value: +x.v.value } : sources.find((y) => y.id === x.r.value).spec;
        if (rs.src === 'value' && !isFinite(rs.value)) { x.v.focus(); return; }
        more.push({ left: ls, op: x.o.value, right: rs });
      }
      o.more = more;
      o.join = join.value;
      addCondAlert(slot, src.spec, op.value, rightSpec, when, repeat, o);
    } else if (src.id === 'price' && rightSpec.src === 'value' && op.value.startsWith('cross')) addAlert(slot.symbol, rightSpec.value, op.value === 'crossup' ? 'up' : op.value === 'crossdown' ? 'down' : null, o);
    else addCondAlert(slot, src.spec, op.value, rightSpec, when, repeat, o);
    m.close();
  };
  const createBtn = h('button', { class: 'btn primary', onclick: create }, 'Create');
  for (const el of [left, op, right]) el.addEventListener('change', sync);
  valueIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') create(); });
  const m = openModal('Create alert', body, { footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'), createBtn] });
  sync();
  setTimeout(() => (left.value === 's:price' ? valueIn.select() : left.focus()), 0);
}

// ---- alerts on drawn lines: trend lines, rays, extended lines, parallel channels
const LINE_ALERT = { trend: ['segment', 'trend line'], infoline: ['segment', 'info line'], trendangle: ['segment', 'trend angle'], ray: ['ray', 'ray'], extended: ['extended', 'extended line'], parallel: ['segment', 'channel'],
  // levels: each a horizontal ray from the drawing to the right, named in the message
  long: ['ray', 'long position'], short: ['ray', 'short position'], fib: ['ray', 'Fibonacci retracement'] };
function linesOfDrawing(d) {
  const [ext] = LINE_ALERT[d.type], [a, b] = d.pts, pt = (q) => ({ t: q.t, p: q.p });
  const level = (t, p, label) => ({ pts: [{ t, p }, { t: t + 1000, p }], ext: 'ray', label });
  if (d.type === 'long' || d.type === 'short') return [level(a.t, b.p, 'target'), level(a.t, d.pts[2].p, 'stop')];
  if (d.type === 'fib') {
    const FS = window.CandelaDrawings.FIB_SETS, lv = Array.isArray(d.levels) && d.levels.length ? d.levels : FS.retracement.levels;
    return lv.map((l) => level(Math.min(a.t, b.t), b.p + (a.p - b.p) * l, `${l} level`));
  }
  if (d.type !== 'parallel' || !d.pts[2] || a.t === b.t) return [{ pts: [pt(a), pt(b)], ext }];
  const c = d.pts[2], off = c.p - (a.p + ((b.p - a.p) * (c.t - a.t)) / (b.t - a.t)); // the channel's second line
  return [{ pts: [pt(a), pt(b)], ext }, { pts: [{ t: a.t, p: a.p + off }, { t: b.t, p: b.p + off }], ext }];
}
function openLineAlertDialog(slot, d) {
  const name = LINE_ALERT[d.type][1];
  const dir = h('select', {}, h('option', { value: '' }, `Crosses the ${name}`), h('option', { value: 'up' }, `Crosses up through the ${name}`), h('option', { value: 'down' }, `Crosses down through the ${name}`));
  const repeat = h('select', {}, h('option', { value: 'once' }, 'Only once'), h('option', { value: 'every' }, 'Every time (at most once a minute)'));
  const opts = alertOptions();
  const m = openModal('Alert on this line', h('div', { class: 'form' },
    h('label', {}, h('span', {}, 'When the price'), dir), h('label', {}, h('span', {}, 'Repeat'), repeat),
    h('p', { class: 'muted' }, d.type === 'long' || d.type === 'short' ? 'Fires when the price reaches the target or the stop (the message says which). Moving them later moves the alert with them.'
      : d.type === 'fib' ? 'Fires when the price crosses any of the retracement levels (the message says which). Moving the drawing later moves the alert with it.'
        : `Checked on every price update${d.type === 'ray' || d.type === 'extended' ? ', along the line as it continues to the right' : ' between the two ends of the line'}. Moving the line later moves the alert with it.`), opts.el), {
    footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => {
      const o = opts.read();
      if (!o) return;
      const a = { ...o, id: uid(), kind: 'line', symbol: slot.symbol, lines: linesOfDrawing(d), name, drawingId: d.id, repeat: repeat.value, active: true, fires: 0, created: Date.now() };
      if (dir.value) a.dir = dir.value;
      if (lastPx[slot.symbol] != null) a.refPrice = lastPx[slot.symbol];
      state.alerts.push(a);
      registerAlert(a);
      toast(`Alert set: ${alertTitle(a)}`, 'info');
      askNotificationPermission();
      m.close();
    } }, 'Create')],
  });
}
// ---- zone alerts on a rectangle: the price entering and/or leaving its price range
const boxOf = (d) => ({ top: Math.max(d.pts[0].p, d.pts[1].p), bot: Math.min(d.pts[0].p, d.pts[1].p) });
function openRectAlertDialog(slot, d) {
  const on = h('select', {}, h('option', { value: 'enter' }, 'Enters the zone'), h('option', { value: 'exit' }, 'Leaves the zone'), h('option', { value: 'both' }, 'Enters or leaves the zone'),
    h('option', { value: 'above' }, 'Goes above the zone (greater than its top)'), h('option', { value: 'below' }, 'Goes below the zone (less than its bottom)'));
  const repeat = h('select', {}, h('option', { value: 'once' }, 'Only once'), h('option', { value: 'every' }, 'Every time (at most once a minute)'));
  const box = boxOf(d), c = slot.chart, opts = alertOptions();
  const m = openModal('Alert on this zone', h('div', { class: 'form' },
    h('label', {}, h('span', {}, 'Zone'), h('b', {}, `${c.fmtPrice(box.bot)} – ${c.fmtPrice(box.top)}`)),
    h('label', {}, h('span', {}, 'When the price'), on), h('label', {}, h('span', {}, 'Repeat'), repeat),
    h('p', { class: 'muted' }, 'Checked on every price update, on the rectangle\'s price range (its dates don\'t matter). Moving or resizing the rectangle later moves the alert with it.'), opts.el), {
    footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => {
      const o = opts.read();
      if (!o) return;
      const a = { ...o, id: uid(), kind: 'rect', symbol: slot.symbol, box, on: on.value, name: 'zone', drawingId: d.id, repeat: repeat.value, active: true, fires: 0, created: Date.now() };
      if (lastPx[slot.symbol] != null) a.refPrice = lastPx[slot.symbol];
      state.alerts.push(a);
      registerAlert(a);
      toast(`Alert set: ${alertTitle(a)}`, 'info');
      askNotificationPermission();
      m.close();
    } }, 'Create')],
  });
}
// a line with an alert was moved: move the alert too
function updateLineAlerts(symbol, drawings) {
  for (const a of state.alerts) {
    if (AL.isRect(a) && a.symbol === symbol && a.drawingId && a.active) {
      const d = drawings.find((x) => x.id === a.drawingId);
      if (!d || d.type !== 'rect' || d.pts.length < 2) continue;
      const box = boxOf(d);
      if (box.top === a.box.top && box.bot === a.box.bot) continue;
      a.box = box;
      resyncAlert(a);
      continue;
    }
    if (!AL.isLine(a) || a.symbol !== symbol || !a.drawingId || !a.active) continue;
    const d = drawings.find((x) => x.id === a.drawingId);
    if (!d || !LINE_ALERT[d.type]) continue;
    const lines = linesOfDrawing(d);
    if (JSON.stringify(lines) === JSON.stringify(a.lines)) continue;
    a.lines = lines;
    resyncAlert(a);
  }
}

const lastPxT = {};
function checkAlerts(sym, price) {
  paperTick(sym, price);
  const prev = lastPx[sym], prevT = lastPxT[sym], now = Date.now();
  lastPx[sym] = price;
  lastPxT[sym] = now;
  if (prev == null || prev === price) return;
  for (const a of state.alerts) {
    if (!AL.isTick(a) || !a.active || a.symbol !== sym || servedByServer(a)) continue;
    const g = AL.gate(a, now);
    if (g === 'expired') { alertExpired(a); continue; }
    if (g === 'off') continue;
    if (AL.isRect(a)) { const res = AL.rectCrossed(a, prev, price, now); if (res) fireAlert(a, price, null, res); }
    else if (AL.isLine(a)) { const res = AL.lineCrossed(a, prev, prevT, price, now, now); if (res) fireAlert(a, price, res); }
    else if (AL.priceCrossed(a, prev, price)) fireAlert(a, price);
  }
}

// ---- alert log: every fire (with why) and every expiry, from this tab and from the server
if (!Array.isArray(state.alertLog)) state.alertLog = [];
function logAlert(msg, a, key, t = Date.now()) {
  key = key || uid();
  if (state.alertLog.some((x) => x.key === key)) return;
  state.alertLog.unshift({ key, t, msg, id: a ? a.id : null, symbol: a ? a.symbol : null });
  state.alertLog.sort((x, y) => y.t - x.t);
  if (state.alertLog.length > 300) state.alertLog.length = 300;
  save();
  if (document.getElementById('alertLogBox')) renderAlertLog();
}
function alertExpired(a) {
  const msg = AL.expiredText(a, alertTitle(a));
  logAlert(msg, a);
  if (a.server) a.dirty = true;
  save();
  refreshAlerts();
  syncMarkerFeeds();
  toast(msg, 'info', 5000);
}
// expiry dates pass without a price update too
setInterval(() => { const now = Date.now(); for (const a of state.alerts) if (a.active && a.expires && !servedByServer(a) && AL.gate(a, now) === 'expired') alertExpired(a); }, 30000);
function renderAlertLog() {
  const box = document.getElementById('alertLogBox');
  if (!box) return;
  box.innerHTML = '';
  if (!state.alertLog.length) { box.appendChild(h('p', { class: 'muted' }, 'Nothing has fired yet. Every alert that fires (here or on the alert server) is listed here with what happened.')); return; }
  for (const e of state.alertLog) {
    const a = state.alerts.find((x) => x.id === e.id);
    box.appendChild(h('div', { class: 'log-row' + (/^⏹/.test(e.msg) ? ' expired' : '') },
      h('span', { class: 'muted log-t' }, new Date(e.t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })),
      h('span', { class: 'log-msg' }, e.msg.replace(/^🔔 /, '')),
      e.symbol ? h('button', { class: 'btn ghost small', title: 'Open the chart', onclick: () => { closeModal(); if (a) showAlertOnChart(a); else openSymbol(e.symbol); } }, 'Chart') : null));
  }
}
function openAlertLog() {
  const m = openModal('Alert log', h('div', { id: 'alertLogBox', class: 'alert-log' }), { wide: true,
    footer: [h('button', { class: 'btn ghost danger-text', onclick: () => { state.alertLog = []; save(); renderAlertLog(); } }, 'Clear log'), h('span', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: () => m.close() }, 'Close')] });
  renderAlertLog();
}

// fromServer: the alert server already announced it (in the desktop app, as a Windows notification)
function notify(msg, { fromServer = false } = {}) {
  toast(msg, 'alert', 0);
  beep();
  if (window.candelaDesktop) { if (!fromServer) window.candelaDesktop.notify(msg); return; }
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    // the web version on a phone can only notify through its service worker
    if (swReg) swReg.showNotification('Baizak Charts alert', { body: msg, icon: 'web-icons/icon-192.png', tag: 'alert-' + Date.now() });
    else new Notification('Baizak Charts alert', { body: msg });
  } catch (e) { /* ignore */ }
}

function fireAlert(a, price, lineRes, rectRes) {
  const msg = rectRes ? AL.applyRectFire(a, price, rectRes) : lineRes ? AL.applyLineFire(a, price, lineRes) : AL.applyPriceFire(a, price);
  logAlert(msg, a);
  if (a.server) a.dirty = true; // fired here while the server was away: tell it later
  save();
  refreshAlerts();
  notify(msg);
}

// ---- object tree: the indicators and drawings of the active chart, to show/hide, lock, open or remove
function renderObjTree() {
  let box = document.getElementById('objTree');
  const btn = document.getElementById('objTreeBtn');
  if (btn) btn.classList.toggle('active', !!state.objTree);
  if (!state.objTree || !active) { if (box) box.remove(); return; }
  if (!box) { box = h('div', { id: 'objTree', class: 'obj-tree', role: 'dialog', 'aria-label': 'Object tree' }); document.body.appendChild(box); }
  const c = active.chart;
  box.innerHTML = '';
  const icon = (path) => { const i = h('span', { class: 'ot-icon' }); i.innerHTML = `<svg viewBox="0 0 24 24">${path}</svg>`; return i; };
  const EYE = '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', EYE_OFF = '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/>';
  const LOCK = '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', UNLOCK = '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>';
  const btn2 = (path, title, fn, on) => { const b = h('button', { class: 'ot-btn' + (on ? ' on' : ''), title, onclick: (e) => { e.stopPropagation(); fn(); } }); b.innerHTML = `<svg viewBox="0 0 24 24">${path}</svg>`; return b; };
  box.append(h('div', { class: 'ot-head' }, h('b', {}, 'Object tree'), h('span', { class: 'muted' }, `${bare(active.symbol)} · ${tfName(active.tf)}`),
    h('button', { class: 'icon-btn', title: 'Close', onclick: () => { state.objTree = false; save(); renderObjTree(); } }, '✕')));
  const list = h('div', { class: 'ot-list' });
  list.appendChild(h('div', { class: 'ot-group' }, `Indicators (${c.indicators.length})`));
  for (const ind of c.indicators) {
    list.appendChild(h('div', { class: 'ot-row' + (ind.visible ? '' : ' off'), title: 'Open settings', onclick: () => openIndicatorSettings(active, ind.id) },
      icon(ind.def.strategy ? '<path d="M4 19h16M6 16l4-5 3 3 5-7"/>' : '<path d="M3 17l5-6 4 4 9-10"/>'),
      h('span', { class: 'ot-name' }, c.indicatorLabel(ind)),
      btn2(ind.visible ? EYE : EYE_OFF, ind.visible ? 'Hide' : 'Show', () => { c.toggleIndicator(ind.id); active.persistIndicators(); }, !ind.visible),
      btn2('<path d="M6 6l12 12M18 6L6 18"/>', 'Remove', () => { c.removeIndicator(ind.id); active.persistIndicators(); })));
  }
  // drawings, in groups you make (groups can hold groups); a group hides, shows, locks or deletes together
  const G = (state.dgroups = state.dgroups || {}), groups = (G[active.symbol] = (G[active.symbol] || []).filter((g) => g && g.id));
  const saveGroups = () => { save(); renderObjTree(); };
  const inGroup = (gid) => c.drawings.filter((d) => d.group === gid);
  const subGroups = (gid) => groups.filter((g) => (g.parent || null) === gid);
  const allIn = (gid) => [...inGroup(gid), ...subGroups(gid).flatMap((g) => allIn(g.id))];
  list.appendChild(h('div', { class: 'ot-group ot-group-row' }, `Drawings (${c.drawings.length})`,
    h('button', { class: 'ot-add', title: 'New group (drawings can then be moved into it)', onclick: async () => { const n = await askText('New group', 'Group ' + (groups.length + 1)); if (!n) return; groups.push({ id: uid(), name: n.slice(0, 40), parent: null, open: true }); saveGroups(); } }, '+ Group')));
  if (!c.drawings.length && !groups.length) list.appendChild(h('div', { class: 'ot-empty muted' }, 'No drawings on this symbol.'));
  const DRW = window.CandelaDrawings;
  const FOLDER = '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>';
  // the "move to group" menu for a drawing or a group
  const moveMenu = (e, what) => {
    const menu = $('#ctxMenu');
    menu.innerHTML = '';
    const it = (label, fn) => menu.appendChild(h('button', { class: 'ctx-item', onclick: () => { menu.classList.add('hidden'); fn(); } }, label));
    menu.appendChild(h('div', { class: 'ctx-label' }, 'Move to group'));
    const cur = what.drawing ? what.drawing.group || null : what.group.parent || null;
    const banned = what.group ? new Set([what.group.id, ...(function sub(id) { return subGroups(id).flatMap((g) => [g.id, ...sub(g.id)]); })(what.group.id)]) : new Set();
    it((cur ? '\u2003' : '✓ ') + 'No group', () => { if (what.drawing) { delete what.drawing.group; c.onDrawingsChange(); } else what.group.parent = null; saveGroups(); });
    for (const g of groups) if (!banned.has(g.id)) it((cur === g.id ? '✓ ' : '\u2003') + g.name, () => { if (what.drawing) { what.drawing.group = g.id; c.onDrawingsChange(); } else what.group.parent = g.id; saveGroups(); });
    menu.classList.remove('hidden');
    menu.style.left = Math.min(e.clientX, window.innerWidth - 220) + 'px';
    menu.style.top = Math.min(e.clientY, window.innerHeight - menu.offsetHeight - 8) + 'px';
  };
  const drawingRow = (d, depth) => {
    const name = (DRW.TOOLS[d.type] ? DRW.TOOLS[d.type].name : d.type) + (d.text ? ` “${d.text}”` : DRW.TOOLS[d.type] && DRW.TOOLS[d.type].axis ? ` ${c.fmtPrice(d.pts[0].p)}` : '');
    return h('div', { class: 'ot-row' + (d.hidden ? ' off' : '') + (c.selected === d ? ' sel' : ''), style: `padding-left:${8 + depth * 14}px`, title: 'Select and show on the chart', onclick: () => { if (d.hidden) return; c.select(d); c.scrollToTime(d.pts[0].t); renderObjTree(); } },
      icon(DRW.ICONS[d.type] || ''), h('span', { class: 'ot-name' }, name),
      btn2(FOLDER, 'Move to a group', () => {}, !!d.group),
      btn2(d.locked ? LOCK : UNLOCK, d.locked ? 'Unlock' : 'Lock', () => { d.locked = !d.locked; c.onDrawingsChange(); }, d.locked),
      btn2(d.hidden ? EYE_OFF : EYE, d.hidden ? 'Show' : 'Hide', () => { d.hidden = !d.hidden; if (d.hidden && c.selected === d) c.select(null); c.onDrawingsChange(); c.invalidate(); }, d.hidden),
      btn2('<path d="M6 6l12 12M18 6L6 18"/>', 'Delete', () => { c.drawings = c.drawings.filter((x) => x !== d); if (c.selected === d) c.select(null); c.onDrawingsChange(); c.invalidate(); }));
  };
  const wireMove = (row, what) => { const b = row.querySelector('.ot-btn[title="Move to a group"]'); if (b) b.onclick = (e) => { e.stopPropagation(); moveMenu(e, what); }; return row; };
  const groupBlock = (g, depth) => {
    const items = allIn(g.id), hidden = items.length && items.every((d) => d.hidden), locked = items.length && items.every((d) => d.locked);
    const head = h('div', { class: 'ot-row ot-grp' + (hidden ? ' off' : ''), style: `padding-left:${8 + depth * 14}px`, title: g.open === false ? 'Open' : 'Close', onclick: () => { g.open = g.open === false; saveGroups(); } },
      h('span', { class: 'ot-chev' + (g.open === false ? ' shut' : '') }, '▾'), icon(FOLDER), h('span', { class: 'ot-name' }, `${g.name} (${items.length})`),
      btn2(FOLDER, 'Move to a group', () => {}),
      btn2('<path d="M4 20h4L20 8l-4-4L4 16z"/>', 'Rename', async () => { const n = await askText('Rename group', g.name); if (n) { g.name = n.slice(0, 40); saveGroups(); } }),
      btn2(locked ? LOCK : UNLOCK, locked ? 'Unlock all' : 'Lock all', () => { for (const d of items) d.locked = !locked; c.onDrawingsChange(); }, locked),
      btn2(hidden ? EYE_OFF : EYE, hidden ? 'Show all' : 'Hide all', () => { for (const d of items) d.hidden = !hidden; if (!hidden && c.selected && items.includes(c.selected)) c.select(null); c.onDrawingsChange(); c.invalidate(); }, hidden),
      btn2('<path d="M6 6l12 12M18 6L6 18"/>', 'Delete the group (its drawings stay, ungrouped)', () => {
        for (const d of inGroup(g.id)) delete d.group;
        for (const sg of subGroups(g.id)) sg.parent = g.parent || null;
        groups.splice(groups.indexOf(g), 1); c.onDrawingsChange(); saveGroups();
      }));
    const out = [wireMove(head, { group: g })];
    if (g.open !== false) {
      for (const sg of subGroups(g.id)) out.push(...groupBlock(sg, depth + 1));
      for (const d of [...inGroup(g.id)].reverse()) out.push(wireMove(drawingRow(d, depth + 1), { drawing: d }));
    }
    return out;
  };
  for (const g of subGroups(null)) list.append(...groupBlock(g, 0));
  for (const d of [...c.drawings].reverse()) if (!d.group || !groups.some((g) => g.id === d.group)) list.appendChild(wireMove(drawingRow(d, 0), { drawing: d }));
  box.appendChild(list);
}

// ---- bottom bar: date ranges, Go to date, time zone and clock
const RANGES = [['1D', 86400e3, '1m'], ['5D', 5 * 86400e3, '5m'], ['1M', 30 * 86400e3, '30m'], ['3M', 91 * 86400e3, '1h'], ['6M', 182 * 86400e3, '2h'], ['YTD', 'ytd', '1d'], ['1Y', 365 * 86400e3, '1d'], ['5Y', 5 * 365 * 86400e3, '1w'], ['All', 'all', '1M']];
const ZONES = [['local', 'Your computer'], ['UTC', 'UTC'], ['America/Los_Angeles', 'Los Angeles'], ['America/Chicago', 'Chicago'], ['America/New_York', 'New York'], ['America/Sao_Paulo', 'São Paulo'], ['Europe/London', 'London'], ['Europe/Berlin', 'Berlin / Frankfurt'], ['Europe/Istanbul', 'Istanbul'], ['Europe/Moscow', 'Moscow'], ['Asia/Dubai', 'Dubai'], ['Asia/Kolkata', 'Mumbai'], ['Asia/Singapore', 'Singapore'], ['Asia/Hong_Kong', 'Hong Kong'], ['Asia/Shanghai', 'Shanghai'], ['Asia/Tokyo', 'Tokyo'], ['Asia/Seoul', 'Seoul'], ['Australia/Sydney', 'Sydney']];
const utcLabel = (t = Date.now()) => { const m = Math.round(CC.tzOffset(t) / 60e3), a = Math.abs(m); return `UTC${m >= 0 ? '+' : '−'}${Math.floor(a / 60)}${a % 60 ? ':' + String(a % 60).padStart(2, '0') : ''}`; };
function buildRangeBar() {
  const bar = $('#rangeBar');
  bar.innerHTML = '';
  for (const r of RANGES) bar.appendChild(h('button', { class: 'rb-btn', title: `Show ${r[0] === 'All' ? 'all the history' : r[0] === 'YTD' ? 'this year' : 'the last ' + r[0]}`, onclick: () => showRange(r) }, r[0]));
  const go = h('button', { class: 'rb-btn rb-icon', title: 'Go to date…', onclick: goToDateDialog });
  go.innerHTML = '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="1.5"/><path d="M4 10h16M9 3v4M15 3v4M13 15l2 2 3-4"/></svg>';
  bar.append(h('span', { class: 'rb-sep' }), go, h('span', { class: 'spacer' }));
  const clock = h('span', { class: 'rb-clock', title: 'Time zone of the chart' });
  const zone = h('select', { class: 'rb-zone', title: 'Time zone used on the time axis' }, ZONES.map(([v, label]) => h('option', { value: v }, label)));
  zone.value = state.timeZone || 'local';
  zone.addEventListener('change', () => setTimeZone(zone.value));
  const tick = () => { const now = Date.now(), d = new Date(now + CC.tzOffset(now)); clock.textContent = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')} (${utcLabel(now)})`; };
  tick();
  setInterval(tick, 1000);
  bar.append(clock, zone);
}
function setTimeZone(tz) {
  state.timeZone = tz;
  save();
  CC.setTimeZone(tz);
  for (const s of slots) { s.chart._legendIdx = -2; s.chart.invalidate(); }
  const sel = document.querySelector('.rb-zone');
  if (sel) sel.value = tz;
}
// load older candles until the chart reaches back to t (a few requests at most)
async function ensureHistory(slot, t) {
  for (let k = 0; k < 12 && slot.chart.raw.length && slot.chart.raw[0].t > t && !slot.noMore && slot.mode === 'live'; k++) {
    const n = slot.chart.raw.length;
    await slot.loadOlder();
    if (slot.chart.raw.length === n) break;
  }
}
async function showRange(r) {
  const slot = active;
  if (slot.replay) { toast('Exit the replay first.', 'warn'); return; }
  const sym = slot.symbol;
  let tf = slot.tf;
  if (!sym.startsWith('CSV:') && !isDemo(sym)) {
    tf = MD.supportsTf(sym, r[2]) ? r[2] : MD.nearestTf(sym, r[2]);
    if (tf !== slot.tf) await slot.load(sym, tf);
  }
  const raw = slot.chart.raw;
  if (!raw.length) return;
  const now = raw[raw.length - 1].t;
  const start = r[1] === 'ytd' ? Date.UTC(new Date(now).getUTCFullYear(), 0, 1) : r[1] === 'all' ? 0 : now - r[1];
  await ensureHistory(slot, start);
  slot.chart.setVisibleRange(Math.max(start, slot.chart.raw[0].t), now);
  updateHeader();
}
function goToDateDialog() {
  const slot = active;
  const last = slot.chart.raw.length ? slot.chart.raw[slot.chart.raw.length - 1].t : Date.now();
  const d0 = new Date(last + CC.tzOffset(last) - 30 * 86400e3);
  const input = h('input', { type: 'datetime-local', class: 'search', value: d0.toISOString().slice(0, 16) });
  const go = async () => {
    if (!input.value) return;
    // the typed time is in the chart's time zone
    const wall = Date.parse(input.value + ':00Z');
    if (!isFinite(wall)) return;
    const t = wall - CC.tzOffset(wall);
    m.close();
    await ensureHistory(slot, t - 50 * slot.chart.rawInterval);
    if (slot.chart.raw.length && slot.chart.raw[0].t > t) toast('The chart\'s history doesn\'t go back that far.', 'warn', 4000);
    slot.chart.scrollToTime(t);
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  const m = openModal('Go to date', h('div', {}, input, h('p', { class: 'muted' }, `Time zone: ${ZONES.find((z) => z[0] === (state.timeZone || 'local'))[1]} (${utcLabel()}). Older history loads if needed.`)), {
    footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: go }, 'Go to')],
  });
  setTimeout(() => input.focus(), 0);
}

// ---- chart settings: colors, grid, lines, watermark, time zone (for every chart)
function applyLook() {
  CC.setLook(state.look);
  for (const s of slots) s.chart.setTheme(state.theme);
  swapCssColors();
}
function openThemes() { openModal('Theme', themePicker()); }
// the themes as small previews: background, panel, candles; click one to use it
function themePicker(onPick) {
  const box = h('div', { class: 'theme-cards', role: 'radiogroup', 'aria-label': 'Theme' });
  const draw = () => {
    box.innerHTML = '';
    for (const [id, label] of THEME_LIST) {
      const T = CC.THEMES[id] || CC.THEMES.black;
      const candles = [[0.55, 0.3, 1], [0.35, 0.25, 0], [0.5, 0.35, 1], [0.3, 0.3, 1], [0.45, 0.2, 0], [0.25, 0.35, 1]]
        .map(([y, hgt, up], i) => `<rect x="${16 + i * 13}" y="${y * 40 + 6}" width="7" height="${hgt * 40}" rx="1" fill="${up ? T.up : T.down}"/><path d="M${19.5 + i * 13} ${y * 40 + 2}v${hgt * 40 + 8}" stroke="${up ? T.up : T.down}" stroke-width="1.2"/>`).join('');
      const card = h('button', { class: 'theme-card' + (state.theme === id ? ' on' : ''), role: 'radio', 'aria-checked': String(state.theme === id), type: 'button',
        onclick: () => { applyTheme(id); save(); draw(); if (onPick) onPick(id); } });
      card.innerHTML = `<svg viewBox="0 0 100 58" aria-hidden="true"><rect width="100" height="58" rx="5" fill="${T.bg}"/><path d="M0 40H100M0 22H100" stroke="${T.grid}"/>${candles}<rect x="88" y="0" width="12" height="58" fill="${T.border}" opacity=".6"/></svg>`;
      card.appendChild(h('span', {}, label));
      box.appendChild(card);
    }
  };
  draw();
  return box;
}
function openChartSettings() {
  const orig = clone(state.look || {}), L = (state.look = clone(orig));
  const T = CC.THEMES[state.theme] || CC.THEMES.black;
  const form = h('div', { class: 'form' });
  // the interface language (js/i18n.js); changing it reloads the app
  const lang = h('select', {}, Object.entries(I18N_NAMES).map(([k, n]) => h('option', { value: k, selected: k === state.lang }, n)));
  lang.addEventListener('change', () => setLanguage(lang.value));
  form.appendChild(h('label', { title: 'The interface\'s menus, buttons and panels; longer help texts stay in English' }, h('span', {}, 'Language'), lang));
  const color = (key, label) => {
    const inp = h('input', { type: 'color', value: (L[key] || T[key] || '#000000').slice(0, 7) });
    const reset = h('button', { class: 'btn small-btn', title: 'Theme color', onclick: () => { delete L[key]; inp.value = (T[key] || '#000000').slice(0, 7); applyLook(); } }, 'Reset');
    inp.addEventListener('input', () => { L[key] = inp.value; applyLook(); });
    form.appendChild(h('label', {}, h('span', {}, label), h('span', { class: 'tf-pick' }, inp, reset)));
  };
  const check = (key, label, dflt = true) => {
    const cb = h('input', { type: 'checkbox' });
    cb.checked = L[key] === undefined ? dflt : !!L[key];
    cb.addEventListener('change', () => { L[key] = cb.checked; applyLook(); });
    form.appendChild(h('label', {}, h('span', {}, label), cb));
  };
  form.appendChild(h('div', { class: 'list-group' }, 'Theme'));
  const origTheme = state.theme;
  form.appendChild(themePicker());
  form.appendChild(h('div', { class: 'list-group' }, 'Candles'));
  color('up', 'Up color');
  color('down', 'Down color');
  check('swap', 'Red up, green down', false);
  form.appendChild(h('div', { class: 'list-group' }, 'Background'));
  color('bg', 'Background');
  check('hgrid', 'Horizontal grid lines');
  check('vgrid', 'Vertical grid lines');
  const wm = h('select', {}, [['none', 'None'], ['symbol', 'Symbol'], ['brand', 'Symbol + Baizak Charts']].map(([v, l]) => h('option', { value: v }, l)));
  wm.value = L.watermark === 'brand' ? 'brand' : L.watermark ? 'symbol' : 'none';
  wm.addEventListener('change', () => { L.watermark = wm.value === 'brand' ? 'brand' : wm.value === 'symbol'; applyLook(); });
  form.appendChild(h('label', {}, h('span', {}, 'Watermark'), wm));
  form.appendChild(h('div', { class: 'list-group' }, 'Price scale'));
  check('lastLine', 'Last price line');
  check('countdown', 'Countdown to the candle close');
  check('hoverPct', 'Percent from the last price at the mouse');
  form.appendChild(h('label', { title: 'Off: the price scale fits the candles, and averages far from the price (like a 200-week MA) can go off the chart. On: it also fits the lines of indicators drawn over the price.' },
    h('span', {}, 'Fit indicators on the price too'), (() => { const cb = h('input', { type: 'checkbox' }); cb.checked = L.scaleAll === true; cb.addEventListener('change', () => { L.scaleAll = cb.checked; applyLook(); }); return cb; })()));
  form.appendChild(h('div', { class: 'list-group' }, 'Time'));
  const zone = h('select', {}, ZONES.map(([v, label]) => h('option', { value: v }, label)));
  zone.value = state.timeZone || 'local';
  zone.addEventListener('change', () => setTimeZone(zone.value));
  form.appendChild(h('label', {}, h('span', {}, 'Time zone'), zone));
  // candles saved on this device, so charts open at once (they refill by themselves)
  form.appendChild(h('div', { class: 'list-group' }, 'Data'));
  form.appendChild(h('label', {}, h('span', {}, 'Candles saved on this device'),
    h('button', { class: 'btn small-btn', onclick: async () => { await MD.clearCandleCache(); toast('Saved candles cleared: charts download their history again.', 'info', 3000); } }, 'Clear')));
  let ok = false;
  const m = openModal('Chart settings', form, {
    footer: [h('button', { class: 'btn ghost', onclick: () => { state.look = {}; applyLook(); save(); m.close(); ok = true; openChartSettings(); } }, 'Defaults'), h('span', { class: 'spacer' }),
      h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { ok = true; save(); m.close(); } }, 'OK')],
    onClose: () => { if (!ok) { state.look = orig; applyLook(); if (state.theme !== origTheme) applyTheme(origTheme); } },
  });
}
