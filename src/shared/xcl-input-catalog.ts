export type XclInputGroup =
  | 'left_stick'
  | 'face'
  | 'dpad'
  | 'shoulders'
  | 'system';

export interface XclOutputBindingSpec {
  key: string;
  label: string;
  badge: string;
  group: XclInputGroup;
  defaultInputs: string[];
  defaultHint: string;
}

export interface XclWheelBindingSpec {
  key: 'wheel_up' | 'wheel_down';
  label: string;
  defaultTarget: string;
}

export const XCL_INPUT_GROUP_LABELS: Record<XclInputGroup, string> = {
  left_stick: 'Left Stick (Movement)',
  face: 'Face Buttons',
  dpad: 'D-Pad',
  shoulders: 'Triggers & Bumpers',
  system: 'Stick Clicks & System'
};

export const XCL_OUTPUT_BINDINGS: XclOutputBindingSpec[] = [
  // Left Stick
  { key: 'move_up', label: 'Move Up', badge: 'LS ↑', group: 'left_stick', defaultInputs: ['physical_w'], defaultHint: 'W' },
  { key: 'move_left', label: 'Move Left', badge: 'LS ←', group: 'left_stick', defaultInputs: ['physical_a'], defaultHint: 'A' },
  { key: 'move_down', label: 'Move Down', badge: 'LS ↓', group: 'left_stick', defaultInputs: ['physical_s'], defaultHint: 'S' },
  { key: 'move_right', label: 'Move Right', badge: 'LS →', group: 'left_stick', defaultInputs: ['physical_d'], defaultHint: 'D' },

  // Face Buttons
  { key: 'a', label: 'A Button', badge: 'A', group: 'face', defaultInputs: ['enter', 'space'], defaultHint: 'Enter / Space' },
  { key: 'b', label: 'B Button', badge: 'B', group: 'face', defaultInputs: ['escape', 'backspace'], defaultHint: 'Esc / Backspace' },
  { key: 'x', label: 'X Button', badge: 'X', group: 'face', defaultInputs: ['physical_q'], defaultHint: 'Q' },
  { key: 'y', label: 'Y Button', badge: 'Y', group: 'face', defaultInputs: ['physical_e'], defaultHint: 'E' },

  // D-Pad
  { key: 'dpad_up', label: 'D-Pad Up', badge: 'D ↑', group: 'dpad', defaultInputs: ['up'], defaultHint: '↑' },
  { key: 'dpad_left', label: 'D-Pad Left', badge: 'D ←', group: 'dpad', defaultInputs: ['left'], defaultHint: '←' },
  { key: 'dpad_down', label: 'D-Pad Down', badge: 'D ↓', group: 'dpad', defaultInputs: ['down'], defaultHint: '↓' },
  { key: 'dpad_right', label: 'D-Pad Right', badge: 'D →', group: 'dpad', defaultInputs: ['right'], defaultHint: '→' },

  // Triggers & Bumpers
  { key: 'left_trigger', label: 'Left Trigger', badge: 'LT', group: 'shoulders', defaultInputs: ['mouse_right'], defaultHint: 'RMB' },
  { key: 'right_trigger', label: 'Right Trigger', badge: 'RT', group: 'shoulders', defaultInputs: ['mouse_left'], defaultHint: 'LMB' },
  { key: 'left_bumper', label: 'Left Bumper', badge: 'LB', group: 'shoulders', defaultInputs: [], defaultHint: 'Wheel Down' },
  { key: 'right_bumper', label: 'Right Bumper', badge: 'RB', group: 'shoulders', defaultInputs: [], defaultHint: 'Wheel Up' },

  // Stick Clicks & System
  { key: 'left_stick', label: 'Left Stick Click', badge: 'L3', group: 'system', defaultInputs: ['left_shift'], defaultHint: 'Shift' },
  { key: 'right_stick', label: 'Right Stick Click', badge: 'R3', group: 'system', defaultInputs: ['left_ctrl'], defaultHint: 'Ctrl' },
  { key: 'view', label: 'View (Back)', badge: 'View', group: 'system', defaultInputs: ['tab'], defaultHint: 'Tab' },
  { key: 'menu', label: 'Menu (Start)', badge: 'Menu', group: 'system', defaultInputs: ['p'], defaultHint: 'P' }
];

export const XCL_WHEEL_BINDINGS: XclWheelBindingSpec[] = [
  { key: 'wheel_up', label: 'Mouse Wheel Up', defaultTarget: 'right_bumper' },
  { key: 'wheel_down', label: 'Mouse Wheel Down', defaultTarget: 'left_bumper' }
];

