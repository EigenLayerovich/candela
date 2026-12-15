/* Baizak Charts for Windows (Electron).
 *
 * Runs the Baizak Charts alert server (server.js) inside the app and shows the app in a window. Closing the
 * window keeps Baizak Charts running in the system tray, so alerts keep working; quit from the tray icon.
 * Alerts appear as Windows notifications (and on your phone/chat if you set that up in Alerts → Server). */
'use strict';
const { app, BrowserWindow, Tray, Menu, Notification, nativeImage, shell, ipcMain, dialog, clipboard, ClipboardItem, net } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const MAC = process.platform === 'darwin';
const APP_ID = 'com.candela.charts'; // must match "appId" in package.json (Windows uses it for notifications)
const PORTS = [47821, 47822, 47823, 47824, 47825]; // fixed, so saved charts (stored per address) are found again
const ROOT = path.join(__dirname, '..');
const icon = (name) => path.join(__dirname, 'icons', name);

let win = null, tray = null, server = null, port = null, quitting = false, stopping = false;

// Your charts, alerts and settings stay in the folder earlier versions used (%APPDATA%\Candela; the app
// was called Candela before 1.29), so nothing is lost with the new name.
app.setPath('userData', path.join(app.getPath('appData'), 'Candela'));

// ---------------------------------------------------------------- preferences (window size, tray options)
const prefsFile = () => path.join(app.getPath('userData'), 'desktop-prefs.json');
let prefs = { closeToTray: true, trayHintShown: false, bounds: null, maximized: false };
function loadPrefs() { try { prefs = { ...prefs, ...JSON.parse(fs.readFileSync(prefsFile(), 'utf8')) }; } catch (e) { /* first run */ } }
function savePrefs() { try { fs.writeFileSync(prefsFile(), JSON.stringify(prefs, null, 1)); } catch (e) { /* ignore */ } }

// ---------------------------------------------------------------- single instance: a second launch shows the first
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());
  app.whenReady().then(boot);
}
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

// Windows shows notifications only for apps whose Start-menu shortcut carries the app ID. The installer
// creates the shortcut; the portable version creates one here. Either way, make sure the ID is set.
function ensureStartMenuShortcut() {
  if (process.platform !== 'win32') return;
  const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Baizak Charts.lnk');
  const target = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath; // portable: the .exe you ran, not its temp copy
  try {
    let cur = null;
    try { cur = shell.readShortcutLink(lnk); } catch (e) { /* no shortcut yet */ }
    if (!cur) shell.writeShortcutLink(lnk, 'create', { target, appUserModelId: APP_ID, description: 'Baizak Charts: charts and alerts', icon: target, iconIndex: 0 });
    else if (cur.appUserModelId !== APP_ID || (process.env.PORTABLE_EXECUTABLE_FILE && cur.target !== target)) {
      shell.writeShortcutLink(lnk, 'update', { target: process.env.PORTABLE_EXECUTABLE_FILE ? target : cur.target, appUserModelId: APP_ID });
    }
  } catch (e) { /* notifications may not show, everything else works */ }
}

