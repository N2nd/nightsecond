import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { BrowserWindow, dialog } from 'electron';
import { IPC_EVENTS } from '@shared/ipc-channels';
import type {
  BuildProgressEvent,
  CacheInfo,
  CliCommandResult,
  LogLine,
  NvidiaDxCacheResetResult,
  NvidiaDxCacheScope,
  PrecompileJob,
  XclReportSummary
} from '@shared/types';
import { getCachedDirStats, invalidateDirStatsCache } from './cache-stats';
import { getNvidiaDxCacheStats, wipeNvidiaDxCache } from './nvidia-cache';
import {
  buildXclRuntimeEnv,
  resolveDriverCacheDir,
  resolveDxilCacheDir,
  resolveTitleDataDir,
  resolveTitleLogPath,
  resolveTitleReportPath,
  resolveTitleSavesPath
} from './paths';
import { inferLogLevel, resolveXclBuildForGame } from './runner';
import { readXclGameConfig, store } from './store';

export async function getCacheInfo(titleKey: string, forceRefresh = false): Promise<CacheInfo> {
  const settings = await store.getSettings();
  const game = titleKey
    ? (await store.getGames()).find((g) => g.titleKey === titleKey)
    : undefined;
  const dxilPath = resolveDxilCacheDir(settings, game?.envOverrides);
  const driverCachePath = resolveDriverCacheDir(settings);
  const titleDataPath = resolveTitleDataDir(settings, titleKey);
  const savesPath = resolveTitleSavesPath(settings, titleKey);

  const [dxilStats, driverCacheStats, nvidiaStats] = await Promise.all([
    getCachedDirStats(dxilPath, forceRefresh),
    getCachedDirStats(driverCachePath, forceRefresh),
    getNvidiaDxCacheStats(forceRefresh)
  ]);

  return {
    totalBytes: dxilStats.bytes + driverCacheStats.bytes,
    dxilBytes: dxilStats.bytes,
    driverCacheBytes: driverCacheStats.bytes,
    dxilFileCount: dxilStats.fileCount,
    driverCacheFileCount: driverCacheStats.fileCount,
    dxilPath,
    driverCachePath,
    nvidiaDxCachePath: nvidiaStats.dxCachePath,
    nvidiaXclBytes: nvidiaStats.xclBytes,
    nvidiaXclFileCount: nvidiaStats.xclFileCount,
    nvidiaAllBytes: nvidiaStats.allBytes,
    nvidiaAllFileCount: nvidiaStats.allFileCount,
    savesPath,
    titleDataPath,
    measuredAt: new Date().toISOString()
  };
}

export async function resetNvidiaDxCache(
  scope: NvidiaDxCacheScope,
  titleKey = ''
): Promise<NvidiaDxCacheResetResult> {
  const summary = await wipeNvidiaDxCache(scope);
  const cacheInfo = await getCacheInfo(titleKey, true);
  return {
    scope,
    deletedFiles: summary.deletedFiles,
    freedBytes: summary.freedBytes,
    skippedFiles: summary.skippedFiles,
    cacheInfo
  };
}

export async function clearShaderCache(
  scope: 'dxil' | 'driver' | 'all',
  titleKey = ''
): Promise<CacheInfo> {
  const settings = await store.getSettings();
  const game = titleKey
    ? (await store.getGames()).find((g) => g.titleKey === titleKey)
    : undefined;
  const dxilPath = resolveDxilCacheDir(settings, game?.envOverrides);
  const driverCachePath = resolveDriverCacheDir(settings);

  const wipeDirContents = async (target: string): Promise<void> => {
    try {
      const entries = await fs.readdir(target);
      await Promise.all(
        entries.map((entry) => fs.rm(path.join(target, entry), { recursive: true, force: true }))
      );
    } catch {
      // Directory doesn't exist yet; nothing to clear.
    }
  };

  if (scope === 'dxil' || scope === 'all') {
    await wipeDirContents(dxilPath);
    invalidateDirStatsCache(dxilPath);
  }
  if (scope === 'driver' || scope === 'all') {
    await wipeDirContents(driverCachePath);
    invalidateDirStatsCache(driverCachePath);
  }

  return getCacheInfo(titleKey, true);
}

