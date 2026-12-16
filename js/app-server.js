/* Baizak Charts — Update notices, the alert server connection and the marker alert engine.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ---- "a new version is available": compare with the latest release on GitHub
// Only where the version is known: the Windows app, or the page served by node server.js.
// the repository is being renamed from candela to baizak-charts: ask under the new name, then the old one
const RELEASES = 'https://github.com/EigenLayerovich/candela/releases/latest';
const RELEASES_APIS = ['https://api.github.com/repos/EigenLayerovich/baizak-charts/releases/latest', 'https://api.github.com/repos/EigenLayerovich/candela/releases/latest'];
const verNum = (v) => String(v || '').replace(/^v/, '').split('.').map((x) => parseInt(x, 10) || 0);
const newer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
let updateShown = null;
async function checkForUpdate() {
  const desktop = window.candelaDesktop && window.candelaDesktop.version;
  const mine = desktop || srv.appVersion;
  if (!mine || PREVIEW) return;
  let rel;
  for (const url of RELEASES_APIS) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/vnd.github+json' } });
      if (r.ok) { rel = await r.json(); break; }
    } catch (e) { return; } // offline: try again later
  }
  if (!rel) return;
  const latest = String(rel.tag_name || '').replace(/^v/, '');
  if (!latest || !newer(latest, mine) || updateShown === latest) return;
  // the desktop app updates itself: it downloads the new version in the background and says when it's ready
  const U = desktop && window.candelaDesktop.update;
  // (Windows only: a Mac app never fetches or installs an update by itself, see desktop/main.js)
  if (U && U.mode === 'install' && U.auto) { updateShown = latest; U.start(latest).then(renderUpdateState); return; }
  if (lsGet('candela.skipVersion') === latest) return;
  updateShown = latest;
  showUpdateNotice(latest, mine, rel, !!desktop);
}
function showUpdateNotice(latest, mine, rel, desktop) {
  document.querySelector('.update-note')?.remove();
  const close = () => note.remove();
  // what changed since your version: the release notes' "## New in x.y.z" / "## In x.y.z" sections, as plain text
  const notes = String(rel.body || '').split(/\n(?=## )/).map((sec) => sec.trim())
    .filter((sec) => { const m = /^## (?:New in|In) v?([\d.]+)/i.exec(sec); return m && newer(m[1], mine); })
    .map((sec) => sec.replace(/^## (?:New in|In) v?([\d.]+)/i, '$1:')).join('\n').replace(/\*/g, '').trim();
  const note = h('div', { class: 'update-note', role: 'status' },
    h('div', { class: 'update-head' }, h('b', {}, `Baizak Charts ${latest} is available`), h('span', { class: 'muted' }, ` (you have ${mine})`),
      h('button', { class: 'icon-btn', title: 'Later', onclick: close }, '✕')),
    notes ? h('div', { class: 'update-notes' }, notes) : null,
    h('p', { class: 'muted' }, desktop
      ? (window.candelaDesktop.platform === 'ios' ? 'On your Mac: get the new files (git pull), open ios/BaizakCharts.xcodeproj in Xcode, connect the iPhone and press Run. Your charts are kept.'
        : window.candelaDesktop.platform === 'darwin' ? 'Download the .dmg, quit Baizak Charts (⌘Q), and drag the new version into Applications. Your charts and alerts are kept.'
        : 'Download it, quit Baizak Charts from the tray icon, and run the new file. Your charts and alerts are kept.')
      : 'To update, get the new files (git pull, or download them again) and restart node server.js.'),
    h('div', { class: 'update-btns' },
      h('button', { class: 'btn ghost', onclick: () => { lsSet('candela.skipVersion', latest); close(); } }, 'Skip this version'),
      h('button', { class: 'btn ghost', onclick: close }, 'Later'),
      h('button', { class: 'btn primary', onclick: () => { window.open(rel.html_url || RELEASES, '_blank', 'noopener'); } }, desktop ? 'Download' : 'Open release')));
  document.body.appendChild(note);
  // the desktop app can fetch (and on Windows install) the update itself
  const U = desktop && window.candelaDesktop.update && window.candelaDesktop.update.mode ? window.candelaDesktop.update : null;
  if (!U) return;
  updateNote = { latest, mine, rel };
  const hint = note.querySelector('p.muted'), btns = note.querySelector('.update-btns');
  hint.textContent = U.mode === 'download' ? 'Baizak Charts downloads the new version and opens it: drag it into Applications and replace the old one. Because the app isn\'t notarized by Apple, macOS asks you to confirm the first time it opens. Your charts and alerts are kept.'
    : 'Baizak Charts downloads it, then restarts on the new version. Your charts and alerts are kept.';
  btns.lastElementChild.replaceWith(h('button', { class: 'btn primary', onclick: () => U.start(latest) }, U.mode === 'download' ? 'Download update' : 'Update now'));
  U.state().then(renderUpdateState);
}
// progress of a download started from the notice (the notice comes back if it was closed meanwhile)
let updateNote = null;
let updateAsked = false; // "Check for updates": show progress and "you have the latest" too
function renderUpdateState(u) {
  const U = window.candelaDesktop && window.candelaDesktop.update;
  if (!U || !u) return;
  if (u.state === 'none') { if (updateAsked) { updateAsked = false; toast(`You have the latest version (${window.candelaDesktop.version}).`, 'info', 3500); } document.querySelector('.update-note')?.remove(); return; }
  if (!updateNote) {
    if (u.state !== 'ready' && !updateAsked) return; // automatic updates: only "ready" needs you
    updateNote = { latest: u.version || '', mine: window.candelaDesktop.version, rel: { html_url: RELEASES, body: '' } };
  }
  if (u.version) updateNote.latest = u.version;
  let note = document.querySelector('.update-note');
  if (!note) { if (u.state !== 'ready' && !updateAsked) return; showUpdateNotice(updateNote.latest, updateNote.mine, updateNote.rel, true); note = document.querySelector('.update-note'); if (!note) return; }
  const head = note.querySelector('.update-head b');
  const hint = note.querySelector('p.muted'), btns = note.querySelector('.update-btns');
  let bar = note.querySelector('.update-progress');
  if (u.state === 'downloading' || u.state === 'checking') {
    if (!bar) { bar = h('div', { class: 'update-progress' }, h('i', {})); hint.after(bar); }
    bar.firstChild.style.width = (u.percent || 0) + '%';
    hint.textContent = u.state === 'checking' ? 'Getting the update…' : `Downloading ${u.version || ''}… ${u.percent || 0}%`;
    btns.lastElementChild.disabled = true;
  } else if (u.state === 'ready') {
    if (bar) bar.remove();
    updateAsked = false;
    if (head && !u.manual) head.textContent = `Baizak Charts ${u.version} is ready`;
    hint.textContent = u.manual ? 'The new version opened in Finder: drag Baizak Charts into Applications and choose Replace, then quit (⌘Q) and open it again.'
      : `Downloaded. Restart now to finish (it takes a few seconds; your charts and alerts are kept)${U.auto ? ', or keep working: it installs when you quit Baizak Charts' : ''}.`;
    btns.lastElementChild.replaceWith(h('button', { class: 'btn primary', onclick: () => U.install() }, u.manual ? 'Show it again' : 'Restart now'));
    const skip = btns.querySelector('.btn.ghost');
    if (skip && /Skip/.test(skip.textContent)) skip.remove();
  } else if (u.state === 'error') {
    if (bar) bar.remove();
    updateAsked = false;
    hint.textContent = u.message || 'The update failed.';
    btns.lastElementChild.replaceWith(h('button', { class: 'btn primary', onclick: () => window.open(updateNote.rel.html_url || RELEASES, '_blank', 'noopener') }, 'Download from GitHub'));
  }
}
if (window.candelaDesktop && window.candelaDesktop.update && window.candelaDesktop.update.onChange) window.candelaDesktop.update.onChange(renderUpdateState);
// Help → Check for updates
async function checkUpdatesNow() {
  const U = window.candelaDesktop && window.candelaDesktop.update;
  if (U && U.mode) {
    updateAsked = true;
    const u = await U.state();
    if (u && (u.state === 'ready' || u.state === 'downloading' || u.state === 'checking')) { renderUpdateState(u); return; }
    renderUpdateState(await U.start(''));
    return;
  }
  updateShown = null;
  const before = document.querySelector('.update-note');
  await checkForUpdate();
  if (!document.querySelector('.update-note') || document.querySelector('.update-note') === before) toast('You have the latest version.', 'info', 3500);
}

