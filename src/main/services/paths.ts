import os from 'node:os';
import path from 'node:path';
import type { LauncherSettings, SystemInfo } from '@shared/types';

export function resolveLocalAppData(): string {
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    return process.env.LOCALAPPDATA;
  }
  return process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
}

export function resolveXclDataRoot(settings: LauncherSettings): string {
  if (settings.xclDataDirOverride && settings.xclDataDirOverride.trim().length > 0) {
    return settings.xclDataDirOverride.trim();
  }
  return path.join(resolveLocalAppData(), 'XCL');
}

export function resolveTitleDataDir(settings: LauncherSettings, titleKey: string): string {
  const safeKey = sanitizeTitleKey(titleKey);
  return path.join(resolveXclDataRoot(settings), safeKey);
}

export function resolveTitleTomlPath(settings: LauncherSettings, titleKey: string): string {
  return path.join(resolveTitleDataDir(settings, titleKey), 'xcl.toml');
}

export function resolveTitleReportPath(settings: LauncherSettings, titleKey: string): string {
  return path.join(resolveTitleDataDir(settings, titleKey), 'report.json');
}

export function resolveTitleLogPath(settings: LauncherSettings, titleKey: string): string {
  return path.join(resolveTitleDataDir(settings, titleKey), 'xcl.log');
}

export function resolveTitleSavesPath(settings: LauncherSettings, titleKey: string): string {
  return path.join(resolveTitleDataDir(settings, titleKey), 'saves');
}

export function resolveDxilCacheDir(
  settings: LauncherSettings,
  gameEnvOverrides?: Record<string, string>
): string {
  const gameOverride = gameEnvOverrides?.XCL_DXIL_CACHE?.trim();
  if (gameOverride && gameOverride.length > 0) {
    return gameOverride;
  }
  const shaderDirOverride = settings.shaderCacheDirOverride?.trim();
  if (shaderDirOverride && shaderDirOverride.length > 0) {
    return shaderDirOverride;
  }
  const globalEnvOverride = settings.globalEnvOverrides?.XCL_DXIL_CACHE?.trim();
  if (globalEnvOverride && globalEnvOverride.length > 0) {
    return globalEnvOverride;
  }
  return path.join(resolveXclDataRoot(settings), 'dxil');
}

export function resolveDriverCacheDir(settings: LauncherSettings): string {
  return path.join(resolveXclDataRoot(settings), 'driver_cache');
}

export function resolveNvidiaDxCacheDir(): string {
  return path.join(resolveLocalAppData(), 'NVIDIA', 'DXCache');
}

function deleteEnvKey(env: NodeJS.ProcessEnv, key: string): void {
  const trimmed = key.trim();
  if (!trimmed) return;
  delete env[trimmed];
  if (process.platform === 'win32') {
    const lower = trimmed.toLowerCase();
    for (const existing of Object.keys(env)) {
      if (existing.toLowerCase() === lower) {
        delete env[existing];
      }
    }
  }
}

export function buildXclRuntimeEnv(
  settings: LauncherSettings,
  gameEnvOverrides?: Record<string, string>,
  gameUnsetEnvKeys?: string[]
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };

  for (const key of settings.globalUnsetEnvKeys ?? []) {
    deleteEnvKey(env, key);
  }

  for (const [k, v] of Object.entries(settings.globalEnvOverrides ?? {})) {
    env[k] = v;
  }

  const customDataRoot = settings.xclDataDirOverride?.trim();
  if (customDataRoot && customDataRoot.length > 0) {
    env.XCL_DATA_ROOT = customDataRoot;
  }

  const customShaderDir = settings.shaderCacheDirOverride?.trim();
  if (customShaderDir && customShaderDir.length > 0) {
    env.XCL_DXIL_CACHE = customShaderDir;
  } else if (customDataRoot && !env.XCL_DXIL_CACHE) {
    env.XCL_DXIL_CACHE = resolveDxilCacheDir(settings);
  }

  if (gameUnsetEnvKeys) {
    for (const key of gameUnsetEnvKeys) {
      deleteEnvKey(env, key);
    }
  }

  if (gameEnvOverrides) {
    for (const [k, v] of Object.entries(gameEnvOverrides)) {
      env[k] = v;
    }
  }

  return env;
}

export function sanitizeTitleKey(raw: string): string {
  const cleaned = raw.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  return cleaned.length > 0 ? cleaned : 'unknown_title';
}

export function detectSystemInfo(settings: LauncherSettings): SystemInfo {
  const localAppData = resolveLocalAppData();
  const xclDataRoot = resolveXclDataRoot(settings);
  const pathEnv = process.env.PATH || '';
  const hasNvidiaGpu =
    /nvidia/i.test(pathEnv) ||
    Boolean(process.env.CUDA_PATH) ||
    process.platform === 'win32';

  return {
    platform: process.platform,
    arch: process.arch,
    cpuCount: os.cpus().length,
    totalMemBytes: os.totalmem(),
    localAppData,
    xclDataRoot,
    dxilCacheDir: resolveDxilCacheDir(settings),
    driverCacheDir: resolveDriverCacheDir(settings),
    isWindows: process.platform === 'win32',
    hasNvidiaGpu
  };
}
