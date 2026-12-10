import { app } from 'electron';
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yauzl from 'yauzl';
import type {
  ConsoleProfile,
  LarpSnapshot,
  LauncherConfig,
  LocalInstallInfo,
  PackageMode,
  ReleaseAssetInfo,
  ReleaseChannel,
  ReleaseInfo,
  RuntimeStatus,
} from './larpTypes';

const GITHUB_RELEASES_URL = 'https://api.github.com/repos/gamingwithhomie/larp/releases?per_page=20';
const CONFIG_FILE_NAME = 'launcher-config.json';
const INSTALL_META_FILE = '.larp-launcher-state.json';

// Files that belong to the user and must never be overwritten when updating or reinstalling over an existing folder.
const PRESERVED_USER_FILES = new Set([
  'options.ini',
  'controls.ini',
  'game-dir.txt',
]);

function findGameExecutable(gameDir: string): string | null {
  if (!gameDir || !fs.existsSync(gameDir)) return null;
  try {
    const entries = fs.readdirSync(gameDir, { withFileTypes: true });
    const exes = entries
      .filter(
        (entry) =>
          entry.isFile() &&
          /\.exe$/i.test(entry.name) &&
          !/unins/i.test(entry.name),
      )
      .map((entry) => entry.name)
      .sort();
    if (exes.length === 0) return null;
    const preferred = exes.find((name) => /^game/i.test(name)) ?? exes[0];
    return path.join(gameDir, preferred);
  } catch {
    return null;
  }
}

interface InstallMetaFile {
  installedVersion: string;
  channel: ReleaseChannel;
  packageMode: PackageMode;
  installedAt: string;
}

interface GitHubApiAsset {
  name: string;
  size: number;
  browser_download_url: string;
}

