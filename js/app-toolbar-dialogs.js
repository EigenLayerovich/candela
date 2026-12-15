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
  // emojis, stickers and icons: pick one, then click the chart to place it
  const txt = h('button', { class: 'tool', id: 'glyphBtn', 'data-tool': 'glyph', title: 'Emojis, stickers and icons', onclick: () => openGlyphPicker(txt) });
  txt.innerHTML = toolSvg('glyph');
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

// ---- the emoji, sticker and icon picker
const GLYPH_TABS = [['emoji', 'Emojis'], ['sticker', 'Stickers'], ['icon', 'Icons']];
function glyphSvg(ic, size = 22) {
  if (ic[0] === 't') return `<span class="gp-cur" style="font-size:${Math.round(size * 0.8)}px">${ic[1].replace(/[<>&]/g, '')}</span>`;
  const f = ic[0] === 'f';
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="fill:${f ? 'currentColor' : 'none'};stroke:${f ? 'none' : 'currentColor'}"><path d="${ic[1]}"/></svg>`;
}
function stickerThumb(id) {
  const G = window.CandelaGlyphs, cv = document.createElement('canvas'), dpr = window.devicePixelRatio || 1, W = 148, H = 40;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  G.draw(ctx, 'sticker', id, W / 2, H / 2, 24, '#fff', getComputedStyle(document.body).fontFamily);
  return cv;
}
function openGlyphPicker(anchor) {
  const G = window.CandelaGlyphs;
  const was = document.querySelector('.glyph-picker');
  closeToolMenu();
  if (was) { was.remove(); return; }
  if (!G) return;
  state.glyphTab = state.glyphTab || 'emoji';
  const pick = (kind, value) => {
    DR.TOOLS.glyph.pending = { kind, value };
    state.recentGlyphs = [{ kind, value }, ...(state.recentGlyphs || []).filter((r) => r.kind !== kind || r.value !== value)].slice(0, 32);
    save();
    menu.remove();
    setActiveTool('glyph');
    toast('Click the chart to place it', 'info', 1500);
  };
  const cell = (kind, value) => {
    const b = h('button', { class: 'gp-cell gp-' + kind, title: kind === 'sticker' ? G.STICKER[value].text : kind === 'icon' ? value.replace(/^cur\d+$/, 'currency') : value, onclick: () => pick(kind, value) });
    if (kind === 'emoji') b.textContent = value;
    else if (kind === 'icon') b.innerHTML = glyphSvg(G.ICON[value]);
    else b.appendChild(stickerThumb(value));
    return b;
  };
  const menu = h('div', { class: 'tool-menu glyph-picker', role: 'dialog', 'data-for': 'glyph' });
  const cats = h('div', { class: 'gp-cats' }), body = h('div', { class: 'gp-body' }), tabs = h('div', { class: 'gp-tabs' });
  function render() {
    const kind = state.glyphTab;
    cats.innerHTML = ''; body.innerHTML = '';
    const sections = [];
    const recent = (state.recentGlyphs || []).filter((r) => r.kind === kind && (kind === 'emoji' || (kind === 'icon' ? G.ICON[r.value] : G.STICKER[r.value])));
    if (recent.length) sections.push(['Recently used', '🕘', recent.map((r) => r.value)]);
    if (kind === 'emoji') for (const [name, list] of G.EMOJIS) sections.push([name, list[0], list]);
    else if (kind === 'icon') for (const [name, set] of G.ICONS) sections.push([name, Object.keys(set)[0], Object.keys(set)]);
    else sections.push(['Stickers', null, G.STICKERS.map((st) => st[0])]);
    for (const [name, rep, list] of sections) {
      const head = h('div', { class: 'tm-head' }, name), grid = h('div', { class: 'gp-grid' + (kind === 'sticker' ? ' wide' : '') }, list.map((v) => cell(kind, v)));
      body.append(head, grid);
      if (sections.length > 1) {
        const c = h('button', { class: 'gp-cat', title: name, onclick: () => { body.scrollTop = head.offsetTop - body.offsetTop; } });
        if (kind === 'icon' && name !== 'Recently used') c.innerHTML = glyphSvg(G.ICON[rep], 18); else c.textContent = rep;
        cats.appendChild(c);
      }
    }
    for (const b of tabs.children) b.classList.toggle('on', b.dataset.kind === kind);
  }
  for (const [k, label] of GLYPH_TABS) tabs.appendChild(h('button', { class: 'gp-tab', 'data-kind': k, onclick: () => { state.glyphTab = k; save(); render(); body.scrollTop = 0; } }, label));
  menu.append(cats, body, tabs);
  render();
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect(), mh = menu.offsetHeight;
  menu.style.left = Math.min(r.right + 6, window.innerWidth - menu.offsetWidth - 8) + 'px';
  menu.style.top = Math.max(8, Math.min(r.top, window.innerHeight - mh - 8)) + 'px';
  const away = (e) => { if (!menu.isConnected) { document.removeEventListener('mousedown', away, true); return; } if (!menu.contains(e.target) && !anchor.contains(e.target)) { menu.remove(); document.removeEventListener('mousedown', away, true); } };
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

// what an annotation tool asks for when it is placed or double-clicked; fills in d, resolves true (false: cancelled)
// kind: 'text' (needed), 'optional' (may be empty), 'lines' (a table), 'url' (a post or link card), 'image'
const ASK_TITLES = { note: 'Note', pricenote: 'Price note', pin: 'Pin', table: 'Table', callout: 'Callout', comment: 'Comment', signpost: 'Signpost', text: 'Text note', post: 'Post or link', image: 'Image' };
function askFor(kind, d) {
  const title = ASK_TITLES[d.type] || 'Text';
  if (kind === 'image') return askImage(d);
  return new Promise((resolve) => {
    let done = false;
    const close = (ok) => { if (done) return; done = true; closeModal(); resolve(ok); };
    let body, read;
    if (kind === 'lines') {
      const ta = h('textarea', { class: 'search', rows: 7, spellcheck: 'false', style: 'width:100%;font-family:inherit;resize:vertical', placeholder: 'Level | Price\nEntry | 64,200\nTarget | 68,000' });
      ta.value = d.text || '';
      body = h('div', {}, ta, h('p', { class: 'muted small' }, 'One row per line. Split columns with | or a tab — the first row is the header. You can paste cells from a spreadsheet.'));
      read = () => { const v = ta.value.replace(/\s+$/, ''); if (!v.trim()) return false; d.text = v; return true; };
      setTimeout(() => ta.focus(), 0);
    } else if (kind === 'url') {
      const url = h('input', { class: 'search', value: d.url || '', placeholder: 'https://…', spellcheck: 'false' });
      const cap = h('input', { class: 'search', value: d.text || '', placeholder: 'Title (optional)', spellcheck: 'false' });
      body = h('div', { style: 'display:grid;gap:8px' }, url, cap, h('p', { class: 'muted small' }, 'A post, an article or a video. Double-click the card later to change it; select it and press Open to open the link.'));
      read = () => {
        let v = url.value.trim();
        if (!v) return false;
        if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
        try { new URL(v); } catch (e) { toast('That is not a link'); return null; }
        d.url = v; d.text = cap.value.trim();
        return true;
      };
      [url, cap].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); }));
      setTimeout(() => url.focus(), 0);
    } else {
      const multi = d.type !== 'text';
      const input = multi ? h('textarea', { class: 'search', rows: 3, spellcheck: 'false', style: 'width:100%;font-family:inherit;resize:vertical' }) : h('input', { class: 'search', spellcheck: 'false' });
      input.value = d.text || '';
      input.placeholder = kind === 'optional' ? 'Optional text' : 'Type your note';
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ok(); } });
      body = multi ? h('div', {}, input, h('p', { class: 'muted small' }, 'Shift+Enter starts a new line.')) : input;
      read = () => { const v = input.value.trim(); if (!v && kind === 'text') return false; d.text = v; return true; };
      setTimeout(() => { input.focus(); input.select(); }, 0);
    }
    function ok() { const r = read(); if (r !== null) close(r); }
    openModal(title, body, {
      onClose: () => { done = true; resolve(false); },
      footer: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => close(false) }, 'Cancel'), h('button', { class: 'btn primary', onclick: ok }, 'OK')],
    });
  });
}
// pick a picture, shrink it to at most 800 px and keep it in the drawing (so it is saved with the layout)
function askImage(d) {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
    let settled = false;
    const fin = (v) => { if (!settled) { settled = true; inp.remove(); resolve(v); } };
    inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0];
      if (!f) return fin(false);
      const rd = new FileReader();
      rd.onload = () => {
        const im = new Image();
        im.onload = () => {
          const k = Math.min(1, 800 / Math.max(im.width, im.height));
          const cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(im.width * k)); cv.height = Math.max(1, Math.round(im.height * k));
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          const png = /png|gif|svg|webp/.test(f.type);
          d.img = cv.toDataURL(png ? 'image/png' : 'image/jpeg', 0.85);
          if (d.img.length > 350000) d.img = cv.toDataURL('image/jpeg', 0.8); // keeps the saved layout small
          // shown at up to 240 px; the drawing's size slider changes it
          const sk = Math.min(1, 240 / Math.max(cv.width, cv.height));
          d.iw = Math.round(cv.width * sk); d.ih = Math.round(cv.height * sk);
          fin(true);
        };
        im.onerror = () => { toast('That picture could not be read'); fin(false); };
        im.src = rd.result;
      };
      rd.readAsDataURL(f);
    });
    // no change event when the picker is cancelled: give up when the window gets the focus back without a file
    window.addEventListener('focus', () => setTimeout(() => { if (!inp.files || !inp.files.length) fin(false); }, 800), { once: true });
    document.body.appendChild(inp);
    inp.click();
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