export async function readReportSummary(titleKey: string): Promise<XclReportSummary> {
  const settings = await store.getSettings();
  const reportPath = resolveTitleReportPath(settings, titleKey);

  try {
    const [rawJson, st] = await Promise.all([
      fs.readFile(reportPath, 'utf-8'),
      fs.stat(reportPath)
    ]);
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;

    const calledStubs: Array<{ name: string; count: number }> = [];
    const stubsField = parsed.called_stubs ?? parsed.stubs ?? parsed.unimplemented_stubs;
    if (Array.isArray(stubsField)) {
      for (const item of stubsField) {
        if (typeof item === 'string') {
          calledStubs.push({ name: item, count: 1 });
        } else if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          const name = String(rec.name ?? rec.symbol ?? rec.fn ?? 'unknown');
          const count = Number(rec.count ?? rec.calls ?? 1);
          calledStubs.push({ name, count: Number.isFinite(count) ? count : 1 });
        }
      }
    } else if (stubsField && typeof stubsField === 'object') {
      for (const [name, val] of Object.entries(stubsField as Record<string, unknown>)) {
        calledStubs.push({ name, count: Number(val) || 1 });
      }
    }
    calledStubs.sort((a, b) => b.count - a.count);

    const counters: Record<string, number | string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' || typeof v === 'string') {
        counters[k] = v;
      } else if (v && typeof v === 'object' && !Array.isArray(v)) {
        for (const [subK, subV] of Object.entries(v as Record<string, unknown>)) {
          if (typeof subV === 'number' || typeof subV === 'string') {
            counters[`${k}.${subK}`] = subV;
          }
        }
      }
    }

    const dxcVersion =
      typeof parsed.dxc_version === 'string'
        ? parsed.dxc_version
        : typeof parsed.dxc === 'string'
          ? parsed.dxc
          : undefined;

    return {
      exists: true,
      path: reportPath,
      updatedAt: st.mtime.toISOString(),
      dxcVersion,
      calledStubs: calledStubs.slice(0, 200),
      counters,
      rawJson
    };
  } catch {
    return {
      exists: false,
      path: reportPath,
      calledStubs: [],
      counters: {}
    };
  }
}

export async function readTitleLogTail(titleKey: string, maxLines = 1500): Promise<string[]> {
  const settings = await store.getSettings();
  const logPath = resolveTitleLogPath(settings, titleKey);
  try {
    const text = await fs.readFile(logPath, 'utf-8');
    const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
    return lines.slice(-maxLines);
  } catch {
    return [];
  }
}

function runCli(
  executable: string,
  args: string[],
  cwd?: string,
  env?: NodeJS.ProcessEnv,
  timeoutMs = 120_000
): Promise<CliCommandResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    const command = `${executable} ${args.join(' ')}`;
    let stdout = '';
    let stderr = '';
    let settled = false;

    const proc = spawn(executable, args, { cwd, env, windowsHide: true });

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill();
        resolve({
          ok: false,
          exitCode: null,
          command,
          stdout,
          stderr: `${stderr}\nCommand timed out after ${timeoutMs}ms.`.trim(),
          durationMs: Date.now() - start
        });
      }
    }, timeoutMs);

    proc.stdout?.setEncoding('utf-8');
    proc.stderr?.setEncoding('utf-8');
    proc.stdout?.on('data', (d: string) => {
      stdout += d;
    });
    proc.stderr?.on('data', (d: string) => {
      stderr += d;
    });

    proc.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ok: false,
        exitCode: null,
        command,
        stdout,
        stderr: err.message,
        durationMs: Date.now() - start
      });
    });

    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ok: code === 0,
        exitCode: code,
        command,
        stdout,
        stderr,
        durationMs: Date.now() - start
      });
    });
  });
}

interface ActivePrecompile {
  job: PrecompileJob;
  proc: ChildProcess;
  lastBroadcastAt: number;
}

