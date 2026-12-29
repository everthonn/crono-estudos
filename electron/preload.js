/**
 * electron/preload.js
 * Ponte segura entre o processo principal do Electron e o renderer (www/).
 * A aplicação atual funciona 100% com APIs Web (IndexedDB), mas este arquivo
 * já deixa o ponto de extensão preparado caso queira adicionar recursos nativos
 * no futuro (ex: ícone na bandeja do sistema ou atalhos globais).
 */
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cronoDesktop', {
  isElectron: true,
  platform: process.platform,
  hotkey: {
    set: (accelerator) => ipcRenderer.invoke('hotkey:set', accelerator),
    onToggle: (callback) => ipcRenderer.on('hotkey:toggle', callback)
  },
  floatingTimer: {
    open: () => ipcRenderer.send('floating-timer:open'),
    update: (data) => ipcRenderer.send('floating-timer:update', data),
    onData: (callback) => ipcRenderer.on('floating-timer:data', (_event, data) => callback(data)),
    action: (action) => ipcRenderer.send('floating-timer:action', action),
    onAction: (callback) => ipcRenderer.on('floating-timer:action', (_event, action) => callback(action))
  }
});