// ---- alert server (server.js): runs alerts with the browser closed
// When the app is opened from the Baizak Charts server, alerts on live symbols are handed to it and this
// tab stops checking them itself (no double alerts). If the server goes away, this tab takes over
// until it is back, then reports what happened in the meantime.
const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const lsSet = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* ignore */ } };
const srv = { available: false, connected: false, lost: false, needsToken: false, es: null, channels: [], events: [], screens: [], get token() { return MD.serverToken(); } };
const servedByServer = (a) => srv.connected && a.server;

async function srvApi(method, p, body) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (srv.token) headers.authorization = 'Bearer ' + srv.token;
  const r = await fetch(p, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'HTTP ' + r.status), { status: r.status });
  return j;
}

async function probeServer() {
  if (PREVIEW || location.protocol === 'file:') return renderServerStatus();
  // the alert server marks the page it serves; with any other web server there is nothing to ask
  const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (nav && Array.isArray(nav.serverTiming) && !nav.serverTiming.some((e) => e.name === 'candela')) return renderServerStatus();
  let r;
  try { r = await fetch('/api/status', { headers: srv.token ? { authorization: 'Bearer ' + srv.token } : {} }); } catch (e) { return renderServerStatus(); }
  if (r.status === 401) { srv.available = true; srv.needsToken = true; return renderServerStatus(); }
  const j = r.ok ? await r.json().catch(() => null) : null;
  if (!j || j.app !== 'candela-alert-server') return renderServerStatus(); // served by a plain web server
  if (j.needsToken) { srv.available = true; srv.needsToken = true; return renderServerStatus(); } // (no token yet, or a wrong one)
  srv.available = true;
  srv.needsToken = false;
  if (j.appVersion) { srv.appVersion = j.appVersion; checkForUpdate(); }
  MD.setProxy('/api/proxy');
  openServerEvents();
}

