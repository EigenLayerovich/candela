/* Baizak Charts — AI connector, the app's side (see mcp.js): answers an AI assistant's requests about
 * your watchlists, charts, indicators and drawings, passed on by the alert server, and the
 * "Connect an AI assistant" dialog with the setup for Claude Desktop, Claude Code and other apps.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. Nothing here can place trades. */
'use strict';

const AI_CID = Math.random().toString(36).slice(2, 12); // this window, so the server asks the one in use
// this window is the one in use: the assistant's requests come here
function aiHello() { if (srv.connected) srvApi('POST', '/api/mcp/hello', { cid: AI_CID }).catch(() => {}); }
window.addEventListener('focus', aiHello);

const AI_DRAW = { horizontal_line: 'hline', horizontal_ray: 'hray', vertical_line: 'vline', trend_line: 'trend', ray: 'ray', rectangle: 'rect', fibonacci: 'fib', arrow: 'arrow', text: 'text', note: 'note', callout: 'callout', price_note: 'pricenote', pin: 'pin', signpost: 'signpost', flag_mark: 'flagmark', price_label: 'pricelabel', table: 'table' };
const aiIso = (t) => new Date(t).toISOString().replace('.000Z', 'Z');
const aiR = (v) => (typeof v === 'number' && isFinite(v) ? +v.toPrecision(8) : null);
function aiSlot(n) {
  if (n === undefined || n === null) return active;
  const s = slots[Math.round(+n) - 1];
  if (!s) throw new Error(`There is no chart ${n}: the layout has ${slots.length} chart${slots.length === 1 ? '' : 's'}`);
  return s;
}
function aiList(name) {
  if (!name) return state.watchlists[state.wlIndex];
  const w = state.watchlists.find((x) => x.name.toLowerCase() === String(name).toLowerCase());
  if (!w) throw new Error(`No watchlist called "${name}". Your lists: ${state.watchlists.map((x) => x.name).join(', ')}`);
  return w;
}
const aiSym = (s) => { const v = String(s || '').trim(); if (!v || v.length > 60 || /^###/.test(v)) throw new Error('Give a symbol'); return /^[a-z0-9]+$/i.test(v) ? v.toUpperCase() : v; };
function aiTime(t, chart) {
  if (t === undefined || t === null || t === '') return chart.bars.length ? chart.bars[chart.bars.length - 1].t : Date.now();
  if (typeof t === 'number') return t < 1e12 ? t * 1000 : t;
  const v = Date.parse(t);
  if (isNaN(v)) throw new Error(`"${t}" isn't a date or time`);
  return v;
}
function aiWatchRefresh() {
  save();
  renderWatchlist();
  if (typeof startTickers === 'function') startTickers();
}
function aiIndicatorValues(c, ind) {
  const out = ind.out || {}, n = c.bars.length, v = {};
  for (const p of ind.def.plots || []) {
    if (p.style === 'mark' || !out[p.key]) continue;
    let k = n - 1;
    while (k >= 0 && !isFinite(out[p.key][k])) k--;
    if (k >= 0) v[p.name || p.key] = aiR(out[p.key][k]);
  }
  return v;
}
function aiFindDef(q) {
  const s = String(q || '').toLowerCase().trim();
  const D = IND.DEFS;
  const def = D.find((d) => d.id.toLowerCase() === s) || D.find((d) => d.name.toLowerCase() === s) || D.find((d) => (d.short || '').toLowerCase() === s) || D.find((d) => d.name.toLowerCase().includes(s));
  if (def) return def;
  const sc = state.scripts.find((x) => (x.name || '').toLowerCase() === s) || state.scripts.find((x) => (x.name || '').toLowerCase().includes(s));
  if (sc) { const d = scriptDefs.get(sc.id) || compileSaved(sc); if (d) return d; throw new Error(`The script "${sc.name}" has an error; open it in the script editor`); }
  throw new Error(`No indicator or saved script called "${q}"`);
}
function aiImage(cv, maxW = 1600) {
  let c = cv;
  if (cv.width > maxW) {
    c = document.createElement('canvas');
    c.width = maxW; c.height = Math.round((cv.height * maxW) / cv.width);
    c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height);
  }
  return c.toDataURL('image/png').split(',')[1];
}

const AI_TOOLS = {
  get_watchlists() {
    return {
      shown: state.watchlists[state.wlIndex].name,
      watchlists: state.watchlists.map((w) => {
        const sections = [];
        let cur = { section: null, symbols: [] };
        for (const x of w.list) {
          if (isSection(x)) { if (cur.symbols.length || cur.section) sections.push(cur); cur = { section: x.slice(3), symbols: [] }; continue; }
          cur.symbols.push(x);
        }
        if (cur.symbols.length || cur.section) sections.push(cur);
        return { name: w.name, sections };
      }),
      flags: { ...(state.wl.flags || {}) },
      notes: { ...(state.notes || {}) },
    };
  },
  add_to_watchlist(a) {
    const w = aiList(a.list), sym = aiSym(a.symbol);
    if (w.list.includes(sym)) return { ok: true, note: `${sym} is already in "${w.name}"` };
    if (a.section) {
      const sec = '###' + String(a.section).toUpperCase().slice(0, 40);
      let k = w.list.findIndex((x) => isSection(x) && x.toUpperCase() === sec);
      if (k < 0) { w.list.push(sec, sym); aiWatchRefresh(); return { ok: true, added: sym, list: w.name, section: sec.slice(3), newSection: true }; }
      let end = k + 1;
      while (end < w.list.length && !isSection(w.list[end])) end++;
      w.list.splice(end, 0, sym);
    } else w.list.push(sym);
    aiWatchRefresh();
    return { ok: true, added: sym, list: w.name };
  },
  remove_from_watchlist(a) {
    const w = aiList(a.list), sym = aiSym(a.symbol), k = w.list.indexOf(sym);
    if (k < 0) throw new Error(`${sym} isn't in "${w.name}"`);
    w.list.splice(k, 1);
    aiWatchRefresh();
    return { ok: true, removed: sym, list: w.name };
  },
  get_charts() {
    return {
      layout: state.layout, activeChart: slots.indexOf(active) + 1,
      charts: slots.map((s, k) => {
        const c = s.chart, last = c.raw[c.raw.length - 1];
        return {
          chart: k + 1, symbol: s.symbol, timeframe: s.tf, chartType: c.chartType, lastPrice: last ? last.c : null, lastCandle: last ? aiIso(last.t) : null,
          indicators: c.indicators.map((i) => ({ name: i.def.name, id: i.def.id, params: i.params, visible: i.visible, timeframe: i.tf || undefined, latest: aiIndicatorValues(c, i), error: i.error || undefined })),
          drawings: c.drawings.length,
        };
      }),
    };
  },
  async set_chart(a) {
    const s = aiSlot(a.chart);
    const sym = a.symbol ? aiSym(a.symbol) : s.symbol, tf = a.timeframe ? MD.normalizeTf(a.timeframe) || a.timeframe : s.tf;
    if (!MD.ensureTf(tf)) throw new Error(`"${a.timeframe}" isn't a timeframe`);
    if (!MD.supportsTf(sym, tf)) throw new Error(`${tfName(tf)} isn't available for ${sym}`);
    await s.load(sym, tf);
    updateHeader();
    const last = s.chart.raw[s.chart.raw.length - 1];
    return { ok: true, chart: slots.indexOf(s) + 1, symbol: s.symbol, timeframe: s.tf, lastPrice: last ? last.c : null, message: s.chart.message || undefined };
  },
  add_indicator(a) {
    const s = aiSlot(a.chart), def = aiFindDef(a.indicator);
    const ind = s.chart.addIndicator(def, a.params || {});
    s.persistIndicators();
    toast(`The assistant added ${def.name} to ${bare(s.symbol)}`, 'info', 2500);
    return { ok: true, added: def.name, chart: slots.indexOf(s) + 1, params: ind ? ind.params : undefined, latest: ind ? aiIndicatorValues(s.chart, ind) : undefined };
  },
  remove_indicator(a) {
    const s = aiSlot(a.chart), q = String(a.indicator || '').toLowerCase();
    const ind = s.chart.indicators.find((i) => i.def.name.toLowerCase() === q || i.def.id.toLowerCase() === q) || s.chart.indicators.find((i) => i.def.name.toLowerCase().includes(q));
    if (!ind) throw new Error(`Chart ${slots.indexOf(s) + 1} has no indicator "${a.indicator}"`);
    s.chart.removeIndicator(ind.id);
    s.persistIndicators();
    return { ok: true, removed: ind.def.name };
  },
  add_script(a) {
    const code = String(a.code || '');
    let def;
    try { def = CS.compile(code, 'check'); } catch (e) { throw new Error(`The script doesn't compile: line ${e.line || '?'}: ${e.message}`); }
    const sc = { id: uid(), code, name: def.name };
    state.scripts.push(sc);
    const saved = compileSaved(sc);
    pushScriptToServer(sc);
    save();
    let added = false;
    if (a.add_to_chart !== false && saved) { const s = aiSlot(a.chart); s.chart.addIndicator(saved); s.persistIndicators(); added = true; }
    toast(`The assistant saved the script "${sc.name}"${added ? ' and added it to the chart' : ''}`, 'info', 3000);
    return { ok: true, saved: sc.name, language: def.pine ? 'Pine Script' : 'Baizak Script', addedToChart: added, notes: (def.warnings || []).map((w) => w.msg) };
  },
  draw(a) {
    const s = aiSlot(a.chart), c = s.chart, type = AI_DRAW[a.type];
    if (!type) throw new Error(`Unknown drawing type "${a.type}"`);
    const tool = window.CandelaDrawings.TOOLS[type];
    const need = tool.n === 1 ? 1 : 2, pts = (a.points || []).slice(0, need);
    if (pts.length < need) throw new Error(`A ${a.type.replace(/_/g, ' ')} needs ${need} point${need > 1 ? 's' : ''} (time and price)`);
    const last = c.raw[c.raw.length - 1];
    const d = {
      id: uid(), type, color: /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(a.color || '') ? a.color : null, width: tool.width || 1.5, by: 'ai',
      pts: pts.map((q) => ({ t: aiTime(q.time, c), p: typeof q.price === 'number' && isFinite(q.price) ? q.price : last ? last.c : 0 })),
    };
    if (type === 'table') d.text = String(a.text || 'Level | Price').slice(0, 2000);
    else if (['text', 'note', 'callout', 'comment'].includes(type)) d.text = String(a.text || 'Note').slice(0, 300);
    else if (a.text) d.text = String(a.text).slice(0, 120);
    if (tool.init) tool.init(d, c._dapi());
    c.drawings.push(d);
    c.onDrawingsChange();
    c.invalidate();
    return { ok: true, id: d.id, type: a.type, chart: slots.indexOf(s) + 1, symbol: s.symbol };
  },
  list_drawings(a) {
    const s = aiSlot(a.chart);
    return { chart: slots.indexOf(s) + 1, symbol: s.symbol, drawings: s.chart.drawings.map((d) => ({ id: d.id, type: (window.CandelaDrawings.TOOLS[d.type] || {}).name || d.type, points: (d.pts || []).map((q) => ({ time: aiIso(q.t), price: aiR(q.p) })), text: d.text || undefined, byAssistant: d.by === 'ai' || undefined })) };
  },
  remove_drawing(a) {
    const s = aiSlot(a.chart), c = s.chart, before = c.drawings.length;
    if (a.id) c.drawings = c.drawings.filter((d) => d.id !== a.id);
    else if (a.all_from_assistant) c.drawings = c.drawings.filter((d) => d.by !== 'ai');
    else throw new Error('Give a drawing id, or all_from_assistant: true');
    const removed = before - c.drawings.length;
    if (!removed) throw new Error(a.id ? `No drawing ${a.id} on chart ${slots.indexOf(s) + 1}` : 'The assistant has no drawings on this chart');
    if (c.selected && !c.drawings.includes(c.selected)) c.selected = null;
    c.onDrawingsChange();
    c.invalidate();
    return { ok: true, removed };
  },
  get_chart_image(a) {
    const cv = a.chart ? aiSlot(a.chart).chart.snapshotCanvas() : layoutImage();
    const what = a.chart ? [aiSlot(a.chart)] : slots;
    return { image: aiImage(cv), caption: what.map((s) => `${s.symbol} ${tfName(s.tf)}`).join(' · ') };
  },
};

async function handleAiRequest(req) {
  let result, error;
  try {
    const f = AI_TOOLS[req.tool];
    if (!f) throw new Error('This version of Baizak Charts doesn\'t know "' + req.tool + '"');
    result = await f(req.args || {});
  } catch (e) { error = e.message || String(e); }
  srvApi('POST', '/api/mcp/result', { id: req.id, result, error }).catch(() => {});
}

// ------------------------------------------------------------------ "Connect an AI assistant"
async function openAiConnector() {
  const body = h('div', { class: 'ai-conn' });
  const m = openModal('Connect an AI assistant', body, { wide: true });
  const render = async () => {
    body.innerHTML = '';
    body.append(h('p', {}, 'Let an AI assistant you use (Claude Desktop, Claude Code, Cursor or another app that supports MCP) work with Baizak Charts: read prices and candles, run indicators and Pine Script on any symbol, scan the futures screener, read and change your watchlists, charts and drawings, add indicators and scripts, look at your charts, and create or delete alerts. It can\'t trade: there are no order tools.'));
    if (!srv.connected) {
      body.append(h('p', { class: 'muted' }, 'The connector runs in the alert server: use the Windows or Mac app, or run node server.js and open the app from it.'));
      return;
    }
    let cfg;
    try { cfg = await srvApi('GET', '/api/mcp'); } catch (e) { body.append(h('p', { class: 'err' }, 'Could not read the connector settings: ' + e.message)); return; }
    const set = async (b) => { try { await srvApi('PUT', '/api/mcp', b); } catch (e) { toast(e.message, 'error'); } render(); };
    body.append(h('div', { class: 'ai-row' },
      h('b', {}, cfg.enabled ? 'The connector is on' : 'The connector is off'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn' + (cfg.enabled ? '' : ' primary'), onclick: () => set({ enabled: !cfg.enabled }) }, cfg.enabled ? 'Turn off' : 'Turn on')));
    if (!cfg.enabled) return;
    const url = `http://127.0.0.1:${cfg.port}/mcp`;
    // the token stays hidden (••••1234) until you click Show token or Copy, which ask the server for it
    const MASK = cfg.token, TOKEN_MARK = '@@TOKEN@@';
    let real = null;
    const reveal = async () => { if (!real) real = (await srvApi('POST', '/api/mcp/reveal', {})).token; return real; };
    const shown = (txt) => txt.split(TOKEN_MARK).join(real || MASK);
    const bridge = window.candelaDesktop && window.candelaDesktop.mcpBridge ? await window.candelaDesktop.mcpBridge().catch(() => null) : null;
    const desktopCfg = { mcpServers: { 'baizak-charts': bridge
      ? { command: bridge.exec, args: [bridge.script], env: { ELECTRON_RUN_AS_NODE: '1', BAIZAK_MCP_URL: url, BAIZAK_MCP_TOKEN: TOKEN_MARK } }
      : { command: 'node', args: ['<folder of Baizak Charts>/desktop/mcp-stdio.js'], env: { BAIZAK_MCP_URL: url, BAIZAK_MCP_TOKEN: TOKEN_MARK } } } };
    const boxes = [];
    const codeBox = (txt) => {
      const pre = h('pre', { class: 'ai-code' }, shown(txt));
      boxes.push([pre, txt]);
      const copy = h('button', { class: 'btn small', onclick: async () => {
        try { await reveal(); } catch (e) { toast('Could not read the token: ' + e.message, 'error'); return; }
        try { await navigator.clipboard.writeText(shown(txt)); copy.textContent = 'Copied'; setTimeout(() => (copy.textContent = 'Copy'), 1500); } catch (e) { pre.textContent = shown(txt); toast('Select the text and copy it', 'warn'); }
      } }, 'Copy');
      return h('div', { class: 'ai-codewrap' }, pre, copy);
    };
    const showBtn = h('button', { class: 'btn', onclick: async () => {
      if (real) { real = null; showBtn.textContent = 'Show token'; } else { try { await reveal(); showBtn.textContent = 'Hide token'; } catch (e) { toast(e.message, 'error'); return; } }
      for (const [pre, txt] of boxes) pre.textContent = shown(txt);
    } }, 'Show token');
    const cfgPath = bridge && bridge.platform === 'darwin' ? '~/Library/Application Support/Claude/claude_desktop_config.json' : '%APPDATA%\\Claude\\claude_desktop_config.json';
    body.append(
      h('h3', {}, 'Claude Desktop'),
      h('p', {}, `In Claude Desktop: Settings → Developer → Edit Config, and put this in the file (${cfgPath}); if it already has "mcpServers", add the "baizak-charts" part to it. Then quit and reopen Claude.`),
      bridge && bridge.portable ? h('p', { class: 'warn-text' }, 'This is the portable version, which moves every time it starts: for Claude Desktop, install Baizak Charts with the Setup file.') : '',
      codeBox(JSON.stringify(desktopCfg, null, 2)),
      h('h3', {}, 'Claude Code'),
      codeBox(`claude mcp add --transport http baizak-charts ${url} --header "Authorization: Bearer ${TOKEN_MARK}"`),
      h('h3', {}, 'Other apps (Cursor, Windsurf, …)'),
      h('p', {}, 'Address and header for an MCP server over HTTP:'),
      codeBox(`${url}\nAuthorization: Bearer ${TOKEN_MARK}`),
      h('div', { class: 'ai-row' },
        h('span', { class: 'muted' }, 'Baizak Charts has to be running (the window can stay hidden). The token lets any program on this computer that has it use the connector; make a new one to lock out the old one.'),
        showBtn, h('button', { class: 'btn', onclick: () => set({ newToken: true }) }, 'New token')),
    );
  };
  render();
  return m;
}
