import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { app, dialog } from 'electron';
import {
  SaveXclPresetInputSchema,
  XclPresetSchema,
  type GameEntry,
  type LauncherSettings,
  type SaveXclPresetInput,
  type XclPreset
} from '@shared/types';
import { readXclGameConfig, store, writeXclGameConfig } from './store';

export const BUILTIN_NVIDIA_8GB_PRESET_ID = 'builtin-nvidia-8gb-stability';

const BUILTIN_PRESETS: XclPreset[] = [
  {
    id: BUILTIN_NVIDIA_8GB_PRESET_ID,
    name: '8 GB NVIDIA Stability (Series S / Direct DXIL)',
    description:
      'Tuned for 8 GB NVIDIA GPUs: Lockhart (Series S) profile, Direct DXIL for all stages, 16 UMA windows, 512 MB coherent window, lazy sparse/mip VRAM allocation, 100 ms PSO frame waits, Wave64 spin cap (2^14), DRED crash diagnostics, and automatic 4 GB NVIDIA DXCache reset.',
    builtIn: true,
    createdAt: '2026-12-02T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
    tomlOverrides: {
      console_type: 'lockhart'
    },
    envVars: {
      XCL_NETWORK: '0',
      XCL_HEAP_WINDOWS: '1',
      XCL_UMA_WINDOWS: '16',
      XCL_TEXTURE_SAFE_READ: '1',
      XCL_WATCH_HOT_MS: '60000',
      XCL_ACTIVITY: '1',
      XCL_DEVICE_TYPE: 'lockhart',
      XCL_SPARSE_LAZY: '1',
      XCL_TEXTURE_LEVEL_PAGES: '1',
      XCL_GFX_PSO_WAIT_MS: '100',
      XCL_CS_PSO_WAIT_MS: '100',
      XCL_PSO_IMAGE_SKIP: '1',
      XCL_COPY_THREADS: '8',
      XCL_PSO_DISK_CACHE_MIN_MS: '0',
      XCL_HUGE_PSO_CONCURRENCY: '1',
      XCL_TWO_PASS_MB: '1024',
      XCL_WATCH_TRAP: '1',
      XCL_COHERENT_MB: '512',
      XCL_TWO_PASS_OWN_ARGS: '1',
      XCL_DIRECT_DXIL: 'all',
      XCL_WAVE64_SPIN_LOG2: '14',
      XCL_GPU_TIMES: '4,slow',
      XCL_TITLE_PRIORITIES: '1',
      XCL_DRED: '1',
      XCL_MEM_TRACE: '1',
      XCL_COHERENT_POLL: '0',
      XCL_COHERENT_HEAP_WINDOWS: '258',
      XCL_SPIN_STATS: '2'
    },
    unsetEnvVars: [
      'XCL_RUN_SECONDS',
      'XCL_FRAME_DUMP',
      'XCL_FRAME_DUMP_FULL',
      'XCL_PRESS_AT',
      'XCL_PRESS_A_AT',
      'XCL_THREAD_DUMP_AT',
      'XCL_VRAM_ARENAS',
      'XCL_UMA_SHADOW',
      'XCL_COHERENT_HEAPS',
      'XCL_PSO_PRELOAD',
      'XCL_LAZY_COMPUTE',
      'XCL_LAZY_PSO',
      'XCL_DIRECT_SPLIT_INSTRUCTIONS',
      'XCL_PIPELINE_THREADS',
      'XCL_DXC_THREADS',
      'XCL_PREPARE',
      'XCL_PREPARE_ALL',
      'XCL_STOP_FILE'
    ],
    autoResetNvidiaDxCacheGb: 4
  }
];

interface PresetsFile {
  version: number;
  presets: XclPreset[];
}

class PresetStore {
  private presets: XclPreset[] = [];
  private loaded = false;

  private get filePath(): string {
    return path.join(app.getPath('userData'), 'presets.json');
  }

