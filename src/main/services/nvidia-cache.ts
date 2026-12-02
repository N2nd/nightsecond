import fs from 'node:fs/promises';
import path from 'node:path';
import type { NvidiaDxCacheScope } from '@shared/types';
import { resolveNvidiaDxCacheDir } from './paths';

const CACHE_TTL_MS = 30_000;
const STAT_CONCURRENCY = 64;
const BYTES_PER_GB = 1024 * 1024 * 1024;

// NVIDIA's shader cache entries for xcl.exe (*a9dbc29925*.nvph, e.g. 32e6a9dbc29925ed.nvph,
// 0002a9dbc29925ed.nvph, and their 16 MB sibling files).
const XCL_NVPH_PATTERN = /a9dbc29925.*\.nvph$/i;

export interface NvidiaDxCacheStats {
  dxCachePath: string;
  xclBytes: number;
  xclFileCount: number;
  allBytes: number;
  allFileCount: number;
}

export interface NvidiaDxCacheWipeSummary {
  dxCachePath: string;
  deletedFiles: number;
  freedBytes: number;
  skippedFiles: number;
}

export interface AutoResetNvidiaResult {
  triggered: boolean;
  previousBytes: number;
  previousFiles: number;
  deletedFiles: number;
  freedBytes: number;
  skippedFiles: number;
}

interface CachedStats {
  stats: NvidiaDxCacheStats;
  measuredAt: number;
}

let cachedStats: CachedStats | null = null;
let inFlightStats: Promise<NvidiaDxCacheStats> | null = null;

export function isXclNvidiaDxCacheFile(fileName: string): boolean {
  return XCL_NVPH_PATTERN.test(fileName);
}

export function invalidateNvidiaDxCacheStats(): void {
  cachedStats = null;
}

async function measureNvidiaDxCache(dxCachePath: string): Promise<NvidiaDxCacheStats> {
  const result: NvidiaDxCacheStats = {
    dxCachePath,
    xclBytes: 0,
    xclFileCount: 0,
    allBytes: 0,
    allFileCount: 0
  };

  let entries;
  try {
    entries = await fs.readdir(dxCachePath, { withFileTypes: true });
  } catch {
    return result;
  }

  const files = entries.filter((entry) => entry.isFile());
  if (files.length === 0) {
    return result;
  }

  let idx = 0;
  const workers = Math.min(STAT_CONCURRENCY, files.length);
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (idx < files.length) {
        const entry = files[idx++];
        if (!entry) break;
        const fullPath = path.join(dxCachePath, entry.name);
        const st = await fs.lstat(fullPath).catch(() => null);
        if (!st || !st.isFile()) continue;
        result.allBytes += st.size;
        result.allFileCount += 1;
        if (isXclNvidiaDxCacheFile(entry.name)) {
          result.xclBytes += st.size;
          result.xclFileCount += 1;
        }
      }
    })
  );

  return result;
}

export async function getNvidiaDxCacheStats(forceRefresh = false): Promise<NvidiaDxCacheStats> {
  const dxCachePath = resolveNvidiaDxCacheDir();
  const now = Date.now();

  if (!forceRefresh) {
    if (
      cachedStats &&
      cachedStats.stats.dxCachePath === dxCachePath &&
      now - cachedStats.measuredAt < CACHE_TTL_MS
    ) {
      return { ...cachedStats.stats };
    }
    if (inFlightStats) {
      return inFlightStats;
    }
  }

  const pending = measureNvidiaDxCache(dxCachePath)
    .then((stats) => {
      cachedStats = { stats, measuredAt: Date.now() };
      return { ...stats };
    })
    .finally(() => {
      if (inFlightStats === pending) {
        inFlightStats = null;
      }
    });

  inFlightStats = pending;
  return pending;
}

export async function wipeNvidiaDxCache(
  scope: NvidiaDxCacheScope
): Promise<NvidiaDxCacheWipeSummary> {
  const dxCachePath = resolveNvidiaDxCacheDir();
  let deletedFiles = 0;
  let freedBytes = 0;
  let skippedFiles = 0;

  let entries;
  try {
    entries = await fs.readdir(dxCachePath, { withFileTypes: true });
  } catch {
    invalidateNvidiaDxCacheStats();
    return { dxCachePath, deletedFiles, freedBytes, skippedFiles };
  }

  const targets = entries.filter((entry) => {
    if (!entry.isFile()) return false;
    return scope === 'all' ? true : isXclNvidiaDxCacheFile(entry.name);
  });

  await Promise.all(
    targets.map(async (entry) => {
      const fullPath = path.join(dxCachePath, entry.name);
      const st = await fs.lstat(fullPath).catch(() => null);
      const size = st?.isFile() ? st.size : 0;
      try {
        await fs.rm(fullPath, { force: true });
        deletedFiles += 1;
        freedBytes += size;
      } catch {
        // Locked by another running DirectX process or driver thread
        skippedFiles += 1;
      }
    })
  );

  invalidateNvidiaDxCacheStats();
  return { dxCachePath, deletedFiles, freedBytes, skippedFiles };
}

export async function maybeAutoResetNvidiaDxCache(
  thresholdGb: number | null
): Promise<AutoResetNvidiaResult | null> {
  if (process.platform !== 'win32' || thresholdGb === null || thresholdGb <= 0) {
    return null;
  }

  const stats = await getNvidiaDxCacheStats(true);
  const thresholdBytes = Math.round(thresholdGb * BYTES_PER_GB);

  if (stats.xclBytes < thresholdBytes) {
    return {
      triggered: false,
      previousBytes: stats.xclBytes,
      previousFiles: stats.xclFileCount,
      deletedFiles: 0,
      freedBytes: 0,
      skippedFiles: 0
    };
  }

  const wipe = await wipeNvidiaDxCache('xcl');
  return {
    triggered: true,
    previousBytes: stats.xclBytes,
    previousFiles: stats.xclFileCount,
    deletedFiles: wipe.deletedFiles,
    freedBytes: wipe.freedBytes,
    skippedFiles: wipe.skippedFiles
  };
}
