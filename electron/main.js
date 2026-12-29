/**
 * electron/main.js
 * Processo principal do Electron para empacotar a pasta ../www.
 *
 * Recursos:
 *  - Splash screen leve e sem bordas exibida imediatamente enquanto a janela principal carrega
 *  - Ícone próprio (build/icon.ico no Windows / build/icon.png em outros sistemas)
 *  - Segurança: contextIsolation=true, nodeIntegration=false, sandbox=true
 *  - Persistência: loadFile() mantém o IndexedDB na pasta userData do sistema
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, Menu, Tray, nativeImage, shell, ipcMain, globalShortcut } = require('electron');

const MIN_SPLASH_MS = 1100;

let splashWindow = null;
let mainWindow = null;
let trayIcon = null;
let floatingWindow = null;
let isQuitting = false;
let timerHotkey = 'Control+Alt+P';

function registerTimerHotkey(accelerator) {
  if (!accelerator || typeof accelerator !== 'string') return false;
  const previous = timerHotkey;
  if (previous) globalShortcut.unregister(previous);
  const registered = globalShortcut.register(accelerator, () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('hotkey:toggle');
  });
  if (registered) timerHotkey = accelerator;
  else if (previous) globalShortcut.register(previous, () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('hotkey:toggle');
  });
  return registered;
}

ipcMain.handle('hotkey:set', (_event, accelerator) => registerTimerHotkey(accelerator));

/** Resolve o melhor ícone disponível (ICO no Windows, PNG como fallback). */
function resolveIconPath() {
  const icoPath = path.join(__dirname, '..', 'build', 'icon.ico');
  const pngPath = path.join(__dirname, '..', 'build', 'icon.png');
  if (process.platform === 'win32' && fs.existsSync(icoPath)) return icoPath;
  if (fs.existsSync(pngPath)) return pngPath;
  return undefined;
}

function createSplashWindow(iconPath) {
  splashWindow = new BrowserWindow({
    width: 380,
    height: 300,
    frame: false,
    transparent: true,
    resizable: false,
    center: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#00000000',
    icon: iconPath,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  splashWindow.loadFile(path.join(__dirname, 'splash.html'));

  splashWindow.on('closed', () => {
    splashWindow = null;
  });
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createTrayIcon(iconPath) {
  const image = iconPath ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty();
  trayIcon = new Tray(image);
  trayIcon.setToolTip('CronoEstudos continua ativo em segundo plano');
  trayIcon.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir CronoEstudos', click: showMainWindow },
    { type: 'separator' },
    { label: 'Sair', click: () => { isQuitting = true; app.quit(); } }
  ]));
  trayIcon.on('click', showMainWindow);
  trayIcon.on('double-click', showMainWindow);
}

function createMainWindow(iconPath) {
  const startedAt = Date.now();

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 380,
    minHeight: 600,
    show: false, // Só exibe após ready-to-show e término da splash
    backgroundColor: '#0b0e14',
    title: 'CronoEstudos',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  // Carrega a mesma interface web usada pelo navegador e pelo Capacitor
  mainWindow.loadFile(path.join(__dirname, '..', 'www', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    const elapsed = Date.now() - startedAt;
    const waitMs = Math.max(0, MIN_SPLASH_MS - elapsed);

    setTimeout(() => {
      if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.close();
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    }, waitMs);
  });

  // Abre links externos no navegador padrão do sistema
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Fechar a janela mantém o cronômetro vivo; para sair, use o menu da bandeja.
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function createFloatingWindow() {
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.show();
    floatingWindow.focus();
    return;
  }
  floatingWindow = new BrowserWindow({
    width: 300, height: 190, minWidth: 260, minHeight: 170,
    alwaysOnTop: true, frame: false, resizable: true, show: false,
    backgroundColor: '#10141d', title: 'CronoEstudos · Timer',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  floatingWindow.loadFile(path.join(__dirname, 'floating.html'));
  floatingWindow.once('ready-to-show', () => floatingWindow && floatingWindow.show());
  floatingWindow.on('closed', () => { floatingWindow = null; });
}

ipcMain.on('floating-timer:open', createFloatingWindow);
ipcMain.on('floating-timer:update', (_event, data) => {
  if (floatingWindow && !floatingWindow.isDestroyed()) floatingWindow.webContents.send('floating-timer:data', data);
});
ipcMain.on('floating-timer:action', (_event, action) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('floating-timer:action', action);
});

// Garante instância única do app no desktop
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(() => {
    registerTimerHotkey(timerHotkey);
    const iconPath = resolveIconPath();
    createTrayIcon(iconPath);
    createSplashWindow(iconPath);
    createMainWindow(iconPath);

    app.on('activate', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        showMainWindow();
      } else {
        createMainWindow(iconPath);
      }
    });
  });
}

app.on('window-all-closed', () => {
  // O processo continua residente até o usuário escolher "Sair" na bandeja.
});

app.on('before-quit', () => {
  isQuitting = true;
  globalShortcut.unregisterAll();
});