interface GitHubApiRelease {
  tag_name: string;
  name: string;
  published_at: string;
  html_url: string;
  draft: boolean;
  prerelease: boolean;
  body?: string;
  assets?: GitHubApiAsset[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseAssetSha256(body: string, assetName: string): string | null {
  if (!body) return null;
  const pattern = new RegExp(
    `${escapeRegExp(assetName)}[^\\r\\n]*?([A-Fa-f0-9]{64})`,
    'i',
  );
  const match = body.match(pattern);
  return match ? match[1].toUpperCase() : null;
}

function parseCacheImpact(body: string): string | null {
  if (!body) return null;
  const direct = body.match(/Cache(?:\s+Impact)?\s*:\s*\*{0,2}(NONE|PARTIAL|FULL)\*{0,2}/i);
  if (direct) return direct[1].toUpperCase();
  if (/no rebuild, no long first start/i.test(body)) return 'NONE';
  return null;
}

function parseHighlights(body: string): string[] {
  if (!body) return [];
  const lines = body.split(/\r?\n/);
  const highlights: string[] = [];

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('- ')) continue;
    const cleaned = trimmed
      .slice(2)
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .trim();

    if (!cleaned || cleaned.length < 14) continue;
    if (/^main\s*\(/i.test(cleaned)) continue;

    highlights.push(cleaned.length > 108 ? `${cleaned.slice(0, 105)}…` : cleaned);
    if (highlights.length >= 3) break;
  }

  return highlights;
}

function matchChannelAssets(
  assets: GitHubApiAsset[],
  channel: ReleaseChannel,
): { full: GitHubApiAsset | null; update: GitHubApiAsset | null } {
  const fullPattern =
    channel === 'amd'
      ? /windows-amd-FULL\.zip$/i
      : /windows(?:-nvidia)?-FULL\.zip$/i;
  const updatePattern =
    channel === 'amd'
      ? /windows-amd-UPDATE\.zip$/i
      : /windows(?:-nvidia)?-UPDATE\.zip$/i;

  const isExcluded = (name: string) =>
    channel === 'stable' && /windows-amd/i.test(name);

  const full =
    assets.find((a) => fullPattern.test(a.name) && !isExcluded(a.name)) ?? null;
  const update =
    assets.find((a) => updatePattern.test(a.name) && !isExcluded(a.name)) ?? null;

  return { full, update };
}

function selectReleaseForChannel(
  releases: GitHubApiRelease[],
  channel: ReleaseChannel,
): ReleaseInfo | null {
  for (const rel of releases) {
    if (rel.draft) continue;
    if (channel === 'stable' && rel.prerelease) continue;

    const assets = rel.assets ?? [];
    const matched = matchChannelAssets(assets, channel);
    if (!matched.full && !matched.update) continue;

    const body = rel.body ?? '';
    const toInfo = (asset: GitHubApiAsset | null): ReleaseAssetInfo | null =>
      asset
        ? {
            name: asset.name,
            size: asset.size,
            downloadUrl: asset.browser_download_url,
            sha256: parseAssetSha256(body, asset.name),
          }
        : null;

    return {
      tagName: rel.tag_name,
      name: rel.name || `LARP ${rel.tag_name}`,
      publishedAt: rel.published_at,
      htmlUrl: rel.html_url,
      prerelease: rel.prerelease,
      cacheImpact: parseCacheImpact(body),
      highlights: parseHighlights(body),
      fullAsset: toInfo(matched.full),
      updateAsset: toInfo(matched.update),
    };
  }

  return null;
}

function readGameDirTxt(larpDir: string): string {
  const filePath = path.join(larpDir, 'game-dir.txt');
  if (!fs.existsSync(filePath)) return '';
  try {
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    const firstLine = raw.split(/\r?\n/)[0]?.trim() ?? '';
    return firstLine.replace(/^"(.*)"$/, '$1').replace(/[\\/]+$/, '');
  } catch {
    return '';
  }
}

function writeGameDirTxt(larpDir: string, gameDir: string): void {
  const cleanDir = gameDir.trim().replace(/[\\/]+$/, '');
  if (!cleanDir) return;
  fs.mkdirSync(larpDir, { recursive: true });
  // UTF-8 without BOM, matching LARP's 1-Select-Game-Folder.bat and launch.ps1.
  fs.writeFileSync(path.join(larpDir, 'game-dir.txt'), `${cleanDir}\n`, 'utf8');
}

function readBuildTxtInfo(larpDir: string): { version: string | null; summary: string | null } {
  const buildTxtPath = path.join(larpDir, 'BUILD.txt');
  if (!fs.existsSync(buildTxtPath)) return { version: null, summary: null };
  try {
    const raw = fs.readFileSync(buildTxtPath, 'utf8').replace(/^\uFEFF/, '');
    const firstLine = raw.split(/\r?\n/)[0]?.trim() ?? '';
    const match = firstLine.match(/^LARP\s+(v[^\s(]+)/i);
    return {
      version: match ? match[1] : null,
      summary: firstLine || null,
    };
  } catch {
    return { version: null, summary: null };
  }
}

function readInstallMeta(larpDir: string): InstallMetaFile | null {
  const metaPath = path.join(larpDir, INSTALL_META_FILE);
  if (!fs.existsSync(metaPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(metaPath, 'utf8')) as InstallMetaFile;
  } catch {
    return null;
  }
}

function inspectLocalInstall(larpDir: string, configuredGameDir: string): LocalInstallInfo {
  const binDir = path.join(larpDir, 'bin');
  const hasLarpExe = fs.existsSync(path.join(binDir, 'larp.exe'));
  const hasLaunchScript = fs.existsSync(path.join(binDir, 'launch.ps1'));
  const hasShaderReplace = fs.existsSync(path.join(binDir, 'shader-replace'));
  const hasDlss = fs.existsSync(path.join(binDir, 'dlss'));
  const hasFsr = fs.existsSync(path.join(binDir, 'fsr'));
  const hasD3d12 = fs.existsSync(path.join(binDir, 'D3D12'));

  // Per INSTALL-UPDATE.txt, a complete first-time FULL install carries larp.exe,
  // shader-replace, dlss, fsr, and D3D12.
  const hasFullInstall =
    hasLarpExe && hasShaderReplace && hasDlss && hasFsr && hasD3d12;

  const meta = readInstallMeta(larpDir);
  const buildTxt = readBuildTxtInfo(larpDir);
  const installedVersion = meta?.installedVersion ?? buildTxt.version;

  const effectiveGameDir = configuredGameDir || readGameDirTxt(larpDir);
  const gameExeFound = findGameExecutable(effectiveGameDir) !== null;

  return {
    larpDir,
    hasFullInstall,
    hasLarpExe,
    hasLaunchScript,
    installedVersion,
    installedChannel: meta?.channel ?? null,
    installedAt: meta?.installedAt ?? null,
    buildSummary: buildTxt.summary,
    gameDir: effectiveGameDir,
    gameExeFound,
  };
}

export async function extractLarpArchive(
  zipPath: string,
  targetLarpDir: string,
  options: {
    preserveExistingUserFiles: boolean;
    onProgress?: (extracted: number, total: number, currentEntry: string) => void;
  },
): Promise<{ extractedFiles: number }> {
  await fsp.mkdir(targetLarpDir, { recursive: true });
  const resolvedRoot = path.resolve(targetLarpDir);
  const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : `${resolvedRoot}${path.sep}`;

  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (openErr, zipfile) => {
      if (openErr || !zipfile) {
        reject(openErr ?? new Error('Unable to open ZIP archive.'));
        return;
      }

      const totalEntries = zipfile.entryCount;
      let processedEntries = 0;
      let extractedFiles = 0;
      let failed = false;

      const fail = (err: unknown) => {
        if (failed) return;
        failed = true;
        try {
          zipfile.close();
        } catch {
          // ignore close errors
        }
        reject(err instanceof Error ? err : new Error(String(err)));
      };

      zipfile.on('error', fail);
      zipfile.on('end', () => {
        if (!failed) resolve({ extractedFiles });
      });

      zipfile.on('entry', (entry: yauzl.Entry) => {
        processedEntries += 1;
        const normalized = entry.fileName.replace(/\\/g, '/').replace(/^\/+/, '');

        // Skip root-level update readme outside Larp/ folder.
        if (!normalized || /^INSTALL-UPDATE\.txt$/i.test(normalized)) {
          zipfile.readEntry();
          return;
        }

        // Both FULL.zip and UPDATE.zip nest files under Larp/. Strip that prefix cleanly.
        const stripped = normalized.replace(/^larp\//i, '');
        if (!stripped) {
          zipfile.readEntry();
          return;
        }

        const destPath = path.resolve(resolvedRoot, stripped);
        if (!destPath.startsWith(rootPrefix)) {
          fail(new Error(`Blocked unsafe ZIP entry path: ${entry.fileName}`));
          return;
        }

        // Directory entry
        if (stripped.endsWith('/')) {
          fsp
            .mkdir(destPath, { recursive: true })
            .then(() => zipfile.readEntry())
            .catch(fail);
          return;
        }

        const lowerRel = stripped.toLowerCase();
        if (
          options.preserveExistingUserFiles &&
          PRESERVED_USER_FILES.has(lowerRel) &&
          fs.existsSync(destPath)
        ) {
          options.onProgress?.(processedEntries, totalEntries, stripped);
          zipfile.readEntry();
          return;
        }

        zipfile.openReadStream(entry, (streamErr, readStream) => {
          if (streamErr || !readStream) {
            fail(streamErr ?? new Error(`Failed reading ${entry.fileName}`));
            return;
          }

          fsp
            .mkdir(path.dirname(destPath), { recursive: true })
            .then(async () => {
              const writeStream = fs.createWriteStream(destPath);
              await pipeline(readStream, writeStream);
              extractedFiles += 1;
              options.onProgress?.(processedEntries, totalEntries, stripped);
              zipfile.readEntry();
            })
            .catch(fail);
        });
      });

      zipfile.readEntry();
    });
  });
}

