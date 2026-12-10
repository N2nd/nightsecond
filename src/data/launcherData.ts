import type { LarpSnapshot } from '../../electron/larpTypes';
import type { UpdaterState } from '../../electron/updater';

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
        title: 'Play',
        items: [
          {
            id: 'launch_game',
            kind: 'action',
            label: 'Launch LARP',
            description:
              'Starts the game with your chosen console mode. If this is your first time playing, everything needed is downloaded and set up automatically.',
            highlightLabel: 'Automatic Setup:',
            highlightText:
              'Downloads, updates, and launches everything for you with one click.',
          },
          {
            id: 'console_profile',
            kind: 'choice',
            label: 'Console Mode',
            choices: ['Xbox Series X', 'Xbox Series S'],
            defaultIndex: 0,
            description:
              'Choose whether the game runs in Xbox Series X or Xbox Series S quality mode.',
            highlightLabel: 'Graphics Memory Guide:',
            highlightText:
              'Pick Xbox Series X if your graphics card has 16 GB or more of video memory, or Xbox Series S for 8 to 12 GB.',
          },
          {
            id: 'auto_update_on_launch',
            kind: 'switch',
            label: 'Auto-Update Before Playing',
            defaultValue: true,
            description:
              'Automatically checks for and installs the newest LARP updates each time you start the game.',
            highlightLabel: 'Saves & Settings Safe:',
            highlightText:
              'Updating never touches your saves, controls, or settings.',
          },
        ],
      },
      {
        id: 'folders',
        title: 'Folders',
        items: [
          {
            id: 'game_directory',
            kind: 'action',
            label: 'Game Folder',
            description: 'Choose the folder where your game files are stored.',
            highlightLabel: 'Saved Automatically:',
            highlightText:
              'Remembered automatically so you only have to pick it once.',
            plainNote: 'You must supply your own game files.',
          },
          {
            id: 'larp_directory',
            kind: 'action',
            label: 'Install Folder',
            description: 'Choose where LARP is installed on your PC.',
            highlightLabel: 'Keeps Your Data:',
            highlightText:
              'Choosing an existing folder updates it without losing your saves or settings.',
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
        id: 'launcher_updates',
        title: 'Nightsecond',
        items: [
          {
            id: 'launcher_version',
            kind: 'action',
            label: 'Nightsecond Version',
            description:
              'Shows your installed Nightsecond (N2nd) version and whether a newer version is available.',
            highlightLabel: 'Safe Updates:',
            highlightText:
              'Updating Nightsecond never touches your game files, saves, or settings.',
          },
          {
            id: 'check_launcher_updates',
            kind: 'action',
            label: 'Check for Nightsecond Updates',
            description:
              'Checks online to see if a newer version of Nightsecond is ready.',
          },
          {
            id: 'download_or_install_launcher',
            kind: 'action',
            label: 'Update Nightsecond',
            description:
              'Downloads a Nightsecond update when available and restarts the app to finish installing.',
            highlightLabel: 'Quick Restart:',
            highlightText:
              'Nightsecond closes and reopens automatically once the update is ready.',
          },
          {
            id: 'open_launcher_releases',
            kind: 'action',
            label: 'Release Notes',
            description:
              'Opens the Nightsecond release notes in your browser to see what changed.',
          },
        ],
      },
      {
        id: 'repo_updates',
        title: 'LARP',
        items: [
          {
            id: 'installed_runtime',
            kind: 'action',
            label: 'Installed Version',
            showChangelog: true,
            description:
              'Shows the LARP version installed on your PC compared to the latest available release.',
          },
          {
            id: 'release_channel',
            kind: 'choice',
            label: 'Graphics Card',
            choices: ['NVIDIA / Standard', 'AMD Radeon'],
            defaultIndex: 0,
            showChangelog: true,
            description: 'Choose the version made for your graphics card.',
            highlightLabel: 'Which should I pick?',
            highlightText:
              'Use NVIDIA / Standard for NVIDIA graphics cards, or AMD Radeon for AMD graphics cards.',
          },
          {
            id: 'check_updates_now',
            kind: 'action',
            label: 'Check for Updates',
            showChangelog: true,
            description:
              'Checks online for the newest LARP version and release notes.',
          },
          {
            id: 'install_or_update',
            kind: 'action',
            label: 'Install or Update LARP',
            showChangelog: true,
            description:
              'Downloads and installs the latest version of LARP automatically.',
            highlightLabel: 'Saves & Settings Safe:',
            highlightText:
              'Updating keeps your saves, controls, and game settings untouched.',
          },
          {
            id: 'reinstall_full',
            kind: 'action',
            label: 'Repair Installation',
            description:
              'Downloads a fresh copy of LARP if anything is missing or not working properly, while keeping your saves and settings safe.',
          },
          {
            id: 'open_larp_folder',
            kind: 'action',
            label: 'Open Install Folder',
            description: 'Opens the folder where LARP is installed on your PC.',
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

export const LAUNCHER_UPDATE_ITEM_IDS = new Set([
  'launcher_version',
  'check_launcher_updates',
  'download_or_install_launcher',
  'open_launcher_releases',
]);

export function isLauncherUpdateItem(itemId: string): boolean {
  return LAUNCHER_UPDATE_ITEM_IDS.has(itemId);
}

export function createFallbackUpdaterState(): UpdaterState {
  return {
    status: 'idle',
    currentVersion: '0.3.0',
    availableVersion: null,
    releaseName: null,
    releaseDate: null,
    releaseNotes: [],
    progress: 0,
    transferredBytes: 0,
    totalBytes: 0,
    bytesPerSecond: 0,
    message: 'Nightsecond is up to date.',
    lastCheckedAt: null,
    isPackaged: false,
    repoUrl: 'https://github.com/N2nd/nightsecond/releases',
  };
}

export function createFallbackSnapshot(): LarpSnapshot {
  return {
    config: {
      consoleProfile: 'series-x',
      releaseChannel: 'stable',
      autoUpdateOnLaunch: true,
      gameDir: '',
      larpDir: '%APPDATA%\\nightsecond\\Larp',
      setupCompleted: true,
    },
    install: {
      larpDir: '%APPDATA%\\nightsecond\\Larp',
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
      message: 'Ready to play.',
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
