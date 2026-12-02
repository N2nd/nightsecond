import fs from 'node:fs/promises';
import path from 'node:path';
import { app } from 'electron';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import {
  GameEntrySchema,
  LauncherSettingsSchema,
  PersistedSessionSchema,
  XclTomlStructuredSchema,
  type GameEntry,
  type GameOverridePatch,
  type LauncherSettings,
  type PersistedSession,
  type SaveXclTomlInput,
  type XclGameConfigPayload,
  type XclTomlStructured
} from '@shared/types';
import { resolveTitleDataDir, resolveTitleTomlPath } from './paths';

interface PersistedState {
  settings: LauncherSettings;
  games: Record<string, GameEntry>;
  activeSessions: Record<string, PersistedSession>;
}

const DEFAULT_SETTINGS: LauncherSettings = LauncherSettingsSchema.parse({});

class NightsecondStore {
  private state: PersistedState = {
    settings: { ...DEFAULT_SETTINGS },
    games: {},
    activeSessions: {}
  };
  private loaded = false;
  private persistChain: Promise<void> = Promise.resolve();

  private get storePath(): string {
    return path.join(app.getPath('userData'), 'nightsecond.json');
  }

  async load(): Promise<void> {
    if (this.loaded) return;
    try {
      const raw = await fs.readFile(this.storePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const settings = LauncherSettingsSchema.parse(parsed.settings ?? {});
      const games: Record<string, GameEntry> = {};
      if (parsed.games && typeof parsed.games === 'object') {
        for (const [id, value] of Object.entries(parsed.games)) {
          const checked = GameEntrySchema.safeParse(value);
          if (checked.success) {
            games[id] = checked.data;
          }
        }
      }
      const activeSessions: Record<string, PersistedSession> = {};
      if (parsed.activeSessions && typeof parsed.activeSessions === 'object') {
        for (const [id, value] of Object.entries(parsed.activeSessions)) {
          const checked = PersistedSessionSchema.safeParse(value);
          if (checked.success) {
            activeSessions[id] = checked.data;
          }
        }
      }
      this.state = { settings, games, activeSessions };
    } catch {
      this.state = { settings: { ...DEFAULT_SETTINGS }, games: {}, activeSessions: {} };
    }
    this.loaded = true;
  }

  private async persist(): Promise<void> {
    const writeOp = async (): Promise<void> => {
      const dir = path.dirname(this.storePath);
      await fs.mkdir(dir, { recursive: true });
      const tmp = `${this.storePath}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(this.state, null, 2), 'utf-8');
      await fs.rename(tmp, this.storePath);
    };
    const next = this.persistChain.then(writeOp, writeOp);
    this.persistChain = next.catch(() => undefined);
    return next;
  }

  async getSettings(): Promise<LauncherSettings> {
    await this.load();
    return this.state.settings;
  }

  async updateSettings(patch: Partial<LauncherSettings>): Promise<LauncherSettings> {
    await this.load();
    const next = LauncherSettingsSchema.parse({
      ...this.state.settings,
      ...patch
    });
    // Ensure at most one default build; if builds exist and none is default, mark first as default.
    if (next.xclBuilds.length > 0 && !next.xclBuilds.some((b) => b.isDefault)) {
      const first = next.xclBuilds[0];
      if (first) first.isDefault = true;
    }
    this.state.settings = next;
    await this.persist();
    return next;
  }

  async getGames(): Promise<GameEntry[]> {
    await this.load();
    return Object.values(this.state.games);
  }

  async getGameById(gameId: string): Promise<GameEntry | undefined> {
    await this.load();
    return this.state.games[gameId];
  }

  async upsertGames(scanned: GameEntry[], pruneMissingFromRoots?: string[]): Promise<GameEntry[]> {
    await this.load();
    const scannedById = new Map<string, GameEntry>();

    for (const entry of scanned) {
      const prev = this.state.games[entry.id];
      const merged: GameEntry = prev
        ? {
            ...entry,
            selectedExecutable: prev.selectedExecutable ?? entry.selectedExecutable,
            lastPlayedAt: prev.lastPlayedAt,
            playtimeSeconds: prev.playtimeSeconds,
            favorite: prev.favorite,
            xclBuildId: prev.xclBuildId,
            launchArgs: prev.launchArgs,
            envOverrides: prev.envOverrides,
            unsetEnvKeys: prev.unsetEnvKeys,
            activePresetId: prev.activePresetId,
            autoResetNvidiaDxCacheGb: prev.autoResetNvidiaDxCacheGb,
            customCoverPath: prev.customCoverPath
          }
        : entry;
      this.state.games[entry.id] = merged;
      scannedById.set(entry.id, merged);
    }

    if (pruneMissingFromRoots) {
      const manualSet = new Set(this.state.settings.manualGameDirs.map((d) => path.resolve(d)));
      for (const [id, game] of Object.entries(this.state.games)) {
        if (scannedById.has(id)) continue;
        const resolved = path.resolve(game.installDir);
        if (manualSet.has(resolved)) continue;
        const inPrunedRoot = pruneMissingFromRoots.some((root) => {
          const r = path.resolve(root);
          return resolved === r || resolved.startsWith(`${r}${path.sep}`);
        });
        if (inPrunedRoot) {
          delete this.state.games[id];
        }
      }
    }

    await this.persist();
    return Object.values(this.state.games);
  }

  async updateGameOverride(patch: GameOverridePatch): Promise<GameEntry> {
    await this.load();
    const existing = this.state.games[patch.gameId];
    if (!existing) {
      throw new Error(`Game not found: ${patch.gameId}`);
    }
    const updated: GameEntry = {
      ...existing,
      ...(patch.selectedExecutable !== undefined
        ? { selectedExecutable: patch.selectedExecutable }
        : {}),
      ...(patch.favorite !== undefined ? { favorite: patch.favorite } : {}),
      ...(patch.xclBuildId !== undefined ? { xclBuildId: patch.xclBuildId } : {}),
      ...(patch.launchArgs !== undefined ? { launchArgs: patch.launchArgs } : {}),
      ...(patch.envOverrides !== undefined ? { envOverrides: patch.envOverrides } : {}),
      ...(patch.unsetEnvKeys !== undefined ? { unsetEnvKeys: patch.unsetEnvKeys } : {}),
      ...(patch.activePresetId !== undefined ? { activePresetId: patch.activePresetId } : {}),
      ...(patch.autoResetNvidiaDxCacheGb !== undefined
        ? { autoResetNvidiaDxCacheGb: patch.autoResetNvidiaDxCacheGb }
        : {}),
      ...(patch.customCoverPath !== undefined
        ? { customCoverPath: patch.customCoverPath ?? undefined }
        : {})
    };
    this.state.games[patch.gameId] = updated;
    await this.persist();
    return updated;
  }

  async recordPlaySession(gameId: string, durationSeconds: number): Promise<void> {
    await this.load();
    const existing = this.state.games[gameId];
    if (!existing) return;
    existing.lastPlayedAt = new Date().toISOString();
    existing.playtimeSeconds = Math.max(0, existing.playtimeSeconds + Math.round(durationSeconds));
    await this.persist();
  }

  async removeGame(gameId: string): Promise<void> {
    await this.load();
    const existing = this.state.games[gameId];
    if (existing) {
      const resolved = path.resolve(existing.installDir);
      this.state.settings.manualGameDirs = this.state.settings.manualGameDirs.filter(
        (d) => path.resolve(d) !== resolved
      );
      delete this.state.games[gameId];
      await this.persist();
    }
  }

  async getPersistedSessions(): Promise<PersistedSession[]> {
    await this.load();
    return Object.values(this.state.activeSessions);
  }

  async upsertPersistedSession(session: PersistedSession): Promise<void> {
    await this.load();
    this.state.activeSessions[session.gameId] = session;
    await this.persist();
  }

  async removePersistedSession(gameId: string): Promise<void> {
    await this.load();
    if (this.state.activeSessions[gameId]) {
      delete this.state.activeSessions[gameId];
      await this.persist();
    }
  }
}

export const store = new NightsecondStore();

function extractStructuredToml(doc: Record<string, unknown>): XclTomlStructured {
  const candidate: Record<string, unknown> = {};
  if (doc.console_type === 'anaconda' || doc.console_type === 'lockhart') {
    candidate.console_type = doc.console_type;
  }
  if (typeof doc.gamertag === 'string') candidate.gamertag = doc.gamertag;
  if (typeof doc.log_level === 'string') candidate.log_level = doc.log_level;
  if (typeof doc.keyboard_mouse === 'boolean') candidate.keyboard_mouse = doc.keyboard_mouse;
  if (typeof doc.mouse_sensitivity === 'number') {
    candidate.mouse_sensitivity = doc.mouse_sensitivity;
  }
  if (isPlainRecord(doc.mounts)) {
    candidate.mounts = toStringRecord(doc.mounts);
  }
  if (isPlainRecord(doc.dll_aliases)) {
    candidate.dll_aliases = toStringRecord(doc.dll_aliases);
  }
  if (isPlainRecord(doc.stub_overrides)) {
    candidate.stub_overrides = toPrimitiveRecord(doc.stub_overrides);
  }
  if (isPlainRecord(doc.input_profile)) {
    candidate.input_profile = toInputProfileRecord(doc.input_profile);
  }
  return XclTomlStructuredSchema.parse(candidate);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toStringRecord(obj: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

function toPrimitiveRecord(
  obj: Record<string, unknown>
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = v;
    }
  }
  return out;
}

function toInputProfileRecord(
  obj: Record<string, unknown>
): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string') {
      out[k] = v;
    } else if (Array.isArray(v)) {
      out[k] = v.filter((item): item is string => typeof item === 'string');
    }
  }
  return out;
}

export async function readXclGameConfig(titleKey: string): Promise<XclGameConfigPayload> {
  const settings = await store.getSettings();
  const tomlPath = resolveTitleTomlPath(settings, titleKey);

  try {
    const rawToml = await fs.readFile(tomlPath, 'utf-8');
    const parsed = parseToml(rawToml) as Record<string, unknown>;
    return {
      titleKey,
      tomlPath,
      exists: true,
      structured: extractStructuredToml(parsed),
      rawToml
    };
  } catch (err) {
    const isNotFound = (err as NodeJS.ErrnoException)?.code === 'ENOENT';
    if (!isNotFound) {
      // File exists but might have invalid TOML — return raw text so user can fix it in Advanced Mode.
      const fallbackRaw = await fs.readFile(tomlPath, 'utf-8').catch(() => '');
      return {
        titleKey,
        tomlPath,
        exists: fallbackRaw.length > 0,
        structured: {
          console_type: settings.defaultConsoleType,
          gamertag: settings.defaultGamertag
        },
        rawToml: fallbackRaw
      };
    }

    const defaults: XclTomlStructured = {
      console_type: settings.defaultConsoleType,
      gamertag: settings.defaultGamertag,
      keyboard_mouse: true,
      mouse_sensitivity: 1.0
    };
    return {
      titleKey,
      tomlPath,
      exists: false,
      structured: defaults,
      rawToml: stringifyToml(defaults as Record<string, unknown>)
    };
  }
}

export async function writeXclGameConfig(input: SaveXclTomlInput): Promise<XclGameConfigPayload> {
  const settings = await store.getSettings();
  const dir = resolveTitleDataDir(settings, input.titleKey);
  const tomlPath = resolveTitleTomlPath(settings, input.titleKey);
  await fs.mkdir(dir, { recursive: true });

  let nextRaw: string;

  if (input.mode === 'raw') {
    const candidateRaw = input.rawToml ?? '';
    // Validate TOML syntax before touching disk
    parseToml(candidateRaw);
    nextRaw = candidateRaw;
  } else {
    // Non-destructive merge: load any existing unknown keys from disk, apply structured changes
    let baseDoc: Record<string, unknown> = {};
    try {
      const existingRaw = await fs.readFile(tomlPath, 'utf-8');
      baseDoc = parseToml(existingRaw) as Record<string, unknown>;
    } catch {
      baseDoc = {};
    }

    const s = input.structured ?? {};
    const merged: Record<string, unknown> = { ...baseDoc };

    const assignOrDelete = (key: string, val: unknown): void => {
      if (
        val === undefined ||
        val === '' ||
        (isPlainRecord(val) && Object.keys(val).length === 0)
      ) {
        delete merged[key];
      } else {
        merged[key] = val;
      }
    };

    assignOrDelete('console_type', s.console_type);
    assignOrDelete('gamertag', s.gamertag);
    assignOrDelete('log_level', s.log_level);
    if (s.keyboard_mouse !== undefined) {
      merged.keyboard_mouse = s.keyboard_mouse;
    }
    if (s.mouse_sensitivity !== undefined) {
      merged.mouse_sensitivity = Number(s.mouse_sensitivity.toFixed(2));
    }
    assignOrDelete('mounts', s.mounts);
    assignOrDelete('dll_aliases', s.dll_aliases);
    assignOrDelete('stub_overrides', s.stub_overrides);
    assignOrDelete('input_profile', s.input_profile);

    nextRaw = stringifyToml(merged);
  }

  const tmp = `${tomlPath}.tmp`;
  await fs.writeFile(tmp, nextRaw, 'utf-8');
  await fs.rename(tmp, tomlPath);

  return readXclGameConfig(input.titleKey);
}
