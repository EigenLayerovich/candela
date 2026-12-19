/* Baizak Charts — A chart slot: one chart in the layout with its symbol, timeframe, indicators, data stream, replay; drawing visibility, layout files, undo/redo.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ------------------------------------------------------------------ slots
let slots = [];
let active = null;
let syncing = false;

class Slot {
  constructor(cfg) {
    this.cfg = cfg;
    this.el = h('div', { class: 'slot' });
    this.chartEl = h('div', { class: 'chart' });
    this.drawBar = h('div', { class: 'draw-bar hidden' });
    this.el.append(this.chartEl, this.drawBar);
    $('#charts').appendChild(this.el);
    // any click inside a chart makes it the active one (capture phase, before the chart reacts)
    this.el.addEventListener('pointerdown', () => setActive(this), true);
    this.el.addEventListener('contextmenu', () => setActive(this), true);

    const c = this.chart = new Chart(this.chartEl);
    c.setTheme(state.theme);
    c.magnet = state.magnet;
    c.main.log = !!cfg.log;
    c.chartType = cfg.chartType || 'candles';
    c.brickOpts = clone(cfg.brick || {}); // Renko / Kagi / P&F box size and reversal
    for (const s of cfg.indicators || []) {
      const def = resolveDef(s.type);
      if (def) c.addIndicator(def, s.params || {}, { colors: s.colors, visible: s.visible, weight: s.weight, tf: s.tf, styles: s.styles });
    }
    c.percentMode = !!cfg.percent;
    c.indexMode = cfg.percent === 'index';
    c.onCompareAction = (act, id) => {
      const cc = (this.cfg.compares || []).find((x) => x.id === id);
      if (!cc) return;
      if (act === 'remove') this.removeCompare(id);
      else if (act === 'toggle') { cc.visible = cc.visible === false; c.updateCompare(id, { visible: cc.visible }); save(); if (this === active) updateHeader(); }
      else if (act === 'settings') openCompareSettings(this, cc);
    };
    c.onLegendAction = (act, id) => {
      if (act === 'remove') { c.removeIndicator(id); this.persistIndicators(); }
      else if (act === 'toggle') { c.toggleIndicator(id); this.persistIndicators(); }
      else if (act === 'settings') openIndicatorSettings(this, id);
      else if (act === 'alert') { setActive(this); const ind = c.indicators.find((i) => i.id === id); if (ind) openAlertDialog(undefined, { ind }); }
    };
    c.onLayoutChange = () => this.persistIndicators();
    c.onDrawingsChange = () => drawingsChanged(this);
    c.onToolDone = () => setActiveTool('cursor');
    c.onAlertMove = (a) => alertMoved(a);
    c.onSelect = (d) => this.showDrawBar(d);
    c.onNeedHistory = () => this.loadOlder();
    c.onContextMenu = (info) => showContextMenu(this, info);
    c.onTradeLineMove = (l, price) => paperLineMoved(this, l, price);
    // the scale buttons in the chart's corner act on this chart, like the ones in the top bar
    c.onScaleAction = (act) => {
      setActive(this);
      if (act === 'auto') { c.main.auto = true; c.invalidate(); return; }
      $(act === 'log' ? '#logBtn' : '#pctBtn').click();
    };
    c.askText = (v) => askText('Text note', v, 'Type your note');
    c.askFor = (kind, d) => askFor(kind, d);
    c.onRenderError = (e) => {
      if (renderErrShown) return;
      renderErrShown = true;
      toast(`The chart couldn't be drawn (${String(e && e.message || e).slice(0, 120)}). Please report it: Help → Report a problem.`, 'error', 12000);
    };
    c.onCrosshairMove = (t) => {
      if (!state.sync.crosshair) return;
      for (const s of slots) if (s !== this) s.chart.setSyncTime(t);
    };
    c.onViewChange = () => {
      if (!state.sync.time || syncing || slots.length < 2) return;
      syncing = true;
      const v = c.getTimeView();
      for (const s of slots) if (s !== this) s.chart.setTimeView(v);
      syncing = false;
    };

    this.mode = 'live';
    this.gen = 0;
    this.stop = null;
    this.loadingOlder = false;
    this.noMore = false;
    this.status = 'loading';
    this.cmps = new Map(); // compare id -> { c, bars, interval, stop, noMore }
    this.tfFeeds = new Map(); // timeframe -> candles for indicators set to another timeframe
    c.tfKey = cfg.tf;
    this.replay = null; // Bar Replay state
    this._nStrat = c.indicators.filter((i) => i.def.strategy).length;
  }

  get symbol() { return this.cfg.symbol; }
  get tf() { return this.cfg.tf; }

  destroy() {
    this.gen++;
    clearTimeout(this.extTimer);
    if (this.stop) this.stop();
    this.stopCompares();
    this.stopTfFeeds();
    this.stopInfo();
    this.exitReplay(false);
    this.chart.destroy();
    this.el.remove();
  }

  setStatus(s, detail) {
    this.status = s;
    this.statusDetail = detail;
    if (this === active) renderStatus();
  }

  // open interest, funding and long/short history for the indicators that show them, refreshed every minute
  syncExt(force = false) {
    clearTimeout(this.extTimer);
    const c = this.chart, kinds = [...new Set(c.indicators.map((i) => i.def.ext).filter(Boolean))];
    if (!kinds.length || PREVIEW) return;
    const key = this.symbol + '|' + this.tf;
    if (this.extKey !== key) { c.ext = {}; this.extKey = key; force = true; }
    for (const k of kinds) {
      const cur = c.ext[k];
      if (!force && cur && Date.now() - cur.at < 55e3) continue;
      const sym = this.symbol, tf = this.tf;
      DV.history(sym, k, tf).then((r) => { if (this.extKey === sym + '|' + tf) c.setExt(k, { ...r, at: Date.now() }); },
        (e) => { if (this.extKey === sym + '|' + tf && !(cur && cur.series)) c.setExt(k, { error: e.message, at: Date.now() }); });
    }
    this.extTimer = setTimeout(() => this.syncExt(), 60e3);
  }
  persistIndicators() {
    this.syncExt();
    this.syncFlowRec();
    const c = this.chart, order = (i) => c.panes.indexOf(i.pane);
    this.cfg.indicators = [...c.indicators].sort((a, b) => order(a) - order(b)).map((i) => ({
      type: i.def.id, params: i.params, colors: i.colors, visible: i.visible, tf: i.tf || undefined,
      styles: Object.keys(i.styles || {}).length ? i.styles : undefined,
      weight: i.pane === c.main ? undefined : +i.pane.weight.toFixed(3),
    }));
    save();
    if (this.status !== 'loading') this.syncTfFeeds();
    // a strategy was just added: open the Strategy Tester, as other charting apps do
    const nStrat = c.indicators.filter((i) => i.def.strategy).length;
    if (nStrat > this._nStrat && this === active && !state.tester.open) openTester();
    this._nStrat = nStrat;
    testerRefreshSoon(this);
    recordHistory(this);
    renderObjTree();
  }

  // ---- Bar Replay: hide what came after a chosen candle, then play the candles back one at a time.
  // Alerts don't fire during a replay, and indicators on other timeframes only see the past.
  startReplayPick() {
    if (!this.chart.raw.length) { toast('Nothing to replay yet: the chart has no data.', 'warn'); return; }
    setActive(this);
    if (this.replay) this.pauseReplay();
    toast('Click the chart where the replay should start (Esc cancels). Scroll left first to start further back.', 'info', 5000);
    this.chart.pickTime((t) => this.beginReplay(t));
    updateHeader();
  }
  beginReplay(t) {
    const c = this.chart;
    if (!this.replay) {
      if (this.stop) this.stop();
      this.stop = null;
      c.live = false;
      this.replay = { full: c.raw.slice(), idx: 0, timer: null, playing: false };
    } else {
      this.pauseReplay();
      // a new start: the practice trades so far end here
      if (this.replay.paper) { replayResults(this, this.replay.paper, this.replay.full[this.replay.idx].c); delete this.replay.paper; }
    }
    const R = this.replay;
    let idx = R.full.length - 1;
    while (idx > 0 && R.full[idx].t > t) idx--;
    R.idx = Math.max(Math.min(20, R.full.length - 1), idx);
    c.setData(R.full.slice(0, R.idx + 1), c.rawInterval);
    c.rightOffset = 12;
    c._clampView();
    this.replayTfSources();
    this.alignCompares();
    this.setStatus('replay');
    R.leader = true;
    if (state.replaySync) this.leadReplays();
    this.renderReplayBar();
    testerRefreshSoon(this, 0);
    paperRefresh();
    updateHeader();
  }
  // ---- replaying all charts on one clock (state.replaySync): the chart the replay started on leads, and
  // the others show only the candles that had closed by the end of its current candle (no peeking ahead)
  replayClock() { const R = this.replay, b = R.full[R.idx]; return b.t + this.chart.rawInterval; }
  leadReplays() { const T = this.replayClock(); for (const s of slots) if (s !== this && s.chart.raw.length && !s.symbol.startsWith('CSV:') && (!s.replay || s.replay.follower)) s.followReplay(T, this); }
  followReplay(T, lead) {
    const c = this.chart, iv = c.rawInterval;
    if (!this.replay) {
      if (this.stop) this.stop();
      this.stop = null;
      c.live = false;
      this.replay = { full: c.raw.slice(), idx: -1, timer: null, playing: false, follower: true };
    }
    const R = this.replay;
    R.lead = lead;
    let idx = R.full.length - 1;
    while (idx > 0 && R.full[idx].t + iv > T) idx--;
    if (idx === R.idx) return;
    if (R.idx < 0 || idx < R.idx) { c.setData(R.full.slice(0, idx + 1), iv); c.rightOffset = 12; c._clampView(); }
    else for (let k = R.idx + 1; k <= idx; k++) c.updateBar(R.full[k]);
    R.idx = idx;
    this.replayTfSources();
    this.alignCompares();
    this.setStatus('replay');
    this.renderReplayBar();
  }
  setReplaySync(on) {
    state.replaySync = on; save();
    if (on) this.leadReplays();
    else for (const s of slots) if (s.replay && s.replay.follower) s.exitReplay();
    this.renderReplayBar();
  }
  replayStep() {
    const R = this.replay;
    if (!R) return;
    if (R.follower) { if (R.lead && R.lead.replay) R.lead.replayStep(); return; } // the leading chart moves the clock
    if (R.idx >= R.full.length - 1) { this.pauseReplay(); toast('The replay reached the latest candle. Exit the replay to go back to live data.', 'info', 5000); return; }
    R.idx++;
    this.chart.updateBar(R.full[R.idx]);
    paperReplayBar(this);
    this.replayTfSources();
    this.alignCompares();
    this.renderReplayBar();
    testerRefreshSoon(this);
    if (R.leader && state.replaySync) { const T = this.replayClock(); for (const s of slots) if (s !== this && s.replay && s.replay.follower) s.followReplay(T, this); }
  }
  playReplay() {
    const R = this.replay;
    if (!R) return;
    if (R.follower) { if (R.lead && R.lead.replay) R.lead.playReplay(); return; }
    if (R.playing) { this.pauseReplay(); return; }
    R.playing = true;
    const go = () => {
      if (this.replay !== R || !R.playing) return;
      this.replayStep();
      if (R.playing) R.timer = setTimeout(go, 1000 / (state.replaySpeed || 2));
    };
    R.timer = setTimeout(go, 1000 / (state.replaySpeed || 2));
    this.renderReplayBar();
  }
  pauseReplay() {
    const R = this.replay;
    if (!R) return;
    R.playing = false;
    clearTimeout(R.timer);
    this.renderReplayBar();
  }
  exitReplay(reload = true) {
    const R = this.replay;
    this.chart.cancelPick();
    if (!R) return;
    clearTimeout(R.timer);
    if (R.paper) replayResults(this, R.paper, R.full[R.idx].c);
    this.replay = null;
    if (R.leader) for (const s of slots) if (s !== this && s.replay && s.replay.follower) s.exitReplay(reload);
    paperRefresh();
    if (this.replayBar) { this.replayBar.remove(); this.replayBar = null; }
    if (reload) this.load(this.symbol, this.tf);
    if (this === active) updateHeader();
  }
  // indicators on another timeframe: only candles up to the replay, with the current one built from the chart
  replayTfSources() {
    const c = this.chart, raw = c.raw;
    if (!this.replay || !raw.length) return;
    const end = raw[raw.length - 1].t + c.rawInterval;
    for (const f of this.tfFeeds.values()) {
      if (!f.bars.length) continue;
      const arr = f.bars.filter((b) => b.t < end), tl = arr[arr.length - 1];
      if (tl && MD.TF[f.tf] > c.rawInterval) {
        const parts = raw.filter((b) => b.t >= tl.t);
        if (parts.length) arr[arr.length - 1] = { ...MD.resample(parts, f.tf)[0], t: tl.t };
      }
      c.setTfSource(f.tf, arr);
    }
  }
  renderReplayBar() {
    const R = this.replay;
    if (!R) return;
    if (R.follower) {
      // a chart following another one's replay: only a label and a way out
      if (!this.replayBar || !this.replayBar.classList.contains('follow')) {
        if (this.replayBar) this.replayBar.remove();
        const x = h('button', { class: 'rp-btn rp-exit', title: 'Stop following the replay on this chart', onclick: () => this.exitReplay() });
        x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
        this.replayBar = h('div', { class: 'replay-bar follow', role: 'toolbar', 'aria-label': 'Bar Replay' }, h('span', { class: 'rp-tag' }, 'REPLAY'), h('span', { class: 'rp-time' }), x);
        this.el.appendChild(this.replayBar);
      }
      const b = R.full[Math.max(0, R.idx)];
      this.replayBar.querySelector('.rp-time').textContent = `following chart ${slots.indexOf(R.lead) + 1} · ${b ? this.chart.fmtTimeFull(b.t) : ''}`;
      return;
    }
    if (this.replayBar && this.replayBar.classList.contains('follow')) { this.replayBar.remove(); this.replayBar = null; }
    if (!this.replayBar) {
      const btn = (cls, title, svgPath, fn) => { const b = h('button', { class: 'rp-btn ' + cls, title, onclick: fn }); b.innerHTML = `<svg viewBox="0 0 24 24">${svgPath}</svg>`; return b; };
      const speed = h('select', { class: 'rp-speed', title: 'Speed (candles per second)' }, [0.5, 1, 2, 5, 10, 30].map((v) => h('option', { value: v }, v + '×')));
      speed.value = String(state.replaySpeed || 2);
      speed.addEventListener('change', () => { state.replaySpeed = +speed.value; save(); speed.blur(); });
      this.replayBar = h('div', { class: 'replay-bar', role: 'toolbar', 'aria-label': 'Bar Replay' },
        h('span', { class: 'rp-tag' }, 'REPLAY'),
        btn('rp-pick', 'Pick a new start candle', '<path d="M5 4v16M19 5l-9 7 9 7z"/>', () => this.startReplayPick()),
        btn('rp-play', 'Play / pause', '', () => this.playReplay()),
        btn('rp-step', 'Next candle (Shift+→)', '<path d="M5 5l9 7-9 7zM17 4v16"/>', () => { this.pauseReplay(); this.replayStep(); }),
        speed,
        h('button', { class: 'rp-btn rp-sync', title: 'Replay all charts in the layout on this chart\'s clock', onclick: () => this.setReplaySync(!state.replaySync) }, 'All charts'),
        h('span', { class: 'rp-time' }),
        btn('rp-exit', 'Exit the replay and go back to live data', '<path d="M6 6l12 12M18 6L6 18"/>', () => this.exitReplay()));
      this.el.appendChild(this.replayBar);
    }
    const bar = R.full[R.idx];
    this.replayBar.querySelector('.rp-play').innerHTML = `<svg viewBox="0 0 24 24">${R.playing ? '<path d="M7 5v14M17 5v14"/>' : '<path d="M7 4l12 8-12 8z"/>'}</svg>`;
    this.replayBar.querySelector('.rp-time').textContent = `${this.chart.fmtTimeFull(bar.t)} · ${R.full.length - 1 - R.idx} candles left`;
    const sync = this.replayBar.querySelector('.rp-sync');
    sync.hidden = slots.length < 2;
    sync.classList.toggle('on', !!state.replaySync);
  }

  // ---- perpetual futures: funding rate, mark price and open interest under the title, every 15 s
  startInfo() {
    this.stopInfo();
    const ex = exOf(this.symbol);
    if (!ex || !ex.futures || this.mode !== 'live') return;
    const sym = this.symbol, c = this.chart;
    const tick = async () => {
      let t = null;
      try { t = await MD.ticker(sym); } catch (e) { /* keep the last line */ }
      if (this.symbol !== sym || !this.infoTimer) return;
      if (t) c.setInfo(futuresInfo(t, c));
      this.infoTimer = setTimeout(tick, 15000);
    };
    this.infoTimer = setTimeout(tick, 0);
  }
  stopInfo() {
    clearTimeout(this.infoTimer);
    this.infoTimer = null;
    this.chart.setInfo('');
  }

  // ---- trades for the footprint chart type, order books for the liquidity heatmap (recorded live)
  syncFlowRec() {
    const c = this.chart, live = this.mode === 'live' && !PREVIEW && !this.replay, sym = this.symbol, tf = this.tf;
    const wantFp = live && this.cfg.chartType === 'footprint' && !!MD.flowFor(sym);
    const fpKey = wantFp ? sym + '|' + tf : null;
    if (this.fpKey !== fpKey) {
      if (this.fpStop) this.fpStop();
      this.fpStop = null; this.fpKey = fpKey;
      c.setFootprint(null);
      if (fpKey) {
        const last = c.raw.length ? c.raw[c.raw.length - 1].c : 1;
        this.fpStop = FR.footprint(sym, tf, last, (D) => { if (this.fpKey === fpKey) { c.setFootprint(D); } });
      }
    }
    const wantBook = live && c.indicators.some((i) => i.def.live === 'book') && !!MD.flowFor(sym);
    const bookKey = wantBook ? sym : null;
    if (this.bookKey !== bookKey) {
      if (this.bookStop) this.bookStop();
      this.bookStop = null; this.bookKey = bookKey;
      c.bookHeat = null; c.invalidate();
      if (bookKey) this.bookStop = FR.bookHeat(sym, (R) => { if (this.bookKey === bookKey) { c.bookHeat = R; c.invalidate(); } });
    }
  }
  stopFlowRec() {
    if (this.fpStop) this.fpStop();
    if (this.bookStop) this.bookStop();
    this.fpStop = this.bookStop = null;
    this.fpKey = this.bookKey = null;
  }

  // replace all indicators (undo, templates)
  setIndicators(list) {
    const c = this.chart;
    for (const i of [...c.indicators]) c.removeIndicator(i.id);
    for (const s of list || []) {
      const def = resolveDef(s.type);
      if (def) c.addIndicator(def, s.params || {}, { colors: s.colors, visible: s.visible, weight: s.weight, tf: s.tf, styles: s.styles });
    }
    this.persistIndicators();
  }

  // ---- indicators set to another timeframe (a daily SMA on a 4H chart…): that timeframe's candles
  stopTfFeeds() {
    for (const f of this.tfFeeds.values()) { f.dead = true; clearTimeout(f.retry); if (f.stop) f.stop(); }
    this.tfFeeds.clear();
  }
  syncTfFeeds() {
    const want = new Set(this.chart.neededTfs());
    for (const [tf, f] of this.tfFeeds) if (!want.has(tf)) { f.dead = true; clearTimeout(f.retry); if (f.stop) f.stop(); this.tfFeeds.delete(tf); }
    for (const tf of want) if (!this.tfFeeds.has(tf)) this.startTfFeed(tf);
  }
  setIndicatorTf(id, tf) {
    this.chart.setIndicatorTf(id, tf);
    this.syncTfFeeds();
  }
  async startTfFeed(tf) {
    const c = this.chart, sym = this.symbol;
    const f = { tf, bars: [], stop: null, dead: false, noMore: false, local: this.mode !== 'live', retry: null };
    this.tfFeeds.set(tf, f);
    const alive = () => !f.dead && this.tfFeeds.get(tf) === f;
    if (f.local) {
      // simulated or imported data: only longer timeframes, built from the chart's own candles
      if (MD.TF[tf] <= c.interval) c.setTfSource(tf, null, `${tfName(tf)} needs live data (this chart's data is ${this.mode === 'csv' ? 'imported' : 'simulated'})`);
      else { f.bars = MD.resample(c.raw, tf); c.setTfSource(tf, f.bars); }
      return;
    }
    if (!MD.supportsTf(sym, tf)) { c.setTfSource(tf, null, `${tfName(tf)} isn't available for ${bare(sym)}`); return; }
    c.setTfSource(tf, null); // loading
    try {
      f.bars = await MD.history(sym, tf, { limit: 1000 });
    } catch (e) {
      if (!alive()) return;
      c.setTfSource(tf, null, e.fatal || e.budget || e.needsKey ? e.message : `couldn't load ${tfName(tf)} candles; retrying`);
      if (!e.fatal) f.retry = setTimeout(() => { if (alive()) { this.tfFeeds.delete(tf); this.syncTfFeeds(); } }, 30000);
      return;
    }
    if (!alive()) return;
    if (this.replay) this.replayTfSources(); else c.setTfSource(tf, f.bars);
    await this.fillTfHistory(f);
    if (!alive()) return;
    f.stop = MD.stream(sym, tf, (b) => {
      if (!alive()) return;
      const n = f.bars.length;
      if (n && f.bars[n - 1].t === b.t) f.bars[n - 1] = b;
      else if (!n || b.t > f.bars[n - 1].t) f.bars.push(b);
      else { const i = f.bars.findIndex((x) => x.t === b.t); if (i < 0) return; f.bars[i] = b; }
      if (!this.replay) c.setTfSource(tf, f.bars);
    });
  }
  // older candles until they reach well before the chart's first bar (so a 200-day average is ready there)
  async fillTfHistory(f) {
    if (f.local || f.filling) return;
    f.filling = true;
    const stock = isStock(this.symbol);
    try {
      for (let k = 0; k < (stock ? 1 : 12) && !f.noMore && !f.dead && f.bars.length; k++) {
        const main = this.chart.raw;
        if (!main.length || f.bars[0].t <= main[0].t - 300 * MD.TF[f.tf]) break;
        let older;
        try { older = await MD.history(this.symbol, f.tf, { limit: stock ? 5000 : 1000, endTime: f.bars[0].t - 1 }); } catch (e) { break; }
        if (f.dead) return;
        const add = older.filter((b) => b.t < f.bars[0].t);
        if (!add.length) { f.noMore = true; break; }
        f.bars = add.concat(f.bars);
        if (this.replay) this.replayTfSources(); else this.chart.setTfSource(f.tf, f.bars);
      }
    } finally { f.filling = false; }
  }
  refreshLocalTfs() {
    for (const f of this.tfFeeds.values()) if (f.local && f.bars.length) { f.bars = MD.resample(this.chart.raw, f.tf); this.chart.setTfSource(f.tf, f.bars); }
  }

  title() {
    const sym = this.symbol;
    const tfLabel = sym.startsWith('CSV:') ? '' : ' · ' + tfName(this.tf);
    const meta = isStock(sym) && MD.stockMeta(sym);
    const src = isDemo(sym) ? ' · SIMULATED' : this.mode === 'demo' ? ' · DEMO DATA' : sym.startsWith('CSV:') ? ' · CSV'
      : isStock(sym) ? ' · ' + (MD.isForex(sym) ? 'FOREX' : (meta && meta.exchange) || 'STOCKS') : MD.isBStock(sym) ? ' · BINANCE bSTOCK'
      : isCap(sym) ? (/\.D$/.test(sym) ? ' · DOMINANCE, %' : ' · CRYPTO MARKET CAP')
      : isIB(sym) ? ' · IBKR ' + MD.ibParse(sym).secType.replace('STK', 'STOCK').replace('CASH', 'FOREX').replace('FUT', 'FUTURE').replace('IND', 'INDEX').replace('CMDTY', 'COMMODITY')
      : exOf(sym) ? ' · ' + exOf(sym).name.toUpperCase() : ' · BINANCE';
    return bare(sym) + tfLabel + src;
  }

  async load(sym, tf = this.tf) {
    if (this.replay) this.exitReplay(false);
    const gen = ++this.gen, c = this.chart;
    if (!MD.ensureTf(tf)) tf = '1h';
    if (!MD.supportsTf(sym, tf)) {
      const near = MD.nearestTf(sym, tf);
      toast(`${tfName(tf)} isn't available for ${isIB(sym) ? 'IBKR symbols' : 'stocks and forex'}, showing ${tfName(near)}.`, 'info', 3500);
      tf = near;
    }
    if (this.stop) this.stop();
    this.stop = null;
    c.live = false;
    this.stopCompares();
    this.stopTfFeeds();
    c.clearTfSources();
    this.stopInfo();
    this.stopFlowRec();
    this.cfg.symbol = sym;
    this.cfg.tf = tf;
    c.tfKey = tf;
    // a symbol can't be compared with itself
    if ((this.cfg.compares || []).some((x) => x.symbol === sym)) this.cfg.compares = this.cfg.compares.filter((x) => x.symbol !== sym);
    save();
    if (this === active) updateHeader();
    this.setStatus('loading');
    c.message = isCap(sym) ? `Loading ${bare(sym)}: adding up the top 125 coins…` : `Loading ${bare(sym)}…`;
    c.setData([], MD.TF[tf] || 3600e3);
    this.noMore = false;
    c.select(null);
    c.drawings = state.drawings[sym] || [];
    refreshAlerts();

    let bars, interval = MD.TF[tf];
    if (sym.startsWith('CSV:')) {
      const ds = csvData[sym];
      if (!ds) return this.load('BTCUSDT', '1h');
      bars = ds.bars; interval = ds.interval; this.mode = 'csv'; this.noMore = true;
    } else if (isDemo(sym)) {
      bars = MD.demoBars(tf, 1500, sym); this.mode = 'demo'; this.noMore = true;
    } else if (exOf(sym)) {
      const ex = exOf(sym);
      try {
        bars = await MD.history(sym, tf, { limit: 1000 });
        if (!bars.length) throw Object.assign(new Error(`No ${tfName(tf)} data for ${bare(sym)} on ${ex.name}`), { fatal: true });
        this.mode = 'live';
        // Kraken has no older candles to scroll back to
        if (ex.historyNote && !state.exNotes[ex.id]) { state.exNotes[ex.id] = 1; save(); toast(ex.historyNote, 'info', 6000); }
      } catch (e) {
        if (gen !== this.gen) return;
        c.title = this.title();
        c.message = ex === IB_EX || ex === CAP_EX ? `${bare(sym)}: ${e.message}` : e.fatal ? e.message : `${bare(sym)}: could not reach ${ex.name}. Check your connection.`;
        this.setStatus('error');
        c.setData([], MD.TF[tf]);
        c.invalidate();
        return;
      }
    } else if (isStock(sym)) {
      try {
        bars = await MD.history(sym, tf, { limit: 1000 });
        if (!bars.length) throw Object.assign(new Error(`No data for ${bare(sym)}`), { fatal: true });
        this.mode = 'live';
      } catch (e) {
        if (gen !== this.gen) return;
        // no silent fallback to fake data for stocks: say what's wrong
        c.title = this.title();
        if (e.needsKey) { c.message = `${bare(sym)}: stock and forex data need a free Twelve Data API key. Click "Needs API key" at the top right.`; this.setStatus('needskey'); if (this === active) openStockSettings(); }
        else if (e.budget) { c.message = e.message; this.setStatus('limit'); }
        else { c.message = `${bare(sym)}: ${e.fatal ? e.message : 'could not reach Twelve Data. Check your connection.'}`; this.setStatus('error'); }
        c.setData([], MD.TF[tf]);
        c.invalidate();
        return;
      }
    } else {
      try {
        bars = await MD.history(sym, tf, { limit: 1000 });
        this.mode = 'live';
        if (!bars.length) throw Object.assign(new Error('No data'), { fatal: true });
      } catch (e) {
        if (gen !== this.gen) return;
        if (e.fatal) {
          toast(`Symbol "${sym}" not found on Binance`, 'error');
          if (sym !== 'BTCUSDT') return this.load('BTCUSDT', tf);
        }
        if (!demoWarned) { demoWarned = true; toast('Could not reach Binance, so charts are showing simulated demo data.', 'warn', 6000); }
        bars = MD.demoBars(tf); this.mode = 'demo'; this.noMore = true;
      }
    }
    if (gen !== this.gen) return;
    c.title = this.title();
    c.symbol = sym; // scripts read it (Pine's syminfo.ticker)
    c.watermark = `${bare(sym)}, ${sym.startsWith('CSV:') ? 'CSV' : tfName(tf)}`;
    c.countdown = !isStock(sym) && !isIB(sym) && !/M$/.test(tf); // stock bars don't close on the clock (sessions, closed markets)
    c.compact = isCap(sym) && !/\.D$/.test(sym); // trillions as 3.215T
    c.setData(bars, interval, { resetView: true, decimals: isCap(sym) && /\.D$/.test(sym) ? 2 : undefined });
    this.syncExt();
    refreshTradeLines();
    if (this === active) updateHeader();
    if (this.mode === 'live') {
      c.live = true;
      this.stop = MD.stream(sym, tf, (b) => this.onBar(b), (s, detail) => { if (gen === this.gen) this.setStatus(s, detail); });
    } else if (this.mode === 'demo') {
      c.live = true;
      this.stop = MD.demoStream(tf, () => c.raw[c.raw.length - 1], (b) => this.onBar(b));
      this.setStatus('demo');
    } else this.setStatus('static');
    const last = bars[bars.length - 1];
    if (last) { lastPx[sym] = last.c; if (this === active) updateDocTitle(); }
    this.startCompares();
    this.syncTfFeeds();
    this.startInfo();
    this.syncFlowRec();
    resetHistory(this);
    primeChartAlerts(this);
    if (MD.isBStock(sym) && !state.bstockNoteSeen) {
      state.bstockNoteSeen = true;
      save();
      const t = MD.bStockTicker(sym);
      toast(`${bare(sym)} is a Binance bStock: a token backed 1:1 by one ${t} share, with free live data. During US market hours it tracks ${t} closely (within about 0.1–0.5% in our check). It also trades at night and on weekends, when the stock market is closed, so those candles are Binance prices, not ${t}'s. Its volume is only Binance trading, and its history starts at its 2026 listing.`, 'info', 20000);
    }
    // join an existing time-synced layout
    if (state.sync.time && slots.length > 1) {
      const other = slots.find((s) => s !== this && s.chart.bars.length);
      if (other) c.setTimeView(other.chart.getTimeView());
    }
  }

  onBar(bar) {
    const c = this.chart, n = c.raw.length, shown = c.bars.length;
    c.updateBar(bar);
    if (c.bars.length !== shown) this.alignCompares();
    if (this.mode !== 'live') this.refreshLocalTfs();
    markerAlertsOnChartBar(this, c.raw.length !== n);
    checkAlerts(this.symbol, bar.c);
    if (this === active) updateDocTitle();
    testerRefreshSoon(this);
  }

  async loadOlder() {
    const c = this.chart;
    if (this.loadingOlder || this.noMore || this.mode !== 'live' || !c.raw.length || c.raw.length >= 30000) return;
    this.loadingOlder = true;
    const gen = this.gen;
    try {
      const limit = isStock(this.symbol) ? 5000 : 1000; // stocks: one request costs the same however many bars
      const older = await MD.history(this.symbol, this.tf, { limit, endTime: c.raw[0].t - 1 });
      if (gen !== this.gen) return;
      if (this.replay) {
        const add = older.filter((b) => b.t < this.replay.full[0].t);
        this.replay.full = add.concat(this.replay.full);
        this.replay.idx += add.length;
      }
      if (older.length < limit) this.noMore = true;
      if (older.length) {
        c.prependBars(older);
        this.alignCompares(); // bar indexes shifted
        for (const f of this.tfFeeds.values()) this.fillTfHistory(f);
        for (const st of this.cmps.values()) this.fillCompareHistory(st).then(() => this.alignCompare(st));
      }
    } catch (e) { /* try again on next scroll */ } finally { this.loadingOlder = false; }
  }

  // ---- comparison overlays
  async addCompare(sym) {
    if (!sym.startsWith('CSV:') && !isDemo(sym) && !isStock(sym) && !exOf(sym)) {
      let known = null;
      try { known = await MD.allSymbols(); } catch (e) { /* offline: let the data request decide */ }
      if (known && !known.includes(sym)) { toast(`Can't compare ${sym}: not found on Binance`, 'error', 6000); return; }
    }
    const list = this.cfg.compares || (this.cfg.compares = []);
    if (sym === this.symbol) { toast(`${bare(sym)} is already the main symbol of this chart`, 'warn'); return; }
    if (list.some((x) => x.symbol === sym)) { toast(`${bare(sym)} is already being compared`, 'warn'); return; }
    if (list.length >= MAX_COMPARES) { toast(`Up to ${MAX_COMPARES} comparisons per chart`, 'warn'); return; }
    const used = new Set(list.map((x) => x.color));
    const cc = { id: uid(), symbol: sym, color: CMP_COLORS.find((col) => !used.has(col)) || CMP_COLORS[0], visible: true };
    list.push(cc);
    save();
    this.startCompare(cc);
    if (this === active) updateHeader();
  }

  removeCompare(id) {
    const st = this.cmps.get(id);
    if (st && st.stop) st.stop();
    this.cmps.delete(id);
    this.cfg.compares = (this.cfg.compares || []).filter((x) => x.id !== id);
    this.chart.removeCompare(id);
    save();
    if (this === active) updateHeader();
  }

  stopCompares() {
    for (const st of this.cmps.values()) if (st.stop) st.stop();
    this.cmps.clear();
    this.chart.clearCompares();
  }

  startCompares() {
    for (const cc of this.cfg.compares || []) this.startCompare(cc);
  }

  // timeframe for comparison data: the chart's own, or for imported CSV the closest Binance timeframe
  compareTf(sym) {
    let tf = this.tf;
    if (this.symbol.startsWith('CSV:')) {
      const iv = this.chart.interval;
      tf = Object.keys(MD.TF).reduce((best, k) => (Math.abs(Math.log(MD.TF[k] / iv)) < Math.abs(Math.log(MD.TF[best] / iv)) ? k : best), '1d');
    }
    return MD.nearestTf(sym, tf); // stocks don't have every timeframe
  }

  async startCompare(cc) {
    const prev = this.cmps.get(cc.id);
    if (prev && prev.stop) prev.stop();
    const tf = this.compareTf(cc.symbol);
    const st = { c: cc, tf, bars: [], interval: MD.TF[tf] || 3600e3, stop: null, noMore: false };
    this.cmps.set(cc.id, st);
    if (prev) this.chart.updateCompare(cc.id, { values: [] });
    else this.chart.addCompare({ id: cc.id, symbol: symLabel(cc.symbol), color: cc.color, visible: cc.visible !== false, values: [] });
    const alive = () => this.cmps.get(cc.id) === st;
    const sym = cc.symbol;
    try {
      if (sym.startsWith('CSV:')) {
        const ds = csvData[sym];
        if (!ds) throw Object.assign(new Error('That CSV file is no longer loaded'), { fatal: true });
        st.bars = ds.bars; st.interval = ds.interval; st.noMore = true;
      } else if (isDemo(sym)) {
        st.bars = MD.demoBars(tf, 1500, sym); st.noMore = true;
        st.stop = MD.demoStream(tf, () => st.bars[st.bars.length - 1], (b) => this.onCompareBar(st, b));
      } else {
        st.bars = await MD.history(sym, tf, { limit: 1000 });
        if (!st.bars.length) throw Object.assign(new Error('No data'), { fatal: true });
        if (!alive()) return;
        await this.fillCompareHistory(st);
        if (!alive()) return;
        st.stop = MD.stream(sym, tf, (b) => this.onCompareBar(st, b));
      }
    } catch (e) {
      if (!alive()) return;
      const why = sym.startsWith('CSV:') || exOf(sym) ? (e.fatal ? e.message : `could not reach ${exOf(sym) ? exOf(sym).name : 'it'}`) : e.needsKey ? 'stocks and forex need a free Twelve Data API key' : e.budget ? e.message
        : isStock(sym) ? (e.fatal ? e.message : 'could not reach Twelve Data') : e.fatal ? 'not found on Binance' : 'could not reach Binance';
      toast(`Can't compare ${bare(sym)}: ${why}`, 'error', 6000);
      this.removeCompare(cc.id);
      return;
    }
    this.alignCompare(st);
  }

  // fetch older comparison bars until they cover the chart's first bar
  async fillCompareHistory(st) {
    const main = this.chart.raw;
    const stock = isStock(st.c.symbol), limit = stock ? 5000 : 1000;
    for (let k = 0; k < (stock ? 3 : 30) && !st.noMore && st.bars.length && main.length && st.bars[0].t > main[0].t; k++) {
      try {
        const older = await MD.history(st.c.symbol, st.tf, { limit, endTime: st.bars[0].t - 1 });
        if (this.cmps.get(st.c.id) !== st) return;
        if (older.length < limit) st.noMore = true;
        if (!older.length) break;
        st.bars = older.concat(st.bars);
      } catch (e) { return; }
    }
  }

  onCompareBar(st, b) {
    if (this.cmps.get(st.c.id) !== st) return;
    const n = st.bars.length;
    if (n && st.bars[n - 1].t === b.t) st.bars[n - 1] = b;
    else if (!n || b.t > st.bars[n - 1].t) st.bars.push(b);
    else return;
    this.alignCompare(st);
  }

  alignCompare(st) {
    if (this.cmps.get(st.c.id) !== st) return;
    this.chart.updateCompare(st.c.id, { values: alignCloses(this.chart.bars, st.bars, st.interval) });
  }

  alignCompares() { for (const st of this.cmps.values()) this.alignCompare(st); }

  showDrawBar(d) {
    const bar = this.drawBar, c = this.chart;
    if (!d) { bar.classList.add('hidden'); return; }
    bar.innerHTML = '';
    const changed = () => { c.invalidate(); c.onDrawingsChange(); };
    const color = h('input', { type: 'color', title: 'Color', value: toHex(d.color || c.theme.drawing) });
    color.addEventListener('input', () => { d.color = color.value; changed(); });
    const widths = [...new Set([1, 1.5, 2, 3, 4, d.width || 1.5])].sort((a, b) => a - b);
    const width = h('select', { title: 'Line width' }, widths.map((w) => h('option', { value: w, selected: (d.width || 1.5) === w }, w + 'px')));
    width.addEventListener('change', () => { d.width = +width.value; changed(); });
    const dash = h('button', { class: 'db-btn' + (d.dash ? ' active' : ''), title: 'Dashed' }, '- -');
    dash.addEventListener('click', () => { d.dash = !d.dash; dash.classList.toggle('active', d.dash); changed(); });
    const lock = h('button', { class: 'db-btn' + (d.locked ? ' active' : ''), title: 'Lock position' }, d.locked ? 'Locked' : 'Lock');
    lock.addEventListener('click', () => { d.locked = !d.locked; lock.classList.toggle('active', d.locked); lock.textContent = d.locked ? 'Locked' : 'Lock'; changed(); });
    const kids = [color, width, dash, lock];
    if (FIB_TOOLS[d.type]) kids.push(h('button', { class: 'db-btn', title: 'Fibonacci levels', onclick: () => openFibLevels(this, d) }, 'Levels'));
    kids.push(h('button', { class: 'db-btn' + (d.vis && d.vis.length ? ' active' : ''), title: 'Show this drawing only on some timeframes', onclick: () => openVisibility(this, d) }, 'Visibility'));
    if (LINE_ALERT[d.type]) kids.push(h('button', { class: 'db-btn', title: d.type === 'long' || d.type === 'short' ? 'Alert when the price reaches the target or the stop' : d.type === 'fib' ? 'Alert when the price crosses a Fibonacci level' : 'Alert when the price crosses this line', onclick: () => openLineAlertDialog(this, d) }, 'Alert'));
    if (d.type === 'rect') kids.push(h('button', { class: 'db-btn', title: 'Alert when the price enters or leaves this zone', onclick: () => openRectAlertDialog(this, d) }, 'Alert'));
    if (['hline', 'hray', 'crossline'].includes(d.type)) kids.push(h('button', { class: 'db-btn', title: 'Create a price alert at this line', onclick: () => addAlert(this.symbol, d.pts[0].p) }, 'Alert'));
    if (d.type === 'arrowup' || d.type === 'arrowdown') kids.push(h('button', { class: 'db-btn', onclick: async () => { const t = await askText('Label', d.text || '', 'Optional text'); if (t !== null && t !== undefined) { d.text = t; changed(); } } }, d.text ? 'Edit text' : 'Add text'));
    const tl = DR.TOOLS[d.type] || {};
    if (tl.ask || tl.askText) kids.push(h('button', { class: 'db-btn', title: 'Double-click the drawing does the same', onclick: () => c.editDrawing(d).then(() => this.showDrawBar(c.selected)) }, d.type === 'image' ? 'Replace image' : d.type === 'post' ? 'Edit link' : d.type === 'table' ? 'Edit table' : 'Edit'));
    if (d.type === 'post' && d.url) kids.push(h('button', { class: 'db-btn', title: d.url, onclick: () => { if (/^https?:\/\//i.test(d.url)) openLink(d.url); } }, 'Open'));
    if (d.type === 'glyph') {
      const sizes = [...new Set([20, 28, 36, 48, 64, 96, d.size || 36])].sort((a, b) => a - b);
      const sz = h('select', { title: 'Size' }, sizes.map((v) => h('option', { value: v, selected: (d.size || 36) === v }, v + 'px')));
      sz.addEventListener('change', () => { d.size = +sz.value; changed(); });
      kids.push(sz);
    }
    if (d.type === 'image' && d.iw) {
      const cur = Math.max(d.iw, d.ih), sizes = [...new Set([120, 180, 240, 320, 480, 640, cur])].sort((a, b) => a - b);
      const sz = h('select', { title: 'Size' }, sizes.map((v) => h('option', { value: v, selected: cur === v }, v + 'px')));
      sz.addEventListener('change', () => { const k = +sz.value / Math.max(d.iw, d.ih); d.iw = Math.round(d.iw * k); d.ih = Math.round(d.ih * k); changed(); });
      kids.push(sz);
    }
    const del = h('button', { class: 'db-btn danger', title: 'Delete (Del)', onclick: () => c.deleteSelected() });
    del.innerHTML = svg('trash');
    kids.push(del);
    bar.append(...kids);
    bar.classList.remove('hidden');
  }
}
let demoWarned = false;
let renderErrShown = false; // (one message per session)

// ---- drawing visibility per timeframe family, and Fibonacci level sets
const TF_GROUPS = [['m', 'Minutes'], ['h', 'Hours'], ['d', 'Days'], ['w', 'Weeks'], ['M', 'Months']];
function openVisibility(slot, d) {
  const hidden = new Set(d.vis || []);
  const boxes = TF_GROUPS.map(([k, label]) => {
    const cb = h('input', { type: 'checkbox', checked: !hidden.has(k) });
    return [k, cb, h('label', { class: 'check-row' }, cb, h('span', {}, label))];
  });
  const cur = slot.chart.tfGroup();
  const only = h('button', { class: 'btn ghost', onclick: () => { for (const [k, cb] of boxes) cb.checked = k === cur; } }, `Only ${TF_GROUPS.find(([k]) => k === cur)[1].toLowerCase()} (this chart)`);
  const m = openModal('Visibility', h('div', { class: 'form' }, h('p', { class: 'muted' }, 'Show this drawing on charts with these timeframes:'), ...boxes.map((b) => b[2]), h('div', {}, only)), {
    footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => {
      const vis = boxes.filter(([, cb]) => !cb.checked).map(([k]) => k);
      if (vis.length === TF_GROUPS.length) { toast('Pick at least one timeframe', 'warn', 2000); return; }
      if (vis.length) d.vis = vis; else delete d.vis;
      m.close();
      if (!slot.chart.shown(d)) { slot.chart.select(null); toast('Hidden on this timeframe; it shows again on the others.', 'info', 3000); }
      slot.chart.invalidate();
      slot.chart.onDrawingsChange();
      slot.showDrawBar(slot.chart.selected);
    } }, 'Save')] });
}
const FIB_TOOLS = { fib: 'retracement', fibext: 'trendext', fibchannel: null };
function openFibLevels(slot, d) {
  const SETS = DR.FIB_SETS, dflt = FIB_TOOLS[d.type] ? SETS[FIB_TOOLS[d.type]].levels : [0, 0.382, 0.618, 1, 1.618, 2.618];
  const cur = d.levels && d.levels.length ? d.levels : dflt;
  const text = h('input', { value: cur.join(', '), spellcheck: 'false' });
  const preset = h('select', {}, h('option', { value: '' }, 'Pick a set…'), Object.entries(SETS).map(([k, v]) => h('option', { value: k }, v.name)));
  preset.addEventListener('change', () => { if (preset.value) text.value = SETS[preset.value].levels.join(', '); });
  const extend = h('input', { type: 'checkbox', checked: !!d.extend }), fill = h('input', { type: 'checkbox', checked: d.fill !== false });
  const err = h('p', { class: 'pt-err' });
  const rows = [h('label', {}, h('span', {}, 'Level set'), preset), h('label', {}, h('span', {}, 'Levels'), text), h('small', { class: 'muted' }, 'Comma-separated ratios, e.g. 0, 0.5, 0.618, 0.705, 0.79, 1 (1.272 and above are extensions)')];
  if (d.type !== 'fibchannel') rows.push(h('label', { class: 'check-row' }, extend, h('span', {}, 'Extend lines to the right')), h('label', { class: 'check-row' }, fill, h('span', {}, 'Shade between levels')));
  const m = openModal('Fibonacci levels', h('div', { class: 'form' }, ...rows, err), {
    footer: [h('button', { class: 'btn ghost', onclick: () => { text.value = dflt.join(', '); } }, 'Defaults'), h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => {
      const lv = [...new Set(text.value.split(/[,;\s]+/).filter(Boolean).map(Number))];
      if (!lv.length || lv.some((v) => !isFinite(v) || v < -5 || v > 10)) { err.textContent = 'Enter numbers between −5 and 10, separated by commas.'; return; }
      if (lv.length > 24) { err.textContent = 'At most 24 levels.'; return; }
      lv.sort((a, b) => a - b);
      if (lv.join() === dflt.join()) delete d.levels; else d.levels = lv;
      if (d.type !== 'fibchannel') { if (extend.checked) d.extend = true; else delete d.extend; if (fill.checked) delete d.fill; else d.fill = false; }
      m.close();
      slot.chart.invalidate();
      slot.chart.onDrawingsChange();
    } }, 'Save')] });
}

