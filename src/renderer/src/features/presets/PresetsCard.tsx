import { useState, type ReactNode } from 'react';
import {
  Check,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload
} from 'lucide-react';
import type { XclPreset } from '@shared/types';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card';
import { Spinner } from '@renderer/components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip';
import { useLauncherStore } from '@renderer/stores/useLauncherStore';
import { PresetEditorDialog } from './PresetEditorDialog';

export function PresetsCard(): ReactNode {
  const presets = useLauncherStore((s) => s.presets);
  const deletePreset = useLauncherStore((s) => s.deletePreset);
  const applyPresetGlobally = useLauncherStore((s) => s.applyPresetGlobally);
  const exportPresets = useLauncherStore((s) => s.exportPresets);
  const importPresets = useLauncherStore((s) => s.importPresets);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<'create' | 'edit'>('create');
  const [editingPreset, setEditingPreset] = useState<XclPreset | undefined>(undefined);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);

  const openCreate = (): void => {
    setEditorMode('create');
    setEditingPreset(undefined);
    setEditorOpen(true);
  };

  const openEdit = (preset: XclPreset): void => {
    setEditorMode('edit');
    setEditingPreset(preset);
    setEditorOpen(true);
  };

  const handleApplyGlobal = async (presetId: string): Promise<void> => {
    setApplyingId(presetId);
    try {
      await applyPresetGlobally(presetId);
    } finally {
      setApplyingId(null);
    }
  };

  const handleDelete = async (presetId: string): Promise<void> => {
    setDeletingId(presetId);
    try {
      await deletePreset(presetId);
    } finally {
      setDeletingId(null);
    }
  };

  const handleImport = async (): Promise<void> => {
    setImporting(true);
    try {
      await importPresets();
    } finally {
      setImporting(false);
    }
  };

  const handleExport = async (presetId?: string): Promise<void> => {
    setExportingId(presetId ?? '__all__');
    try {
      await exportPresets(presetId);
    } finally {
      setExportingId(null);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-1.5">
              <Sparkles className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Launch Presets</span>
            </CardTitle>
            <CardDescription>
              Saved in JSON (<span className="font-mono">presets.json</span>). Apply per title or
              globally, and share via JSON export/import.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={importing}
              onClick={() => void handleImport()}
            >
              {importing ? <Spinner data-icon="inline-start" /> : <Upload data-icon="inline-start" />}
              <span>{importing ? 'Importing...' : 'Import JSON'}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={exportingId !== null || presets.length === 0}
              onClick={() => void handleExport()}
            >
              {exportingId === '__all__' ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Download data-icon="inline-start" />
              )}
              <span>Export All</span>
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus data-icon="inline-start" />
              <span>New Preset</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {presets.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
              No launch presets saved yet. Create one or import a preset JSON file.
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {presets.map((preset) => {
                const envCount = Object.keys(preset.envVars).length;
                const unsetCount = preset.unsetEnvVars.length;
                const isApplying = applyingId === preset.id;
                const isDeleting = deletingId === preset.id;
                const isExporting = exportingId === preset.id;

                return (
                  <li
                    key={preset.id}
                    className="flex flex-col gap-2 rounded-md border border-border bg-background p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-medium text-foreground">{preset.name}</span>
                          {preset.builtIn ? <Badge variant="default">Built-in</Badge> : null}
                          {preset.tomlOverrides.console_type ? (
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {preset.tomlOverrides.console_type}
                            </Badge>
                          ) : null}
                          <Badge variant="secondary" className="font-mono text-[10px] tabular-nums">
                            {envCount} env
                          </Badge>
                          {unsetCount > 0 ? (
                            <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                              {unsetCount} unset
                            </Badge>
                          ) : null}
                          {preset.autoResetNvidiaDxCacheGb !== null &&
                          preset.autoResetNvidiaDxCacheGb > 0 ? (
                            <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                              NV DXCache ≥ {preset.autoResetNvidiaDxCacheGb} GB
                            </Badge>
                          ) : null}
                        </div>
                        {preset.description ? (
                          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                            {preset.description}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="xs"
                          disabled={applyingId !== null}
                          onClick={() => void handleApplyGlobal(preset.id)}
                        >
                          {isApplying ? (
                            <Spinner data-icon="inline-start" />
                          ) : (
                            <Check data-icon="inline-start" />
                          )}
                          <span>{isApplying ? 'Applying...' : 'Apply Globally'}</span>
                        </Button>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="iconSm"
                              aria-label={`Edit ${preset.name}`}
                              onClick={() => openEdit(preset)}
                            >
                              <Pencil />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Edit preset</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="outline"
                              size="iconSm"
                              disabled={exportingId !== null}
                              aria-label={`Export ${preset.name} to JSON`}
                              onClick={() => void handleExport(preset.id)}
                            >
                              {isExporting ? <Spinner /> : <Download />}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Export JSON</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="iconSm"
                              disabled={isDeleting}
                              aria-label={
                                preset.builtIn
                                  ? `Reset ${preset.name} to stock`
                                  : `Delete ${preset.name}`
                              }
                              onClick={() => void handleDelete(preset.id)}
                            >
                              {isDeleting ? (
                                <Spinner />
                              ) : preset.builtIn ? (
                                <RotateCcw />
                              ) : (
                                <Trash2 />
                              )}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            {preset.builtIn ? 'Reset built-in preset to stock' : 'Delete preset'}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <PresetEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        mode={editorMode}
        initialPreset={editingPreset}
      />
    </>
  );
}
