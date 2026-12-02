import { join } from 'node:path';
import {
  app,
  BrowserWindow,
  Menu,
  nativeImage,
  protocol,
  shell,
  Tray,
  type MenuItemConstructorOptions
} from 'electron';
import { IPC_EVENTS } from '@shared/ipc-channels';
import { registerIpcHandlers } from './ipc';
import { ASSET_SCHEME, setupAssetProtocol } from './protocol';
import {
  listRunningSessions,
  onRunningSessionsChanged,
  reconcileActiveSessions,
  shutdownRunnerForAppExit,
  stopGame
} from './services/runner';
import { syncAllowedAssets } from './services/scanner';
import { store } from './services/store';

protocol.registerSchemesAsPrivileged([
  {
    scheme: ASSET_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
]);

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let shownTrayBalloon = false;

function resolveAppIconPath(): string {
  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  return app.isPackaged
    ? join(process.resourcesPath, 'resources', iconFile)
    : join(app.getAppPath(), 'resources', iconFile);
}

function updateTrayMenu(): void {
  if (!tray || tray.isDestroyed()) return;
  const sessions = listRunningSessions();

  tray.setToolTip(
    sessions.length > 0
      ? `Nightsecond — ${sessions.length === 1 ? sessions[0]?.displayName : `${sessions.length} titles`} running`
      : 'Nightsecond — XCL Launcher'
  );

  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Open Nightsecond',
      click: () => {
        showOrCreateMainWindow();
      }
    },
    { type: 'separator' }
  ];

  if (sessions.length > 0) {
    for (const s of sessions) {
      template.push({
        label: `Running: ${s.displayName} (PID ${s.pid})`,
        enabled: false
      });
      template.push({
        label: `Stop ${s.displayName}`,
        click: () => {
          void stopGame(s.gameId);
        }
      });
    }
    template.push({ type: 'separator' });
  }

  template.push({
    label:
      sessions.length > 0
        ? 'Quit Nightsecond (Keep Games Running)'
        : 'Quit Nightsecond',
    click: () => {
      isQuitting = true;
      app.quit();
    }
  });

  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function ensureTray(): Tray {
  if (tray && !tray.isDestroyed()) {
    updateTrayMenu();
    return tray;
  }

  const icon = nativeImage.createFromPath(resolveAppIconPath());
  tray = new Tray(icon);
  tray.on('click', () => {
    showOrCreateMainWindow();
  });
  tray.on('double-click', () => {
    showOrCreateMainWindow();
  });
  updateTrayMenu();
  return tray;
}

function destroyTray(): void {
  if (tray && !tray.isDestroyed()) {
    tray.destroy();
  }
  tray = null;
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#0E1117',
    icon: resolveAppIconPath(),
    title: 'Nightsecond — XCL Launcher',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send(IPC_EVENTS.WINDOW_MAXIMIZED_CHANGED, true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send(IPC_EVENTS.WINDOW_MAXIMIZED_CHANGED, false);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

function showOrCreateMainWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  } else {
    createWindow();
  }

  void store.getSettings().then((settings) => {
    if (settings.closeBehavior !== 'tray-always') {
      destroyTray();
    }
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showOrCreateMainWindow();
  });

  app.whenReady().then(async () => {
    if (process.platform === 'win32') {
      app.setAppUserModelId('dev.nightsecond.launcher');
    }
    setupAssetProtocol();
    await syncAllowedAssets();
    await reconcileActiveSessions();
    registerIpcHandlers(() => mainWindow);

    onRunningSessionsChanged(() => {
      updateTrayMenu();
    });

    const settings = await store.getSettings();
    if (settings.closeBehavior === 'tray-always') {
      ensureTray();
    }

    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    shutdownRunnerForAppExit();
    destroyTray();
  });

  app.on('window-all-closed', () => {
    if (isQuitting) {
      if (process.platform !== 'darwin') {
        app.quit();
      }
      return;
    }

    void store.getSettings().then((settings) => {
      const hasRunningGames = listRunningSessions().length > 0;
      const shouldStayInTray =
        settings.closeBehavior === 'tray-always' ||
        (settings.closeBehavior === 'tray-when-running' && hasRunningGames);

      if (shouldStayInTray) {
        const activeTray = ensureTray();
        if (process.platform === 'win32' && !shownTrayBalloon) {
          shownTrayBalloon = true;
          activeTray.displayBalloon({
            title: 'Nightsecond minimized to tray',
            content: hasRunningGames
              ? 'UI closed to free RAM & VRAM while your game runs. Click the tray icon to reopen.'
              : 'Nightsecond is running in the system tray. Right-click to quit.'
          });
        }
        return;
      }

      if (process.platform !== 'darwin') {
        app.quit();
      }
    });
  });
}