// ---- keyboard shortcuts (?)
function openShortcuts() {
  const rows = [
    ['Chart', [['Symbol search', 'start typing a ticker'], ['Timeframe', 'type a number, e.g. 4 then H'], ['Indicators', '/'], ['Reset view', 'Alt+R or double-click the time axis'], ['Undo / redo', 'Ctrl+Z / Ctrl+Y'], ['Focus chart N', 'Alt+1 … Alt+9'], ['Flag / unflag the chart\'s symbol', 'Alt+Enter'], ['Copy chart image (to paste in a chat)', 'Alt+S'], ['Save chart image', 'Alt+Shift+S'], ['This list', '?']]],
    ['Drawing', [['Trend line', 'Alt+T'], ['Horizontal line / ray', 'Alt+H / Alt+J'], ['Vertical line / cross line', 'Alt+V / Alt+C'], ['Fib retracement', 'Alt+F'], ['Rectangle', 'Alt+Shift+R'], ['Keep a line horizontal, vertical or 45°', 'hold Shift while drawing'], ['Measure', 'Shift + click, or Alt+M'], ['Finish a path', 'double-click or Enter'], ['Delete selected', 'Del'], ['Cancel', 'Esc']]],
    ['Alerts and trading', [['New alert', 'Alt+A'], ['Alert or order at a price', 'right-click the chart'], ['Move an alert, order, stop or target', 'drag its line'], ['Bar Replay: next candle', 'Shift+→']]],
  ];
  const body = h('div', { class: 'shortcuts' }, rows.map(([title, list]) => h('div', { class: 'sc-sec' }, h('div', { class: 'menu-label' }, title),
    h('table', {}, list.map(([what, keys]) => h('tr', {}, h('td', {}, what), h('td', { class: 'sc-keys' }, keys)))))));
  openModal('Keyboard shortcuts', body, { wide: true });
}