const activePrecompiles = new Map<string, ActivePrecompile>();

function parsePrecompileProgress(
  line: string
): { percent: number; completed: number | null; total: number | null } | null {
  // Match explicit counts like "[120/850]", "(120/850)", "120/850", or "120 / 850"
  const ratioMatch = /(?<![\d.])(\d{1,7})\s*\/\s*(\d{1,7})(?![\d.])/.exec(line);
  if (ratioMatch?.[1] && ratioMatch[2]) {
    const completed = Number.parseInt(ratioMatch[1], 10);
    const total = Number.parseInt(ratioMatch[2], 10);
    if (total > 0 && completed >= 0 && completed <= total && total < 10_000_000) {
      return {
        percent: Math.min(100, Math.max(0, Math.round((completed / total) * 100))),
        completed,
        total
      };
    }
  }

  // Match explicit percentage like "42%" or "42.5%"
  const pctMatch = /(\d{1,3}(?:\.\d+)?)\s*%/.exec(line);
  if (pctMatch?.[1]) {
    const parsed = Number.parseFloat(pctMatch[1]);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
      return {
        percent: Math.round(parsed),
        completed: null,
        total: null
      };
    }
  }

  return null;
}

export function listActivePrecompiles(): PrecompileJob[] {
  return Array.from(activePrecompiles.values()).map((entry) => ({ ...entry.job }));
}

function emitPrecompilesChanged(): void {
  const jobs = listActivePrecompiles();
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(IPC_EVENTS.PRECOMPILE_CHANGED, jobs);
    }
  }
}

function emitPrecompileLog(
  gameId: string,
  stream: 'stdout' | 'stderr' | 'system',
  text: string
): void {
  const line: LogLine = {
    id: crypto.randomUUID(),
    gameId,
    timestamp: new Date().toISOString(),
    stream,
    level: inferLogLevel(text, stream),
    text
  };
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(IPC_EVENTS.LOG_LINE, line);
    }
  }
}

export async function runXclInspect(gameId: string): Promise<CliCommandResult> {
  const game = await store.getGameById(gameId);
  if (!game) throw new Error('Game not found.');
  const settings = await store.getSettings();
  const build = await resolveXclBuildForGame(game);
  const exeName = game.selectedExecutable ?? game.executables[0]?.name;
  const target = exeName ? path.join(game.installDir, exeName) : game.installDir;
  return runCli(
    build.executablePath,
    ['inspect', target],
    game.installDir,
    buildXclRuntimeEnv(settings, game.envOverrides, game.unsetEnvKeys)
  );
}

export async function runXclShaders(gameId: string): Promise<CliCommandResult> {
  const game = await store.getGameById(gameId);
  if (!game) throw new Error('Game not found.');
  const settings = await store.getSettings();
  const build = await resolveXclBuildForGame(game);
  const res = await runCli(
    build.executablePath,
    ['shaders', game.installDir],
    game.installDir,
    buildXclRuntimeEnv(settings, game.envOverrides, game.unsetEnvKeys)
  );
  invalidateDirStatsCache();
  return res;
}

