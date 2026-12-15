/* Baizak Charts — News and the economic calendar (Market window tabs), event flags on the charts' time
 * axis, and reminders before events. The data comes through the alert server (js/news.js).
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

state.cal = { impact: 'High', ccy: ['USD'], onChart: 'Off', lead: 10, ...(state.cal || {}) };
// event flags on charts are off unless you turn them on (they were on by default in 1.50–1.51)
if (!state.cal.offByDefault) { state.cal.onChart = 'Off'; state.cal.offByDefault = true; }
const CAL_CCY = ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'CAD', 'AUD', 'NZD', 'CHF'];
const news = { cal: null, calAt: 0, reminders: [] };
const needServerMsg = (what) => h('p', { class: 'muted' }, `${what} come through the alert server: use the Windows or Mac app, or run node server.js and open the app from it.`);
const agoText = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 3600 ? Math.max(1, Math.round(s / 60)) + 'm' : s < 86400 ? Math.round(s / 3600) + 'h' : Math.round(s / 86400) + 'd'; };

async function loadCalendar(force) {
  if (!srv.connected) return null;
  if (!force && news.cal && Date.now() - news.calAt < 20 * 60e3) return news.cal;
  try { news.cal = await srvApi('GET', '/api/calendar'); news.calAt = Date.now(); } catch (e) { if (!news.cal) throw e; }
  return news.cal;
}
// the flags on every chart's time axis
async function syncChartEvents() {
  const want = state.cal.onChart;
  let list = [];
  if (want !== 'Off' && srv.connected) {
    try {
      const cal = await loadCalendar();
      const imp = want === 'High' ? ['High'] : ['High', 'Medium'];
      list = (cal || []).filter((e) => imp.includes(e.impact) && state.cal.ccy.includes(e.country));
    } catch (e) { list = []; }
  }
  for (const s of slots) s.chart.setEvents(list);
}
setInterval(syncChartEvents, 30 * 60e3);

function marketNews(box) {
  if (!srv.connected) { box.append(needServerMsg('News headlines')); return; }
  const coin = (active && DV.coinOf(active.symbol)) || 'BTC';
  box.append(h('p', { class: 'muted' }, 'Loading headlines…'));
  srvApi('GET', '/api/news?coin=' + encodeURIComponent(coin)).then((n) => {
    const row = (x) => h('a', { class: 'news-row', href: x.link, target: '_blank', rel: 'noopener', onclick: (e) => { e.preventDefault(); openLink(x.link); } },
      h('span', { class: 'muted news-meta' }, `${agoText(x.t)} · ${x.source}`), h('span', { class: 'news-title' }, x.title));
    box.replaceChildren(
      n.about.length ? h('div', { class: 'menu-label' }, `About ${coin}`) : h('p', { class: 'muted' }, `No recent headlines about ${coin}.`),
      ...n.about.map(row),
      h('div', { class: 'menu-label' }, 'Latest crypto news'),
      ...n.latest.map(row),
      h('p', { class: 'muted small' }, 'From the public news feeds of CoinDesk, Cointelegraph and Decrypt. Links open in your browser.'));
  }, (e) => box.replaceChildren(h('p', { class: 'err' }, 'Couldn\'t load the news: ' + e.message)));
}

function marketCalendar(box) {
  if (!srv.connected) { box.append(needServerMsg('Economic events')); return; }
  const C = state.cal;
  const impSel = h('select', {}, [['High', 'High impact'], ['Medium', 'High and medium'], ['All', 'All events']].map(([v, l]) => h('option', { value: v, selected: C.impact === v }, l)));
  const chartSel = h('select', { title: 'Flags on the charts\' time axis' }, [['Off', 'Not on charts'], ['High', 'High impact on charts'], ['Medium', 'High and medium on charts']].map(([v, l]) => h('option', { value: v, selected: C.onChart === v }, l)));
  const ccy = h('div', { class: 'cal-ccy' }, CAL_CCY.map((c) => {
    const b = h('button', { class: 'scr-pin' + (C.ccy.includes(c) ? ' on' : ''), onclick: () => { C.ccy = C.ccy.includes(c) ? C.ccy.filter((x) => x !== c) : [...C.ccy, c]; save(); render(); syncChartEvents(); } }, c);
    return b;
  }));
  const list = h('div', { class: 'cal-list' });
  impSel.addEventListener('change', () => { C.impact = impSel.value; save(); render(); });
  chartSel.addEventListener('change', () => { C.onChart = chartSel.value; save(); syncChartEvents(); });
  box.append(h('div', { class: 'mk-bar' }, impSel, chartSel, ccy), list);
  let cal = null;
  const remind = async (e, btn) => {
    try {
      const d = new Date(e.t);
      const r = await srvApi('POST', '/api/reminders', { t: e.t, title: `${e.country} ${e.title}`, lead: C.lead, info: [e.forecast && 'forecast ' + e.forecast, e.previous && 'previous ' + e.previous].filter(Boolean).join(', ') });
      news.reminders.push(r);
      btn.textContent = '🔔 Set'; btn.disabled = true;
      toast(`You'll be reminded ${C.lead} minutes before ${e.title} (${d.toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })}), also on your phone or in chat if notifications are set up.`, 'info', 5000);
    } catch (err) { toast(err.message, 'error'); }
  };
  const render = () => {
    if (!cal) return;
    const imp = C.impact === 'High' ? ['High'] : C.impact === 'Medium' ? ['High', 'Medium'] : null;
    const rows = cal.filter((e) => (!imp || imp.includes(e.impact)) && C.ccy.includes(e.country));
    const set = new Set(news.reminders.map((r) => r.t + '|' + r.title));
    let day = '';
    const out = [];
    for (const e of rows) {
      const d = new Date(e.t), dk = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
      if (dk !== day) { day = dk; out.push(h('div', { class: 'menu-label' }, dk)); }
      const past = e.t < Date.now(), has = set.has(e.t + '|' + e.country + ' ' + e.title);
      const btn = h('button', { class: 'btn small-btn', disabled: past || has, title: `A notification ${C.lead} minutes before` }, has ? '🔔 Set' : past ? '' : 'Remind me');
      btn.addEventListener('click', () => remind(e, btn));
      out.push(h('div', { class: 'cal-row' + (past ? ' past' : '') },
        h('span', { class: 'cal-time' }, d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })),
        h('span', { class: 'cal-imp ' + e.impact.toLowerCase(), title: e.impact + ' impact' }),
        h('b', { class: 'cal-ccy-tag' }, e.country), h('span', { class: 'cal-title' }, e.title),
        h('span', { class: 'muted cal-num' }, e.forecast ? 'F ' + e.forecast : ''), h('span', { class: 'muted cal-num' }, e.previous ? 'P ' + e.previous : ''),
        past ? h('span', {}) : btn));
    }
    list.replaceChildren(...(out.length ? out : [h('p', { class: 'muted' }, 'No events for these currencies and impact this week.')]),
      h('p', { class: 'muted small' }, 'This week\'s events from ForexFactory\'s public calendar, in your time zone. F: forecast, P: previous.'));
  };
  list.append(h('p', { class: 'muted' }, 'Loading the calendar…'));
  Promise.all([loadCalendar(true), srvApi('GET', '/api/reminders').catch(() => [])]).then(([c, rem]) => { cal = c || []; news.reminders = rem; render(); }, (e) => list.replaceChildren(h('p', { class: 'err' }, 'Couldn\'t load the calendar: ' + e.message)));
}
