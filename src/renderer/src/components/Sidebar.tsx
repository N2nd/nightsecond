import type { ReactNode } from 'react';
import {
  ExternalLink,
  Gamepad2,
  Library,
  Settings,
  TerminalSquare
} from 'lucide-react';
import { Separator } from '@renderer/components/ui/separator';
import { useLauncherStore } from '@renderer/stores/useLauncherStore';

export function Sidebar(): ReactNode {
  const activeView = useLauncherStore((s) => s.activeView);
  const selectedGameId = useLauncherStore((s) => s.selectedGameId);
  const setView = useLauncherStore((s) => s.setView);
  const uiMode = useLauncherStore((s) => s.settings.uiMode);
  const xclBuilds = useLauncherStore((s) => s.settings.xclBuilds);
  const games = useLauncherStore((s) => s.games);
  const sessions = useLauncherStore((s) => s.sessions);

  const favorites = games.filter((g) => g.favorite);
  const defaultBuild = xclBuilds.find((b) => b.isDefault) ?? xclBuilds[0];

  const navItemClass = (active: boolean): string =>
    `flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
      active
        ? 'bg-accent text-foreground'
        : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
    }`;

  return (
    <aside
      aria-label="Primary Navigation"
      className="flex w-56 shrink-0 flex-col justify-between border-r border-border bg-sidebar p-2.5"
    >
      <div className="ns-scroll flex flex-col gap-4 overflow-y-auto">
        <nav className="flex flex-col gap-0.5">
          <button
            type="button"
            onClick={() => setView('library')}
            className={navItemClass(activeView === 'library' || activeView === 'game-detail')}
          >
            <Library className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>Library</span>
            <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
              {games.length}
            </span>
          </button>

          {uiMode === 'advanced' ? (
            <button
              type="button"
              onClick={() => setView('diagnostics')}
              className={navItemClass(activeView === 'diagnostics')}
            >
              <TerminalSquare
                className="h-4 w-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span>Diagnostics</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setView('settings')}
            className={navItemClass(activeView === 'settings')}
          >
            <Settings className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>Settings</span>
          </button>
        </nav>

        {favorites.length > 0 ? (
          <section aria-label="Pinned Titles" className="flex flex-col gap-1">
            <h2 className="px-2.5 text-[11px] font-medium text-muted-foreground">Pinned</h2>
            <ul className="flex flex-col gap-0.5">
              {favorites.map((game) => {
                const isRunning = sessions.some((s) => s.gameId === game.id);
                const isSelected = activeView === 'game-detail' && selectedGameId === game.id;
                return (
                  <li key={game.id}>
                    <button
                      type="button"
                      onClick={() => setView('game-detail', game.id)}
                      className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-accent text-foreground font-medium'
                          : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                      }`}
                    >
                      <Gamepad2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{game.displayName}</span>
                      {isRunning ? (
                        <span
                          className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                          title="Running"
                        />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 pt-2">
        <Separator />
        <button
          type="button"
          onClick={() => setView('settings')}
          className="flex flex-col gap-0.5 rounded-md border border-border bg-card px-2.5 py-2 text-left transition-colors hover:bg-accent/60 cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>XCL Runtime</span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  defaultBuild ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
              <span>{defaultBuild ? 'Ready' : 'Unset'}</span>
            </span>
          </div>
          <p className="truncate text-xs font-medium text-foreground">
            {defaultBuild ? defaultBuild.name : 'Select xcl.exe'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => void window.nightsecond.system.openExternal('https://github.com/xcl-dev/xcl')}
          className="flex items-center justify-between rounded-md px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground cursor-pointer"
        >
          <span>xcl-dev/xcl</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