export async function runXclPrecompileShaders(
  gameId: string,
  options?: { usedOnly?: boolean }
): Promise<CliCommandResult> {
  if (activePrecompiles.has(gameId)) {
    throw new Error('Shader precompilation is already running for this title.');
  }

  const game = await store.getGameById(gameId);
  if (!game) throw new Error('Game not found.');
  const settings = await store.getSettings();
  const build = await resolveXclBuildForGame(game);

  const args: string[] = ['pso-precompile', game.installDir];
  if (options?.usedOnly) {
    args.push('--used');
  }
  const env = buildXclRuntimeEnv(settings, game.envOverrides, game.unsetEnvKeys);
  const command = `${build.executablePath} ${args.join(' ')}`;

  emitPrecompileLog(
    gameId,
    'system',
    `Starting shader precompilation for "${game.displayName}": ${command}`
  );

  const result = await new Promise<CliCommandResult>((resolve) => {
    const start = Date.now();
    let stdout = '';
    let stderr = '';
    let settled = false;

    const proc = spawn(build.executablePath, args, {
      cwd: game.installDir,
      env,
      windowsHide: true
    });
    const activeEntry: ActivePrecompile = {
      job: {
        gameId,
        displayName: game.displayName,
        usedOnly: Boolean(options?.usedOnly),
        startedAt: new Date().toISOString(),
        percent: null,
        completed: null,
        total: null,
        statusLine: 'Starting xcl pso-precompile...'
      },
      proc,
      lastBroadcastAt: Date.now()
    };
    activePrecompiles.set(gameId, activeEntry);
    emitPrecompilesChanged();

    const forward = (chunk: string, stream: 'stdout' | 'stderr'): void => {
      if (stream === 'stderr') stderr += chunk;
      else stdout += chunk;
      let shouldBroadcast = false;
      for (const rawLine of chunk.split(/\r\n|\n|\r/)) {
        const line = rawLine.trim();
        if (line.length > 0) {
          emitPrecompileLog(gameId, stream, line);
          activeEntry.job.statusLine = line;
          const parsed = parsePrecompileProgress(line);
          if (parsed) {
            if (
              parsed.percent !== activeEntry.job.percent ||
              parsed.completed !== activeEntry.job.completed
            ) {
              activeEntry.job.percent = parsed.percent;
              if (parsed.completed !== null && parsed.total !== null) {
                activeEntry.job.completed = parsed.completed;
                activeEntry.job.total = parsed.total;
              }
              shouldBroadcast = true;
            }
          }
        }
      }
      const now = Date.now();
      if (shouldBroadcast || now - activeEntry.lastBroadcastAt >= 200) {
        activeEntry.lastBroadcastAt = now;
        emitPrecompilesChanged();
      }
    };

    proc.stdout?.setEncoding('utf-8');
    proc.stderr?.setEncoding('utf-8');
    proc.stdout?.on('data', (c: string) => forward(c, 'stdout'));
    proc.stderr?.on('data', (c: string) => forward(c, 'stderr'));

    proc.on('error', (err) => {
      if (settled) return;
      settled = true;
      activePrecompiles.delete(gameId);
      emitPrecompilesChanged();
      emitPrecompileLog(gameId, 'stderr', `Precompile error: ${err.message}`);
      resolve({
        ok: false,
        exitCode: null,
        command,
        stdout,
        stderr: err.message,
        durationMs: Date.now() - start
      });
    });

    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      activePrecompiles.delete(gameId);
      emitPrecompilesChanged();
      const durationMs = Date.now() - start;
      emitPrecompileLog(
        gameId,
        'system',
        code === 0
          ? `Shader precompilation completed in ${(durationMs / 1000).toFixed(1)}s.`
          : `Shader precompilation exited (code=${code ?? 'null'}) after ${(durationMs / 1000).toFixed(1)}s.`
      );
      resolve({
        ok: code === 0,
        exitCode: code,
        command,
        stdout,
        stderr,
        durationMs
      });
    });
  });

  invalidateDirStatsCache();
  return result;
}

export async function cancelXclPrecompileShaders(gameId: string): Promise<void> {
  const active = activePrecompiles.get(gameId);
  if (!active) return;
  const { proc } = active;
  emitPrecompileLog(gameId, 'system', 'Cancelling shader precompilation...');
  if (process.platform === 'win32' && proc.pid) {
    spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true });
  } else {
    proc.kill('SIGTERM');
  }
}

