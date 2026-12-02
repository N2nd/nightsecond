import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { app, BrowserWindow } from 'electron';
import { IPC_EVENTS } from '@shared/ipc-channels';
import type {
  GameEntry,
  LogLevel,
  LogLine,
  PersistedSession,
  RunningSession,
  XclBuild
} from '@shared/types';
import { invalidateDirStatsCache } from './cache-stats';
import { invalidateNvidiaDxCacheStats, maybeAutoResetNvidiaDxCache } from './nvidia-cache';
import {
  buildXclRuntimeEnv,
  resolveTitleLogPath,
  resolveTitleReportPath,
  sanitizeTitleKey
} from './paths';
import { store } from './store';

interface ProcessIdentity {
  creationDate: string | null;
  name: string;
  executablePath: string;
}

class FileLogTailer {
  private offset = 0;
  private carry = '';
  private watcher: fsSync.FSWatcher | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private reading = false;
  private stopped = false;

  constructor(
    private readonly filePath: string,
    private readonly onLine: (line: string) => void
  ) {}

  async seedTail(maxBytes = 32_768, maxLines = 150): Promise<void> {
    try {
      const st = await fs.stat(this.filePath);
      if (st.size <= 0) {
        this.offset = 0;
        return;
      }
      const start = Math.max(0, st.size - maxBytes);
      const length = st.size - start;
      const handle = await fs.open(this.filePath, 'r');
      try {
        const buf = Buffer.alloc(length);
        const { bytesRead } = await handle.read(buf, 0, length, start);
        this.offset = start + bytesRead;
        const text = buf.subarray(0, bytesRead).toString('utf-8');
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        const startIdx = start > 0 && lines.length > 1 ? 1 : 0;
        const tail = lines.slice(startIdx).slice(-maxLines);
        for (const l of tail) {
          this.onLine(l);
        }
      } finally {
        await handle.close();
      }
    } catch {
      this.offset = 0;
    }
  }

  start(): void {
    if (this.stopped) return;
    try {
      this.watcher = fsSync.watch(this.filePath, () => {
        void this.readNewChunks();
      });
      this.watcher.on('error', () => {
        // Fallback polling timer continues reading safely.
      });
    } catch {
      // File may not exist yet; polling timer handles it.
    }
    this.pollTimer = setInterval(() => {
      void this.readNewChunks();
    }, 750);
    this.pollTimer.unref?.();
  }

  async readNewChunks(): Promise<void> {
    if (this.reading) return;
    this.reading = true;
    try {
      const st = await fs.stat(this.filePath).catch(() => null);
      if (!st || st.size <= this.offset) return;
      const toRead = st.size - this.offset;
      const handle = await fs.open(this.filePath, 'r');
      try {
        const buf = Buffer.alloc(toRead);
        const { bytesRead } = await handle.read(buf, 0, toRead, this.offset);
        if (bytesRead <= 0) return;
        this.offset += bytesRead;
        this.carry += buf.subarray(0, bytesRead).toString('utf-8');
        const lines = this.carry.split(/\r?\n/);
        this.carry = lines.pop() ?? '';
        for (const l of lines) {
          if (l.trim().length > 0) this.onLine(l);
        }
      } finally {
        await handle.close();
      }
    } catch {
      // File temporarily locked or removed; retry next tick.
    } finally {
      this.reading = false;
    }
  }

  async flushAndStop(): Promise<void> {
    this.stopped = true;
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    await this.readNewChunks();
    if (this.carry.trim().length > 0) {
      this.onLine(this.carry.trim());
      this.carry = '';
    }
  }

  stopImmediate(): void {
    this.stopped = true;
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }
}

interface ActiveProcess {
  session: RunningSession;
  persisted: PersistedSession;
  proc: ChildProcess | null;
  tailer: FileLogTailer;
  lastCheckpointMs: number;
}

const MAX_RECENT_LOGS = 800;
const LIVENESS_POLL_MS = 2_000;
const CHECKPOINT_INTERVAL_MS = 30_000;

const activeSessions = new Map<string, ActiveProcess>();
const recentLogs: LogLine[] = [];
const sessionChangeListeners = new Set<(sessions: RunningSession[]) => void>();
let livenessTimer: ReturnType<typeof setInterval> | null = null;

function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }
}

export function onRunningSessionsChanged(
  listener: (sessions: RunningSession[]) => void
): () => void {
  sessionChangeListeners.add(listener);
  return () => {
    sessionChangeListeners.delete(listener);
  };
}

