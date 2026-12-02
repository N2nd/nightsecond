import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import type { GameEntry, GameExecutable } from '@shared/types';
import { registerAllowedAssetRoots } from '../protocol';
import { sanitizeTitleKey } from './paths';
import { store } from './store';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  allowBooleanAttributes: true,
  parseAttributeValue: false
});

const MAX_SCAN_DEPTH = 3;
const SKIP_DIRS = new Set(['node_modules', '.git', '$RECYCLE.BIN', 'System Volume Information']);

function computeGameId(installDir: string): string {
  return crypto
    .createHash('sha256')
    .update(path.resolve(installDir).toLowerCase())
    .digest('hex')
    .slice(0, 16);
}

async function resolveRelativeAsset(baseDir: string, rel?: string): Promise<string | undefined> {
  if (!rel || typeof rel !== 'string') return undefined;
  const normalized = rel.replace(/\\/g, path.sep).replace(/^\.?[\\/]/, '');
  const candidate = path.resolve(baseDir, normalized);
  const resolvedBase = path.resolve(baseDir);
  if (!candidate.startsWith(`${resolvedBase}${path.sep}`)) {
    return undefined;
  }
  try {
    const stat = await fs.stat(candidate);
    if (stat.isFile()) return candidate;
  } catch {
    // Try case-insensitive match in parent folder for Linux/WSL dev
    try {
      const parent = path.dirname(candidate);
      const target = path.basename(candidate).toLowerCase();
      const entries = await fs.readdir(parent);
      const match = entries.find((e) => e.toLowerCase() === target);
      if (match) return path.join(parent, match);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function estimateDirectorySize(dir: string, depth = 0, budget = { files: 0 }): Promise<number> {
  if (depth > 4 || budget.files > 1500) return 0;
  let total = 0;
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      budget.files += 1;
      if (budget.files > 1500) break;
      const full = path.join(dir, entry.name);
      if (entry.isFile()) {
        const st = await fs.stat(full).catch(() => null);
        if (st) total += st.size;
      } else if (entry.isDirectory() && depth < 4) {
        total += await estimateDirectorySize(full, depth + 1, budget);
      }
    }
  } catch {
    return total;
  }
  return total;
}

function asArray<T>(val: T | T[] | undefined): T[] {
  if (val === undefined) return [];
  return Array.isArray(val) ? val : [val];
}

export async function parseGameDirectory(gameDir: string): Promise<GameEntry | null> {
  const resolvedDir = path.resolve(gameDir);
  let configPath = path.join(resolvedDir, 'MicrosoftGame.config');

  try {
    await fs.access(configPath);
  } catch {
    // Case-insensitive lookup for Linux/WSL testing
    const entries = await fs.readdir(resolvedDir).catch(() => []);
    const found = entries.find((e) => e.toLowerCase() === 'microsoftgame.config');
    if (!found) return null;
    configPath = path.join(resolvedDir, found);
  }

  try {
    const xml = await fs.readFile(configPath, 'utf-8');
    const parsed = xmlParser.parse(xml) as {
      Game?: {
        Identity?: Record<string, string>;
        ShellVisuals?: Record<string, string>;
        ExecutableList?: {
          Executable?: Record<string, string> | Array<Record<string, string>>;
        };
      };
    };

    const gameNode = parsed.Game ?? {};
    const identity = gameNode.Identity ?? {};
    const visuals = gameNode.ShellVisuals ?? {};
    const rawExes = asArray(gameNode.ExecutableList?.Executable);

    const executables: GameExecutable[] = rawExes
      .map((ex) => ({
        name: ex['@_Name'] || '',
        id: ex['@_Id'] || 'Game',
        targetDeviceFamily: ex['@_TargetDeviceFamily'],
        isDevOnly: ex['@_IsDevOnly'] === 'true'
      }))
      .filter((ex) => ex.name.length > 0);

    const folderFallbackName = path.basename(resolvedDir);
    const identityName = identity['@_Name'] || folderFallbackName;
    const displayName = visuals['@_DefaultDisplayName'] || identityName || folderFallbackName;

    const [logoPath, storeLogoPath, splashPath, installSizeBytes] = await Promise.all([
      resolveRelativeAsset(resolvedDir, visuals['@_Square150x150Logo']),
      resolveRelativeAsset(resolvedDir, visuals['@_StoreLogo']),
      resolveRelativeAsset(resolvedDir, visuals['@_SplashScreenImage']),
      estimateDirectorySize(resolvedDir)
    ]);

    const preferredExe =
      executables.find((e) => !e.isDevOnly && /scarlett|xbox/i.test(e.targetDeviceFamily ?? '')) ??
      executables.find((e) => !e.isDevOnly) ??
      executables[0];

    return {
      id: computeGameId(resolvedDir),
      titleKey: sanitizeTitleKey(identityName || folderFallbackName),
      installDir: resolvedDir,
      identityName,
      publisher: identity['@_Publisher'] || 'Unknown Publisher',
      version: identity['@_Version'] || '0.0.0.0',
      displayName,
      publisherDisplayName: visuals['@_PublisherDisplayName'] || 'Unknown Studio',
      description: visuals['@_Description'] || '',
      backgroundColor: visuals['@_BackgroundColor'],
      logoPath,
      storeLogoPath,
      splashPath,
      customCoverPath: undefined,
      executables,
      selectedExecutable: preferredExe?.name,
      lastPlayedAt: null,
      playtimeSeconds: 0,
      favorite: false,
      installSizeBytes,
      xclBuildId: null,
      launchArgs: '',
      envOverrides: {},
      unsetEnvKeys: [],
      activePresetId: null,
      autoResetNvidiaDxCacheGb: null
    };
  } catch {
    return null;
  }
}

async function findGameDirectoriesInRoot(rootDir: string, depth = 0): Promise<string[]> {
  if (depth > MAX_SCAN_DEPTH) return [];
  const results: string[] = [];

  try {
    const entries = await fs.readdir(rootDir, { withFileTypes: true });
    const hasManifest = entries.some(
      (e) => e.isFile() && e.name.toLowerCase() === 'microsoftgame.config'
    );
    if (hasManifest) {
      results.push(path.resolve(rootDir));
      return results;
    }

    if (depth < MAX_SCAN_DEPTH) {
      for (const entry of entries) {
        if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue;
        const nested = await findGameDirectoriesInRoot(path.join(rootDir, entry.name), depth + 1);
        results.push(...nested);
      }
    }
  } catch {
    return results;
  }

  return results;
}

export async function syncAllowedAssets(): Promise<void> {
  const games = await store.getGames();
  const roots = games.map((g) => g.installDir);
  const customCovers = games
    .map((g) => g.customCoverPath)
    .filter((p): p is string => Boolean(p));
  registerAllowedAssetRoots(roots, customCovers);
}

export async function scanLibrary(): Promise<GameEntry[]> {
  const settings = await store.getSettings();
  const discoveredDirs = new Set<string>();

  for (const root of settings.libraryRoots) {
    const found = await findGameDirectoriesInRoot(root);
    for (const dir of found) discoveredDirs.add(dir);
  }

  for (const manualDir of settings.manualGameDirs) {
    discoveredDirs.add(path.resolve(manualDir));
  }

  const parsed: GameEntry[] = [];
  for (const dir of discoveredDirs) {
    const entry = await parseGameDirectory(dir);
    if (entry) parsed.push(entry);
  }

  const games = await store.upsertGames(parsed, settings.libraryRoots);
  await syncAllowedAssets();
  return games;
}
