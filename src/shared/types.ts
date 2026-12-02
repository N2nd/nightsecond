import { z } from 'zod';

export const UiModeSchema = z.enum(['simple', 'advanced']);
export type UiMode = z.infer<typeof UiModeSchema>;

export const ConsoleTypeSchema = z.enum(['anaconda', 'lockhart']);
export type ConsoleType = z.infer<typeof ConsoleTypeSchema>;

export const ViewLayoutSchema = z.enum(['grid', 'list']);
export type ViewLayout = z.infer<typeof ViewLayoutSchema>;

export const SortBySchema = z.enum(['name', 'lastPlayed', 'playtime', 'size']);
export type SortBy = z.infer<typeof SortBySchema>;

export const CloseBehaviorSchema = z.enum(['quit', 'tray-when-running', 'tray-always']);
export type CloseBehavior = z.infer<typeof CloseBehaviorSchema>;

export const XclBuildSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  executablePath: z.string().min(1),
  sourceDir: z.string().optional(),
  notes: z.string().optional(),
  isDefault: z.boolean().default(false)
});
export type XclBuild = z.infer<typeof XclBuildSchema>;

export const GameExecutableSchema = z.object({
  name: z.string().min(1),
  id: z.string().default('Game'),
  targetDeviceFamily: z.string().optional(),
  isDevOnly: z.boolean().optional()
});
export type GameExecutable = z.infer<typeof GameExecutableSchema>;

export const GameEntrySchema = z.object({
  id: z.string().min(1),
  titleKey: z.string().min(1),
  installDir: z.string().min(1),
  identityName: z.string(),
  publisher: z.string(),
  version: z.string(),
  displayName: z.string().min(1),
  publisherDisplayName: z.string(),
  description: z.string(),
  backgroundColor: z.string().optional(),
  logoPath: z.string().optional(),
  storeLogoPath: z.string().optional(),
  splashPath: z.string().optional(),
  customCoverPath: z.string().optional(),
  executables: z.array(GameExecutableSchema),
  selectedExecutable: z.string().optional(),
  lastPlayedAt: z.string().nullable().default(null),
  playtimeSeconds: z.number().int().nonnegative().default(0),
  favorite: z.boolean().default(false),
  installSizeBytes: z.number().nonnegative().default(0),
  xclBuildId: z.string().nullable().default(null),
  launchArgs: z.string().default(''),
  envOverrides: z.record(z.string(), z.string()).default({}),
  unsetEnvKeys: z.array(z.string()).default([]),
  activePresetId: z.string().nullable().default(null),
  autoResetNvidiaDxCacheGb: z.number().min(0).max(64).nullable().default(null)
});
export type GameEntry = z.infer<typeof GameEntrySchema>;

export const GameOverridePatchSchema = z.object({
  gameId: z.string().min(1),
  selectedExecutable: z.string().optional(),
  favorite: z.boolean().optional(),
  xclBuildId: z.string().nullable().optional(),
  launchArgs: z.string().optional(),
  envOverrides: z.record(z.string(), z.string()).optional(),
  unsetEnvKeys: z.array(z.string()).optional(),
  activePresetId: z.string().nullable().optional(),
  autoResetNvidiaDxCacheGb: z.number().min(0).max(64).nullable().optional(),
  customCoverPath: z.string().nullable().optional()
});
export type GameOverridePatch = z.infer<typeof GameOverridePatchSchema>;

export const XclInputProfileValueSchema = z.union([z.array(z.string()), z.string()]);
export type XclInputProfileValue = z.infer<typeof XclInputProfileValueSchema>;

export const XclTomlStructuredSchema = z.object({
  console_type: ConsoleTypeSchema.optional(),
  gamertag: z.string().optional(),
  log_level: z.string().optional(),
  keyboard_mouse: z.boolean().optional(),
  mouse_sensitivity: z.number().min(0.1).max(10).optional(),
  mounts: z.record(z.string(), z.string()).optional(),
  dll_aliases: z.record(z.string(), z.string()).optional(),
  stub_overrides: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  input_profile: z.record(z.string(), XclInputProfileValueSchema).optional()
});
export type XclTomlStructured = z.infer<typeof XclTomlStructuredSchema>;

