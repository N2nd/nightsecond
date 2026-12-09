import { app, BrowserWindow, ipcMain } from 'electron';
import { autoUpdater, type UpdateInfo } from 'electron-updater';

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
  releaseName: string | null;
  releaseDate: string | null;
  releaseNotes: string[];
  progress: number;
  transferredBytes: number;
  totalBytes: number;
  bytesPerSecond: number;
  message: string;
  lastCheckedAt: string | null;
  isPackaged: boolean;
  repoUrl: string;
}

const LAUNCHER_RELEASES_URL = 'https://github.com/N2nd/nightsecond/releases';

function parseReleaseNotes(notes: UpdateInfo['releaseNotes']): string[] {
  if (!notes) return [];
  const raw =
    typeof notes === 'string'
      ? notes
      : Array.isArray(notes)
        ? notes
            .map((entry) => (typeof entry?.note === 'string' ? entry.note : ''))
            .filter(Boolean)
            .join('\n')
        : '';

  if (!raw) return [];

  const plain = raw
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  const lines: string[] = [];
  for (const rawLine of plain.split(/\r?\n/)) {
    const cleaned = rawLine
      .trim()
      .replace(/^[-*•]\s+/, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .trim();
    if (!cleaned || cleaned.length < 4) continue;
    lines.push(cleaned.length > 120 ? `${cleaned.slice(0, 117)}…` : cleaned);
    if (lines.length >= 5) break;
  }

  return lines;
}

let currentState: UpdaterState = {
  status: 'idle',
  currentVersion: app.getVersion(),
  availableVersion: null,
  releaseName: null,
  releaseDate: null,
  releaseNotes: [],
  progress: 0,
  transferredBytes: 0,
  totalBytes: 0,
  bytesPerSecond: 0,
  message: 'Nightsecond is up to date.',
  lastCheckedAt: null,
  isPackaged: app.isPackaged,
  repoUrl: LAUNCHER_RELEASES_URL,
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
      progress: 0,
      message: 'Checking for Nightsecond updates…',
    };
    broadcastState(getWindow());
  });

  autoUpdater.on('update-available', (info) => {
    currentState = {
      ...currentState,
      status: 'available',
      availableVersion: info.version,
      releaseName: info.releaseName || `v${info.version}`,
      releaseDate: info.releaseDate || null,
      releaseNotes: parseReleaseNotes(info.releaseNotes),
      progress: 0,
      transferredBytes: 0,
      totalBytes: 0,
      bytesPerSecond: 0,
      lastCheckedAt: new Date().toISOString(),
      message: `Nightsecond v${info.version} is available.`,
    };
    broadcastState(getWindow());
  });

  autoUpdater.on('update-not-available', () => {
    currentState = {
      ...currentState,
      status: 'not-available',
      availableVersion: null,
      releaseName: null,
      releaseDate: null,
      releaseNotes: [],
      progress: 0,
      lastCheckedAt: new Date().toISOString(),
      message: `Nightsecond v${currentState.currentVersion} is up to date.`,
    };
    broadcastState(getWindow());
  });

  autoUpdater.on('download-progress', (progress) => {
    const pct = Math.max(0, Math.min(100, Math.round(progress.percent)));
    currentState = {
      ...currentState,
      status: 'downloading',
      progress: pct,
      transferredBytes: progress.transferred,
      totalBytes: progress.total,
      bytesPerSecond: progress.bytesPerSecond,
      message: `Downloading Nightsecond update (${pct}%)…`,
    };
    broadcastState(getWindow());
  });

  autoUpdater.on('update-downloaded', (info) => {
    currentState = {
      ...currentState,
      status: 'downloaded',
      availableVersion: info.version,
      releaseName: info.releaseName || currentState.releaseName || `v${info.version}`,
      releaseDate: info.releaseDate || currentState.releaseDate,
      releaseNotes:
        currentState.releaseNotes.length > 0
          ? currentState.releaseNotes
          : parseReleaseNotes(info.releaseNotes),
      progress: 100,
      bytesPerSecond: 0,
      message: `Nightsecond v${info.version} downloaded. Restart to install.`,
    };
    broadcastState(getWindow());
  });

  autoUpdater.on('error', (error) => {
    currentState = {
      ...currentState,
      status: 'error',
      bytesPerSecond: 0,
      message: error?.message ?? 'Nightsecond update check failed.',
    };
    broadcastState(getWindow());
  });

  ipcMain.handle('updater:get-state', () => currentState);

  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) {
      currentState = {
        ...currentState,
        status: 'not-available',
        lastCheckedAt: new Date().toISOString(),
        message: 'Nightsecond is up to date.',
      };
      broadcastState(getWindow());
      return currentState;
    }

    if (currentState.status === 'checking' || currentState.status === 'downloading') {
      return currentState;
    }

    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      currentState = {
        ...currentState,
        status: 'error',
        message: err instanceof Error ? err.message : 'Unable to check for Nightsecond updates.',
      };
      broadcastState(getWindow());
    }
    return currentState;
  });

  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged) {
      currentState = {
        ...currentState,
        status: 'not-available',
        message: 'Nightsecond is up to date.',
      };
      broadcastState(getWindow());
      return currentState;
    }

    if (currentState.status !== 'available') {
      return currentState;
    }

    try {
      currentState = {
        ...currentState,
        status: 'downloading',
        progress: 0,
        transferredBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
        message: `Starting download for v${currentState.availableVersion}…`,
      };
      broadcastState(getWindow());
      await autoUpdater.downloadUpdate();
    } catch (err) {
      currentState = {
        ...currentState,
        status: 'error',
        bytesPerSecond: 0,
        message: err instanceof Error ? err.message : 'Launcher update download failed.',
      };
      broadcastState(getWindow());
    }
    return currentState;
  });

  ipcMain.handle('updater:install', () => {
    if (app.isPackaged && currentState.status === 'downloaded') {
      autoUpdater.quitAndInstall(false, true);
    }
  });

  if (app.isPackaged) {
    setTimeout(() => {
      if (currentState.status === 'idle') {
        void autoUpdater.checkForUpdates().catch(() => {
          // Startup check errors are surfaced through the updater 'error' listener.
        });
      }
    }, 4000);
  }
}
