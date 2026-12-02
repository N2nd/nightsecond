import { useEffect, type ReactNode } from 'react';
import { Sidebar } from './components/Sidebar';
import { TitleBar } from './components/TitleBar';
import { Toaster } from './components/ui/sonner';
import { Spinner } from './components/ui/spinner';
import { TooltipProvider } from './components/ui/tooltip';
import { DiagnosticsView } from './features/diagnostics/DiagnosticsView';
import { GameDetailView } from './features/game-detail/GameDetailView';
import { LibraryView } from './features/library/LibraryView';
import { SettingsView } from './features/settings/SettingsView';
import { useLauncherStore } from './stores/useLauncherStore';

export function App(): ReactNode {
  const init = useLauncherStore((s) => s.init);
  const initialized = useLauncherStore((s) => s.initialized);
  const activeView = useLauncherStore((s) => s.activeView);
  const toggleUiMode = useLauncherStore((s) => s.toggleUiMode);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    void init().then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
  }, [init]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        void toggleUiMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleUiMode]);

  return (
    <TooltipProvider delayDuration={350}>
      <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
        <TitleBar />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <Sidebar />

          <main className="ns-scroll min-w-0 flex-1 overflow-y-auto px-6 py-5">
            {!initialized ? (
              <div className="flex h-full items-center justify-center gap-2 text-xs text-muted-foreground">
                <Spinner />
                <span>Loading Nightsecond...</span>
              </div>
            ) : activeView === 'game-detail' ? (
              <GameDetailView />
            ) : activeView === 'diagnostics' ? (
              <DiagnosticsView />
            ) : activeView === 'settings' ? (
              <SettingsView />
            ) : (
              <LibraryView />
            )}
          </main>
        </div>

        <Toaster position="bottom-right" richColors={false} />
      </div>
    </TooltipProvider>
  );
}
