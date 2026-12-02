import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Ban,
  Info,
  Keyboard,
  Mouse,
  Plus,
  RotateCcw,
  Sparkles,
  X
} from 'lucide-react';
import type { XclInputProfileValue } from '@shared/types';
import {
  XCL_INPUT_GROUP_LABELS,
  XCL_OUTPUT_BINDINGS,
  XCL_QUICK_MOUSE_INPUTS,
  XCL_WHEEL_BINDINGS,
  XCL_WHEEL_TARGET_OPTIONS,
  formatXclInputLabel,
  mapKeyboardEventToXclInput,
  mapMouseButtonToXclInput,
  type XclInputGroup,
  type XclOutputBindingSpec
} from '@shared/xcl-input-catalog';
import { Alert, AlertDescription } from '@renderer/components/ui/alert';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu';
import { Field, FieldLabel } from '@renderer/components/ui/field';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select';
import { Switch } from '@renderer/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip';

const DEFAULT_WHEEL_OPTION = '__default__';

const GROUP_ORDER: XclInputGroup[] = ['left_stick', 'face', 'dpad', 'shoulders', 'system'];

interface CaptureSession {
  spec: XclOutputBindingSpec;
  mode: 'replace' | 'add';
}

interface InputProfileEditorProps {
  value: Record<string, XclInputProfileValue> | undefined;
  onChange: (next: Record<string, XclInputProfileValue> | undefined) => void;
  embedded?: boolean;
}