// Shortcuts from before the rename (a taskbar pin, the desktop, the Start menu) point at Candela.exe,
// which the update removed, so Windows shows them with a blank icon. Point pins at this program;
// remove other leftover shortcuts that a new one already replaces.
function repairOldShortcuts() {
  if (process.platform !== 'win32') return;
  const target = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  const appData = app.getPath('appData');
  const startMenu = path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs');
  const places = [
    { dir: path.join(appData, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar'), keep: true },
    { dir: path.join(appData, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'StartMenu'), keep: true },
    { dir: startMenu, keep: false, replacedBy: path.join(startMenu, 'Baizak Charts.lnk') },
    { dir: app.getPath('desktop'), keep: false, replacedBy: path.join(app.getPath('desktop'), 'Baizak Charts.lnk') },
  ];
  for (const { dir, keep, replacedBy } of places) {
    let names = [];
    try { names = fs.readdirSync(dir).filter((n) => /\.lnk$/i.test(n)); } catch (e) { continue; }
    for (const n of names) {
      const lnk = path.join(dir, n);
      try {
        const cur = shell.readShortcutLink(lnk);
        const ours = cur.appUserModelId === APP_ID || /[\\/]Candela\.exe$/i.test(cur.target || '');
        if (!ours || !cur.target || fs.existsSync(cur.target)) continue; // not ours, or still fine
        if (!keep && replacedBy && fs.existsSync(replacedBy) && lnk !== replacedBy) { fs.unlinkSync(lnk); continue; }
        shell.writeShortcutLink(lnk, 'update', { target, icon: target, iconIndex: 0, appUserModelId: APP_ID, description: 'Baizak Charts: charts and alerts' });
      } catch (e) { /* leave it */ }
    }
  }
}

// "Start with Windows" from before the rename points at the old program file: point it here
function moveLoginItem() {
  if (process.platform !== 'win32') return;
  try {
    const cur = app.getLoginItemSettings(loginItem());
    if (cur.openAtLogin) return;
    const stale = (cur.launchItems || []).find((x) => x.name === APP_ID && x.path && !fs.existsSync(x.path));
    if (stale && stale.enabled !== false) app.setLoginItemSettings({ ...loginItem(), openAtLogin: true });
  } catch (e) { /* the tray menu can turn it on again */ }
}

async function boot() {
  loadPrefs();
  ensureStartMenuShortcut();
  repairOldShortcuts();
  moveLoginItem();
  // Windows: no menu bar. Mac: the usual app menu, which also gives ⌘C, ⌘V, ⌘Q, ⌘R and full screen
  Menu.setApplicationMenu(MAC ? Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ]) : null);
  // the alert server keeps its data in the user's app-data folder, not next to the program
  server = require(path.join(ROOT, 'server.js'));
  const dataFile = path.join(app.getPath('userData'), 'server-state.json');
  for (const p of PORTS) {
    try { port = (await server.start({ port: p, host: '127.0.0.1', dataFile, quiet: true })).port; break; } catch (e) { if (e.code !== 'EADDRINUSE') { fail(e); return; } }
  }
  if (!port) { fail(new Error(`Ports ${PORTS[0]}–${PORTS[PORTS.length - 1]} are all in use by other programs.`)); return; }

  // fired alerts → Windows notifications (the server runs even when the window is hidden)
  server.events.on('fired', (ev) => notify(ev.message));
  ipcMain.on('candela:notify', (_e, msg) => notify(String(msg || '').slice(0, 500))); // alerts that run in the page itself
  ipcMain.on('candela:version', (e) => { e.returnValue = app.getVersion(); }); // for the "new version available" notice
  ipcMain.on('candela:update-mode', (e) => { e.returnValue = updateMode(); });
  ipcMain.on('candela:update-auto', (e) => { e.returnValue = autoOn(); });
  ipcMain.handle('candela:update-start', (_e, version) => startUpdate(version));
  ipcMain.handle('candela:update-state', () => update);
  // the AI connector bridge for Claude Desktop: this app's own binary runs desktop/mcp-stdio.js as Node
  ipcMain.handle('candela:mcp-bridge', () => ({
    exec: process.platform === 'darwin' && macBundle() ? path.join(macBundle(), 'Contents', 'MacOS', path.basename(process.execPath)) : process.execPath,
    script: app.isPackaged ? path.join(process.resourcesPath, 'app.asar.unpacked', 'desktop', 'mcp-stdio.js') : path.join(__dirname, 'mcp-stdio.js'),
    portable: !!process.env.PORTABLE_EXECUTABLE_DIR, platform: process.platform,
  }));
  // for "Report a problem": the system, and the end of the update log (no keys or tokens are ever written there)
  ipcMain.handle('candela:diagnostics', () => {
    let log = '';
    try { log = fs.readFileSync(path.join(app.getPath('userData'), 'update.log'), 'utf8').split('\n').filter(Boolean).slice(-15).map((l) => l.slice(0, 400)).join('\n'); } catch (e) { /* no log yet */ }
    const sys = MAC ? `macOS ${process.getSystemVersion()}` : process.platform === 'win32' ? `Windows ${os.release()}` : `${os.type()} ${os.release()}`;
    return { os: `${sys} ${os.arch()}${app.isPackaged ? '' : ', not packaged'}`, electron: process.versions.electron, updateMode: updateMode(), log };
  });
  ipcMain.on('candela:update-install', () => installUpdate());
  autoUpdateSoon(60e3); // then every 4 hours
  // cloud folder sync (desktop/sync.js): the page says what to save, this only touches "<folder>/Baizak Charts"
  const SY = require('./sync.js');
  const guard = (fn) => (...a) => { try { return fn(...a); } catch (e) { return { error: e.message }; } };
  ipcMain.on('candela:sync-device', (e) => { e.returnValue = SY.device(); });
  ipcMain.handle('candela:sync-suggest', guard(() => SY.suggest()));
  ipcMain.handle('candela:sync-pick', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose your cloud folder (iCloud Drive, OneDrive, Dropbox, Google Drive…)', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
  });
  ipcMain.handle('candela:sync-read', guard((_e, folder) => SY.read(folder)));
  ipcMain.handle('candela:sync-write', guard((_e, folder, text, opts) => SY.write(folder, String(text), opts || {})));
  ipcMain.on('candela:sync-write-now', (e, folder, text, opts) => { e.returnValue = guard(() => SY.write(folder, String(text), opts || {}))(); }); // when the window closes
  ipcMain.handle('candela:sync-history', guard((_e, folder) => SY.history(folder)));
  ipcMain.handle('candela:sync-read-backup', guard((_e, folder, name) => SY.readBackup(folder, name)));
  ipcMain.handle('candela:sync-open', guard((_e, folder) => shell.openPath(SY.paths(folder).base)));
  // chart snapshots, to paste into a chat. Electron 45 replaced clipboard.writeImage with the web-style
  // clipboard.write([new ClipboardItem(…)]); older versions still have writeImage.
  ipcMain.handle('candela:copy-image', async (_e, url) => {
    const m = /^data:image\/png;base64,(.+)$/.exec(String(url));
    if (!m) return false;
    const png = Buffer.from(m[1], 'base64');
    try {
      if (typeof clipboard.writeImage === 'function') clipboard.writeImage(nativeImage.createFromBuffer(png));
      else await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]);
      return true;
    } catch (err) { console.error('copy image:', err); return false; }
  });

  createTray();
  // a test of the whole update path (used by the release checks): update from BAIZAK_UPDATE_FEED right away
  const marker = path.join(app.getPath('userData'), 'update-selftest.done');
  if (process.env.BAIZAK_UPDATE_SELFTEST && fs.existsSync(marker)) { updLog('self-test: restarted after the update'); fs.rmSync(marker, { force: true }); }
  else if (process.env.BAIZAK_UPDATE_SELFTEST) {
    updLog('self-test: start');
    startUpdate().then(() => {
      updLog('self-test: state', update.state);
      if (update.state === 'ready') { fs.writeFileSync(marker, update.version); setTimeout(installUpdate, 1000); } // (the new start finds the marker and doesn't update again)
    });
  }
  // started with Windows: stay in the tray (a Mac login item has no arguments: it opens hidden through the system)
  let hidden = process.argv.includes('--hidden') || (MAC && app.getLoginItemSettings().wasOpenedAsHidden);
  if (fs.existsSync(startHiddenFile())) { hidden = true; fs.rmSync(startHiddenFile(), { force: true }); updLog('started after an update (in the tray)'); }
  createWindow(!hidden);
}

