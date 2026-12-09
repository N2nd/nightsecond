import type { LarpSnapshot } from '../../electron/larpTypes';
import type { UpdaterState } from '../../electron/updater';
import { formatBytes, isLauncherUpdateItem } from '../data/launcherData';
import type { LauncherItem } from '../data/launcherData';

interface DetailPanelProps {
  activeTabId: 'play' | 'updates';
  item: LauncherItem;
  currentValue: number | boolean | undefined;
  snapshot: LarpSnapshot;
  updaterState: UpdaterState;
  isBusy: boolean;
  onPickChoice: (itemId: string, index: number) => void;
  onLaunch: () => void;
  onInstallOrUpdate: () => void;
  onCheckUpdates: () => void;
  onOpenLarpDir: () => void;
  onCheckLauncherUpdates: () => void;
  onDownloadLauncherUpdate: () => void;
  onInstallLauncherUpdate: () => void;
  onOpenReleasePage: (url: string) => void;
}

function getLauncherStatusText(updaterState: UpdaterState): string {
  switch (updaterState.status) {
    case 'checking':
      return 'Checking…';
    case 'available':
      return updaterState.availableVersion
        ? `v${updaterState.availableVersion} Ready`
        : 'Update Available';
    case 'downloading':
      return `Downloading ${updaterState.progress}%`;
    case 'downloaded':
      return 'Restart to Update';
    case 'not-available':
      return 'Up to Date';
    case 'error':
      return 'Check Failed';
    default:
      return 'Up to Date';
  }
}

