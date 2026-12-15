/* Baizak Charts — Backup and sync: your whole setup (watchlists, drawings, layouts, alerts, scripts, paper
 * trading, notes, settings) in a backup file, or kept in sync between computers through a cloud folder you
 * already have (iCloud Drive, OneDrive, Dropbox, Google Drive) in the Windows and Mac apps.
 * Part of the app shell (js/app-*.js): plain scripts loaded in order by index.html, sharing their
 * top-level names. */
'use strict';

// ------------------------------------------------------------------ what a backup holds
// Left out: this device's own things (panel widths, server changes still to send) and API keys, since a
// backup file can end up anywhere. The alert server's notification setup (Telegram…) stays on each computer.
const BK_DEVICE = ['sideOpen', 'sideW', 'serverDeletes', 'serverScriptDeletes', 'screenWipe'];
// carried over, but not counted as a change (they move while you merely look around)
const BK_VIEW = new Set(['active', 'tester', 'flow', 'objTree', 'marketTab', 'scrVenue', 'scrTop', 'scrPreset', 'matrixN', 'matrixMetric',
  'marketRsiUni', 'marketRsiTf', 'marketFundingView', 'fngSpan', 'alertLog', 'replaySpeed', 'searchSrc', 'acrossHidden', 'scriptDrafts',
  'tpoNoteSeen', 'fpNoteSeen', 'bstockNoteSeen', 'brickNoteSeen', 'capWatchAdded', 'blackTheme', 'watchlist']);
const BK_FORMAT = 1;