async function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex').toUpperCase()));
    stream.on('error', reject);
  });
}

export class LarpManager {
  private configPath: string;
  private config: LauncherConfig;
  private latestRelease: ReleaseInfo | null = null;
  private lastCheckedAt: string | null = null;
  private runningChild: ChildProcess | null = null;
  private busy = false;
  private status: RuntimeStatus = {
    stage: 'idle',
    message: 'Ready',
    progress: null,
    receivedBytes: 0,
    totalBytes: 0,
    bytesPerSecond: 0,
    fileName: null,
    packageMode: null,
    runningProfile: null,
    lastExitCode: null,
  };
  private listeners = new Set<(snapshot: LarpSnapshot) => void>();

  constructor() {
    const userData = app.getPath('userData');
    this.configPath = path.join(userData, CONFIG_FILE_NAME);
    const defaultLarpDir = path.join(userData, 'Larp');
    this.config = this.loadConfig(defaultLarpDir);
  }

  private loadConfig(defaultLarpDir: string): LauncherConfig {
    const defaults: LauncherConfig = {
      consoleProfile: 'series-x',
      releaseChannel: 'stable',
      autoUpdateOnLaunch: true,
      gameDir: '',
      larpDir: defaultLarpDir,
      setupCompleted: false,
    };

    try {
      if (fs.existsSync(this.configPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf8')) as Partial<LauncherConfig>;
        const merged: LauncherConfig = {
          consoleProfile: parsed.consoleProfile === 'series-s' ? 'series-s' : 'series-x',
          releaseChannel: parsed.releaseChannel === 'amd' ? 'amd' : 'stable',
          autoUpdateOnLaunch:
            typeof parsed.autoUpdateOnLaunch === 'boolean' ? parsed.autoUpdateOnLaunch : true,
          gameDir: typeof parsed.gameDir === 'string' ? parsed.gameDir : '',
          larpDir:
            typeof parsed.larpDir === 'string' && parsed.larpDir.trim().length > 0
              ? parsed.larpDir
              : defaultLarpDir,
          setupCompleted:
            typeof parsed.setupCompleted === 'boolean' ? parsed.setupCompleted : false,
        };
        if (!merged.gameDir) {
          merged.gameDir = readGameDirTxt(merged.larpDir);
        }
        if (typeof parsed.setupCompleted !== 'boolean') {
          const existing = inspectLocalInstall(merged.larpDir, merged.gameDir);
          merged.setupCompleted = merged.gameDir.length > 0 || existing.hasFullInstall;
        }
        return merged;
      }
    } catch {
      // Fall back to defaults if config file is corrupted.
    }

    defaults.gameDir = readGameDirTxt(defaults.larpDir);
    const existing = inspectLocalInstall(defaults.larpDir, defaults.gameDir);
    defaults.setupCompleted = defaults.gameDir.length > 0 || existing.hasFullInstall;
    return defaults;
  }

  private saveConfig(): void {
    fs.mkdirSync(path.dirname(this.configPath), { recursive: true });
    fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf8');
  }

  public onSnapshot(listener: (snapshot: LarpSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private setStatus(patch: Partial<RuntimeStatus>): void {
    this.status = { ...this.status, ...patch };
    this.emit();
  }

  public getSnapshot(): LarpSnapshot {
    const install = inspectLocalInstall(this.config.larpDir, this.config.gameDir);
    const nextPackageMode: PackageMode = install.hasFullInstall ? 'update' : 'full';
    const updateAvailable = Boolean(
      this.latestRelease &&
        (!install.hasFullInstall ||
          !install.installedVersion ||
          install.installedVersion.toLowerCase() !== this.latestRelease.tagName.toLowerCase() ||
          (install.installedChannel !== null &&
            install.installedChannel !== this.config.releaseChannel)),
    );

    return {
      config: { ...this.config },
      install,
      latestRelease: this.latestRelease,
      updateAvailable,
      nextPackageMode,
      status: { ...this.status },
      lastCheckedAt: this.lastCheckedAt,
    };
  }

  public updateConfig(patch: Partial<LauncherConfig>): LarpSnapshot {
    const channelChanged =
      patch.releaseChannel !== undefined &&
      patch.releaseChannel !== this.config.releaseChannel;
    const larpDirChanged =
      patch.larpDir !== undefined && patch.larpDir !== this.config.larpDir;

    this.config = {
      ...this.config,
      ...patch,
    };

    if (larpDirChanged) {
      const existingGameDir = readGameDirTxt(this.config.larpDir);
      if (existingGameDir) {
        this.config.gameDir = existingGameDir;
      }
    }

    if (patch.gameDir !== undefined && patch.gameDir.trim().length > 0) {
      if (fs.existsSync(this.config.larpDir)) {
        writeGameDirTxt(this.config.larpDir, patch.gameDir);
      }
    }

    this.saveConfig();

    if (channelChanged) {
      this.latestRelease = null;
      this.lastCheckedAt = null;
    }

    this.emit();
    return this.getSnapshot();
  }

  public async checkForUpdates(): Promise<LarpSnapshot> {
    if (this.busy) {
      return this.getSnapshot();
    }

    this.busy = true;
    this.setStatus({
      stage: 'checking',
      message: 'Checking for updates…',
      progress: null,
      fileName: null,
      packageMode: null,
    });

    try {
      const response = await fetch(GITHUB_RELEASES_URL, {
        redirect: 'follow',
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `Nightsecond/${app.getVersion()}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Server returned status ${response.status}`);
      }

      const releases = (await response.json()) as GitHubApiRelease[];
      const matched = selectReleaseForChannel(releases, this.config.releaseChannel);
      if (!matched) {
        throw new Error('No download is available right now. Please try again later.');
      }

      this.latestRelease = matched;
      this.lastCheckedAt = new Date().toISOString();

      const snap = this.getSnapshot();
      const message = !snap.install.hasFullInstall
        ? `Ready to install LARP ${matched.tagName}.`
        : snap.updateAvailable
          ? `Update available: LARP ${matched.tagName}.`
          : `LARP ${matched.tagName} is up to date.`;

      this.setStatus({
        stage: 'idle',
        message,
        progress: null,
      });
      return this.getSnapshot();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to reach GitHub Releases.';
      this.setStatus({
        stage: 'error',
        message: `Update check failed: ${message}`,
        progress: null,
      });
      return this.getSnapshot();
    } finally {
      this.busy = false;
    }
  }

  public async installOrUpdate(options?: { forceFull?: boolean }): Promise<LarpSnapshot> {
    if (this.runningChild) {
      this.setStatus({
        stage: 'error',
        message: 'Close LARP before installing or updating files.',
        progress: null,
      });
      return this.getSnapshot();
    }

    if (this.busy) {
      return this.getSnapshot();
    }

    if (!this.latestRelease) {
      await this.checkForUpdates();
      if (!this.latestRelease) {
        return this.getSnapshot();
      }
    }

    const release = this.latestRelease;
    const install = inspectLocalInstall(this.config.larpDir, this.config.gameDir);
    const shouldDownloadFull = Boolean(options?.forceFull) || !install.hasFullInstall;
    const mode: PackageMode =
      shouldDownloadFull || !release.updateAsset ? 'full' : 'update';
    const asset = mode === 'full' ? release.fullAsset : release.updateAsset;

    if (!asset) {
      this.setStatus({
        stage: 'error',
        message: `Release ${release.tagName} is missing the expected Windows ${mode.toUpperCase()} zip.`,
        progress: null,
      });
      return this.getSnapshot();
    }

    this.busy = true;
    await fsp.mkdir(this.config.larpDir, { recursive: true });
    const tempZipPath = path.join(this.config.larpDir, `.download-${Date.now()}.zip`);

    try {
      this.setStatus({
        stage: 'downloading',
        message:
          mode === 'full' ? 'Downloading LARP…' : 'Downloading update…',
        progress: 0,
        receivedBytes: 0,
        totalBytes: asset.size,
        bytesPerSecond: 0,
        fileName: asset.name,
        packageMode: mode,
      });

      const response = await fetch(asset.downloadUrl, {
        redirect: 'follow',
        headers: {
          'User-Agent': `Nightsecond/${app.getVersion()}`,
        },
      });

      if (!response.ok || !response.body) {
        throw new Error(`Download failed with HTTP ${response.status}`);
      }

      const contentLength = Number(response.headers.get('content-length')) || asset.size;
      const outStream = fs.createWriteStream(tempZipPath);
      const nodeReadable = Readable.fromWeb(
        response.body as unknown as import('node:stream/web').ReadableStream,
      );

      let receivedBytes = 0;
      const startedAt = Date.now();
      let lastEmit = 0;

      nodeReadable.on('data', (chunk: Buffer) => {
        receivedBytes += chunk.length;
        const now = Date.now();
        if (now - lastEmit >= 120 || receivedBytes >= contentLength) {
          lastEmit = now;
          const elapsedSec = Math.max((now - startedAt) / 1000, 0.05);
          const bytesPerSecond = Math.round(receivedBytes / elapsedSec);
          const percent =
            contentLength > 0
              ? Math.min(100, Math.round((receivedBytes / contentLength) * 100))
              : null;

          this.setStatus({
            stage: 'downloading',
            progress: percent,
            receivedBytes,
            totalBytes: contentLength,
            bytesPerSecond,
            fileName: asset.name,
            packageMode: mode,
          });
        }
      });

      await pipeline(nodeReadable, outStream);

      // Verify SHA-256 hash when listed in release notes.
      if (asset.sha256) {
        this.setStatus({
          stage: 'verifying',
          message: 'Verifying download…',
          progress: null,
          fileName: asset.name,
          packageMode: mode,
        });

        const actualHash = await computeFileSha256(tempZipPath);
        if (actualHash !== asset.sha256) {
          throw new Error('Downloaded file was corrupted. Please try again.');
        }
      }

      this.setStatus({
        stage: 'extracting',
        message:
          mode === 'full' ? 'Installing LARP…' : 'Applying update…',
        progress: 0,
        fileName: asset.name,
        packageMode: mode,
      });

      let lastExtractEmit = 0;
      await extractLarpArchive(tempZipPath, this.config.larpDir, {
        // On UPDATE or Force Full Reinstall over an existing folder, keep user files intact.
        preserveExistingUserFiles: true,
        onProgress: (extracted, total) => {
          const now = Date.now();
          if (now - lastExtractEmit >= 80 || extracted >= total) {
            lastExtractEmit = now;
            const percent = total > 0 ? Math.min(100, Math.round((extracted / total) * 100)) : null;
            this.setStatus({
              stage: 'extracting',
              progress: percent,
              fileName: asset.name,
              packageMode: mode,
            });
          }
        },
      });

      const meta: InstallMetaFile = {
        installedVersion: release.tagName,
        channel: this.config.releaseChannel,
        packageMode: mode,
        installedAt: new Date().toISOString(),
      };
      await fsp.writeFile(
        path.join(this.config.larpDir, INSTALL_META_FILE),
        JSON.stringify(meta, null, 2),
        'utf8',
      );

      // Ensure game-dir.txt stays synced if the user already selected a Game Directory.
      if (this.config.gameDir) {
        writeGameDirTxt(this.config.larpDir, this.config.gameDir);
      }

      this.setStatus({
        stage: 'idle',
        message:
          mode === 'full'
            ? `LARP ${release.tagName} is installed and ready.`
            : `Updated to LARP ${release.tagName}.`,
        progress: null,
        receivedBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
        fileName: null,
        packageMode: null,
      });

      return this.getSnapshot();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Installation failed.';
      this.setStatus({
        stage: 'error',
        message: `Update failed: ${message}`,
        progress: null,
        receivedBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
      });
      return this.getSnapshot();
    } finally {
      this.busy = false;
      await fsp.rm(tempZipPath, { force: true }).catch(() => {});
    }
  }

  public async launchGame(): Promise<LarpSnapshot> {
    if (this.runningChild) {
      this.setStatus({
        stage: 'running',
        message: `LARP is already running (${this.status.runningProfile === 'series-s' ? 'Xbox Series S' : 'Xbox Series X'}).`,
      });
      return this.getSnapshot();
    }

    if (this.busy) {
      return this.getSnapshot();
    }

    let snap = this.getSnapshot();

    // Auto-install on first launch, or auto-update before launch when enabled.
    if (!snap.install.hasFullInstall || this.config.autoUpdateOnLaunch) {
      const checked = await this.checkForUpdates();
      if (checked.status.stage === 'error') {
        if (!checked.install.hasFullInstall) {
          // Cannot launch without a local install.
          return checked;
        }
        // Offline fallback: existing local install can still launch.
      } else if (!checked.install.hasFullInstall || checked.updateAvailable) {
        const updated = await this.installOrUpdate();
        if (updated.status.stage === 'error' && !updated.install.hasFullInstall) {
          return updated;
        }
      }
      snap = this.getSnapshot();
    }

    if (!snap.install.hasLarpExe) {
      this.setStatus({
        stage: 'error',
        message: 'LARP is not installed yet. Install it from Updates or enable Auto-Update.',
        progress: null,
      });
      return this.getSnapshot();
    }

    const gameDir = this.config.gameDir || readGameDirTxt(this.config.larpDir);
    if (!gameDir) {
      this.setStatus({
        stage: 'error',
        message: 'Select your Game Folder before playing.',
        progress: null,
      });
      return this.getSnapshot();
    }

    const gameExe = findGameExecutable(gameDir);
    if (!gameExe) {
      this.setStatus({
        stage: 'error',
        message: 'Game files were not found in that folder. Please select your Game Folder.',
        progress: null,
      });
      return this.getSnapshot();
    }

    writeGameDirTxt(this.config.larpDir, gameDir);

    const profile: ConsoleProfile = this.config.consoleProfile;
    const profileLabel = profile === 'series-s' ? 'Xbox Series S' : 'Xbox Series X';
    const launchPs1 = path.join(this.config.larpDir, 'bin', 'launch.ps1');
    const larpExe = path.join(this.config.larpDir, 'bin', 'larp.exe');

    this.setStatus({
      stage: 'launching',
      message: `Starting LARP (${profileLabel})…`,
      progress: null,
      runningProfile: profile,
      lastExitCode: null,
    });

    try {
      let child: ChildProcess;

      if (fs.existsSync(launchPs1)) {
        const psArgs = [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          launchPs1,
          ...(profile === 'series-s' ? ['-SeriesS'] : []),
        ];
        child = spawn('powershell.exe', psArgs, {
          cwd: this.config.larpDir,
          windowsHide: true,
        });
      } else {
        const binDir = path.join(this.config.larpDir, 'bin');
        const args = [
          'run',
          gameExe,
          '--execute',
          ...(profile === 'series-s' ? ['--console', 'series-s'] : []),
          '--',
          '-skipToIIS',
        ];
        child = spawn(larpExe, args, {
          cwd: this.config.larpDir,
          windowsHide: true,
          env: {
            ...process.env,
            LARP_CACHE_DIR: path.join(this.config.larpDir, 'cache'),
            LARP_DATA_DIR: path.join(this.config.larpDir, 'data'),
            LARP_DLSS_PATH: path.join(binDir, 'dlss'),
            LARP_FSR_PATH: path.join(binDir, 'fsr'),
            LARP_SHADER_REPLACE: path.join(binDir, 'shader-replace'),
            LARP_DS_TRIGGERS: '1',
            LARP_PROMPTS: 'auto',
          },
        });
      }

      this.runningChild = child;

      let lastErrorLine = '';
      child.stderr?.on('data', (buf: Buffer) => {
        const lines = buf.toString('utf8').split(/\r?\n/).filter((l) => l.trim());
        if (lines.length > 0) {
          lastErrorLine = lines[lines.length - 1].trim();
        }
      });

      this.setStatus({
        stage: 'running',
        message: `Running LARP (${profileLabel}) — first launch may take a moment to load.`,
        runningProfile: profile,
      });

      child.on('error', (err) => {
        this.runningChild = null;
        this.setStatus({
          stage: 'error',
          message: `Failed to start LARP: ${err.message}`,
          runningProfile: null,
        });
      });

      child.on('exit', (code) => {
        this.runningChild = null;
        if (code === 0 || code === null) {
          this.setStatus({
            stage: 'idle',
            message: `LARP (${profileLabel}) closed cleanly.`,
            runningProfile: null,
            lastExitCode: code ?? 0,
          });
        } else {
          const hint = lastErrorLine ? ` (${lastErrorLine})` : '';
          this.setStatus({
            stage: 'error',
            message: `LARP closed unexpectedly (code ${code})${hint}`,
            runningProfile: null,
            lastExitCode: code,
          });
        }
      });

      return this.getSnapshot();
    } catch (error) {
      this.runningChild = null;
      const message = error instanceof Error ? error.message : 'Unable to launch LARP.';
      this.setStatus({
        stage: 'error',
        message: `Launch failed: ${message}`,
        runningProfile: null,
      });
      return this.getSnapshot();
    }
  }
}