export function getRecentRunnerLogs(): LogLine[] {
  return [...recentLogs];
}

export function inferLogLevel(text: string, stream: 'stdout' | 'stderr' | 'system'): LogLevel {
  if (stream === 'stderr') {
    if (/\bWARN\b/i.test(text)) return 'warn';
    if (/\bINFO\b/i.test(text)) return 'info';
    return 'error';
  }
  if (/\bERROR\b|\bPANIC\b|0x887a0005|DEVICE_REMOVED/i.test(text)) return 'error';
  if (/\bWARN\b/i.test(text)) return 'warn';
  if (/\bDEBUG\b/i.test(text)) return 'debug';
  if (/\bTRACE\b/i.test(text)) return 'trace';
  return 'info';
}

function emitLog(gameId: string, stream: LogLine['stream'], text: string): void {
  const line: LogLine = {
    id: crypto.randomUUID(),
    gameId,
    timestamp: new Date().toISOString(),
    stream,
    level: stream === 'xcl.log' ? inferLogLevel(text, 'stdout') : inferLogLevel(text, stream),
    text
  };
  recentLogs.push(line);
  if (recentLogs.length > MAX_RECENT_LOGS) {
    recentLogs.splice(0, recentLogs.length - MAX_RECENT_LOGS);
  }
  broadcast(IPC_EVENTS.LOG_LINE, line);
}

function emitSessions(): void {
  const sessions = listRunningSessions();
  broadcast(IPC_EVENTS.SESSION_CHANGED, sessions);
  for (const listener of sessionChangeListeners) {
    listener(sessions);
  }
}

export function listRunningSessions(): RunningSession[] {
  return Array.from(activeSessions.values()).map((entry) => ({ ...entry.session }));
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException)?.code === 'EPERM';
  }
}

function queryWindowsProcessIdentity(pid: number): Promise<ProcessIdentity | null> {
  if (process.platform !== 'win32' || !Number.isInteger(pid) || pid <= 0) {
    return Promise.resolve(null);
  }
  const safePid = Math.trunc(pid);
  const psScript = `$p = Get-CimInstance Win32_Process -Filter "ProcessId=${safePid}" -ErrorAction SilentlyContinue; if ($p) { $d = if ($p.CreationDate) { $p.CreationDate.ToUniversalTime().ToString('o') } else { '' }; "$d|$($p.Name)|$($p.ExecutablePath)" }`;

  return new Promise((resolve) => {
    let stdout = '';
    let settled = false;
    const proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { windowsHide: true }
    );

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill();
        resolve(null);
      }
    }, 4_000);
    timer.unref?.();

    proc.stdout?.setEncoding('utf-8');
    proc.stdout?.on('data', (d: string) => {
      stdout += d;
    });

    proc.on('error', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    });

    proc.on('close', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const trimmed = stdout.trim();
      if (!trimmed) {
        resolve(null);
        return;
      }
      const [creationDateRaw, nameRaw, exeRaw] = trimmed.split('|');
      resolve({
        creationDate: creationDateRaw?.trim() || null,
        name: (nameRaw ?? '').trim(),
        executablePath: (exeRaw ?? '').trim()
      });
    });
  });
}

function matchesExpectedProcess(
  persisted: PersistedSession,
  identity: ProcessIdentity | null
): boolean {
  if (!identity) return false;
  if (persisted.processCreationDate && identity.creationDate) {
    const savedMs = Date.parse(persisted.processCreationDate);
    const actualMs = Date.parse(identity.creationDate);
    if (Number.isFinite(savedMs) && Number.isFinite(actualMs)) {
      if (Math.abs(savedMs - actualMs) > 5_000) {
        return false;
      }
    }
  }
  const expectedExe = path.basename(persisted.xclExecutablePath).toLowerCase();
  const actualName = identity.name.toLowerCase();
  if (actualName && expectedExe && actualName !== expectedExe) {
    return false;
  }
  return true;
}

function getSessionLogsDir(): string {
  return path.join(app.getPath('userData'), 'session-logs');
}

