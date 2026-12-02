import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  FolderOpen,
  FolderPlus,
  Hammer,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2
} from 'lucide-react';
import type { CacheInfo, CloseBehavior, ConsoleType, XclBuild } from '@shared/types';
import { NvidiaDxCacheResetDialog } from '@renderer/components/NvidiaDxCacheResetDialog';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@renderer/components/ui/field';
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
import { Separator } from '@renderer/components/ui/separator';
import { Spinner } from '@renderer/components/ui/spinner';
import { Textarea } from '@renderer/components/ui/textarea';
import { KeyValueEditor } from '@renderer/features/game-detail/KeyValueEditor';
import { PresetsCard } from '@renderer/features/presets/PresetsCard';
import { formatBytes } from '@renderer/lib/format';
import { useLauncherStore } from '@renderer/stores/useLauncherStore';
import { XclRepoCard } from './XclRepoCard';

const FOUR_GB = 4 * 1024 * 1024 * 1024;

function parseUnsetKeys(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\r\n,;\s]+/)
        .map((k) => k.trim())
        .filter((k) => k.length > 0)
    )
  );
}

export function SettingsView(): ReactNode {
  const settings = useLauncherStore((s) => s.settings);
  const systemInfo = useLauncherStore((s) => s.systemInfo);
  const buildLogs = useLauncherStore((s) => s.buildLogs);
  const updateSettings = useLauncherStore((s) => s.updateSettings);
  const pickShaderCacheDir = useLauncherStore((s) => s.pickShaderCacheDir);
  const resetShaderCacheDir = useLauncherStore((s) => s.resetShaderCacheDir);
  const addLibraryRoot = useLauncherStore((s) => s.addLibraryRoot);
  const removeLibraryRoot = useLauncherStore((s) => s.removeLibraryRoot);
  const setUiMode = useLauncherStore((s) => s.setUiMode);
  const notify = useLauncherStore((s) => s.notify);

  const [defaultGamertag, setDefaultGamertag] = useState(settings.defaultGamertag);
  const [defaultConsoleType, setDefaultConsoleType] = useState<ConsoleType>(
    settings.defaultConsoleType
  );
  const [closeBehavior, setCloseBehavior] = useState<CloseBehavior>(settings.closeBehavior);
  const [dataDirOverride, setDataDirOverride] = useState(settings.xclDataDirOverride ?? '');
  const [shaderDirOverride, setShaderDirOverride] = useState(settings.shaderCacheDirOverride ?? '');
  const [globalEnv, setGlobalEnv] = useState<Record<string, string>>(settings.globalEnvOverrides);
  const [globalUnsetText, setGlobalUnsetText] = useState(settings.globalUnsetEnvKeys.join('\n'));
  const [autoResetNvGb, setAutoResetNvGb] = useState(
    settings.autoResetNvidiaDxCacheGb !== null ? String(settings.autoResetNvidiaDxCacheGb) : ''
  );
  const [cacheInfo, setCacheInfo] = useState<CacheInfo | null>(null);
  const [loadingCache, setLoadingCache] = useState(true);
  const [nvidiaResetOpen, setNvidiaResetOpen] = useState(false);

  const refreshCacheInfo = useCallback(async (forceRefresh = false): Promise<void> => {
    setLoadingCache(true);
    try {
      const info = await window.nightsecond.diagnostics.getCacheInfo('', forceRefresh);
      setCacheInfo(info);
    } finally {
      setLoadingCache(false);
    }
  }, []);

  useEffect(() => {
    void refreshCacheInfo(false);
  }, [refreshCacheInfo, systemInfo?.dxilCacheDir]);

  useEffect(() => {
    setDefaultGamertag(settings.defaultGamertag);
    setDefaultConsoleType(settings.defaultConsoleType);
    setCloseBehavior(settings.closeBehavior);
    setDataDirOverride(settings.xclDataDirOverride ?? '');
    setShaderDirOverride(settings.shaderCacheDirOverride ?? '');
    setGlobalEnv(settings.globalEnvOverrides);
    setGlobalUnsetText(settings.globalUnsetEnvKeys.join('\n'));
    setAutoResetNvGb(
      settings.autoResetNvidiaDxCacheGb !== null ? String(settings.autoResetNvidiaDxCacheGb) : ''
    );
  }, [settings]);

  const [addBuildOpen, setAddBuildOpen] = useState(false);
  const [buildName, setBuildName] = useState('');
  const [buildExe, setBuildExe] = useState('');
  const [buildSource, setBuildSource] = useState('');
  const [buildingId, setBuildingId] = useState<string | null>(null);
  const [deletingBuildId, setDeletingBuildId] = useState<string | null>(null);
  const [removingRoot, setRemovingRoot] = useState<string | null>(null);
  const [savingDefaults, setSavingDefaults] = useState(false);

  const isAdvanced = settings.uiMode === 'advanced';

  const handleOpenFolder = async (targetPath: string): Promise<void> => {
    const res = await window.nightsecond.system.openPath(targetPath);
    if (!res.ok) {
      notify('error', `Could not open folder (it may not exist yet): ${targetPath}`);
    }
  };

  const handlePickDataDir = async (): Promise<void> => {
    const picked = await window.nightsecond.system.pickDirectory('Select XCL Data Directory');
    if (!picked) return;
    setDataDirOverride(picked);
    await updateSettings({ xclDataDirOverride: picked });
    notify('success', `XCL data directory set to ${picked}`);
  };

  const handleResetDataDir = async (): Promise<void> => {
    setDataDirOverride('');
    await updateSettings({ xclDataDirOverride: null });
    notify('info', 'Reset XCL data directory to default.');
  };

  const handleSaveDefaults = async (): Promise<void> => {
    let parsedNvCap: number | null = null;
    if (autoResetNvGb.trim().length > 0) {
      const n = Number.parseFloat(autoResetNvGb);
      if (!Number.isFinite(n) || n < 0 || n > 64) {
        notify('error', 'Auto-reset NVIDIA DXCache threshold must be between 0 and 64 GB.');
        return;
      }
      parsedNvCap = n > 0 ? n : null;
    }

    setSavingDefaults(true);
    try {
      await updateSettings({
        defaultGamertag: defaultGamertag.trim() || 'Nightsecond',
        defaultConsoleType,
        closeBehavior,
        xclDataDirOverride: dataDirOverride.trim() || null,
        shaderCacheDirOverride: shaderDirOverride.trim() || null,
        globalEnvOverrides: globalEnv,
        globalUnsetEnvKeys: parseUnsetKeys(globalUnsetText),
        autoResetNvidiaDxCacheGb: parsedNvCap
      });
      notify('success', 'Saved settings.');
    } finally {
      setSavingDefaults(false);
    }
  };

  const handlePickBuildExe = async (): Promise<void> => {
    const picked = await window.nightsecond.system.pickFile({
      title: 'Select Compiled XCL Executable (xcl.exe)',
      filters: [
        { name: 'Executable', extensions: ['exe'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });
    if (picked) setBuildExe(picked);
  };

  const handlePickBuildSource = async (): Promise<void> => {
    const picked = await window.nightsecond.system.pickDirectory(
      'Select Local xcl-dev/xcl Git Checkout (Optional)'
    );
    if (picked) setBuildSource(picked);
  };

  const handleAddBuild = async (): Promise<void> => {
    if (!buildName.trim() || !buildExe.trim()) return;
    const nextBuild: XclBuild = {
      id: crypto.randomUUID(),
      name: buildName.trim(),
      executablePath: buildExe.trim(),
      sourceDir: buildSource.trim() || undefined,
      isDefault: settings.xclBuilds.length === 0
    };
    await updateSettings({ xclBuilds: [...settings.xclBuilds, nextBuild] });
    setBuildName('');
    setBuildExe('');
    setBuildSource('');
    setAddBuildOpen(false);
    notify('success', `Registered XCL build "${nextBuild.name}".`);
  };

  const handleSetDefaultBuild = async (id: string): Promise<void> => {
    await updateSettings({
      xclBuilds: settings.xclBuilds.map((b) => ({ ...b, isDefault: b.id === id }))
    });
    notify('info', 'Updated default XCL build.');
  };

  const handleDeleteBuild = async (id: string): Promise<void> => {
    setDeletingBuildId(id);
    try {
      await updateSettings({
        xclBuilds: settings.xclBuilds.filter((b) => b.id !== id)
      });
      notify('info', 'Removed XCL build.');
    } finally {
      setDeletingBuildId(null);
    }
  };

  const handleRemoveRoot = async (root: string): Promise<void> => {
    setRemovingRoot(root);
    try {
      await removeLibraryRoot(root);
    } finally {
      setRemovingRoot(null);
    }
  };

  const handleCompileSource = async (id: string): Promise<void> => {
    setBuildingId(id);
    try {
      const res = await window.nightsecond.settings.buildXclFromSource(id);
      notify(
        res.ok ? 'success' : 'error',
        res.ok
          ? `XCL built from source in ${(res.durationMs / 1000).toFixed(1)}s.`
          : 'Cargo build failed — inspect build output.'
      );
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setBuildingId(null);
    }
  };

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1
            id="settings-heading"
            tabIndex={-1}
            className="text-lg font-semibold tracking-tight text-foreground outline-none"
          >
            Settings
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Manage XCL repository, executables, library roots, and default console profile.
          </p>
        </div>

        {!isAdvanced ? (
          <Button variant="outline" size="sm" onClick={() => void setUiMode('advanced')}>
            <SlidersHorizontal data-icon="inline-start" />
            <span>Show Advanced Settings</span>
          </Button>
        ) : null}
      </div>

      {/* XCL GitHub Repository */}
      <XclRepoCard />

      {/* Launch Presets (JSON) */}
      <PresetsCard />

      {/* XCL Builds */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle>{isAdvanced ? 'XCL Builds & Source' : 'XCL Runtime'}</CardTitle>
            <CardDescription>
              Point to <span className="font-mono">target\release\xcl.exe</span> compiled from{' '}
              <span className="font-mono">xcl-dev/xcl</span>.
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => setAddBuildOpen(true)}>
            <Plus data-icon="inline-start" />
            <span>Add Build</span>
          </Button>
        </CardHeader>
        <CardContent>
          {settings.xclBuilds.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
              No <span className="font-mono">xcl.exe</span> registered yet.
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {settings.xclBuilds.map((build) => {
                const logs = buildLogs[build.id] ?? [];
                const isBuilding = buildingId === build.id;
                return (
                  <li
                    key={build.id}
                    className="flex flex-col gap-2 rounded-md border border-border bg-background p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-foreground">{build.name}</span>
                          {build.isDefault ? <Badge variant="default">Default</Badge> : null}
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                          {build.executablePath}
                        </p>
                        {isAdvanced && build.sourceDir ? (
                          <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground/75">
                            Source: {build.sourceDir}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!build.isDefault ? (
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => void handleSetDefaultBuild(build.id)}
                          >
                            Set Default
                          </Button>
                        ) : null}

                        {isAdvanced && build.sourceDir ? (
                          <Button
                            variant="secondary"
                            size="xs"
                            disabled={buildingId !== null}
                            onClick={() => void handleCompileSource(build.id)}
                          >
                            {isBuilding ? (
                              <Spinner data-icon="inline-start" />
                            ) : (
                              <Hammer data-icon="inline-start" />
                            )}
                            <span>{isBuilding ? 'Building...' : 'Cargo Build'}</span>
                          </Button>
                        ) : null}

                        <Button
                          variant="ghost"
                          size="iconSm"
                          disabled={deletingBuildId === build.id}
                          aria-label={`Remove ${build.name}`}
                          onClick={() => void handleDeleteBuild(build.id)}
                        >
                          {deletingBuildId === build.id ? <Spinner /> : <Trash2 />}
                        </Button>
                      </div>
                    </div>

                    {isBuilding ? (
                      <Progress value={null} className="h-1.5" aria-label="Cargo build progress" />
                    ) : null}

                    {isAdvanced && logs.length > 0 ? (
                      <pre className="ns-scroll max-h-36 overflow-auto rounded border border-border bg-card p-2 font-mono text-[11px] text-muted-foreground">
                        {logs.slice(-80).join('\n')}
                      </pre>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Library Folders */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle>Library Folders</CardTitle>
            <CardDescription>
              Scanned recursively for unpacked folders containing{' '}
              <span className="font-mono">MicrosoftGame.config</span>.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => void addLibraryRoot()}>
            <FolderPlus data-icon="inline-start" />
            <span>Add Folder</span>
          </Button>
        </CardHeader>
        <CardContent>
          {settings.libraryRoots.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
              No library folders added.
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {settings.libraryRoots.map((root) => (
                <li
                  key={root}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2"
                >
                  <span className="truncate font-mono text-xs text-foreground">{root}</span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="iconSm"
                      aria-label={`Open ${root}`}
                      onClick={() => void handleOpenFolder(root)}
                    >
                      <FolderOpen />
                    </Button>
                    <Button
                      variant="ghost"
                      size="iconSm"
                      disabled={removingRoot === root}
                      aria-label={`Remove ${root}`}
                      onClick={() => void handleRemoveRoot(root)}
                    >
                      {removingRoot === root ? <Spinner /> : <Trash2 />}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Defaults & Window Behavior */}
      <Card>
        <CardHeader>
          <CardTitle>Default Profile &amp; Launcher Behavior</CardTitle>
          <CardDescription>
            Applied to new title configurations and when closing the Nightsecond window.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup className="gap-4">
            <div className="grid gap-3 md:grid-cols-2">
              <Field className="gap-1.5">
                <FieldLabel htmlFor="default-console" className="text-xs text-muted-foreground">
                  Console Target
                </FieldLabel>
                <Select
                  value={defaultConsoleType}
                  onValueChange={(v) => setDefaultConsoleType(v as ConsoleType)}
                >
                  <SelectTrigger id="default-console" size="sm" className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value="anaconda">Xbox Series X (anaconda)</SelectItem>
                      <SelectItem value="lockhart">Xbox Series S (lockhart)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field className="gap-1.5">
                <FieldLabel htmlFor="default-gamertag" className="text-xs text-muted-foreground">
                  Offline Gamertag
                </FieldLabel>
                <Input
                  id="default-gamertag"
                  value={defaultGamertag}
                  onChange={(e) => setDefaultGamertag(e.target.value)}
                />
              </Field>
            </div>

            <Field className="gap-1.5">
              <FieldLabel htmlFor="close-behavior" className="text-xs text-muted-foreground">
                When Closing Window
              </FieldLabel>
              <Select
                value={closeBehavior}
                onValueChange={(v) => {
                  const next = v as CloseBehavior;
                  setCloseBehavior(next);
                  void updateSettings({ closeBehavior: next });
                }}
              >
                <SelectTrigger id="close-behavior" size="sm" className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    <SelectItem value="quit">Quit launcher (keep games running)</SelectItem>
                    <SelectItem value="tray-when-running">
                      Minimize to tray while a game is running
                    </SelectItem>
                    <SelectItem value="tray-always">Always minimize to system tray</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldDescription className="text-[11px]">
                Games always launch detached with file-backed logs — closing Nightsecond never stops
                a running title. Reopening automatically reconnects to running sessions, live logs,
                and playtime; tray modes close the UI window to free RAM and VRAM while you play.
              </FieldDescription>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      {/* Shader Cache & Storage */}
      <Card>
        <CardHeader>
          <CardTitle>Shader Cache &amp; Storage</CardTitle>
          <CardDescription>
            Choose where translated DXIL shaders (<span className="font-mono">XCL_DXIL_CACHE</span>)
            {isAdvanced ? ' and XCL title data' : ''} are stored.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup className="gap-4">
            <Field className="gap-1.5">
              <FieldLabel htmlFor="shader-dir-override" className="text-xs text-muted-foreground">
                Shader Cache Directory (<span className="font-mono">XCL_DXIL_CACHE</span>)
              </FieldLabel>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="shader-dir-override"
                  value={shaderDirOverride}
                  onChange={(e) => setShaderDirOverride(e.target.value)}
                  placeholder={
                    systemInfo?.xclDataRoot
                      ? `${systemInfo.xclDataRoot}\\dxil`
                      : 'Leave blank for %LOCALAPPDATA%\\XCL\\dxil'
                  }
                  className="min-w-0 flex-1 font-mono"
                />
                <Button variant="outline" size="sm" onClick={() => void pickShaderCacheDir()}>
                  Browse
                </Button>
                {systemInfo?.dxilCacheDir ? (
                  <Button
                    variant="outline"
                    size="iconSm"
                    title="Open active shader cache folder"
                    aria-label="Open active shader cache folder"
                    onClick={() => void handleOpenFolder(systemInfo.dxilCacheDir)}
                  >
                    <FolderOpen />
                  </Button>
                ) : null}
                {shaderDirOverride.trim().length > 0 ? (
                  <Button
                    variant="ghost"
                    size="iconSm"
                    title="Reset shader cache directory to default"
                    aria-label="Reset shader cache directory to default"
                    onClick={() => void resetShaderCacheDir()}
                  >
                    <RotateCcw />
                  </Button>
                ) : null}
              </div>
              <FieldDescription className="truncate font-mono text-[11px]">
                Active: {systemInfo?.dxilCacheDir ?? '—'}
              </FieldDescription>
            </Field>

            {isAdvanced ? (
              <Field className="gap-1.5">
                <FieldLabel htmlFor="xcl-data-override" className="text-xs text-muted-foreground">
                  XCL Data Directory Override (<span className="font-mono">XCL_DATA_ROOT</span>)
                </FieldLabel>
                <div className="flex flex-wrap gap-2">
                  <Input
                    id="xcl-data-override"
                    value={dataDirOverride}
                    onChange={(e) => setDataDirOverride(e.target.value)}
                    placeholder="Leave blank for %LOCALAPPDATA%\XCL"
                    className="min-w-0 flex-1 font-mono"
                  />
                  <Button variant="outline" size="sm" onClick={() => void handlePickDataDir()}>
                    Browse
                  </Button>
                  {systemInfo?.xclDataRoot ? (
                    <Button
                      variant="outline"
                      size="iconSm"
                      title="Open active XCL data folder"
                      aria-label="Open active XCL data folder"
                      onClick={() => void handleOpenFolder(systemInfo.xclDataRoot)}
                    >
                      <FolderOpen />
                    </Button>
                  ) : null}
                  {dataDirOverride.trim().length > 0 ? (
                    <Button
                      variant="ghost"
                      size="iconSm"
                      title="Reset XCL data directory to default"
                      aria-label="Reset XCL data directory to default"
                      onClick={() => void handleResetDataDir()}
                    >
                      <RotateCcw />
                    </Button>
                  ) : null}
                </div>
                <FieldDescription className="truncate font-mono text-[11px]">
                  Active: {systemInfo?.xclDataRoot ?? '—'}
                </FieldDescription>
              </Field>
            ) : null}

            <Separator />

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-foreground">NVIDIA DXCache Maintenance</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    XCL&apos;s <span className="font-mono">*a9dbc29925*.nvph</span> shader cache can
                    cause GPU hangs (<span className="font-mono">DEVICE_REMOVED</span>) once it hits
                    4 GB.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="iconSm"
                    title="Refresh NVIDIA DXCache size"
                    aria-label="Refresh NVIDIA DXCache size"
                    disabled={loadingCache}
                    onClick={() => void refreshCacheInfo(true)}
                  >
                    {loadingCache ? <Spinner /> : <RefreshCw />}
                  </Button>
                  {cacheInfo?.nvidiaDxCachePath ? (
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => void handleOpenFolder(cacheInfo.nvidiaDxCachePath)}
                    >
                      <FolderOpen data-icon="inline-start" />
                      <span>Open DXCache</span>
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => setNvidiaResetOpen(true)}
                  >
                    <RotateCcw data-icon="inline-start" />
                    <span>Reset NVIDIA DXCache</span>
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="flex flex-col justify-center rounded-md border border-border bg-background px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      NVIDIA DXCache (XCL)
                    </span>
                    {cacheInfo && cacheInfo.nvidiaXclBytes >= FOUR_GB ? (
                      <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">
                        ≥ 4 GB cap
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                    {loadingCache && !cacheInfo
                      ? 'Calculating...'
                      : formatBytes(cacheInfo?.nvidiaXclBytes ?? 0)}
                  </p>
                  <p className="text-[10px] text-muted-foreground tabular-nums">
                    {cacheInfo
                      ? `${cacheInfo.nvidiaXclFileCount.toLocaleString()} XCL files · All DXCache: ${formatBytes(cacheInfo.nvidiaAllBytes)}`
                      : '—'}
                  </p>
                </div>

                <Field className="gap-1.5">
                  <FieldLabel htmlFor="global-nv-cap" className="text-xs text-muted-foreground">
                    Auto-Reset XCL NVIDIA DXCache Threshold (GB)
                  </FieldLabel>
                  <Input
                    id="global-nv-cap"
                    type="number"
                    min={0}
                    max={64}
                    step={0.5}
                    value={autoResetNvGb}
                    onChange={(e) => setAutoResetNvGb(e.target.value)}
                    placeholder="Off (enter 4 to match 4 GB cap)"
                    className="font-mono"
                  />
                  <FieldDescription className="text-[11px]">
                    Automatically clears XCL&apos;s <span className="font-mono">.nvph</span> files
                    before launching if they reach this size.
                  </FieldDescription>
                </Field>
              </div>
            </div>
          </FieldGroup>
        </CardContent>
      </Card>

      {isAdvanced ? (
        <>
          <KeyValueEditor
            title="Global Environment Overrides"
            description="Passed to every title unless overridden per game (e.g. XCL_DIRECT_DXIL = all)."
            keyPlaceholder="XCL_PIPELINE_THREADS"
            valuePlaceholder="8"
            entries={globalEnv}
            onChange={setGlobalEnv}
          />

          <Card>
            <CardHeader>
              <CardTitle>Global Unset Environment Variables</CardTitle>
              <CardDescription>
                Variables removed from the inherited shell environment before every XCL launch (one
                per line or comma-separated).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                rows={3}
                value={globalUnsetText}
                onChange={(e) => setGlobalUnsetText(e.target.value)}
                spellCheck={false}
                placeholder={'XCL_PREPARE\nXCL_THREAD_DUMP_AT\nXCL_PSO_PRELOAD'}
                aria-label="Global environment variables to unset on launch"
                className="ns-scroll resize-y bg-background font-mono text-xs"
              />
            </CardContent>
          </Card>
        </>
      ) : null}

      <div className="flex justify-end">
        <Button size="sm" disabled={savingDefaults} onClick={() => void handleSaveDefaults()}>
          {savingDefaults ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <Save data-icon="inline-start" />
          )}
          <span>{savingDefaults ? 'Saving...' : 'Save Settings'}</span>
        </Button>
      </div>

      {/* Add Build Dialog (shadcn Dialog) */}
      <Dialog open={addBuildOpen} onOpenChange={setAddBuildOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm">Register XCL Build</DialogTitle>
            <DialogDescription className="text-xs">
              Link a compiled xcl.exe binary and optional local Rust workspace.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-3">
            <Field className="gap-1.5">
              <FieldLabel htmlFor="build-name" className="text-xs text-muted-foreground">
                Label
              </FieldLabel>
              <Input
                id="build-name"
                autoFocus
                value={buildName}
                onChange={(e) => setBuildName(e.target.value)}
                placeholder="XCL Main (Release)"
              />
            </Field>

            <Field className="gap-1.5">
              <FieldLabel htmlFor="build-exe" className="text-xs text-muted-foreground">
                Executable Path
              </FieldLabel>
              <div className="flex gap-2">
                <Input
                  id="build-exe"
                  value={buildExe}
                  onChange={(e) => setBuildExe(e.target.value)}
                  placeholder="C:\Dev\xcl\target\release\xcl.exe"
                  className="flex-1 font-mono"
                />
                <Button variant="outline" size="sm" onClick={() => void handlePickBuildExe()}>
                  Browse
                </Button>
              </div>
            </Field>

            <Field className="gap-1.5">
              <FieldLabel htmlFor="build-src" className="text-xs text-muted-foreground">
                Local Source Repo (optional)
              </FieldLabel>
              <div className="flex gap-2">
                <Input
                  id="build-src"
                  value={buildSource}
                  onChange={(e) => setBuildSource(e.target.value)}
                  placeholder="C:\Dev\xcl"
                  className="flex-1 font-mono"
                />
                <Button variant="outline" size="sm" onClick={() => void handlePickBuildSource()}>
                  Browse
                </Button>
              </div>
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setAddBuildOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!buildName.trim() || !buildExe.trim()}
              onClick={() => void handleAddBuild()}
            >
              Save Build
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NvidiaDxCacheResetDialog
        open={nvidiaResetOpen}
        onOpenChange={setNvidiaResetOpen}
        cacheInfo={cacheInfo}
        onCompleted={setCacheInfo}
      />
    </section>
  );
}
