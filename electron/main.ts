import { app, BrowserWindow, dialog, ipcMain, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { LarpManager } from './larpManager';
import type { LauncherConfig } from './larpTypes';
import { setupAutoUpdater } from './updater';

let mainWindow: BrowserWindow | null = null;
let larpManager: LarpManager | null = null;

function createWindow() {
  const iconPath = process.platform === 'win32'
    ? path.join(__dirname, '../build/icon.ico')
    : path.join(__dirname, '../build/icon.png');

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 1024,
    minHeight: 620,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#452456',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', false);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  if (!process.env.VITE_DEV_SERVER_URL) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:;",
          ],
        },
      });
    });
  }

  larpManager = new LarpManager();
  larpManager.onSnapshot((snapshot) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('larp:snapshot', snapshot);
    }
  });

  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });

  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false);
  ipcMain.handle('app:get-version', () => app.getVersion());

  ipcMain.handle('larp:get-snapshot', () => larpManager!.getSnapshot());

  ipcMain.handle('larp:update-config', (_event, patch: Partial<LauncherConfig>) =>
    larpManager!.updateConfig(patch),
  );

  ipcMain.handle('larp:pick-game-dir', async () => {
    if (!mainWindow) return larpManager!.getSnapshot();
    const current = larpManager!.getSnapshot().config.gameDir;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Game Folder',
      defaultPath: current && fs.existsSync(current) ? current : undefined,
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return larpManager!.getSnapshot();
    }
    return larpManager!.updateConfig({ gameDir: result.filePaths[0] });
  });

  ipcMain.handle('larp:pick-larp-dir', async () => {
    if (!mainWindow) return larpManager!.getSnapshot();
    const current = larpManager!.getSnapshot().config.larpDir;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Install Folder',
      defaultPath: current && fs.existsSync(current) ? current : undefined,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return larpManager!.getSnapshot();
    }
    return larpManager!.updateConfig({ larpDir: result.filePaths[0] });
  });

  ipcMain.handle('larp:open-larp-dir', async () => {
    const dir = larpManager!.getSnapshot().config.larpDir;
    fs.mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
  });

  ipcMain.handle('larp:open-external', async (_event, url: string) => {
    if (typeof url === 'string' && /^https:\/\/github\.com\//i.test(url)) {
      await shell.openExternal(url);
    }
  });

  ipcMain.handle('larp:check-updates', () => larpManager!.checkForUpdates());

  ipcMain.handle(
    'larp:install-or-update',
    (_event, options?: { forceFull?: boolean }) =>
      larpManager!.installOrUpdate(options),
  );

  ipcMain.handle('larp:launch', () => larpManager!.launchGame());

  setupAutoUpdater(() => mainWindow);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
