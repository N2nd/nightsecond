import type { LarpSnapshot } from '../../electron/larpTypes';

export type PromptStyle = 'kbm' | 'xbox' | 'playstation';

export interface BaseLauncherItem {
  id: string;
  label: string;
  description: string;
  highlightLabel?: string;
  highlightText?: string;
  pinkNote?: string;
  plainNote?: string;
  envHint?: string;
  showChangelog?: boolean;
}

export interface ChoiceItem extends BaseLauncherItem {
  kind: 'choice';
  choices: string[];
  defaultIndex: number;
}

export interface SwitchItem extends BaseLauncherItem {
  kind: 'switch';
  defaultValue: boolean;
}

export interface ActionItem extends BaseLauncherItem {
  kind: 'action';
}

export type LauncherItem = ChoiceItem | SwitchItem | ActionItem;

export interface LauncherSection {
  id: string;
  title: string;
  items: LauncherItem[];
}

export interface LauncherTab {
  id: 'play' | 'updates';
  label: string;
  sections: LauncherSection[];
}

export const LAUNCHER_TABS: LauncherTab[] = [
  {
    id: 'play',
    label: 'Play',
    sections: [
      {
        id: 'launch',
        title: 'Launch',
        items: [
          {
            id: 'launch_game',
            kind: 'action',
            label: 'Launch LARP',
            description:
              'Starts LARP with your selected Xbox Series profile. On first launch, the launcher automatically downloads and extracts the latest FULL package; on later updates, it downloads the smaller UPDATE zip and replaces only the updated files.',
            highlightLabel: 'README Launch Flow:',
            highlightText:
              'Runs bin\\launch.ps1 (matching series-x.cmd / series-s.cmd) with game-dir.txt written as UTF-8 without BOM.',
          },
          {
            id: 'console_profile',
            kind: 'choice',
            label: 'Console Profile',
            choices: ['Xbox Series X', 'Xbox Series S'],
            defaultIndex: 0,
            description:
              'Selects whether LARP runs as Xbox Series X (series-x.cmd) or Xbox Series S (series-s.cmd / -SeriesS).',
            highlightLabel: 'VRAM Guide (README):',
            highlightText:
              'Use Xbox Series X for 16 GB+ VRAM cards, or Xbox Series S for 8–12 GB VRAM GPUs.',
          },
          {
            id: 'auto_update_on_launch',
            kind: 'switch',
            label: 'Auto-Update Before Launch',
            defaultValue: true,
            description:
              'Automatically checks github.com/gamingwithhomie/larp before starting the game and applies FULL or UPDATE zips when a newer build is available.',
            highlightLabel: 'Saves & Cache Protected:',
            highlightText:
              'Updating replaces bin\\larp.exe, bin\\shader-replace, and scripts while keeping options.ini, controls.ini, game-dir.txt, cache\\, and data\\ untouched.',
          },
        ],
      },
      {
        id: 'folders',
        title: 'Paths',
        items: [
          {
            id: 'game_directory',
            kind: 'action',
            label: 'Game Directory',
            description:
              'Select the folder containing your unpacked user-supplied game_scarlett_master.exe and .rpf archives.',
            highlightLabel: 'game-dir.txt:',
            highlightText:
              'Automatically saved as UTF-8 without BOM inside your LARP folder, matching configure.cmd.',
            plainNote: 'LARP contains no proprietary game files or assets.',
          },
          {
            id: 'larp_directory',
            kind: 'action',
            label: 'LARP Folder',
            description:
              'Local directory where the LARP runtime is extracted and updated. Point this at an existing Larp\\ folder to update it with UPDATE.zip instead of downloading a full package.',
            highlightLabel: 'Auto-Detection:',
            highlightText:
              'If bin\\larp.exe, bin\\dlss, bin\\fsr, bin\\D3D12, and bin\\shader-replace exist, updates use UPDATE.zip automatically.',
          },
        ],
      },
    ],
  },
  {
    id: 'updates',
    label: 'Updates',
    sections: [
      {
        id: 'repo_updates',
        title: 'LARP Repository (GitHub)',
        items: [
          {
            id: 'installed_runtime',
            kind: 'action',
            label: 'Installed LARP Runtime',
            showChangelog: true,
            description:
              'Shows the version currently detected in your LARP folder (from BUILD.txt / launcher metadata) compared to the latest release on github.com/gamingwithhomie/larp.',
          },
          {
            id: 'release_channel',
            kind: 'choice',
            label: 'Release Channel',
            choices: ['Stable (Windows)', 'AMD Test (Windows AMD)'],
            defaultIndex: 0,
            showChangelog: true,
            description:
              'Chooses which Windows release track to download from github.com/gamingwithhomie/larp/releases.',
            highlightLabel: 'Channel Guide:',
            highlightText:
              'NVIDIA users use Stable (Windows). AMD Radeon users should pick AMD Test for AMD-specific shader and compiler fixes.',
          },
          {
            id: 'check_updates_now',
            kind: 'action',
            label: 'Check GitHub Releases',
            showChangelog: true,
            description:
              'Fetches the latest release metadata, SHA-256 checksums, and release notes directly from github.com/gamingwithhomie/larp.',
          },
          {
            id: 'install_or_update',
            kind: 'action',
            label: 'Install / Update LARP',
            showChangelog: true,
            description:
              'Downloads the latest FULL.zip on a first install, or the smaller UPDATE.zip if LARP is already installed, verifies SHA-256, and extracts cleanly into your LARP folder.',
            highlightLabel: 'Non-Destructive Update:',
            highlightText:
              'Follows INSTALL-UPDATE.txt: replaces updated runtime files while keeping options.ini, controls.ini, game-dir.txt, cache\\, and data\\ untouched.',
          },
          {
            id: 'reinstall_full',
            kind: 'action',
            label: 'Reinstall Full Package (FULL.zip)',
            description:
              'Forces a fresh download and extraction of the complete FULL.zip archive (including bin\\dlss, bin\\fsr, and bin\\D3D12) while still preserving your existing game-dir.txt, options.ini, controls.ini, cache\\, and data\\.',
          },
          {
            id: 'open_larp_folder',
            kind: 'action',
            label: 'Open LARP Folder',
            description:
              'Opens your local LARP runtime directory in Windows Explorer to inspect logs\\play.log, options.ini, or cache\\.',
          },
        ],
      },
    ],
  },
];

