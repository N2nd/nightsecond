import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { BrowserWindow } from 'electron';
import { IPC_EVENTS } from '@shared/ipc-channels';
import {
  DEFAULT_XCL_REPO_URL,
  type CliCommandResult,
  type XclBuild,
  type XclRepoActionResult,
  type XclRepoBranchList,
  type XclRepoCheckoutInput,
  type XclRepoCloneInput,
  type XclRepoCommitSummary,
  type XclRepoProgressEvent,
  type XclRepoStatus,
  type XclRepoUpdateInput
} from '@shared/types';
import { store } from './store';

const COMMIT_FORMAT = '%H%x1f%h%x1f%s%x1f%cI%x1f%an';
const lastRemoteCheckByDir = new Map<string, string>();
let activeOperation: XclRepoProgressEvent['op'] | null = null;

function normalizeDirKey(dir: string): string {
  const resolved = path.resolve(dir);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function getBuiltExecutablePath(repoDir: string): string {
  return path.join(
    path.resolve(repoDir),
    'target',
    'release',
    process.platform === 'win32' ? 'xcl.exe' : 'xcl'
  );
}

function sanitizeRepoUrl(raw?: string): string {
  const candidate = (raw?.trim() || DEFAULT_XCL_REPO_URL).trim();
  if (candidate.length === 0 || candidate.length > 300) {
    throw new Error('Invalid repository URL.');
  }
  if (candidate.startsWith('-') || /\s/.test(candidate)) {
    throw new Error('Invalid repository URL.');
  }
  const allowed =
    candidate.startsWith('https://') ||
    candidate.startsWith('http://') ||
    candidate.startsWith('ssh://') ||
    candidate.startsWith('git@');
  if (!allowed) {
    throw new Error('Repository URL must start with https://, http://, ssh://, or git@.');
  }
  return candidate;
}

function sanitizeBranchName(raw: string): string {
  const branch = raw.trim();
  if (
    branch.length === 0 ||
    branch.length > 200 ||
    branch.startsWith('-') ||
    branch.startsWith('/') ||
    branch.endsWith('/') ||
    branch.endsWith('.lock') ||
    branch.includes('..') ||
    branch.includes('@{') ||
    !/^[A-Za-z0-9._/@-]+$/.test(branch)
  ) {
    throw new Error(`Invalid git branch name: "${raw}"`);
  }
  return branch;
}

function broadcastRepoProgress(evt: XclRepoProgressEvent): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(IPC_EVENTS.XCL_REPO_PROGRESS, evt);
    }
  }
}

function execCommand(
  cmd: string,
  args: string[],
  cwd?: string,
  timeoutMs = 60_000
): Promise<CliCommandResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    const command = `${cmd} ${args.join(' ')}`;
    let stdout = '';
    let stderr = '';
    let settled = false;

    const proc = spawn(cmd, args, {
      cwd,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
    });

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

