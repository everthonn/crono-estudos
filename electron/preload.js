/**
 * electron/preload.js
 * Ponte segura entre o processo principal do Electron e o renderer (www/).
 * A aplicação atual funciona 100% com APIs Web (IndexedDB), mas este arquivo
 * já deixa o ponto de extensão preparado caso queira adicionar recursos nativos
 * no futuro (ex: ícone na bandeja do sistema ou atalhos globais).
 */
'use strict';

const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('cronoDesktop', {
  isElectron: true,
  platform: process.platform
});