function fail(e) {
  dialog.showErrorBox('Baizak Charts could not start', e.message || String(e));
  app.exit(1);
}

// ---------------------------------------------------------------- window
function createWindow(show) {
  const b = prefs.bounds || { width: 1440, height: 900 };
  win = new BrowserWindow({
    ...b, minWidth: 720, minHeight: 480, show: false, title: 'Baizak Charts', backgroundColor: '#000000',
    icon: MAC ? undefined : icon('icon-256.png'), autoHideMenuBar: true, // (a Mac app's icon comes from its bundle)
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false, // keep live charts and in-page alerts running while hidden in the tray
    },
  });
  if (prefs.maximized) win.maximize();
  const appOrigin = `http://127.0.0.1:${port}`;
  win.loadURL(appOrigin + '/');
  win.once('ready-to-show', () => { if (show) win.show(); });

  // links to other sites (e.g. "Get a free Twelve Data key") open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url) && !url.startsWith(appOrigin)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(appOrigin)) { e.preventDefault(); if (/^https?:\/\//.test(url)) shell.openExternal(url); }
  });
  // F11 full screen, Ctrl+R reload, F12 developer tools (handy when writing scripts)
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (input.key === 'F12') { win.webContents.toggleDevTools(); e.preventDefault(); }
    else if (input.control && input.key.toLowerCase() === 'r') { win.webContents.reload(); e.preventDefault(); }
  });

  const remember = () => {
    if (!win || win.isMinimized() || win.isFullScreen()) return;
    prefs.maximized = win.isMaximized();
    if (!prefs.maximized) prefs.bounds = win.getBounds();
    savePrefs();
  };
  win.on('resize', remember);
  win.on('move', remember);

  // closing the window keeps Baizak Charts (and your alerts) running in the tray
  win.on('close', (e) => {
    if (quitting || !prefs.closeToTray) return;
    e.preventDefault();
    win.hide();
    setTimeout(maybeInstallNow, 30e3); // an update is waiting: install it while nobody is looking
    if (!prefs.trayHintShown) {
      prefs.trayHintShown = true;
      savePrefs();
      notify(MAC ? 'Baizak Charts is still running in the menu bar, so your alerts keep working. Quit with ⌘Q or from its menu-bar icon.'
        : 'Baizak Charts is still running in the system tray, so your alerts keep working. Right-click the tray icon to quit.', 'Baizak Charts keeps running');
    }
  });
  win.on('closed', () => { win = null; });
}

