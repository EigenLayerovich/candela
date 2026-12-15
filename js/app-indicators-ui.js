/* Baizak Charts — The indicator picker and indicator settings.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ---- indicator picker (adds to the active chart)
function openIndicatorPicker() {
  const slot = active;
  const input = h('input', { class: 'search', placeholder: 'Search indicators…', spellcheck: 'false' });
  const list = h('div', { class: 'list' });
  const render = () => {
    const q = input.value.trim().toLowerCase();
    list.innerHTML = '';
    // indicator templates: a saved set of indicators, applied in one click
    if (!q || 'template'.includes(q) || state.indTemplates.some((t) => t.name.toLowerCase().includes(q))) {
      list.appendChild(h('div', { class: 'list-group' }, 'Templates'));
      for (const t of state.indTemplates.filter((x) => !q || 'template'.includes(q) || x.name.toLowerCase().includes(q))) {
        list.appendChild(h('div', { class: 'list-row', title: 'Replace this chart\'s indicators with the template', onclick: () => {
          slot.setIndicators(clone(t.indicators));
          toast(`Applied template "${t.name}"`, 'info', 1800);
          closeModal();
        } }, h('b', {}, t.name), h('span', { class: 'row-actions' }, h('span', { class: 'muted' }, `${t.indicators.length} indicator${t.indicators.length === 1 ? '' : 's'}`),
          h('button', { class: 'btn small-btn', title: 'Delete template', onclick: (e) => { e.stopPropagation(); state.indTemplates = state.indTemplates.filter((x) => x !== t); save(); render(); } }, '✕'))));
      }
      list.appendChild(h('div', { class: 'list-row new-script', onclick: async () => {
        const name = await askText('Save indicator template', '', 'Name, e.g. "Trend + momentum"');
        if (!name) { openIndicatorPicker(); return; }
        const entry = { name: name.slice(0, 60), indicators: clone(slot.cfg.indicators || []) };
        const i = state.indTemplates.findIndex((x) => x.name === entry.name);
        if (i >= 0) state.indTemplates[i] = entry; else state.indTemplates.push(entry);
        save();
        toast(`Template "${entry.name}" saved (${entry.indicators.length} indicators)`, 'info', 2200);
        openIndicatorPicker();
      } }, h('b', {}, '+ Save this chart\'s indicators as a template…'), h('span', { class: 'muted' }, 'Reuse the same set on any chart')));
    }
    const mine = state.scripts.filter((sc) => scriptDefs.get(sc.id) && (!q || (sc.name || '').toLowerCase().includes(q)));
    if (!q || mine.length || 'script custom'.includes(q)) {
      list.appendChild(h('div', { class: 'list-group' }, 'My scripts'));
      for (const sc of mine) {
        const d = scriptDefs.get(sc.id);
        const row = h('div', { class: 'list-row', onclick: () => {
          slot.chart.addIndicator(d);
          slot.persistIndicators();
          row.classList.add('flash');
          setTimeout(() => row.classList.remove('flash'), 500);
          toast(`Added ${d.name}${slots.length > 1 ? ` to ${bare(slot.symbol)}` : ''}`, 'info', 1800);
        } }, h('b', {}, d.name), h('span', { class: 'row-actions' },
          h('span', { class: 'muted' }, d.overlay ? 'Custom · price chart' : 'Custom · own pane'),
          h('button', { class: 'btn small-btn', onclick: (e) => { e.stopPropagation(); openScriptEditor(sc.id); } }, 'Edit')));
        list.appendChild(row);
      }
      list.appendChild(h('div', { class: 'list-row new-script', onclick: () => openScriptEditor(null) },
        h('b', {}, '+ Write a new script…'), h('span', { class: 'muted' }, 'Build your own indicator')));
    }
    for (const [label, overlay] of [['On the price chart', true], ['Oscillators (separate pane)', false]]) {
      const defs = IND.DEFS.filter((d) => d.overlay === overlay && (!q || (d.name + ' ' + d.short + ' ' + d.desc).toLowerCase().includes(q)));
      if (!defs.length) continue;
      list.appendChild(h('div', { class: 'list-group' }, label));
      for (const d of defs) {
        const row = h('div', { class: 'list-row', onclick: () => {
          slot.chart.addIndicator(d);
          slot.persistIndicators();
          row.classList.add('flash');
          setTimeout(() => row.classList.remove('flash'), 500);
          toast(`Added ${d.name}${slots.length > 1 ? ` to ${bare(slot.symbol)}` : ''}`, 'info', 1800);
        } }, h('b', {}, d.name), h('span', { class: 'muted' }, d.desc));
        list.appendChild(row);
      }
    }
  };
  input.addEventListener('input', render);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') list.querySelector('.list-row')?.click(); });
  const title = slots.length > 1 ? `Indicators · ${bare(slot.symbol)} ${tfName(slot.tf)}` : 'Indicators — all free, no limits';
  openModal(title, h('div', {}, input, list), { wide: true });
  render();
  input.focus();
}

// ---- indicator settings
function toHex(c) {
  if (!c) return '#000000';
  if (c.startsWith('#')) return c.length === 4 ? '#' + c.slice(1).split('').map((x) => x + x).join('') : c.slice(0, 7);
  const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? '#' + [m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, '0')).join('') : '#000000';
}
function alphaOf(c) { const m = c && c.match(/rgba\([^)]*,\s*([\d.]+)\)/); return m ? +m[1] : 1; }
function applyAlpha(hex, a) {
  if (a >= 1) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function openCompareSettings(slot, cc) {
  const color = h('input', { type: 'color', value: toHex(cc.color) });
  color.addEventListener('input', () => { cc.color = color.value; slot.chart.updateCompare(cc.id, { color: cc.color }); save(); });
  const body = h('div', { class: 'form' },
    h('label', {}, h('span', {}, 'Line color'), color),
    h('p', { class: 'muted' }, `Shows ${bare(cc.symbol)} as percent change from the first visible bar, on the same scale as ${bare(slot.symbol)}.`));
  const m = openModal(`Compare · ${bare(cc.symbol)}`, body, {
    footer: [
      h('button', { class: 'btn ghost', onclick: () => { m.close(); slot.removeCompare(cc.id); } }, 'Remove'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn primary', onclick: () => m.close() }, 'Done'),
    ],
  });
}

// the line styles of the Style tab, as in other charting apps
const LINE_TYPE_ICONS = {
  line: '<svg viewBox="0 0 24 24"><path d="M3 16c3-7 6-7 8-3s5 4 10-5"/></svg>',
  linebr: '<svg viewBox="0 0 24 24"><path d="M3 16l4-6M10 13l3 2M16 12l5-6"/></svg>',
  step: '<svg viewBox="0 0 24 24"><path d="M3 19v-6h5V6h5v9h4V9h4"/></svg>',
  stepbr: '<svg viewBox="0 0 24 24"><path d="M3 19v-6h4M10 6h3v5M13 15v0h4V9h4"/></svg>',
  stepdia: '<svg viewBox="0 0 24 24"><path d="M3 19v-6h5V6h5v9h4V9h4"/><path d="M8 4l2 2-2 2-2-2zM13 13l2 2-2 2-2-2zM17 7l2 2-2 2-2-2z" fill="currentColor"/></svg>',
};
const LINE_TYPE_NAMES = [['line', 'Line'], ['linebr', 'Line with breaks'], ['step', 'Step line'], ['stepbr', 'Step line with breaks'], ['stepdia', 'Step line with diamonds']];
// the dropdown: Price line toggle, then the line types
function openLineTypeMenu(anchor, getStyle, set) {
  document.querySelector('.ltype-menu')?.remove();
  const st = getStyle();
  const menu = h('div', { class: 'ltype-menu', role: 'menu' });
  const toggle = h('button', { class: 'ltype-toggle' + (st.priceLine ? ' on' : ''), role: 'menuitemcheckbox', 'aria-checked': String(st.priceLine), onclick: () => {
    const on = !getStyle().priceLine;
    set('priceLine', on);
    toggle.classList.toggle('on', on);
    toggle.setAttribute('aria-checked', String(on));
  } }, h('span', {}, 'Price line'), h('i', { class: 'switch' }));
  menu.appendChild(toggle);
  menu.appendChild(h('div', { class: 'ltype-sep' }));
  for (const [k, name] of LINE_TYPE_NAMES) {
    const item = h('button', { class: 'ltype-item' + (k === st.type ? ' on' : ''), role: 'menuitemradio', 'aria-checked': String(k === st.type), onclick: () => { set('type', k); close(); } });
    item.innerHTML = LINE_TYPE_ICONS[k];
    item.append(name);
    menu.appendChild(item);
  }
  const r = anchor.getBoundingClientRect();
  menu.style.left = Math.min(r.left, window.innerWidth - 240) + 'px';
  menu.style.top = (r.bottom + 4 + 260 > window.innerHeight ? Math.max(8, r.top - 264) : r.bottom + 4) + 'px';
  document.body.appendChild(menu);
  const away = (e) => { if (!menu.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) close(); };
  const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  function close() { menu.remove(); document.removeEventListener('mousedown', away, true); document.removeEventListener('keydown', esc, true); }
  setTimeout(() => { document.addEventListener('mousedown', away, true); document.addEventListener('keydown', esc, true); }, 0);
}

function openIndicatorSettings(slot, id) {
  const chart = slot.chart;
  const ind = chart.indicators.find((i) => i.id === id);
  if (!ind) return;
  const def = ind.def, orig = { params: { ...ind.params }, colors: { ...ind.colors }, styles: clone(ind.styles || {}) };
  const params = { ...ind.params }, colors = { ...ind.colors }, styles = clone(ind.styles || {});
  const apply = () => chart.updateIndicator(id, params, colors, styles);

  const inputsBox = h('div', { class: 'form' });
  // compute on another timeframe (not for volume, which belongs to the chart's own candles, or scripts)
  const tfOrig = ind.tf || null;
  if (!def.script && def.id !== 'vol' && !def.ext) {
    const IND_TFS = ['1m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1d', '3d', '1w', '1M'];
    const sel = h('select', {});
    const fill = () => {
      sel.innerHTML = '';
      sel.appendChild(h('option', { value: '' }, `Same as chart (${tfName(slot.tf)})`));
      const list = [...new Set([...IND_TFS, ...state.customTfs, ...(ind.tf ? [ind.tf] : [])])].sort(byLength);
      for (const tf of list) sel.appendChild(h('option', { value: tf, disabled: !slot.symbol.startsWith('CSV:') && !isDemo(slot.symbol) && !MD.supportsTf(slot.symbol, tf) }, tfName(tf)));
      sel.appendChild(h('option', { value: '__custom' }, 'Custom…'));
      sel.value = ind.tf || '';
    };
    const custom = h('input', { class: 'tf-custom', placeholder: 'e.g. 2D, 3H, 2W', spellcheck: 'false', hidden: true });
    const note = h('p', { class: 'muted tf-help' });
    const showNote = () => {
      note.textContent = ind.tf && ind.tf !== slot.tf
        ? `Calculated on ${tfName(ind.tf)} candles, whatever timeframe the chart shows. E.g. SMA 200 on 1D is the 200-day average on a 4H or a weekly chart.`
        : 'Calculate on another timeframe: e.g. pick 1D for a 200-day average that stays the same on 4H, weekly or any chart.';
    };
    const setTf = (tf) => { slot.setIndicatorTf(id, tf || null); fill(); showNote(); };
    sel.addEventListener('change', () => {
      if (sel.value === '__custom') { custom.hidden = false; custom.focus(); sel.value = ind.tf || ''; return; }
      custom.hidden = true;
      setTf(sel.value);
    });
    custom.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.stopPropagation();
      const tf = MD.normalizeTf(custom.value);
      if (!tf) { custom.classList.add('bad'); return; }
      custom.classList.remove('bad');
      addCustomTf(tf);
      custom.hidden = true;
      setTf(tf);
    });
    fill();
    showNote();
    inputsBox.appendChild(h('label', {}, h('span', {}, 'Timeframe'), h('span', { class: 'tf-pick' }, sel, custom)));
    inputsBox.appendChild(note);
  }
  for (const inp of def.inputs) {
    let ctl;
    if (inp.type === 'source' || inp.type === 'select') {
      ctl = h('select', {}, (inp.type === 'source' ? IND.SOURCES : inp.options).map((o) => h('option', { value: o, selected: params[inp.key] === o }, o === '' ? 'Chart' : o)));
      ctl.addEventListener('change', () => { params[inp.key] = ctl.value; apply(); });
    } else if (inp.type === 'text') { // Pine Script text inputs (sessions, symbols, dates)
      ctl = h('input', { type: 'text', value: params[inp.key] ?? '' });
      ctl.addEventListener('change', () => { params[inp.key] = ctl.value; apply(); });
    } else if (inp.type === 'color') { // Pine Script input.color
      ctl = h('input', { type: 'color', value: toHex(params[inp.key] || inp.def || '#2962FF') });
      ctl.addEventListener('input', () => { params[inp.key] = ctl.value; apply(); });
    } else {
      ctl = h('input', { type: 'number', value: params[inp.key], min: inp.min, max: inp.max, step: inp.step || (inp.type === 'int' ? 1 : 'any') });
      ctl.addEventListener('input', () => {
        let v = inp.type === 'int' ? Math.round(+ctl.value) : +ctl.value;
        if (!isFinite(v) || ctl.value === '') return;
        if (inp.min != null) v = Math.max(inp.min, v);
        if (inp.max != null) v = Math.min(inp.max, v);
        params[inp.key] = v;
        apply();
      });
    }
    inputsBox.appendChild(h('label', {}, h('span', {}, inp.label), ctl));
  }
  if (!def.inputs.length) inputsBox.appendChild(h('p', { class: 'muted' }, 'This indicator has no inputs.'));

  const styleBox = h('div', { class: 'form' });
  // a color with an opacity slider (0% invisible … 100% solid)
  const colorCtl = (key, fallback) => {
    const cur = colors[key] || fallback;
    const ci = h('input', { type: 'color', value: toHex(cur), title: 'Color' });
    const op = h('input', { type: 'range', min: 0, max: 100, step: 1, value: Math.round(alphaOf(cur) * 100), class: 'op-slider', title: 'Opacity' });
    const pct = h('span', { class: 'op-val' }, op.value + '%');
    const upd = () => { colors[key] = applyAlpha(ci.value, +op.value / 100); pct.textContent = op.value + '%'; apply(); };
    ci.addEventListener('input', upd);
    op.addEventListener('input', upd);
    return h('span', { class: 'color-ctl' }, ci, op, pct);
  };
  const colorRow = (label, key, fallback) => {
    styleBox.appendChild(h('label', {}, h('span', {}, label), colorCtl(key, fallback)));
  };
  // lines: color, thickness 1-4 and line type (Line, Step line…, with a price line option)
  const lineRow = (pl) => {
    const st = styles[pl.key] || (styles[pl.key] = {});
    const cur = () => chart.plotStyle({ styles, colors }, pl);
    const set = (k, v) => { st[k] = v; apply(); };
    const kids = [];
    if (!pl.dynamic) kids.push(colorCtl(pl.key, pl.color));
    const grade = cur().grade || (cur().width <= 1.5 ? 1 : Math.min(4, Math.round(cur().width)));
    const widths = h('span', { class: 'seg', role: 'radiogroup', 'aria-label': 'Thickness' });
    for (const g of [1, 2, 3, 4]) {
      const b = h('button', { class: 'seg-btn' + (g === grade ? ' on' : ''), title: `Thickness ${g}`, 'aria-checked': String(g === grade), role: 'radio', onclick: () => {
        set('width', g);
        for (const x of widths.children) x.classList.toggle('on', x === b);
      } }, h('i', { class: 'seg-line', style: `height:${[1, 2, 3, 4][g - 1]}px` }));
      widths.appendChild(b);
    }
    const typeBtn = h('button', { class: 'ltype-btn', title: 'Line style', 'aria-haspopup': 'menu' });
    const showType = () => { typeBtn.innerHTML = LINE_TYPE_ICONS[cur().type] + '<span class="caret"></span>'; };
    typeBtn.addEventListener('click', (e) => { e.preventDefault(); openLineTypeMenu(typeBtn, () => cur(), (k, v) => { set(k, v); showType(); }); });
    showType();
    kids.push(widths, typeBtn);
    styleBox.appendChild(h('div', { class: 'style-row' }, h('span', {}, pl.name), h('span', { class: 'style-ctl' }, kids)));
  };
  for (const pl of def.plots) {
    if (pl.palette) pl.palette.forEach((c, k) => colorRow(`${pl.name} ${def.id === 'vol' ? (k ? 'down' : 'up') : '#' + (k + 1)}`, `${pl.key}.${k}`, c));
    else if ((pl.style || 'line') === 'line') lineRow(pl);
    else if (!pl.dynamic) colorRow(pl.style === 'mark' ? `${pl.name} marker` : pl.name, pl.key, pl.color);
  }
  for (const f of def.fills || []) {
    if (f.dynamic) continue;
    colorRow(f.colorDown ? 'Fill (up)' : 'Background fill', f.key, f.color);
    if (f.colorDown) colorRow('Fill (down)', f.key + 'Down', f.colorDown);
  }
  if (def.bandFill) colorRow('Band fill', 'band', def.bandColor || chart.theme.band);
  for (const c of def.colors || []) colorRow(c.name, c.key, c.color);
  if (def.plots.some((pl) => pl.dynamic) || (def.fills || []).some((f) => f.dynamic)) styleBox.appendChild(h('p', { class: 'muted' }, 'Some colors are set bar by bar by the script.'));

  const tabs = h('div', { class: 'tabs' });
  const panes = [['Inputs', inputsBox], ['Style', styleBox]];
  const body = h('div', {}, tabs, inputsBox, styleBox);
  styleBox.hidden = true;
  for (const [name, box] of panes) {
    const t = h('button', { class: 'tab' + (box === inputsBox ? ' active' : ''), onclick: () => {
      for (const [, b] of panes) b.hidden = b !== box;
      for (const x of tabs.children) x.classList.toggle('active', x === t);
    } }, name);
    tabs.appendChild(t);
  }
  let committed = false;
  const footer = [
    h('button', { class: 'btn ghost', onclick: () => {
      Object.assign(params, IND.defaults(def));
      for (const k of Object.keys(colors)) delete colors[k];
      for (const k of Object.keys(styles)) delete styles[k];
      apply();
      slot.setIndicatorTf(id, null);
      openIndicatorSettings(slot, id);
    } }, 'Defaults'),
    def.script ? h('button', { class: 'btn ghost', onclick: () => { committed = true; slot.persistIndicators(); openScriptEditor(def.scriptId); } }, 'Edit script') : null,
    h('span', { class: 'spacer' }),
    h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'),
    h('button', { class: 'btn primary', onclick: () => { committed = true; slot.persistIndicators(); closeModal(); } }, 'OK'),
  ];
  const m = openModal(def.name, body, {
    footer, wide: true,
    onClose: () => { if (!committed) { chart.updateIndicator(id, orig.params, orig.colors, orig.styles); if ((ind.tf || null) !== tfOrig) slot.setIndicatorTf(id, tfOrig); } },
  });
}