// ---- layout files: the charts, their drawings and the scripts they use, to back up or move to another computer
// the layout on screen with its drawings and scripts (for a file or a shared link)
function layoutData() {
  const n = LAYOUTS[state.layout].cells.length, charts = clone(state.charts.slice(0, n));
  const syms = [...new Set(charts.flatMap((c) => [c.symbol, ...(c.compares || []).map((x) => x.symbol)]))];
  const ids = new Set(charts.flatMap((c) => (c.indicators || []).filter((i) => i.type.startsWith('script:')).map((i) => i.type.slice(7))));
  const file = {
    candela: 'layout', version: 1, exported: new Date().toISOString(), layout: state.layout, charts, sync: clone(state.sync),
    sizes: state.layoutSizes ? clone(state.layoutSizes[state.layout] || null) : null,
    drawings: Object.fromEntries(syms.filter((x) => (state.drawings[x] || []).length).map((x) => [x, clone(state.drawings[x])])),
    scripts: state.scripts.filter((x) => ids.has(x.id)).map(clone),
  };
  return file;
}
function exportLayoutFile() {
  const file = layoutData(), charts = file.charts;
  const a = document.createElement('a');
  a.download = `candela-layout_${charts.map((c) => bare(c.symbol)).slice(0, 3).join('-')}_${new Date().toISOString().slice(0, 10)}.json`.replace(/[^\w.-]+/g, '_');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Layout file saved', 'info', 2000);
}
function importLayoutFile() {
  const inp = h('input', { type: 'file', accept: '.json,application/json' });
  inp.addEventListener('change', async () => {
    const f = inp.files[0];
    if (!f) return;
    let L;
    try { L = JSON.parse(await f.text()); } catch (e) { toast('That file isn\'t a Baizak Charts layout (not JSON).', 'warn'); return; }
    applyLayoutData(L, (f.name.replace(/\.json$/i, '') || 'Imported layout').slice(0, 60));
  });
  inp.click();
}
// a layout from a file or a shared link: scripts and drawings are added (never replacing yours), and the
// layout is saved under `name` and opened
function applyLayoutData(L, name) {
  {
    if (!L || L.candela !== 'layout' || !LAYOUTS[L.layout] || !Array.isArray(L.charts) || !L.charts.length) { toast('That file isn\'t a Baizak Charts layout.', 'warn'); return; }
    const cleanChart = (c) => c && typeof c.symbol === 'string' && typeof c.tf === 'string' && MD.ensureTf(c.tf);
    if (!L.charts.every(cleanChart)) { toast('The layout file is damaged (a chart has no symbol or timeframe).', 'warn'); return; }
    // scripts first, so their indicators load; a script with the same id is kept as it is here
    let addedScripts = 0;
    for (const sc of Array.isArray(L.scripts) ? L.scripts : []) {
      if (!sc || typeof sc.id !== 'string' || typeof sc.code !== 'string' || state.scripts.some((x) => x.id === sc.id)) continue;
      state.scripts.push({ id: sc.id, name: String(sc.name || 'Imported script').slice(0, 80), code: sc.code });
      compileSaved(sc);
      addedScripts++;
    }
    let replaced = 0;
    for (const [sym, list] of Object.entries(L.drawings || {})) {
      if (!Array.isArray(list)) continue;
      const mine = state.drawings[sym] || [], ids = new Set(mine.map((d) => d.id));
      const add = list.filter((d) => d && typeof d.type === 'string' && Array.isArray(d.pts) && !ids.has(d.id));
      if (add.length) { state.drawings[sym] = [...mine, ...add]; replaced += add.length; }
    }
    const entry = { name, layout: L.layout, charts: L.charts.slice(0, LAYOUTS[L.layout].cells.length), sync: L.sync || {}, sizes: L.sizes || null };
    const i = state.savedLayouts.findIndex((x) => x.name === name);
    if (i >= 0) state.savedLayouts[i] = entry; else state.savedLayouts.push(entry);
    save();
    openSavedLayout(entry);
    toast(`Imported "${name}" (also in Saved layouts)${replaced ? `, ${replaced} drawing${replaced === 1 ? '' : 's'}` : ''}${addedScripts ? `, ${addedScripts} script${addedScripts === 1 ? '' : 's'}` : ''}.`, 'info', 5000);
  }
}