function parseRepoProgressLine(
  line: string,
  op: XclRepoProgressEvent['op']
): { percent: number | null; phase?: string } {
  const gitPhases: Array<[RegExp, string]> = [
    [/Counting objects:\s*(\d{1,3})%/i, 'Counting objects'],
    [/Compressing objects:\s*(\d{1,3})%/i, 'Compressing objects'],
    [/Receiving objects:\s*(\d{1,3})%/i, 'Downloading objects'],
    [/Resolving deltas:\s*(\d{1,3})%/i, 'Resolving deltas'],
    [/Updating files:\s*(\d{1,3})%/i, 'Extracting files'],
    [/Filtering content:\s*(\d{1,3})%/i, 'Filtering content']
  ];
  for (const [regex, phase] of gitPhases) {
    const match = regex.exec(line);
    if (match?.[1]) {
      return { percent: Math.min(100, Math.max(0, Number.parseInt(match[1], 10))), phase };
    }
  }

  const cargoBar = /Building\s+\[[^\]]*\]\s+(\d+)\/(\d+)/i.exec(line);
  if (cargoBar?.[1] && cargoBar[2]) {
    const done = Number.parseInt(cargoBar[1], 10);
    const total = Number.parseInt(cargoBar[2], 10);
    if (total > 0) {
      return {
        percent: Math.min(100, Math.max(0, Math.round((done / total) * 100))),
        phase: `Compiling (${done}/${total})`
      };
    }
  }

  const compilingCrate = /^\s*Compiling\s+(\S+)/.exec(line);
  if (compilingCrate?.[1]) {
    return { percent: null, phase: `Compiling ${compilingCrate[1]}` };
  }

  if (/^\s*Finished\b/.test(line)) {
    return { percent: 100, phase: 'Build finished' };
  }

  if (/^\s*Updating\s+crates\.io/i.test(line) || /^\s*Downloading\s+crates/i.test(line)) {
    return { percent: null, phase: 'Downloading Rust crates' };
  }

  if (op === 'clone') return { percent: null, phase: 'Cloning repository' };
  if (op === 'update') return { percent: null, phase: 'Updating repository' };
  if (op === 'checkout') return { percent: null, phase: 'Switching branch' };
  if (op === 'build') return { percent: null, phase: 'Building xcl.exe' };
  return { percent: null };
}

