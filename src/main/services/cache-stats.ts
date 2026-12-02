import fs from 'node:fs/promises';
import path from 'node:path';

export interface DirStats {
  bytes: number;
  fileCount: number;
}

interface CachedDirStats extends DirStats {
  measuredAt: number;
}

const CACHE_TTL_MS = 30_000;
const DIR_READ_CONCURRENCY = 32;
const STAT_CONCURRENCY = 64;

const statsCache = new Map<string, CachedDirStats>();
const inFlight = new Map<string, Promise<DirStats>>();

function normalizeKey(dir: string): string {
  const resolved = path.resolve(dir);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function invalidateDirStatsCache(dir?: string): void {
  if (!dir) {
    statsCache.clear();
    return;
  }
  statsCache.delete(normalizeKey(dir));
}

export async function measureDirStats(rootDir: string): Promise<DirStats> {
  let bytes = 0;
  const dirs: string[] = [rootDir];
  const files: string[] = [];

  while (dirs.length > 0) {
    const batch = dirs.splice(0, DIR_READ_CONCURRENCY);
    await Promise.all(
      batch.map(async (dir) => {
        try {
          const entries = await fs.readdir(dir, { withFileTypes: true });
          for (const entry of entries) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
              dirs.push(full);
            } else if (entry.isFile()) {
              files.push(full);
            }
          }
        } catch {
          // Directory does not exist or is unreadable; ignore.
        }
      })
    );
  }

  if (files.length === 0) {
    return { bytes: 0, fileCount: 0 };
  }

  let idx = 0;
  const workers = Math.min(STAT_CONCURRENCY, files.length);
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (idx < files.length) {
        const filePath = files[idx++];
        if (!filePath) break;
        const st = await fs.lstat(filePath).catch(() => null);
        if (st && st.isFile()) {
          bytes += st.size;
        }
      }
    })
  );

  return { bytes, fileCount: files.length };
}

export async function getCachedDirStats(
  dir: string,
  forceRefresh = false
): Promise<DirStats> {
  const key = normalizeKey(dir);
  const now = Date.now();

  if (!forceRefresh) {
    const cached = statsCache.get(key);
    if (cached && now - cached.measuredAt < CACHE_TTL_MS) {
      return { bytes: cached.bytes, fileCount: cached.fileCount };
    }
    const existing = inFlight.get(key);
    if (existing) {
      return existing;
    }
  }

  const pending = measureDirStats(dir)
    .then((stats) => {
      statsCache.set(key, { ...stats, measuredAt: Date.now() });
      return stats;
    })
    .finally(() => {
      if (inFlight.get(key) === pending) {
        inFlight.delete(key);
      }
    });

  inFlight.set(key, pending);
  return pending;
}