  private async persist(): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    const payload: PresetsFile = {
      version: 1,
      presets: this.presets
    };
    const tmp = `${this.filePath}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(payload, null, 2), 'utf-8');
    await fs.rename(tmp, this.filePath);
  }

  async load(): Promise<void> {
    if (this.loaded) return;
    let parsedPresets: XclPreset[] = [];
    let fileExists = false;

    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      fileExists = true;
      const json = JSON.parse(raw) as Partial<PresetsFile> | unknown[];
      const list = Array.isArray(json) ? json : Array.isArray(json.presets) ? json.presets : [];
      for (const item of list) {
        const checked = XclPresetSchema.safeParse(item);
        if (checked.success) {
          parsedPresets.push(checked.data);
        }
      }
    } catch {
      parsedPresets = [];
    }

    // Ensure built-in presets exist on first run (without overwriting user edits to them)
    let modified = !fileExists;
    for (const builtin of BUILTIN_PRESETS) {
      if (!parsedPresets.some((p) => p.id === builtin.id)) {
        parsedPresets.unshift({ ...builtin });
        modified = true;
      }
    }

    this.presets = parsedPresets;
    this.loaded = true;
    if (modified) {
      await this.persist();
    }
  }

  async list(): Promise<XclPreset[]> {
    await this.load();
    return this.presets.map((p) => ({ ...p }));
  }

  async getById(id: string): Promise<XclPreset | undefined> {
    await this.load();
    return this.presets.find((p) => p.id === id);
  }

  async save(input: SaveXclPresetInput): Promise<XclPreset[]> {
    await this.load();
    const now = new Date().toISOString();
    const cleanedEnv: Record<string, string> = {};
    for (const [k, v] of Object.entries(input.envVars)) {
      const tk = k.trim();
      if (tk.length > 0) cleanedEnv[tk] = v;
    }
    const cleanedUnset = Array.from(
      new Set(input.unsetEnvVars.map((k) => k.trim()).filter((k) => k.length > 0))
    );

    const existingIdx = input.id ? this.presets.findIndex((p) => p.id === input.id) : -1;

    if (existingIdx >= 0) {
      const prev = this.presets[existingIdx];
      if (prev) {
        this.presets[existingIdx] = XclPresetSchema.parse({
          ...prev,
          name: input.name.trim(),
          description: input.description.trim(),
          tomlOverrides: input.tomlOverrides,
          envVars: cleanedEnv,
          unsetEnvVars: cleanedUnset,
          launchArgs: input.launchArgs,
          autoResetNvidiaDxCacheGb: input.autoResetNvidiaDxCacheGb,
          updatedAt: now
        });
      }
    } else {
      const next = XclPresetSchema.parse({
        id: input.id || crypto.randomUUID(),
        name: input.name.trim(),
        description: input.description.trim(),
        builtIn: false,
        createdAt: now,
        updatedAt: now,
        tomlOverrides: input.tomlOverrides,
        envVars: cleanedEnv,
        unsetEnvVars: cleanedUnset,
        launchArgs: input.launchArgs,
        autoResetNvidiaDxCacheGb: input.autoResetNvidiaDxCacheGb
      });
      this.presets.push(next);
    }

    await this.persist();
    return this.list();
  }

  async remove(id: string): Promise<XclPreset[]> {
    await this.load();
    const target = this.presets.find((p) => p.id === id);
    if (!target) return this.list();
    if (target.builtIn) {
      // Reset built-in preset back to stock definition instead of deleting
      const stock = BUILTIN_PRESETS.find((b) => b.id === id);
      if (stock) {
        this.presets = this.presets.map((p) => (p.id === id ? { ...stock } : p));
      }
    } else {
      this.presets = this.presets.filter((p) => p.id !== id);
    }
    await this.persist();
    return this.list();
  }

  async importMany(rawCandidates: unknown[]): Promise<{ importedCount: number; presets: XclPreset[] }> {
    await this.load();
    const now = new Date().toISOString();
    let importedCount = 0;

    for (const item of rawCandidates) {
      const parsed = SaveXclPresetInputSchema.safeParse(item);
      if (!parsed.success) continue;

      const data = parsed.data;
      const incomingId = data.id;
      const collidesWithBuiltIn = incomingId
        ? BUILTIN_PRESETS.some((b) => b.id === incomingId)
        : false;
      const finalId =
        incomingId && !collidesWithBuiltIn ? incomingId : crypto.randomUUID();

      const cleanedEnv: Record<string, string> = {};
      for (const [k, v] of Object.entries(data.envVars)) {
        const tk = k.trim();
        if (tk.length > 0) cleanedEnv[tk] = v;
      }
      const cleanedUnset = Array.from(
        new Set(data.unsetEnvVars.map((k) => k.trim()).filter((k) => k.length > 0))
      );

      const candidate = XclPresetSchema.parse({
        id: finalId,
        name: collidesWithBuiltIn ? `${data.name.trim()} (Imported)` : data.name.trim(),
        description: data.description.trim(),
        builtIn: false,
        createdAt: now,
        updatedAt: now,
        tomlOverrides: data.tomlOverrides,
        envVars: cleanedEnv,
        unsetEnvVars: cleanedUnset,
        launchArgs: data.launchArgs,
        autoResetNvidiaDxCacheGb: data.autoResetNvidiaDxCacheGb
      });

      const existingIdx = this.presets.findIndex((p) => p.id === finalId);
      if (existingIdx >= 0) {
        this.presets[existingIdx] = candidate;
      } else {
        this.presets.push(candidate);
      }
      importedCount += 1;
    }

    if (importedCount > 0) {
      await this.persist();
    }
    return { importedCount, presets: await this.list() };
  }
}

export const presetStore = new PresetStore();

function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'preset';
}

export async function exportPresetsToFile(presetId?: string): Promise<string | null> {
  const all = await presetStore.list();
  const target = presetId ? all.find((p) => p.id === presetId) : undefined;
  if (presetId && !target) {
    throw new Error('Preset not found.');
  }

  const defaultPath = target
    ? `nightsecond-preset-${slugify(target.name)}.json`
    : 'nightsecond-presets.json';

  const result = await dialog.showSaveDialog({
    title: target ? `Export Preset — ${target.name}` : 'Export All Nightsecond Presets',
    defaultPath,
    filters: [{ name: 'JSON Preset File', extensions: ['json'] }]
  });

  if (result.canceled || !result.filePath) return null;

  const payload = target
    ? {
        exportedBy: 'Nightsecond',
        version: 1,
        exportedAt: new Date().toISOString(),
        preset: target
      }
    : {
        exportedBy: 'Nightsecond',
        version: 1,
        exportedAt: new Date().toISOString(),
        presets: all
      };

  await fs.writeFile(result.filePath, JSON.stringify(payload, null, 2), 'utf-8');
  return result.filePath;
}

export async function importPresetsFromFile(): Promise<{
  importedCount: number;
  filePath: string | null;
  presets: XclPreset[];
}> {
  const result = await dialog.showOpenDialog({
    title: 'Import Nightsecond Preset(s) JSON',
    properties: ['openFile'],
    filters: [{ name: 'JSON Preset File', extensions: ['json'] }]
  });

  if (result.canceled || !result.filePaths[0]) {
    return { importedCount: 0, filePath: null, presets: await presetStore.list() };
  }

  const filePath = result.filePaths[0];
  const raw = await fs.readFile(filePath, 'utf-8');
  const parsed = JSON.parse(raw) as unknown;

  let candidates: unknown[] = [];
  if (Array.isArray(parsed)) {
    candidates = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const rec = parsed as Record<string, unknown>;
    if (Array.isArray(rec.presets)) {
      candidates = rec.presets;
    } else if (rec.preset && typeof rec.preset === 'object') {
      candidates = [rec.preset];
    } else {
      candidates = [rec];
    }
  }

  const { importedCount, presets } = await presetStore.importMany(candidates);
  if (importedCount === 0) {
    throw new Error('No valid Nightsecond presets found in the selected JSON file.');
  }

  return { importedCount, filePath, presets };
}

export async function applyPresetToGame(gameId: string, presetId: string): Promise<GameEntry> {
  const [game, preset] = await Promise.all([
    store.getGameById(gameId),
    presetStore.getById(presetId)
  ]);
  if (!game) throw new Error('Game not found.');
  if (!preset) throw new Error('Preset not found.');

  const nextEnv: Record<string, string> = { ...game.envOverrides };
  for (const unsetKey of preset.unsetEnvVars) {
    delete nextEnv[unsetKey];
  }
  for (const [k, v] of Object.entries(preset.envVars)) {
    nextEnv[k] = v;
  }

  const updatedGame = await store.updateGameOverride({
    gameId,
    envOverrides: nextEnv,
    unsetEnvKeys: preset.unsetEnvVars,
    activePresetId: preset.id,
    autoResetNvidiaDxCacheGb: preset.autoResetNvidiaDxCacheGb,
    ...(preset.launchArgs !== undefined ? { launchArgs: preset.launchArgs } : {})
  });

  // Apply optional xcl.toml overrides non-destructively
  const toml = preset.tomlOverrides;
  if (
    toml.console_type !== undefined ||
    toml.log_level !== undefined ||
    toml.keyboard_mouse !== undefined ||
    toml.mouse_sensitivity !== undefined
  ) {
    const existingCfg = await readXclGameConfig(game.titleKey);
    await writeXclGameConfig({
      titleKey: game.titleKey,
      mode: 'structured',
      structured: {
        ...existingCfg.structured,
        ...(toml.console_type !== undefined ? { console_type: toml.console_type } : {}),
        ...(toml.log_level !== undefined ? { log_level: toml.log_level } : {}),
        ...(toml.keyboard_mouse !== undefined ? { keyboard_mouse: toml.keyboard_mouse } : {}),
        ...(toml.mouse_sensitivity !== undefined
          ? { mouse_sensitivity: toml.mouse_sensitivity }
          : {})
      }
    });
  }

  return updatedGame;
}

export async function applyPresetGlobally(presetId: string): Promise<LauncherSettings> {
  const [settings, preset] = await Promise.all([
    store.getSettings(),
    presetStore.getById(presetId)
  ]);
  if (!preset) throw new Error('Preset not found.');

  const nextEnv: Record<string, string> = { ...settings.globalEnvOverrides };
  for (const unsetKey of preset.unsetEnvVars) {
    delete nextEnv[unsetKey];
  }
  for (const [k, v] of Object.entries(preset.envVars)) {
    nextEnv[k] = v;
  }

  return store.updateSettings({
    globalEnvOverrides: nextEnv,
    globalUnsetEnvKeys: preset.unsetEnvVars,
    autoResetNvidiaDxCacheGb: preset.autoResetNvidiaDxCacheGb,
    ...(preset.tomlOverrides.console_type !== undefined
      ? { defaultConsoleType: preset.tomlOverrides.console_type }
      : {})
  });
}
