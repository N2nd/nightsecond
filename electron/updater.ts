import { app, BrowserWindow, ipcMain } from 'electron';
import { autoUpdater } from 'electron-updater';

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface UpdaterState {
  status: UpdaterStatus;
  currentVersion: string;
  availableVersion: string | null;
  progress: number;
  message: string;
  isPackaged: boolean;
}

let currentState: UpdaterState = {
  status: 'idle',
  currentVersion: app.getVersion(),
  availableVersion: null,
  progress: 0,
  message: 'Auto-update ready (UI preview mode in development).',
  isPackaged: app.isPackaged,
};

function broadcastState(window: BrowserWindow | null) {
  if (!window || window.isDestroyed()) return;
  window.webContents.send('updater:status-changed', currentState);
}

export function setupAutoUpdater(getWindow: () => BrowserWindow | null) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    currentState = {
      ...currentState,
      status: 'checking',
      message: 'Checking GitHub Releases for updates…',
    };
    broadcastState(getWindow());
  });

  autoUpdater.on('update-available', (info) => {
    currentState = {
      ...currentState,
      status: 'available',
      availableVersion: info.version,
      message: `Update v${info.version} is available.`,
    };
    broadcastState(getWindow());
  });

  autoUpdater.on('update-not-available', () => {
    currentState = {
      ...currentState,
      status: 'not-available',
      availableVersion: null,
      message: 'You are on the latest version.',
    };
    broadcastState(getWindow());
  });

  autoUpdater.on('download-progress', (progress) => {
    currentState = {
      ...currentState,
      status: 'downloading',
      progress: Math.round(progress.percent),
      message: `Downloading update (${Math.round(progress.percent)}%)…`,
    };
    broadcastState(getWindow());
  });

  autoUpdater.on('update-downloaded', (info) => {
    currentState = {
      ...currentState,
      status: 'downloaded',
      availableVersion: info.version,
      progress: 100,
      message: `Update v${info.version} downloaded. Restart to apply.`,
    };
    broadcastState(getWindow());
  });

  autoUpdater.on('error', (error) => {
    currentState = {
      ...currentState,
      status: 'error',
      message: error?.message ?? 'Update check failed.',
    };
    broadcastState(getWindow());
  });

  ipcMain.handle('updater:get-state', () => currentState);

  ipcMain.handle('updater:check', async () => {
    // UI-only phase: avoid live network checks until release feed is wired.
    if (!app.isPackaged) {
      currentState = {
        ...currentState,
        status: 'not-available',
        message: 'Dev preview mode — auto-updater activates in packaged builds.',
      };
      broadcastState(getWindow());
      return currentState;
    }

    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      currentState = {
        ...currentState,
        status: 'error',
        message: err instanceof Error ? err.message : 'Unable to check for updates.',
      };
      broadcastState(getWindow());
    }
    return currentState;
  });

  ipcMain.handle('updater:install', () => {
    if (app.isPackaged && currentState.status === 'downloaded') {
      autoUpdater.quitAndInstall();
    }
  });
}