export interface XclGameConfigPayload {
  titleKey: string;
  tomlPath: string;
  exists: boolean;
  structured: XclTomlStructured;
  rawToml: string;
}

export const SaveXclTomlSchema = z.object({
  titleKey: z.string().min(1),
  mode: z.enum(['structured', 'raw']),
  structured: XclTomlStructuredSchema.optional(),
  rawToml: z.string().optional()
});
export type SaveXclTomlInput = z.infer<typeof SaveXclTomlSchema>;

export const DEFAULT_XCL_REPO_URL = 'https://github.com/xcl-dev/xcl.git';

export const LauncherSettingsSchema = z.object({
  uiMode: UiModeSchema.default('simple'),
  libraryRoots: z.array(z.string()).default([]),
  manualGameDirs: z.array(z.string()).default([]),
  xclBuilds: z.array(XclBuildSchema).default([]),
  xclRepoDir: z.string().nullable().default(null),
  xclRepoUrl: z.string().default(DEFAULT_XCL_REPO_URL),
  xclRepoBranch: z.string().default('main'),
  defaultConsoleType: ConsoleTypeSchema.default('anaconda'),
  defaultGamertag: z.string().default('Nightsecond'),
  xclDataDirOverride: z.string().nullable().default(null),
  shaderCacheDirOverride: z.string().nullable().default(null),
  globalEnvOverrides: z.record(z.string(), z.string()).default({}),
  globalUnsetEnvKeys: z.array(z.string()).default([]),
  autoResetNvidiaDxCacheGb: z.number().min(0).max(64).nullable().default(null),
  closeBehavior: CloseBehaviorSchema.default('quit'),
  viewLayout: ViewLayoutSchema.default('grid'),
  sortBy: SortBySchema.default('name')
});
export type LauncherSettings = z.infer<typeof LauncherSettingsSchema>;

export const XclPresetTomlOverridesSchema = z.object({
  console_type: ConsoleTypeSchema.optional(),
  log_level: z.string().optional(),
  keyboard_mouse: z.boolean().optional(),
  mouse_sensitivity: z.number().min(0.1).max(10).optional()
});
export type XclPresetTomlOverrides = z.infer<typeof XclPresetTomlOverridesSchema>;

export const XclPresetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  builtIn: z.boolean().default(false),
  createdAt: z.string().default(() => new Date().toISOString()),
  updatedAt: z.string().default(() => new Date().toISOString()),
  tomlOverrides: XclPresetTomlOverridesSchema.default({}),
  envVars: z.record(z.string(), z.string()).default({}),
  unsetEnvVars: z.array(z.string()).default([]),
  launchArgs: z.string().optional(),
  autoResetNvidiaDxCacheGb: z.number().min(0).max(64).nullable().default(null)
});
export type XclPreset = z.infer<typeof XclPresetSchema>;

export const SaveXclPresetInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  description: z.string().default(''),
  tomlOverrides: XclPresetTomlOverridesSchema.default({}),
  envVars: z.record(z.string(), z.string()).default({}),
  unsetEnvVars: z.array(z.string()).default([]),
  launchArgs: z.string().optional(),
  autoResetNvidiaDxCacheGb: z.number().min(0).max(64).nullable().default(null)
});
export type SaveXclPresetInput = z.infer<typeof SaveXclPresetInputSchema>;

export const NvidiaDxCacheScopeSchema = z.enum(['xcl', 'all']);
export type NvidiaDxCacheScope = z.infer<typeof NvidiaDxCacheScopeSchema>;

export interface NvidiaDxCacheResetResult {
  scope: NvidiaDxCacheScope;
  deletedFiles: number;
  freedBytes: number;
  skippedFiles: number;
  cacheInfo: CacheInfo;
}

export const PersistedSessionSchema = z.object({
  gameId: z.string().min(1),
  titleKey: z.string().min(1),
  displayName: z.string().min(1),
  pid: z.number().int().positive(),
  processCreationDate: z.string().nullable().default(null),
  startedAt: z.string().min(1),
  startedEpochMs: z.number().int().nonnegative(),
  lastSeenAliveAt: z.number().int().nonnegative(),
  xclExecutablePath: z.string().min(1),
  logFilePath: z.string().min(1)
});
export type PersistedSession = z.infer<typeof PersistedSessionSchema>;