async function pruneOldSessionLogs(activePaths: Set<string>): Promise<void> {
  try {
    const dir = getSessionLogsDir();
    const entries = await fs.readdir(dir);
    const stats = await Promise.all(
      entries.map(async (name) => {
        const full = path.join(dir, name);
        const st = await fs.stat(full).catch(() => null);
        return st ? { full, mtimeMs: st.mtimeMs } : null;
      })
    );
    const sorted = stats
      .filter((item): item is { full: string; mtimeMs: number } => item !== null)
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    const maxAgeMs = 7 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    for (let i = 20; i < sorted.length; i += 1) {
      const item = sorted[i];
      if (!item) continue;
      if (activePaths.has(path.resolve(item.full))) continue;
      if (now - item.mtimeMs > maxAgeMs || i >= 40) {
        await fs.rm(item.full, { force: true }).catch(() => undefined);
      }
    }
  } catch {
    // Directory may not exist yet.
  }
}

function ensureLivenessPoller(): void {
  if (livenessTimer || activeSessions.size === 0) return;
  livenessTimer = setInterval(() => {
    const now = Date.now();
    for (const [gameId, entry] of activeSessions.entries()) {
      if (!isPidAlive(entry.session.pid)) {
        void finalizeSession(gameId, null, null);
        continue;
      }
      if (now - entry.lastCheckpointMs >= CHECKPOINT_INTERVAL_MS) {
        entry.lastCheckpointMs = now;
        entry.persisted.lastSeenAliveAt = now;
        void store.upsertPersistedSession({ ...entry.persisted });
      }
    }
    if (activeSessions.size === 0 && livenessTimer) {
      clearInterval(livenessTimer);
      livenessTimer = null;
    }
  }, LIVENESS_POLL_MS);
  livenessTimer.unref?.();
}

async function finalizeSession(
  gameId: string,
  code: number | null,
  signal: NodeJS.Signals | null
): Promise<void> {
  const entry = activeSessions.get(gameId);
  if (!entry) return;
  activeSessions.delete(gameId);

  await entry.tailer.flushAndStop();
  const elapsedSeconds = Math.max(
    1,
    Math.round((Date.now() - entry.persisted.startedEpochMs) / 1000)
  );

  invalidateDirStatsCache();
  invalidateNvidiaDxCacheStats();
  await Promise.all([
    store.removePersistedSession(gameId),
    store.recordPlaySession(gameId, elapsedSeconds)
  ]);

  emitLog(
    gameId,
    'system',
    code !== null || signal !== null
      ? `Process exited (code=${code ?? 'null'}, signal=${signal ?? 'none'}) after ${elapsedSeconds}s.`
      : `Detached session (PID ${entry.session.pid}) exited after ${elapsedSeconds}s.`
  );
  emitSessions();

  if (activeSessions.size === 0 && livenessTimer) {
    clearInterval(livenessTimer);
    livenessTimer = null;
  }
}

function tokenizeArgs(raw: string): string[] {
  const args: string[] = [];
  const regex = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const token = match[1] ?? match[2] ?? match[3];
    if (token !== undefined) args.push(token);
  }
  return args;
}

export async function resolveXclBuildForGame(game: GameEntry): Promise<XclBuild> {
  const settings = await store.getSettings();
  if (game.xclBuildId) {
    const specific = settings.xclBuilds.find((b) => b.id === game.xclBuildId);
    if (specific) return specific;
  }
  const def = settings.xclBuilds.find((b) => b.isDefault) ?? settings.xclBuilds[0];
  if (!def) {
    throw new Error(
      'No XCL executable configured. Open Settings → XCL Builds and point Nightsecond to your built xcl.exe.'
    );
  }
  return def;
}