function showWindow() {
  if (!win) createWindow(true);
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// ---------------------------------------------------------------- tray
function createTray() {
  // Mac: a black-and-transparent "template" icon, which macOS tints for light and dark menu bars
  const img = MAC ? nativeImage.createFromPath(icon('trayTemplate.png')) : nativeImage.createFromPath(icon('tray-32.png')).resize({ width: 16, height: 16 });
  if (MAC) img.setTemplateImage(true);
  tray = new Tray(img);
  tray.setToolTip('Baizak Charts: charts and alerts');
  if (!MAC) { tray.on('click', showWindow); tray.on('double-click', showWindow); } // (on a Mac, a click opens the menu)
  refreshTrayMenu();
}

// "Start with Windows" must point at the program you installed or downloaded; the portable version
// otherwise runs from a temporary copy that is deleted after each run.
const loginItem = () => ({ path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: ['--hidden'] });

function refreshTrayMenu() {
  const login = app.getLoginItemSettings(MAC ? undefined : loginItem());
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Baizak Charts', click: showWindow },
    ...(update.state === 'ready' && !update.manual ? [{ label: `Restart and update to ${update.version}`, click: () => installUpdate() }] : []),
    { type: 'separator' },
    {
      label: 'Keep running when the window is closed', type: 'checkbox', checked: prefs.closeToTray,
      click: (item) => { prefs.closeToTray = item.checked; savePrefs(); },
    },
    {
      label: MAC ? 'Open at login (in the menu bar)' : 'Start with Windows (in the tray)', type: 'checkbox', checked: !!login.openAtLogin,
      click: (item) => { app.setLoginItemSettings(MAC ? { openAtLogin: item.checked, openAsHidden: true } : { ...loginItem(), openAtLogin: item.checked }); refreshTrayMenu(); },
    },
    ...(updateMode() ? [{
      label: 'Update automatically', type: 'checkbox', checked: autoOn(),
      click: (item) => { prefs.autoUpdate = item.checked; savePrefs(); if (item.checked) autoUpdateSoon(3000); },
    }] : []),
    { type: 'separator' },
    { label: 'Quit Baizak Charts', click: () => { quitting = true; app.quit(); } },
  ]));
}

