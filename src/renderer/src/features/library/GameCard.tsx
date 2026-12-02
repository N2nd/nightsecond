import type { ReactNode } from 'react';
import {
  Clock,
  FolderOpen,
  Gamepad2,
  HardDrive,
  MoreVertical,
  Play,
  SlidersHorizontal,
  Square,
  Star,
  Trash2
} from 'lucide-react';
import type { GameEntry, RunningSession, ViewLayout } from '@shared/types';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip';
import { formatBytes, formatPlaytime, formatRelativeDate } from '@renderer/lib/format';
import { cn } from '@renderer/lib/utils';

interface GameCardProps {
  game: GameEntry;
  index: number;
  layout: ViewLayout;
  session?: RunningSession;
  onOpenDetail: (gameId: string) => void;
  onLaunch: (gameId: string) => void;
  onStop: (gameId: string) => void;
  onToggleFavorite: (game: GameEntry) => void;
  onRemove: (game: GameEntry) => void;
}

export function GameCard({
  game,
  index,
  layout,
  session,
  onOpenDetail,
  onLaunch,
  onStop,
  onToggleFavorite,
  onRemove
}: GameCardProps): ReactNode {
  const artwork = game.customCoverPath ?? game.splashPath ?? game.storeLogoPath ?? game.logoPath;
  const isRunning = Boolean(session);

  return (
    <article
      className={cn(
        'ns-game-card',
        layout === 'list' && 'ns-game-card-list',
        index >= 6 && 'ns-card-deferred'
      )}
    >
      {/* Media Region */}
      <div className="ns-card-media relative aspect-video w-full overflow-hidden bg-muted">
        {artwork ? (
          <img
            src={artwork}
            alt={`${game.displayName} cover artwork`}
            loading={index < 6 ? 'eager' : 'lazy'}
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center bg-background/60">
            <Gamepad2 className="size-8 text-muted-foreground/35" aria-hidden="true" />
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-card/90 to-transparent" />

        <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5">
          {isRunning ? (
            <Badge variant="default" className="bg-background/85 backdrop-blur-sm">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
              <span>Running</span>
            </Badge>
          ) : null}
          {game.version && game.version !== '0.0.0.0' ? (
            <Badge
              variant="outline"
              className="bg-background/75 font-mono text-[10px] backdrop-blur-sm"
            >
              v{game.version}
            </Badge>
          ) : null}
        </div>

        <Button
          variant="outline"
          size="iconSm"
          onClick={() => onToggleFavorite(game)}
          aria-label={game.favorite ? `Unpin ${game.displayName}` : `Pin ${game.displayName}`}
          aria-pressed={game.favorite}
          className={cn(
            'absolute top-2 right-2 bg-background/80 backdrop-blur-sm',
            game.favorite ? 'text-foreground' : 'text-muted-foreground'
          )}
        >
          <Star fill={game.favorite ? 'currentColor' : 'none'} />
        </Button>
      </div>

      {/* Header Region */}
      <hgroup className="px-3.5 pt-3">
        <h3 className="text-[13px] leading-snug font-medium text-foreground">
          <button
            type="button"
            onClick={() => onOpenDetail(game.id)}
            className="ns-card-primary ns-vt-title cursor-pointer text-left"
          >
            {game.displayName}
          </button>
        </h3>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
          {game.publisherDisplayName}
        </p>
      </hgroup>

      {/* Metadata Region */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 pt-2 text-[11px] text-muted-foreground tabular-nums">
        <span className="inline-flex items-center gap-1" title="Total playtime">
          <Clock className="size-3" aria-hidden="true" />
          <span>{formatPlaytime(game.playtimeSeconds)}</span>
        </span>
        {game.installSizeBytes > 0 ? (
          <span className="inline-flex items-center gap-1" title="Install size">
            <HardDrive className="size-3" aria-hidden="true" />
            <span>{formatBytes(game.installSizeBytes)}</span>
          </span>
        ) : null}
        <span className="ml-auto text-[10px]">{formatRelativeDate(game.lastPlayedAt)}</span>
      </div>

      {/* Footer Action Region */}
      <footer className="flex items-center gap-1.5 px-3.5 pt-3 pb-3">
        {isRunning ? (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onStop(game.id)}
            className="flex-1"
          >
            <Square data-icon="inline-start" />
            <span>Stop</span>
          </Button>
        ) : (
          <Button variant="default" size="sm" onClick={() => onLaunch(game.id)} className="flex-1">
            <Play data-icon="inline-start" fill="currentColor" />
            <span>Play</span>
          </Button>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              onClick={() => onOpenDetail(game.id)}
              aria-label={`Configure ${game.displayName}`}
            >
              <SlidersHorizontal />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Title settings</TooltipContent>
        </Tooltip>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label={`More actions for ${game.displayName}`}
            >
              <MoreVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => onOpenDetail(game.id)}>
                <SlidersHorizontal />
                <span>Title Settings</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => void window.nightsecond.system.openPath(game.installDir)}
              >
                <FolderOpen />
                <span>Open Game Folder</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onToggleFavorite(game)}>
                <Star />
                <span>{game.favorite ? 'Unpin Title' : 'Pin to Sidebar'}</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem variant="destructive" onSelect={() => onRemove(game)}>
                <Trash2 />
                <span>Remove from Library</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </footer>
    </article>
  );
}
