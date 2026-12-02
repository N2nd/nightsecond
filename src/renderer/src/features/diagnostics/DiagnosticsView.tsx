import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Cpu, FolderCog, FolderOpen, RefreshCw, RotateCcw, Square, Trash2 } from 'lucide-react';
import type { CacheInfo } from '@shared/types';
import { NvidiaDxCacheResetDialog } from '@renderer/components/NvidiaDxCacheResetDialog';
import { VirtualizedLogViewer } from '@renderer/components/VirtualizedLogViewer';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card';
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
import { formatBytes } from '@renderer/lib/format';
import { useLauncherStore } from '@renderer/stores/useLauncherStore';

const FOUR_GB = 4 * 1024 * 1024 * 1024;

export function DiagnosticsView(): ReactNode {
  const games = useLauncherStore((s) => s.games);
  const sessions = useLauncherStore((s) => s.sessions);
  const activePrecompiles = useLauncherStore((s) => s.activePrecompiles);
  const precompileRevision = useLauncherStore((s) => s.precompileRevision);
  const logs = useLauncherStore((s) => s.logs);
  const systemInfo = useLauncherStore((s) => s.systemInfo);
  const stopGame = useLauncherStore((s) => s.stopGame);
  const startPrecompile = useLauncherStore((s) => s.startPrecompile);
  const cancelPrecompile = useLauncherStore((s) => s.cancelPrecompile);
  const clearLogs = useLauncherStore((s) => s.clearLogs);
  const pickShaderCacheDir = useLauncherStore((s) => s.pickShaderCacheDir);
  const notify = useLauncherStore((s) => s.notify);

  const [cacheInfo, setCacheInfo] = useState<CacheInfo | null>(null);
  const [loadingCache, setLoadingCache] = useState(true);
  const [clearingCache, setClearingCache] = useState(false);
  const [nvidiaResetOpen, setNvidiaResetOpen] = useState(false);
  const [precompileGameId, setPrecompileGameId] = useState<string>(
    activePrecompiles[0]?.gameId ?? games[0]?.id ?? ''
  );

  const activePrecompile = activePrecompiles.find((p) => p.gameId === precompileGameId) ?? null;
  const precompiling = Boolean(activePrecompile);

  useEffect(() => {
    if (games.length > 0 && !games.some((g) => g.id === precompileGameId)) {
      setPrecompileGameId(activePrecompiles[0]?.gameId ?? games[0]?.id ?? '');
    }
  }, [games, precompileGameId, activePrecompiles]);

  const refreshCache = useCallback(async (forceRefresh = false): Promise<void> => {
    setLoadingCache(true);
    try {
      const info = await window.nightsecond.diagnostics.getCacheInfo('', forceRefresh);
      setCacheInfo(info);
    } finally {
      setLoadingCache(false);
    }
  }, []);

  useEffect(() => {
    void refreshCache(false);
  }, [refreshCache, systemInfo?.dxilCacheDir, systemInfo?.driverCacheDir, precompileRevision]);

  const handleOpenFolder = async (targetPath: string): Promise<void> => {
    const res = await window.nightsecond.system.openPath(targetPath);
    if (!res.ok) {
      notify('error', `Could not open folder (it may not exist yet): ${targetPath}`);
    }
  };

  const handleChangeShaderDir = async (): Promise<void> => {
    const picked = await pickShaderCacheDir();
    if (picked) {
      setCacheInfo(null);
      void refreshCache(false);
    }
  };

  const handlePrecompileShaders = async (usedOnly = false): Promise<void> => {
    if (!precompileGameId) return;
    await startPrecompile(precompileGameId, usedOnly);
  };

  const handleCancelPrecompile = async (): Promise<void> => {
    if (!precompileGameId) return;
    await cancelPrecompile(precompileGameId);
  };

  const handleClearCache = async (scope: 'dxil' | 'driver' | 'all'): Promise<void> => {
    setClearingCache(true);
    try {
      const next = await window.nightsecond.diagnostics.clearCache(scope);
      setCacheInfo(next);
      notify('success', `Cleared ${scope.toUpperCase()} shader cache.`);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setClearingCache(false);
    }
  };

  return (
    <section className="mx-auto flex h-full max-w-6xl flex-col gap-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1
            id="diagnostics-heading"
            tabIndex={-1}
            className="text-lg font-semibold tracking-tight text-foreground outline-none"
          >
            Diagnostics
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Active XCL processes, shader cache footprint, and live console stream.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          disabled={loadingCache}
          onClick={() => void refreshCache(true)}
        >
          {loadingCache ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <RefreshCw data-icon="inline-start" />
          )}
          <span>{loadingCache ? 'Measuring...' : 'Refresh'}</span>
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-1.5">
            <CardDescription>Host System</CardDescription>
            <CardTitle className="text-base tabular-nums">
              {systemInfo ? `${systemInfo.cpuCount} logical cores` : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-[11px] text-muted-foreground">
            {systemInfo
              ? `${systemInfo.platform} (${systemInfo.arch}) · ${formatBytes(systemInfo.totalMemBytes)} RAM`
              : ''}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1.5">
            <CardDescription>XCL Shader &amp; Driver Cache</CardDescription>
            <CardTitle className="text-base tabular-nums" aria-live="polite">
              {loadingCache && !cacheInfo
                ? 'Calculating...'
                : formatBytes(cacheInfo?.totalBytes ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <div className="flex flex-col gap-0.5 text-[11px] text-muted-foreground tabular-nums">
              <span>
                DXIL:{' '}
                {cacheInfo
                  ? `${formatBytes(cacheInfo.dxilBytes)} (${cacheInfo.dxilFileCount.toLocaleString()})`
                  : '—'}{' '}
                · Driver:{' '}
                {cacheInfo
                  ? `${formatBytes(cacheInfo.driverCacheBytes)} (${cacheInfo.driverCacheFileCount.toLocaleString()})`
                  : '—'}
              </span>
              <span
                className="truncate font-mono text-[10px] text-muted-foreground/80"
                title={cacheInfo?.dxilPath ?? systemInfo?.dxilCacheDir ?? ''}
              >
                {cacheInfo?.dxilPath ?? systemInfo?.dxilCacheDir ?? ''}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="outline"
                size="xs"
                disabled={clearingCache}
                onClick={() => void handleClearCache('all')}
              >
                {clearingCache ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Trash2 data-icon="inline-start" />
                )}
                <span>{clearingCache ? 'Clearing...' : 'Clear'}</span>
              </Button>
              <Button
                variant="outline"
                size="xs"
                disabled={clearingCache}
                onClick={() => void handleChangeShaderDir()}
              >
                <FolderCog data-icon="inline-start" />
                <span>Change Dir</span>
              </Button>
              {(cacheInfo?.dxilPath ?? systemInfo?.dxilCacheDir) ? (
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() =>
                    void handleOpenFolder(cacheInfo?.dxilPath ?? systemInfo?.dxilCacheDir ?? '')
                  }
                >
                  <FolderOpen data-icon="inline-start" />
                  <span>Shaders</span>
                </Button>
              ) : null}
              {systemInfo?.xclDataRoot ? (
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => void handleOpenFolder(systemInfo.xclDataRoot)}
                >
                  <FolderOpen data-icon="inline-start" />
                  <span>Data</span>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1.5">
            <div className="flex items-center justify-between gap-2">
              <CardDescription>NVIDIA DXCache (XCL)</CardDescription>
              {cacheInfo && cacheInfo.nvidiaXclBytes >= FOUR_GB ? (
                <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">
                  ≥ 4 GB cap
                </Badge>
              ) : null}
            </div>
            <CardTitle className="text-base tabular-nums" aria-live="polite">
              {loadingCache && !cacheInfo
                ? 'Calculating...'
                : formatBytes(cacheInfo?.nvidiaXclBytes ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <div className="flex flex-col gap-0.5 text-[11px] text-muted-foreground tabular-nums">
              <span>
                XCL:{' '}
                {cacheInfo
                  ? `${cacheInfo.nvidiaXclFileCount.toLocaleString()} ${cacheInfo.nvidiaXclFileCount === 1 ? 'file' : 'files'}`
                  : '—'}{' '}
                · All:{' '}
                {cacheInfo
                  ? `${formatBytes(cacheInfo.nvidiaAllBytes)} (${cacheInfo.nvidiaAllFileCount.toLocaleString()})`
                  : '—'}
              </span>
              <span
                className="truncate font-mono text-[10px] text-muted-foreground/80"
                title={cacheInfo?.nvidiaDxCachePath ?? ''}
              >
                {cacheInfo?.nvidiaDxCachePath ?? '%LOCALAPPDATA%\\NVIDIA\\DXCache'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="secondary"
                size="xs"
                onClick={() => setNvidiaResetOpen(true)}
              >
                <RotateCcw data-icon="inline-start" />
                <span>Reset NVIDIA DXCache</span>
              </Button>
              {cacheInfo?.nvidiaDxCachePath ? (
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => void handleOpenFolder(cacheInfo.nvidiaDxCachePath)}
                >
                  <FolderOpen data-icon="inline-start" />
                  <span>Open</span>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1.5">
            <CardDescription>Precompile Shaders</CardDescription>
            <CardTitle className="font-mono text-xs">xcl pso-precompile</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {games.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                Add a title to your library to precompile its shaders.
              </p>
            ) : (
              <>
                <Select
                  value={precompileGameId}
                  disabled={precompiling}
                  onValueChange={setPrecompileGameId}
                >
                  <SelectTrigger
                    size="sm"
                    aria-label="Title to precompile shaders for"
                    className="h-7 w-full text-xs"
                  >
                    <SelectValue placeholder="Select title" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      {games.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.displayName}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>

                <div className="flex flex-wrap gap-1.5">
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={precompiling || !precompileGameId}
                    onClick={() => void handlePrecompileShaders(false)}
                  >
                    {precompiling ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <Cpu data-icon="inline-start" />
                    )}
                    <span>{precompiling ? 'Precompiling...' : 'Precompile Shaders'}</span>
                  </Button>
                  {precompiling ? (
                    <Button
                      variant="destructive"
                      size="xs"
                      onClick={() => void handleCancelPrecompile()}
                    >
                      <Square data-icon="inline-start" />
                      <span>Stop</span>
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={!precompileGameId}
                      title="Only precompile pipelines recorded in previous runs (--used)"
                      onClick={() => void handlePrecompileShaders(true)}
                    >
                      <span>Used Only</span>
                    </Button>
                  )}
                </div>

                {activePrecompile ? (
                  <div className="flex flex-col gap-1 pt-0.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground tabular-nums">
                      <span className="truncate font-mono">{activePrecompile.statusLine}</span>
                      <span className="shrink-0 font-mono text-foreground">
                        {activePrecompile.completed !== null && activePrecompile.total !== null
                          ? `${activePrecompile.completed}/${activePrecompile.total}`
                          : activePrecompile.percent !== null
                            ? `${activePrecompile.percent}%`
                            : 'Running'}
                      </span>
                    </div>
                    <Progress
                      value={activePrecompile.percent}
                      className="h-1.5"
                      aria-label="Shader precompilation progress"
                    />
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-medium text-muted-foreground">
            Active Sessions ({sessions.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {sessions.length === 0 ? (
            <p className="text-xs text-muted-foreground">No titles running.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {sessions.map((s) => (
                <li
                  key={s.gameId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-foreground">{s.displayName}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      PID {s.pid} · {s.xclExecutablePath}
                    </p>
                  </div>
                  <Button variant="destructive" size="xs" onClick={() => void stopGame(s.gameId)}>
                    <Square data-icon="inline-start" />
                    <span>Stop</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-1 flex-col gap-1.5">
        <h2 className="text-xs font-medium text-muted-foreground">
          Runtime Console ({logs.length} lines)
        </h2>
        <VirtualizedLogViewer
          lines={logs}
          onClear={() => clearLogs()}
          heightClassName="h-[26rem]"
        />
      </div>

      <NvidiaDxCacheResetDialog
        open={nvidiaResetOpen}
        onOpenChange={setNvidiaResetOpen}
        cacheInfo={cacheInfo}
        onCompleted={setCacheInfo}
      />
    </section>
  );
}