export function InputProfileEditor({
  value,
  onChange,
  embedded = false
}: InputProfileEditorProps): ReactNode {
  const profile = value ?? {};
  const [capture, setCapture] = useState<CaptureSession | null>(null);
  const [preferPhysical, setPreferPhysical] = useState(false);
  const [unsupportedKeyNote, setUnsupportedKeyNote] = useState<string | null>(null);

  const overrideCount = useMemo(() => Object.keys(profile).length, [profile]);

  const updateProfile = useCallback(
    (mutator: (draft: Record<string, XclInputProfileValue>) => void): void => {
      const draft: Record<string, XclInputProfileValue> = { ...profile };
      mutator(draft);
      onChange(Object.keys(draft).length > 0 ? draft : undefined);
    },
    [onChange, profile]
  );

  const commitCapturedInput = useCallback(
    (inputName: string): void => {
      if (!capture) return;
      const { spec, mode } = capture;
      updateProfile((draft) => {
        const existing = draft[spec.key];
        if (mode === 'add' && Array.isArray(existing)) {
          if (!existing.includes(inputName)) {
            draft[spec.key] = [...existing, inputName];
          }
        } else {
          draft[spec.key] = [inputName];
        }
      });
      setUnsupportedKeyNote(null);
      setCapture(null);
    },
    [capture, updateProfile]
  );

  useEffect(() => {
    if (!capture) return;

    const handleKeyDown = (e: KeyboardEvent): void => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;

      const mapped = mapKeyboardEventToXclInput(e, preferPhysical);
      if (!mapped) {
        setUnsupportedKeyNote(
          `"${e.code}" isn't in XCL's supported key list — try A–Z, 0–9, Numpad, F1–F12, arrows, Shift/Ctrl/Alt, Space, Enter, Tab, Esc, Backspace, or a mouse button.`
        );
        return;
      }
      commitCapturedInput(mapped);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [capture, commitCapturedInput, preferPhysical]);

  const handleRemoveSingleInput = (outputKey: string, inputToRemove: string): void => {
    updateProfile((draft) => {
      const existing = draft[outputKey];
      if (!Array.isArray(existing)) return;
      draft[outputKey] = existing.filter((item) => item !== inputToRemove);
    });
  };

  const handleUnbindOutput = (outputKey: string): void => {
    updateProfile((draft) => {
      draft[outputKey] = [];
    });
  };

  const handleResetOutput = (outputKey: string): void => {
    updateProfile((draft) => {
      delete draft[outputKey];
    });
  };

  const handleWheelChange = (wheelKey: 'wheel_up' | 'wheel_down', nextVal: string): void => {
    updateProfile((draft) => {
      if (nextVal === DEFAULT_WHEEL_OPTION) {
        delete draft[wheelKey];
      } else {
        draft[wheelKey] = nextVal;
      }
    });
  };

  const applyPresetSwapTriggers = (): void => {
    updateProfile((draft) => {
      draft.left_trigger = ['mouse_left'];
      draft.right_trigger = ['mouse_right'];
    });
  };

  const applyPresetArrowMovement = (): void => {
    updateProfile((draft) => {
      draft.move_up = ['up'];
      draft.move_left = ['left'];
      draft.move_down = ['down'];
      draft.move_right = ['right'];
      draft.dpad_up = [];
      draft.dpad_left = [];
      draft.dpad_down = [];
      draft.dpad_right = [];
    });
  };

  const handleResetAll = (): void => {
    onChange(undefined);
  };

  const renderContent = (): ReactNode => (
    <div className="flex flex-col gap-4">
      {/* Toolbar & Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={overrideCount > 0 ? 'default' : 'secondary'}>
            {overrideCount > 0
              ? `${overrideCount} custom ${overrideCount === 1 ? 'override' : 'overrides'}`
              : 'All built-in defaults'}
          </Badge>
          <span className="text-[11px] text-muted-foreground">
            Click any button to press a key or mouse click. Restart title to apply.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="xs">
                <Sparkles data-icon="inline-start" />
                <span>Presets</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuItem onSelect={applyPresetSwapTriggers}>
                  <Mouse />
                  <span>Swap Mouse Triggers (LMB=LT, RMB=RT)</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={applyPresetArrowMovement}>
                  <Keyboard />
                  <span>Arrow Keys for Left Stick (Unbind D-Pad)</span>
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          {overrideCount > 0 ? (
            <Button variant="ghost" size="xs" onClick={handleResetAll}>
              <RotateCcw data-icon="inline-start" />
              <span>Reset All</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Grouped Xbox Controller Outputs */}
      <div className="grid gap-3 md:grid-cols-2">
        {GROUP_ORDER.map((groupId) => {
          const items = XCL_OUTPUT_BINDINGS.filter((spec) => spec.group === groupId);
          return (
            <div
              key={groupId}
              className="flex flex-col gap-2 rounded-md border border-border bg-background p-3"
            >
              <h3 className="text-[11px] font-medium text-muted-foreground">
                {XCL_INPUT_GROUP_LABELS[groupId]}
              </h3>

              <ul className="flex flex-col gap-1.5">
                {items.map((spec) => {
                  const hasOverride = Object.prototype.hasOwnProperty.call(profile, spec.key);
                  const rawOverride = profile[spec.key];
                  const customList = Array.isArray(rawOverride)
                    ? rawOverride
                    : typeof rawOverride === 'string'
                      ? [rawOverride]
                      : null;

                  return (
                    <li
                      key={spec.key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-card px-2.5 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Badge
                          variant="outline"
                          className="w-10 justify-center px-1 font-mono text-[10px]"
                        >
                          {spec.badge}
                        </Badge>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-foreground">
                            {spec.label}
                          </p>
                          <p className="truncate font-mono text-[10px] text-muted-foreground">
                            {spec.key}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {/* Binding Chips */}
                        {!hasOverride ? (
                          <button
                            type="button"
                            onClick={() => {
                              setUnsupportedKeyNote(null);
                              setCapture({ spec, mode: 'replace' });
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-dashed border-border bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-ring hover:text-foreground"
                            title={`Built-in default (${spec.defaultHint}). Click to rebind.`}
                          >
                            <span>{spec.defaultHint}</span>
                          </button>
                        ) : customList && customList.length === 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setUnsupportedKeyNote(null);
                              setCapture({ spec, mode: 'replace' });
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-destructive/40 bg-destructive/10 px-2 py-0.5 font-mono text-[11px] text-destructive transition-colors hover:bg-destructive/20"
                            title="Explicitly unbound ([]). Click to bind a key."
                          >
                            <span>Unbound</span>
                          </button>
                        ) : (
                          <>
                            {(customList ?? []).map((inputKey) => (
                              <Badge
                                key={inputKey}
                                variant="default"
                                className="gap-1 pr-1 font-mono text-[10px]"
                              >
                                <span title={inputKey}>{formatXclInputLabel(inputKey)}</span>
                                <button
                                  type="button"
                                  aria-label={`Remove ${inputKey} from ${spec.label}`}
                                  onClick={() => handleRemoveSingleInput(spec.key, inputKey)}
                                  className="rounded-xs p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                  <X className="size-2.5" aria-hidden="true" />
                                </button>
                              </Badge>
                            ))}

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="iconSm"
                                  className="size-6"
                                  aria-label={`Add alternative input for ${spec.label}`}
                                  onClick={() => {
                                    setUnsupportedKeyNote(null);
                                    setCapture({ spec, mode: 'add' });
                                  }}
                                >
                                  <Plus />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Add alternative key / mouse button</TooltipContent>
                            </Tooltip>
                          </>
                        )}

                        {/* Clear / Unbind ([]) */}
                        {!(hasOverride && customList?.length === 0) ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="iconSm"
                                className="size-6"
                                aria-label={`Unbind ${spec.label}`}
                                onClick={() => handleUnbindOutput(spec.key)}
                              >
                                <Ban />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Unbind (clear built-in key)</TooltipContent>
                          </Tooltip>
                        ) : null}

                        {/* Reset to Default */}
                        {hasOverride ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="iconSm"
                                className="size-6"
                                aria-label={`Reset ${spec.label} to default`}
                                onClick={() => handleResetOutput(spec.key)}
                              >
                                <RotateCcw />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Reset to default ({spec.defaultHint})</TooltipContent>
                          </Tooltip>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}

        {/* Mouse Wheel Section */}
        <div className="flex flex-col gap-2.5 rounded-md border border-border bg-background p-3">
          <h3 className="text-[11px] font-medium text-muted-foreground">Mouse Wheel Actions</h3>
          <p className="text-[11px] text-muted-foreground">
            Assign scroll wheel up and down to a single gamepad button, or disable them.
          </p>
          <div className="flex flex-col gap-2.5 pt-0.5">
            {XCL_WHEEL_BINDINGS.map((wheel) => {
              const rawVal = profile[wheel.key];
              const current = typeof rawVal === 'string' && rawVal.length > 0 ? rawVal : DEFAULT_WHEEL_OPTION;
              const defaultOpt = XCL_WHEEL_TARGET_OPTIONS.find(
                (o) => o.value === wheel.defaultTarget
              );
              return (
                <Field key={wheel.key} className="gap-1">
                  <div className="flex items-center justify-between">
                    <FieldLabel
                      htmlFor={`wheel-${wheel.key}`}
                      className="text-xs text-foreground"
                    >
                      {wheel.label}
                    </FieldLabel>
                    <code className="text-[10px] text-muted-foreground">{wheel.key}</code>
                  </div>
                  <Select
                    value={current}
                    onValueChange={(v) => handleWheelChange(wheel.key, v)}
                  >
                    <SelectTrigger id={`wheel-${wheel.key}`} size="sm" className="w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        <SelectItem value={DEFAULT_WHEEL_OPTION}>
                          Default ({defaultOpt?.label ?? wheel.defaultTarget})
                        </SelectItem>
                        {XCL_WHEEL_TARGET_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              );
            })}
          </div>
        </div>
      </div>

      <Alert>
        <Info />
        <AlertDescription className="text-[11px]">
          Xbox (XInput) and PlayStation (DualShock 4 / wired DualSense) controllers work alongside
          keyboard &amp; mouse. Set <span className="font-mono text-foreground">XCL_PLAYSTATION_PAD=0</span>{' '}
          in Launch &amp; Pipeline to disable PlayStation controller support.
        </AlertDescription>
      </Alert>

      {/* Press-to-Bind Interactive Capture Dialog */}
      <Dialog
        open={Boolean(capture)}
        onOpenChange={(open) => {
          if (!open) {
            setCapture(null);
            setUnsupportedKeyNote(null);
          }
        }}
      >
        <DialogContent
          className="sm:max-w-md"
          onEscapeKeyDown={(e) => {
            // Allow pressing Escape to bind "escape" instead of closing the dialog
            e.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm">
              <span>
                {capture?.mode === 'add' ? 'Add input for' : 'Bind'} {capture?.spec.label}
              </span>
              {capture ? (
                <Badge variant="outline" className="font-mono text-[10px]">
                  {capture.spec.key}
                </Badge>
              ) : null}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Press any supported keyboard key (including Escape, Tab, Shift, Arrows, F1–F12) or
              click any mouse button inside the pad below.
            </DialogDescription>
          </DialogHeader>

          {/* Mouse + Key Live Capture Pad */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Click any mouse button here to bind it"
            onContextMenu={(e) => e.preventDefault()}
            onAuxClick={(e) => e.preventDefault()}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const mapped = mapMouseButtonToXclInput(e.button);
              if (mapped) {
                commitCapturedInput(mapped);
              }
            }}
            className="flex cursor-crosshair flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-ring bg-background px-4 py-8 text-center select-none transition-colors hover:bg-accent/40"
          >
            <div className="flex items-center gap-2 text-foreground">
              <Keyboard className="size-4" aria-hidden="true" />
              <span className="text-xs font-medium">Listening for key or mouse click...</span>
              <Mouse className="size-4" aria-hidden="true" />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Click inside this box with LMB, RMB, Middle, or Mouse 4 / 5
            </p>
          </div>

          {unsupportedKeyNote ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">{unsupportedKeyNote}</AlertDescription>
            </Alert>
          ) : null}

          {/* Quick mouse buttons & physical layout option */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">Quick mouse:</span>
              {XCL_QUICK_MOUSE_INPUTS.map((m) => (
                <Button
                  key={m.value}
                  variant="outline"
                  size="xs"
                  onClick={() => commitCapturedInput(m.value)}
                >
                  {m.label}
                </Button>
              ))}
            </div>

            <Field
              orientation="horizontal"
              className="justify-between rounded-md border border-border bg-background px-3 py-2"
            >
              <div className="flex flex-col gap-0.5">
                <FieldLabel
                  htmlFor="capture-physical-keys"
                  className="cursor-pointer text-xs font-medium text-foreground"
                >
                  Physical position keys
                </FieldLabel>
                <span className="text-[10px] text-muted-foreground">
                  Bind <span className="font-mono">physical_q/w/e/a/s/d</span> regardless of
                  keyboard layout (AZERTY / QWERTZ).
                </span>
              </div>
              <Switch
                id="capture-physical-keys"
                size="sm"
                checked={preferPhysical}
                onCheckedChange={setPreferPhysical}
              />
            </Field>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setCapture(null);
                setUnsupportedKeyNote(null);
              }}
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  if (embedded) {
    return renderContent();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Keyboard &amp; Mouse Controls ([input_profile])</CardTitle>
        <CardDescription>
          Override individual keyboard and mouse bindings in{' '}
          <span className="font-mono">xcl.toml</span>. Omitted actions keep XCL&apos;s built-in
          bindings.
        </CardDescription>
      </CardHeader>
      <CardContent>{renderContent()}</CardContent>
    </Card>
  );
}