// Drawings belong to a symbol, so every chart showing that symbol shows the same drawings.
function drawingsChanged(src) {
  state.drawings[src.symbol] = src.chart.drawings;
  updateLineAlerts(src.symbol, src.chart.drawings);
  for (const s of slots) {
    if (s !== src && s.symbol === src.symbol) { s.chart.drawings = src.chart.drawings; s.chart.invalidate(); }
  }
  save();
  recordHistory(src);
  renderObjTree();
}

// ---- undo / redo: drawings and indicators of each chart (Ctrl+Z, Ctrl+Y)
const hist = new WeakMap(); // slot -> { stack: [snapshot json], i }
let restoring = false;
const snapOf = (slot) => JSON.stringify({ sym: slot.symbol, drawings: slot.chart.drawings, indicators: slot.cfg.indicators || [] });
function resetHistory(slot) { hist.set(slot, { stack: [snapOf(slot)], i: 0 }); updateUndoButtons(); }
function recordHistory(slot) {
  if (restoring) return;
  const H = hist.get(slot);
  if (!H) { resetHistory(slot); return; }
  const snap = snapOf(slot);
  if (H.stack[H.i] === snap) return;
  H.stack.length = H.i + 1; // a new change drops what could be redone
  H.stack.push(snap);
  if (H.stack.length > 100) H.stack.shift();
  H.i = H.stack.length - 1;
  updateUndoButtons();
}
function undoRedo(dir) {
  const slot = active, H = hist.get(slot);
  if (!H) return;
  const j = H.i + dir;
  if (j < 0 || j >= H.stack.length) { toast(dir < 0 ? 'Nothing to undo' : 'Nothing to redo', 'info', 1500); return; }
  const snap = JSON.parse(H.stack[j]);
  if (snap.sym !== slot.symbol) return;
  H.i = j;
  restoring = true;
  try {
    const c = slot.chart;
    c.select(null);
    c.drawings = snap.drawings;
    drawingsChanged(slot);
    slot.setIndicators(snap.indicators);
  } finally { restoring = false; }
  c_invalidate(slot);
  updateUndoButtons();
}
const c_invalidate = (slot) => { slot.chart.invalidate(); renderObjTree(); };
function updateUndoButtons() {
  const H = active && hist.get(active);
  $('#undoBtn').disabled = !H || H.i <= 0;
  $('#redoBtn').disabled = !H || H.i >= H.stack.length - 1;
}