export async function exportIssueBundle(gameId: string): Promise<string | null> {
  const game = await store.getGameById(gameId);
  if (!game) throw new Error('Game not found.');

  const result = await dialog.showSaveDialog({
    title: `Export XCL Issue Bundle — ${game.displayName}`,
    defaultPath: `nightsecond-bundle-${game.titleKey}.json`,
    filters: [{ name: 'JSON Issue Bundle', extensions: ['json'] }]
  });

  if (result.canceled || !result.filePath) return null;

  const [config, report, logTail, cacheInfo] = await Promise.all([
    readXclGameConfig(game.titleKey),
    readReportSummary(game.titleKey),
    readTitleLogTail(game.titleKey, 2000),
    getCacheInfo(game.titleKey)
  ]);

  const bundle = {
    exportedBy: 'Nightsecond',
    exportedAt: new Date().toISOString(),
    game: {
      displayName: game.displayName,
      identityName: game.identityName,
      version: game.version,
      selectedExecutable: game.selectedExecutable,
      launchArgs: game.launchArgs,
      envOverrides: game.envOverrides,
      unsetEnvKeys: game.unsetEnvKeys,
      activePresetId: game.activePresetId,
      autoResetNvidiaDxCacheGb: game.autoResetNvidiaDxCacheGb
    },
    xclToml: config.rawToml,
    cacheBytes: {
      dxil: cacheInfo.dxilBytes,
      driverCache: cacheInfo.driverCacheBytes,
      nvidiaXclDxCache: cacheInfo.nvidiaXclBytes,
      nvidiaAllDxCache: cacheInfo.nvidiaAllBytes
    },
    report: report.rawJson ? JSON.parse(report.rawJson) : null,
    xclLogTail: logTail
  };

  await fs.writeFile(result.filePath, JSON.stringify(bundle, null, 2), 'utf-8');
  return result.filePath;
}

function broadcastBuildProgress(evt: BuildProgressEvent): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(IPC_EVENTS.BUILD_PROGRESS, evt);
    }
  }
}

export async function buildXclFromSource(buildId: string): Promise<CliCommandResult> {
  const settings = await store.getSettings();
  const build = settings.xclBuilds.find((b) => b.id === buildId);
  if (!build || !build.sourceDir) {
    throw new Error('This XCL build does not have a local source repository configured.');
  }

  const cwd = build.sourceDir;
  const emit = (stage: BuildProgressEvent['stage'], line: string): void => {
    broadcastBuildProgress({ buildId, stage, line });
  };

  const runStreamed = (
    cmd: string,
    args: string[],
    stage: 'git-pull' | 'cargo-build'
  ): Promise<CliCommandResult> =>
    new Promise((resolve) => {
      const start = Date.now();
      let stdout = '';
      let stderr = '';
      const proc = spawn(cmd, args, { cwd, windowsHide: true });

      const forward = (chunk: string, isErr: boolean): void => {
        if (isErr) stderr += chunk;
        else stdout += chunk;
        for (const l of chunk.split(/\r?\n/)) {
          if (l.trim()) emit(stage, l);
        }
      };

      proc.stdout?.setEncoding('utf-8');
      proc.stderr?.setEncoding('utf-8');
      proc.stdout?.on('data', (c: string) => forward(c, false));
      proc.stderr?.on('data', (c: string) => forward(c, true));

      proc.on('error', (err) => {
        emit('error', `Failed to run ${cmd}: ${err.message}`);
        resolve({
          ok: false,
          exitCode: null,
          command: `${cmd} ${args.join(' ')}`,
          stdout,
          stderr: err.message,
          durationMs: Date.now() - start
        });
      });

      proc.on('close', (code) => {
        resolve({
          ok: code === 0,
          exitCode: code,
          command: `${cmd} ${args.join(' ')}`,
          stdout,
          stderr,
          durationMs: Date.now() - start
        });
      });
    });

  emit('git-pull', `Updating repository in ${cwd}...`);
  const pullRes = await runStreamed('git', ['pull', '--ff-only'], 'git-pull');
  if (!pullRes.ok) {
    emit('error', 'git pull did not succeed — continuing with local tree build...');
  }

  emit('cargo-build', 'Running cargo build --release --workspace...');
  const buildRes = await runStreamed('cargo', ['build', '--release', '--workspace'], 'cargo-build');
  emit(
    buildRes.ok ? 'done' : 'error',
    buildRes.ok
      ? `Build completed in ${(buildRes.durationMs / 1000).toFixed(1)}s.`
      : `Build failed (exit code ${buildRes.exitCode ?? 'unknown'}).`
  );
  return buildRes;
}