function execStreamed(
  cmd: string,
  args: string[],
  op: XclRepoProgressEvent['op'],
  cwd?: string
): Promise<CliCommandResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    const command = `${cmd} ${args.join(' ')}`;
    let stdout = '';
    let stderr = '';

    const proc = spawn(cmd, args, {
      cwd,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
    });

    const forward = (chunk: string, isErr: boolean): void => {
      if (isErr) stderr += chunk;
      else stdout += chunk;
      for (const rawLine of chunk.split(/\r\n|\n|\r/)) {
        const line = rawLine.trim();
        if (line.length > 0) {
          const parsed = parseRepoProgressLine(line, op);
          broadcastRepoProgress({
            op,
            stage: 'running',
            line,
            percent: parsed.percent,
            phase: parsed.phase
          });
        }
      }
    };

    proc.stdout?.setEncoding('utf-8');
    proc.stderr?.setEncoding('utf-8');
    proc.stdout?.on('data', (c: string) => forward(c, false));
    proc.stderr?.on('data', (c: string) => forward(c, true));

    proc.on('error', (err) => {
      broadcastRepoProgress({ op, stage: 'error', line: `Failed to run ${cmd}: ${err.message}` });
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

function parseCommitLine(line: string): XclRepoCommitSummary | null {
  const parts = line.split('\x1f');
  if (parts.length < 5) return null;
  const [hash, shortHash, subject, date, author] = parts;
  if (!hash || !shortHash) return null;
  return {
    hash: hash.trim(),
    shortHash: shortHash.trim(),
    subject: (subject ?? '').trim(),
    date: (date ?? '').trim(),
    author: (author ?? '').trim()
  };
}

function sortBranches(branches: string[], defaultBranch: string): string[] {
  const unique = Array.from(new Set(branches.filter((b) => b.length > 0)));
  unique.sort((a, b) => {
    if (a === defaultBranch) return -1;
    if (b === defaultBranch) return 1;
    return a.localeCompare(b);
  });
  return unique;
}

async function checkToolAvailable(cmd: string): Promise<boolean> {
  const res = await execCommand(cmd, ['--version'], undefined, 8_000);
  return res.ok;
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function ensureRepoBuildRegistered(repoDir: string, branch: string | null): Promise<void> {
  const exePath = getBuiltExecutablePath(repoDir);
  if (!(await pathExists(exePath))) return;

  const settings = await store.getSettings();
  const exeKey = normalizeDirKey(exePath);
  const dirKey = normalizeDirKey(repoDir);

  const existing = settings.xclBuilds.find(
    (b) =>
      normalizeDirKey(b.executablePath) === exeKey ||
      (b.sourceDir ? normalizeDirKey(b.sourceDir) === dirKey : false)
  );

  if (existing) {
    if (
      normalizeDirKey(existing.executablePath) !== exeKey ||
      !existing.sourceDir ||
      normalizeDirKey(existing.sourceDir) !== dirKey
    ) {
      await store.updateSettings({
        xclBuilds: settings.xclBuilds.map((b) =>
          b.id === existing.id ? { ...b, executablePath: exePath, sourceDir: path.resolve(repoDir) } : b
        )
      });
    }
    return;
  }

  const nextBuild: XclBuild = {
    id: crypto.randomUUID(),
    name: branch ? `XCL (${branch})` : 'XCL (GitHub)',
    executablePath: exePath,
    sourceDir: path.resolve(repoDir),
    isDefault: settings.xclBuilds.length === 0
  };
  await store.updateSettings({
    xclBuilds: [...settings.xclBuilds, nextBuild]
  });
}

export async function listXclRemoteBranches(rawRepoUrl?: string): Promise<XclRepoBranchList> {
  const settings = await store.getSettings();
  const repoUrl = sanitizeRepoUrl(rawRepoUrl ?? settings.xclRepoUrl);

  const res = await execCommand(
    'git',
    ['ls-remote', '--symref', '--', repoUrl, 'HEAD', 'refs/heads/*'],
    undefined,
    25_000
  );

  if (!res.ok) {
    throw new Error(res.stderr.trim() || `Failed to query branches from ${repoUrl}`);
  }

  let defaultBranch = '';
  const branches: string[] = [];

  for (const rawLine of res.stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('ref:')) {
      const match = /^ref:\s+refs\/heads\/(\S+)\s+HEAD$/.exec(line);
      if (match?.[1]) defaultBranch = match[1];
      continue;
    }
    const parts = line.split(/\s+/);
    const ref = parts[1];
    if (ref && ref.startsWith('refs/heads/')) {
      branches.push(ref.slice('refs/heads/'.length));
    }
  }

  const resolvedDefault =
    defaultBranch ||
    (branches.includes('main')
      ? 'main'
      : branches.includes('master')
        ? 'master'
        : branches[0] ?? 'main');

  return {
    repoUrl,
    defaultBranch: resolvedDefault,
    branches: sortBranches(branches, resolvedDefault)
  };
}

export async function getXclRepoStatus(fetchRemote = false): Promise<XclRepoStatus> {
  const settings = await store.getSettings();
  const repoUrl = sanitizeRepoUrl(settings.xclRepoUrl);
  const repoDir = settings.xclRepoDir?.trim() ? path.resolve(settings.xclRepoDir.trim()) : null;

  const [gitAvailable, cargoAvailable] = await Promise.all([
    checkToolAvailable('git'),
    checkToolAvailable('cargo')
  ]);

  const baseStatus: XclRepoStatus = {
    repoDir,
    repoUrl,
    gitAvailable,
    cargoAvailable,
    existsOnDisk: false,
    isGitRepo: false,
    isNonEmptyNonRepo: false,
    currentBranch: null,
    defaultBranch: settings.xclRepoBranch || 'main',
    remoteBranches: [],
    localCommit: null,
    remoteCommit: null,
    behindCount: 0,
    aheadCount: 0,
    incomingCommits: [],
    hasUncommittedChanges: false,
    builtExecutablePath: repoDir ? getBuiltExecutablePath(repoDir) : null,
    builtExecutableExists: false,
    registeredBuildId: null,
    checkedRemoteAt: repoDir ? (lastRemoteCheckByDir.get(normalizeDirKey(repoDir)) ?? null) : null
  };

  if (!repoDir || !gitAvailable) {
    if (fetchRemote && gitAvailable) {
      try {
        const listed = await listXclRemoteBranches(repoUrl);
        baseStatus.defaultBranch = listed.defaultBranch;
        baseStatus.remoteBranches = listed.branches;
      } catch (err) {
        baseStatus.error = (err as Error).message;
      }
    }
    return baseStatus;
  }

  const exists = await pathExists(repoDir);
  baseStatus.existsOnDisk = exists;

  if (!exists) {
    if (fetchRemote) {
      try {
        const listed = await listXclRemoteBranches(repoUrl);
        baseStatus.defaultBranch = listed.defaultBranch;
        baseStatus.remoteBranches = listed.branches;
      } catch (err) {
        baseStatus.error = (err as Error).message;
      }
    }
    return baseStatus;
  }

  const hasGitEntry = await pathExists(path.join(repoDir, '.git'));
  if (!hasGitEntry) {
    const entries = await fs.readdir(repoDir).catch(() => []);
    baseStatus.isNonEmptyNonRepo = entries.length > 0;
    if (fetchRemote) {
      try {
        const listed = await listXclRemoteBranches(repoUrl);
        baseStatus.defaultBranch = listed.defaultBranch;
        baseStatus.remoteBranches = listed.branches;
      } catch (err) {
        baseStatus.error = (err as Error).message;
      }
    }
    return baseStatus;
  }

  const verifyRepo = await execCommand('git', ['rev-parse', '--is-inside-work-tree'], repoDir);
  if (!verifyRepo.ok || verifyRepo.stdout.trim() !== 'true') {
    const entries = await fs.readdir(repoDir).catch(() => []);
    baseStatus.isNonEmptyNonRepo = entries.length > 0;
    return baseStatus;
  }

  baseStatus.isGitRepo = true;

  if (fetchRemote) {
    broadcastRepoProgress({ op: 'fetch', stage: 'running', line: 'Fetching updates from origin...' });
    const fetchRes = await execCommand('git', ['fetch', '--prune', 'origin'], repoDir, 60_000);
    if (fetchRes.ok) {
      const checkedAt = new Date().toISOString();
      lastRemoteCheckByDir.set(normalizeDirKey(repoDir), checkedAt);
      baseStatus.checkedRemoteAt = checkedAt;
      broadcastRepoProgress({ op: 'fetch', stage: 'done', line: 'Fetched latest remote refs.' });
    } else {
      baseStatus.error = fetchRes.stderr.trim() || 'git fetch origin failed.';
      broadcastRepoProgress({
        op: 'fetch',
        stage: 'error',
        line: baseStatus.error
      });
    }
  }

  const [branchRes, localLogRes, porcelainRes, remoteRefsRes, symrefRes, exeExists] =
    await Promise.all([
      execCommand('git', ['rev-parse', '--abbrev-ref', 'HEAD'], repoDir),
      execCommand('git', ['log', '-1', `--format=${COMMIT_FORMAT}`], repoDir),
      execCommand('git', ['status', '--porcelain'], repoDir),
      execCommand(
        'git',
        ['for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin'],
        repoDir
      ),
      execCommand('git', ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], repoDir),
      baseStatus.builtExecutablePath ? pathExists(baseStatus.builtExecutablePath) : Promise.resolve(false)
    ]);

  const currentBranchRaw = branchRes.ok ? branchRes.stdout.trim() : '';
  const currentBranch =
    currentBranchRaw && currentBranchRaw !== 'HEAD' ? currentBranchRaw : null;
  baseStatus.currentBranch = currentBranch;
  baseStatus.localCommit = localLogRes.ok ? parseCommitLine(localLogRes.stdout.trim()) : null;
  baseStatus.hasUncommittedChanges = porcelainRes.ok && porcelainRes.stdout.trim().length > 0;
  baseStatus.builtExecutableExists = exeExists;

  if (baseStatus.builtExecutablePath) {
    const exeKey = normalizeDirKey(baseStatus.builtExecutablePath);
    const dirKey = normalizeDirKey(repoDir);
    const matched = settings.xclBuilds.find(
      (b) =>
        normalizeDirKey(b.executablePath) === exeKey ||
        (b.sourceDir ? normalizeDirKey(b.sourceDir) === dirKey : false)
    );
    baseStatus.registeredBuildId = matched?.id ?? null;
  }

  const originHead = symrefRes.ok ? symrefRes.stdout.trim().replace(/^origin\//, '') : '';
  const rawRemoteBranches = remoteRefsRes.ok
    ? remoteRefsRes.stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith('origin/') && l !== 'origin/HEAD')
        .map((l) => l.slice('origin/'.length))
    : [];

  const resolvedDefault =
    originHead ||
    (rawRemoteBranches.includes('main')
      ? 'main'
      : rawRemoteBranches.includes('master')
        ? 'master'
        : currentBranch ?? rawRemoteBranches[0] ?? 'main');
  baseStatus.defaultBranch = resolvedDefault;
  baseStatus.remoteBranches = sortBranches(
    currentBranch ? [...rawRemoteBranches, currentBranch] : rawRemoteBranches,
    resolvedDefault
  );

  if (currentBranch) {
    const remoteRef = `origin/${currentBranch}`;
    const hasRemoteRef = (await execCommand('git', ['rev-parse', '--verify', '--quiet', remoteRef], repoDir)).ok;
    if (hasRemoteRef) {
      const [countsRes, remoteLogRes] = await Promise.all([
        execCommand('git', ['rev-list', '--left-right', '--count', `HEAD...${remoteRef}`], repoDir),
        execCommand('git', ['log', '-1', `--format=${COMMIT_FORMAT}`, remoteRef], repoDir)
      ]);

      baseStatus.remoteCommit = remoteLogRes.ok
        ? parseCommitLine(remoteLogRes.stdout.trim())
        : null;

      if (countsRes.ok) {
        const [aheadStr, behindStr] = countsRes.stdout.trim().split(/\s+/);
        baseStatus.aheadCount = Number.parseInt(aheadStr ?? '0', 10) || 0;
        baseStatus.behindCount = Number.parseInt(behindStr ?? '0', 10) || 0;
      }

      if (baseStatus.behindCount > 0) {
        const incomingRes = await execCommand(
          'git',
          ['log', '-n', '15', `--format=${COMMIT_FORMAT}`, `HEAD..${remoteRef}`],
          repoDir
        );
        if (incomingRes.ok) {
          baseStatus.incomingCommits = incomingRes.stdout
            .split(/\r?\n/)
            .map((l) => parseCommitLine(l.trim()))
            .filter((c): c is XclRepoCommitSummary => c !== null);
        }
      }
    }
  }

  return baseStatus;
}

async function runCargoBuildInRepo(
  repoDir: string,
  op: XclRepoProgressEvent['op'],
  branch: string | null
): Promise<CliCommandResult> {
  broadcastRepoProgress({
    op,
    stage: 'running',
    line: 'Running cargo build --release --workspace...'
  });
  const buildRes = await execStreamed(
    'cargo',
    ['build', '--release', '--workspace'],
    op,
    repoDir
  );
  if (buildRes.ok) {
    await ensureRepoBuildRegistered(repoDir, branch);
    broadcastRepoProgress({
      op,
      stage: 'done',
      line: `Built xcl.exe in ${(buildRes.durationMs / 1000).toFixed(1)}s.`
    });
  } else {
    broadcastRepoProgress({
      op,
      stage: 'error',
      line: `Cargo build failed (exit code ${buildRes.exitCode ?? 'unknown'}).`
    });
  }
  return buildRes;
}

export async function cloneXclRepo(input: XclRepoCloneInput): Promise<XclRepoActionResult> {
  if (activeOperation) {
    throw new Error(`Another repository operation (${activeOperation}) is already running.`);
  }

  const settings = await store.getSettings();
  const repoUrl = sanitizeRepoUrl(input.repoUrl ?? settings.xclRepoUrl);
  const branch = sanitizeBranchName(input.branch);
  const targetDir = path.resolve(input.targetDir.trim());

  if (await pathExists(path.join(targetDir, '.git'))) {
    throw new Error('This folder is already a git repository. Use Update or Switch Branch instead.');
  }
  if (await pathExists(targetDir)) {
    const entries = await fs.readdir(targetDir).catch(() => []);
    if (entries.length > 0) {
      throw new Error(
        'The selected folder is not empty. Choose an empty folder or append a new subfolder name (e.g. \\xcl).'
      );
    }
  }

  activeOperation = 'clone';
  try {
    await fs.mkdir(path.dirname(targetDir), { recursive: true });
    broadcastRepoProgress({
      op: 'clone',
      stage: 'running',
      line: `Cloning ${repoUrl} (branch: ${branch}) into ${targetDir}...`
    });

    const cloneRes = await execStreamed(
      'git',
      ['clone', '--progress', '--branch', branch, '--', repoUrl, targetDir],
      'clone'
    );

    if (!cloneRes.ok) {
      broadcastRepoProgress({
        op: 'clone',
        stage: 'error',
        line: cloneRes.stderr.trim() || 'git clone failed.'
      });
      const status = await getXclRepoStatus(false);
      return { result: cloneRes, status };
    }

    lastRemoteCheckByDir.set(normalizeDirKey(targetDir), new Date().toISOString());
    await store.updateSettings({
      xclRepoDir: targetDir,
      xclRepoUrl: repoUrl,
      xclRepoBranch: branch
    });

    let finalResult = cloneRes;
    if (input.buildAfterClone) {
      finalResult = await runCargoBuildInRepo(targetDir, 'clone', branch);
    } else {
      broadcastRepoProgress({
        op: 'clone',
        stage: 'done',
        line: `Cloned branch "${branch}" successfully.`
      });
    }

    const status = await getXclRepoStatus(false);
    return { result: finalResult, status };
  } finally {
    activeOperation = null;
  }
}

export async function updateXclRepo(input: XclRepoUpdateInput): Promise<XclRepoActionResult> {
  if (activeOperation) {
    throw new Error(`Another repository operation (${activeOperation}) is already running.`);
  }

  const settings = await store.getSettings();
  const repoDir = settings.xclRepoDir?.trim() ? path.resolve(settings.xclRepoDir.trim()) : null;
  if (!repoDir || !(await pathExists(path.join(repoDir, '.git')))) {
    throw new Error('No XCL git repository configured. Set or clone a repository first.');
  }

  activeOperation = 'update';
  try {
    const preStatus = await getXclRepoStatus(false);
    if (!preStatus.currentBranch) {
      throw new Error('Repository is in a detached HEAD state. Switch to a branch first.');
    }
    if (preStatus.hasUncommittedChanges) {
      throw new Error(
        'Repository has uncommitted local changes. Commit, stash, or revert them before updating.'
      );
    }

    broadcastRepoProgress({
      op: 'update',
      stage: 'running',
      line: `Fetching and pulling latest commits for branch "${preStatus.currentBranch}"...`
    });

    const fetchRes = await execStreamed('git', ['fetch', '--prune', 'origin'], 'update', repoDir);
    if (!fetchRes.ok) {
      broadcastRepoProgress({ op: 'update', stage: 'error', line: 'git fetch failed.' });
      return { result: fetchRes, status: await getXclRepoStatus(false) };
    }

    const pullRes = await execStreamed(
      'git',
      ['pull', '--ff-only', 'origin', preStatus.currentBranch],
      'update',
      repoDir
    );
    lastRemoteCheckByDir.set(normalizeDirKey(repoDir), new Date().toISOString());

    if (!pullRes.ok) {
      broadcastRepoProgress({
        op: 'update',
        stage: 'error',
        line: 'Fast-forward pull failed (local branch may have diverged from origin).'
      });
      return { result: pullRes, status: await getXclRepoStatus(false) };
    }

    let finalResult = pullRes;
    if (input.buildAfterUpdate) {
      finalResult = await runCargoBuildInRepo(repoDir, 'update', preStatus.currentBranch);
    } else {
      broadcastRepoProgress({
        op: 'update',
        stage: 'done',
        line: `Updated branch "${preStatus.currentBranch}" cleanly.`
      });
    }

    const status = await getXclRepoStatus(false);
    return { result: finalResult, status };
  } finally {
    activeOperation = null;
  }
}

export async function checkoutXclRepoBranch(
  input: XclRepoCheckoutInput
): Promise<XclRepoActionResult> {
  if (activeOperation) {
    throw new Error(`Another repository operation (${activeOperation}) is already running.`);
  }

  const settings = await store.getSettings();
  const repoDir = settings.xclRepoDir?.trim() ? path.resolve(settings.xclRepoDir.trim()) : null;
  if (!repoDir || !(await pathExists(path.join(repoDir, '.git')))) {
    throw new Error('No XCL git repository configured.');
  }

  const branch = sanitizeBranchName(input.branch);

  activeOperation = 'checkout';
  try {
    const preStatus = await getXclRepoStatus(false);
    if (preStatus.hasUncommittedChanges) {
      throw new Error(
        'Repository has uncommitted local changes. Commit, stash, or revert them before switching branches.'
      );
    }

    broadcastRepoProgress({
      op: 'checkout',
      stage: 'running',
      line: `Fetching branch "${branch}" from origin...`
    });
    await execStreamed('git', ['fetch', '--prune', 'origin', branch], 'checkout', repoDir);

    const localExists = (
      await execCommand('git', ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], repoDir)
    ).ok;

    const checkoutArgs = localExists
      ? ['checkout', branch]
      : ['checkout', '-b', branch, '--track', `origin/${branch}`];

    const checkoutRes = await execStreamed('git', checkoutArgs, 'checkout', repoDir);
    if (!checkoutRes.ok) {
      broadcastRepoProgress({
        op: 'checkout',
        stage: 'error',
        line: `Failed to switch to branch "${branch}".`
      });
      return { result: checkoutRes, status: await getXclRepoStatus(false) };
    }

    if (localExists) {
      // Fast-forward local branch if origin/<branch> exists and is ahead
      await execStreamed('git', ['merge', '--ff-only', `origin/${branch}`], 'checkout', repoDir);
    }

    lastRemoteCheckByDir.set(normalizeDirKey(repoDir), new Date().toISOString());
    await store.updateSettings({ xclRepoBranch: branch });

    let finalResult = checkoutRes;
    if (input.buildAfterCheckout) {
      finalResult = await runCargoBuildInRepo(repoDir, 'checkout', branch);
    } else {
      broadcastRepoProgress({
        op: 'checkout',
        stage: 'done',
        line: `Switched to branch "${branch}".`
      });
    }

    const status = await getXclRepoStatus(false);
    return { result: finalResult, status };
  } finally {
    activeOperation = null;
  }
}

export async function buildXclRepo(): Promise<XclRepoActionResult> {
  if (activeOperation) {
    throw new Error(`Another repository operation (${activeOperation}) is already running.`);
  }

  const settings = await store.getSettings();
  const repoDir = settings.xclRepoDir?.trim() ? path.resolve(settings.xclRepoDir.trim()) : null;
  if (!repoDir || !(await pathExists(repoDir))) {
    throw new Error('No XCL repository directory configured.');
  }

  activeOperation = 'build';
  try {
    const preStatus = await getXclRepoStatus(false);
    const buildRes = await runCargoBuildInRepo(repoDir, 'build', preStatus.currentBranch);
    const status = await getXclRepoStatus(false);
    return { result: buildRes, status };
  } finally {
    activeOperation = null;
  }
}