function setActive(slot) {
  if (active === slot) return;
  const prev = active;
  active = slot;
  state.active = slots.indexOf(slot);
  if (prev) {
    // carry an armed drawing tool over to the chart the user just clicked
    const tool = prev.chart.tool;
    prev.chart.cancelCreating();
    prev.chart.select(null);
    if (tool !== 'cursor') { prev.chart.setTool('cursor'); slot.chart.setTool(tool); }
  }
  for (const s of slots) s.el.classList.toggle('active', s === slot);
  updateHeader();
  renderStatus();
  updateDocTitle();
  save();
  if (state.tester.open) runTester();
  if (state.paper.open) renderTrading();
  updateUndoButtons();
  renderObjTree();
}

// Next symbol for a newly added chart: the next watchlist symbol not already on screen.
function nextSymbol() {
  if (state.sync.symbol && active) return active.symbol;
  if (PREVIEW) return slots.length ? 'DEMO' + (slots.length + 1) : 'DEMO';
  const shown = new Set(slots.map((s) => s.symbol));
  return wlSyms().find((s) => !shown.has(s)) || active?.symbol || 'BTCUSDT';
}

function applyLayout(key) {
  const L = LAYOUTS[key];
  state.layout = key;
  const grid = $('#charts');
  grid.dataset.layout = key;
  grid.classList.toggle('multi', L.cells.length > 1);
  const n = L.cells.length;
  // remove surplus charts (their settings stay in state.charts so they come back later)
  while (slots.length > n) slots.pop().destroy();
  while (slots.length < n) {
    const i = slots.length;
    let cfg = state.charts[i];
    if (!cfg) {
      const base = active ? active.cfg : state.charts[0];
      cfg = { ...clone(base), symbol: nextSymbol(), compares: [] }; // comparisons aren't copied to new charts
      if (state.sync.interval && active) cfg.tf = active.tf;
      state.charts[i] = cfg;
    } else if (cfg.symbol.startsWith('CSV:') && !csvData[cfg.symbol]) cfg.symbol = 'BTCUSDT';
    const slot = new Slot(cfg);
    slots.push(slot);
    if (typeof syncChartEvents === "function" && srv.connected) setTimeout(syncChartEvents, 0); // calendar flags (app-news.js)
    slot.load(cfg.symbol, cfg.tf);
  }
  slots.forEach((s, i) => {
    const [c, r, cs, rs] = L.cells[i];
    s.el.style.gridColumn = `${c + 1} / span ${cs}`;
    s.el.style.gridRow = `${r + 1} / span ${rs}`;
  });
  buildDividers();
  const want = slots[Math.min(state.active || 0, n - 1)];
  if (!slots.includes(active)) active = null;
  setActive(want);
  $('#layoutBtn').innerHTML = layoutIcon(key);
  for (const s of slots) s.chart.setSyncTime(null);
  save();
}