// EventSource can't send the token in a header, and it must not go in the address: a short-lived ticket
// opens the stream. If the stream closes for good (the ticket ran out before a reconnect, or the server
// restarted), a new ticket opens it again.
let srvReopen = null;
async function openServerEvents() {
  clearTimeout(srvReopen);
  if (srv.es) srv.es.close();
  let tk;
  try { tk = (await srvApi('POST', '/api/ticket', {})).ticket; } catch (e) {
    if (e.status === 401) { srv.needsToken = true; renderServerStatus(); return; }
    if (srv.connected) onServerLost();
    srvReopen = setTimeout(probeServer, 10000);
    return;
  }
  const es = (srv.es = new EventSource('/api/events?cid=' + AI_CID + '&ticket=' + encodeURIComponent(tk)));
  es.addEventListener('mcp', (e) => handleAiRequest(JSON.parse(e.data))); // the AI connector (app-ai.js)
  es.addEventListener('state', (e) => {
    const d = JSON.parse(e.data);
    if (!srv.connected) onServerConnected(d); else applyServerState(d);
  });
  es.addEventListener('fired', (e) => {
    const ev = JSON.parse(e.data);
    srv.events.unshift(ev);
    logAlert(ev.message, state.alerts.find((x) => x.id === ev.alertId) || null, ev.id, ev.t);
    if (ev.expired) { toast(ev.message, 'info', 5000); return; }
    notify(ev.message, { fromServer: true });
  });
  es.onerror = () => {
    if (srv.connected) onServerLost();
    if (es.readyState === EventSource.CLOSED && srv.es === es) { clearTimeout(srvReopen); srvReopen = setTimeout(probeServer, 5000); }
  };
}

const toServer = (a) => {
  const { server, dirty, paused, ...rest } = a;
  return rest;
};