export async function reconcileActiveSessions(): Promise<void> {
  const [settings, persistedList] = await Promise.all([
    store.getSettings(),
    store.getPersistedSessions()
  ]);

  const activeLogPaths = new Set<string>();

  for (const persisted of persistedList) {
    let stillRunning = isPidAlive(persisted.pid);
    if (stillRunning && process.platform === 'win32') {
      const identity = await queryWindowsProcessIdentity(persisted.pid);
      stillRunning = matchesExpectedProcess(persisted, identity);
    }

    if (stillRunning) {
      activeLogPaths.add(path.resolve(persisted.logFilePath));
      const session: RunningSession = {
        gameId: persisted.gameId,
        titleKey: persisted.titleKey,
        displayName: persisted.displayName,
        pid: persisted.pid,
        startedAt: persisted.startedAt,
        xclExecutablePath: persisted.xclExecutablePath,
        status: 'running',
        reattached: true
      };

      const tailer = new FileLogTailer(persisted.logFilePath, (line) => {
        emitLog(persisted.gameId, 'stdout', line);
      });
      await tailer.seedTail();
      tailer.start();

      activeSessions.set(persisted.gameId, {
        session,
        persisted: { ...persisted, lastSeenAliveAt: Date.now() },
        proc: null,
        tailer,
        lastCheckpointMs: Date.now()
      });

      emitLog(
        persisted.gameId,
        'system',
        `Reconnected to running "${persisted.displayName}" session (PID ${persisted.pid}).`
      );
      continue;
    }

    // Session exited while Nightsecond was closed — estimate end time from newest log/report mtime
    const candidateFiles = [
      persisted.logFilePath,
      resolveTitleLogPath(settings, persisted.titleKey),
      resolveTitleReportPath(settings, persisted.titleKey)
    ];
    let bestEndMs = persisted.lastSeenAliveAt;
    const now = Date.now();
    for (const f of candidateFiles) {
      const st = await fs.stat(f).catch(() => null);
      if (st && st.mtimeMs >= persisted.startedEpochMs && st.mtimeMs <= now) {
        bestEndMs = Math.max(bestEndMs, Math.round(st.mtimeMs));
      }
    }
    const elapsedSeconds = Math.max(
      1,
      Math.round((bestEndMs - persisted.startedEpochMs) / 1000)
    );
    await Promise.all([
      store.removePersistedSession(persisted.gameId),
      store.recordPlaySession(persisted.gameId, elapsedSeconds)
    ]);
    invalidateDirStatsCache();
  }

  if (activeSessions.size > 0) {
    ensureLivenessPoller();
    emitSessions();
  }

  void pruneOldSessionLogs(activeLogPaths);
}

export async function launchGame(gameId: string): Promise<RunningSession> {
  if (activeSessions.has(gameId)) {
    throw new Error('This title is already running.');
  }

  const game = await store.getGameById(gameId);
  if (!game) {
    throw new Error(`Game not found: ${gameId}`);
  }

  const settings = await store.getSettings();
  const build = await resolveXclBuildForGame(game);

  try {
    await fs.access(build.executablePath);
  } catch {
    throw new Error(`XCL executable not found at: ${build.executablePath}`);
  }

  const autoResetThresholdGb =
    game.autoResetNvidiaDxCacheGb ?? settings.autoResetNvidiaDxCacheGb;
  if (autoResetThresholdGb !== null && autoResetThresholdGb > 0) {
    const resetSummary = await maybeAutoResetNvidiaDxCache(autoResetThresholdGb);
    if (resetSummary?.triggered) {
      const prevGb = (resetSummary.previousBytes / (1024 * 1024 * 1024)).toFixed(2);
      const freedGb = (resetSummary.freedBytes / (1024 * 1024 * 1024)).toFixed(2);
      const skipNote =
        resetSummary.skippedFiles > 0 ? ` (${resetSummary.skippedFiles} locked/skipped)` : '';
      emitLog(
        gameId,
        'system',
        `NVIDIA XCL DXCache reached ${prevGb} GB across ${resetSummary.previousFiles} files (auto-reset threshold: ${autoResetThresholdGb} GB) — removed ${resetSummary.deletedFiles} files, freed ${freedGb} GB${skipNote}.`
      );
    }
  }

  const cliArgs: string[] = ['run', game.installDir];
  const extraGameArgs = tokenizeArgs(game.launchArgs);
  if (extraGameArgs.length > 0) {
    cliArgs.push('--', ...extraGameArgs);
  }

  const mergedEnv = buildXclRuntimeEnv(settings, game.envOverrides, game.unsetEnvKeys);
  const logsDir = getSessionLogsDir();
  await fs.mkdir(logsDir, { recursive: true });
  const logFilePath = path.join(
    logsDir,
    `${sanitizeTitleKey(game.titleKey)}-${Date.now()}.log`
  );

  emitLog(
    gameId,
    'system',
    `Launching "${game.displayName}" (detached) via ${build.executablePath} ${cliArgs.join(' ')}`
  );

  const logFd = fsSync.openSync(logFilePath, 'a');
  let proc: ChildProcess;
  try {
    proc = spawn(build.executablePath, cliArgs, {
      cwd: game.installDir,
      env: mergedEnv,
      detached: true,
      stdio: ['ignore', logFd, logFd],
      windowsHide: false
    });
  } finally {
    fsSync.closeSync(logFd);
  }

  if (!proc.pid) {
    throw new Error('Failed to spawn XCL process (no PID assigned).');
  }

  proc.unref();

  const startedEpochMs = Date.now();
  const startedAt = new Date(startedEpochMs).toISOString();

  const session: RunningSession = {
    gameId,
    titleKey: game.titleKey,
    displayName: game.displayName,
    pid: proc.pid,
    startedAt,
    xclExecutablePath: build.executablePath,
    status: 'running',
    reattached: false
  };

  const persisted: PersistedSession = {
    gameId,
    titleKey: game.titleKey,
    displayName: game.displayName,
    pid: proc.pid,
    processCreationDate: null,
    startedAt,
    startedEpochMs,
    lastSeenAliveAt: startedEpochMs,
    xclExecutablePath: build.executablePath,
    logFilePath
  };

  const tailer = new FileLogTailer(logFilePath, (line) => {
    emitLog(gameId, 'stdout', line);
  });
  tailer.start();

  const activeEntry: ActiveProcess = {
    session,
    persisted,
    proc,
    tailer,
    lastCheckpointMs: startedEpochMs
  };

  activeSessions.set(gameId, activeEntry);
  await store.upsertPersistedSession({ ...persisted });
  ensureLivenessPoller();
  emitSessions();

  // Capture Windows process creation timestamp asynchronously for PID-reuse safety
  if (process.platform === 'win32') {
    const pid = proc.pid;
    void queryWindowsProcessIdentity(pid).then((identity) => {
      const current = activeSessions.get(gameId);
      if (current && current.session.pid === pid && identity?.creationDate) {
        current.persisted.processCreationDate = identity.creationDate;
        void store.upsertPersistedSession({ ...current.persisted });
      }
    });
  }

  proc.on('error', (err) => {
    emitLog(gameId, 'stderr', `Process error: ${err.message}`);
  });

  proc.on('exit', (code, signal) => {
    void finalizeSession(gameId, code, signal);
  });

  return session;
}

