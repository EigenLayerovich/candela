/* What the page can ask of the desktop app: show a Windows notification, which version it is, copy an image,
 * install updates, and details for a problem report. */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('candelaDesktop', {
  notify: (message) => ipcRenderer.send('candela:notify', String(message)),
  version: String(ipcRenderer.sendSync('candela:version') || ''),
  platform: process.platform, // 'win32' or 'darwin'
  // updates: mode 'install' (Windows installer: the app installs them), 'download' (Mac: the app fetches the
  // .dmg and opens it) or null (download from GitHub)
  update: {
    mode: ipcRenderer.sendSync('candela:update-mode'),
    start: (version) => ipcRenderer.invoke('candela:update-start', String(version || '')),
    state: () => ipcRenderer.invoke('candela:update-state'),
    install: () => ipcRenderer.send('candela:update-install'),
    onChange: (cb) => { ipcRenderer.on('candela:update', (_e, u) => cb(u)); },
  },
  diagnostics: () => ipcRenderer.invoke('candela:diagnostics'), // for "Report a problem"
  copyImage: (dataUrl) => ipcRenderer.invoke('candela:copy-image', String(dataUrl)), // resolves true when copied
});
