import { useState, type ReactNode } from 'react';
import { FolderOpen, RotateCcw, Trash2 } from 'lucide-react';
import type { CacheInfo, NvidiaDxCacheScope } from '@shared/types';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@renderer/components/ui/alert-dialog';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Spinner } from '@renderer/components/ui/spinner';
import { formatBytes } from '@renderer/lib/format';
import { useLauncherStore } from '@renderer/stores/useLauncherStore';

const FOUR_GB = 4 * 1024 * 1024 * 1024;

interface NvidiaDxCacheResetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cacheInfo: CacheInfo | null;
  titleKey?: string;
  onCompleted?: (nextCacheInfo: CacheInfo) => void;
}

export function NvidiaDxCacheResetDialog({
  open,
  onOpenChange,
  cacheInfo,
  titleKey = '',
  onCompleted
}: NvidiaDxCacheResetDialogProps): ReactNode {
  const notify = useLauncherStore((s) => s.notify);
  const [resettingScope, setResettingScope] = useState<NvidiaDxCacheScope | null>(null);

  const xclBytes = cacheInfo?.nvidiaXclBytes ?? 0;
  const xclFiles = cacheInfo?.nvidiaXclFileCount ?? 0;
  const allBytes = cacheInfo?.nvidiaAllBytes ?? 0;
  const allFiles = cacheInfo?.nvidiaAllFileCount ?? 0;
  const isAtCap = xclBytes >= FOUR_GB;

  const handleReset = async (scope: NvidiaDxCacheScope): Promise<void> => {
    setResettingScope(scope);
    try {
      const res = await window.nightsecond.diagnostics.resetNvidiaDxCache(scope, titleKey);
      onCompleted?.(res.cacheInfo);
      const label = scope === 'xcl' ? 'XCL NVIDIA DXCache' : 'NVIDIA DXCache';
      if (res.deletedFiles === 0 && res.skippedFiles === 0) {
        notify('info', `No ${label} files found to remove.`);
      } else {
        const skippedNote =
          res.skippedFiles > 0 ? ` (${res.skippedFiles} locked by active apps)` : '';
        notify(
          'success',
          `Reset ${label}: removed ${res.deletedFiles} ${res.deletedFiles === 1 ? 'file' : 'files'} (${formatBytes(res.freedBytes)})${skippedNote}.`
        );
      }
      onOpenChange(false);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setResettingScope(null);
    }
  };

  const handleOpenFolder = async (): Promise<void> => {
    if (!cacheInfo?.nvidiaDxCachePath) return;
    const res = await window.nightsecond.system.openPath(cacheInfo.nvidiaDxCachePath);
    if (!res.ok) {
      notify('error', `Could not open folder: ${cacheInfo.nvidiaDxCachePath}`);
    }
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && resettingScope === null) onOpenChange(false);
      }}
    >
      <AlertDialogContent className="sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-sm">Reset NVIDIA DXCache?</AlertDialogTitle>
          <AlertDialogDescription className="text-xs leading-relaxed">
            NVIDIA stores compiled D3D12 shaders for <span className="font-mono">xcl.exe</span> in{' '}
            <span className="font-mono">*a9dbc29925*.nvph</span> files. When they approach the 4 GB
            driver cap, titles can trigger GPU hangs (<span className="font-mono">DEVICE_REMOVED</span>
            ). Resetting XCL&apos;s files starts them fresh without touching other games.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-md border border-border bg-background p-2.5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] text-muted-foreground">XCL (.nvph)</span>
                {isAtCap ? (
                  <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">
                    ≥ 4 GB cap
                  </Badge>
                ) : null}
              </div>
              <p className="mt-1 text-sm font-semibold text-foreground tabular-nums">
                {formatBytes(xclBytes)}
              </p>
              <p className="text-[10px] text-muted-foreground tabular-nums">
                {xclFiles.toLocaleString()} {xclFiles === 1 ? 'file' : 'files'}
              </p>
            </div>

            <div className="rounded-md border border-border bg-background p-2.5">
              <span className="text-[11px] text-muted-foreground">All NVIDIA DXCache</span>
              <p className="mt-1 text-sm font-semibold text-foreground tabular-nums">
                {formatBytes(allBytes)}
              </p>
              <p className="text-[10px] text-muted-foreground tabular-nums">
                {allFiles.toLocaleString()} {allFiles === 1 ? 'file' : 'files'}
              </p>
            </div>
          </div>

          {cacheInfo?.nvidiaDxCachePath ? (
            <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-1.5">
              <span
                className="truncate font-mono text-[10px] text-muted-foreground"
                title={cacheInfo.nvidiaDxCachePath}
              >
                {cacheInfo.nvidiaDxCachePath}
              </span>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => void handleOpenFolder()}
                disabled={resettingScope !== null}
              >
                <FolderOpen data-icon="inline-start" />
                <span>Open</span>
              </Button>
            </div>
          ) : null}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel size="sm" disabled={resettingScope !== null}>
            Cancel
          </AlertDialogCancel>
          <Button
            variant="secondary"
            size="sm"
            disabled={resettingScope !== null}
            onClick={() => void handleReset('xcl')}
          >
            {resettingScope === 'xcl' ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RotateCcw data-icon="inline-start" />
            )}
            <span>
              {resettingScope === 'xcl'
                ? 'Resetting XCL...'
                : `Reset XCL Only (${formatBytes(xclBytes)})`}
            </span>
          </Button>
          <Button
            variant="destructiveSolid"
            size="sm"
            disabled={resettingScope !== null}
            onClick={() => void handleReset('all')}
          >
            {resettingScope === 'all' ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Trash2 data-icon="inline-start" />
            )}
            <span>
              {resettingScope === 'all'
                ? 'Resetting All...'
                : `Reset All (${formatBytes(allBytes)})`}
            </span>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
