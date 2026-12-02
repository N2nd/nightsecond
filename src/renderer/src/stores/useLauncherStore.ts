import { toast } from 'sonner';
import { create } from 'zustand';
import {
  DEFAULT_XCL_REPO_URL,
  type BuildProgressEvent,
  type GameEntry,
  type GameOverridePatch,
  type LauncherSettings,
  type LogLine,
  type PrecompileJob,
  type RunningSession,
  type SaveXclPresetInput,
  type SortBy,
  type SystemInfo,
  type UiMode,
  type ViewLayout,
  type XclPreset,
  type XclRepoProgressEvent
} from '@shared/types';
import { runViewTransition } from '@renderer/lib/view-transition';

export type ActiveView = 'library' | 'game-detail' | 'diagnostics' | 'settings';

export type ToastKind = 'info' | 'success' | 'error';

const DEFAULT_SETTINGS: LauncherSettings = {
  uiMode: 'simple',
  libraryRoots: [],
  manualGameDirs: [],
  xclBuilds: [],
  xclRepoDir: null,
  xclRepoUrl: DEFAULT_XCL_REPO_URL,
  xclRepoBranch: 'main',
  defaultConsoleType: 'anaconda',
  defaultGamertag: 'Nightsecond',
  xclDataDirOverride: null,
  shaderCacheDirOverride: null,
  globalEnvOverrides: {},
  globalUnsetEnvKeys: [],
  autoResetNvidiaDxCacheGb: null,
  closeBehavior: 'quit',
  viewLayout: 'grid',
  sortBy: 'name'
};

export interface RepoProgressState {
  active: boolean;
  op: XclRepoProgressEvent['op'];
  stage: XclRepoProgressEvent['stage'];
  phase: string;
  line: string;
  percent: number | null;
}

interface LauncherState {
  initialized: boolean;
  scanning: boolean;
  isMaximized: boolean;
  systemInfo: SystemInfo | null;
  settings: LauncherSettings;
  presets: XclPreset[];
  games: GameEntry[];
  sessions: RunningSession[];
  activePrecompiles: PrecompileJob[];
  precompileRevision: number;
  logs: LogLine[];
  buildLogs: Record<string, string[]>;
  repoLogs: string[];
  repoProgress: RepoProgressState | null;
  activeView: ActiveView;
  selectedGameId: string | null;
  searchQuery: string;
  favoritesOnly: boolean;

  init: () => Promise<() => void>;
  setView: (view: ActiveView, gameId?: string) => void;
  setUiMode: (mode: UiMode) => Promise<void>;
  toggleUiMode: () => Promise<void>;
  setSearchQuery: (q: string) => void;
  setFavoritesOnly: (v: boolean) => void;
  setViewLayout: (layout: ViewLayout) => Promise<void>;
  setSortBy: (sort: SortBy) => Promise<void>;
  updateSettings: (patch: Partial<LauncherSettings>) => Promise<void>;
  refreshSettings: () => Promise<void>;
  refreshPresets: () => Promise<void>;
  savePreset: (input: SaveXclPresetInput) => Promise<XclPreset[]>;
  deletePreset: (id: string) => Promise<void>;
  applyPresetToGame: (gameId: string, presetId: string) => Promise<GameEntry | null>;
  applyPresetGlobally: (presetId: string) => Promise<void>;
  exportPresets: (presetId?: string) => Promise<string | null>;
  importPresets: () => Promise<number>;
  clearRepoLogs: () => void;
  pickShaderCacheDir: () => Promise<string | null>;
  resetShaderCacheDir: () => Promise<void>;
  rescanLibrary: () => Promise<void>;
  addLibraryRoot: () => Promise<void>;
  removeLibraryRoot: (root: string) => Promise<void>;
  addSingleGameFolder: () => Promise<void>;
  updateGame: (patch: GameOverridePatch) => Promise<void>;
  removeGame: (gameId: string) => Promise<void>;
  launchGame: (gameId: string) => Promise<void>;
  stopGame: (gameId: string) => Promise<void>;
  startPrecompile: (gameId: string, usedOnly?: boolean) => Promise<void>;
  cancelPrecompile: (gameId: string) => Promise<void>;
  clearLogs: (gameId?: string) => void;
  notify: (kind: ToastKind, message: string) => void;
}

