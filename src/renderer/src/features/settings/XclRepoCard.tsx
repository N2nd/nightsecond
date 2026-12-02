import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  GitBranch,
  Hammer,
  Link2,
  RefreshCw
} from 'lucide-react';
import { DEFAULT_XCL_REPO_URL, type XclBuild, type XclRepoStatus } from '@shared/types';
import { Alert, AlertDescription, AlertTitle } from '@renderer/components/ui/alert';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card';
import { Field, FieldGroup, FieldLabel } from '@renderer/components/ui/field';
import { Input } from '@renderer/components/ui/input';
import { Progress } from '@renderer/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select';
import { Spinner } from '@renderer/components/ui/spinner';
import { Switch } from '@renderer/components/ui/switch';
import { formatRelativeDate } from '@renderer/lib/format';
import { useLauncherStore } from '@renderer/stores/useLauncherStore';

export function XclRepoCard(): ReactNode {
  const settings = useLauncherStore((s) => s.settings);
  const repoLogs = useLauncherStore((s) => s.repoLogs);
  const repoProgress = useLauncherStore((s) => s.repoProgress);
  const updateSettings = useLauncherStore((s) => s.updateSettings);
  const refreshSettings = useLauncherStore((s) => s.refreshSettings);
  const clearRepoLogs = useLauncherStore((s) => s.clearRepoLogs);
  const notify = useLauncherStore((s) => s.notify);

  const isAdvanced = settings.uiMode === 'advanced';

  const [repoDirDraft, setRepoDirDraft] = useState(settings.xclRepoDir ?? '');
  const [repoUrlDraft, setRepoUrlDraft] = useState(settings.xclRepoUrl || DEFAULT_XCL_REPO_URL);
  const [status, setStatus] = useState<XclRepoStatus | null>(null);
  const [remoteBranches, setRemoteBranches] = useState<string[]>([]);
  const [selectedBranch, setSelectedBranch] = useState(settings.xclRepoBranch || 'main');
  const [buildAfterOp, setBuildAfterOp] = useState(true);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [loadingBranches, setLoadingBranches] = useState(false);
  const [activeOp, setActiveOp] = useState<
    null | 'check' | 'clone' | 'update-build' | 'update-pull' | 'checkout' | 'build'
  >(null);

  const logEndRef = useRef<HTMLPreElement | null>(null);

  useEffect(() => {
    setRepoDirDraft(settings.xclRepoDir ?? '');
    setRepoUrlDraft(settings.xclRepoUrl || DEFAULT_XCL_REPO_URL);
  }, [settings.xclRepoDir, settings.xclRepoUrl]);

  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollTop = logEndRef.current.scrollHeight;
    }
  }, [repoLogs]);

  const loadRemoteBranches = useCallback(
    async (urlOverride?: string): Promise<void> => {
      setLoadingBranches(true);
      try {
        const res = await window.nightsecond.xclRepo.listBranches(urlOverride);
        setRemoteBranches(res.branches);
        setSelectedBranch((prev) => {
          if (res.branches.includes(prev)) return prev;
          return res.defaultBranch || res.branches[0] || 'main';
        });
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setLoadingBranches(false);
      }
    },
    [notify]
  );

  const loadStatus = useCallback(
    async (fetchRemote = false): Promise<XclRepoStatus | null> => {
      setLoadingStatus(true);
      if (fetchRemote) setActiveOp('check');
      try {
        const next = await window.nightsecond.xclRepo.getStatus(fetchRemote);
        setStatus(next);
        if (next.remoteBranches.length > 0) {
          setRemoteBranches(next.remoteBranches);
        }
        if (next.currentBranch) {
          setSelectedBranch(next.currentBranch);
        } else if (next.defaultBranch) {
          setSelectedBranch((prev) =>
            next.remoteBranches.length > 0 && !next.remoteBranches.includes(prev)
              ? next.defaultBranch
              : prev
          );
        }
        if (fetchRemote) {
          if (next.error) {
            notify('error', next.error);
          } else if (next.isGitRepo) {
            notify(
              next.behindCount > 0 ? 'info' : 'success',
              next.behindCount > 0
                ? `${next.behindCount} new commit${next.behindCount === 1 ? '' : 's'} available on GitHub.`
                : `Branch "${next.currentBranch ?? next.defaultBranch}" is up to date.`
            );
          }
        }
        return next;
      } catch (err) {
        notify('error', (err as Error).message);
        return null;
      } finally {
        setLoadingStatus(false);
        if (fetchRemote) setActiveOp(null);
      }
    },
    [notify]
  );

  useEffect(() => {
    void loadStatus(false).then((st) => {
      if (st && st.gitAvailable && !st.isGitRepo && st.remoteBranches.length === 0) {
        void loadRemoteBranches(st.repoUrl);
      }
    });
  }, [settings.xclRepoDir, settings.xclRepoUrl, loadStatus, loadRemoteBranches]);

  const applyRepoDir = async (dir: string): Promise<void> => {
    const trimmed = dir.trim();
    setRepoDirDraft(trimmed);
    await updateSettings({ xclRepoDir: trimmed || null });
  };

  const handleBrowseRepoDir = async (): Promise<void> => {
    const picked = await window.nightsecond.system.pickDirectory(
      'Select XCL GitHub Repository Folder'
    );
    if (!picked) return;
    await applyRepoDir(picked);
  };

  const handleUseSubfolder = async (): Promise<void> => {
    const base = repoDirDraft.trim().replace(/[\\/]+$/, '');
    if (!base) return;
    const sep = base.includes('\\') ? '\\' : '/';
    await applyRepoDir(`${base}${sep}xcl`);
  };

  const handleSaveRepoUrl = async (): Promise<void> => {
    const nextUrl = repoUrlDraft.trim() || DEFAULT_XCL_REPO_URL;
    await updateSettings({ xclRepoUrl: nextUrl });
    await loadRemoteBranches(nextUrl);
    notify('success', 'Updated XCL repository URL.');
  };

  const handleClone = async (): Promise<void> => {
    const targetDir = repoDirDraft.trim();
    if (!targetDir) {
      notify('error', 'Choose a destination folder first.');
      return;
    }
    setActiveOp('clone');
    clearRepoLogs();
    try {
      const shouldBuild = buildAfterOp && Boolean(status?.cargoAvailable);
      const res = await window.nightsecond.xclRepo.clone({
        targetDir,
        branch: selectedBranch || 'main',
        repoUrl: repoUrlDraft.trim() || DEFAULT_XCL_REPO_URL,
        buildAfterClone: shouldBuild
      });
      setStatus(res.status);
      if (res.status.remoteBranches.length > 0) {
        setRemoteBranches(res.status.remoteBranches);
      }
      await refreshSettings();
      notify(
        res.result.ok ? 'success' : 'error',
        res.result.ok
          ? shouldBuild
            ? `Cloned "${selectedBranch}" and built xcl.exe.`
            : `Cloned branch "${selectedBranch}" into ${targetDir}.`
          : res.result.stderr || 'Repository download failed — inspect output below.'
      );
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setActiveOp(null);
    }
  };

  const handleUpdate = async (withBuild: boolean): Promise<void> => {
    setActiveOp(withBuild ? 'update-build' : 'update-pull');
    clearRepoLogs();
    try {
      const res = await window.nightsecond.xclRepo.update({ buildAfterUpdate: withBuild });
      setStatus(res.status);
      if (res.status.remoteBranches.length > 0) {
        setRemoteBranches(res.status.remoteBranches);
      }
      await refreshSettings();
      notify(
        res.result.ok ? 'success' : 'error',
        res.result.ok
          ? withBuild
            ? 'Updated XCL from GitHub and rebuilt xcl.exe.'
            : 'Pulled latest commits from GitHub.'
          : res.result.stderr || 'Update failed — inspect output below.'
      );
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setActiveOp(null);
    }
  };

  const handleCheckout = async (): Promise<void> => {
    if (!selectedBranch || selectedBranch === status?.currentBranch) return;
    setActiveOp('checkout');
    clearRepoLogs();
    try {
      const res = await window.nightsecond.xclRepo.checkout({
        branch: selectedBranch,
        buildAfterCheckout: false
      });
      setStatus(res.status);
      if (res.status.remoteBranches.length > 0) {
        setRemoteBranches(res.status.remoteBranches);
      }
      await refreshSettings();
      notify(
        res.result.ok ? 'success' : 'error',
        res.result.ok
          ? `Switched to branch "${selectedBranch}".`
          : res.result.stderr || 'Branch switch failed.'
      );
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setActiveOp(null);
    }
  };

  const handleBuild = async (): Promise<void> => {
    setActiveOp('build');
    clearRepoLogs();
    try {
      const res = await window.nightsecond.xclRepo.build();
      setStatus(res.status);
      await refreshSettings();
      notify(
        res.result.ok ? 'success' : 'error',
        res.result.ok
          ? `Built xcl.exe in ${(res.result.durationMs / 1000).toFixed(1)}s.`
          : 'Cargo build failed — inspect output below.'
      );
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setActiveOp(null);
    }
  };

  const handleLinkBuiltExe = async (): Promise<void> => {
    if (!status?.builtExecutablePath || !status.repoDir) return;
    const nextBuild: XclBuild = {
      id: crypto.randomUUID(),
      name: status.currentBranch ? `XCL (${status.currentBranch})` : 'XCL (GitHub)',
      executablePath: status.builtExecutablePath,
      sourceDir: status.repoDir,
      isDefault: settings.xclBuilds.length === 0
    };
    await updateSettings({ xclBuilds: [...settings.xclBuilds, nextBuild] });
    await loadStatus(false);
    notify('success', `Registered ${nextBuild.name} in XCL Builds.`);
  };

  const busy = activeOp !== null || Boolean(repoProgress?.active);
  const branchOptions =
    remoteBranches.length > 0
      ? remoteBranches
      : Array.from(
          new Set(
            [status?.currentBranch, selectedBranch, 'main'].filter((b): b is string => Boolean(b))
          )
        );
  const dirChanged = repoDirDraft.trim() !== (settings.xclRepoDir ?? '');
  const urlChanged = repoUrlDraft.trim() !== (settings.xclRepoUrl || DEFAULT_XCL_REPO_URL);
  const githubWebUrl = (status?.repoUrl || DEFAULT_XCL_REPO_URL).replace(/\.git$/i, '');

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-1">
          <CardTitle>XCL GitHub Repository</CardTitle>
          <CardDescription>
            Download <span className="font-mono">xcl-dev/xcl</span>, switch branches, check for new
            commits, and rebuild <span className="font-mono">xcl.exe</span>.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {githubWebUrl.startsWith('http') ? (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => void window.nightsecond.system.openExternal(githubWebUrl)}
            >
              <ExternalLink data-icon="inline-start" />
              <span>GitHub</span>
            </Button>
          ) : null}

          <Button
            variant="outline"
            size="sm"
            disabled={busy || loadingStatus || !status?.gitAvailable}
            onClick={() => void loadStatus(true)}
          >
            {activeOp === 'check' || loadingStatus ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RefreshCw data-icon="inline-start" />
            )}
            <span>{activeOp === 'check' ? 'Checking...' : 'Check Updates'}</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {status && !status.gitAvailable ? (
          <Alert variant="destructive">
            <AlertTriangle />
            <AlertTitle className="text-xs">Git not found</AlertTitle>
            <AlertDescription className="text-xs">
              <span className="font-mono">git</span> was not found on your PATH. Install Git for
              Windows to clone and update XCL automatically.
            </AlertDescription>
          </Alert>
        ) : null}

        <FieldGroup className="gap-3">
          <Field className="gap-1.5">
            <FieldLabel htmlFor="xcl-repo-dir" className="text-xs text-muted-foreground">
              Repository Directory
            </FieldLabel>
            <div className="flex flex-wrap gap-2">
              <Input
                id="xcl-repo-dir"
                value={repoDirDraft}
                onChange={(e) => setRepoDirDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && dirChanged) {
                    void applyRepoDir(repoDirDraft);
                  }
                }}
                placeholder="C:\Dev\xcl"
                className="min-w-0 flex-1 font-mono"
              />
              {dirChanged ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void applyRepoDir(repoDirDraft)}
                >
                  Apply Path
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void handleBrowseRepoDir()}
              >
                Browse
              </Button>
              {status?.existsOnDisk && status.repoDir ? (
                <Button
                  variant="outline"
                  size="iconSm"
                  title="Open repository folder"
                  aria-label="Open repository folder"
                  onClick={() => void window.nightsecond.system.openPath(status.repoDir ?? '')}
                >
                  <FolderOpen />
                </Button>
              ) : null}
            </div>
          </Field>

          {isAdvanced ? (
            <Field className="gap-1.5">
              <FieldLabel htmlFor="xcl-repo-url" className="text-xs text-muted-foreground">
                GitHub Remote URL
              </FieldLabel>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="xcl-repo-url"
                  value={repoUrlDraft}
                  onChange={(e) => setRepoUrlDraft(e.target.value)}
                  placeholder={DEFAULT_XCL_REPO_URL}
                  className="min-w-0 flex-1 font-mono"
                />
                {urlChanged ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleSaveRepoUrl()}
                  >
                    Save URL
                  </Button>
                ) : null}
              </div>
            </Field>
          ) : null}
        </FieldGroup>

        {/* State A: Not yet cloned */}
        {!status?.isGitRepo ? (
          <div className="flex flex-col gap-3 rounded-md border border-border bg-background p-3.5">
            {status?.isNonEmptyNonRepo ? (
              <Alert>
                <AlertTriangle />
                <AlertTitle className="text-xs">Folder is not empty</AlertTitle>
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    Pick an empty folder or clone into a new <span className="font-mono">\xcl</span>{' '}
                    subfolder.
                  </span>
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={busy}
                    onClick={() => void handleUseSubfolder()}
                  >
                    Use \xcl Subfolder
                  </Button>
                </AlertDescription>
              </Alert>
            ) : (
              <p className="text-xs text-muted-foreground">
                {repoDirDraft.trim()
                  ? 'XCL is not downloaded in this folder yet. Pick a branch and download it from GitHub.'
                  : 'Choose a folder above where you want to store or download the XCL repository.'}
              </p>
            )}

            <div className="flex flex-wrap items-end gap-2">
              <Field className="min-w-44 flex-1 gap-1.5">
                <FieldLabel htmlFor="xcl-clone-branch" className="text-[11px] text-muted-foreground">
                  Branch ({remoteBranches.length > 0 ? `${remoteBranches.length} available` : 'GitHub'})
                </FieldLabel>
                <div className="flex gap-1.5">
                  <Select
                    value={selectedBranch}
                    onValueChange={setSelectedBranch}
                    disabled={busy || loadingBranches}
                  >
                    <SelectTrigger
                      id="xcl-clone-branch"
                      size="sm"
                      className="w-full font-mono text-xs"
                    >
                      <SelectValue placeholder="Select branch" />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        {branchOptions.map((b) => (
                          <SelectItem key={b} value={b} className="font-mono text-xs">
                            {b}
                            {b === status?.defaultBranch ? ' (default)' : ''}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    size="icon"
                    title="Reload branch list from GitHub"
                    aria-label="Reload branch list from GitHub"
                    disabled={busy || loadingBranches || !status?.gitAvailable}
                    onClick={() => void loadRemoteBranches(repoUrlDraft)}
                  >
                    {loadingBranches ? <Spinner /> : <RefreshCw />}
                  </Button>
                </div>
              </Field>

              <Button
                size="sm"
                disabled={
                  busy ||
                  !repoDirDraft.trim() ||
                  !status?.gitAvailable ||
                  Boolean(status?.isNonEmptyNonRepo)
                }
                onClick={() => void handleClone()}
              >
                {activeOp === 'clone' ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Download data-icon="inline-start" />
                )}
                <span>
                  {activeOp === 'clone'
                    ? 'Downloading...'
                    : buildAfterOp && status?.cargoAvailable
                      ? 'Download & Build'
                      : 'Download Repo'}
                </span>
              </Button>
            </div>

            <Field orientation="horizontal" className="justify-between pt-1">
              <FieldLabel
                htmlFor="xcl-build-after-clone"
                className="text-xs font-normal text-muted-foreground"
              >
                Build <span className="font-mono text-foreground/85">xcl.exe</span> automatically
                after download
                {status && !status.cargoAvailable ? ' (cargo not found on PATH)' : ''}
              </FieldLabel>
              <Switch
                id="xcl-build-after-clone"
                checked={buildAfterOp && Boolean(status?.cargoAvailable ?? true)}
                disabled={busy || (status ? !status.cargoAvailable : false)}
                onCheckedChange={setBuildAfterOp}
              />
            </Field>
          </div>
        ) : (
          /* State B: Repo is installed */
          <div className="flex flex-col gap-3 rounded-md border border-border bg-background p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="font-mono">
                  <GitBranch className="size-3" aria-hidden="true" />
                  <span>{status.currentBranch ?? 'detached HEAD'}</span>
                </Badge>

                {status.behindCount > 0 ? (
                  <Badge variant="default">
                    {status.behindCount} new commit{status.behindCount === 1 ? '' : 's'} on GitHub
                  </Badge>
                ) : status.checkedRemoteAt ? (
                  <Badge variant="secondary">
                    <CheckCircle2 className="size-3" aria-hidden="true" />
                    <span>Up to date</span>
                  </Badge>
                ) : (
                  <Badge variant="outline">Click Check Updates</Badge>
                )}

                {status.aheadCount > 0 ? (
                  <Badge variant="outline">{status.aheadCount} ahead</Badge>
                ) : null}

                {status.hasUncommittedChanges ? (
                  <Badge variant="destructive">Uncommitted changes</Badge>
                ) : null}

                {status.builtExecutableExists ? (
                  <Badge variant="secondary">
                    {status.registeredBuildId ? 'xcl.exe linked' : 'xcl.exe built'}
                  </Badge>
                ) : (
                  <Badge variant="outline">xcl.exe not built</Badge>
                )}
              </div>

              {status.checkedRemoteAt ? (
                <span className="text-[11px] text-muted-foreground">
                  Checked {formatRelativeDate(status.checkedRemoteAt)}
                </span>
              ) : null}
            </div>

            {status.localCommit ? (
              <p className="truncate text-xs text-muted-foreground">
                <span className="font-mono text-foreground">{status.localCommit.shortHash}</span> ·{' '}
                {status.localCommit.subject}{' '}
                <span className="text-muted-foreground/75">
                  ({status.localCommit.author}, {formatRelativeDate(status.localCommit.date)})
                </span>
              </p>
            ) : null}

            {status.incomingCommits.length > 0 ? (
              <div className="rounded border border-border bg-card p-2.5">
                <p className="mb-1.5 text-[11px] font-medium text-foreground">
                  New commits on <span className="font-mono">origin/{status.currentBranch}</span>
                </p>
                <ul className="ns-scroll flex max-h-28 flex-col gap-1 overflow-y-auto pr-1 text-[11px]">
                  {status.incomingCommits.map((c) => (
                    <li key={c.hash} className="flex items-baseline gap-2 truncate">
                      <span className="shrink-0 font-mono text-primary">{c.shortHash}</span>
                      <span className="truncate text-foreground/90">{c.subject}</span>
                      <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">
                        {formatRelativeDate(c.date)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Branch Switcher */}
            <div className="flex flex-wrap items-end gap-2">
              <Field className="min-w-44 flex-1 gap-1.5">
                <FieldLabel htmlFor="xcl-switch-branch" className="text-[11px] text-muted-foreground">
                  Switch Branch
                </FieldLabel>
                <Select
                  value={selectedBranch}
                  onValueChange={setSelectedBranch}
                  disabled={busy}
                >
                  <SelectTrigger
                    id="xcl-switch-branch"
                    size="sm"
                    className="w-full font-mono text-xs"
                  >
                    <SelectValue placeholder="Select branch" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      {branchOptions.map((b) => (
                        <SelectItem key={b} value={b} className="font-mono text-xs">
                          {b}
                          {b === status.currentBranch ? ' (current)' : ''}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Button
                variant="outline"
                size="sm"
                disabled={
                  busy ||
                  !selectedBranch ||
                  selectedBranch === status.currentBranch ||
                  status.hasUncommittedChanges
                }
                onClick={() => void handleCheckout()}
              >
                {activeOp === 'checkout' ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <GitBranch data-icon="inline-start" />
                )}
                <span>{activeOp === 'checkout' ? 'Switching...' : 'Switch Branch'}</span>
              </Button>
            </div>

            {/* Update & Build Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <Button
                variant={status.behindCount > 0 ? 'default' : 'secondary'}
                size="sm"
                disabled={busy || status.hasUncommittedChanges || !status.cargoAvailable}
                onClick={() => void handleUpdate(true)}
              >
                {activeOp === 'update-build' ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Download data-icon="inline-start" />
                )}
                <span>
                  {activeOp === 'update-build'
                    ? 'Updating...'
                    : status.behindCount > 0
                      ? `Update & Rebuild (${status.behindCount})`
                      : 'Update & Rebuild'}
                </span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={busy || status.hasUncommittedChanges}
                onClick={() => void handleUpdate(false)}
              >
                {activeOp === 'update-pull' ? <Spinner data-icon="inline-start" /> : null}
                <span>{activeOp === 'update-pull' ? 'Pulling...' : 'Pull Only'}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={busy || !status.cargoAvailable}
                onClick={() => void handleBuild()}
              >
                {activeOp === 'build' ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Hammer data-icon="inline-start" />
                )}
                <span>{activeOp === 'build' ? 'Building...' : 'Build xcl.exe'}</span>
              </Button>

              {status.builtExecutableExists && !status.registeredBuildId ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleLinkBuiltExe()}
                >
                  <Link2 data-icon="inline-start" />
                  <span>Link xcl.exe</span>
                </Button>
              ) : null}
            </div>
          </div>
        )}

        {/* Live Progress Bar for Download / Update / Checkout / Build */}
        {busy && repoProgress ? (
          <div className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-foreground">{repoProgress.phase}</span>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {repoProgress.percent !== null ? `${repoProgress.percent}%` : 'Working...'}
              </span>
            </div>
            <Progress
              value={repoProgress.percent}
              aria-label={`${repoProgress.phase} progress`}
            />
            <p className="truncate font-mono text-[10px] text-muted-foreground">
              {repoProgress.line}
            </p>
          </div>
        ) : null}

        {/* Live Git / Cargo Output */}
        {repoLogs.length > 0 ? (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-muted-foreground">
                Repository &amp; Build Output
              </span>
              <Button variant="ghost" size="xs" onClick={() => clearRepoLogs()}>
                Clear
              </Button>
            </div>
            <pre
              ref={logEndRef}
              className="ns-scroll max-h-44 overflow-auto rounded border border-border bg-background p-2.5 font-mono text-[11px] leading-relaxed text-muted-foreground"
            >
              {repoLogs.slice(-120).join('\n')}
            </pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
