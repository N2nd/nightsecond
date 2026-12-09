import type { LarpSnapshot } from '../../electron/larpTypes';
import { formatBytes } from '../data/launcherData';
import type { LauncherItem } from '../data/launcherData';

interface DetailPanelProps {
  activeTabId: 'play' | 'updates';
  item: LauncherItem;
  currentValue: number | boolean | undefined;
  snapshot: LarpSnapshot;
  isBusy: boolean;
  onPickChoice: (itemId: string, index: number) => void;
  onLaunch: () => void;
  onInstallOrUpdate: () => void;
  onCheckUpdates: () => void;
  onOpenReleasePage: (url: string) => void;
}

export function DetailPanel({
  activeTabId,
  item,
  currentValue,
  snapshot,
  isBusy,
  onPickChoice,
  onLaunch,
  onInstallOrUpdate,
  onCheckUpdates,
  onOpenReleasePage,
}: DetailPanelProps) {
  const { config, install, latestRelease, status, updateAvailable, nextPackageMode } = snapshot;
  const consoleLabel = config.consoleProfile === 'series-s' ? 'Xbox Series S' : 'Xbox Series X';
  const showProgress =
    status.stage === 'checking' ||
    status.stage === 'downloading' ||
    status.stage === 'verifying' ||
    status.stage === 'extracting' ||
    status.stage === 'launching';

  const progressStats =
    status.stage === 'downloading' && status.totalBytes > 0
      ? `${formatBytes(status.receivedBytes)} / ${formatBytes(status.totalBytes)}${
          status.bytesPerSecond > 0 ? ` · ${formatBytes(status.bytesPerSecond)}/s` : ''
        }`
      : status.progress !== null
        ? `${status.progress}%`
        : '';

  const nextAsset =
    nextPackageMode === 'full'
      ? latestRelease?.fullAsset
      : (latestRelease?.updateAsset ?? latestRelease?.fullAsset);

  const updateModeText = !install.hasFullInstall
    ? 'First Install (FULL.zip)'
    : updateAvailable
      ? 'Incremental (UPDATE.zip)'
      : 'Up to date';

  const primaryBtnLabel =
    status.stage === 'running'
      ? `Running (${status.runningProfile === 'series-s' ? 'Series S' : 'Series X'})`
      : isBusy
        ? status.stage === 'downloading'
          ? 'Downloading…'
          : status.stage === 'extracting'
            ? 'Extracting…'
            : 'Working…'
        : !install.hasFullInstall
          ? 'Install & Launch'
          : 'Launch LARP';

  const secondaryBtnLabel = !install.hasFullInstall
    ? 'Install Full'
    : updateAvailable
      ? 'Update Now'
      : 'Check Updates';

  const secondaryAction = !install.hasFullInstall || updateAvailable
    ? onInstallOrUpdate
    : onCheckUpdates;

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
          game_scarlett_master.exe was not found in this folder. Pick your unpacked game directory.
        </p>
      )}

      {item.id === 'installed_runtime' && install.buildSummary && (
        <p className="detail-note-plain">Local build: {install.buildSummary}</p>
      )}

      {item.plainNote && <p className="detail-note-plain">{item.plainNote}</p>}

      {activeTabId === 'updates' && showProgress && (
        <div className="progress-panel">
          <div className="progress-header">
            <span className="progress-label">{status.message}</span>
            {progressStats && <span className="progress-stats">{progressStats}</span>}
          </div>
          <progress
            className="vice-progress"
            max={100}
            value={status.progress ?? undefined}
            aria-label={status.message}
          />
        </div>
      )}

      {item.showChangelog && latestRelease && (
        <section className="changelog-card" aria-label="Latest GitHub release">
          <div className="changelog-header">
            <span className="changelog-tag">
              {latestRelease.name}
              {latestRelease.cacheImpact ? ` · Cache: ${latestRelease.cacheImpact}` : ''}
            </span>
            <span className="changelog-date">
              {latestRelease.publishedAt.slice(0, 10)}
            </span>
          </div>

          {nextAsset && (
            <p className="detail-note-plain" style={{ marginBottom: 10 }}>
              Next package:{' '}
              <code className="detail-env-code">{nextAsset.name}</code> (
              {formatBytes(nextAsset.size)})
            </p>
          )}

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
            Open Release on GitHub ↗
          </button>
        </section>
      )}

      {activeTabId === 'play' && (
        <div className="launch-dock">
          <div className="launch-summary-card">
            {showProgress && (
              <div className="progress-panel">
                <div className="progress-header">
                  <span className="progress-label">{status.message}</span>
                  {progressStats && <span className="progress-stats">{progressStats}</span>}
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
                <span className="launch-meta-label">Console Profile</span>
                <span className="launch-meta-value">{consoleLabel}</span>
              </div>
              <div className="launch-meta-item">
                <span className="launch-meta-label">Installed Build</span>
                <span className="launch-meta-value">
                  {install.hasFullInstall
                    ? (install.installedVersion ?? 'Installed')
                    : 'Not Installed'}
                </span>
              </div>
              <div className="launch-meta-item">
                <span className="launch-meta-label">Latest on GitHub</span>
                <span className="launch-meta-value">
                  {latestRelease ? latestRelease.tagName : 'Checking…'}
                </span>
              </div>
              <div className="launch-meta-item">
                <span className="launch-meta-label">Update Mode</span>
                <span className="launch-meta-value">{updateModeText}</span>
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
