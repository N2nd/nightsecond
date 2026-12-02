import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Cpu,
  Download,
  FileCode2,
  FolderCog,
  FolderOpen,
  Gamepad2,
  HardDrive,
  Image as ImageIcon,
  Keyboard,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Terminal,
  Trash2,
  Upload,
  Wrench
} from 'lucide-react';
import type {
  CacheInfo,
  CliCommandResult,
  ConsoleType,
  SaveXclPresetInput,
  XclGameConfigPayload,
  XclReportSummary,
  XclTomlStructured
} from '@shared/types';
import { XCL_ENV_CATALOG } from '@shared/xcl-env-catalog';
import { NvidiaDxCacheResetDialog } from '@renderer/components/NvidiaDxCacheResetDialog';
import { VirtualizedLogViewer } from '@renderer/components/VirtualizedLogViewer';
import { Alert, AlertDescription, AlertTitle } from '@renderer/components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@renderer/components/ui/alert-dialog';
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
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet
} from '@renderer/components/ui/field';
import { Input } from '@renderer/components/ui/input';
import { Progress } from '@renderer/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '@renderer/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select';
import { Separator } from '@renderer/components/ui/separator';
import { Slider } from '@renderer/components/ui/slider';
import { Spinner } from '@renderer/components/ui/spinner';
import { Switch } from '@renderer/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@renderer/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@renderer/components/ui/tabs';
import { Textarea } from '@renderer/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip';
import { PresetEditorDialog } from '@renderer/features/presets/PresetEditorDialog';
import { formatBytes, formatPlaytime, formatRelativeDate } from '@renderer/lib/format';
import { cn } from '@renderer/lib/utils';
import { useLauncherStore } from '@renderer/stores/useLauncherStore';
import { InputProfileEditor } from './InputProfileEditor';
import { KeyValueEditor } from './KeyValueEditor';

const UNSET_OPTION = '__default__';
const FOUR_GB = 4 * 1024 * 1024 * 1024;

function parseUnsetEnvList(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\r\n,;\s]+/)
        .map((k) => k.trim())
        .filter((k) => k.length > 0)
    )
  );
}