export async function stopGame(gameId: string): Promise<void> {
  const active = activeSessions.get(gameId);
  if (!active) return;

  const pid = active.session.pid;
  active.session.status = 'stopping';
  emitSessions();
  emitLog(gameId, 'system', `Sending graceful stop to PID ${pid}...`);

  if (process.platform === 'win32') {
    // Verify PID still belongs to XCL before terminating (guards against Windows PID reuse)
    const identity = await queryWindowsProcessIdentity(pid);
    if (!identity) {
      await finalizeSession(gameId, null, null);
      return;
    }
    if (!matchesExpectedProcess(active.persisted, identity)) {
      emitLog(
        gameId,
        'system',
        `PID ${pid} is no longer ${path.basename(active.persisted.xclExecutablePath)}; clearing stale session.`
      );
      await finalizeSession(gameId, null, null);
      return;
    }

    // Try graceful tree shutdown first, then force-kill after 3s if still running
    spawn('taskkill', ['/pid', String(pid), '/T'], { windowsHide: true });
    const forceTimer = setTimeout(() => {
      const stillTracked = activeSessions.get(gameId);
      if (stillTracked && stillTracked.session.pid === pid && isPidAlive(pid)) {
        emitLog(gameId, 'system', `Process PID ${pid} did not exit gracefully; forcing stop...`);
        spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true });
      }
    }, 3_000);
    forceTimer.unref?.();
  } else {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        await finalizeSession(gameId, null, null);
        return;
      }
    }
    const forceTimer = setTimeout(() => {
      if (activeSessions.has(gameId) && isPidAlive(pid)) {
        try {
          process.kill(-pid, 'SIGKILL');
        } catch {
          try {
            process.kill(pid, 'SIGKILL');
          } catch {
            // Already gone.
          }
        }
      }
    }, 3_000);
    forceTimer.unref?.();
  }
}

/**
 * Called when Nightsecond is quitting. Stops watchers & updates checkpoints
 * WITHOUT terminating any running detached game processes.
 */
export function shutdownRunnerForAppExit(): void {
  if (livenessTimer) {
    clearInterval(livenessTimer);
    livenessTimer = null;
  }
  const now = Date.now();
  for (const entry of activeSessions.values()) {
    entry.tailer.stopImmediate();
    entry.persisted.lastSeenAliveAt = now;
    void store.upsertPersistedSession({ ...entry.persisted });
  }
}
