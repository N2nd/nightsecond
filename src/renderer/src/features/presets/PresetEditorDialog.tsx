import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Plus, Save } from 'lucide-react';
import type { ConsoleType, SaveXclPresetInput, XclPreset } from '@shared/types';
import { XCL_ENV_CATALOG } from '@shared/xcl-env-catalog';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select';
import { Spinner } from '@renderer/components/ui/spinner';
import { Textarea } from '@renderer/components/ui/textarea';
import { KeyValueEditor } from '@renderer/features/game-detail/KeyValueEditor';
import { useLauncherStore } from '@renderer/stores/useLauncherStore';

const UNSET_OPTION = '__inherit__';

export interface PresetEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  initialPreset?: Partial<SaveXclPresetInput> & { id?: string; builtIn?: boolean };
  onSaved?: (presets: XclPreset[]) => void;
}

function parseUnsetList(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\r\n,;\s]+/)
        .map((token) => token.trim())
        .filter((token) => token.length > 0)
    )
  );
}

export function PresetEditorDialog({
  open,
  onOpenChange,
  mode,
  initialPreset,
  onSaved
}: PresetEditorDialogProps): ReactNode {
  const savePreset = useLauncherStore((s) => s.savePreset);
  const notify = useLauncherStore((s) => s.notify);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [consoleType, setConsoleType] = useState<string>(UNSET_OPTION);
  const [logLevel, setLogLevel] = useState<string>(UNSET_OPTION);
  const [launchArgs, setLaunchArgs] = useState('');
  const [autoResetGb, setAutoResetGb] = useState('');
  const [envVars, setEnvVars] = useState<Record<string, string>>({});
  const [unsetText, setUnsetText] = useState('');
  const [catalogSelection, setCatalogSelection] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(initialPreset?.name ?? '');
    setDescription(initialPreset?.description ?? '');
    setConsoleType(initialPreset?.tomlOverrides?.console_type ?? UNSET_OPTION);
    setLogLevel(initialPreset?.tomlOverrides?.log_level ?? UNSET_OPTION);
    setLaunchArgs(initialPreset?.launchArgs ?? '');
    setAutoResetGb(
      initialPreset?.autoResetNvidiaDxCacheGb !== null &&
        initialPreset?.autoResetNvidiaDxCacheGb !== undefined
        ? String(initialPreset.autoResetNvidiaDxCacheGb)
        : ''
    );
    setEnvVars({ ...(initialPreset?.envVars ?? {}) });
    setUnsetText((initialPreset?.unsetEnvVars ?? []).join('\n'));
    setCatalogSelection('');
  }, [open, initialPreset]);

  const unsetList = useMemo(() => parseUnsetList(unsetText), [unsetText]);
  const envCount = Object.keys(envVars).length;

  const availableCatalogSpecs = useMemo(
    () => XCL_ENV_CATALOG.filter((spec) => !(spec.key in envVars)),
    [envVars]
  );

  const handleAddFromCatalog = (): void => {
    if (!catalogSelection) return;
    const spec = XCL_ENV_CATALOG.find((item) => item.key === catalogSelection);
    if (!spec) return;
    const defaultVal =
      spec.defaultHint && spec.defaultHint !== 'unset'
        ? spec.defaultHint
        : spec.valueType === 'boolean01'
          ? '1'
          : (spec.options?.[0] ?? '');
    setEnvVars((prev) => ({ ...prev, [spec.key]: defaultVal }));
    setCatalogSelection('');
  };

  const handleSave = async (): Promise<void> => {
    const trimmedName = name.trim();
    if (!trimmedName) return;

    let parsedCap: number | null = null;
    if (autoResetGb.trim().length > 0) {
      const num = Number.parseFloat(autoResetGb);
      if (!Number.isFinite(num) || num < 0 || num > 64) {
        notify('error', 'Auto-reset NVIDIA DXCache cap must be between 0 and 64 GB.');
        return;
      }
      parsedCap = num > 0 ? num : null;
    }

    const tomlOverrides: SaveXclPresetInput['tomlOverrides'] = {
      ...(initialPreset?.tomlOverrides ?? {}),
      console_type: consoleType === UNSET_OPTION ? undefined : (consoleType as ConsoleType),
      log_level: logLevel === UNSET_OPTION ? undefined : logLevel
    };

    const payload: SaveXclPresetInput = {
      ...(mode === 'edit' && initialPreset?.id ? { id: initialPreset.id } : {}),
      name: trimmedName,
      description: description.trim(),
      tomlOverrides,
      envVars,
      unsetEnvVars: unsetList,
      launchArgs: launchArgs.trim().length > 0 ? launchArgs.trim() : undefined,
      autoResetNvidiaDxCacheGb: parsedCap
    };

    setSaving(true);
    try {
      const updated = await savePreset(payload);
      onSaved?.(updated);
      onOpenChange(false);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-sm">
            {mode === 'edit' ? `Edit Preset — ${initialPreset?.name ?? ''}` : 'Create Launch Preset'}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Saved in JSON (<span className="font-mono">presets.json</span>). Captures XCL
            environment variables, unset variables, console profile, and automatic NVIDIA DXCache
            rotation.
          </DialogDescription>
        </DialogHeader>

        <div className="ns-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
          <FieldGroup className="gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field className="gap-1.5">
                <FieldLabel htmlFor="preset-name" className="text-xs text-muted-foreground">
                  Preset Name
                </FieldLabel>
                <Input
                  id="preset-name"
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. 8 GB NVIDIA Stability"
                />
              </Field>

              <Field className="gap-1.5">
                <FieldLabel htmlFor="preset-args" className="text-xs text-muted-foreground">
                  Pass-through Launch Args (optional)
                </FieldLabel>
                <Input
                  id="preset-args"
                  value={launchArgs}
                  onChange={(e) => setLaunchArgs(e.target.value)}
                  placeholder="Leave blank to keep title args"
                  className="font-mono"
                />
              </Field>
            </div>

            <Field className="gap-1.5">
              <FieldLabel htmlFor="preset-desc" className="text-xs text-muted-foreground">
                Description
              </FieldLabel>
              <Textarea
                id="preset-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes on target GPU, stability tweaks, or branch requirements..."
                className="min-h-14 resize-y text-xs"
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field className="gap-1.5">
                <FieldLabel htmlFor="preset-console" className="text-xs text-muted-foreground">
                  Hardware Target (<span className="font-mono">console_type</span>)
                </FieldLabel>
                <Select value={consoleType} onValueChange={setConsoleType}>
                  <SelectTrigger id="preset-console" size="sm" className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value={UNSET_OPTION}>Keep current</SelectItem>
                      <SelectItem value="anaconda">Xbox Series X (anaconda)</SelectItem>
                      <SelectItem value="lockhart">Xbox Series S (lockhart)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field className="gap-1.5">
                <FieldLabel htmlFor="preset-loglevel" className="text-xs text-muted-foreground">
                  Log Level (<span className="font-mono">log_level</span>)
                </FieldLabel>
                <Select value={logLevel} onValueChange={setLogLevel}>
                  <SelectTrigger id="preset-loglevel" size="sm" className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value={UNSET_OPTION}>Keep current</SelectItem>
                      <SelectItem value="error">error</SelectItem>
                      <SelectItem value="warn">warn</SelectItem>
                      <SelectItem value="info">info</SelectItem>
                      <SelectItem value="debug">debug</SelectItem>
                      <SelectItem value="trace">trace</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field className="gap-1.5">
                <FieldLabel htmlFor="preset-nv-cap" className="text-xs text-muted-foreground">
                  Auto-Reset NVIDIA DXCache (GB)
                </FieldLabel>
                <Input
                  id="preset-nv-cap"
                  type="number"
                  min={0}
                  max={64}
                  step={0.5}
                  value={autoResetGb}
                  onChange={(e) => setAutoResetGb(e.target.value)}
                  placeholder="Off (e.g. 4)"
                  className="font-mono"
                />
              </Field>
            </div>
          </FieldGroup>

          {/* Quick-add from XCL Env Catalog */}
          {availableCatalogSpecs.length > 0 ? (
            <div className="flex flex-wrap items-end gap-2 rounded-md border border-border bg-background p-3">
              <Field className="min-w-56 flex-1 gap-1.5">
                <FieldLabel htmlFor="preset-catalog-pick" className="text-xs text-muted-foreground">
                  Quick-add Known XCL Variable
                </FieldLabel>
                <Select value={catalogSelection} onValueChange={setCatalogSelection}>
                  <SelectTrigger
                    id="preset-catalog-pick"
                    size="sm"
                    className="w-full font-mono text-xs"
                  >
                    <SelectValue placeholder="Choose an XCL_* variable..." />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      {availableCatalogSpecs.map((spec) => (
                        <SelectItem key={spec.key} value={spec.key} className="font-mono text-xs">
                          {spec.key} — {spec.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Button
                variant="secondary"
                size="sm"
                disabled={!catalogSelection}
                onClick={handleAddFromCatalog}
              >
                <Plus data-icon="inline-start" />
                <span>Insert</span>
              </Button>
            </div>
          ) : null}

          <KeyValueEditor
            title={`Environment Variables (${envCount})`}
            description="Applied when this preset is active on a title or globally."
            keyPlaceholder="XCL_DIRECT_DXIL"
            valuePlaceholder="all"
            entries={envVars}
            onChange={setEnvVars}
          />

          <Field className="gap-1.5 rounded-md border border-border bg-background p-3">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="preset-unset" className="text-xs font-medium text-foreground">
                Environment Variables to Unset on Launch
              </FieldLabel>
              <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                {unsetList.length} unset
              </Badge>
            </div>
            <FieldDescription className="text-[11px]">
              Stripped from the inherited process environment before launch (one per line or
              comma-separated), ensuring stale shell variables don&apos;t leak into XCL.
            </FieldDescription>
            <Textarea
              id="preset-unset"
              rows={3}
              value={unsetText}
              onChange={(e) => setUnsetText(e.target.value)}
              spellCheck={false}
              placeholder={'XCL_PREPARE\nXCL_THREAD_DUMP_AT\nXCL_PSO_PRELOAD'}
              className="ns-scroll mt-1 resize-y font-mono text-xs"
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button size="sm" disabled={!name.trim() || saving} onClick={() => void handleSave()}>
            {saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" />}
            <span>{saving ? 'Saving...' : 'Save Preset'}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