export function getTabItems(tab: LauncherTab): LauncherItem[] {
  return tab.sections.flatMap((section) => section.items);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function shortenPath(fullPath: string, maxLen = 32): string {
  if (!fullPath) return 'Not selected';
  if (fullPath.length <= maxLen) return fullPath;
  const parts = fullPath.split(/[\\/]/).filter(Boolean);
  if (parts.length <= 2) return `…${fullPath.slice(-(maxLen - 1))}`;
  const tail = parts.slice(-2).join('\\');
  const prefix = parts[0];
  const candidate = `${prefix}\\…\\${tail}`;
  return candidate.length <= maxLen + 6 ? candidate : `…\\${tail}`;
}

export function createFallbackSnapshot(): LarpSnapshot {
  return {
    config: {
      consoleProfile: 'series-x',
      releaseChannel: 'stable',
      autoUpdateOnLaunch: true,
      gameDir: '',
      larpDir: '%APPDATA%\\larp-launcher\\Larp',
    },
    install: {
      larpDir: '%APPDATA%\\larp-launcher\\Larp',
      hasFullInstall: false,
      hasLarpExe: false,
      hasLaunchScript: false,
      installedVersion: null,
      installedChannel: null,
      installedAt: null,
      buildSummary: null,
      gameDir: '',
      gameExeFound: false,
    },
    latestRelease: null,
    updateAvailable: false,
    nextPackageMode: 'full',
    status: {
      stage: 'idle',
      message: 'Ready — run inside Electron to download and launch LARP.',
      progress: null,
      receivedBytes: 0,
      totalBytes: 0,
      bytesPerSecond: 0,
      fileName: null,
      packageMode: null,
      runningProfile: null,
      lastExitCode: null,
    },
    lastCheckedAt: null,
  };
}
