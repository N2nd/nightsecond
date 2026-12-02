import path from 'node:path';
import { BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { z } from 'zod';
import { IPC } from '@shared/ipc-channels';
import {
  GameOverridePatchSchema,
  LauncherSettingsSchema,
  NvidiaDxCacheScopeSchema,
  SaveXclPresetInputSchema,
  SaveXclTomlSchema,
  XclRepoCheckoutInputSchema,
  XclRepoCloneInputSchema,
  XclRepoUpdateInputSchema
} from '@shared/types';
import { buildAssetUrl } from '../protocol';
import { invalidateDirStatsCache } from '../services/cache-stats';
import {
  buildXclFromSource,
  cancelXclPrecompileShaders,
  clearShaderCache,
  exportIssueBundle,
  getCacheInfo,
  listActivePrecompiles,
  readReportSummary,
  readTitleLogTail,
  resetNvidiaDxCache,
  runXclInspect,
  runXclPrecompileShaders,
  runXclShaders
} from '../services/diagnostics';
import { detectSystemInfo } from '../services/paths';
import {
  applyPresetGlobally,
  applyPresetToGame,
  exportPresetsToFile,
  importPresetsFromFile,
  presetStore
} from '../services/presets';
import {
  getRecentRunnerLogs,
  launchGame,
  listRunningSessions,
  stopGame
} from '../services/runner';
import { parseGameDirectory, scanLibrary, syncAllowedAssets } from '../services/scanner';
import { readXclGameConfig, store, writeXclGameConfig } from '../services/store';
import {
  buildXclRepo,
  checkoutXclRepoBranch,
  cloneXclRepo,
  getXclRepoStatus,
  listXclRemoteBranches,
  updateXclRepo
} from '../services/xcl-repo';

function serializeGameWithAssetUrls<
  T extends {
    logoPath?: string;
    storeLogoPath?: string;
    splashPath?: string;
    customCoverPath?: string;
  }
>(game: T): T {
  return {
    ...game,
    logoPath: buildAssetUrl(game.logoPath),
    storeLogoPath: buildAssetUrl(game.storeLogoPath),
    splashPath: buildAssetUrl(game.splashPath),
    customCoverPath: buildAssetUrl(game.customCoverPath)
  };
}

export function registerIpcHandlers(getMainWindow: () => BrowserWindow | null): void {
  // Window controls
  ipcMain.handle(IPC.WINDOW_MINIMIZE, () => {
    getMainWindow()?.minimize();
  });

  ipcMain.handle(IPC.WINDOW_MAXIMIZE_TOGGLE, () => {
    const win = getMainWindow();
    if (!win) return false;
    if (win.isMaximized()) {
      win.unmaximize();
      return false;
    }
    win.maximize();
    return true;
  });

  ipcMain.handle(IPC.WINDOW_IS_MAXIMIZED, () => {
    return getMainWindow()?.isMaximized() ?? false;
  });

  ipcMain.handle(IPC.WINDOW_CLOSE, () => {
    getMainWindow()?.close();
  });

  // System & Native Dialogs
  ipcMain.handle(IPC.SYSTEM_INFO, async () => {
    const settings = await store.getSettings();
    return detectSystemInfo(settings);
  });

  ipcMain.handle(IPC.PICK_DIRECTORY, async (_event, title?: unknown) => {
    const parsedTitle = typeof title === 'string' ? title : 'Select Folder';
    const res = await dialog.showOpenDialog({
      title: parsedTitle,
      properties: ['openDirectory']
    });
    return res.canceled ? null : (res.filePaths[0] ?? null);
  });

  ipcMain.handle(IPC.PICK_FILE, async (_event, rawOptions?: unknown) => {
    const schema = z
      .object({
        title: z.string().optional(),
        filters: z
          .array(z.object({ name: z.string(), extensions: z.array(z.string()) }))
          .optional()
      })
      .optional();
    const opts = schema.parse(rawOptions);
    const res = await dialog.showOpenDialog({
      title: opts?.title ?? 'Select File',
      properties: ['openFile'],
      filters: opts?.filters
    });
    return res.canceled ? null : (res.filePaths[0] ?? null);
  });

  ipcMain.handle(IPC.OPEN_PATH, async (_event, targetPath: unknown) => {
    const p = z.string().min(1).parse(targetPath);
    const err = await shell.openPath(p);
    return { ok: err === '', error: err || undefined };
  });

  ipcMain.handle(IPC.OPEN_EXTERNAL, async (_event, url: unknown) => {
    const parsed = z.string().url().parse(url);
    if (!parsed.startsWith('https://') && !parsed.startsWith('http://')) {
      throw new Error('Only HTTP(S) URLs are allowed.');
    }
    await shell.openExternal(parsed);
  });

  // Settings
  ipcMain.handle(IPC.SETTINGS_GET, async () => {
    return store.getSettings();
  });

  ipcMain.handle(IPC.SETTINGS_UPDATE, async (_event, patch: unknown) => {
    const validated = LauncherSettingsSchema.partial().parse(patch);
    const updated = await store.updateSettings(validated);
    if (
      validated.shaderCacheDirOverride !== undefined ||
      validated.xclDataDirOverride !== undefined ||
      validated.globalEnvOverrides !== undefined
    ) {
      invalidateDirStatsCache();
    }
    return updated;
  });

  ipcMain.handle(IPC.BUILD_RUN_SOURCE, async (_event, buildId: unknown) => {
    return buildXclFromSource(z.string().min(1).parse(buildId));
  });

  // Launch Presets (JSON store, import/export)
  ipcMain.handle(IPC.PRESETS_LIST, async () => {
    return presetStore.list();
  });

  ipcMain.handle(IPC.PRESETS_SAVE, async (_event, payload: unknown) => {
    return presetStore.save(SaveXclPresetInputSchema.parse(payload));
  });

  ipcMain.handle(IPC.PRESETS_DELETE, async (_event, id: unknown) => {
    return presetStore.remove(z.string().min(1).parse(id));
  });

  ipcMain.handle(IPC.PRESETS_APPLY_TO_GAME, async (_event, payload: unknown) => {
    const parsed = z
      .object({
        gameId: z.string().min(1),
        presetId: z.string().min(1)
      })
      .parse(payload);
    const updated = await applyPresetToGame(parsed.gameId, parsed.presetId);
    invalidateDirStatsCache();
    await syncAllowedAssets();
    return serializeGameWithAssetUrls(updated);
  });

  ipcMain.handle(IPC.PRESETS_APPLY_GLOBAL, async (_event, presetId: unknown) => {
    const updated = await applyPresetGlobally(z.string().min(1).parse(presetId));
    invalidateDirStatsCache();
    return updated;
  });

  ipcMain.handle(IPC.PRESETS_EXPORT, async (_event, presetId?: unknown) => {
    return exportPresetsToFile(z.string().min(1).optional().parse(presetId));
  });

  ipcMain.handle(IPC.PRESETS_IMPORT, async () => {
    return importPresetsFromFile();
  });

  // XCL GitHub Repository
  ipcMain.handle(IPC.XCL_REPO_STATUS, async (_event, fetchRemote?: unknown) => {
    return getXclRepoStatus(z.boolean().optional().parse(fetchRemote) ?? false);
  });

  ipcMain.handle(IPC.XCL_REPO_LIST_BRANCHES, async (_event, repoUrl?: unknown) => {
    return listXclRemoteBranches(z.string().optional().parse(repoUrl));
  });

  ipcMain.handle(IPC.XCL_REPO_CLONE, async (_event, payload: unknown) => {
    return cloneXclRepo(XclRepoCloneInputSchema.parse(payload));
  });

  ipcMain.handle(IPC.XCL_REPO_UPDATE, async (_event, payload?: unknown) => {
    return updateXclRepo(XclRepoUpdateInputSchema.parse(payload ?? {}));
  });

  ipcMain.handle(IPC.XCL_REPO_CHECKOUT, async (_event, payload: unknown) => {
    return checkoutXclRepoBranch(XclRepoCheckoutInputSchema.parse(payload));
  });

  ipcMain.handle(IPC.XCL_REPO_BUILD, async () => {
    return buildXclRepo();
  });

  // Library
  ipcMain.handle(IPC.LIBRARY_LIST, async () => {
    await syncAllowedAssets();
    const games = await store.getGames();
    return games.map(serializeGameWithAssetUrls);
  });

  ipcMain.handle(IPC.LIBRARY_SCAN, async () => {
    const games = await scanLibrary();
    return games.map(serializeGameWithAssetUrls);
  });

  ipcMain.handle(IPC.LIBRARY_ADD_FOLDER, async (_event, folderPath: unknown) => {
    const resolved = path.resolve(z.string().min(1).parse(folderPath));
    const settings = await store.getSettings();
    if (!settings.libraryRoots.some((r) => path.resolve(r) === resolved)) {
      await store.updateSettings({
        libraryRoots: [...settings.libraryRoots, resolved]
      });
    }
    const games = await scanLibrary();
    return games.map(serializeGameWithAssetUrls);
  });

  ipcMain.handle(IPC.LIBRARY_REMOVE_ROOT, async (_event, folderPath: unknown) => {
    const resolved = path.resolve(z.string().min(1).parse(folderPath));
    const settings = await store.getSettings();
    await store.updateSettings({
      libraryRoots: settings.libraryRoots.filter((r) => path.resolve(r) !== resolved)
    });
    const games = await scanLibrary();
    return games.map(serializeGameWithAssetUrls);
  });

  ipcMain.handle(IPC.LIBRARY_ADD_SINGLE_GAME, async (_event, gameDir: unknown) => {
    const resolved = path.resolve(z.string().min(1).parse(gameDir));
    const parsed = await parseGameDirectory(resolved);
    if (!parsed) {
      throw new Error(
        'MicrosoftGame.config was not found in the selected directory. Select an unpacked Xbox Series X|S (GDK) title folder.'
      );
    }
    const settings = await store.getSettings();
    if (!settings.manualGameDirs.some((d) => path.resolve(d) === resolved)) {
      await store.updateSettings({
        manualGameDirs: [...settings.manualGameDirs, resolved]
      });
    }
    const games = await store.upsertGames([parsed]);
    await syncAllowedAssets();
    return {
      added: serializeGameWithAssetUrls(parsed),
      games: games.map(serializeGameWithAssetUrls)
    };
  });

  ipcMain.handle(IPC.LIBRARY_UPDATE_GAME, async (_event, patch: unknown) => {
    const validated = GameOverridePatchSchema.parse(patch);
    const updated = await store.updateGameOverride(validated);
    if (validated.envOverrides !== undefined) {
      invalidateDirStatsCache();
    }
    await syncAllowedAssets();
    return serializeGameWithAssetUrls(updated);
  });

  ipcMain.handle(IPC.LIBRARY_REMOVE_GAME, async (_event, gameId: unknown) => {
    await store.removeGame(z.string().min(1).parse(gameId));
    await syncAllowedAssets();
    const games = await store.getGames();
    return games.map(serializeGameWithAssetUrls);
  });

  // Per-title xcl.toml
  ipcMain.handle(IPC.XCL_CONFIG_READ, async (_event, titleKey: unknown) => {
    return readXclGameConfig(z.string().min(1).parse(titleKey));
  });

  ipcMain.handle(IPC.XCL_CONFIG_WRITE, async (_event, payload: unknown) => {
    return writeXclGameConfig(SaveXclTomlSchema.parse(payload));
  });

  // Runner & Sessions
  ipcMain.handle(IPC.GAME_LAUNCH, async (_event, gameId: unknown) => {
    return launchGame(z.string().min(1).parse(gameId));
  });

  ipcMain.handle(IPC.GAME_STOP, async (_event, gameId: unknown) => {
    await stopGame(z.string().min(1).parse(gameId));
  });

  ipcMain.handle(IPC.SESSIONS_LIST, () => {
    return listRunningSessions();
  });

  ipcMain.handle(IPC.RUNNER_RECENT_LOGS, () => {
    return getRecentRunnerLogs();
  });

  // Diagnostics
  ipcMain.handle(IPC.DIAG_CACHE_INFO, async (_event, titleKey: unknown, forceRefresh?: unknown) => {
    return getCacheInfo(z.string().parse(titleKey), z.boolean().optional().parse(forceRefresh));
  });

  ipcMain.handle(IPC.DIAG_CLEAR_CACHE, async (_event, scope: unknown, titleKey?: unknown) => {
    return clearShaderCache(
      z.enum(['dxil', 'driver', 'all']).parse(scope),
      z.string().optional().parse(titleKey)
    );
  });

  ipcMain.handle(
    IPC.DIAG_RESET_NVIDIA_DXCACHE,
    async (_event, scope: unknown, titleKey?: unknown) => {
      return resetNvidiaDxCache(
        NvidiaDxCacheScopeSchema.parse(scope),
        z.string().optional().parse(titleKey)
      );
    }
  );

  ipcMain.handle(IPC.DIAG_READ_REPORT, async (_event, titleKey: unknown) => {
    return readReportSummary(z.string().min(1).parse(titleKey));
  });

  ipcMain.handle(IPC.DIAG_READ_LOG, async (_event, titleKey: unknown) => {
    return readTitleLogTail(z.string().min(1).parse(titleKey));
  });

  ipcMain.handle(IPC.DIAG_RUN_INSPECT, async (_event, gameId: unknown) => {
    return runXclInspect(z.string().min(1).parse(gameId));
  });

  ipcMain.handle(IPC.DIAG_RUN_SHADERS, async (_event, gameId: unknown) => {
    return runXclShaders(z.string().min(1).parse(gameId));
  });

  ipcMain.handle(IPC.DIAG_PRECOMPILE_SHADERS, async (_event, gameId: unknown, options?: unknown) => {
    const parsedId = z.string().min(1).parse(gameId);
    const parsedOpts = z
      .object({ usedOnly: z.boolean().optional() })
      .optional()
      .parse(options);
    return runXclPrecompileShaders(parsedId, parsedOpts);
  });

  ipcMain.handle(IPC.DIAG_CANCEL_PRECOMPILE, async (_event, gameId: unknown) => {
    await cancelXclPrecompileShaders(z.string().min(1).parse(gameId));
  });

  ipcMain.handle(IPC.DIAG_LIST_PRECOMPILES, () => {
    return listActivePrecompiles();
  });

  ipcMain.handle(IPC.DIAG_EXPORT_BUNDLE, async (_event, gameId: unknown) => {
    return exportIssueBundle(z.string().min(1).parse(gameId));
  });
}
