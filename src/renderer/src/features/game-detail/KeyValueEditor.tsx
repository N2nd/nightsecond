import { useState, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';

interface KeyValueEditorProps {
  title: string;
  description: string;
  keyPlaceholder: string;
  valuePlaceholder: string;
  entries: Record<string, string | number | boolean>;
  onChange: (next: Record<string, string>) => void;
}

export function KeyValueEditor({
  title,
  description,
  keyPlaceholder,
  valuePlaceholder,
  entries,
  onChange
}: KeyValueEditorProps): ReactNode {
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');

  const rows = Object.entries(entries).map(([k, v]) => [k, String(v)] as const);

  const handleAdd = (): void => {
    const k = newKey.trim();
    if (!k) return;
    const next: Record<string, string> = {};
    for (const [ek, ev] of rows) next[ek] = ev;
    next[k] = newVal.trim();
    onChange(next);
    setNewKey('');
    setNewVal('');
  };

  const handleUpdate = (key: string, val: string): void => {
    const next: Record<string, string> = {};
    for (const [ek, ev] of rows) next[ek] = ek === key ? val : ev;
    onChange(next);
  };

  const handleDelete = (key: string): void => {
    const next: Record<string, string> = {};
    for (const [ek, ev] of rows) {
      if (ek !== key) next[ek] = ev;
    }
    onChange(next);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2.5">
        {rows.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            {rows.map(([k, v]) => (
              <div key={k} className="flex items-center gap-2">
                <Input
                  type="text"
                  value={k}
                  readOnly
                  aria-label={`${title} key ${k}`}
                  className="w-5/12 font-mono text-muted-foreground"
                />
                <Input
                  type="text"
                  value={v}
                  onChange={(e) => handleUpdate(k, e.target.value)}
                  aria-label={`${title} value for ${k}`}
                  className="flex-1 font-mono"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${k}`}
                  onClick={() => handleDelete(k)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
            No entries configured.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Input
            type="text"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            placeholder={keyPlaceholder}
            aria-label={`New ${title} key`}
            className="w-5/12 min-w-36 font-mono"
          />
          <Input
            type="text"
            value={newVal}
            onChange={(e) => setNewVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAdd();
            }}
            placeholder={valuePlaceholder}
            aria-label={`New ${title} value`}
            className="min-w-36 flex-1 font-mono"
          />
          <Button variant="secondary" size="sm" onClick={handleAdd} disabled={!newKey.trim()}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
