import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Copy, Search, Trash2 } from 'lucide-react';
import type { LogLevel, LogLine } from '@shared/types';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select';
import { Switch } from '@renderer/components/ui/switch';
import { cn } from '@renderer/lib/utils';

interface VirtualizedLogViewerProps {
  lines: LogLine[];
  onClear?: () => void;
  emptyText?: string;
  heightClassName?: string;
}

const LEVEL_COLOR: Record<LogLevel, string> = {
  trace: 'text-muted-foreground/70',
  debug: 'text-muted-foreground',
  info: 'text-foreground/80',
  warn: 'text-amber-300',
  error: 'text-destructive'
};

export function VirtualizedLogViewer({
  lines,
  onClear,
  emptyText = 'No log output yet. Launch a title to stream stdout, stderr, and XCL output here.',
  heightClassName = 'h-96'
}: VirtualizedLogViewerProps): ReactNode {
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<LogLevel | 'all'>('all');
  const [autoFollow, setAutoFollow] = useState(true);
  const parentRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lines.filter((line) => {
      if (levelFilter !== 'all' && line.level !== levelFilter) return false;
      if (q && !line.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [lines, levelFilter, query]);

  const virtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 22,
    overscan: 20
  });

  useEffect(() => {
    if (autoFollow && filtered.length > 0) {
      virtualizer.scrollToIndex(filtered.length - 1, { align: 'end' });
    }
  }, [autoFollow, filtered.length, virtualizer]);

  const handleCopy = (): void => {
    const text = filtered
      .map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.text}`)
      .join('\n');
    void navigator.clipboard.writeText(text);
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <div className="relative min-w-44 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter output (PSO, DXIL, stub, 0x887a0005)..."
            aria-label="Filter log output"
            className="pl-8"
          />
        </div>

        <Select
          value={levelFilter}
          onValueChange={(v) => setLevelFilter(v as LogLevel | 'all')}
        >
          <SelectTrigger size="sm" aria-label="Filter by log level" className="w-32 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectGroup>
              <SelectItem value="all">All levels</SelectItem>
              <SelectItem value="error">Errors</SelectItem>
              <SelectItem value="warn">Warnings</SelectItem>
              <SelectItem value="info">Info</SelectItem>
              <SelectItem value="debug">Debug</SelectItem>
              <SelectItem value="trace">Trace</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <div className="inline-flex items-center gap-1.5 px-1">
          <Switch
            id="log-auto-follow"
            size="sm"
            checked={autoFollow}
            onCheckedChange={setAutoFollow}
          />
          <Label htmlFor="log-auto-follow" className="cursor-pointer text-xs text-muted-foreground">
            Follow
          </Label>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleCopy}
          disabled={filtered.length === 0}
        >
          <Copy data-icon="inline-start" />
          <span>Copy</span>
        </Button>

        {onClear ? (
          <Button variant="ghost" size="sm" onClick={onClear} disabled={lines.length === 0}>
            <Trash2 data-icon="inline-start" />
            <span>Clear</span>
          </Button>
        ) : null}
      </div>

      <div
        ref={parentRef}
        className={cn(
          'ns-scroll overflow-y-auto bg-background px-3 py-2 font-mono text-[11px]',
          heightClassName
        )}
      >
        {filtered.length === 0 ? (
          <p className="py-12 text-center font-sans text-xs text-muted-foreground">{emptyText}</p>
        ) : (
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative'
            }}
          >
            {virtualizer.getVirtualItems().map((vRow) => {
              const line = filtered[vRow.index];
              if (!line) return null;
              return (
                <div
                  key={line.id}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${vRow.start}px)`
                  }}
                  className="flex items-baseline gap-2.5 py-0.5 leading-5 whitespace-pre hover:bg-accent/40"
                >
                  <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                    {line.timestamp.slice(11, 23)}
                  </span>
                  <span
                    className={cn(
                      'w-10 shrink-0 text-[10px] font-medium uppercase',
                      LEVEL_COLOR[line.level]
                    )}
                  >
                    {line.level}
                  </span>
                  <span className="truncate text-foreground/90">{line.text}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
