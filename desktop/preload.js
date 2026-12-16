/* What the page can ask of the desktop app: show a Windows notification, which version it is, copy an image,
 * install updates, details for a problem report, and cloud folder sync. */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('candelaDesktop', {
  notify: (message) => ipcRenderer.send('candela:notify', String(message)),
  version: String(ipcRenderer.sendSync('candela:version') || ''),
  serverToken: String(ipcRenderer.sendSync('candela:server-token') || ''), // the alert server's API key for this session
  platform: process.platform, // 'win32' or 'darwin'
  // updates: mode 'install' (Windows installer: the app installs them), 'download' (Mac: it saves and opens
  // the .dmg, you drag it into Applications) or null (from GitHub)
  update: {
    mode: ipcRenderer.sendSync('candela:update-mode'),
    auto: !!ipcRenderer.sendSync('candela:update-auto'), // updates download and install by themselves
    start: (version) => ipcRenderer.invoke('candela:update-start', String(version || '')),
    state: () => ipcRenderer.invoke('candela:update-state'),
    install: () => ipcRenderer.send('candela:update-install'),
    onChange: (cb) => { ipcRenderer.on('candela:update', (_e, u) => cb(u)); },
  },
  diagnostics: () => ipcRenderer.invoke('candela:diagnostics'), // for "Report a problem"
  mcpBridge: () => ipcRenderer.invoke('candela:mcp-bridge'), // how Claude Desktop starts the AI connector bridge
  copyImage: (dataUrl) => ipcRenderer.invoke('candela:copy-image', String(dataUrl)), // resolves true when copied
  // cloud folder sync: your setup in a folder iCloud Drive, OneDrive, Dropbox or Google Drive copies around
  sync: {
    device: String(ipcRenderer.sendSync('candela:sync-device') || ''),
    suggest: () => ipcRenderer.invoke('candela:sync-suggest'),
    pick: () => ipcRenderer.invoke('candela:sync-pick'),
    read: (folder) => ipcRenderer.invoke('candela:sync-read', String(folder)),
    write: (folder, text, opts) => ipcRenderer.invoke('candela:sync-write', String(folder), String(text), opts || {}),
    writeNow: (folder, text, opts) => ipcRenderer.sendSync('candela:sync-write-now', String(folder), String(text), opts || {}),
    history: (folder) => ipcRenderer.invoke('candela:sync-history', String(folder)),
    readBackup: (folder, name) => ipcRenderer.invoke('candela:sync-read-backup', String(folder), String(name)),
    open: (folder) => ipcRenderer.invoke('candela:sync-open', String(folder)),
  },
});
