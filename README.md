<div align="center">

# Nightsecond (`N2nd`)

A Vice City themed desktop launcher for LARP with Xbox Series X|S profiles, automatic updates, and SHA-256 verification.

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
| Smart installs and updates | Installs LARP automatically on first launch and applies smaller incremental updates afterward. |
| SHA-256 verification | Verifies release checksums before installing every download. |
| Non-destructive updates | Updates runtime binaries and scripts while keeping your saves, controls, settings, and cache untouched. |
| Xbox Series X\|S modes | Switches between Xbox Series X (16 GB+ VRAM) and Xbox Series S (8 to 12 GB VRAM) directly from the Play tab. |
| Graphics card tracks | Supports NVIDIA / Standard and AMD Radeon builds. |
| Keyboard-first UI | Navigates tabs, choices, toggles, and actions from the keyboard or mouse inside a custom frameless window. |
| Self-updating launcher | Checks `N2nd/nightsecond` Releases via `electron-updater`, downloads differential updates with live progress, and restarts cleanly from the Updates tab. |

## Updates View

![Nightsecond Updates View](docs/launcher-updates.jpg)

## Keyboard Controls

| Key | Action |
| --- | --- |
| `↑` / `↓` | Move selection between options |
| `←` / `→` | Cycle console profile, release channel, or toggle switches |
| `Q` / `E` | Switch between Play and Updates tabs |
| `Enter` | Activate the selected action or toggle |
| `Esc` | Close the launcher |

## Getting Started

### Prerequisites

- Node.js 22 LTS (matches `@types/node`, Electron 35, and the esbuild `node22` target)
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
| `pnpm run dist:win` | Build and package the Windows x64 NSIS installer into `release/` |
| `pnpm run dist:win:publish` | Build, package, and publish the Windows release to GitHub |

## CI and Automated Releases

- Continuous integration (`.github/workflows/ci.yml`) validates Conventional Commits PR titles and runs `pnpm run typecheck` and `pnpm run build` on every push to `main` and every pull request.
- Release automation (`.github/workflows/release.yml`) runs on `windows-latest` whenever a `v*` tag is pushed (or via manual `workflow_dispatch`). It verifies the tag matches `package.json`, builds the Windows NSIS installer, `.blockmap`, and `latest.yml`, and publishes them to GitHub Releases on `N2nd/nightsecond` so installed launchers pick up updates automatically. Tags containing a hyphen (for example `v0.2.0-beta.1`) publish as prereleases.
- See [CONTRIBUTING.md](CONTRIBUTING.md) for the branching, PR naming (`feat(...)`, `fix(...)`, etc.), squash-merge, and release process.

To cut a release:

```bash
# 1. Bump "version" in package.json (for example to 0.2.0) and commit
git tag v0.2.0
git push origin main --tags
```

## Project Structure

```text
.
├── electron/
│   ├── main.ts          # Frameless BrowserWindow, CSP, and IPC handlers
│   ├── preload.ts       # Context-isolated renderer bridge (window.larpLauncher)
│   ├── larpManager.ts   # GitHub Releases client, SHA-256 check, zip extraction, launch
│   ├── larpTypes.ts     # Shared IPC and state types
│   └── updater.ts       # electron-updater integration
├── src/
│   ├── App.tsx          # Tab/row state, keyboard navigation, IPC wiring
│   ├── components/      # TitleBar, TabBar, OptionRow, DetailPanel, FooterBar, PalmBackdrop
│   ├── data/            # Tab/section definitions and browser preview fallback snapshot
│   └── styles/          # Vice theme styling
├── scripts/
│   ├── build-electron.mjs
│   └── dev-electron.mjs
└── docs/
    ├── launcher-play.jpg
    └── launcher-updates.jpg
```

## Notes

This launcher contains no proprietary game files or assets. Point **Game Directory** to your own unpacked folder containing `game_scarlett_master.exe` and `.rpf` archives.

Repository orb scripts live in `.agents/setup` and `.agents/resume` so fresh Amp orbs start with Node 22, pnpm dependencies, and Electron ready.
