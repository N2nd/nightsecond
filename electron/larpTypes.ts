export type ConsoleProfile = 'series-x' | 'series-s';
export type ReleaseChannel = 'stable' | 'amd';
export type PackageMode = 'full' | 'update';

export type TaskStage =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'verifying'
  | 'extracting'
  | 'launching'
  | 'running'
  | 'error';

export interface LauncherConfig {
  consoleProfile: ConsoleProfile;
  releaseChannel: ReleaseChannel;
  autoUpdateOnLaunch: boolean;
  gameDir: string;
  larpDir: string;
  setupCompleted: boolean;
}

export interface ReleaseAssetInfo {
  name: string;
  size: number;
  downloadUrl: string;
  sha256: string | null;
}

export interface ReleaseInfo {
  tagName: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
  prerelease: boolean;
  cacheImpact: string | null;
  highlights: string[];
  fullAsset: ReleaseAssetInfo | null;
  updateAsset: ReleaseAssetInfo | null;
}

export interface LocalInstallInfo {
  larpDir: string;
  hasFullInstall: boolean;
  hasLarpExe: boolean;
  hasLaunchScript: boolean;
  installedVersion: string | null;
  installedChannel: ReleaseChannel | null;
  installedAt: string | null;
  buildSummary: string | null;
  gameDir: string;
  gameExeFound: boolean;
}

export interface RuntimeStatus {
  stage: TaskStage;
  message: string;
  progress: number | null;
  receivedBytes: number;
  totalBytes: number;
  bytesPerSecond: number;
  fileName: string | null;
  packageMode: PackageMode | null;
  runningProfile: ConsoleProfile | null;
  lastExitCode: number | null;
}

export interface LarpSnapshot {
  config: LauncherConfig;
  install: LocalInstallInfo;
  latestRelease: ReleaseInfo | null;
  updateAvailable: boolean;
  nextPackageMode: PackageMode;
  status: RuntimeStatus;
  lastCheckedAt: string | null;
}
