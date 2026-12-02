# Nightsecond — Developer & Agent Guidelines

**Nightsecond** is an Electron desktop launcher for [xcl-dev/xcl](https://github.com/xcl-dev/xcl) (Xbox Series X|S compatibility layer for Windows x64).

## Runtime & Browser Support Policy
- **Target Runtime:** Electron (latest stable Chromium 134+ / Node 22+ on Windows x64).
- **Browser Support Policy:** Allow Baseline Newly Available and modern Chromium platform features (`<dialog closedby>`, Popover API, CSS Anchor Positioning, View Transitions API, `@starting-style`, `transition-behavior: allow-discrete`, Container Queries, OKLCH, `color-mix(in oklab, ...)`, `scrollbar-color`, `accent-color`, `content-visibility`). Keep lightweight progressive enhancement / `@supports` guards (<= 20 lines, zero external polyfills) where standard guides recommend them.
- **Color Mixing Rule:** Never use `color-mix(in oklch, ...)` with neutrals (Chromium low-chroma hue bug); always use `color-mix(in oklab, ...)`.

## Security Baseline
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- All Main Process IPC handlers validate inputs with Zod (`src/shared/schemas/`).
- Local game assets (`MicrosoftGame.config` icons/splash screens) are served strictly via `nightsecond-asset://` with canonical path validation against registered game directories.
