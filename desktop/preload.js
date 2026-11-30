/* What the page can ask of the desktop app: show a Windows notification, which version it is, and copy an image. */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('candelaDesktop', {
  notify: (message) => ipcRenderer.send('candela:notify', String(message)),
  version: String(ipcRenderer.sendSync('candela:version') || ''),
  platform: process.platform, // 'win32' or 'darwin'
  copyImage: (dataUrl) => ipcRenderer.invoke('candela:copy-image', String(dataUrl)), // resolves true when copied
});