let serverSyncing = false;
async function onServerConnected(d) {
  if (serverSyncing) return;
  serverSyncing = true;
  const wasLost = srv.lost;
  let uploaded = 0;
  try {
    // scripts first, so marker alerts can find them
    await srvApi('PUT', '/api/scripts', { scripts: state.scripts.map(({ id, name, code }) => ({ id, name: name || 'Untitled', code })) });
    if (state.stocks.key) await srvApi('PUT', '/api/settings', { twelveData: state.stocks }).catch(() => {});
    for (const id of state.serverScriptDeletes) await srvApi('DELETE', '/api/scripts/' + id).catch(() => {});
    for (const id of state.serverDeletes) await srvApi('DELETE', '/api/alerts/' + id).catch(() => {});
    state.serverScriptDeletes = [];
    state.serverDeletes = [];
    // after a restore: the screener alerts this server had make way for the ones in the backup
    if (state.screenWipe) { for (const r of d.screens || []) await srvApi('DELETE', '/api/screens/' + r.id).catch(() => {}); state.screenWipe = false; save(); }
    // screener alerts made in this tab move to the server (it runs them around the clock)
    for (const r of [...(state.screenAlerts || [])]) {
      try { await srvApi('POST', '/api/screens', r); state.screenAlerts = state.screenAlerts.filter((x) => x !== r); } catch (e) { /* stays here */ }
    }
    const remote = new Set(d.alerts.map((a) => a.id));
    for (const a of state.alerts) {
      if (!AL.serverEligible(a)) continue;
      if (!a.server) {
        // created in the browser (before the server ran, or while it was away): hand it over
        try { await srvApi('POST', '/api/alerts', toServer(a)); uploaded++; } catch (e) { /* stays in this tab */ }
      } else if (a.dirty && remote.has(a.id)) {
        await srvApi('PATCH', '/api/alerts/' + a.id, { active: a.active, fires: a.fires, lastBarT: a.lastBarT, lastFired: a.lastFired, triggeredAt: a.triggeredAt }).catch(() => {});
      }
    }
    srv.connected = true;
    srv.lost = false;
    setTimeout(() => typeof syncChartEvents === 'function' && syncChartEvents(), 500); // calendar flags on the charts (app-news.js)
    if (window.CandelaWhales) window.CandelaWhales.via = (coin) => srvApi('GET', '/api/hl/whales?coin=' + encodeURIComponent(coin)); // the server keeps the 40 MB leaderboard
    applyServerState(await srvApi('GET', '/api/state'));
    if (uploaded) toast(`${uploaded} alert${uploaded > 1 ? 's' : ''} moved to the alert server: they keep running with the browser closed.`, 'info', 6000);
    else if (wasLost) toast('Alert server is back. It runs your alerts again.', 'info', 3500);
    if (!srv.channels.length && state.alerts.some((a) => a.server && a.active)) toast('Set up phone or chat notifications so you hear about alerts when the browser is closed: Alerts → Server.', 'warn', 8000);
  } catch (e) {
    if (e.status === 401) { srv.needsToken = true; srv.es && srv.es.close(); }
  } finally {
    serverSyncing = false;
    renderServerStatus();
    syncMarkerFeeds();
  }
}

function applyServerState(d) {
  srv.channels = d.channels || [];
  srv.screens = d.screens || [];
  if (document.getElementById('scrAlertList')) renderScreenAlerts();
  for (const ev of d.events || []) logAlert(ev.message, state.alerts.find((x) => x.id === ev.alertId) || null, ev.id, ev.t); // fired while this tab was closed
  srv.events = d.events || srv.events;
  const ids = new Set(d.alerts.map((a) => a.id));
  // keep browser-only alerts (simulated/CSV data, or not accepted by the server), replace the rest
  const local = state.alerts.filter((a) => !a.server && !ids.has(a.id));
  state.alerts = [...local, ...d.alerts.map((a) => ({ ...a, server: true }))].sort((x, y) => (x.created || 0) - (y.created || 0));
  save();
  refreshAlerts();
  syncMarkerFeeds();
  startTickers();
}

function onServerLost() {
  srv.connected = false;
  if (window.CandelaWhales) window.CandelaWhales.via = null;
  srv.lost = true;
  renderServerStatus();
  refreshAlerts();
  // this tab takes over until the server is back (EventSource reconnects by itself)
  syncMarkerFeeds();
  startTickers();
  toast('Alert server unreachable. Alerts run in this tab until it is back.', 'warn', 6000);
}