export function GameDetailView(): ReactNode {
  const selectedGameId = useLauncherStore((s) => s.selectedGameId);
  const games = useLauncherStore((s) => s.games);
  const sessions = useLauncherStore((s) => s.sessions);
  const activePrecompiles = useLauncherStore((s) => s.activePrecompiles);
  const precompileRevision = useLauncherStore((s) => s.precompileRevision);
  const settings = useLauncherStore((s) => s.settings);
  const presets = useLauncherStore((s) => s.presets);
  const systemInfo = useLauncherStore((s) => s.systemInfo);
  const allLogs = useLauncherStore((s) => s.logs);
  const setView = useLauncherStore((s) => s.setView);
  const setUiMode = useLauncherStore((s) => s.setUiMode);
  const updateGame = useLauncherStore((s) => s.updateGame);
  const applyPresetToGame = useLauncherStore((s) => s.applyPresetToGame);
  const exportPresets = useLauncherStore((s) => s.exportPresets);
  const importPresets = useLauncherStore((s) => s.importPresets);
  const launchGame = useLauncherStore((s) => s.launchGame);
  const stopGame = useLauncherStore((s) => s.stopGame);
  const startPrecompile = useLauncherStore((s) => s.startPrecompile);
  const cancelPrecompile = useLauncherStore((s) => s.cancelPrecompile);
  const clearLogs = useLauncherStore((s) => s.clearLogs);
  const pickShaderCacheDir = useLauncherStore((s) => s.pickShaderCacheDir);
  const notify = useLauncherStore((s) => s.notify);

  const game = useMemo(
    () => games.find((g) => g.id === selectedGameId) ?? null,
    [games, selectedGameId]
  );
  const session = useMemo(
    () => sessions.find((s) => s.gameId === game?.id),
    [game?.id, sessions]
  );
  const activePrecompile = useMemo(
    () => activePrecompiles.find((p) => p.gameId === game?.id) ?? null,
    [activePrecompiles, game?.id]
  );
  const isPrecompiling = Boolean(activePrecompile);
  const gameLogs = useMemo(
    () => allLogs.filter((l) => l.gameId === game?.id),
    [allLogs, game?.id]
  );

  const [configPayload, setConfigPayload] = useState<XclGameConfigPayload | null>(null);
  const [structuredDraft, setStructuredDraft] = useState<XclTomlStructured>({});
  const [rawTomlDraft, setRawTomlDraft] = useState('');
  const [tomlError, setTomlError] = useState<string | null>(null);
  const [savingToml, setSavingToml] = useState(false);
  const [launchArgsDraft, setLaunchArgsDraft] = useState('');
  const [envDraft, setEnvDraft] = useState<Record<string, string>>({});
  const [unsetEnvText, setUnsetEnvText] = useState('');
  const [autoResetNvGb, setAutoResetNvGb] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [applyingPreset, setApplyingPreset] = useState(false);
  const [savePresetOpen, setSavePresetOpen] = useState(false);
  const [envFilter, setEnvFilter] = useState('');
  const [cacheInfo, setCacheInfo] = useState<CacheInfo | null>(null);
  const [loadingCache, setLoadingCache] = useState(true);
  const [report, setReport] = useState<XclReportSummary | null>(null);
  const [cliResult, setCliResult] = useState<CliCommandResult | null>(null);
  const [runningTool, setRunningTool] = useState<string | null>(null);
  const [clearCacheOpen, setClearCacheOpen] = useState(false);
  const [nvidiaResetOpen, setNvidiaResetOpen] = useState(false);
  const [inputMapperOpen, setInputMapperOpen] = useState(false);
  const [clearingScope, setClearingScope] = useState<null | 'dxil' | 'driver' | 'all'>(null);
  const [exportingBundle, setExportingBundle] = useState(false);

  const loadCacheInfo = useCallback(
    async (forceRefresh = false) => {
      if (!game) return;
      setLoadingCache(true);
      try {
        const cache = await window.nightsecond.diagnostics.getCacheInfo(
          game.titleKey,
          forceRefresh
        );
        setCacheInfo(cache);
      } finally {
        setLoadingCache(false);
      }
    },
    [game]
  );

  const loadPerGameData = useCallback(async () => {
    if (!game) return;
    const [cfg, rep] = await Promise.all([
      window.nightsecond.xclConfig.read(game.titleKey),
      window.nightsecond.diagnostics.readReport(game.titleKey)
    ]);
    setConfigPayload(cfg);
    setStructuredDraft(cfg.structured);
    setRawTomlDraft(cfg.rawToml);
    setTomlError(null);
    setReport(rep);
  }, [game]);

  useEffect(() => {
    if (!game) return;
    setLaunchArgsDraft(game.launchArgs);
    setEnvDraft(game.envOverrides);
    setUnsetEnvText((game.unsetEnvKeys ?? []).join('\n'));
    setAutoResetNvGb(
      game.autoResetNvidiaDxCacheGb !== null && game.autoResetNvidiaDxCacheGb !== undefined
        ? String(game.autoResetNvidiaDxCacheGb)
        : ''
    );
    setCliResult(null);
    void loadPerGameData();
  }, [game, loadPerGameData]);

  useEffect(() => {
    setSelectedPresetId((prev) => {
      if (game?.activePresetId && presets.some((p) => p.id === game.activePresetId)) {
        return game.activePresetId;
      }
      if (prev && presets.some((p) => p.id === prev)) return prev;
      return presets[0]?.id ?? '';
    });
  }, [game?.activePresetId, presets]);

  useEffect(() => {
    if (!game) return;
    void loadCacheInfo(false);
  }, [
    game,
    loadCacheInfo,
    systemInfo?.dxilCacheDir,
    systemInfo?.driverCacheDir,
    game?.envOverrides?.XCL_DXIL_CACHE,
    precompileRevision
  ]);

  const parsedUnsetEnvKeys = useMemo(() => parseUnsetEnvList(unsetEnvText), [unsetEnvText]);

  const filteredEnvCatalog = useMemo(() => {
    const q = envFilter.trim().toLowerCase();
    if (!q) return XCL_ENV_CATALOG;
    return XCL_ENV_CATALOG.filter(
      (spec) =>
        spec.key.toLowerCase().includes(q) ||
        spec.label.toLowerCase().includes(q) ||
        spec.description.toLowerCase().includes(q) ||
        spec.category.toLowerCase().includes(q)
    );
  }, [envFilter]);

  const currentAsPresetInitial = useMemo<Partial<SaveXclPresetInput>>(() => {
    const parsedCap =
      autoResetNvGb.trim().length > 0 && Number.isFinite(Number.parseFloat(autoResetNvGb))
        ? Number.parseFloat(autoResetNvGb) > 0
          ? Number.parseFloat(autoResetNvGb)
          : null
        : null;
    const displayName = game?.displayName ?? 'Custom';
    return {
      name: `${displayName} Preset`,
      description: `Captured from ${displayName} launch & pipeline configuration.`,
      tomlOverrides: {
        console_type: structuredDraft.console_type,
        log_level: structuredDraft.log_level,
        keyboard_mouse: structuredDraft.keyboard_mouse,
        mouse_sensitivity: structuredDraft.mouse_sensitivity
      },
      envVars: envDraft,
      unsetEnvVars: parsedUnsetEnvKeys,
      launchArgs: launchArgsDraft.trim() || undefined,
      autoResetNvidiaDxCacheGb: parsedCap
    };
  }, [
    game?.displayName,
    structuredDraft.console_type,
    structuredDraft.log_level,
    structuredDraft.keyboard_mouse,
    structuredDraft.mouse_sensitivity,
    envDraft,
    parsedUnsetEnvKeys,
    launchArgsDraft,
    autoResetNvGb
  ]);

  if (!game) {
    return (
      <Card className="mx-auto flex h-full max-w-4xl flex-col items-center justify-center p-8 text-center">
        <p className="text-xs text-muted-foreground">No title selected.</p>
        <Button size="sm" className="mt-3" onClick={() => setView('library')}>
          Back to Library
        </Button>
      </Card>
    );
  }

  const isAdvanced = settings.uiMode === 'advanced';
  const isRunning = Boolean(session);
  const heroArt = game.customCoverPath ?? game.splashPath ?? game.storeLogoPath ?? game.logoPath;
  const sensitivity = structuredDraft.mouse_sensitivity ?? 1.0;
  const kbmEnabled = structuredDraft.keyboard_mouse !== false;
  const inputOverrideCount = Object.keys(structuredDraft.input_profile ?? {}).length;
  const activePreset = presets.find((p) => p.id === game.activePresetId) ?? null;
  const selectedPreset = presets.find((p) => p.id === selectedPresetId) ?? null;

  const saveStructuredConfig = async (next: XclTomlStructured): Promise<void> => {
    setSavingToml(true);
    try {
      const saved = await window.nightsecond.xclConfig.write({
        titleKey: game.titleKey,
        mode: 'structured',
        structured: next
      });
      setConfigPayload(saved);
      setStructuredDraft(saved.structured);
      setRawTomlDraft(saved.rawToml);
      setTomlError(null);
      notify('success', `Saved xcl.toml for ${game.displayName}.`);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSavingToml(false);
    }
  };

  const saveRawToml = async (): Promise<void> => {
    setSavingToml(true);
    setTomlError(null);
    try {
      const saved = await window.nightsecond.xclConfig.write({
        titleKey: game.titleKey,
        mode: 'raw',
        rawToml: rawTomlDraft
      });
      setConfigPayload(saved);
      setStructuredDraft(saved.structured);
      setRawTomlDraft(saved.rawToml);
      notify('success', 'Validated and saved raw xcl.toml.');
    } catch (err) {
      setTomlError((err as Error).message);
    } finally {
      setSavingToml(false);
    }
  };

  const saveLaunchAndEnv = async (): Promise<void> => {
    let parsedCap: number | null = null;
    if (autoResetNvGb.trim().length > 0) {
      const n = Number.parseFloat(autoResetNvGb);
      if (!Number.isFinite(n) || n < 0 || n > 64) {
        notify('error', 'Auto-reset NVIDIA DXCache cap must be between 0 and 64 GB.');
        return;
      }
      parsedCap = n > 0 ? n : null;
    }

    await updateGame({
      gameId: game.id,
      launchArgs: launchArgsDraft,
      envOverrides: envDraft,
      unsetEnvKeys: parsedUnsetEnvKeys,
      autoResetNvidiaDxCacheGb: parsedCap
    });
    notify('success', 'Saved launch arguments and environment overrides.');
  };

  const handleApplySelectedPreset = async (): Promise<void> => {
    if (!selectedPresetId) return;
    setApplyingPreset(true);
    try {
      const updated = await applyPresetToGame(game.id, selectedPresetId);
      if (updated) {
        setLaunchArgsDraft(updated.launchArgs);
        setEnvDraft(updated.envOverrides);
        setUnsetEnvText((updated.unsetEnvKeys ?? []).join('\n'));
        setAutoResetNvGb(
          updated.autoResetNvidiaDxCacheGb !== null &&
            updated.autoResetNvidiaDxCacheGb !== undefined
            ? String(updated.autoResetNvidiaDxCacheGb)
            : ''
        );
        await loadPerGameData();
      }
    } finally {
      setApplyingPreset(false);
    }
  };

  const handlePickCustomCover = async (): Promise<void> => {
    const picked = await window.nightsecond.system.pickFile({
      title: `Select Custom Cover for ${game.displayName}`,
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    });
    if (!picked) return;
    await updateGame({ gameId: game.id, customCoverPath: picked });
    notify('success', 'Updated cover artwork.');
  };

  const handleRunTool = async (
    label: string,
    fn: () => Promise<CliCommandResult>
  ): Promise<void> => {
    setRunningTool(label);
    try {
      const res = await fn();
      setCliResult(res);
      notify(
        res.ok ? 'success' : 'error',
        res.ok ? `${label} completed (${(res.durationMs / 1000).toFixed(1)}s).` : `${label} failed.`
      );
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setRunningTool(null);
    }
  };

  const handleClearCache = async (scope: 'dxil' | 'driver' | 'all'): Promise<void> => {
    setClearingScope(scope);
    try {
      const updated = await window.nightsecond.diagnostics.clearCache(scope, game.titleKey);
      setCacheInfo(updated);
      setClearCacheOpen(false);
      notify('success', 'Cleared XCL shader cache.');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setClearingScope(null);
    }
  };

  const handleChangeShaderDir = async (): Promise<void> => {
    const picked = await pickShaderCacheDir();
    if (picked) {
      setCacheInfo(null);
      void loadCacheInfo(false);
    }
  };

  const handleOpenFolder = async (targetPath: string): Promise<void> => {
    const res = await window.nightsecond.system.openPath(targetPath);
    if (!res.ok) {
      notify('error', `Could not open folder (it may not exist yet): ${targetPath}`);
    }
  };

  const handleExportBundle = async (): Promise<void> => {
    setExportingBundle(true);
    try {
      const savedPath = await window.nightsecond.diagnostics.exportBundle(game.id);
      if (savedPath) notify('success', `Exported issue bundle to ${savedPath}`);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setExportingBundle(false);
    }
  };

  const consoleProfile: ConsoleType = structuredDraft.console_type ?? settings.defaultConsoleType;

  const renderPresetCard = (): ReactNode => (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <CardTitle className="flex items-center gap-1.5 text-sm">
              <Sparkles className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Launch Preset</span>
              {activePreset ? (
                <Badge variant="default" className="text-[10px]">
                  Active: {activePreset.name}
                </Badge>
              ) : null}
            </CardTitle>
            <CardDescription className="text-xs">
              Apply a saved JSON preset (env vars, unset vars, Series S/X profile, and auto NVIDIA
              DXCache cap) or save this title&apos;s current setup.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="outline" size="xs" onClick={() => setSavePresetOpen(true)}>
              <Plus data-icon="inline-start" />
              <span>Save as Preset</span>
            </Button>
            <Button variant="outline" size="xs" onClick={() => void importPresets()}>
              <Upload data-icon="inline-start" />
              <span>Import JSON</span>
            </Button>
            <Button
              variant="outline"
              size="xs"
              disabled={presets.length === 0}
              onClick={() => void exportPresets(selectedPresetId || undefined)}
            >
              <Download data-icon="inline-start" />
              <span>Export JSON</span>
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={selectedPresetId}
            disabled={presets.length === 0 || applyingPreset}
            onValueChange={setSelectedPresetId}
          >
            <SelectTrigger
              size="sm"
              aria-label="Select launch preset"
              className="min-w-60 flex-1 text-xs"
            >
              <SelectValue placeholder="No presets available" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectGroup>
                {presets.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                    {p.builtIn ? ' (Built-in)' : ''}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          <Button
            size="sm"
            disabled={!selectedPresetId || applyingPreset}
            onClick={() => void handleApplySelectedPreset()}
          >
            {applyingPreset ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Check data-icon="inline-start" />
            )}
            <span>{applyingPreset ? 'Applying...' : 'Apply Preset'}</span>
          </Button>
        </div>

        {selectedPreset ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2">
            <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-muted-foreground">
              {selectedPreset.description || 'Custom JSON launch preset.'}
            </p>
            <div className="flex flex-wrap items-center gap-1">
              {selectedPreset.tomlOverrides.console_type ? (
                <Badge variant="outline" className="font-mono text-[10px]">
                  {selectedPreset.tomlOverrides.console_type}
                </Badge>
              ) : null}
              <Badge variant="secondary" className="font-mono text-[10px] tabular-nums">
                {Object.keys(selectedPreset.envVars).length} env
              </Badge>
              {selectedPreset.unsetEnvVars.length > 0 ? (
                <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                  {selectedPreset.unsetEnvVars.length} unset
                </Badge>
              ) : null}
              {selectedPreset.autoResetNvidiaDxCacheGb !== null &&
              selectedPreset.autoResetNvidiaDxCacheGb > 0 ? (
                <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                  NV DXCache ≥ {selectedPreset.autoResetNvidiaDxCacheGb} GB
                </Badge>
              ) : null}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );

  const renderPrecompileProgress = (): ReactNode => {
    if (!activePrecompile) return null;
    const countLabel =
      activePrecompile.completed !== null && activePrecompile.total !== null
        ? `${activePrecompile.completed.toLocaleString()} / ${activePrecompile.total.toLocaleString()}`
        : null;
    const pctLabel =
      activePrecompile.percent !== null ? `${activePrecompile.percent}%` : 'Compiling...';

    return (
      <div className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">
            {activePrecompile.usedOnly ? 'Precompiling used shaders' : 'Precompiling shaders'}
          </span>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {countLabel ? `${countLabel} (${pctLabel})` : pctLabel}
          </span>
        </div>
        <Progress
          value={activePrecompile.percent}
          aria-label="Shader precompilation progress"
        />
        <p className="truncate font-mono text-[10px] text-muted-foreground">
          {activePrecompile.statusLine}
        </p>
      </div>
    );
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5 pb-10">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => setView('library')}>
          <ArrowLeft data-icon="inline-start" />
          <span>Library</span>
        </Button>

        {!isAdvanced ? (
          <Button variant="outline" size="sm" onClick={() => void setUiMode('advanced')}>
            <SlidersHorizontal data-icon="inline-start" />
            <span>Open Advanced Config</span>
          </Button>
        ) : null}
      </div>

      {/* Hero Card */}
      <Card className="overflow-hidden">
        <div className="relative h-44 w-full bg-muted">
          {heroArt ? (
            <img
              src={heroArt}
              alt=""
              loading="eager"
              decoding="sync"
              className="size-full object-cover opacity-40"
            />
          ) : (
            <div className="size-full bg-background/60" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-card via-card/75 to-transparent" />

          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-5">
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                {isRunning ? (
                  <Badge variant="default">
                    <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                    <span>Running (PID {session?.pid})</span>
                  </Badge>
                ) : null}
                <Badge variant="outline" className="font-mono text-[10px]">
                  {game.identityName}
                </Badge>
                <Badge variant="secondary" className="font-mono text-[10px]">
                  v{game.version}
                </Badge>
                {activePreset ? (
                  <Badge variant="outline" className="text-[10px]">
                    <Sparkles className="size-2.5" aria-hidden="true" />
                    <span>{activePreset.name}</span>
                  </Badge>
                ) : null}
              </div>

              <h1
                id="game-detail-heading"
                tabIndex={-1}
                className="ns-vt-title truncate text-xl font-semibold tracking-tight text-foreground outline-none sm:text-2xl"
              >
                {game.displayName}
              </h1>

              <div className="mt-1 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-muted-foreground tabular-nums">
                <span>{game.publisherDisplayName}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3" aria-hidden="true" />
                  {formatPlaytime(game.playtimeSeconds)}
                </span>
                {game.installSizeBytes > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <HardDrive className="size-3" aria-hidden="true" />
                    {formatBytes(game.installSizeBytes)}
                  </span>
                ) : null}
                <span>Last played: {formatRelativeDate(game.lastPlayedAt)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {isRunning ? (
                <Button variant="destructive" onClick={() => void stopGame(game.id)}>
                  <Square data-icon="inline-start" />
                  <span>Stop</span>
                </Button>
              ) : (
                <Button onClick={() => void launchGame(game.id)}>
                  <Play data-icon="inline-start" fill="currentColor" />
                  <span>Play</span>
                </Button>
              )}

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={game.favorite ? 'Unpin title' : 'Pin title'}
                    aria-pressed={game.favorite}
                    onClick={() => void updateGame({ gameId: game.id, favorite: !game.favorite })}
                  >
                    <Star fill={game.favorite ? 'currentColor' : 'none'} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{game.favorite ? 'Unpin title' : 'Pin to sidebar'}</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Custom cover image"
                    onClick={() => void handlePickCustomCover()}
                  >
                    <ImageIcon />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Custom cover image</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Open unpacked game folder"
                    onClick={() => void handleOpenFolder(game.installDir)}
                  >
                    <FolderOpen />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Open unpacked game folder</TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>
      </Card>

      {/* SIMPLE MODE */}
      {!isAdvanced ? (
        <div className="flex flex-col gap-4">
          {renderPresetCard()}
          <div className="grid gap-4 lg:grid-cols-2">
          <Card className="flex flex-col">
            <CardHeader>
              <CardTitle>Console &amp; Profile</CardTitle>
              <CardDescription>
                Saved to <span className="font-mono">xcl.toml</span> for this title.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-4">
              <FieldSet className="gap-2">
                <FieldLegend variant="label" className="mb-0 text-xs text-muted-foreground">
                  Hardware Target
                </FieldLegend>
                <RadioGroup
                  value={consoleProfile}
                  onValueChange={(v) =>
                    setStructuredDraft((d) => ({ ...d, console_type: v as ConsoleType }))
                  }
                  className="grid grid-cols-2 gap-2.5"
                >
                  <label
                    htmlFor="simple-console-anaconda"
                    className={cn(
                      'flex cursor-pointer items-start gap-2.5 rounded-md border-2 bg-background p-3 transition-colors',
                      consoleProfile === 'anaconda' ? 'border-ring bg-card' : 'border-border'
                    )}
                  >
                    <RadioGroupItem
                      id="simple-console-anaconda"
                      value="anaconda"
                      className="mt-0.5"
                    />
                    <span>
                      <span className="block text-xs font-medium text-foreground">
                        Xbox Series X
                      </span>
                      <span className="block font-mono text-[11px] text-muted-foreground">
                        anaconda
                      </span>
                    </span>
                  </label>

                  <label
                    htmlFor="simple-console-lockhart"
                    className={cn(
                      'flex cursor-pointer items-start gap-2.5 rounded-md border-2 bg-background p-3 transition-colors',
                      consoleProfile === 'lockhart' ? 'border-ring bg-card' : 'border-border'
                    )}
                  >
                    <RadioGroupItem
                      id="simple-console-lockhart"
                      value="lockhart"
                      className="mt-0.5"
                    />
                    <span>
                      <span className="block text-xs font-medium text-foreground">
                        Xbox Series S
                      </span>
                      <span className="block font-mono text-[11px] text-muted-foreground">
                        lockhart
                      </span>
                    </span>
                  </label>
                </RadioGroup>
              </FieldSet>

              <Field className="gap-1.5">
                <FieldLabel htmlFor="simple-gamertag" className="text-xs text-muted-foreground">
                  Offline Gamertag
                </FieldLabel>
                <Input
                  id="simple-gamertag"
                  type="text"
                  value={structuredDraft.gamertag ?? ''}
                  onChange={(e) => setStructuredDraft((d) => ({ ...d, gamertag: e.target.value }))}
                  placeholder={settings.defaultGamertag}
                />
              </Field>

              <div className="flex flex-col gap-3 rounded-md border border-border bg-background p-3">
                <Field orientation="horizontal" className="justify-between">
                  <div className="flex flex-col gap-0.5">
                    <FieldLabel
                      htmlFor="simple-kbm"
                      className="cursor-pointer text-xs font-medium text-foreground"
                    >
                      Keyboard &amp; Mouse Mapping
                    </FieldLabel>
                    <span className="text-[11px] text-muted-foreground">
                      Works alongside Xbox &amp; PlayStation controllers.
                    </span>
                  </div>
                  <Switch
                    id="simple-kbm"
                    checked={kbmEnabled}
                    onCheckedChange={(checked) =>
                      setStructuredDraft((d) => ({ ...d, keyboard_mouse: checked }))
                    }
                  />
                </Field>

                {kbmEnabled ? (
                  <>
                    <Field className="gap-2 pt-1">
                      <div className="flex items-center justify-between text-xs">
                        <FieldLabel
                          htmlFor="simple-mouse-sens"
                          className="text-xs text-muted-foreground"
                        >
                          Mouse Sensitivity
                        </FieldLabel>
                        <Badge variant="outline" className="font-mono text-[11px] tabular-nums">
                          {sensitivity.toFixed(2)}x
                        </Badge>
                      </div>
                      <Slider
                        id="simple-mouse-sens"
                        aria-label="Mouse Sensitivity"
                        min={0.2}
                        max={4.0}
                        step={0.1}
                        value={[Math.min(4.0, Math.max(0.2, sensitivity))]}
                        onValueChange={([nextVal]) => {
                          if (nextVal !== undefined) {
                            setStructuredDraft((d) => ({
                              ...d,
                              mouse_sensitivity: Number(nextVal.toFixed(2))
                            }));
                          }
                        }}
                      />
                      <div className="flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                        <span>0.2x</span>
                        <span>1.0x</span>
                        <span>4.0x</span>
                      </div>
                    </Field>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setInputMapperOpen(true)}
                      >
                        <Keyboard data-icon="inline-start" />
                        <span>Customize Controls</span>
                        {inputOverrideCount > 0 ? (
                          <Badge variant="default" className="ml-1 px-1.5 py-0 text-[10px]">
                            {inputOverrideCount}
                          </Badge>
                        ) : null}
                      </Button>
                      <span className="text-[10px] text-muted-foreground">
                        WASD, arrows, triggers, wheel…
                      </span>
                    </div>
                  </>
                ) : null}
              </div>

              <div className="mt-auto flex justify-end pt-1">
                <Button
                  size="sm"
                  disabled={savingToml}
                  onClick={() => void saveStructuredConfig(structuredDraft)}
                >
                  {savingToml ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Save data-icon="inline-start" />
                  )}
                  <span>{savingToml ? 'Saving...' : 'Save Settings'}</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="flex flex-col">
            <CardHeader className="flex-row items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <CardTitle>Storage &amp; Maintenance</CardTitle>
                <CardDescription>Shader caches, saves, and precompilation.</CardDescription>
              </div>
              <Button
                variant="ghost"
                size="iconSm"
                title="Refresh cache size"
                aria-label="Refresh cache size"
                disabled={loadingCache}
                onClick={() => void loadCacheInfo(true)}
              >
                {loadingCache ? <Spinner /> : <RefreshCw />}
              </Button>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3" aria-live="polite">
                <div className="rounded-md border border-border bg-background p-3">
                  <p className="text-[11px] text-muted-foreground">DXIL Cache</p>
                  <p className="mt-1 text-base font-semibold text-foreground tabular-nums">
                    {loadingCache && !cacheInfo
                      ? 'Calculating...'
                      : formatBytes(cacheInfo?.dxilBytes ?? 0)}
                  </p>
                  {cacheInfo ? (
                    <p className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
                      {cacheInfo.dxilFileCount.toLocaleString()} files
                    </p>
                  ) : null}
                </div>
                <div className="rounded-md border border-border bg-background p-3">
                  <p className="text-[11px] text-muted-foreground">Driver Cache</p>
                  <p className="mt-1 text-base font-semibold text-foreground tabular-nums">
                    {loadingCache && !cacheInfo
                      ? 'Calculating...'
                      : formatBytes(cacheInfo?.driverCacheBytes ?? 0)}
                  </p>
                  {cacheInfo ? (
                    <p className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
                      {cacheInfo.driverCacheFileCount.toLocaleString()} files
                    </p>
                  ) : null}
                </div>
                <div className="rounded-md border border-border bg-background p-3">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-[11px] text-muted-foreground">NVIDIA DXCache</p>
                    {cacheInfo && cacheInfo.nvidiaXclBytes >= FOUR_GB ? (
                      <Badge variant="destructive" className="px-1 py-0 text-[9px]">
                        ≥ 4 GB
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-base font-semibold text-foreground tabular-nums">
                    {loadingCache && !cacheInfo
                      ? 'Calculating...'
                      : formatBytes(cacheInfo?.nvidiaXclBytes ?? 0)}
                  </p>
                  {cacheInfo ? (
                    <p className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
                      {cacheInfo.nvidiaXclFileCount.toLocaleString()} XCL files
                    </p>
                  ) : null}
                </div>
              </div>

              {(cacheInfo?.dxilPath ?? systemInfo?.dxilCacheDir) ? (
                <div className="rounded-md border border-border bg-background px-3 py-2">
                  <p className="text-[10px] font-medium text-muted-foreground">
                    Shader Cache Directory
                  </p>
                  <p
                    className="mt-0.5 truncate font-mono text-[11px] text-foreground/90"
                    title={cacheInfo?.dxilPath ?? systemInfo?.dxilCacheDir ?? ''}
                  >
                    {cacheInfo?.dxilPath ?? systemInfo?.dxilCacheDir}
                  </p>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => void handleChangeShaderDir()}>
                  <FolderCog data-icon="inline-start" />
                  <span>Change Shader Dir</span>
                </Button>

                {(cacheInfo?.dxilPath ?? systemInfo?.dxilCacheDir) ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void handleOpenFolder(cacheInfo?.dxilPath ?? systemInfo?.dxilCacheDir ?? '')
                    }
                  >
                    <FolderOpen data-icon="inline-start" />
                    <span>Open Shaders</span>
                  </Button>
                ) : null}

                <Button
                  variant="outline"
                  size="sm"
                  disabled={clearingScope !== null}
                  onClick={() => setClearCacheOpen(true)}
                >
                  {clearingScope !== null ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Trash2 data-icon="inline-start" />
                  )}
                  <span>{clearingScope !== null ? 'Clearing...' : 'Clear Shader Cache'}</span>
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setNvidiaResetOpen(true)}
                >
                  <RotateCcw data-icon="inline-start" />
                  <span>Reset NVIDIA DXCache</span>
                </Button>

                {cacheInfo?.titleDataPath ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleOpenFolder(cacheInfo.titleDataPath)}
                  >
                    <FolderOpen data-icon="inline-start" />
                    <span>Open Title Data</span>
                  </Button>
                ) : null}
              </div>

              <Separator />

              <div className="mt-auto flex flex-col gap-2.5">
                <div>
                  <p className="text-xs font-medium text-foreground">Precompile Shaders</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                    Runs <span className="font-mono text-foreground/85">xcl pso-precompile</span>{' '}
                    ahead of time to populate DXIL and driver caches and skip already-cached
                    shaders.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isPrecompiling || runningTool !== null}
                    onClick={() => void startPrecompile(game.id, false)}
                  >
                    {isPrecompiling ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <Cpu data-icon="inline-start" />
                    )}
                    <span>
                      {isPrecompiling
                        ? activePrecompile?.usedOnly
                          ? 'Precompiling Used...'
                          : 'Precompiling...'
                        : 'Precompile Shaders'}
                    </span>
                  </Button>

                  {isPrecompiling ? (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => void cancelPrecompile(game.id)}
                    >
                      <Square data-icon="inline-start" />
                      <span>Stop</span>
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={runningTool !== null}
                      title="Only precompile pipelines recorded in previous runs (--used)"
                      onClick={() => void startPrecompile(game.id, true)}
                    >
                      <span>Used Only</span>
                    </Button>
                  )}
                </div>

                {renderPrecompileProgress()}
              </div>
            </CardContent>
          </Card>
          </div>
        </div>
      ) : (
        /* ADVANCED MODE (shadcn Tabs) */
        <Tabs defaultValue="profile">
          <TabsList aria-label="Advanced game configuration">
            <TabsTrigger value="profile">
              <Gamepad2 className="size-3.5" aria-hidden="true" />
              <span>Profile &amp; Input</span>
            </TabsTrigger>
            <TabsTrigger value="pipeline">
              <Cpu className="size-3.5" aria-hidden="true" />
              <span>Launch &amp; Pipeline</span>
            </TabsTrigger>
            <TabsTrigger value="vfs">
              <Wrench className="size-3.5" aria-hidden="true" />
              <span>VFS &amp; Overrides</span>
            </TabsTrigger>
            <TabsTrigger value="toml">
              <FileCode2 className="size-3.5" aria-hidden="true" />
              <span>Raw xcl.toml</span>
            </TabsTrigger>
            <TabsTrigger value="diagnostics">
              <Terminal className="size-3.5" aria-hidden="true" />
              <span>Diagnostics</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="flex flex-col gap-4">
            <Card>
              <CardContent className="grid gap-4 pt-4 md:grid-cols-2">
                <FieldSet className="gap-2">
                  <FieldLegend variant="label" className="mb-0 text-xs text-muted-foreground">
                    Console Profile (<span className="font-mono">console_type</span>)
                  </FieldLegend>
                  <RadioGroup
                    value={consoleProfile}
                    onValueChange={(v) =>
                      setStructuredDraft((d) => ({ ...d, console_type: v as ConsoleType }))
                    }
                    className="flex flex-col gap-2"
                  >
                    <label
                      htmlFor="adv-console-anaconda"
                      className={cn(
                        'flex cursor-pointer items-center gap-2.5 rounded-md border-2 bg-background p-2.5 text-xs transition-colors',
                        consoleProfile === 'anaconda' ? 'border-ring bg-card' : 'border-border'
                      )}
                    >
                      <RadioGroupItem id="adv-console-anaconda" value="anaconda" />
                      <span>
                        <strong className="font-mono text-foreground">anaconda</strong> — Xbox
                        Series X
                      </span>
                    </label>
                    <label
                      htmlFor="adv-console-lockhart"
                      className={cn(
                        'flex cursor-pointer items-center gap-2.5 rounded-md border-2 bg-background p-2.5 text-xs transition-colors',
                        consoleProfile === 'lockhart' ? 'border-ring bg-card' : 'border-border'
                      )}
                    >
                      <RadioGroupItem id="adv-console-lockhart" value="lockhart" />
                      <span>
                        <strong className="font-mono text-foreground">lockhart</strong> — Xbox
                        Series S
                      </span>
                    </label>
                  </RadioGroup>
                </FieldSet>

                <FieldGroup className="gap-3">
                  <Field className="gap-1.5">
                    <FieldLabel htmlFor="adv-gamertag" className="text-xs text-muted-foreground">
                      Gamertag (<span className="font-mono">gamertag</span>)
                    </FieldLabel>
                    <Input
                      id="adv-gamertag"
                      value={structuredDraft.gamertag ?? ''}
                      onChange={(e) =>
                        setStructuredDraft((d) => ({ ...d, gamertag: e.target.value }))
                      }
                    />
                  </Field>

                  <Field className="gap-1.5">
                    <FieldLabel htmlFor="adv-loglevel" className="text-xs text-muted-foreground">
                      Log Level (<span className="font-mono">log_level</span>)
                    </FieldLabel>
                    <Select
                      value={structuredDraft.log_level || UNSET_OPTION}
                      onValueChange={(v) =>
                        setStructuredDraft((d) => ({
                          ...d,
                          log_level: v === UNSET_OPTION ? undefined : v
                        }))
                      }
                    >
                      <SelectTrigger id="adv-loglevel" size="sm" className="w-full text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectGroup>
                          <SelectItem value={UNSET_OPTION}>Default (inherit runtime)</SelectItem>
                          <SelectItem value="error">error</SelectItem>
                          <SelectItem value="warn">warn</SelectItem>
                          <SelectItem value="info">info</SelectItem>
                          <SelectItem value="debug">debug</SelectItem>
                          <SelectItem value="trace">trace</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <div className="flex flex-col gap-2.5 rounded-md border border-border bg-background p-3">
                    <Field orientation="horizontal" className="justify-between">
                      <FieldLabel
                        htmlFor="adv-kbm"
                        className="cursor-pointer font-mono text-[11px] text-foreground"
                      >
                        keyboard_mouse
                      </FieldLabel>
                      <Switch
                        id="adv-kbm"
                        checked={kbmEnabled}
                        onCheckedChange={(checked) =>
                          setStructuredDraft((d) => ({ ...d, keyboard_mouse: checked }))
                        }
                      />
                    </Field>

                    <Field className="gap-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <FieldLabel
                          htmlFor="adv-mouse-sens"
                          className="font-mono text-[11px] text-muted-foreground"
                        >
                          mouse_sensitivity
                        </FieldLabel>
                        <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                          {sensitivity.toFixed(2)}x
                        </Badge>
                      </div>
                      <Slider
                        id="adv-mouse-sens"
                        aria-label="Mouse Sensitivity"
                        min={0.1}
                        max={4.0}
                        step={0.1}
                        value={[Math.min(4.0, Math.max(0.1, sensitivity))]}
                        onValueChange={([nextVal]) => {
                          if (nextVal !== undefined) {
                            setStructuredDraft((d) => ({
                              ...d,
                              mouse_sensitivity: Number(nextVal.toFixed(2))
                            }));
                          }
                        }}
                      />
                    </Field>
                  </div>
                </FieldGroup>
              </CardContent>
            </Card>

            <InputProfileEditor
              value={structuredDraft.input_profile}
              onChange={(next) => setStructuredDraft((d) => ({ ...d, input_profile: next }))}
            />

            <div className="flex justify-end">
              <Button
                size="sm"
                disabled={savingToml}
                onClick={() => void saveStructuredConfig(structuredDraft)}
              >
                {savingToml ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Save data-icon="inline-start" />
                )}
                <span>{savingToml ? 'Saving...' : 'Save xcl.toml'}</span>
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="pipeline" className="flex flex-col gap-4">
            {renderPresetCard()}

            <Card>
              <CardContent className="pt-4">
                <FieldGroup className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <Field className="gap-1.5">
                    <FieldLabel htmlFor="adv-build" className="text-xs text-muted-foreground">
                      XCL Build Override
                    </FieldLabel>
                    <Select
                      value={game.xclBuildId || UNSET_OPTION}
                      onValueChange={(v) =>
                        void updateGame({
                          gameId: game.id,
                          xclBuildId: v === UNSET_OPTION ? null : v
                        })
                      }
                    >
                      <SelectTrigger id="adv-build" size="sm" className="w-full text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectGroup>
                          <SelectItem value={UNSET_OPTION}>Default XCL build</SelectItem>
                          {settings.xclBuilds.map((b) => (
                            <SelectItem key={b.id} value={b.id}>
                              {b.name} {b.isDefault ? '(Default)' : ''}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field className="gap-1.5">
                    <FieldLabel htmlFor="adv-exe" className="text-xs text-muted-foreground">
                      Target Executable
                    </FieldLabel>
                    <Select
                      value={game.selectedExecutable || UNSET_OPTION}
                      onValueChange={(v) => {
                        if (v !== UNSET_OPTION) {
                          void updateGame({
                            gameId: game.id,
                            selectedExecutable: v
                          });
                        }
                      }}
                    >
                      <SelectTrigger id="adv-exe" size="sm" className="w-full font-mono text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectGroup>
                          {game.executables.length === 0 ? (
                            <SelectItem value={UNSET_OPTION}>Auto-detect</SelectItem>
                          ) : (
                            game.executables.map((ex) => (
                              <SelectItem
                                key={`${ex.id}-${ex.name}`}
                                value={ex.name}
                                className="font-mono text-xs"
                              >
                                {ex.name}
                                {ex.targetDeviceFamily ? ` (${ex.targetDeviceFamily})` : ''}
                              </SelectItem>
                            ))
                          )}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field className="gap-1.5">
                    <FieldLabel htmlFor="adv-args" className="text-xs text-muted-foreground">
                      Pass-through Args (<span className="font-mono">-- ...</span>)
                    </FieldLabel>
                    <Input
                      id="adv-args"
                      value={launchArgsDraft}
                      onChange={(e) => setLaunchArgsDraft(e.target.value)}
                      placeholder="-windowed -skipintro"
                      className="font-mono"
                    />
                  </Field>

                  <Field className="gap-1.5">
                    <FieldLabel htmlFor="adv-nv-cap" className="text-xs text-muted-foreground">
                      Auto-Reset NVIDIA DXCache (GB)
                    </FieldLabel>
                    <Input
                      id="adv-nv-cap"
                      type="number"
                      min={0}
                      max={64}
                      step={0.5}
                      value={autoResetNvGb}
                      onChange={(e) => setAutoResetNvGb(e.target.value)}
                      placeholder={
                        settings.autoResetNvidiaDxCacheGb
                          ? `Inherit (${settings.autoResetNvidiaDxCacheGb} GB)`
                          : 'Off (e.g. 4)'
                      }
                      className="font-mono"
                    />
                  </Field>
                </FieldGroup>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <CardTitle className="flex items-center gap-2">
                    <span>XCL Runtime &amp; Pipeline Variables</span>
                    <Badge variant="secondary" className="font-mono text-[10px] tabular-nums">
                      {Object.keys(envDraft).length} set
                    </Badge>
                  </CardTitle>
                  <CardDescription>
                    Leave blank to inherit global settings or defaults. Host logical cores:{' '}
                    <span className="font-mono text-foreground">{systemInfo?.cpuCount ?? '—'}</span>.
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    value={envFilter}
                    onChange={(e) => setEnvFilter(e.target.value)}
                    placeholder="Filter XCL_* variables..."
                    aria-label="Filter XCL environment variables"
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2">
                {filteredEnvCatalog.map((spec) => {
                  const current = envDraft[spec.key] ?? '';
                  const setVal = (val: string): void => {
                    setEnvDraft((prev) => {
                      const copy = { ...prev };
                      if (val.trim() === '') delete copy[spec.key];
                      else copy[spec.key] = val;
                      return copy;
                    });
                  };

                  return (
                    <Field
                      key={spec.key}
                      className="gap-1.5 rounded-md border border-border bg-background p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel
                          htmlFor={`env-${spec.key}`}
                          className="text-xs font-medium text-foreground"
                        >
                          {spec.label}
                        </FieldLabel>
                        <code className="text-[10px] text-muted-foreground">{spec.key}</code>
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        {spec.description}
                      </p>

                      {spec.valueType === 'boolean01' ? (
                        <Select
                          value={current || UNSET_OPTION}
                          onValueChange={(v) => setVal(v === UNSET_OPTION ? '' : v)}
                        >
                          <SelectTrigger
                            id={`env-${spec.key}`}
                            size="sm"
                            className="mt-1 w-full font-mono text-xs"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper">
                            <SelectGroup>
                              <SelectItem value={UNSET_OPTION}>
                                Default ({spec.defaultHint})
                              </SelectItem>
                              <SelectItem value="1">1 (Enabled)</SelectItem>
                              <SelectItem value="0">0 (Disabled)</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      ) : spec.valueType === 'enum' && spec.options ? (
                        <Select
                          value={current || UNSET_OPTION}
                          onValueChange={(v) => setVal(v === UNSET_OPTION ? '' : v)}
                        >
                          <SelectTrigger
                            id={`env-${spec.key}`}
                            size="sm"
                            className="mt-1 w-full font-mono text-xs"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper">
                            <SelectGroup>
                              <SelectItem value={UNSET_OPTION}>
                                Default ({spec.defaultHint})
                              </SelectItem>
                              {spec.options.map((opt) => (
                                <SelectItem key={opt} value={opt} className="font-mono text-xs">
                                  {opt}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          id={`env-${spec.key}`}
                          type={spec.valueType === 'number' ? 'number' : 'text'}
                          min={spec.min}
                          max={spec.max}
                          value={current}
                          onChange={(e) => setVal(e.target.value)}
                          placeholder={`Default: ${spec.defaultHint || 'unset'}`}
                          className="mt-1 font-mono"
                        />
                      )}
                    </Field>
                  );
                })}
              </CardContent>
            </Card>

            <KeyValueEditor
              title="Custom Environment Variables"
              description="Additional environment overrides passed when launching this title."
              keyPlaceholder="ENV_KEY"
              valuePlaceholder="value"
              entries={envDraft}
              onChange={setEnvDraft}
            />

            <Card>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <CardTitle>Unset Environment Variables on Launch</CardTitle>
                  <CardDescription>
                    Explicitly stripped from the inherited/global environment before launching this
                    title (one per line or comma-separated).
                  </CardDescription>
                </div>
                <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                  {parsedUnsetEnvKeys.length} unset
                </Badge>
              </CardHeader>
              <CardContent>
                <Field className="gap-1.5">
                  <Textarea
                    rows={3}
                    value={unsetEnvText}
                    onChange={(e) => setUnsetEnvText(e.target.value)}
                    spellCheck={false}
                    aria-label="Environment variables to unset on launch"
                    placeholder={'XCL_PREPARE\nXCL_THREAD_DUMP_AT\nXCL_PSO_PRELOAD'}
                    className="ns-scroll resize-y bg-background font-mono text-xs"
                  />
                  <FieldDescription className="text-[11px]">
                    Per-game variables set above still take precedence over unset keys.
                  </FieldDescription>
                </Field>
              </CardContent>
            </Card>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setSavePresetOpen(true)}>
                <Sparkles data-icon="inline-start" />
                <span>Save as Preset</span>
              </Button>
              <Button size="sm" onClick={() => void saveLaunchAndEnv()}>
                <Save data-icon="inline-start" />
                <span>Save Launch &amp; Pipeline</span>
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="vfs" className="flex flex-col gap-4">
            <KeyValueEditor
              title="VFS Mounts ([mounts])"
              description="Map virtual console paths or DLC folders to host paths."
              keyPlaceholder="Mount key (e.g. dlc0)"
              valuePlaceholder="Host path"
              entries={structuredDraft.mounts ?? {}}
              onChange={(next) => setStructuredDraft((d) => ({ ...d, mounts: next }))}
            />

            <KeyValueEditor
              title="DLL Aliases ([dll_aliases])"
              description="Redirect module dependency imports to alternate implementations."
              keyPlaceholder="Original DLL"
              valuePlaceholder="Target DLL"
              entries={structuredDraft.dll_aliases ?? {}}
              onChange={(next) => setStructuredDraft((d) => ({ ...d, dll_aliases: next }))}
            />

            <KeyValueEditor
              title="Stub Overrides ([stub_overrides])"
              description="Override return values for unimplemented console stubs."
              keyPlaceholder="Stub symbol"
              valuePlaceholder="Return value"
              entries={structuredDraft.stub_overrides ?? {}}
              onChange={(next) => setStructuredDraft((d) => ({ ...d, stub_overrides: next }))}
            />

            <div className="flex justify-end">
              <Button
                size="sm"
                disabled={savingToml}
                onClick={() => void saveStructuredConfig(structuredDraft)}
              >
                {savingToml ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Save data-icon="inline-start" />
                )}
                <span>{savingToml ? 'Saving...' : 'Save to xcl.toml'}</span>
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="toml">
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <CardTitle>Raw xcl.toml</CardTitle>
                  <CardDescription className="font-mono text-[11px]">
                    {configPayload?.tomlPath}
                    {configPayload && !configPayload.exists ? ' (created on save)' : ''}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => void loadPerGameData()}>
                    <RefreshCw data-icon="inline-start" />
                    <span>Reload</span>
                  </Button>
                  <Button size="sm" disabled={savingToml} onClick={() => void saveRawToml()}>
                    {savingToml ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <Save data-icon="inline-start" />
                    )}
                    <span>{savingToml ? 'Saving...' : 'Validate & Save'}</span>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {tomlError ? (
                  <Alert variant="destructive">
                    <AlertCircle />
                    <AlertTitle className="text-xs">TOML Parse Error</AlertTitle>
                    <AlertDescription className="font-mono text-xs">{tomlError}</AlertDescription>
                  </Alert>
                ) : null}

                <Textarea
                  value={rawTomlDraft}
                  onChange={(e) => setRawTomlDraft(e.target.value)}
                  spellCheck={false}
                  aria-label="Raw xcl.toml contents"
                  className="ns-scroll field-sizing-fixed h-96 resize-y bg-background font-mono text-xs leading-relaxed"
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="diagnostics" className="flex flex-col gap-4">
            <Card className="flex flex-wrap items-center gap-2 p-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={isPrecompiling || runningTool !== null}
                onClick={() => void startPrecompile(game.id, false)}
              >
                {isPrecompiling ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Cpu data-icon="inline-start" />
                )}
                <span>{isPrecompiling ? 'Precompiling...' : 'Precompile Shaders'}</span>
              </Button>

              {isPrecompiling ? (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => void cancelPrecompile(game.id)}
                >
                  <Square data-icon="inline-start" />
                  <span>Stop</span>
                </Button>
              ) : null}

              <Button
                variant="outline"
                size="sm"
                disabled={runningTool !== null}
                onClick={() =>
                  void handleRunTool('xcl inspect', () =>
                    window.nightsecond.diagnostics.runInspect(game.id)
                  )
                }
              >
                {runningTool === 'xcl inspect' ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Terminal data-icon="inline-start" />
                )}
                <span>{runningTool === 'xcl inspect' ? 'Inspecting...' : 'xcl inspect'}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={runningTool !== null}
                onClick={() =>
                  void handleRunTool('xcl shaders', async () => {
                    const res = await window.nightsecond.diagnostics.runShaders(game.id);
                    void loadCacheInfo(true);
                    return res;
                  })
                }
              >
                {runningTool === 'xcl shaders' ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Cpu data-icon="inline-start" />
                )}
                <span>{runningTool === 'xcl shaders' ? 'Analyzing...' : 'xcl shaders'}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={exportingBundle}
                onClick={() => void handleExportBundle()}
              >
                {exportingBundle ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Download data-icon="inline-start" />
                )}
                <span>{exportingBundle ? 'Exporting...' : 'Export Issue Bundle'}</span>
              </Button>

              <Button variant="outline" size="sm" onClick={() => void handleChangeShaderDir()}>
                <FolderCog data-icon="inline-start" />
                <span>Change Shader Dir</span>
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setNvidiaResetOpen(true)}
              >
                <RotateCcw data-icon="inline-start" />
                <span>
                  {`Reset NVIDIA DXCache (${
                    loadingCache && !cacheInfo
                      ? 'Calculating...'
                      : formatBytes(cacheInfo?.nvidiaXclBytes ?? 0)
                  })`}
                </span>
              </Button>

              <Button
                variant="ghost"
                size="sm"
                disabled={clearingScope !== null}
                className="ml-auto text-destructive hover:text-destructive"
                onClick={() => setClearCacheOpen(true)}
              >
                {clearingScope !== null ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Trash2 data-icon="inline-start" />
                )}
                <span>
                  {clearingScope !== null
                    ? 'Clearing Cache...'
                    : `Clear Cache (${
                        loadingCache && !cacheInfo
                          ? 'Calculating...'
                          : formatBytes(cacheInfo?.totalBytes ?? 0)
                      })`}
                </span>
              </Button>
            </Card>

            {renderPrecompileProgress()}

            {cliResult ? (
              <Card>
                <CardHeader className="flex-row items-center justify-between pb-2">
                  <code className="text-[11px] text-muted-foreground">{cliResult.command}</code>
                  <Badge variant={cliResult.ok ? 'default' : 'destructive'}>
                    exit {cliResult.exitCode ?? 'err'} · {(cliResult.durationMs / 1000).toFixed(2)}s
                  </Badge>
                </CardHeader>
                <CardContent>
                  <pre className="ns-scroll max-h-64 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-foreground">
                    {cliResult.stdout || cliResult.stderr || '(no output)'}
                  </pre>
                </CardContent>
              </Card>
            ) : null}

            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div className="flex flex-col gap-1">
                  <CardTitle>Last Run report.json</CardTitle>
                  <CardDescription className="font-mono text-[11px]">
                    {report?.path}
                  </CardDescription>
                </div>
                <Button variant="outline" size="xs" onClick={() => void loadPerGameData()}>
                  Refresh
                </Button>
              </CardHeader>
              <CardContent>
                {!report?.exists ? (
                  <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
                    No <span className="font-mono">report.json</span> yet. Launch this title once
                    via XCL to view stub calls, DXC version, and runtime counters.
                  </p>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="flex flex-col gap-2">
                      <h3 className="text-[11px] font-medium text-muted-foreground">
                        Counters {report.dxcVersion ? `· DXC ${report.dxcVersion}` : ''}
                      </h3>
                      <dl className="ns-scroll grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                        {Object.entries(report.counters).map(([k, v]) => (
                          <div
                            key={k}
                            className="rounded-md border border-border bg-background px-2.5 py-1.5"
                          >
                            <dt className="truncate font-mono text-[10px] text-muted-foreground">
                              {k}
                            </dt>
                            <dd className="mt-0.5 font-mono text-xs font-medium text-foreground tabular-nums">
                              {String(v)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>

                    <div className="flex flex-col gap-2">
                      <h3 className="text-[11px] font-medium text-muted-foreground">
                        Called Stubs ({report.calledStubs.length})
                      </h3>
                      <div className="ns-scroll max-h-56 overflow-y-auto rounded-md border border-border bg-background">
                        {report.calledStubs.length === 0 ? (
                          <p className="p-3 text-xs text-muted-foreground">No stub calls.</p>
                        ) : (
                          <Table className="font-mono text-[11px]">
                            <TableHeader className="sticky top-0 bg-card">
                              <TableRow>
                                <TableHead className="h-8 px-3 text-[11px] text-muted-foreground">
                                  Symbol
                                </TableHead>
                                <TableHead className="h-8 px-3 text-right text-[11px] text-muted-foreground">
                                  Calls
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {report.calledStubs.map((st) => (
                                <TableRow key={st.name}>
                                  <TableCell className="px-3 py-1.5 text-foreground">
                                    {st.name}
                                  </TableCell>
                                  <TableCell className="px-3 py-1.5 text-right text-muted-foreground tabular-nums">
                                    {st.count}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-medium text-muted-foreground">
                Live Console ({gameLogs.length} lines)
              </h3>
              <VirtualizedLogViewer
                lines={gameLogs}
                onClear={() => clearLogs(game.id)}
                heightClassName="h-80"
              />
            </div>
          </TabsContent>
        </Tabs>
      )}

      {/* Simple Mode Keyboard & Mouse Input Mapper Dialog */}
      <Dialog open={inputMapperOpen} onOpenChange={setInputMapperOpen}>
        <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-sm">
              Keyboard &amp; Mouse Controls — {game.displayName}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Click any binding to press a keyboard key or mouse button. Saved to{' '}
              <span className="font-mono">[input_profile]</span> in{' '}
              <span className="font-mono">xcl.toml</span>.
            </DialogDescription>
          </DialogHeader>

          <div className="ns-scroll min-h-0 flex-1 overflow-y-auto pr-1">
            <InputProfileEditor
              embedded
              value={structuredDraft.input_profile}
              onChange={(next) => setStructuredDraft((d) => ({ ...d, input_profile: next }))}
            />
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setInputMapperOpen(false)}>
              Close
            </Button>
            <Button
              size="sm"
              disabled={savingToml}
              onClick={() =>
                void saveStructuredConfig(structuredDraft).then(() => setInputMapperOpen(false))
              }
            >
              {savingToml ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Save data-icon="inline-start" />
              )}
              <span>{savingToml ? 'Saving...' : 'Save Controls'}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Clear Cache Confirmation (shadcn AlertDialog) */}
      <AlertDialog
        open={clearCacheOpen}
        onOpenChange={(open) => {
          if (!open && clearingScope === null) setClearCacheOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-sm">Clear XCL Shader Cache?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Translated DXIL shaders and driver pipelines will rebuild on next boot. Clearing stale
              caches resolves infinite loading stalls or graphics corruption after updating XCL or
              GPU drivers. Game files and saves are untouched.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel size="sm" disabled={clearingScope !== null}>
              Cancel
            </AlertDialogCancel>
            <Button
              variant="secondary"
              size="sm"
              disabled={clearingScope !== null}
              onClick={() => void handleClearCache('dxil')}
            >
              {clearingScope === 'dxil' ? <Spinner data-icon="inline-start" /> : null}
              <span>{clearingScope === 'dxil' ? 'Clearing DXIL...' : 'DXIL Only'}</span>
            </Button>
            <Button
              variant="destructiveSolid"
              size="sm"
              disabled={clearingScope !== null}
              onClick={() => void handleClearCache('all')}
            >
              {clearingScope === 'all' ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Trash2 data-icon="inline-start" />
              )}
              <span>
                {clearingScope === 'all'
                  ? 'Clearing...'
                  : `Clear All (${
                      loadingCache && !cacheInfo
                        ? 'Calculating...'
                        : formatBytes(cacheInfo?.totalBytes ?? 0)
                    })`}
              </span>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <NvidiaDxCacheResetDialog
        open={nvidiaResetOpen}
        onOpenChange={setNvidiaResetOpen}
        cacheInfo={cacheInfo}
        titleKey={game.titleKey}
        onCompleted={setCacheInfo}
      />

      <PresetEditorDialog
        open={savePresetOpen}
        onOpenChange={setSavePresetOpen}
        mode="create"
        initialPreset={currentAsPresetInitial}
      />
    </div>
  );
}