export const XclRepoCloneInputSchema = z.object({
  targetDir: z.string().min(1),
  branch: z.string().min(1),
  repoUrl: z.string().min(1).optional(),
  buildAfterClone: z.boolean().default(true)
});
export type XclRepoCloneInput = z.infer<typeof XclRepoCloneInputSchema>;

export const XclRepoUpdateInputSchema = z.object({
  buildAfterUpdate: z.boolean().default(true)
});
export type XclRepoUpdateInput = z.infer<typeof XclRepoUpdateInputSchema>;

export const XclRepoCheckoutInputSchema = z.object({
  branch: z.string().min(1),
  buildAfterCheckout: z.boolean().default(false)
});
export type XclRepoCheckoutInput = z.infer<typeof XclRepoCheckoutInputSchema>;

export interface XclRepoCommitSummary {
  hash: string;
  shortHash: string;
  subject: string;
  date: string;
  author: string;
}

export interface XclRepoBranchList {
  repoUrl: string;
  defaultBranch: string;
  branches: string[];
}

export interface XclRepoStatus {
  repoDir: string | null;
  repoUrl: string;
  gitAvailable: boolean;
  cargoAvailable: boolean;
  existsOnDisk: boolean;
  isGitRepo: boolean;
  isNonEmptyNonRepo: boolean;
  currentBranch: string | null;
  defaultBranch: string;
  remoteBranches: string[];
  localCommit: XclRepoCommitSummary | null;
  remoteCommit: XclRepoCommitSummary | null;
  behindCount: number;
  aheadCount: number;
  incomingCommits: XclRepoCommitSummary[];
  hasUncommittedChanges: boolean;
  builtExecutablePath: string | null;
  builtExecutableExists: boolean;
  registeredBuildId: string | null;
  checkedRemoteAt: string | null;
  error?: string;
}

export interface XclRepoActionResult {
  result: CliCommandResult;
  status: XclRepoStatus;
}

export interface XclRepoProgressEvent {
  op: 'clone' | 'update' | 'checkout' | 'build' | 'fetch';
  stage: 'running' | 'done' | 'error';
  line: string;
  percent?: number | null;
  phase?: string;
}

export interface RunningSession {
  gameId: string;
  titleKey: string;
  displayName: string;
  pid: number;
  startedAt: string;
  xclExecutablePath: string;
  status: 'running' | 'stopping';
  reattached?: boolean;
}

export interface PrecompileJob {
  gameId: string;
  displayName: string;
  usedOnly: boolean;
  startedAt: string;
  percent: number | null;
  completed: number | null;
  total: number | null;
  statusLine: string;
}

export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error';

export interface LogLine {
  id: string;
  gameId: string;
  timestamp: string;
  stream: 'stdout' | 'stderr' | 'system' | 'xcl.log';
  level: LogLevel;
  text: string;
}

export interface XclReportSummary {
  exists: boolean;
  path: string;
  updatedAt?: string;
  dxcVersion?: string;
  calledStubs: Array<{ name: string; count: number }>;
  counters: Record<string, number | string>;
  rawJson?: string;
}

export interface CacheInfo {
  totalBytes: number;
  dxilBytes: number;
  driverCacheBytes: number;
  dxilFileCount: number;
  driverCacheFileCount: number;
  dxilPath: string;
  driverCachePath: string;
  nvidiaDxCachePath: string;
  nvidiaXclBytes: number;
  nvidiaXclFileCount: number;
  nvidiaAllBytes: number;
  nvidiaAllFileCount: number;
  savesPath: string;
  titleDataPath: string;
  measuredAt: string;
}

export interface CliCommandResult {
  ok: boolean;
  exitCode: number | null;
  command: string;
  stdout: string;
  stderr: string;
  durationMs: number;
}

export interface SystemInfo {
  platform: NodeJS.Platform;
  arch: string;
  cpuCount: number;
  totalMemBytes: number;
  localAppData: string;
  xclDataRoot: string;
  dxilCacheDir: string;
  driverCacheDir: string;
  isWindows: boolean;
  hasNvidiaGpu: boolean;
}

export interface BuildProgressEvent {
  buildId: string;
  stage: 'git-pull' | 'cargo-build' | 'done' | 'error';
  line: string;
}