// new alert: hand it to the server when possible, otherwise it runs in this tab
async function registerAlert(a) {
  save();
  refreshAlerts();
  if (srv.connected && AL.serverEligible(a)) {
    try {
      const saved = await srvApi('POST', '/api/alerts', toServer(a));
      const i = state.alerts.indexOf(a);
      if (i >= 0 && !state.alerts.some((x) => x !== a && x.id === saved.id)) state.alerts[i] = { ...saved, server: true };
      else if (i >= 0) state.alerts.splice(i, 1); // the server's copy already arrived
    } catch (e) {
      toast(`The alert server did not take this alert (${e.message}). It runs in this tab only.`, 'warn', 6000);
    }
  }
  save();
  refreshAlerts();
  syncMarkerFeeds();
  startTickers();
}

function deleteAlert(a) {
  state.alerts = state.alerts.filter((x) => x !== a);
  if (a.server) {
    if (srv.connected) srvApi('DELETE', '/api/alerts/' + a.id).catch(() => state.serverDeletes.push(a.id));
    else state.serverDeletes.push(a.id);
  }
  save();
  refreshAlerts();
  syncMarkerFeeds();
}

function pushStockKeyToServer() {
  if (srv.connected) srvApi('PUT', '/api/settings', { twelveData: state.stocks }).catch(() => {});
}
function pushScriptToServer(sc) {
  if (srv.connected) srvApi('PUT', '/api/scripts/' + sc.id, { name: sc.name || 'Untitled', code: sc.code }).catch(() => {});
}
function deleteScriptOnServer(id) {
  if (srv.connected) srvApi('DELETE', '/api/scripts/' + id).catch(() => state.serverScriptDeletes.push(id));
  else if (srv.available) state.serverScriptDeletes.push(id);
}

function renderServerStatus() {
  const btn = $('#serverBtn');
  if (!btn) return;
  let label, cls, title;
  if (srv.connected) {
    label = srv.channels.length ? 'Server' : 'Server · no notifications';
    cls = srv.channels.length ? 'ok' : 'warn';
    title = srv.channels.length ? `Alerts run on the Baizak Charts server, even with the browser closed. Notifications: ${srv.channels.join(', ')}.` : 'Alerts run on the server, but no phone/chat notifications are set up yet.';
  } else if (srv.needsToken) { label = 'Server · sign in'; cls = 'warn'; title = 'The alert server needs its access token.'; }
  else if (srv.lost) { label = 'Server offline'; cls = 'bad'; title = 'Cannot reach the alert server. Alerts run in this tab until it is back.'; }
  else { label = 'This tab only'; cls = ''; title = 'Alerts run while this page is open. Run the Baizak Charts server to keep them going with the browser closed.'; }
  btn.className = 'srv-pill ' + cls;
  btn.textContent = label;
  btn.title = title;
}

