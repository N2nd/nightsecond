import type { ReactNode } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';
import type { UiMode } from '@shared/types';
import nightsecondLogo from '@renderer/assets/logo.png';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Spinner } from '@renderer/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@renderer/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip';
import { useLauncherStore } from '@renderer/stores/useLauncherStore';

export function TitleBar(): ReactNode {
  const uiMode = useLauncherStore((s) => s.settings.uiMode);
  const setUiMode = useLauncherStore((s) => s.setUiMode);
  const sessions = useLauncherStore((s) => s.sessions);
  const activePrecompiles = useLauncherStore((s) => s.activePrecompiles);
  const repoProgress = useLauncherStore((s) => s.repoProgress);
  const isMaximized = useLauncherStore((s) => s.isMaximized);
  const setView = useLauncherStore((s) => s.setView);

  const runningCount = sessions.length;
  const primaryPrecompile = activePrecompiles[0];

  return (
    <header className="ns-drag flex h-10 shrink-0 items-center justify-between border-b border-border bg-sidebar px-3">
      <div className="ns-no-drag flex items-center gap-2">
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setView('library')}
          className="px-1.5 text-foreground"
        >
          <img
            src={nightsecondLogo}
            alt=""
            aria-hidden="true"
            className="size-4 shrink-0 object-contain"
          />
          <span className="text-[13px] font-semibold tracking-tight">Nightsecond</span>
          <Badge variant="outline" className="px-1.5 py-0 font-mono text-[10px] uppercase">
            XCL
          </Badge>
        </Button>

        {runningCount > 0 ? (
          <Button
            variant="secondary"
            size="xs"
            onClick={() =>
              setView(
                uiMode === 'advanced' ? 'diagnostics' : 'game-detail',
                sessions[0]?.gameId
              )
            }
          >
            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
            <span>
              {runningCount === 1
                ? sessions[0]?.displayName
                : `${runningCount} running`}
            </span>
          </Button>
        ) : null}

        {primaryPrecompile ? (
          <Button
            variant="secondary"
            size="xs"
            onClick={() =>
              setView(
                uiMode === 'advanced' ? 'diagnostics' : 'game-detail',
                primaryPrecompile.gameId
              )
            }
          >
            <Spinner data-icon="inline-start" />
            <span className="tabular-nums">
              {activePrecompiles.length === 1
                ? `Precompiling ${primaryPrecompile.displayName}${
                    primaryPrecompile.percent !== null ? ` · ${primaryPrecompile.percent}%` : ''
                  }`
                : `Precompiling ${activePrecompiles.length} titles`}
            </span>
          </Button>
        ) : null}

        {repoProgress?.active ? (
          <Button variant="secondary" size="xs" onClick={() => setView('settings')}>
            <Spinner data-icon="inline-start" />
            <span className="tabular-nums">
              {repoProgress.phase}
              {repoProgress.percent !== null ? ` · ${repoProgress.percent}%` : ''}
            </span>
          </Button>
        ) : null}
      </div>

      {/* shadcn ToggleGroup for Simple / Advanced switch */}
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="ns-no-drag">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-label="Interface Mode"
              value={uiMode}
              onValueChange={(next) => {
                if (next === 'simple' || next === 'advanced') {
                  void setUiMode(next as UiMode);
                }
              }}
            >
              <ToggleGroupItem value="simple" className="h-7 px-2.5 text-[11px]">
                Simple
              </ToggleGroupItem>
              <ToggleGroupItem value="advanced" className="h-7 px-2.5 text-[11px]">
                Advanced
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          Switch between Simple and Advanced mode (Ctrl+Shift+A)
        </TooltipContent>
      </Tooltip>

      {/* Window controls */}
      <div className="ns-no-drag flex items-center gap-0.5">
        <Button
          variant="ghost"
          size="iconSm"
          aria-label="Minimize window"
          onClick={() => void window.nightsecond.window.minimize()}
        >
          <Minus />
        </Button>
        <Button
          variant="ghost"
          size="iconSm"
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
          onClick={() => void window.nightsecond.window.toggleMaximize()}
        >
          {isMaximized ? <Copy /> : <Square />}
        </Button>
        <Button
          variant="ghost"
          size="iconSm"
          aria-label="Close window"
          onClick={() => void window.nightsecond.window.close()}
          className="hover:bg-destructive hover:text-destructive-foreground"
        >
          <X />
        </Button>
      </div>
    </header>
  );
}