function backupData() {
  flush();
  const s = clone(state);
  for (const k of BK_DEVICE) delete s[k];
  s.stocks = { ...(s.stocks || {}), key: '' };
  s.alerts = (s.alerts || []).map(({ server, dirty, ...a }) => a);
  // screener alerts the alert server runs live there, not in the page
  s.screenAlerts = [...(s.screenAlerts || []), ...(srv.connected ? srv.screens.map(({ id, created, fires, ...r }) => r) : [])];
  return s;
}
function backupFile(data = backupData(), extra = {}) {
  const d = window.candelaDesktop;
  return { app: 'Baizak Charts', kind: 'baizak-backup', format: BK_FORMAT, version: (d && d.version) || srv.appVersion || '', savedAt: Date.now(), device: bkDevice(), data, ...extra };
}
function bkDevice() {
  const d = window.candelaDesktop;
  if (d && d.sync && d.sync.device) return d.sync.device;
  return appKind();
}
// a fingerprint of what matters, to tell whether anything changed since the last sync
function stableJSON(v) {
  if (Array.isArray(v)) return '[' + v.map(stableJSON).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stableJSON(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
function contentHash(d) {
  const c = {};
  for (const k of Object.keys(d || {})) if (!BK_VIEW.has(k)) c[k] = d[k];
  // what alerts and screener alerts do on their own (firing, switching off) isn't a change you made
  const quiet = (o, re) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !re.test(k)));
  c.alerts = (d.alerts || []).map((a) => quiet(a, /^(server|dirty|fires|last[A-Z]\w*|triggeredAt|active)$/));
  c.screenAlerts = (d.screenAlerts || []).map((r) => quiet(r, /^(id|created|fires|last[A-Z]\w*|seen\w*)$/));
  if (d.paper) c.paper = quiet(d.paper, /^(open|tab|lines)$/);
  const s = stableJSON(c);
  let x = 0x811c9dc5, y = 0x01000193;
  for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i); x = Math.imul(x ^ ch, 16777619) >>> 0; y = Math.imul(y ^ ch, 2246822519) >>> 0; }
  return x.toString(36) + y.toString(36) + s.length.toString(36);
}
function parseBackup(text) {
  let f;
  try { f = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { throw new Error("This isn't a Baizak Charts backup (it isn't JSON)."); }
  if (!f || f.kind !== 'baizak-backup' || !f.data || typeof f.data !== 'object') throw new Error("This isn't a Baizak Charts backup.");
  if (f.format > BK_FORMAT) throw new Error('This backup is from a newer version of Baizak Charts: update this app first.');
  const d = f.data;
  if (!Array.isArray(d.watchlists) || !Array.isArray(d.charts) || !d.charts.length) throw new Error('This backup is incomplete.');
  return f;
}
const bkWhen = (t) => new Date(t).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const bkSummary = (d) => {
  const syms = new Set(d.watchlists.flatMap((w) => (w.list || []).filter((x) => !isSection(x))));
  const drawings = Object.values(d.drawings || {}).reduce((n, l) => n + (l || []).length, 0);
  return `${d.watchlists.length} watchlist${d.watchlists.length === 1 ? '' : 's'} (${syms.size} symbols), ${drawings} drawing${drawings === 1 ? '' : 's'}, ${(d.alerts || []).length} alert${(d.alerts || []).length === 1 ? '' : 's'}, ${(d.savedLayouts || []).length} saved layout${(d.savedLayouts || []).length === 1 ? '' : 's'}`;
};

// Replace this device's setup with a backup's, then start over with it. The alerts move to this computer's
// alert server (the ones it has now are removed first, so nothing runs twice).
let bkRestoring = false;
function restoreData(d, message) {
  const next = clone(d);
  for (const k of BK_DEVICE) if (state[k] !== undefined) next[k] = clone(state[k]);
  next.stocks = { ...(next.stocks || {}), key: (state.stocks && state.stocks.key) || '' };
  next.serverDeletes = [...new Set([...(state.serverDeletes || []), ...state.alerts.filter((a) => a.server).map((a) => a.id)])];
  next.screenWipe = srv.available || srv.connected;
  next.alerts = (next.alerts || []).map(({ server, dirty, ...a }) => a);
  // the setup before, to undo this
  try { localStorage.setItem('baizak.beforeRestore', JSON.stringify({ at: Date.now(), data: backupData() })); } catch (e) { /* too big to keep */ }
  bkRestoring = window.baizakRestoring = true; // (the page's own save mustn't write over it on the way out)
  try { localStorage.setItem(LS_KEY, JSON.stringify(next)); } catch (e) { bkRestoring = false; toast("Couldn't restore: this device's storage is full.", 'error', 6000); return; }
  try { sessionStorage.setItem('baizak.restored', message || 'Setup restored.'); } catch (e) { /* no message then */ }
  location.reload();
}
// after a restore: say what happened
(() => {
  let msg = null;
  try { msg = sessionStorage.getItem('baizak.restored'); sessionStorage.removeItem('baizak.restored'); } catch (e) { /* none */ }
  if (msg) setTimeout(() => toast(msg, 'info', 6000), 800);
})();

// ------------------------------------------------------------------ backup files
function saveBackupFile() {
  const a = document.createElement('a');
  a.download = `baizak-charts-backup_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
  a.href = URL.createObjectURL(new Blob([JSON.stringify(backupFile(), null, 1)], { type: 'application/json' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function restoreBackupFile() {
  const input = h('input', { type: 'file', accept: '.json,application/json' });
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try { await confirmRestore(parseBackup(await file.text())); } catch (e) { toast(e.message, 'error', 6000); }
  });
  input.click();
}
async function confirmRestore(f) {
  const ok = await askConfirm('Restore this backup?',
    `From ${f.device || 'another device'}, saved ${bkWhen(f.savedAt)}: ${bkSummary(f.data)}. It replaces the watchlists, drawings, layouts, alerts and settings on this ${appKind()}. You can undo it from Backup and sync.`, 'Restore');
  if (!ok) return;
  restoreData(f.data, `Restored the backup from ${f.device || 'another device'} (${bkWhen(f.savedAt)}).`);
}
function undoRestore() {
  let b = null;
  try { b = JSON.parse(localStorage.getItem('baizak.beforeRestore') || 'null'); } catch (e) { /* none */ }
  if (!b) return;
  localStorage.removeItem('baizak.beforeRestore');
  restoreData(b.data, 'Back to the setup you had before the restore.');
}

// ------------------------------------------------------------------ cloud folder sync (desktop apps)
const SYNC = window.candelaDesktop && window.candelaDesktop.sync;
const SY_KEY = 'baizak.sync'; // this device only: { folder, rev (the cloud copy we're in step with), hash, at, from }
let sy = {};
try { sy = JSON.parse(localStorage.getItem(SY_KEY) || '{}') || {}; } catch (e) { sy = {}; }
const sySave = () => { try { localStorage.setItem(SY_KEY, JSON.stringify(sy)); } catch (e) { /* ignore */ } renderSyncBtn(); };
const syOn = () => !!(SYNC && sy.folder);
// "this computer", or "this iPhone" / "this iPad"
const HERE = SYNC && /^iP/.test(SYNC.device || '') ? 'this ' + SYNC.device : 'this computer';
const syRev = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
let syBusy = false, syPending = null, syConflict = null, syError = '';
const bkSnapName = () => `${SYNCSTAMP()}_${bkDevice().replace(/[^\w.-]+/g, '-').replace(/-+/g, '-')}.json`.slice(0, 120);
function SYNCSTAMP() { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}h`; }

async function syRead(folder = sy.folder) {
  const r = await SYNC.read(folder);
  if (r && r.error) throw new Error(r.error);
  if (r && r.missing) throw new Error(`The sync folder isn't there: ${folder}`);
  if (r && r.icloud) throw new Error("iCloud Drive hasn't downloaded the latest setup to this Mac yet. Open the folder in Finder once, then sync again.");
  return r ? parseBackup(r) : null;
}
// save this computer's setup to the folder when it changed (force: even over another computer's newer one)
async function syPush(force = false) {
  if (!syOn() || syBusy || bkRestoring) return;
  const data = backupData(), hash = contentHash(data);
  if (!force && hash === sy.hash && sy.rev) return;
  if (!force && sy.settle) {
    if (Date.now() - sy.settle < 20e3) { sy.hash = hash; sySave(); return; }
    delete sy.settle;
  }
  syBusy = true;
  try {
    const rev = syRev();
    const r = await SYNC.write(sy.folder, JSON.stringify(backupFile(data, { rev, base: sy.rev || null })), { expect: force ? '*' : sy.rev || null, snap: bkSnapName(), keepOld: force });
    if (r && r.conflict) { syError = ''; onRemoteChange(parseBackup(r.text), true); return; }
    if (r && r.error) throw new Error(r.error);
    Object.assign(sy, { rev, hash, at: Date.now(), from: bkDevice() });
    syError = ''; syConflict = null;
    sySave();
  } catch (e) { syError = e.message; renderSyncBtn(); } finally { syBusy = false; }
}
// look at the folder: another computer saved something newer?
async function syCheck(atStart = false) {
  if (!syOn() || syBusy || bkRestoring) return;
  let remote;
  try { remote = await syRead(); syError = ''; } catch (e) { syError = e.message; renderSyncBtn(); return; }
  if (!remote) { syPush(true); return; } // nothing there yet: this computer's setup goes first
  if (remote.rev === sy.rev) { syPush(); return; }
  onRemoteChange(remote, false, atStart);
}
function onRemoteChange(remote, fromPush, atStart = false) {
  const changedHere = contentHash(backupData()) !== sy.hash || !sy.rev;
  if (!changedHere) {
    // nothing changed here since the last sync: take the other computer's setup (right away when the app starts,
    // otherwise when you say so, since it restarts the page)
    if (atStart) return syApply(remote);
    syPending = remote;
    renderSyncBtn();
    syBanner(remote);
    return;
  }
  syConflict = remote;
  renderSyncBtn();
  if (!fromPush || !document.getElementById('syncConflict')) openSyncConflict(remote);
}
function syApply(remote) {
  sy.rev = remote.rev;
  sy.hash = contentHash(remote.data);
  sy.at = remote.savedAt;
  sy.from = remote.device;
  sy.settle = Date.now(); // the next start: the alert server takes the alerts over, which isn't a change of yours
  syPending = syConflict = null;
  sySave();
  restoreData(remote.data, `Synced: loaded the setup saved on ${remote.device || 'your other computer'} (${bkWhen(remote.savedAt)}).`);
}
function syBanner(remote) {
  document.getElementById('syncBanner')?.remove();
  const bar = h('div', { id: 'syncBanner', class: 'sync-banner', role: 'status' },
    h('span', {}, `${remote.device || 'Your other computer'} saved changes to your setup (${bkWhen(remote.savedAt)}).`),
    h('button', { class: 'btn primary', onclick: () => { bar.remove(); syApply(remote); } }, 'Load them'),
    h('button', { class: 'btn ghost', title: 'Keep working; load them later from Backup and sync', onclick: () => bar.remove() }, 'Later'));
  document.body.appendChild(bar);
}
function openSyncConflict(remote) {
  let m;
  const body = h('div', { id: 'syncConflict', class: 'sync-conflict' },
    h('p', {}, `Both ${HERE} and ${remote.device || 'another device'} changed your setup since they last synced. Which one should both use?`),
    h('div', { class: 'sync-choice' },
      h('button', { class: 'btn primary', onclick: () => { m.close(); syApply(remote); } }, `Use ${remote.device || 'the other computer'}'s`),
      h('small', { class: 'muted' }, `Saved ${bkWhen(remote.savedAt)}: ${bkSummary(remote.data)}.`)),
    h('div', { class: 'sync-choice' },
      h('button', { class: 'btn', onclick: () => { m.close(); syConflict = null; syPush(true); } }, `Keep ${HERE}'s`),
      h('small', { class: 'muted' }, `${bkSummary(backupData())}. The other one is kept in Backups.`)));
  m = openModal('Sync: two different setups', body, { wide: true });
}
// connect to a folder: if it has a setup already, ask which one wins (sync starts once you've chosen)
async function syConnect(folder) {
  let remote;
  try { remote = await syRead(folder); } catch (e) { toast(e.message, 'error', 6000); return; }
  const start = () => { sy = { folder }; sySave(); };
  if (!remote) { start(); await syPush(true); toast(`Syncing. On your other computer, turn on sync with the same folder (${folder}).`, 'info', 7000); renderSyncDialog(); return; }
  let m;
  const body = h('div', { class: 'sync-conflict' },
    h('p', {}, `This folder already has a setup, saved on ${remote.device || 'another computer'} ${bkWhen(remote.savedAt)}.`),
    h('div', { class: 'sync-choice' },
      h('button', { class: 'btn primary', onclick: () => { m.close(); start(); syApply(remote); } }, `Load it on ${HERE}`),
      h('small', { class: 'muted' }, `${bkSummary(remote.data)}. What's on ${HERE} now is replaced (you can undo it).`)),
    h('div', { class: 'sync-choice' },
      h('button', { class: 'btn', onclick: () => { m.close(); start(); syPush(true).then(renderSyncDialog); } }, `Use ${HERE}'s instead`),
      h('small', { class: 'muted' }, `${bkSummary(backupData())}. The one in the folder is kept in Backups.`)));
  m = openModal('Turn on sync', body, { wide: true });
}
async function syPick() {
  let p = null;
  try { p = await SYNC.pick(); } catch (e) { p = { error: e.message }; }
  if (p && p.error) { toast(p.error, 'error', 6000); return; }
  if (typeof p === 'string' && p) syConnect(p);
}
function syDisconnect() { sy = {}; syPending = syConflict = null; syError = ''; sySave(); document.getElementById('syncBanner')?.remove(); }

if (SYNC) {
  // changes are saved a few seconds after you make them; the folder is checked every minute and when you
  // come back to the window
  setInterval(() => { if (syOn() && !document.hidden) syPush(); }, 5000);
  setInterval(() => syCheck(), 60e3);
  window.addEventListener('focus', () => syCheck());
  setTimeout(() => syCheck(true), 2500);
  // closing the window: save what changed in the last seconds (only if nobody else saved in between)
  document.addEventListener('visibilitychange', () => { if (document.hidden) syPush(); else syCheck(); });
  if (SYNC.writeNow) window.addEventListener('pagehide', () => {
    if (!syOn() || bkRestoring) return;
    const data = backupData(), hash = contentHash(data);
    if (hash === sy.hash) return;
    const rev = syRev();
    const r = SYNC.writeNow(sy.folder, JSON.stringify(backupFile(data, { rev, base: sy.rev || null })), { expect: sy.rev || null, snap: bkSnapName() });
    if (r && r.ok) { Object.assign(sy, { rev, hash, at: Date.now(), from: bkDevice() }); try { localStorage.setItem(SY_KEY, JSON.stringify(sy)); } catch (e) { /* ignore */ } }
  });
}

// ------------------------------------------------------------------ the header button and the window
function renderSyncBtn() {
  const b = document.getElementById('syncBtn');
  if (!b) return;
  const st = !syOn() ? 'off' : syConflict ? 'conflict' : syError ? 'error' : syPending ? 'pending' : 'on';
  b.dataset.state = st;
  b.title = { off: 'Backup and sync: back up your setup, or keep it in sync between your computers', on: `Synced${sy.at ? ' · ' + bkWhen(sy.at) : ''}`,
    pending: 'Your other computer saved changes: click to load them', conflict: 'Sync: two different setups, click to choose', error: 'Sync problem: ' + syError }[st];
  renderSyncDialog();
}
let syDialog = null;
function openBackupSync() {
  if (syConflict) { openSyncConflict(syConflict); return; }
  const body = h('div', { class: 'backup-sync' });
  syDialog = { body, m: openModal('Backup and sync', body, { wide: true, onClose: () => { syDialog = null; } }) };
  renderSyncDialog();
  if (syOn()) syCheck();
}
async function renderSyncDialog() {
  if (!syDialog) return;
  const box = syDialog.body;
  box.innerHTML = '';
  const sec = (title, ...kids) => box.appendChild(h('section', { class: 'bs-sec' }, h('h3', {}, title), ...kids));
  // 1. sync
  if (!SYNC) {
    sec('Sync between computers', h('p', { class: 'muted' }, 'The Windows and Mac apps keep your setup in sync through a cloud folder you already have (iCloud Drive, OneDrive, Dropbox or Google Drive). Here, move it with a backup file: save it, open the app on the other device, and restore it.'));
  } else if (!syOn() && SYNC.pickOnly) {
    sec('Sync with your computers',
      h('p', {}, `Keep the same watchlists, drawings, layouts, alerts, scripts, paper trading, notes and settings on ${HERE} as on your Windows PC or Mac. First turn on sync in the computer app, then here tap Choose the folder and, in Files, pick the "Baizak Charts" folder it made: in iCloud Drive that's iCloud Drive › Baizak Charts (OneDrive, Dropbox and Google Drive work too when their app is installed and shows up in Files).`),
      h('div', { class: 'bs-picks' }, h('button', { class: 'btn primary', onclick: syPick }, 'Choose the folder…')));
  } else if (!syOn()) {
    const picks = h('div', { class: 'bs-picks' }, h('span', { class: 'muted small' }, 'Looking for cloud folders…'));
    sec('Sync between computers',
      h('p', {}, 'Keep your watchlists, drawings, layouts, alerts, scripts, paper trading, notes and settings the same on your Windows PC and your Mac (and iPhone). They are saved in a cloud folder you already use, and your cloud service copies them to your other devices. Pick the same cloud on each computer; on an iPhone, pick its "Baizak Charts" folder in Files.'),
      picks);
    const found = await SYNC.suggest().catch(() => []);
    picks.innerHTML = '';
    for (const f of Array.isArray(found) ? found : []) picks.appendChild(h('button', { class: 'btn', title: f.path, onclick: () => syConnect(f.path) }, f.label));
    picks.appendChild(h('button', { class: 'btn ghost', onclick: syPick }, (found && found.length ? 'Another folder…' : 'Choose a folder…')));
    if (!found || !found.length) picks.appendChild(h('p', { class: 'muted small' }, 'No iCloud Drive, OneDrive, Dropbox or Google Drive folder found on this computer: install one of them (the same on both computers), or pick any folder they sync.'));
  } else {
    const status = syConflict ? 'Both devices changed your setup: choose which one to keep.'
      : syError ? 'Problem: ' + syError
        : syPending ? `${syPending.device} saved newer changes (${bkWhen(syPending.savedAt)}).`
          : sy.at ? `In sync. Last saved ${bkWhen(sy.at)}${sy.from ? ' by ' + (sy.from === bkDevice() ? HERE : sy.from) : ''}.` : 'Syncing…';
    sec(SYNC.pickOnly ? 'Sync with your computers' : 'Sync between computers',
      h('p', { class: 'bs-status' + (syError || syConflict ? ' warn' : '') }, h('span', { class: 'bs-dot' }), status),
      h('p', { class: 'muted small bs-path' }, `Folder: ${SYNC.folderIsBase ? sy.folder : `${sy.folder}${/[\\/]$/.test(sy.folder) ? '' : sy.folder.includes('\\') ? '\\' : '/'}Baizak Charts`}`),
      h('div', { class: 'bs-picks' },
        syPending ? h('button', { class: 'btn primary', onclick: () => syApply(syPending) }, 'Load the newer setup') : null,
        syConflict ? h('button', { class: 'btn primary', onclick: () => openSyncConflict(syConflict) }, 'Choose…') : null,
        h('button', { class: 'btn', onclick: async () => { await syCheck(); await syPush(); renderSyncDialog(); } }, 'Sync now'),
        SYNC.open ? h('button', { class: 'btn ghost', onclick: () => SYNC.open(sy.folder) }, 'Show the folder') : null,
        h('button', { class: 'btn ghost danger', onclick: () => { syDisconnect(); toast(`Sync is off on ${HERE}. The folder keeps its copy.`, 'info', 4000); } }, 'Turn off')));
  }
  // 2. files
  sec('Backup file',
    h('p', { class: 'muted' }, 'Everything in one file, to keep somewhere safe or to move to another device by hand (email, USB stick, AirDrop).'),
    h('div', { class: 'bs-picks' },
      PREVIEW ? null : h('button', { class: 'btn', onclick: saveBackupFile }, 'Save a backup file'),
      h('button', { class: 'btn ghost', onclick: restoreBackupFile }, 'Restore from a file…')));
  // 3. earlier backups and undo
  let undo = null;
  try { undo = JSON.parse(localStorage.getItem('baizak.beforeRestore') || 'null'); } catch (e) { /* none */ }
  if (syOn()) {
    const list = h('div', { class: 'bs-hist' }, h('span', { class: 'muted small' }, 'Loading…'));
    sec('Earlier backups', h('p', { class: 'muted small' }, 'Saved in the folder once an hour from each computer (the newest 40).'), list);
    SYNC.history(sy.folder).then((items) => {
      list.innerHTML = '';
      if (!Array.isArray(items) || !items.length) { list.appendChild(h('span', { class: 'muted small' }, 'None yet.')); return; }
      for (const it of items.slice(0, 15)) {
        const who = it.name.replace(/\.json$/, '').split('_').slice(2).join(' ').replace(/-/g, ' ') || '';
        list.appendChild(h('div', { class: 'bs-row' }, h('span', {}, bkWhen(it.mtime)), h('span', { class: 'muted' }, who === 'replaced' ? 'replaced copy' : who), h('span', { class: 'muted small' }, Math.max(1, Math.round(it.size / 1024)) + ' KB'),
          h('button', { class: 'btn ghost', onclick: async () => {
            try { await confirmRestore(parseBackup(await SYNC.readBackup(sy.folder, it.name))); } catch (e) { toast(e.message, 'error', 6000); }
          } }, 'Restore')));
      }
    });
  }
  if (undo) sec('Undo', h('div', { class: 'bs-picks' }, h('button', { class: 'btn ghost', onclick: undoRestore }, `Undo the last restore (${bkWhen(undo.at)})`)));
  box.appendChild(h('p', { class: 'muted small bs-note' }, 'Not included: your Twelve Data key, the alert server\'s notification setup (Telegram, phone) and cached candles. Enter those once on each device.'));
}
document.getElementById('syncBtn')?.addEventListener('click', openBackupSync);
renderSyncBtn();

// ------------------------------------------------------------------ sharing by link
// A script or a whole layout (charts, drawings, scripts) travels inside the link itself, compressed, after
// the #: nothing is uploaded anywhere. The link opens the web version, which asks before adding anything;
// in the apps, Help → Open a shared link… takes it too.
const SHARE_WEB = 'https://eigenlayerovich.github.io/candela/';
const b64url = (buf) => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64url = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
async function packShare(obj) {
  const stream = new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return b64url(await new Response(stream).arrayBuffer());
}
async function unpackShare(s) {
  const stream = new Blob([unb64url(s)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(stream).text());
}
async function shareLinkDialog(kind, payload, what) {
  let link;
  try { link = SHARE_WEB + '#share=' + (await packShare({ app: 'baizak', kind, v: 1, ...payload })); } catch (e) { toast('Couldn\'t make the link: ' + e.message, 'error'); return; }
  const inp = h('input', { class: 'share-link', value: link, readonly: true, onfocus: (e) => e.target.select() });
  const copy = h('button', { class: 'btn primary', onclick: async () => { try { await navigator.clipboard.writeText(link); copy.textContent = 'Copied'; } catch (e) { inp.select(); toast('Press Ctrl+C to copy', 'info'); } } }, 'Copy link');
  openModal('Share ' + what, h('div', { class: 'form' },
    h('p', {}, `Anyone with this link can add ${what} to their Baizak Charts. Everything is inside the link itself (${Math.round(link.length / 1024 * 10) / 10} KB): nothing is uploaded.`),
    inp, link.length > 30000 ? h('p', { class: 'warn-text' }, 'This link is long: some chat apps may cut it. A layout file (Layout menu → Export to file) always works.') : ''), { footer: [h('span', { class: 'spacer' }), copy] });
  setTimeout(() => inp.select(), 50);
}
function shareScript(sc) { if (sc) shareLinkDialog('script', { script: { name: sc.name || 'Script', code: sc.code } }, `the script "${sc.name || 'Script'}"`); }
function shareLayout() {
  // pictures on the charts would make the link far too long: they stay out (a layout file keeps them)
  const layout = JSON.parse(JSON.stringify(layoutData()));
  let pics = 0;
  for (const list of Object.values(layout.drawings || {})) for (const d of list || []) if (d && d.img) { delete d.img; pics++; }
  if (pics) toast(`${pics} picture${pics > 1 ? 's' : ''} left out of the link (too big for a link); a layout file keeps them.`, 'info', 4000);
  shareLinkDialog('layout', { layout }, 'this layout');
}
async function openShared(text) {
  const m = /#share=([A-Za-z0-9_-]+)/.exec(String(text || ''));
  if (!m) { toast('That isn\'t a Baizak Charts share link.', 'warn'); return; }
  let d;
  try { d = await unpackShare(m[1]); } catch (e) { toast('The share link is damaged or cut short.', 'warn'); return; }
  if (!d || d.app !== 'baizak') { toast('That isn\'t a Baizak Charts share link.', 'warn'); return; }
  if (d.kind === 'script' && d.script && typeof d.script.code === 'string') {
    const name = String(d.script.name || 'Shared script').slice(0, 80);
    if (!(await askConfirm('Add a shared script?', `Add the script "${name}" to My scripts? You can look at its code in the script editor before adding it to a chart. Scripts run only inside Baizak Charts' own interpreter.`, 'Add script'))) return;
    const sc = { id: uid(), name, code: d.script.code.slice(0, 200000) };
    state.scripts.push(sc); compileSaved(sc); pushScriptToServer(sc); save();
    openScriptEditor(sc.id);
    return;
  }
  if (d.kind === 'layout' && d.layout) {
    const L = d.layout, n = Array.isArray(L.charts) ? L.charts.length : 0;
    const syms = [...new Set((L.charts || []).map((c) => c && bare(c.symbol)))].slice(0, 6).join(', ');
    if (!(await askConfirm('Open a shared layout?', `${n} chart${n === 1 ? '' : 's'} (${syms})${Object.keys(L.drawings || {}).length ? ', with drawings' : ''}${(L.scripts || []).length ? `, ${L.scripts.length} script${L.scripts.length === 1 ? '' : 's'}` : ''}. It's added to Saved layouts and opened; your own drawings and scripts stay as they are.`, 'Open layout'))) return;
    applyLayoutData(L, 'Shared layout ' + new Date().toLocaleDateString());
    return;
  }
  toast('This share link is from a newer version of Baizak Charts.', 'warn');
}
// a share link opened in the browser
if (/^#share=/.test(location.hash)) {
  const link = location.href;
  history.replaceState(null, '', location.pathname + location.search);
  setTimeout(() => openShared(link), 1500);
}
