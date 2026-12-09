import type { LarpSnapshot, LauncherConfig } from '../../electron/larpTypes';
import type { UpdaterState } from '../../electron/updater';

export interface LarpLauncherBridge {
  platform: string;
  window: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    onMaximizedChanged: (callback: (maximized: boolean) => void) => () => void;
  };
  app: {
    getVersion: () => Promise<string>;
  };
  larp: {
    getSnapshot: () => Promise<LarpSnapshot>;
    updateConfig: (patch: Partial<LauncherConfig>) => Promise<LarpSnapshot>;
    pickGameDir: () => Promise<LarpSnapshot>;
    pickLarpDir: () => Promise<LarpSnapshot>;
    openLarpDir: () => Promise<void>;
    openExternal: (url: string) => Promise<void>;
    checkUpdates: () => Promise<LarpSnapshot>;
    installOrUpdate: (options?: { forceFull?: boolean }) => Promise<LarpSnapshot>;
    launch: () => Promise<LarpSnapshot>;
    onSnapshot: (callback: (snapshot: LarpSnapshot) => void) => () => void;
  };
  updater: {
    getState: () => Promise<UpdaterState>;
    check: () => Promise<UpdaterState>;
    download: () => Promise<UpdaterState>;
    install: () => Promise<void>;
    onStatusChanged: (callback: (state: UpdaterState) => void) => () => void;
  };
}

declare global {
  interface Window {
    larpLauncher?: LarpLauncherBridge;
  }
}
