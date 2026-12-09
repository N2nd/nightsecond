import { contextBridge, ipcRenderer } from 'electron';
import type { LarpSnapshot, LauncherConfig } from './larpTypes';
import type { UpdaterState } from './updater';

const api = {
  platform: process.platform,
  window: {
    minimize: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: (): Promise<boolean> => ipcRenderer.invoke('window:toggle-maximize'),
    close: (): Promise<void> => ipcRenderer.invoke('window:close'),
    isMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:is-maximized'),
    onMaximizedChanged: (callback: (maximized: boolean) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, maximized: boolean) => {
        callback(maximized);
      };
      ipcRenderer.on('window:maximized-changed', listener);
      return () => ipcRenderer.removeListener('window:maximized-changed', listener);
    },
  },
  app: {
    getVersion: (): Promise<string> => ipcRenderer.invoke('app:get-version'),
  },
  larp: {
    getSnapshot: (): Promise<LarpSnapshot> => ipcRenderer.invoke('larp:get-snapshot'),
    updateConfig: (patch: Partial<LauncherConfig>): Promise<LarpSnapshot> =>
      ipcRenderer.invoke('larp:update-config', patch),
    pickGameDir: (): Promise<LarpSnapshot> => ipcRenderer.invoke('larp:pick-game-dir'),
    pickLarpDir: (): Promise<LarpSnapshot> => ipcRenderer.invoke('larp:pick-larp-dir'),
    openLarpDir: (): Promise<void> => ipcRenderer.invoke('larp:open-larp-dir'),
    openExternal: (url: string): Promise<void> =>
      ipcRenderer.invoke('larp:open-external', url),
    checkUpdates: (): Promise<LarpSnapshot> => ipcRenderer.invoke('larp:check-updates'),
    installOrUpdate: (options?: { forceFull?: boolean }): Promise<LarpSnapshot> =>
      ipcRenderer.invoke('larp:install-or-update', options),
    launch: (): Promise<LarpSnapshot> => ipcRenderer.invoke('larp:launch'),
    onSnapshot: (callback: (snapshot: LarpSnapshot) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, snapshot: LarpSnapshot) => {
        callback(snapshot);
      };
      ipcRenderer.on('larp:snapshot', listener);
      return () => ipcRenderer.removeListener('larp:snapshot', listener);
    },
  },
  updater: {
    getState: (): Promise<UpdaterState> => ipcRenderer.invoke('updater:get-state'),
    check: (): Promise<UpdaterState> => ipcRenderer.invoke('updater:check'),
    download: (): Promise<UpdaterState> => ipcRenderer.invoke('updater:download'),
    install: (): Promise<void> => ipcRenderer.invoke('updater:install'),
    onStatusChanged: (callback: (state: UpdaterState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: UpdaterState) => {
        callback(state);
      };
      ipcRenderer.on('updater:status-changed', listener);
      return () => ipcRenderer.removeListener('updater:status-changed', listener);
    },
  },
};

contextBridge.exposeInMainWorld('larpLauncher', api);
