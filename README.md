<div align="center">

<img src="docs/assets/logo.png" alt="Nightsecond N² Logo" width="96" height="96" />

# Nightsecond (`N2nd`)

A Vice City themed desktop launcher for LARP with Xbox Series X|S modes and automatic LARP runtime updates.

![Electron 35](https://img.shields.io/badge/Electron-35-452456?style=flat-square&logo=electron&logoColor=ff7ac6)
![React 19](https://img.shields.io/badge/React-19-452456?style=flat-square&logo=react&logoColor=ff7ac6)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-452456?style=flat-square&logo=typescript&logoColor=ff7ac6)
![Vite 6](https://img.shields.io/badge/Vite-6-452456?style=flat-square&logo=vite&logoColor=ff7ac6)
![Platform Windows](https://img.shields.io/badge/Platform-Windows%20x64-ff4fa3?style=flat-square)

<br />

![Nightsecond Play View](docs/launcher-play.jpg)

</div>

---

## Features

| Capability | Behavior |
| --- | --- |
| Smart installs and updates | Installs the LARP runtime automatically on first launch and applies smaller incremental updates afterward. The game itself is not installed or updated. |
| Download verification | Verifies release checksums before installing every download. |
| Non-destructive updates | Updates runtime files while keeping your saves, controls, settings, and cache untouched. |
| Xbox Series X\|S modes | Switches between Xbox Series X (16 GB+ VRAM) and Xbox Series S (8 to 12 GB VRAM) directly from the Play tab. |
| Graphics card tracks | Supports NVIDIA / Standard and AMD Radeon builds. |
| Keyboard-first UI | Navigates tabs, choices, toggles, and actions from the keyboard or mouse inside a custom frameless window. |
| Self-updating launcher | Checks GitHub Releases automatically, downloads updates with live progress, and restarts cleanly from the Updates tab. |

## Updates View

![Nightsecond Updates View](docs/launcher-updates.jpg)

## Keyboard Controls

| Key | Action |
| --- | --- |
| `↑` / `↓` | Move selection between options |
| `←` / `→` | Cycle console mode, graphics card track, or toggle switches |
| `Q` / `E` | Switch between Play and Updates tabs |
| `Enter` | Activate the selected action or toggle |
| `Esc` | Close the launcher |

## Getting Started

### Prerequisites

- Node.js 22 LTS
- pnpm

### Install and Run

```bash
pnpm install --frozen-lockfile
pnpm run dev
```

### Scripts

| Command | Description |
| --- | --- |
| `pnpm run dev` | Start the Vite renderer dev server and launch Electron together |
| `pnpm run dev:renderer` | Start only the Vite UI preview at `http://localhost:5173` |
| `pnpm run dev:electron` | Compile `electron/main.ts` and `electron/preload.ts` and launch Electron |
| `pnpm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `pnpm run build` | Build the renderer (`dist/`) and Electron bundles (`dist-electron/`) |
| `pnpm run dist:win` | Build and package the Windows x64 installer into `release/` |

## Project Structure

```text
.
├── electron/
│   ├── main.ts          # Frameless BrowserWindow, CSP, and IPC handlers
│   ├── preload.ts       # Context-isolated renderer bridge (window.larpLauncher)
│   ├── larpManager.ts   # Release client, verification, extraction, and launch
│   ├── larpTypes.ts     # Shared IPC and state types
│   └── updater.ts       # Auto-updater integration
├── src/
│   ├── App.tsx          # Tab/row state, keyboard navigation, IPC wiring
│   ├── components/      # TitleBar, TabBar, OptionRow, DetailPanel, FooterBar, PalmBackdrop
│   ├── data/            # Tab/section definitions and preview fallback state
│   └── styles/          # Vice theme styling
├── scripts/
│   ├── build-electron.mjs
│   └── dev-electron.mjs
└── docs/
    ├── launcher-play.jpg
    └── launcher-updates.jpg
```

## Notes

This launcher contains no game files or assets and does not update the game itself. It only installs and updates the LARP runtime. Select your own **Game Folder** inside the launcher.