function openServerDialog() {
  const body = h('div', { class: 'form srv-dialog' });
  const footer = [h('span', { class: 'spacer' })];
  let m;
  if (srv.needsToken) {
    const input = h('input', { type: 'password', id: 'srvToken', class: 'search', placeholder: 'Access key', autocomplete: 'off' });
    body.append(h('p', {}, 'The Baizak Charts server needs its access key. It is printed when the server starts (and kept in access-key.txt next to its data), or it is the CANDELA_TOKEN you started it with. This browser remembers it.'), input);
    footer.push(h('button', { class: 'btn primary', onclick: () => { lsSet('candela.serverToken', input.value.trim()); m.close(); probeServer(); } }, 'Connect'));
    m = openModal('Alert server', body, { footer });
    input.focus();
    return;
  }
  if (!srv.connected) {
    body.append(
      h('p', {}, srv.lost
        ? 'The alert server stopped responding. Your alerts run in this tab for now, and the server takes them back when it returns.'
        : PREVIEW ? 'The hosted preview cannot use the alert server. Download the app to run it on your computer.'
          : 'Right now alerts only run while this page is open. Baizak Charts comes with a small server that keeps them running with the browser closed and sends them to your phone (ntfy), Telegram or a webhook (Discord, Slack…).'),
      h('div', { class: 'srv-steps' },
        h('b', {}, 'To start it'),
        h('ol', {},
          h('li', {}, 'Install Node.js 18 or newer (nodejs.org).'),
          h('li', {}, 'In the folder with server.js run:  ', h('code', {}, 'node server.js')),
          h('li', {}, 'Open ', h('code', {}, 'http://localhost:8000'), ' (instead of the address you use now).'))),
      h('p', { class: 'muted' }, 'Your existing alerts and scripts move to the server automatically. Keep the server running (it can run in the background or as a service; see the README).'));
    footer.push(h('button', { class: 'btn primary', onclick: () => m.close() }, 'OK'));
    m = openModal('Alert server', body, { footer });
    return;
  }
  // connected: notification settings
  const field = (id, label, value, placeholder, type = 'text') => {
    const input = h('input', { id, type, value: value || '', placeholder, autocomplete: 'off', spellcheck: 'false' });
    return [h('label', { for: id }, h('span', {}, label), input), input];
  };
  const resultBox = h('div', { class: 'srv-results' });
  const evBox = h('div', { class: 'srv-events' });
  m = openModal('Alert server', body, { wide: true, footer });
  body.append(h('p', { class: 'srv-ok' }, '● Connected. Alerts on live symbols run here even with the browser closed.'), h('p', { class: 'muted' }, 'Loading settings…'));
  srvApi('GET', '/api/settings').then((st) => {
    body.innerHTML = '';
    const [ntfyRow, ntfyTopic] = field('ntfyTopic', 'Topic', st.ntfy.topic, 'e.g. candela-7f3k2q9x');
    const gen = h('button', { class: 'btn small-btn', onclick: () => { ntfyTopic.value = 'candela-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join(''); } }, 'Make one up');
    ntfyRow.appendChild(gen);
    const [ntfySrvRow, ntfyServer] = field('ntfyServer', 'Server', st.ntfy.server, 'https://ntfy.sh');
    const [tgTokRow, tgToken] = field('tgToken', 'Bot token', st.telegram.token, '123456:ABC…', 'password');
    const [tgChatRow, tgChat] = field('tgChat', 'Chat ID', st.telegram.chatId, 'e.g. 123456789');
    const [whRow, whUrl] = field('whUrl', 'URL', st.webhook.url, 'https://example.com/hook');
    const [dcRow, dcUrl] = field('dcUrl', 'Webhook URL', (st.discord || {}).url || '', 'https://discord.com/api/webhooks/…');
    const [slRow, slUrl] = field('slUrl', 'Webhook URL', (st.slack || {}).url || '', 'https://hooks.slack.com/services/…');
    const section = (title, hint, ...rows) => h('fieldset', { class: 'srv-sec' }, h('legend', {}, title), h('p', { class: 'muted' }, hint), ...rows);
    body.append(
      h('p', { class: 'srv-ok' }, '● Connected. Alerts on live symbols run on the server even with the browser closed.'),
      section('Phone push: ntfy', 'Free, no account. Install the ntfy app (Android, iPhone) or open ntfy.sh, and subscribe to the same topic. Anyone who knows the topic name can read it, so use something hard to guess.', ntfyRow, ntfySrvRow),
      section('Telegram', 'Create a bot with @BotFather to get its token, send your bot a message, then get your chat ID (e.g. from @userinfobot).', tgTokRow, tgChatRow),
      section('Discord', 'In a Discord channel: Edit channel → Integrations → Webhooks → New webhook → Copy webhook URL.', dcRow),
      section('Slack', 'Create a Slack app with an incoming webhook for a channel (api.slack.com/messaging/webhooks) and paste its URL.', slRow),
      section('Other webhook', 'Any URL that accepts a JSON POST ({ title, message, source, time }). Discord and Slack URLs work here too.', whRow),
      section('Interactive Brokers', 'Charts and alerts with data from your IBKR account, through IB Gateway on this computer.', h('button', { class: 'btn small-btn', onclick: () => { m.close(); openIbkrSettings(); } }, 'Interactive Brokers settings…')),
      resultBox,
      h('div', { class: 'menu-label' }, 'Recently fired'), evBox);
    const renderEvents = () => {
      evBox.innerHTML = '';
      if (!srv.events.length) evBox.appendChild(h('p', { class: 'muted' }, 'Nothing yet.'));
      for (const ev of srv.events.slice(0, 12)) evBox.appendChild(h('div', { class: 'srv-ev' }, h('span', { class: 'muted' }, new Date(ev.t).toLocaleString()), ev.message.replace(/^🔔 /, '')));
    };
    renderEvents();
    const payload = () => ({ ntfy: { topic: ntfyTopic.value.trim(), server: ntfyServer.value.trim() || 'https://ntfy.sh' }, telegram: { token: tgToken.value.trim(), chatId: tgChat.value.trim() }, webhook: { url: whUrl.value.trim() }, discord: { url: dcUrl.value.trim() }, slack: { url: slUrl.value.trim() } });
    const saveSettings = async () => {
      const res = await srvApi('PUT', '/api/settings', payload());
      srv.channels = res.configured;
      renderServerStatus();
      return res;
    };
    const showResults = (results) => {
      resultBox.innerHTML = '';
      if (!results.length) { resultBox.appendChild(h('p', { class: 'srv-bad' }, 'No channel is set up yet. Fill in at least one section.')); return; }
      for (const r of results) resultBox.appendChild(h('p', { class: r.ok ? 'srv-ok' : 'srv-bad' }, `${r.ok ? '✓' : '✗'} ${r.channel}: ${r.ok ? 'sent' : r.error}`));
    };
    footer.length = 0;
    const foot = m.dlg.querySelector('.modal-foot') || h('div', { class: 'modal-foot' });
    foot.innerHTML = '';
    foot.append(
      h('button', { class: 'btn', onclick: async () => {
        try { await saveSettings(); resultBox.innerHTML = ''; resultBox.appendChild(h('p', { class: 'muted' }, 'Sending a test…')); showResults((await srvApi('POST', '/api/test-notify', {})).results); } catch (e) { showResults([{ channel: 'settings', ok: false, error: e.message }]); }
      } }, 'Save & send test'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Close'),
      h('button', { class: 'btn primary', onclick: async () => { try { await saveSettings(); toast('Notification settings saved', 'info', 2000); m.close(); } catch (e) { showResults([{ channel: 'settings', ok: false, error: e.message }]); } } }, 'Save'));
    if (!foot.isConnected) m.dlg.appendChild(foot);
  }).catch((e) => { body.innerHTML = ''; body.appendChild(h('p', { class: 'srv-bad' }, 'Could not load the server settings: ' + e.message)); });
}

// ---- marker alert engine
// Each live (symbol, timeframe) gets one feed shared by its alerts: 1000 bars of history plus the
// live kline stream. Simulated (DEMO) symbols have no shared feed, so their alerts read the chart.
const markerFeeds = new Map(); // "SYMBOL|tf" -> { symbol, tf, bars, stop, gen, timer, ready }
const feedKey = (a) => a.symbol + '|' + a.tf;

function syncMarkerFeeds() {
  const want = new Set();
  for (const a of state.alerts) if (AL.isBar(a) && a.active && !servedByServer(a) && !isDemo(a.symbol) && !a.symbol.startsWith('CSV:')) want.add(feedKey(a));
  for (const [k, f] of markerFeeds) if (!want.has(k)) { f.dead = true; if (f.stop) f.stop(); clearTimeout(f.timer); markerFeeds.delete(k); }
  for (const k of want) if (!markerFeeds.has(k)) startMarkerFeed(k);
}

async function startMarkerFeed(key) {
  const [symbol, tf] = key.split('|');
  const f = { symbol, tf, bars: [], stop: null, timer: null, ready: false, dead: false };
  markerFeeds.set(key, f);
  try {
    f.bars = await MD.history(symbol, tf, { limit: 1000, priority: 'background' });
  } catch (e) {
    if (f.dead) return;
    f.timer = setTimeout(() => { if (!f.dead) { markerFeeds.delete(key); startMarkerFeed(key); } }, 30000);
    return;
  }
  if (f.dead) return;
  for (const a of alertsFor(symbol, tf)) evaluateMarkerAlert(a, f.bars, true); // remember existing markers, don't fire
  f.ready = true;
  f.stop = MD.stream(symbol, tf, (bar) => {
    const n = f.bars.length;
    let newBar = false;
    if (n && f.bars[n - 1].t === bar.t) f.bars[n - 1] = bar;
    else if (!n || bar.t > f.bars[n - 1].t) { f.bars.push(bar); newBar = true; if (f.bars.length > 1500) f.bars.splice(0, f.bars.length - 1000); }
    else return;
    scheduleFeedCheck(f, newBar);
  });
}

const alertsFor = (symbol, tf) => state.alerts.filter((a) => AL.isBar(a) && a.active && !servedByServer(a) && a.symbol === symbol && a.tf === tf);

// a new bar is checked immediately (bar-close alerts); ticks inside a bar at most once a second
function scheduleFeedCheck(f, newBar) {
  if (newBar) { clearTimeout(f.timer); f.timer = null; runFeedCheck(f); return; }
  if (f.timer) return;
  f.timer = setTimeout(() => { f.timer = null; runFeedCheck(f); }, 1000);
}
function runFeedCheck(f) {
  if (f.dead) return;
  for (const a of alertsFor(f.symbol, f.tf)) evaluateMarkerAlert(a, f.bars, false);
}

// simulated symbols: evaluated from a chart that shows them
const chartChecks = new WeakMap();
function markerAlertsOnChartBar(slot, newBar) {
  if (!isDemo(slot.symbol)) return;
  const list = alertsFor(slot.symbol, slot.tf);
  if (!list.length) return;
  const run = () => { chartChecks.delete(slot); for (const a of alertsFor(slot.symbol, slot.tf)) evaluateMarkerAlert(a, slot.chart.raw, false); };
  if (newBar) { clearTimeout(chartChecks.get(slot)); run(); }
  else if (!chartChecks.has(slot)) chartChecks.set(slot, setTimeout(run, 1000));
}
function primeChartAlerts(slot) {
  if (!isDemo(slot.symbol)) return;
  for (const a of alertsFor(slot.symbol, slot.tf)) evaluateMarkerAlert(a, slot.chart.raw, true);
}

// prime = record the markers already present so only new ones fire
function evaluateMarkerAlert(a, bars, prime) {
  if (!a.active || servedByServer(a)) return;
  if (!prime) { const g = AL.gate(a); if (g === 'expired') { alertExpired(a); return; } if (g === 'off') return; }
  const cond = AL.isCond(a);
  const res = cond ? AL.evaluateCondition(a, bars, prime, resolveDef, IND.defaults) : AL.evaluateMarker(a, scriptDefs.get(a.scriptId), bars, prime, IND.defaults);
  if (res.type === 'pause') return pauseAlert(a, res.reason);
  if (a.paused) { delete a.paused; save(); refreshAlerts(); }
  if (res.type === 'prime') { a.lastBarT = res.t; save(); return; }
  if (res.type !== 'fire') return;
  const msg = cond ? AL.applyCondFire(a, res) : AL.applyMarkerFire(a, res);
  logAlert(msg, a);
  if (a.server) a.dirty = true; // fired here while the server was away: tell it later
  save();
  refreshAlerts();
  if (!a.active) syncMarkerFeeds();
  notify(msg);
}

function pauseAlert(a, why) {
  if (a.paused === why) return;
  a.paused = why;
  save();
  refreshAlerts();
}

// scripts changed: re-check paused alerts and pause alerts on deleted scripts
function recheckMarkerAlerts() {
  for (const a of state.alerts) {
    if (!AL.isBar(a) || !a.active) continue;
    const f = markerFeeds.get(feedKey(a));
    const bars = f && f.ready ? f.bars : (slots.find((s) => s.symbol === a.symbol && s.tf === a.tf) || {}).chart?.raw;
    if (AL.isMarker(a) && !scriptDefs.get(a.scriptId)) pauseAlert(a, 'The script was deleted');
    else if (bars && bars.length) evaluateMarkerAlert(a, bars, true);
  }
}

function beep() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.18].forEach((t) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ac.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.2, ac.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.15);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + t);
      o.stop(ac.currentTime + t + 0.16);
    });
  } catch (e) { /* ignore */ }
}