export function DetailPanel({
  activeTabId,
  item,
  currentValue,
  snapshot,
  updaterState,
  isBusy,
  onPickChoice,
  onLaunch,
  onInstallOrUpdate,
  onCheckUpdates,
  onOpenLarpDir,
  onCheckLauncherUpdates,
  onDownloadLauncherUpdate,
  onInstallLauncherUpdate,
  onOpenReleasePage,
}: DetailPanelProps) {
  const { config, install, latestRelease, status, updateAvailable } = snapshot;
  const consoleLabel = config.consoleProfile === 'series-s' ? 'Xbox Series S' : 'Xbox Series X';
  const isLauncherItem = isLauncherUpdateItem(item.id);
  const launcherBusy =
    updaterState.status === 'checking' || updaterState.status === 'downloading';

  const showLarpProgress =
    status.stage === 'checking' ||
    status.stage === 'downloading' ||
    status.stage === 'verifying' ||
    status.stage === 'extracting' ||
    status.stage === 'launching';

  const larpProgressStats =
    status.stage === 'downloading' && status.totalBytes > 0
      ? `${formatBytes(status.receivedBytes)} / ${formatBytes(status.totalBytes)}${
          status.bytesPerSecond > 0 ? ` · ${formatBytes(status.bytesPerSecond)}/s` : ''
        }`
      : status.progress !== null
        ? `${status.progress}%`
        : '';

  const launcherProgressStats =
    updaterState.status === 'downloading' && updaterState.totalBytes > 0
      ? `${formatBytes(updaterState.transferredBytes)} / ${formatBytes(updaterState.totalBytes)}${
          updaterState.bytesPerSecond > 0
            ? ` · ${formatBytes(updaterState.bytesPerSecond)}/s`
            : ''
        }`
      : updaterState.status === 'downloading'
        ? `${updaterState.progress}%`
        : '';

  const installStatusText = !install.hasFullInstall
    ? 'Ready to Install'
    : updateAvailable
      ? 'Update Available'
      : 'Up to Date';

  const primaryBtnLabel =
    status.stage === 'running'
      ? `Running (${status.runningProfile === 'series-s' ? 'Series S' : 'Series X'})`
      : isBusy
        ? status.stage === 'downloading'
          ? 'Downloading…'
          : status.stage === 'extracting'
            ? 'Installing…'
            : 'Working…'
        : !install.hasFullInstall
          ? 'Install & Play'
          : 'Play';

  const secondaryBtnLabel = !install.hasFullInstall
    ? 'Install Now'
    : updateAvailable
      ? 'Update Now'
      : 'Check Updates';

  const secondaryAction =
    !install.hasFullInstall || updateAvailable ? onInstallOrUpdate : onCheckUpdates;

  const launcherPrimaryLabel =
    updaterState.status === 'downloaded'
      ? 'Restart & Install'
      : updaterState.status === 'available'
        ? `Download v${updaterState.availableVersion ?? ''}`.trim()
        : updaterState.status === 'downloading'
          ? `Downloading ${updaterState.progress}%`
          : updaterState.status === 'checking'
            ? 'Checking…'
            : 'Check Updates';

  const handleLauncherPrimaryAction = () => {
    if (updaterState.status === 'downloaded') {
      onInstallLauncherUpdate();
    } else if (updaterState.status === 'available') {
      onDownloadLauncherUpdate();
    } else {
      onCheckLauncherUpdates();
    }
  };

  const showUpdatesProgress =
    (isLauncherItem && launcherBusy) ||
    (!isLauncherItem && showLarpProgress) ||
    launcherBusy ||
    showLarpProgress;

  const activeProgressMessage =
    isLauncherItem && launcherBusy
      ? updaterState.message
      : !isLauncherItem && showLarpProgress
        ? status.message
        : launcherBusy
          ? updaterState.message
          : status.message;

  const activeProgressStats =
    isLauncherItem && launcherBusy
      ? launcherProgressStats
      : !isLauncherItem && showLarpProgress
        ? larpProgressStats
        : launcherBusy
          ? launcherProgressStats
          : larpProgressStats;

  const activeProgressValue =
    isLauncherItem && launcherBusy
      ? updaterState.status === 'downloading'
        ? updaterState.progress
        : undefined
      : !isLauncherItem && showLarpProgress
        ? (status.progress ?? undefined)
        : launcherBusy
          ? updaterState.status === 'downloading'
            ? updaterState.progress
            : undefined
          : (status.progress ?? undefined);

  const larpPrimaryLabel = isBusy
    ? status.stage === 'downloading'
      ? 'Downloading…'
      : status.stage === 'extracting'
        ? 'Installing…'
        : 'Working…'
    : !install.hasFullInstall
      ? 'Install LARP'
      : updateAvailable
        ? 'Update LARP'
        : 'Check Updates';

  const larpPrimaryAction =
    !install.hasFullInstall || updateAvailable ? onInstallOrUpdate : onCheckUpdates;

  return (
    <aside className="detail-column" aria-label="Selected option details">
      <h2 className="detail-heading">{item.label}</h2>
      <div className="detail-pink-rule" aria-hidden="true" />

      <p className="detail-summary">{item.description}</p>

      {item.id === 'game_directory' && (
        <div className="path-display">
          {install.gameDir || 'No game folder selected yet.'}
        </div>
      )}

      {item.id === 'larp_directory' && (
        <div className="path-display">{install.larpDir}</div>
      )}

      {item.highlightLabel && item.highlightText && (
        <p className="detail-highlight-box">
          <strong>{item.highlightLabel}</strong> {item.highlightText}
        </p>
      )}

      {item.kind === 'choice' && (
        <div className="detail-options-block">
          <h3 className="detail-subheading">Options</h3>
          <ul className="detail-choices">
            {item.choices.map((choice, idx) => {
              const activeIdx = typeof currentValue === 'number' ? currentValue : item.defaultIndex;
              const isCurrent = idx === activeIdx;
              return (
                <li key={choice}>
                  <button
                    type="button"
                    className={`detail-choice-btn ${isCurrent ? 'is-current' : ''}`}
                    aria-pressed={isCurrent}
                    disabled={isBusy}
                    onClick={() => onPickChoice(item.id, idx)}
                  >
                    <span>{choice}</span>
                    {idx === item.defaultIndex && (
                      <span className="list-counter-total">Default</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {item.id === 'game_directory' && install.gameDir && !install.gameExeFound && (
        <p className="detail-note-pink">
          Game files were not found in this folder. Please select the folder containing your game.
        </p>
      )}

      {item.id === 'installed_runtime' && install.buildSummary && (
        <p className="detail-note-plain">Installed build: {install.buildSummary}</p>
      )}

      {isLauncherItem && updaterState.status === 'error' && (
        <p className="detail-note-pink">{updaterState.message}</p>
      )}

      {item.plainNote && <p className="detail-note-plain">{item.plainNote}</p>}

      {isLauncherItem && updaterState.availableVersion && (
        <section className="changelog-card" aria-label="Available Nightsecond release">
          <div className="changelog-header">
            <span className="changelog-tag">
              {updaterState.releaseName ?? `Nightsecond v${updaterState.availableVersion}`}
            </span>
            {updaterState.releaseDate && (
              <span className="changelog-date">{updaterState.releaseDate.slice(0, 10)}</span>
            )}
          </div>

          {updaterState.releaseNotes.length > 0 ? (
            <ul className="changelog-list">
              {updaterState.releaseNotes.map((entry) => (
                <li key={entry}>{entry}</li>
              ))}
            </ul>
          ) : (
            <p className="detail-note-plain">
              A new version of Nightsecond is ready to download.
            </p>
          )}

          <button
            type="button"
            className="changelog-link"
            onClick={() => onOpenReleasePage(updaterState.repoUrl)}
          >
            View Release Notes ↗
          </button>
        </section>
      )}

      {item.showChangelog && latestRelease && (
        <section className="changelog-card" aria-label="Latest release">
          <div className="changelog-header">
            <span className="changelog-tag">{latestRelease.name}</span>
            <span className="changelog-date">{latestRelease.publishedAt.slice(0, 10)}</span>
          </div>

          {latestRelease.highlights.length > 0 && (
            <ul className="changelog-list">
              {latestRelease.highlights.map((entry) => (
                <li key={entry}>{entry}</li>
              ))}
            </ul>
          )}

          <button
            type="button"
            className="changelog-link"
            onClick={() => onOpenReleasePage(latestRelease.htmlUrl)}
          >
            View Release Notes ↗
          </button>
        </section>
      )}

      {activeTabId === 'updates' && (
        <div className="launch-dock">
          <div className="launch-summary-card">
            {showUpdatesProgress && (
              <div className="progress-panel">
                <div className="progress-header">
                  <span className="progress-label">{activeProgressMessage}</span>
                  {activeProgressStats && (
                    <span className="progress-stats">{activeProgressStats}</span>
                  )}
                </div>
                <progress
                  className="vice-progress"
                  max={100}
                  value={activeProgressValue}
                  aria-label={activeProgressMessage}
                />
              </div>
            )}

            <div className="launch-meta-grid">
              <div className="launch-meta-item">
                <span className="launch-meta-label">Nightsecond</span>
                <span className="launch-meta-value">
                  v{updaterState.currentVersion}
                  {updaterState.availableVersion ? ` → v${updaterState.availableVersion}` : ''}
                </span>
              </div>
              <div className="launch-meta-item">
                <span className="launch-meta-label">Status</span>
                <span className="launch-meta-value">{getLauncherStatusText(updaterState)}</span>
              </div>
              <div className="launch-meta-item">
                <span className="launch-meta-label">LARP</span>
                <span className="launch-meta-value">
                  {install.hasFullInstall
                    ? (install.installedVersion ?? 'Installed')
                    : 'Not Installed'}
                </span>
              </div>
              <div className="launch-meta-item">
                <span className="launch-meta-label">Latest Version</span>
                <span className="launch-meta-value">
                  {latestRelease ? latestRelease.tagName : 'Not Checked'}
                </span>
              </div>
            </div>

            {isLauncherItem ? (
              <div className="launch-actions">
                <button
                  type="button"
                  className="btn-vice-primary"
                  disabled={launcherBusy}
                  onClick={handleLauncherPrimaryAction}
                >
                  {launcherPrimaryLabel}
                </button>

                <button
                  type="button"
                  className="btn-vice-secondary"
                  onClick={() => onOpenReleasePage(updaterState.repoUrl)}
                >
                  Release Notes ↗
                </button>
              </div>
            ) : (
              <div className="launch-actions">
                <button
                  type="button"
                  className="btn-vice-primary"
                  disabled={isBusy || status.stage === 'running'}
                  onClick={larpPrimaryAction}
                >
                  {larpPrimaryLabel}
                </button>

                <button
                  type="button"
                  className="btn-vice-secondary"
                  onClick={onOpenLarpDir}
                >
                  Open Folder
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTabId === 'play' && (
        <div className="launch-dock">
          <div className="launch-summary-card">
            {showLarpProgress && (
              <div className="progress-panel">
                <div className="progress-header">
                  <span className="progress-label">{status.message}</span>
                  {larpProgressStats && (
                    <span className="progress-stats">{larpProgressStats}</span>
                  )}
                </div>
                <progress
                  className="vice-progress"
                  max={100}
                  value={status.progress ?? undefined}
                  aria-label={status.message}
                />
              </div>
            )}

            <div className="launch-meta-grid">
              <div className="launch-meta-item">
                <span className="launch-meta-label">Console Mode</span>
                <span className="launch-meta-value">{consoleLabel}</span>
              </div>
              <div className="launch-meta-item">
                <span className="launch-meta-label">Installed</span>
                <span className="launch-meta-value">
                  {install.hasFullInstall
                    ? (install.installedVersion ?? 'Installed')
                    : 'Not Installed'}
                </span>
              </div>
              <div className="launch-meta-item">
                <span className="launch-meta-label">Latest Version</span>
                <span className="launch-meta-value">
                  {latestRelease ? latestRelease.tagName : 'Checking…'}
                </span>
              </div>
              <div className="launch-meta-item">
                <span className="launch-meta-label">Status</span>
                <span className="launch-meta-value">{installStatusText}</span>
              </div>
            </div>

            <div className="launch-actions">
              <button
                type="button"
                className="btn-vice-primary"
                disabled={isBusy || status.stage === 'running'}
                onClick={onLaunch}
              >
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                  <path d="M3 1.5L12 7L3 12.5V1.5Z" fill="currentColor" />
                </svg>
                {primaryBtnLabel}
              </button>

              <button
                type="button"
                className="btn-vice-secondary"
                disabled={isBusy || status.stage === 'running'}
                onClick={secondaryAction}
              >
                {secondaryBtnLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
