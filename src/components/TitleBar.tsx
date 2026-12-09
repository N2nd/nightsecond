import { useEffect, useState } from 'react';
import type { LarpSnapshot } from '../../electron/larpTypes';

interface TitleBarProps {
  snapshot: LarpSnapshot;
}

export function TitleBar({ snapshot }: TitleBarProps) {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const bridge = window.larpLauncher;
    if (!bridge) return;

    void bridge.window.isMaximized().then(setIsMaximized);
    return bridge.window.onMaximizedChanged(setIsMaximized);
  }, []);

  const handleMinimize = () => {
    void window.larpLauncher?.window.minimize();
  };

  const handleToggleMaximize = () => {
    void window.larpLauncher?.window.toggleMaximize().then((max) => {
      if (typeof max === 'boolean') setIsMaximized(max);
    });
  };

  const handleClose = () => {
    void window.larpLauncher?.window.close();
  };

  const pillLabel =
    snapshot.status.stage === 'running'
      ? `RUNNING ${snapshot.status.runningProfile === 'series-s' ? 'SERIES S' : 'SERIES X'}`
      : snapshot.status.stage === 'downloading'
        ? `DOWNLOADING ${snapshot.status.progress ?? 0}%`
        : snapshot.status.stage === 'extracting'
          ? `EXTRACTING ${snapshot.status.progress ?? 0}%`
          : !snapshot.install.hasFullInstall
            ? 'FIRST INSTALL READY'
            : snapshot.updateAvailable && snapshot.latestRelease
              ? `UPDATE ${snapshot.latestRelease.tagName}`
              : `${snapshot.install.installedVersion ?? 'INSTALLED'} READY`;

  return (
    <div className="titlebar">
      <div className="titlebar-meta">
        <span>LARP // VICE LAUNCHER</span>
        <span className="titlebar-pill">
          <span className="titlebar-dot" aria-hidden="true" />
          {pillLabel}
        </span>
      </div>

      <div className="titlebar-controls" role="group" aria-label="Window controls">
        <button
          type="button"
          className="window-btn"
          aria-label="Minimize window"
          onClick={handleMinimize}
        >
          <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
            <path d="M1 5.5H10" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        </button>

        <button
          type="button"
          className="window-btn"
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
          onClick={handleToggleMaximize}
        >
          {isMaximized ? (
            <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
              <path
                d="M3 3V1.5H9.5V8H8M1.5 3H8V9.5H1.5V3Z"
                stroke="currentColor"
                strokeWidth="1.2"
                fill="none"
              />
            </svg>
          ) : (
            <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
              <rect
                x="1.5"
                y="1.5"
                width="8"
                height="8"
                stroke="currentColor"
                strokeWidth="1.2"
                fill="none"
              />
            </svg>
          )}
        </button>

        <button
          type="button"
          className="window-btn window-btn-close"
          aria-label="Close launcher"
          onClick={handleClose}
        >
          <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
            <path
              d="M2 2L9 9M9 2L2 9"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="square"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
