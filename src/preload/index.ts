import { contextBridge, ipcRenderer } from 'electron';
import { IPC, IPC_EVENTS } from '@shared/ipc-channels';
import type {
  BuildProgressEvent,
  CacheInfo,
  CliCommandResult,
  GameEntry,
  GameOverridePatch,
  LauncherSettings,
  LogLine,
  NvidiaDxCacheResetResult,
  NvidiaDxCacheScope,
  PrecompileJob,
  RunningSession,
  SaveXclPresetInput,
  SaveXclTomlInput,
  SystemInfo,
  XclGameConfigPayload,
  XclPreset,
  XclRepoActionResult,
  XclRepoBranchList,
  XclRepoCheckoutInput,
  XclRepoCloneInput,
  XclRepoProgressEvent,
  XclRepoStatus,
  XclRepoUpdateInput,
  XclReportSummary
} from '@shared/types';

export interface NightsecondApi {
  window: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    isMaximized: () => Promise<boolean>;
    close: () => Promise<void>;
    onMaximizedChanged: (cb: (isMax: boolean) => void) => () => void;
  };
  system: {
    getInfo: () => Promise<SystemInfo>;
    pickDirectory: (title?: string) => Promise<string | null>;
    pickFile: (options?: {
      title?: string;
      filters?: Array<{ name: string; extensions: string[] }>;
    }) => Promise<string | null>;
    openPath: (targetPath: string) => Promise<{ ok: boolean; error?: string }>;
    openExternal: (url: string) => Promise<void>;
  };
  settings: {
    get: () => Promise<LauncherSettings>;
    update: (patch: Partial<LauncherSettings>) => Promise<LauncherSettings>;
    buildXclFromSource: (buildId: string) => Promise<CliCommandResult>;
    onBuildProgress: (cb: (event: BuildProgressEvent) => void) => () => void;
  };
  presets: {
    list: () => Promise<XclPreset[]>;
    save: (input: SaveXclPresetInput) => Promise<XclPreset[]>;
    delete: (id: string) => Promise<XclPreset[]>;
    applyToGame: (gameId: string, presetId: string) => Promise<GameEntry>;
    applyGlobal: (presetId: string) => Promise<LauncherSettings>;
    exportToFile: (presetId?: string) => Promise<string | null>;
    importFromFile: () => Promise<{
      importedCount: number;
      filePath: string | null;
      presets: XclPreset[];
    }>;
  };
  xclRepo: {
    getStatus: (fetchRemote?: boolean) => Promise<XclRepoStatus>;
    listBranches: (repoUrl?: string) => Promise<XclRepoBranchList>;
    clone: (input: XclRepoCloneInput) => Promise<XclRepoActionResult>;
    update: (input?: XclRepoUpdateInput) => Promise<XclRepoActionResult>;
    checkout: (input: XclRepoCheckoutInput) => Promise<XclRepoActionResult>;
    build: () => Promise<XclRepoActionResult>;
    onProgress: (cb: (event: XclRepoProgressEvent) => void) => () => void;
  };
  library: {
    list: () => Promise<GameEntry[]>;
    scan: () => Promise<GameEntry[]>;
    addFolder: (folderPath: string) => Promise<GameEntry[]>;
    removeRoot: (folderPath: string) => Promise<GameEntry[]>;
    addSingleGame: (gameDir: string) => Promise<{ added: GameEntry; games: GameEntry[] }>;
    updateGame: (patch: GameOverridePatch) => Promise<GameEntry>;
    removeGame: (gameId: string) => Promise<GameEntry[]>;
  };
  xclConfig: {
    read: (titleKey: string) => Promise<XclGameConfigPayload>;
    write: (payload: SaveXclTomlInput) => Promise<XclGameConfigPayload>;
  };
  runner: {
    launch: (gameId: string) => Promise<RunningSession>;
    stop: (gameId: string) => Promise<void>;
    listSessions: () => Promise<RunningSession[]>;
    getRecentLogs: () => Promise<LogLine[]>;
    onLogLine: (cb: (line: LogLine) => void) => () => void;
    onSessionChanged: (cb: (sessions: RunningSession[]) => void) => () => void;
  };
  diagnostics: {
    getCacheInfo: (titleKey: string, forceRefresh?: boolean) => Promise<CacheInfo>;
    clearCache: (scope: 'dxil' | 'driver' | 'all', titleKey?: string) => Promise<CacheInfo>;
    resetNvidiaDxCache: (
      scope: NvidiaDxCacheScope,
      titleKey?: string
    ) => Promise<NvidiaDxCacheResetResult>;
    readReport: (titleKey: string) => Promise<XclReportSummary>;
    readLogTail: (titleKey: string) => Promise<string[]>;
    runInspect: (gameId: string) => Promise<CliCommandResult>;
    runShaders: (gameId: string) => Promise<CliCommandResult>;
    precompileShaders: (
      gameId: string,
      options?: { usedOnly?: boolean }
    ) => Promise<CliCommandResult>;
    cancelPrecompile: (gameId: string) => Promise<void>;
    listPrecompiles: () => Promise<PrecompileJob[]>;
    onPrecompileChanged: (cb: (jobs: PrecompileJob[]) => void) => () => void;
    exportBundle: (gameId: string) => Promise<string | null>;
  };
}

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T): void => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const api: NightsecondApi = {
  window: {
    minimize: () => ipcRenderer.invoke(IPC.WINDOW_MINIMIZE),
    toggleMaximize: () => ipcRenderer.invoke(IPC.WINDOW_MAXIMIZE_TOGGLE),
    isMaximized: () => ipcRenderer.invoke(IPC.WINDOW_IS_MAXIMIZED),
    close: () => ipcRenderer.invoke(IPC.WINDOW_CLOSE),
    onMaximizedChanged: (cb) => subscribe<boolean>(IPC_EVENTS.WINDOW_MAXIMIZED_CHANGED, cb)
  },
  system: {
    getInfo: () => ipcRenderer.invoke(IPC.SYSTEM_INFO),
    pickDirectory: (title) => ipcRenderer.invoke(IPC.PICK_DIRECTORY, title),
    pickFile: (options) => ipcRenderer.invoke(IPC.PICK_FILE, options),
    openPath: (targetPath) => ipcRenderer.invoke(IPC.OPEN_PATH, targetPath),
    openExternal: (url) => ipcRenderer.invoke(IPC.OPEN_EXTERNAL, url)
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
    update: (patch) => ipcRenderer.invoke(IPC.SETTINGS_UPDATE, patch),
    buildXclFromSource: (buildId) => ipcRenderer.invoke(IPC.BUILD_RUN_SOURCE, buildId),
    onBuildProgress: (cb) => subscribe<BuildProgressEvent>(IPC_EVENTS.BUILD_PROGRESS, cb)
  },
  presets: {
    list: () => ipcRenderer.invoke(IPC.PRESETS_LIST),
    save: (input) => ipcRenderer.invoke(IPC.PRESETS_SAVE, input),
    delete: (id) => ipcRenderer.invoke(IPC.PRESETS_DELETE, id),
    applyToGame: (gameId, presetId) =>
      ipcRenderer.invoke(IPC.PRESETS_APPLY_TO_GAME, { gameId, presetId }),
    applyGlobal: (presetId) => ipcRenderer.invoke(IPC.PRESETS_APPLY_GLOBAL, presetId),
    exportToFile: (presetId) => ipcRenderer.invoke(IPC.PRESETS_EXPORT, presetId),
    importFromFile: () => ipcRenderer.invoke(IPC.PRESETS_IMPORT)
  },
  xclRepo: {
    getStatus: (fetchRemote) => ipcRenderer.invoke(IPC.XCL_REPO_STATUS, fetchRemote),
    listBranches: (repoUrl) => ipcRenderer.invoke(IPC.XCL_REPO_LIST_BRANCHES, repoUrl),
    clone: (input) => ipcRenderer.invoke(IPC.XCL_REPO_CLONE, input),
    update: (input) => ipcRenderer.invoke(IPC.XCL_REPO_UPDATE, input),
    checkout: (input) => ipcRenderer.invoke(IPC.XCL_REPO_CHECKOUT, input),
    build: () => ipcRenderer.invoke(IPC.XCL_REPO_BUILD),
    onProgress: (cb) => subscribe<XclRepoProgressEvent>(IPC_EVENTS.XCL_REPO_PROGRESS, cb)
  },
  library: {
    list: () => ipcRenderer.invoke(IPC.LIBRARY_LIST),
    scan: () => ipcRenderer.invoke(IPC.LIBRARY_SCAN),
    addFolder: (folderPath) => ipcRenderer.invoke(IPC.LIBRARY_ADD_FOLDER, folderPath),
    removeRoot: (folderPath) => ipcRenderer.invoke(IPC.LIBRARY_REMOVE_ROOT, folderPath),
    addSingleGame: (gameDir) => ipcRenderer.invoke(IPC.LIBRARY_ADD_SINGLE_GAME, gameDir),
    updateGame: (patch) => ipcRenderer.invoke(IPC.LIBRARY_UPDATE_GAME, patch),
    removeGame: (gameId) => ipcRenderer.invoke(IPC.LIBRARY_REMOVE_GAME, gameId)
  },
  xclConfig: {
    read: (titleKey) => ipcRenderer.invoke(IPC.XCL_CONFIG_READ, titleKey),
    write: (payload) => ipcRenderer.invoke(IPC.XCL_CONFIG_WRITE, payload)
  },
  runner: {
    launch: (gameId) => ipcRenderer.invoke(IPC.GAME_LAUNCH, gameId),
    stop: (gameId) => ipcRenderer.invoke(IPC.GAME_STOP, gameId),
    listSessions: () => ipcRenderer.invoke(IPC.SESSIONS_LIST),
    getRecentLogs: () => ipcRenderer.invoke(IPC.RUNNER_RECENT_LOGS),
    onLogLine: (cb) => subscribe<LogLine>(IPC_EVENTS.LOG_LINE, cb),
    onSessionChanged: (cb) => subscribe<RunningSession[]>(IPC_EVENTS.SESSION_CHANGED, cb)
  },
  diagnostics: {
    getCacheInfo: (titleKey, forceRefresh) =>
      ipcRenderer.invoke(IPC.DIAG_CACHE_INFO, titleKey, forceRefresh),
    clearCache: (scope, titleKey) => ipcRenderer.invoke(IPC.DIAG_CLEAR_CACHE, scope, titleKey),
    resetNvidiaDxCache: (scope, titleKey) =>
      ipcRenderer.invoke(IPC.DIAG_RESET_NVIDIA_DXCACHE, scope, titleKey),
    readReport: (titleKey) => ipcRenderer.invoke(IPC.DIAG_READ_REPORT, titleKey),
    readLogTail: (titleKey) => ipcRenderer.invoke(IPC.DIAG_READ_LOG, titleKey),
    runInspect: (gameId) => ipcRenderer.invoke(IPC.DIAG_RUN_INSPECT, gameId),
    runShaders: (gameId) => ipcRenderer.invoke(IPC.DIAG_RUN_SHADERS, gameId),
    precompileShaders: (gameId, options) =>
      ipcRenderer.invoke(IPC.DIAG_PRECOMPILE_SHADERS, gameId, options),
    cancelPrecompile: (gameId) => ipcRenderer.invoke(IPC.DIAG_CANCEL_PRECOMPILE, gameId),
    listPrecompiles: () => ipcRenderer.invoke(IPC.DIAG_LIST_PRECOMPILES),
    onPrecompileChanged: (cb) => subscribe<PrecompileJob[]>(IPC_EVENTS.PRECOMPILE_CHANGED, cb),
    exportBundle: (gameId) => ipcRenderer.invoke(IPC.DIAG_EXPORT_BUNDLE, gameId)
  }
};

contextBridge.exposeInMainWorld('nightsecond', api);