export const XCL_WHEEL_TARGET_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'right_bumper', label: 'Right Bumper (RB)' },
  { value: 'left_bumper', label: 'Left Bumper (LB)' },
  { value: 'a', label: 'A Button' },
  { value: 'b', label: 'B Button' },
  { value: 'x', label: 'X Button' },
  { value: 'y', label: 'Y Button' },
  { value: 'dpad_up', label: 'D-Pad Up' },
  { value: 'dpad_down', label: 'D-Pad Down' },
  { value: 'dpad_left', label: 'D-Pad Left' },
  { value: 'dpad_right', label: 'D-Pad Right' },
  { value: 'left_trigger', label: 'Left Trigger (LT)' },
  { value: 'right_trigger', label: 'Right Trigger (RT)' },
  { value: 'left_stick', label: 'Left Stick Click (L3)' },
  { value: 'right_stick', label: 'Right Stick Click (R3)' },
  { value: 'view', label: 'View (Back)' },
  { value: 'menu', label: 'Menu (Start)' },
  { value: 'unbound', label: 'Unbound (Disabled)' }
];

export const XCL_QUICK_MOUSE_INPUTS: Array<{ value: string; label: string }> = [
  { value: 'mouse_left', label: 'Left Click' },
  { value: 'mouse_right', label: 'Right Click' },
  { value: 'mouse_middle', label: 'Middle Click' },
  { value: 'mouse_x1', label: 'Mouse 4 (X1)' },
  { value: 'mouse_x2', label: 'Mouse 5 (X2)' }
];

const PHYSICAL_POSITION_CODES: Record<string, string> = {
  KeyQ: 'physical_q',
  KeyW: 'physical_w',
  KeyE: 'physical_e',
  KeyA: 'physical_a',
  KeyS: 'physical_s',
  KeyD: 'physical_d'
};

export function mapKeyboardEventToXclInput(
  e: { code: string; key?: string },
  preferPhysical = false
): string | null {
  const { code } = e;

  if (preferPhysical && code in PHYSICAL_POSITION_CODES) {
    return PHYSICAL_POSITION_CODES[code] ?? null;
  }

  // Letters A-Z (prefer physical key code so QWERTY letters map cleanly, or character if A-Z)
  if (/^Key([A-Z])$/.test(code)) {
    const keyChar = e.key?.toLowerCase();
    if (!preferPhysical && keyChar && /^[a-z]$/.test(keyChar)) {
      return keyChar;
    }
    return code.slice(3).toLowerCase();
  }

  // Top row digits
  if (/^Digit([0-9])$/.test(code)) {
    return `digit${code.slice(5)}`;
  }

  // Numpad digits
  if (/^Numpad([0-9])$/.test(code)) {
    return `num${code.slice(6)}`;
  }

  // Function keys F1-F12
  const fnMatch = /^F([1-9]|1[0-2])$/.exec(code);
  if (fnMatch?.[1]) {
    return `f${fnMatch[1]}`;
  }

  switch (code) {
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case 'ArrowLeft':
      return 'left';
    case 'ArrowRight':
      return 'right';
    case 'Space':
      return 'space';
    case 'Enter':
    case 'NumpadEnter':
      return 'enter';
    case 'Escape':
      return 'escape';
    case 'Backspace':
      return 'backspace';
    case 'Tab':
      return 'tab';
    case 'ShiftLeft':
      return 'left_shift';
    case 'ShiftRight':
      return 'right_shift';
    case 'ControlLeft':
      return 'left_ctrl';
    case 'ControlRight':
      return 'right_ctrl';
    case 'AltLeft':
      return 'left_alt';
    case 'AltRight':
      return 'right_alt';
    default:
      return null;
  }
}

export function mapMouseButtonToXclInput(button: number): string | null {
  switch (button) {
    case 0:
      return 'mouse_left';
    case 1:
      return 'mouse_middle';
    case 2:
      return 'mouse_right';
    case 3:
      return 'mouse_x1';
    case 4:
      return 'mouse_x2';
    default:
      return null;
  }
}

const INPUT_LABELS: Record<string, string> = {
  up: '↑ Up',
  down: '↓ Down',
  left: '← Left',
  right: '→ Right',
  enter: 'Enter',
  space: 'Space',
  escape: 'Esc',
  backspace: 'Backspace',
  tab: 'Tab',
  left_shift: 'L-Shift',
  right_shift: 'R-Shift',
  left_ctrl: 'L-Ctrl',
  right_ctrl: 'R-Ctrl',
  left_alt: 'L-Alt',
  right_alt: 'R-Alt',
  mouse_left: 'LMB',
  mouse_right: 'RMB',
  mouse_middle: 'MMB',
  mouse_x1: 'Mouse 4',
  mouse_x2: 'Mouse 5',
  physical_q: 'Q (Phys)',
  physical_w: 'W (Phys)',
  physical_e: 'E (Phys)',
  physical_a: 'A (Phys)',
  physical_s: 'S (Phys)',
  physical_d: 'D (Phys)'
};

export function formatXclInputLabel(raw: string): string {
  if (raw in INPUT_LABELS) return INPUT_LABELS[raw] ?? raw;
  if (/^[a-z]$/.test(raw)) return raw.toUpperCase();
  if (/^digit([0-9])$/.test(raw)) return raw.slice(5);
  if (/^num([0-9])$/.test(raw)) return `Num ${raw.slice(3)}`;
  if (/^f([1-9]|1[0-2])$/.test(raw)) return raw.toUpperCase();
  return raw;
}
