import { useMemo, useState, type ReactNode } from 'react';
import {
  FolderPlus,
  Gamepad2,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Star
} from 'lucide-react';
import type { GameEntry, SortBy, ViewLayout } from '@shared/types';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@renderer/components/ui/alert-dialog';
import { Button } from '@renderer/components/ui/button';
import { Card } from '@renderer/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@renderer/components/ui/empty';
import { Input } from '@renderer/components/ui/input';
import { Progress } from '@renderer/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select';
import { Spinner } from '@renderer/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@renderer/components/ui/toggle-group';
import { formatBytes } from '@renderer/lib/format';
import { cn } from '@renderer/lib/utils';
import { useLauncherStore } from '@renderer/stores/useLauncherStore';
import { GameCard } from './GameCard';

export function LibraryView(): ReactNode {
  const games = useLauncherStore((s) => s.games);
  const sessions = useLauncherStore((s) => s.sessions);
  const settings = useLauncherStore((s) => s.settings);
  const scanning = useLauncherStore((s) => s.scanning);
  const searchQuery = useLauncherStore((s) => s.searchQuery);
  const favoritesOnly = useLauncherStore((s) => s.favoritesOnly);
  const setSearchQuery = useLauncherStore((s) => s.setSearchQuery);
  const setFavoritesOnly = useLauncherStore((s) => s.setFavoritesOnly);
  const setViewLayout = useLauncherStore((s) => s.setViewLayout);
  const setSortBy = useLauncherStore((s) => s.setSortBy);
  const setView = useLauncherStore((s) => s.setView);
  const rescanLibrary = useLauncherStore((s) => s.rescanLibrary);
  const addLibraryRoot = useLauncherStore((s) => s.addLibraryRoot);
  const addSingleGameFolder = useLauncherStore((s) => s.addSingleGameFolder);
  const updateGame = useLauncherStore((s) => s.updateGame);
  const removeGame = useLauncherStore((s) => s.removeGame);
  const launchGame = useLauncherStore((s) => s.launchGame);
  const stopGame = useLauncherStore((s) => s.stopGame);

  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<GameEntry | null>(null);
  const [removingGame, setRemovingGame] = useState(false);

  const totalSize = useMemo(
    () => games.reduce((sum, g) => sum + (g.installSizeBytes || 0), 0),
    [games]
  );

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = games.filter((g) => {
      if (favoritesOnly && !g.favorite) return false;
      if (!q) return true;
      return (
        g.displayName.toLowerCase().includes(q) ||
        g.publisherDisplayName.toLowerCase().includes(q) ||
        g.identityName.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (settings.sortBy === 'playtime') return b.playtimeSeconds - a.playtimeSeconds;
      if (settings.sortBy === 'size') return b.installSizeBytes - a.installSizeBytes;
      if (settings.sortBy === 'lastPlayed') {
        const at = a.lastPlayedAt ? Date.parse(a.lastPlayedAt) : 0;
        const bt = b.lastPlayedAt ? Date.parse(b.lastPlayedAt) : 0;
        return bt - at;
      }
      return a.displayName.localeCompare(b.displayName);
    });
  }, [favoritesOnly, games, searchQuery, settings.sortBy]);

  return (
    <section className="mx-auto flex h-full max-w-6xl flex-col gap-5">
      {/* Header */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1
              id="library-heading"
              tabIndex={-1}
              className="text-lg font-semibold tracking-tight text-foreground outline-none"
            >
              Library
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {games.length} {games.length === 1 ? 'title' : 'titles'}
              {totalSize > 0 ? ` · ${formatBytes(totalSize)}` : ''}
              {sessions.length > 0 ? ` · ${sessions.length} running` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void rescanLibrary()}
              disabled={scanning}
            >
              {scanning ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <RefreshCw data-icon="inline-start" />
              )}
              <span>{scanning ? 'Scanning...' : 'Rescan'}</span>
            </Button>
            <Button size="sm" onClick={() => setAddDialogOpen(true)}>
              <Plus data-icon="inline-start" />
              <span>Add Games</span>
            </Button>
          </div>
        </div>

        {scanning ? (
          <Progress value={null} className="h-1" aria-label="Scanning game library folders" />
        ) : null}
      </div>

      {/* Runtime Setup Notice */}
      {settings.xclBuilds.length === 0 ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="text-xs">
            <p className="font-medium text-foreground">No XCL executable configured</p>
            <p className="mt-0.5 text-muted-foreground">
              Download &amp; build <span className="font-mono text-foreground/90">xcl-dev/xcl</span>{' '}
              or link an existing <span className="font-mono text-foreground/90">xcl.exe</span> in
              Settings.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setView('settings')}>
            <Settings data-icon="inline-start" />
            <span>Configure XCL</span>
          </Button>
        </Card>
      ) : null}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search titles, publishers, or identity..."
            aria-label="Search installed games"
            className="pl-8"
          />
        </div>

        <Button
          variant={favoritesOnly ? 'secondary' : 'outline'}
          size="sm"
          aria-pressed={favoritesOnly}
          onClick={() => setFavoritesOnly(!favoritesOnly)}
        >
          <Star data-icon="inline-start" fill={favoritesOnly ? 'currentColor' : 'none'} />
          <span>Pinned</span>
        </Button>

        <Select value={settings.sortBy} onValueChange={(v) => void setSortBy(v as SortBy)}>
          <SelectTrigger size="sm" className="w-36 text-xs" aria-label="Sort games by">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectGroup>
              <SelectItem value="name">Name</SelectItem>
              <SelectItem value="lastPlayed">Recently played</SelectItem>
              <SelectItem value="playtime">Most played</SelectItem>
              <SelectItem value="size">Install size</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-label="Library layout"
          value={settings.viewLayout}
          onValueChange={(next) => {
            if (next === 'grid' || next === 'list') {
              void setViewLayout(next as ViewLayout);
            }
          }}
        >
          <ToggleGroupItem value="grid" aria-label="Grid view" className="h-8 px-2.5">
            <LayoutGrid />
          </ToggleGroupItem>
          <ToggleGroupItem value="list" aria-label="List view" className="h-8 px-2.5">
            <List />
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {/* Empty State or Cards */}
      {games.length === 0 ? (
        <Empty className="border border-border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Gamepad2 />
            </EmptyMedia>
            <EmptyTitle className="text-sm">No titles indexed yet</EmptyTitle>
            <EmptyDescription className="text-xs">
              Add a library folder or an unpacked Xbox Series X|S directory containing{' '}
              <span className="font-mono text-foreground/90">MicrosoftGame.config</span>.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" onClick={() => void addLibraryRoot()}>
                <FolderPlus data-icon="inline-start" />
                <span>Add Library Folder</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => void addSingleGameFolder()}>
                <Plus data-icon="inline-start" />
                <span>Add Single Title</span>
              </Button>
            </div>
          </EmptyContent>
        </Empty>
      ) : filteredGames.length === 0 ? (
        <Empty className="border border-border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Search />
            </EmptyMedia>
            <EmptyTitle className="text-sm">No matching titles</EmptyTitle>
            <EmptyDescription className="text-xs">
              No installed games match your current search or filter.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setFavoritesOnly(false);
              }}
            >
              Reset filters
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div
          className={cn(
            'pb-6',
            settings.viewLayout === 'grid'
              ? 'grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3.5'
              : 'flex flex-col gap-2.5'
          )}
        >
          {filteredGames.map((game, index) => (
            <GameCard
              key={game.id}
              game={game}
              index={index}
              layout={settings.viewLayout}
              session={sessions.find((s) => s.gameId === game.id)}
              onOpenDetail={(id) => setView('game-detail', id)}
              onLaunch={(id) => void launchGame(id)}
              onStop={(id) => void stopGame(id)}
              onToggleFavorite={(g) => void updateGame({ gameId: g.id, favorite: !g.favorite })}
              onRemove={(g) => setConfirmRemove(g)}
            />
          ))}
        </div>
      )}

      {/* Add Games Dialog (shadcn Dialog) */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm">Add Xbox Series X|S Titles</DialogTitle>
            <DialogDescription className="text-xs">
              Nightsecond reads MicrosoftGame.config manifests from unpacked GDK folders.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setAddDialogOpen(false);
                void addLibraryRoot();
              }}
              className="flex cursor-pointer flex-col items-start gap-1.5 rounded-lg border border-border bg-card p-3.5 text-left transition-colors hover:bg-accent"
            >
              <FolderPlus className="size-4 text-muted-foreground" aria-hidden="true" />
              <span className="text-xs font-medium text-foreground">Scan Library Folder</span>
              <span className="text-[11px] leading-relaxed text-muted-foreground">
                Watch a parent directory (e.g. <span className="font-mono">D:\XboxGames</span>) to
                index all unpacked titles automatically.
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAddDialogOpen(false);
                void addSingleGameFolder();
              }}
              className="flex cursor-pointer flex-col items-start gap-1.5 rounded-lg border border-border bg-card p-3.5 text-left transition-colors hover:bg-accent"
            >
              <Plus className="size-4 text-muted-foreground" aria-hidden="true" />
              <span className="text-xs font-medium text-foreground">Add Single Title</span>
              <span className="text-[11px] leading-relaxed text-muted-foreground">
                Select one unpacked title directory containing{' '}
                <span className="font-mono">MicrosoftGame.config</span>.
              </span>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Remove Confirmation (shadcn AlertDialog) */}
      <AlertDialog
        open={Boolean(confirmRemove)}
        onOpenChange={(open) => {
          if (!open && !removingGame) setConfirmRemove(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-sm">Remove from Library?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Remove <strong className="text-foreground">{confirmRemove?.displayName}</strong> from
              Nightsecond? Game files and saves on disk remain untouched. If it lives inside a
              watched Library Folder, it will reappear on the next rescan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel size="sm" disabled={removingGame}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructiveSolid"
              size="sm"
              disabled={removingGame}
              onClick={(e) => {
                e.preventDefault();
                if (!confirmRemove) return;
                setRemovingGame(true);
                void removeGame(confirmRemove.id).finally(() => {
                  setRemovingGame(false);
                  setConfirmRemove(null);
                });
              }}
            >
              {removingGame ? <Spinner data-icon="inline-start" /> : null}
              <span>{removingGame ? 'Removing...' : 'Remove'}</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
