/* Baizak Charts — The drawing toolbar and the modal dialog helpers.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ------------------------------------------------------------------ drawing toolbar
const ICONS = {
  cursor: '<path d="M5 3l14 8-6 1.5L10 19z"/>',
  trend: '<path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.8"/><circle cx="20" cy="5" r="1.8"/>',
  ray: '<path d="M4 19L21 4"/><circle cx="4" cy="19" r="1.8"/><circle cx="12" cy="12" r="1.8"/>',
  extended: '<path d="M2 21L22 3"/><circle cx="8" cy="15.6" r="1.8"/><circle cx="16" cy="8.4" r="1.8"/>',
  arrow: '<path d="M4 20L19 5"/><path d="M11 5h8v8"/>',
  hline: '<path d="M2 12h20"/><circle cx="12" cy="12" r="1.8"/>',
  vline: '<path d="M12 2v20"/><circle cx="12" cy="12" r="1.8"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  fib: '<path d="M3 5h18M3 10h18M3 14h18M3 19h18"/><path d="M5 19L19 5" stroke-dasharray="2 2"/>',
  measure: '<path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  magnet: '<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4z"/><path d="M6 8h4M14 8h4"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24">${ICONS[k]}</svg>`;
// Drawing tools come from drawings.js: five groups with fly-out menus, plus Text and favorites.
const DR = window.CandelaDrawings;
const toolSvg = (k) => `<svg viewBox="0 0 24 24">${DR.ICONS[k] || ICONS[k] || ''}</svg>`;
const toolName = (k) => (DR.TOOLS[k] ? DR.TOOLS[k].name : k);
const groupOf = (k) => DR.GROUPS.find((g) => g.sections.some(([, ids]) => ids.includes(k)));
const groupTool = (g) => { const k = state.toolGroups[g.id]; return DR.TOOLS[k] && groupOf(k) === g ? k : g.sections[0][1][0]; };
const HEART = '<path d="M12 20s-7-4.4-9-9.1C1.7 7.6 4 4.5 7.2 4.5c2 0 3.6 1.2 4.8 2.9 1.2-1.7 2.8-2.9 4.8-2.9 3.2 0 5.5 3.1 4.2 6.4C19 15.6 12 20 12 20z"/>';
let drawingsHidden = false;

function buildToolbar() {
  const tb = $('#toolbar');
  const cur = h('button', { class: 'tool', 'data-tool': 'cursor', title: 'Cursor (Esc)', onclick: () => setActiveTool('cursor') });
  cur.innerHTML = svg('cursor');
  tb.appendChild(cur);
  for (const g of DR.GROUPS) {
    const k = groupTool(g);
    const b = h('button', { class: 'tool tool-group', 'data-group': g.id, 'data-tool': k, title: toolTitle(k), onclick: (e) => {
      if (e.target.closest('.tool-more')) return;
      setActiveTool(b.dataset.tool);
    }, oncontextmenu: (e) => { e.preventDefault(); openToolMenu(g, b); } });
    b.innerHTML = toolSvg(k);
    const more = h('span', { class: 'tool-more', title: g.title, onclick: (e) => { e.stopPropagation(); openToolMenu(g, b); } });
    b.appendChild(more);
    // touch: press and hold opens the menu
    let hold = null;
    b.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') hold = setTimeout(() => openToolMenu(g, b), 450); });
    b.addEventListener('pointerup', () => clearTimeout(hold));
    b.addEventListener('pointerleave', () => clearTimeout(hold));
    tb.appendChild(b);
  }
  const txt = h('button', { class: 'tool', 'data-tool': 'text', title: 'Text', onclick: () => setActiveTool('text') });
  txt.innerHTML = toolSvg('text');
  const ruler = h('button', { class: 'tool', 'data-tool': 'ruler', title: 'Measure (or Shift + click on the chart)', onclick: () => setActiveTool(active && active.chart.tool === 'ruler' ? 'cursor' : 'ruler') });
  ruler.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2M16 4l1 1" /></svg>';
  tb.append(ruler);
  const fav = h('button', { class: 'tool', id: 'favBtn', title: 'Favorite tools (star them in the menus)', onclick: () => openToolMenu(null, fav) });
  fav.innerHTML = `<svg viewBox="0 0 24 24">${HEART}</svg>`;
  tb.append(txt, fav);
  tb.appendChild(h('div', { class: 'tb-sep' }));
  const showMagnet = () => {
    mag.classList.toggle('active', !!state.magnet);
    mag.dataset.mode = state.magnet ? (state.magnet === 'weak' ? 'W' : 'S') : '';
    mag.title = state.magnet === 'weak' ? 'Magnet: weak (snaps to open/high/low/close when close to one). Click for strong.'
      : state.magnet ? 'Magnet: strong (always snaps to open/high/low/close). Click to turn off.' : 'Magnet: off. Click for weak, again for strong.';
  };
  const mag = h('button', { class: 'tool', id: 'magnetBtn', onclick: () => {
    state.magnet = !state.magnet ? 'weak' : state.magnet === 'weak' ? 'strong' : false;
    for (const s of slots) s.chart.magnet = state.magnet;
    showMagnet();
    toast(state.magnet ? `Magnet ${state.magnet}` : 'Magnet off', 'info', 1200);
    save();
  } });
  mag.innerHTML = svg('magnet');
  showMagnet();
  const hide = h('button', { class: 'tool', title: 'Hide / show drawings', onclick: () => {
    drawingsHidden = !drawingsHidden;
    hide.classList.toggle('active', drawingsHidden);
    for (const s of slots) { s.chart.drawingsHidden = drawingsHidden; s.chart.select(null); s.chart.invalidate(); }
  } });
  hide.innerHTML = svg('eye');
  const tree = h('button', { class: 'tool', id: 'objTreeBtn', title: 'Object tree: indicators and drawings on this chart', onclick: () => { state.objTree = !state.objTree; save(); renderObjTree(); } });
  tree.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 5h3M4 12h3M4 19h3M10 5h10M10 12h10M10 19h10"/></svg>';
  tb.appendChild(tree);
  const trash = h('button', { class: 'tool', title: 'Remove all drawings on this symbol', onclick: removeAllDrawings });
  trash.innerHTML = svg('trash');
  tb.append(mag, hide, trash);
}

const toolTitle = (k) => toolName(k) + (DR.TOOLS[k] && DR.TOOLS[k].key ? ` (${DR.TOOLS[k].key})` : '') + (DR.TOOLS[k] && DR.TOOLS[k].n === 'multi' ? ': click points, double-click to finish' : '');

function setActiveTool(k) {
  if (active && active.chart.tool !== k) active.chart.setTool(k);
  // the group button shows the tool picked last
  const g = groupOf(k);
  if (g) {
    if (state.toolGroups[g.id] !== k) { state.toolGroups[g.id] = k; save(); }
    const b = document.querySelector(`#toolbar .tool-group[data-group="${g.id}"]`);
    if (b && b.dataset.tool !== k) {
      b.dataset.tool = k;
      b.title = toolTitle(k);
      b.firstElementChild.outerHTML = toolSvg(k);
    }
  }
  for (const b of document.querySelectorAll('#toolbar .tool[data-tool]')) b.classList.toggle('active', b.dataset.tool === k);
  closeToolMenu();
}

// the fly-out menu of a group (or of your favorites when g is null)
function closeToolMenu() { document.querySelector('.tool-menu')?.remove(); }
function openToolMenu(g, anchor) {
  const was = document.querySelector('.tool-menu');
  closeToolMenu();
  if (was && was.dataset.for === (g ? g.id : 'fav')) return; // second click closes
  const menu = h('div', { class: 'tool-menu', role: 'menu', 'data-for': g ? g.id : 'fav' });
  const sections = g ? g.sections : [['Favorites', state.favTools.filter((k) => DR.TOOLS[k])]];
  for (const [title, ids] of sections) {
    menu.appendChild(h('div', { class: 'tm-head' }, title));
    if (!ids.length) menu.appendChild(h('div', { class: 'tm-empty muted' }, 'Star a tool in one of the menus to keep it here.'));
    for (const k of ids) {
      const t = DR.TOOLS[k], starred = state.favTools.includes(k);
      const star = h('button', { class: 'tm-star' + (starred ? ' on' : ''), title: starred ? 'Remove from favorites' : 'Add to favorites', onclick: (e) => {
        e.stopPropagation();
        state.favTools = state.favTools.includes(k) ? state.favTools.filter((x) => x !== k) : [...state.favTools, k];
        save();
        star.classList.toggle('on', state.favTools.includes(k));
        if (!g) { closeToolMenu(); openToolMenu(null, anchor); }
      } }, '★');
      const item = h('button', { class: 'tm-item' + (active && active.chart.tool === k ? ' on' : ''), role: 'menuitem', onclick: () => setActiveTool(k) });
      item.innerHTML = toolSvg(k);
      item.append(h('span', { class: 'tm-name' }, t.name), h('span', { class: 'tm-key' }, t.key || ''), star);
      menu.appendChild(item);
    }
  }
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect(), mh = menu.offsetHeight;
  menu.style.left = r.right + 6 + 'px';
  menu.style.top = Math.max(8, Math.min(r.top, window.innerHeight - mh - 8)) + 'px';
  const away = (e) => { if (!menu.contains(e.target) && !anchor.contains(e.target)) { closeToolMenu(); document.removeEventListener('mousedown', away, true); } };
  setTimeout(() => document.addEventListener('mousedown', away, true), 0);
}

async function removeAllDrawings() {
  const c = active.chart;
  if (!c.drawings.length) return;
  const n = c.drawings.length;
  if (!(await askConfirm('Remove drawings', `Remove all ${n} drawing${n > 1 ? 's' : ''} on ${bare(active.symbol)}?`, 'Remove all'))) return;
  c.drawings = [];
  c.select(null);
  c.onDrawingsChange();
  c.invalidate();
}

// ------------------------------------------------------------------ modals
function openModal(title, body, { wide = false, cls = '', onClose, footer } = {}) {
  closeModal();
  const close = () => { closeModal(); onClose && onClose(); };
  const dlg = h('div', { class: 'modal' + (wide ? ' wide' : '') + (cls ? ' ' + cls : ''), role: 'dialog', 'aria-label': title },
    h('div', { class: 'modal-head' }, h('h2', {}, title), h('button', { class: 'icon-btn', title: 'Close', onclick: close }, '✕')),
    h('div', { class: 'modal-body' }, body),
    footer ? h('div', { class: 'modal-foot' }, footer) : null);
  const back = h('div', { class: 'backdrop', onmousedown: (e) => { if (e.target === back) close(); } }, dlg);
  back._close = close;
  $('#modalRoot').appendChild(back);
  return { close, dlg };
}
function closeModal() { $('#modalRoot').innerHTML = ''; }
const modalOpen = () => !!$('#modalRoot').firstChild;

function askText(title, value = '', placeholder = '') {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (done) return; done = true; closeModal(); resolve(v); };
    const input = h('input', { class: 'search', value, placeholder, spellcheck: 'false' });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(input.value.trim() || null); });
    openModal(title, input, {
      onClose: () => { done = true; resolve(null); },
      footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => finish(null) }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => finish(input.value.trim() || null) }, 'OK')],
    });
    input.focus();
    input.select();
  });
}

function askConfirm(title, message, okLabel = 'Confirm') {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (done) return; done = true; closeModal(); resolve(v); };
    openModal(title, h('p', {}, message), {
      onClose: () => { done = true; resolve(false); },
      footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => finish(false) }, 'Cancel'), h('button', { class: 'btn primary danger', onclick: () => finish(true) }, okLabel)],
    });
  });
}

// ------------------------------------------------------------------ help, and "Report a problem"
const REPO = 'https://github.com/EigenLayerovich/candela';
// the documentation is published with the web version; the repository may be renamed to baizak-charts
const DOCS_SITES = ['https://eigenlayerovich.github.io/baizak-charts/docs/', 'https://eigenlayerovich.github.io/candela/docs/'];
let docsBase = null, webVersion = null;
async function findDocs() {
  if (location.protocol === 'https:' && !PREVIEW) return new URL('docs/', location.href).href; // the web version: next to it
  if (docsBase) return docsBase;
  for (const base of DOCS_SITES) {
    try {
      const r = await fetch(base + 'index.html', { method: 'HEAD', signal: AbortSignal.timeout(4000) });
      if (r.ok) { docsBase = base; return base; }
    } catch (e) { /* try the next one */ }
  }
  return DOCS_SITES[DOCS_SITES.length - 1];
}
function openLink(url) { window.open(url, '_blank', 'noopener'); }
async function openDocs(page = '') { openLink(await findDocs() + page); }
async function appVersion() {
  const v = (window.candelaDesktop && window.candelaDesktop.version) || srv.appVersion;
  if (v) return v;
  if (webVersion == null) {
    webVersion = '';
    try { const r = await fetch('version.json', { cache: 'no-cache' }); if (r.ok) webVersion = String((await r.json()).version || ''); } catch (e) { /* unknown */ }
  }
  return webVersion;
}
function appKind() {
  const d = window.candelaDesktop;
  if (d && d.platform === 'ios') return 'iPhone/iPad app';
  if (d && d.platform === 'darwin') return 'Mac app';
  if (d && d.platform === 'win32') return 'Windows app';
  if (d) return 'desktop app (' + d.platform + ')';
  if (PREVIEW) return 'preview';
  if (srv.appVersion) return 'browser, served by node server.js';
  return location.protocol === 'https:' ? 'web version' : 'browser (' + location.protocol.replace(':', '') + ')';
}
function openHelpMenu(btn) {
  const menu = $('#ctxMenu');
  menu.innerHTML = '';
  const item = (label, keys, fn) => menu.appendChild(h('button', { class: 'ctx-item', onclick: () => { hideMenus(); fn(); } }, label, h('span', { class: 'ctx-keys muted' }, keys)));
  item('Documentation', '', () => openDocs());
  item('Keyboard shortcuts', '?', openShortcuts);
  item("What's new", '', () => openLink(REPO + '/releases'));
  if ((window.candelaDesktop && window.candelaDesktop.version) || srv.appVersion) item('Check for updates', '', checkUpdatesNow);
  item('Backup and sync…', '', openBackupSync);
  item('Connect an AI assistant…', '', openAiConnector);
  item('Open a shared link…', '', async () => { const t = await askText('Open a shared link', '', 'Paste a Baizak Charts share link'); if (t) openShared(t); });
  item('Report a problem…', '', openReport);
  const ver = h('div', { class: 'menu-label' }, 'Baizak Charts');
  menu.appendChild(h('div', { class: 'ctx-sep' }));
  menu.appendChild(ver);
  appVersion().then((v) => { ver.textContent = 'Baizak Charts ' + (v || '') + ' · ' + appKind(); });
  menu.classList.remove('hidden');
  const b = btn.getBoundingClientRect(), r = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(b.right - r.width, window.innerWidth - r.width - 8)) + 'px';
  menu.style.top = b.bottom + 4 + 'px';
}
// keys, tokens, passwords and your user name stay out of the report
function redact(s) {
  return String(s || '')
    .replace(/([?&;\s](?:api_?key|apikey|key|token|secret|password|passwd|signature|auth)=)[^&\s"']+/gi, '$1…')
    .replace(/(bearer|token|basic)\s+[A-Za-z0-9._~+\/=-]{8,}/gi, '$1 …')
    .replace(/\b(bot)\d+:[A-Za-z0-9_-]{20,}/g, '$1…')
    .replace(/([A-Za-z]:\\Users\\)[^\\\s]+/g, '$1…').replace(/(\/(?:Users|home)\/)[^\/\s]+/g, '$1…')
    .replace(/https?:\/\/(?:[^\s\/]*@)/g, 'https://…@');
}
async function problemReport(what) {
  const d = window.candelaDesktop;
  let diag = null;
  if (d && d.diagnostics) { try { diag = await d.diagnostics(); } catch (e) { diag = null; } }
  const slot = active;
  const lines = [
    '**What happened**', '', (what || '').trim() || '(describe what you did and what went wrong)', '',
    '**Details**', '',
    `- Baizak Charts ${await appVersion() || '(version unknown)'}, ${appKind()}`,
    diag && diag.os ? `- ${diag.os}${diag.electron ? ', Electron ' + diag.electron : ''}` : `- ${navigator.userAgent}`,
    `- Window ${innerWidth}×${innerHeight} @${devicePixelRatio}x${document.documentElement.classList.contains('phone') ? ', phone layout' : ''}, ${state.theme || 'dark'} theme, language ${navigator.language}`,
    `- Layout ${state.layout}${slot ? `, active chart ${slot.symbol} ${slot.tf || ''}${slot.chart ? ' (' + (slot.chart.chartType || 'candles') + ')' : ''}` : ''}`,
    `- Alert server: ${srv.connected ? 'connected' : srv.available ? 'available, not connected' : 'not running'}${srv.lost ? ' (connection lost)' : ''}`,
  ];
  if (errorLog.length) lines.push('', '**Recent errors**', '', '```', ...errorLog.map((e) => `${e.t} ${e.m}`), '```');
  if (diag && diag.log) lines.push('', '**Update log (last lines)**', '', '```', diag.log.trim(), '```');
  return redact(lines.join('\n'));
}
async function openReport() {
  const what = h('textarea', { class: 'search report-what', rows: 4, placeholder: 'What happened? What did you expect? Steps to make it happen again help a lot.' });
  const pre = h('pre', { class: 'report-pre' }, 'Collecting…');
  const refresh = async () => { pre.textContent = await problemReport(what.value); };
  what.addEventListener('input', () => { clearTimeout(what._t); what._t = setTimeout(refresh, 300); });
  const copy = async () => {
    const text = await problemReport(what.value);
    try { await navigator.clipboard.writeText(text); toast('Report copied.', 'info', 2500); } catch (e) { toast("Couldn't copy it: select the text and copy it instead.", 'warn', 4000); }
  };
  const saveIt = async () => {
    const a = document.createElement('a');
    a.download = `baizak-charts-report_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`;
    a.href = URL.createObjectURL(new Blob([await problemReport(what.value)], { type: 'text/plain' }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const issue = async () => {
    let body = await problemReport(what.value);
    if (body.length > 6000) body = body.slice(0, 6000) + '\n… (shortened: paste the full report from "Copy" if it matters)';
    const title = (what.value.trim().split('\n')[0] || 'Problem report').slice(0, 80);
    openLink(`${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`);
  };
  openModal('Report a problem', h('div', { class: 'report' },
    what,
    h('p', { class: 'muted' }, 'This is what goes in the report. Nothing is sent by itself: copy it, save it, or open a GitHub issue with it filled in (needs a free GitHub account). Keys, tokens, passwords and your user name are left out.'),
    pre), {
    wide: true,
    footer: [h('button', { class: 'btn ghost', onclick: copy }, 'Copy'), ...(PREVIEW ? [] : [h('button', { class: 'btn ghost', onclick: saveIt }, 'Save as file')]),
      h('span', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: issue }, 'Open a GitHub issue')],
  });
  refresh();
  what.focus();
}