// ---------------------------------------------------------------- updates
// The app looks for a new version by itself (a minute after it starts, then every 4 hours), downloads it in
// the background and installs it on the next restart: right away when it's only running in the tray (it comes
// back in the tray), when you click "Restart now", or when you quit it. Tray menu: "Update automatically".
//  - Windows (installed): electron-updater (the release carries latest.yml).
//  - Mac: the app isn't signed with an Apple Developer ID, so macOS's own updater won't replace it. It
//    downloads the new .dmg, and once the app has quit a small script copies the new app over the old one and
//    opens it again ("replace"). Where it can't (running from the disk image, or from a folder it can't write
//    to), it opens the .dmg for you to drag into Applications ("download").
//  - The portable .exe and unpacked runs keep the "download from GitHub" link.
const RELEASES = 'https://github.com/EigenLayerovich/candela/releases';
const FEED = () => process.env.BAIZAK_UPDATE_FEED || RELEASES + '/latest/download';
const macBundle = () => path.resolve(process.execPath, '..', '..', '..'); // …/Baizak Charts.app
function macCanReplace() {
  const b = macBundle();
  if (!/\.app$/.test(b) || b.includes('/AppTranslocation/') || b.startsWith('/Volumes/')) return false;
  try { fs.accessSync(path.dirname(b), fs.constants.W_OK); fs.accessSync(b, fs.constants.W_OK); return true; } catch (e) { return false; }
}
const updateMode = () => (!app.isPackaged ? null : process.platform === 'win32' ? (process.env.PORTABLE_EXECUTABLE_FILE ? null : 'install') : MAC ? (macCanReplace() ? 'replace' : 'download') : null);
const autoOn = () => prefs.autoUpdate !== false;
const verParts = (v) => String(v || '').split('.').map((x) => parseInt(x, 10) || 0);
const isNewer = (a, b) => { const x = verParts(a), y = verParts(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const startHiddenFile = () => path.join(app.getPath('userData'), 'start-hidden');
let update = { state: 'idle' }, updater = null, updateLaunched = false, autoTimer = null;
const updLog = (...a) => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'update.log'), `${new Date().toISOString()} ${a.join(' ')}\n`); } catch (e) { /* ignore */ } };
function setUpdate(u) {
  update = u;
  if (u.state !== 'downloading' || u.percent % 5 === 0) updLog('update:', JSON.stringify(u));
  if (win && !win.isDestroyed()) win.webContents.send('candela:update', u);
  if (tray && (u.state === 'ready' || u.state === 'idle')) refreshTrayMenu();
}
function getUpdater() {
  if (updater) return updater;
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false;          // downloads are started here (startUpdate)
  autoUpdater.autoInstallOnAppQuit = false;  // and installed here, after the alert server has stopped
  autoUpdater.setFeedURL({ provider: 'generic', url: FEED() });
  autoUpdater.logger = { info: (m) => updLog('updater:', m), warn: (m) => updLog('updater warn:', m), error: (m) => updLog('updater error:', m), debug() {} };
  autoUpdater.on('download-progress', (p) => setUpdate({ state: 'downloading', version: update.version, percent: Math.floor(p.percent || 0) }));
  autoUpdater.on('update-downloaded', (info) => setUpdate({ state: 'ready', version: info.version }));
  updater = autoUpdater;
  return updater;
}
// the newest version in the feed (latest.yml is the same for Windows and Mac)
async function feedVersion() {
  const r = await net.fetch(FEED() + '/latest.yml', { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const m = /^version:\s*['"]?(\d+\.\d+\.\d+)/m.exec(await r.text());
  return m ? m[1] : null;
}
// wanted: the version the page saw on GitHub (empty: ask the feed). auto: started by the app itself, so a
// failure just means "try again later" (no error shown)
async function startUpdate(wanted, auto = false) {
  const mode = updateMode();
  if (!mode || update.state === 'downloading' || update.state === 'checking' || update.state === 'ready') return update;
  try {
    if (mode === 'install') {
      setUpdate({ state: 'checking' });
      const u = getUpdater(), r = await u.checkForUpdates();
      if (!r || !r.isUpdateAvailable) { setUpdate({ state: 'none', version: app.getVersion() }); return update; }
      setUpdate({ state: 'downloading', version: r.updateInfo.version, percent: 0 });
      await u.downloadUpdate();
    } else {
      let v = String(wanted || '').replace(/[^\d.]/g, '');
      if (!v) {
        setUpdate({ state: 'checking' });
        v = await feedVersion();
        if (!v || !isNewer(v, app.getVersion())) { setUpdate({ state: 'none', version: app.getVersion() }); return update; }
      }
      await downloadDmg(v, mode === 'download');
    }
  } catch (e) {
    updLog('update failed:', e && e.stack ? e.stack : e);
    if (auto) setUpdate({ state: 'idle' });
    else setUpdate({ state: 'error', version: update.version, message: e.friendly ? e.message : 'The download failed. Check your connection and try again, or download it from GitHub.' });
  }
  if (update.state === 'ready') setTimeout(maybeInstallNow, 2000);
  return update;
}
// Mac: the new .dmg. manual: into Downloads and opened in Finder (you drag it into Applications); otherwise
// kept with the app's data until it's installed
async function downloadDmg(version, manual) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Object.assign(new Error('Unknown version'), { friendly: true });
  const name = `Baizak-Charts-${version}-mac.dmg`, dir = manual ? app.getPath('downloads') : path.join(app.getPath('userData'), 'updates');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  setUpdate({ state: 'downloading', version, percent: 0 });
  const res = await net.fetch(`${FEED()}/${name}`);
  if (res.status === 404) throw Object.assign(new Error(`The Mac version of ${version} is still being built. Try again in a little while.`), { friendly: true });
  if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
  const total = +res.headers.get('content-length') || 0, out = fs.createWriteStream(file + '.part'), reader = res.body.getReader();
  let got = 0, last = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (!out.write(Buffer.from(value))) await new Promise((r) => out.once('drain', r));
    const pct = total ? Math.floor((got / total) * 100) : 0;
    if (pct !== last) { last = pct; setUpdate({ state: 'downloading', version, percent: pct }); }
  }
  await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  if (total && got !== total) throw new Error(`The download stopped early (${got} of ${total} bytes)`);
  fs.renameSync(file + '.part', file);
  setUpdate({ state: 'ready', version, file, manual: !!manual });
  if (manual) shell.openPath(file);
}
// Mac: once this app has quit, put the new version in place of this one (and open it again)
function macReplace(relaunch, hidden) {
  const dir = path.join(app.getPath('userData'), 'updates'), file = path.join(dir, 'install.sh');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, require('./macupdate.js').script({ pid: process.pid, dmg: update.file, app: macBundle(),
    log: path.join(app.getPath('userData'), 'update.log'), version: update.version, relaunch, hidden }));
  require('child_process').spawn('/bin/bash', [file], { detached: true, stdio: 'ignore' }).unref();
}
// restart on the new version now (hidden: it comes back in the tray only)
function installUpdate(hidden = false) {
  if (update.state !== 'ready' || updateLaunched) return;
  if (update.manual) { shell.openPath(update.file); return; } // Mac: show the disk image again
  updLog('installing', update.version);
  updateLaunched = true;
  if (hidden) try { fs.writeFileSync(startHiddenFile(), '1'); } catch (e) { /* opens with its window then */ }
  quitting = true; // let the window close
  if (MAC) { macReplace(true, hidden); app.quit(); return; }
  getUpdater().quitAndInstall(true, true); // quietly, then start the new version
}
// nobody is looking (only in the tray): restart on the new version right away, back in the tray
function maybeInstallNow() {
  if (update.state === 'ready' && !update.manual && autoOn() && !process.env.BAIZAK_UPDATE_SELFTEST && (!win || win.isDestroyed() || !win.isVisible())) installUpdate(true);
}
// quitting with a downloaded update: install it on the way out (after the alert server has stopped)
function installOnQuit() {
  if (update.state !== 'ready' || update.manual || updateLaunched || !autoOn()) return false;
  updateLaunched = true;
  updLog('installing on quit', update.version);
  if (MAC) { macReplace(false); return false; }
  try { getUpdater().quitAndInstall(true, false); return true; } catch (e) { updLog('install on quit failed:', e.message); return false; }
}
function autoUpdateSoon(ms) { clearTimeout(autoTimer); autoTimer = setTimeout(autoUpdate, ms); }
async function autoUpdate() {
  autoUpdateSoon(4 * 3600e3);
  if (!autoOn() || !updateMode() || process.env.BAIZAK_UPDATE_SELFTEST) return;
  if (update.state === 'ready') { maybeInstallNow(); return; }
  if (update.state === 'none' || update.state === 'error') update = { state: 'idle' };
  await startUpdate('', true);
}

// ---------------------------------------------------------------- notifications
function notify(body, title = 'Baizak Charts alert') {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body: body.replace(/^🔔 /, ''), icon: MAC ? undefined : icon('icon-256.png') });
  n.on('click', showWindow);
  n.show();
}

// ---------------------------------------------------------------- quitting
app.on('before-quit', () => { quitting = true; });
// Mac: clicking the Dock icon brings the window back
app.on('activate', () => { if (port) showWindow(); });
app.on('will-quit', (e) => {
  if (!server || stopping) return;
  // save alerts and close the server first. Electron ignores a second app.quit() once quitting has
  // begun, so exit directly when done (windows are already closed at this point).
  e.preventDefault();
  stopping = true;
  server.stop().finally(() => { if (!installOnQuit()) app.exit(0); });
});
app.on('window-all-closed', () => { /* stay in the tray */ });