const MAX_LOGS = 4000;

export const useLauncherStore = create<LauncherState>((set, get) => ({
  initialized: false,
  scanning: false,
  isMaximized: false,
  systemInfo: null,
  settings: DEFAULT_SETTINGS,
  presets: [],
  games: [],
  sessions: [],
  activePrecompiles: [],
  precompileRevision: 0,
  logs: [],
  buildLogs: {},
  repoLogs: [],
  repoProgress: null,
  activeView: 'library',
  selectedGameId: null,
  searchQuery: '',
  favoritesOnly: false,

  notify: (kind, message) => {
    if (kind === 'success') toast.success(message);
    else if (kind === 'error') toast.error(message);
    else toast.info(message);
  },

  init: async () => {
    const api = window.nightsecond;
    const [
      settings,
      presets,
      games,
      sessions,
      recentLogs,
      activePrecompiles,
      systemInfo,
      isMaximized
    ] = await Promise.all([
      api.settings.get(),
      api.presets.list(),
      api.library.list(),
      api.runner.listSessions(),
      api.runner.getRecentLogs(),
      api.diagnostics.listPrecompiles(),
      api.system.getInfo(),
      api.window.isMaximized()
    ]);

    set({
      initialized: true,
      settings,
      presets,
      games,
      sessions,
      logs: recentLogs,
      activePrecompiles,
      systemInfo,
      isMaximized
    });

    const unsubLog = api.runner.onLogLine((line) => {
      set((state) => {
        const next = state.logs.length >= MAX_LOGS ? state.logs.slice(-(MAX_LOGS - 1)) : state.logs;
        return { logs: [...next, line] };
      });
    });

    const unsubSessions = api.runner.onSessionChanged((nextSessions) => {
      set({ sessions: nextSessions });
      void api.library.list().then((refreshed) => set({ games: refreshed }));
    });

    const unsubBuild = api.settings.onBuildProgress((evt: BuildProgressEvent) => {
      set((state) => {
        const prev = state.buildLogs[evt.buildId] ?? [];
        const nextLines = prev.length > 800 ? prev.slice(-799) : prev;
        return {
          buildLogs: {
            ...state.buildLogs,
            [evt.buildId]: [...nextLines, `[${evt.stage}] ${evt.line}`]
          }
        };
      });
    });

    const unsubRepo = api.xclRepo.onProgress((evt: XclRepoProgressEvent) => {
      set((state) => {
        const nextLines =
          state.repoLogs.length > 800 ? state.repoLogs.slice(-799) : state.repoLogs;
        const defaultPhase =
          evt.op === 'clone'
            ? 'Downloading repository'
            : evt.op === 'update'
              ? 'Updating repository'
              : evt.op === 'checkout'
                ? 'Switching branch'
                : evt.op === 'build'
                  ? 'Building xcl.exe'
                  : 'Checking GitHub';
        const nextPercent =
          evt.stage === 'done'
            ? 100
            : evt.percent !== undefined
              ? evt.percent
              : state.repoProgress?.op === evt.op
                ? state.repoProgress.percent
                : null;
        return {
          repoLogs: [...nextLines, `[${evt.op}] ${evt.line}`],
          repoProgress: {
            active: evt.stage === 'running',
            op: evt.op,
            stage: evt.stage,
            phase: evt.phase ?? defaultPhase,
            line: evt.line,
            percent: nextPercent
          }
        };
      });
    });

    const unsubPrecompiles = api.diagnostics.onPrecompileChanged((nextJobs) => {
      set((state) => ({
        activePrecompiles: nextJobs,
        precompileRevision:
          nextJobs.length < state.activePrecompiles.length
            ? state.precompileRevision + 1
            : state.precompileRevision
      }));
    });

    const unsubMax = api.window.onMaximizedChanged((max) => set({ isMaximized: max }));

    return () => {
      unsubLog();
      unsubSessions();
      unsubBuild();
      unsubRepo();
      unsubPrecompiles();
      unsubMax();
    };
  },

  setView: (view, gameId) => {
    const headingId =
      view === 'game-detail'
        ? 'game-detail-heading'
        : view === 'diagnostics'
          ? 'diagnostics-heading'
          : view === 'settings'
            ? 'settings-heading'
            : 'library-heading';

    runViewTransition(() => {
      set((state) => ({
        activeView: view,
        selectedGameId: gameId !== undefined ? gameId : state.selectedGameId
      }));
    }, headingId);
  },

  setUiMode: async (mode) => {
    const updated = await window.nightsecond.settings.update({ uiMode: mode });
    runViewTransition(() => {
      set((state) => ({
        settings: updated,
        activeView:
          mode === 'simple' && state.activeView === 'diagnostics' ? 'library' : state.activeView
      }));
    });
  },

  toggleUiMode: async () => {
    const next: UiMode = get().settings.uiMode === 'simple' ? 'advanced' : 'simple';
    await get().setUiMode(next);
  },

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setFavoritesOnly: (favoritesOnly) => set({ favoritesOnly }),

  setViewLayout: async (viewLayout) => {
    const settings = await window.nightsecond.settings.update({ viewLayout });
    set({ settings });
  },

  setSortBy: async (sortBy) => {
    const settings = await window.nightsecond.settings.update({ sortBy });
    set({ settings });
  },

  updateSettings: async (patch) => {
    const settings = await window.nightsecond.settings.update(patch);
    const systemInfo = await window.nightsecond.system.getInfo();
    set({ settings, systemInfo });
  },

  refreshSettings: async () => {
    const [settings, systemInfo] = await Promise.all([
      window.nightsecond.settings.get(),
      window.nightsecond.system.getInfo()
    ]);
    set({ settings, systemInfo });
  },

  refreshPresets: async () => {
    const presets = await window.nightsecond.presets.list();
    set({ presets });
  },

  savePreset: async (input) => {
    const presets = await window.nightsecond.presets.save(input);
    set({ presets });
    get().notify('success', `Saved preset "${input.name.trim()}".`);
    return presets;
  },

  deletePreset: async (id) => {
    const target = get().presets.find((p) => p.id === id);
    const presets = await window.nightsecond.presets.delete(id);
    set({ presets });
    get().notify(
      'info',
      target?.builtIn
        ? `Reset built-in preset "${target.name}" to stock defaults.`
        : `Deleted preset "${target?.name ?? id}".`
    );
  },

  applyPresetToGame: async (gameId, presetId) => {
    try {
      const updated = await window.nightsecond.presets.applyToGame(gameId, presetId);
      const preset = get().presets.find((p) => p.id === presetId);
      set((state) => ({
        games: state.games.map((g) => (g.id === updated.id ? updated : g))
      }));
      get().notify(
        'success',
        `Applied preset "${preset?.name ?? presetId}" to ${updated.displayName}.`
      );
      return updated;
    } catch (err) {
      get().notify('error', (err as Error).message);
      return null;
    }
  },

  applyPresetGlobally: async (presetId) => {
    try {
      const settings = await window.nightsecond.presets.applyGlobal(presetId);
      const systemInfo = await window.nightsecond.system.getInfo();
      const preset = get().presets.find((p) => p.id === presetId);
      set({ settings, systemInfo });
      get().notify('success', `Applied preset "${preset?.name ?? presetId}" globally.`);
    } catch (err) {
      get().notify('error', (err as Error).message);
    }
  },

  exportPresets: async (presetId) => {
    try {
      const outPath = await window.nightsecond.presets.exportToFile(presetId);
      if (outPath) {
        get().notify('success', `Exported preset JSON to ${outPath}`);
      }
      return outPath;
    } catch (err) {
      get().notify('error', (err as Error).message);
      return null;
    }
  },

  importPresets: async () => {
    try {
      const res = await window.nightsecond.presets.importFromFile();
      if (!res.filePath) return 0;
      set({ presets: res.presets });
      get().notify(
        'success',
        `Imported ${res.importedCount} ${res.importedCount === 1 ? 'preset' : 'presets'} from JSON.`
      );
      return res.importedCount;
    } catch (err) {
      get().notify('error', (err as Error).message);
      return 0;
    }
  },

  clearRepoLogs: () => set({ repoLogs: [], repoProgress: null }),

  pickShaderCacheDir: async () => {
    const dir = await window.nightsecond.system.pickDirectory(
      'Select Shader Cache Directory (XCL_DXIL_CACHE)'
    );
    if (!dir) return null;
    await get().updateSettings({ shaderCacheDirOverride: dir });
    get().notify('success', `Shader cache directory set to ${dir}`);
    return dir;
  },

  resetShaderCacheDir: async () => {
    await get().updateSettings({ shaderCacheDirOverride: null });
    get().notify('info', 'Reset shader cache directory to default.');
  },

  rescanLibrary: async () => {
    set({ scanning: true });
    try {
      const games = await window.nightsecond.library.scan();
      set({ games });
      get().notify('success', `Library scan complete (${games.length} titles found).`);
    } catch (err) {
      get().notify('error', (err as Error).message);
    } finally {
      set({ scanning: false });
    }
  },

  addLibraryRoot: async () => {
    const dir = await window.nightsecond.system.pickDirectory('Select Xbox Series Game Library Folder');
    if (!dir) return;
    set({ scanning: true });
    try {
      const games = await window.nightsecond.library.addFolder(dir);
      const settings = await window.nightsecond.settings.get();
      set({ games, settings });
      get().notify('success', `Added library folder and indexed ${games.length} titles.`);
    } catch (err) {
      get().notify('error', (err as Error).message);
    } finally {
      set({ scanning: false });
    }
  },

  removeLibraryRoot: async (root) => {
    const games = await window.nightsecond.library.removeRoot(root);
    const settings = await window.nightsecond.settings.get();
    set({ games, settings });
    get().notify('info', 'Removed library folder.');
  },

  addSingleGameFolder: async () => {
    const dir = await window.nightsecond.system.pickDirectory(
      'Select Unpacked Game Folder (containing MicrosoftGame.config)'
    );
    if (!dir) return;
    try {
      const res = await window.nightsecond.library.addSingleGame(dir);
      const settings = await window.nightsecond.settings.get();
      set({ games: res.games, settings });
      get().notify('success', `Added "${res.added.displayName}" to Nightsecond.`);
    } catch (err) {
      get().notify('error', (err as Error).message);
    }
  },

  updateGame: async (patch) => {
    const updated = await window.nightsecond.library.updateGame(patch);
    set((state) => ({
      games: state.games.map((g) => (g.id === updated.id ? updated : g))
    }));
  },

  removeGame: async (gameId) => {
    const games = await window.nightsecond.library.removeGame(gameId);
    set((state) => ({
      games,
      activeView: state.selectedGameId === gameId ? 'library' : state.activeView,
      selectedGameId: state.selectedGameId === gameId ? null : state.selectedGameId
    }));
    get().notify('info', 'Removed title from library.');
  },

  launchGame: async (gameId) => {
    try {
      const session = await window.nightsecond.runner.launch(gameId);
      get().notify('success', `Launched ${session.displayName} (PID ${session.pid}).`);
    } catch (err) {
      get().notify('error', (err as Error).message);
    }
  },

  stopGame: async (gameId) => {
    try {
      await window.nightsecond.runner.stop(gameId);
      get().notify('info', 'Sent stop request to XCL process.');
    } catch (err) {
      get().notify('error', (err as Error).message);
    }
  },

  startPrecompile: async (gameId, usedOnly = false) => {
    try {
      const res = await window.nightsecond.diagnostics.precompileShaders(gameId, { usedOnly });
      get().notify(
        res.ok ? 'success' : 'error',
        res.ok
          ? `Precompiled shaders in ${(res.durationMs / 1000).toFixed(1)}s.`
          : 'Shader precompilation stopped or finished with errors — check Console.'
      );
    } catch (err) {
      get().notify('error', (err as Error).message);
    }
  },

  cancelPrecompile: async (gameId) => {
    try {
      await window.nightsecond.diagnostics.cancelPrecompile(gameId);
      get().notify('info', 'Stopping shader precompilation...');
    } catch (err) {
      get().notify('error', (err as Error).message);
    }
  },

  clearLogs: (gameId) => {
    set((state) => ({
      logs: gameId ? state.logs.filter((l) => l.gameId !== gameId) : []
    }));
  }
}));
