<div align="center">

# LARP Launcher

A Vice City themed desktop launcher for LARP with Xbox Series X|S profiles, incremental GitHub updates, and SHA-256 verification.

![Electron 35](https://img.shields.io/badge/Electron-35-452456?style=flat-square&logo=electron&logoColor=ff7ac6)
![React 19](https://img.shields.io/badge/React-19-452456?style=flat-square&logo=react&logoColor=ff7ac6)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-452456?style=flat-square&logo=typescript&logoColor=ff7ac6)
![Vite 6](https://img.shields.io/badge/Vite-6-452456?style=flat-square&logo=vite&logoColor=ff7ac6)
![Platform Windows](https://img.shields.io/badge/Platform-Windows%20x64-ff4fa3?style=flat-square)

<br />

![LARP Launcher Play View](docs/launcher-play.jpg)

</div>

---

## Features

| Capability | Behavior |
| --- | --- |
| Smart installs and updates | Downloads `FULL.zip` on first install and switches to the smaller `UPDATE.zip` when an existing `Larp\` runtime (`bin\larp.exe`, `bin\dlss`, `bin\fsr`, `bin\D3D12`, `bin\shader-replace`) is present. |
| SHA-256 verification | Reads release checksums from `gamingwithhomie/larp` GitHub Releases and verifies every archive before extracting. |
| Non-destructive updates | Replaces runtime binaries, shaders, and launch scripts while keeping `options.ini`, `controls.ini`, `game-dir.txt`, `cache\`, and `data\` untouched. |
| Xbox Series X\|S profiles | Switches between Xbox Series X (16 GB+ VRAM) and Xbox Series S (8 to 12 GB VRAM), writes `game-dir.txt` as UTF-8 without BOM, and launches via `bin\launch.ps1`. |
| Release channels | Supports Stable (Windows) for NVIDIA GPUs and AMD Test (Windows AMD) for AMD Radeon builds. |
| Keyboard-first UI | Navigates tabs, choices, toggles, and actions from the keyboard or mouse inside a custom frameless Electron window. |
| Launcher auto-updater | Checks `N2nd/nightsecond` Releases via `electron-updater`, downloads `.blockmap` deltas with live progress, and restarts cleanly to apply updates from the Updates tab. |

## Updates View

![LARP Launcher Updates View](docs/launcher-updates.jpg)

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
