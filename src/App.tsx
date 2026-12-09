import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LarpSnapshot } from '../electron/larpTypes';
import {
  LAUNCHER_TABS,
  createFallbackSnapshot,
  formatBytes,
  getTabItems,
  shortenPath,
} from './data/launcherData';
import type { LauncherItem } from './data/launcherData';
import { TitleBar } from './components/TitleBar';
import { PalmBackdrop } from './components/PalmBackdrop';
import { TabBar } from './components/TabBar';
import { OptionRow, type ActionRowPresentation } from './components/OptionRow';
import { DetailPanel } from './components/DetailPanel';
import { FooterBar } from './components/FooterBar';

export function App() {
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [selectedRowByTab, setSelectedRowByTab] = useState<Record<string, number>>({});
  const [snapshot, setSnapshot] = useState<LarpSnapshot>(() => createFallbackSnapshot());

  const rowRefs = useRef<Array<HTMLLIElement | null>>([]);
  const startupCheckedRef = useRef(false);

  const activeTab = LAUNCHER_TABS[activeTabIndex];
  const activeItems = useMemo(() => getTabItems(activeTab), [activeTab]);
  const selectedRowIndex = Math.min(
    selectedRowByTab[activeTab.id] ?? 0,
    Math.max(activeItems.length - 1, 0),
  );
  const selectedItem = activeItems[selectedRowIndex] ?? activeItems[0];

  const isBusy =
    snapshot.status.stage === 'checking' ||
    snapshot.status.stage === 'downloading' ||
    snapshot.status.stage === 'verifying' ||
    snapshot.status.stage === 'extracting' ||
    snapshot.status.stage === 'launching';

  useEffect(() => {
    const bridge = window.larpLauncher?.larp;
    if (!bridge) return;

    const unsubscribe = bridge.onSnapshot((next) => {
      setSnapshot(next);
    });

    void bridge.getSnapshot().then((initial) => {
      setSnapshot(initial);
      if (!startupCheckedRef.current) {
        startupCheckedRef.current = true;
        void bridge.checkUpdates();
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    document.title = `${activeTab.label} | LARP Launcher`;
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

  const triggerAction = useCallback(
    (item: LauncherItem) => {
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
    [handleCheckUpdates, handleInstallOrUpdate, handleLaunch],
  );

  const activateSelectedItem = useCallback(() => {
    if (!selectedItem || isBusy) return;
    if (selectedItem.kind === 'choice') {
      stepChoice(selectedItem, 1);
    } else if (selectedItem.kind === 'switch') {
      toggleSwitch(selectedItem);
    } else {
      triggerAction(selectedItem);
    }
  }, [isBusy, selectedItem, stepChoice, toggleSwitch, triggerAction]);

  const handleQuit = useCallback(() => {
    void window.larpLauncher?.window.close();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const key = event.key;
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
      } else if (key === 'Escape') {
        event.preventDefault();
        handleQuit();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeItems.length,
    handleQuit,
    selectedItem,
    selectedRowIndex,
    setSelectedRow,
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
      case 'installed_runtime':
        return {
          valueText: install.hasFullInstall
            ? `${install.installedVersion ?? 'Installed'}${
                updateAvailable && latestRelease ? ` → ${latestRelease.tagName}` : ''
              }`
            : 'Not installed yet',
          badgeText: !install.hasFullInstall
            ? 'First Install'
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
            ? `${nextPackageMode === 'full' ? 'FULL' : 'UPDATE'} · ${formatBytes(asset.size)}`
            : nextPackageMode === 'full'
              ? 'Downloads FULL.zip'
              : 'Downloads UPDATE.zip',
          badgeText: !install.hasFullInstall ? 'Install' : 'Update',
          badgeVariant: !install.hasFullInstall || updateAvailable ? 'accent' : 'default',
          disabled: isBusy || status.stage === 'running',
        };
      }
      case 'reinstall_full': {
        const fullAsset = latestRelease?.fullAsset;
        return {
          valueText: fullAsset ? `FULL · ${formatBytes(fullAsset.size)}` : 'Full package',
          badgeText: 'Reinstall',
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

  return (
    <div className="launcher-shell">
      <PalmBackdrop />
      <TitleBar snapshot={snapshot} />

      <header className="launcher-header">
        <div className="header-top-row">
          <h1 className="launcher-title">LARP Launcher</h1>
          <div className="header-repo-badge">
            <span>gamingwithhomie/larp</span>
            <span>·</span>
            <strong>{snapshot.latestRelease?.tagName ?? snapshot.install.installedVersion ?? 'GitHub'}</strong>
          </div>
        </div>

        <TabBar
          tabs={LAUNCHER_TABS}
          activeTabIndex={activeTabIndex}
          promptStyle="kbm"
          onSelectTab={setActiveTabIndex}
          onStepTab={stepTab}
        />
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
            isBusy={isBusy}
            onPickChoice={pickChoice}
            onLaunch={handleLaunch}
            onInstallOrUpdate={() => handleInstallOrUpdate(false)}
            onCheckUpdates={handleCheckUpdates}
            onOpenReleasePage={(url) => void window.larpLauncher?.larp.openExternal(url)}
          />
        )}
      </main>

      <FooterBar
        statusMessage={snapshot.status.message}
        isError={snapshot.status.stage === 'error'}
        onNextTab={() => stepTab(1)}
        onSelectAction={activateSelectedItem}
        onQuit={handleQuit}
      />
    </div>
  );
}
