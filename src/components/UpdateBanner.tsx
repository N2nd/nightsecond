import type { UpdaterState } from '../../electron/updater';
import { formatBytes } from '../data/launcherData';

interface UpdateBannerProps {
  updaterState: UpdaterState;
  onDownload: () => void;
  onInstall: () => void;
  onViewUpdates: () => void;
  onDismiss: () => void;
}

export function UpdateBanner({
  updaterState,
  onDownload,
  onInstall,
  onViewUpdates,
  onDismiss,
}: UpdateBannerProps) {
  const { status, availableVersion, progress, transferredBytes, totalBytes } = updaterState;

  if (status !== 'available' && status !== 'downloading' && status !== 'downloaded') {
    return null;
  }

  const versionLabel = availableVersion ? `v${availableVersion}` : 'Update';

  const title =
    status === 'downloaded'
      ? `Nightsecond ${versionLabel} is ready to install`
      : status === 'downloading'
        ? `Downloading Nightsecond ${versionLabel} (${progress}%)`
        : `Nightsecond ${versionLabel} is available`;

  const subtitle =
    status === 'downloaded'
      ? 'Restart Nightsecond now to finish updating. Your saves and settings stay untouched.'
      : status === 'downloading'
        ? totalBytes > 0
          ? `${formatBytes(transferredBytes)} of ${formatBytes(totalBytes)}`
          : 'Downloading in the background…'
        : 'A newer version of Nightsecond is ready to download.';

  return (
    <div className="update-banner" role="region" aria-label="Nightsecond update notification">
      <div className="update-banner-copy">
        <div className="update-banner-title-row">
          <span className="titlebar-dot" aria-hidden="true" />
          <strong className="update-banner-title">{title}</strong>
        </div>
        <span className="update-banner-subtitle">{subtitle}</span>
        {status === 'downloading' && (
          <progress
            className="vice-progress update-banner-progress"
            max={100}
            value={progress}
            aria-label={title}
          />
        )}
      </div>

      <div className="update-banner-actions">
        {status === 'available' && (
          <button type="button" className="btn-banner-primary" onClick={onDownload}>
            Download Update
          </button>
        )}

        {status === 'downloaded' && (
          <button type="button" className="btn-banner-primary" onClick={onInstall}>
            Restart &amp; Update
          </button>
        )}

        <button type="button" className="btn-banner-secondary" onClick={onViewUpdates}>
          {status === 'downloading' ? 'View Progress' : 'Details'}
        </button>

        {status !== 'downloading' && (
          <button
            type="button"
            className="btn-banner-dismiss"
            aria-label="Dismiss update notification"
            onClick={onDismiss}
          >
            <svg width="10" height="10" viewBox="0 0 11 11" aria-hidden="true">
              <path
                d="M2 2L9 9M9 2L2 9"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="square"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
