import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ConsoleProfile, LarpSnapshot, ReleaseChannel } from '../electron/larpTypes';
import type { UpdaterState } from '../electron/updater';
import {
  LAUNCHER_TABS,
  createFallbackSnapshot,
  createFallbackUpdaterState,
  formatBytes,
  getTabItems,
  isLauncherUpdateItem,
  shortenPath,
} from './data/launcherData';
import type { LauncherItem } from './data/launcherData';
import { TitleBar } from './components/TitleBar';
import { PalmBackdrop } from './components/PalmBackdrop';
import { TabBar } from './components/TabBar';
import { OptionRow, type ActionRowPresentation } from './components/OptionRow';
import { DetailPanel } from './components/DetailPanel';
import { FooterBar } from './components/FooterBar';
import { FirstRunSetup } from './components/FirstRunSetup';
import { UpdateBanner } from './components/UpdateBanner';

export function App() {
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [selectedRowByTab, setSelectedRowByTab] = useState<Record<string, number>>({});
  const [snapshot, setSnapshot] = useState<LarpSnapshot>(() => createFallbackSnapshot());
  const [updaterState, setUpdaterState] = useState<UpdaterState>(() =>
    createFallbackUpdaterState(),
  );
  const [dismissedBannerVersion, setDismissedBannerVersion] = useState<string | null>(null);
  const [isInitialSnapshotLoaded, setIsInitialSnapshotLoaded] = useState(
    () => !window.larpLauncher?.larp,
  );

  const rowRefs = useRef<Array<HTMLLIElement | null>>([]);
  const startupCheckedRef = useRef(false);

  const activeTab = LAUNCHER_TABS[activeTabIndex];
  const activeItems = useMemo(() => getTabItems(activeTab), [activeTab]);
  const selectedRowIndex = Math.min(
    selectedRowByTab[activeTab.id] ?? 0,
    Math.max(activeItems.length - 1, 0),
  );
  const selectedItem = activeItems[selectedRowIndex] ?? activeItems[0];

  const isTransferring =
    snapshot.status.stage === 'downloading' ||
    snapshot.status.stage === 'verifying' ||
    snapshot.status.stage === 'extracting' ||
    snapshot.status.stage === 'launching';

  const isBusy = snapshot.status.stage === 'checking' || isTransferring;

  const isLauncherUpdaterBusy =
    updaterState.status === 'checking' || updaterState.status === 'downloading';

  const showFirstRunSetup = isInitialSnapshotLoaded && !snapshot.config.setupCompleted;

  useEffect(() => {
    const bridge = window.larpLauncher?.larp;
    if (!bridge) return;

    const unsubscribe = bridge.onSnapshot((next) => {
      setSnapshot(next);
    });

    void bridge.getSnapshot().then((initial) => {
      setSnapshot(initial);
      setIsInitialSnapshotLoaded(true);
      if (!startupCheckedRef.current) {
        startupCheckedRef.current = true;
        void bridge.checkUpdates();
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    const updater = window.larpLauncher?.updater;
    if (!updater) return;

    const unsubscribe = updater.onStatusChanged((next) => {
      setUpdaterState(next);
    });

    void updater.getState().then(setUpdaterState);

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (updaterState.status === 'downloaded') {
      setDismissedBannerVersion(null);
    }
  }, [updaterState.status]);

  useEffect(() => {
    document.title = `${activeTab.label} | Nightsecond`;
  }, [activeTab.label]);

  useEffect(() => {
    rowRefs.current[selectedRowIndex]?.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth',
    });
  }, [activeTabIndex, selectedRowIndex]);

  const setSelectedRow = useCallback(
    (index: number) => {
      setSelectedRowByTab((prev) => ({
        ...prev,
        [activeTab.id]: index,
      }));
    },
    [activeTab.id],
  );

  const stepTab = useCallback((delta: -1 | 1) => {
    setActiveTabIndex((prev) => (prev + delta + LAUNCHER_TABS.length) % LAUNCHER_TABS.length);
  }, []);

  const getItemValue = useCallback(
    (item: LauncherItem): number | boolean | undefined => {
      if (item.id === 'console_profile') {
        return snapshot.config.consoleProfile === 'series-s' ? 1 : 0;
      }
      if (item.id === 'auto_update_on_launch') {
        return snapshot.config.autoUpdateOnLaunch;
      }
      if (item.id === 'release_channel') {
        return snapshot.config.releaseChannel === 'amd' ? 1 : 0;
      }
      return undefined;
    },
    [snapshot.config],
  );

  const pickChoice = useCallback(
    (itemId: string, index: number) => {
      const bridge = window.larpLauncher?.larp;
      if (itemId === 'console_profile') {
        const consoleProfile = index === 1 ? 'series-s' : 'series-x';
        if (bridge) {
          void bridge.updateConfig({ consoleProfile }).then(setSnapshot);
        } else {
          setSnapshot((prev) => ({
            ...prev,
            config: { ...prev.config, consoleProfile },
          }));
        }
      } else if (itemId === 'release_channel') {
        const releaseChannel = index === 1 ? 'amd' : 'stable';
        if (bridge) {
          void bridge
            .updateConfig({ releaseChannel })
            .then((next) => {
              setSnapshot(next);
              return bridge.checkUpdates();
            })
            .then(setSnapshot);
        } else {
          setSnapshot((prev) => ({
            ...prev,
            config: { ...prev.config, releaseChannel },
          }));
        }
      }
    },
    [],
  );

  const stepChoice = useCallback(
    (item: LauncherItem, delta: -1 | 1) => {
      if (item.kind !== 'choice' || isBusy) return;
      const current = getItemValue(item);
      const currentIdx = typeof current === 'number' ? current : item.defaultIndex;
      const nextIdx = (currentIdx + delta + item.choices.length) % item.choices.length;
      pickChoice(item.id, nextIdx);
    },
    [getItemValue, isBusy, pickChoice],
  );

  const toggleSwitch = useCallback(
    (item: LauncherItem) => {
      if (item.kind !== 'switch' || isBusy) return;
      if (item.id === 'auto_update_on_launch') {
        const nextVal = !snapshot.config.autoUpdateOnLaunch;
        const bridge = window.larpLauncher?.larp;
        if (bridge) {
          void bridge.updateConfig({ autoUpdateOnLaunch: nextVal }).then(setSnapshot);
        } else {
          setSnapshot((prev) => ({
            ...prev,
            config: { ...prev.config, autoUpdateOnLaunch: nextVal },
          }));
        }
      }
    },
    [isBusy, snapshot.config.autoUpdateOnLaunch],
  );

  const handleLaunch = useCallback(() => {
    if (isBusy || snapshot.status.stage === 'running') return;
    void window.larpLauncher?.larp.launch().then(setSnapshot);
  }, [isBusy, snapshot.status.stage]);

  const handleCheckUpdates = useCallback(() => {
    if (isBusy) return;
    void window.larpLauncher?.larp.checkUpdates().then(setSnapshot);
  }, [isBusy]);

  const handleInstallOrUpdate = useCallback(
    (forceFull = false) => {
      if (isBusy || snapshot.status.stage === 'running') return;
      void window.larpLauncher?.larp.installOrUpdate({ forceFull }).then(setSnapshot);
    },
    [isBusy, snapshot.status.stage],
  );

  const handlePickGameDir = useCallback(() => {
    if (isTransferring) return;
    const bridge = window.larpLauncher?.larp;
    if (bridge) {
      void bridge.pickGameDir().then(setSnapshot);
    }
  }, [isTransferring]);

  const handleSelectConsoleProfile = useCallback(
    (consoleProfile: ConsoleProfile) => {
      if (isTransferring) return;
      const bridge = window.larpLauncher?.larp;
      if (bridge) {
        void bridge.updateConfig({ consoleProfile }).then(setSnapshot);
      } else {
        setSnapshot((prev) => ({
          ...prev,
          config: { ...prev.config, consoleProfile },
        }));
      }
    },
    [isTransferring],
  );

  const handleSelectReleaseChannel = useCallback(
    (releaseChannel: ReleaseChannel) => {
      if (isTransferring) return;
      const bridge = window.larpLauncher?.larp;
      if (bridge) {
        void bridge
          .updateConfig({ releaseChannel })
          .then((next) => {
            setSnapshot(next);
            return bridge.checkUpdates();
          })
          .then(setSnapshot);
      } else {
        setSnapshot((prev) => ({
          ...prev,
          config: { ...prev.config, releaseChannel },
        }));
      }
    },
    [isTransferring],
  );

  const handleCompleteSetup = useCallback(() => {
    const bridge = window.larpLauncher?.larp;
    if (bridge) {
      void bridge.updateConfig({ setupCompleted: true }).then(setSnapshot);
    } else {
      setSnapshot((prev) => ({
        ...prev,
        config: { ...prev.config, setupCompleted: true },
      }));
    }
  }, []);

  const handleOpenUpdatesTab = useCallback(() => {
    const updatesIndex = LAUNCHER_TABS.findIndex((tab) => tab.id === 'updates');
    if (updatesIndex >= 0) {
      setActiveTabIndex(updatesIndex);
      setSelectedRowByTab((prev) => ({ ...prev, updates: 0 }));
    }
  }, []);

  const handleOpenExternal = useCallback((url: string) => {
    const bridge = window.larpLauncher?.larp;
    if (bridge) {
      void bridge.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }, []);

  const handleCheckLauncherUpdates = useCallback(() => {
    if (isLauncherUpdaterBusy) return;
    const updater = window.larpLauncher?.updater;
    if (updater) {
      void updater.check().then(setUpdaterState);
    } else {
      setUpdaterState((prev) => ({
        ...prev,
        status: 'not-available',
        lastCheckedAt: new Date().toISOString(),
        message: 'Nightsecond is up to date.',
      }));
    }
  }, [isLauncherUpdaterBusy]);

  const handleDownloadLauncherUpdate = useCallback(() => {
    if (isLauncherUpdaterBusy || updaterState.status !== 'available') return;
    void window.larpLauncher?.updater.download().then(setUpdaterState);
  }, [isLauncherUpdaterBusy, updaterState.status]);

  const handleInstallLauncherUpdate = useCallback(() => {
    if (updaterState.status !== 'downloaded') return;
    void window.larpLauncher?.updater.install();
  }, [updaterState.status]);

  const handleDownloadOrInstallLauncher = useCallback(() => {
    if (updaterState.status === 'downloaded') {
      handleInstallLauncherUpdate();
    } else if (updaterState.status === 'available') {
      handleDownloadLauncherUpdate();
    } else {
      handleCheckLauncherUpdates();
    }
  }, [
    handleCheckLauncherUpdates,
    handleDownloadLauncherUpdate,
    handleInstallLauncherUpdate,
    updaterState.status,
  ]);

  const triggerAction = useCallback(
    (item: LauncherItem) => {
      switch (item.id) {
        case 'launcher_version':
        case 'check_launcher_updates':
          handleCheckLauncherUpdates();
          return;
        case 'download_or_install_launcher':
          handleDownloadOrInstallLauncher();
          return;
        case 'open_launcher_releases':
          handleOpenExternal(updaterState.repoUrl);
          return;
      }

      const bridge = window.larpLauncher?.larp;
      if (!bridge) return;

      switch (item.id) {
        case 'launch_game':
          handleLaunch();
          break;
        case 'game_directory':
          void bridge.pickGameDir().then(setSnapshot);
          break;
        case 'larp_directory':
          void bridge.pickLarpDir().then(setSnapshot);
          break;
        case 'installed_runtime':
        case 'check_updates_now':
          handleCheckUpdates();
          break;
        case 'install_or_update':
          handleInstallOrUpdate(false);
          break;
        case 'reinstall_full':
          handleInstallOrUpdate(true);
          break;
        case 'open_larp_folder':
          void bridge.openLarpDir();
          break;
      }
    },
    [
      handleCheckLauncherUpdates,
      handleCheckUpdates,
      handleDownloadOrInstallLauncher,
      handleInstallOrUpdate,
      handleLaunch,
      handleOpenExternal,
      updaterState.repoUrl,
    ],
  );

  const activateSelectedItem = useCallback(() => {
    if (!selectedItem) return;
    if (isLauncherUpdateItem(selectedItem.id)) {
      if (!isLauncherUpdaterBusy) triggerAction(selectedItem);
      return;
    }
    if (isBusy) return;
    if (selectedItem.kind === 'choice') {
      stepChoice(selectedItem, 1);
    } else if (selectedItem.kind === 'switch') {
      toggleSwitch(selectedItem);
    } else {
      triggerAction(selectedItem);
    }
  }, [
    isBusy,
    isLauncherUpdaterBusy,
    selectedItem,
    stepChoice,
    toggleSwitch,
    triggerAction,
  ]);

  const handleQuit = useCallback(() => {
    void window.larpLauncher?.window.close();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const key = event.key;
      if (showFirstRunSetup) {
        if (key === 'Escape') {
          event.preventDefault();
          handleQuit();
        }
        return;
      }

      if (key === 'ArrowDown') {
        event.preventDefault();
        setSelectedRow((selectedRowIndex + 1) % activeItems.length);
      } else if (key === 'ArrowUp') {
        event.preventDefault();
        setSelectedRow((selectedRowIndex - 1 + activeItems.length) % activeItems.length);
      } else if (key === 'ArrowLeft') {
        if (selectedItem?.kind === 'choice') {
          event.preventDefault();
          stepChoice(selectedItem, -1);
        } else if (selectedItem?.kind === 'switch') {
          event.preventDefault();
          toggleSwitch(selectedItem);
        }
      } else if (key === 'ArrowRight') {
        if (selectedItem?.kind === 'choice') {
          event.preventDefault();
          stepChoice(selectedItem, 1);
        } else if (selectedItem?.kind === 'switch') {
          event.preventDefault();
          toggleSwitch(selectedItem);
        }
      } else if (key === 'q' || key === 'Q') {
        event.preventDefault();
        stepTab(-1);
      } else if (key === 'e' || key === 'E') {
        event.preventDefault();
        stepTab(1);
      } else if (key === 'Enter') {
        if (
          !(document.activeElement instanceof HTMLButtonElement) &&
          !(document.activeElement instanceof HTMLAnchorElement)
        ) {
          event.preventDefault();
          activateSelectedItem();
        }
      } else if (key === 'Escape') {
        event.preventDefault();
        handleQuit();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activateSelectedItem,
    activeItems.length,
    handleQuit,
    selectedItem,
    selectedRowIndex,
    setSelectedRow,
    showFirstRunSetup,
    stepChoice,
    stepTab,
    toggleSwitch,
  ]);

  const getActionPresentation = (item: LauncherItem): ActionRowPresentation | undefined => {
    if (item.kind !== 'action') return undefined;

    const { config, install, latestRelease, updateAvailable, nextPackageMode, status } = snapshot;
    const consoleLabel = config.consoleProfile === 'series-s' ? 'Xbox Series S' : 'Xbox Series X';

    switch (item.id) {
      case 'launch_game':
        return {
          valueText: consoleLabel,
          badgeText:
            status.stage === 'running'
              ? 'Running'
              : isBusy
                ? 'Working'
                : !install.hasFullInstall
                  ? 'Install & Play'
                  : 'Play',
          badgeVariant: 'accent',
          disabled: isBusy || status.stage === 'running',
        };
      case 'game_directory':
        return {
          valueText: shortenPath(install.gameDir),
          badgeText: install.gameExeFound ? 'OK' : 'Browse',
          badgeVariant: install.gameDir && !install.gameExeFound ? 'warn' : 'default',
          disabled: isBusy,
        };
      case 'larp_directory':
        return {
          valueText: shortenPath(install.larpDir),
          badgeText: install.hasFullInstall ? 'Installed' : 'Browse',
          badgeVariant: 'default',
          disabled: isBusy,
        };
      case 'launcher_version': {
        const badgeText =
          updaterState.status === 'downloaded'
            ? 'Restart'
            : updaterState.status === 'downloading'
              ? `${updaterState.progress}%`
              : updaterState.status === 'available'
                ? 'Update Ready'
                : updaterState.status === 'checking'
                  ? 'Checking'
                  : updaterState.status === 'error'
                    ? 'Error'
                    : 'Up to Date';
        return {
          valueText: `v${updaterState.currentVersion}${
            updaterState.availableVersion ? ` → v${updaterState.availableVersion}` : ''
          }`,
          badgeText,
          badgeVariant:
            updaterState.status === 'available' || updaterState.status === 'downloaded'
              ? 'accent'
              : updaterState.status === 'error'
                ? 'warn'
                : 'default',
        };
      }
      case 'check_launcher_updates':
        return {
          valueText: updaterState.availableVersion
            ? `v${updaterState.availableVersion} available`
            : updaterState.lastCheckedAt
              ? `Checked ${updaterState.lastCheckedAt.slice(11, 16)}`
              : 'Ready to check',
          badgeText: updaterState.status === 'checking' ? 'Checking' : 'Check',
          disabled: isLauncherUpdaterBusy,
        };
      case 'download_or_install_launcher':
        return {
          valueText:
            updaterState.status === 'downloaded'
              ? `v${updaterState.availableVersion} ready`
              : updaterState.status === 'downloading'
                ? `Downloading (${updaterState.progress}%)`
                : updaterState.status === 'available'
                  ? `v${updaterState.availableVersion} available`
                  : 'Up to date',
          badgeText:
            updaterState.status === 'downloaded'
              ? 'Restart'
              : updaterState.status === 'available'
                ? 'Download'
                : updaterState.status === 'downloading'
                  ? 'Working'
                  : 'Check',
          badgeVariant:
            updaterState.status === 'available' || updaterState.status === 'downloaded'
              ? 'accent'
              : 'default',
          disabled: isLauncherUpdaterBusy,
        };
      case 'open_launcher_releases':
        return {
          valueText: 'View in browser',
          badgeText: 'Open ↗',
        };
      case 'installed_runtime':
        return {
          valueText: install.hasFullInstall
            ? `${install.installedVersion ?? 'Installed'}${
                updateAvailable && latestRelease ? ` → ${latestRelease.tagName}` : ''
              }`
            : 'Not installed',
          badgeText: !install.hasFullInstall
            ? 'Install'
            : updateAvailable
              ? 'Update Ready'
              : 'Up to Date',
          badgeVariant: !install.hasFullInstall || updateAvailable ? 'accent' : 'default',
        };
      case 'check_updates_now':
        return {
          valueText: latestRelease ? `Latest: ${latestRelease.tagName}` : 'Not checked',
          badgeText: status.stage === 'checking' ? 'Checking' : 'Check',
          disabled: isBusy,
        };
      case 'install_or_update': {
        const asset =
          nextPackageMode === 'full'
            ? latestRelease?.fullAsset
            : (latestRelease?.updateAsset ?? latestRelease?.fullAsset);
        return {
          valueText: asset
            ? formatBytes(asset.size)
            : !install.hasFullInstall
              ? 'Ready to install'
              : updateAvailable
                ? 'Update available'
                : 'Up to date',
          badgeText: !install.hasFullInstall ? 'Install' : 'Update',
          badgeVariant: !install.hasFullInstall || updateAvailable ? 'accent' : 'default',
          disabled: isBusy || status.stage === 'running',
        };
      }
      case 'reinstall_full': {
        const fullAsset = latestRelease?.fullAsset;
        return {
          valueText: fullAsset ? formatBytes(fullAsset.size) : 'Fresh copy',
          badgeText: 'Repair',
          disabled: isBusy || status.stage === 'running',
        };
      }
      case 'open_larp_folder':
        return {
          valueText: shortenPath(install.larpDir),
          badgeText: 'Open',
        };
      default:
        return { valueText: '' };
    }
  };

  let flatRowCursor = 0;

  const isSelectedLauncherItem = Boolean(selectedItem && isLauncherUpdateItem(selectedItem.id));
  const footerStatusMessage =
    isSelectedLauncherItem ||
    updaterState.status === 'downloading' ||
    updaterState.status === 'downloaded'
      ? updaterState.message
      : snapshot.status.message;
  const footerIsError = isSelectedLauncherItem
    ? updaterState.status === 'error'
    : snapshot.status.stage === 'error';

  const bannerKey = `${updaterState.status}:${updaterState.availableVersion ?? 'update'}`;
  const showPlayUpdateBanner =
    !showFirstRunSetup &&
    activeTab.id === 'play' &&
    (updaterState.status === 'available' ||
      updaterState.status === 'downloading' ||
      updaterState.status === 'downloaded') &&
    (updaterState.status === 'downloading' || dismissedBannerVersion !== bannerKey);

  return (
    <div className="launcher-shell">
      <PalmBackdrop />
      <TitleBar snapshot={snapshot} updaterState={updaterState} />

      {showFirstRunSetup ? (
        <FirstRunSetup
          snapshot={snapshot}
          isBusy={isTransferring}
          onPickGameDir={handlePickGameDir}
          onSelectConsoleProfile={handleSelectConsoleProfile}
          onSelectReleaseChannel={handleSelectReleaseChannel}
          onComplete={handleCompleteSetup}
        />
      ) : (
        <>
          <header className="launcher-header">
            <div className="header-top-row">
              <h1 className="launcher-title">Nightsecond</h1>
              <div className="header-repo-badge">
                <span>N2nd</span>
                <span>·</span>
                <strong>v{updaterState.currentVersion}</strong>
              </div>
            </div>

            <TabBar
              tabs={LAUNCHER_TABS}
              activeTabIndex={activeTabIndex}
              promptStyle="kbm"
              onSelectTab={setActiveTabIndex}
              onStepTab={stepTab}
            />

            {showPlayUpdateBanner && (
              <UpdateBanner
                updaterState={updaterState}
                onDownload={handleDownloadLauncherUpdate}
                onInstall={handleInstallLauncherUpdate}
                onViewUpdates={handleOpenUpdatesTab}
                onDismiss={() => setDismissedBannerVersion(bannerKey)}
              />
            )}
          </header>

          <main
            className="launcher-workspace"
            role="tabpanel"
            aria-labelledby={`tab-${activeTab.id}`}
          >
            <div className="list-column">
              <div className="list-scroll-frame">
                {activeTab.sections.map((section) => (
                  <section key={section.id} className="section-group">
                    <h2 className="section-heading">{section.title}</h2>
                    <ul className="option-list">
                      {section.items.map((item) => {
                        const rowIndex = flatRowCursor;
                        flatRowCursor += 1;

                        const isSelected = rowIndex === selectedRowIndex;

                        return (
                          <OptionRow
                            key={item.id}
                            item={item}
                            value={getItemValue(item)}
                            actionPresentation={getActionPresentation(item)}
                            isSelected={isSelected}
                            disabled={item.kind !== 'action' && isBusy}
                            rowRef={(el) => {
                              rowRefs.current[rowIndex] = el;
                            }}
                            onSelect={() => setSelectedRow(rowIndex)}
                            onStepChoice={(delta) => stepChoice(item, delta)}
                            onToggleSwitch={() => toggleSwitch(item)}
                            onTriggerAction={() => triggerAction(item)}
                          />
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>

              <div className="list-counter" aria-label="Selected option position">
                <span className="list-counter-now">{selectedRowIndex + 1}</span>
                <span className="list-counter-total"> / {activeItems.length}</span>
              </div>
            </div>

            {selectedItem && (
              <DetailPanel
                activeTabId={activeTab.id}
                item={selectedItem}
                currentValue={getItemValue(selectedItem)}
                snapshot={snapshot}
                updaterState={updaterState}
                isBusy={isBusy}
                onPickChoice={pickChoice}
                onLaunch={handleLaunch}
                onInstallOrUpdate={() => handleInstallOrUpdate(false)}
                onCheckUpdates={handleCheckUpdates}
                onOpenLarpDir={() => void window.larpLauncher?.larp.openLarpDir()}
                onCheckLauncherUpdates={handleCheckLauncherUpdates}
                onDownloadLauncherUpdate={handleDownloadLauncherUpdate}
                onInstallLauncherUpdate={handleInstallLauncherUpdate}
                onOpenReleasePage={handleOpenExternal}
              />
            )}
          </main>

          <FooterBar
            statusMessage={footerStatusMessage}
            isError={footerIsError}
            onNextTab={() => stepTab(1)}
            onSelectAction={activateSelectedItem}
            onQuit={handleQuit}
          />
        </>
      )}
    </div>
  );
}
