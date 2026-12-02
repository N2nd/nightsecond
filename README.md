<div align="center">
  <img src="build/icon.png" alt="Nightsecond" width="120" height="120" />

  <h1>Nightsecond</h1>

  <p>
    <strong>A modern desktop launcher for <a href="https://github.com/xcl-dev/xcl">xcl-dev/xcl</a></strong><br />
    Xbox Series X|S (GDK) compatibility layer manager for Windows x64.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Platform-Windows%20x64-0f172a?style=flat-square&logo=windows&logoColor=white" alt="Windows x64" />
    <img src="https://img.shields.io/badge/Electron-36-0f172a?style=flat-square&logo=electron&logoColor=9feaf9" alt="Electron 36" />
    <img src="https://img.shields.io/badge/React-19-0f172a?style=flat-square&logo=react&logoColor=61dafb" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-0f172a?style=flat-square&logo=typescript&logoColor=3178c6" alt="TypeScript" />
    <img src="https://img.shields.io/badge/UI-Tailwind%20v4%20%2B%20shadcn%2Fui-0f172a?style=flat-square&logo=tailwindcss&logoColor=38bdf8" alt="Tailwind CSS v4 + shadcn/ui" />
    <img src="https://img.shields.io/badge/License-MIT-0f172a?style=flat-square" alt="MIT License" />
  </p>

  <p>
    <a href="#features">Features</a> &nbsp;&middot;&nbsp;
    <a href="#simple-vs-advanced-mode">Dual Mode</a> &nbsp;&middot;&nbsp;
    <a href="#launch-presets--nvidia-dxcache">Presets &amp; DXCache</a> &nbsp;&middot;&nbsp;
    <a href="#getting-started">Getting Started</a> &nbsp;&middot;&nbsp;
    <a href="#architecture">Architecture</a> &nbsp;&middot;&nbsp;
    <a href="#security">Security</a>
  </p>
</div>

---

**Nightsecond** wraps [`xcl-dev/xcl`](https://github.com/xcl-dev/xcl) in a clean, quiet obsidian-slate desktop experience built with Electron, React 19, Tailwind CSS v4, and [shadcn/ui](https://ui.shadcn.com). It keeps everyday play effortless in **Simple Mode** while giving testers and developers full control over `xcl.toml`, `XCL_*` pipeline variables, shader caches, JSON presets, and local Rust source builds in **Advanced Mode**.

---

## Features

- **Zero-Config GDK Library Discovery** — Recursively scans library folders (or individual title directories) for unpacked `MicrosoftGame.config` titles, extracting display names, versions, executables, and official cover/splash artwork served over a sandboxed `nightsecond-asset://` protocol.
- **Interactive Press-to-Bind Control Mapper** — Configure `[input_profile]` in `xcl.toml` by clicking any binding and pressing a keyboard key or mouse button (WASD/arrows, triggers, wheel, face buttons, stick clicks), alongside mouse sensitivity and XInput / PlayStation controller support.
- **JSON Launch Presets (Import & Export)** — Create, edit, apply per-title or globally, and share `.json` launch presets capturing `XCL_*` environment variables, variables to unset before launch, hardware target (`anaconda` / `lockhart`), log level, CLI args, and automatic NVIDIA `DXCache` rotation.
- **Shader Cache & NVIDIA `DXCache` Tools** — Fast concurrent cache measurement for `XCL_DXIL_CACHE` (with custom folder picker), `driver_cache`, and `%LOCALAPPDATA%\NVIDIA\DXCache` (`*a9dbc29925*.nvph`), one-click **Reset NVIDIA DXCache** (XCL-only or full), pre-launch auto-reset threshold, and cancellable **`xcl pso-precompile`** (`All` or `--used`) with live progress tracking across views.
- **Built-in `xcl-dev/xcl` Repository Manager** — Clone the XCL repository, switch branches, check incoming commits, pull updates, and run `cargo build --release --workspace` directly from Settings, automatically registering compiled `xcl.exe` builds.
- **Detached Process Lifecycle & System Tray Mode** — Games launch detached with file-backed logs so closing Nightsecond never stops a running game. Reopening reconnects to live sessions via PID + Windows creation-time verification, resumes log streaming, and tracks playtime. Optional tray mode destroys the renderer window while playing to keep RAM and VRAM free.
- **Live Console & Developer Diagnostics** — Virtualized live `xcl.log` viewer (`@tanstack/react-virtual`), `report.json` stub/counter inspector, `xcl inspect` / `xcl shaders` runners, and one-click JSON issue bundle export.

---

## Simple vs. Advanced Mode

Switch anytime from the title bar or press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd>.

| Capability | Simple Mode | Advanced Mode |
| --- | :---: | :---: |
| Library grid/list, search, favorites & playtime tracking | ✅ | ✅ |
| Xbox Series X (`anaconda`) / Series S (`lockhart`) & gamertag | ✅ | ✅ |
| Keyboard & mouse toggle, sensitivity & interactive control mapper | ✅ | ✅ |
| Apply, create, import & export JSON Launch Presets | ✅ | ✅ |
| Shader cache sizing, custom `XCL_DXIL_CACHE`, `pso-precompile` & NVIDIA `DXCache` reset | ✅ | ✅ |
| `xcl-dev/xcl` GitHub clone, branch switching & Cargo builds | ✅ | ✅ |
| 35+ searchable `XCL_*` runtime/pipeline overrides & unset env list | — | ✅ |
| Multi-build selector, target executable & pass-through CLI args (`-- ...`) | — | ✅ |
| VFS `[mounts]`, `[dll_aliases]`, `[stub_overrides]` & syntax-validated raw `xcl.toml` | — | ✅ |
| Live virtualized console, `report.json` inspector, `xcl inspect` & issue bundles | — | ✅ |

---

## Launch Presets & NVIDIA DXCache

Nightsecond persists launch presets as JSON in `<userData>/presets.json` and ships with a built-in **`8 GB NVIDIA Stability (Series S / Direct DXIL)`** preset ready to apply per title or globally:

- Sets `console_type = "lockhart"` (`XCL_DEVICE_TYPE=lockhart`) and routes all stages through `XCL_DIRECT_DXIL=all`.
- Configures 8 GB VRAM-friendly UMA/coherent windows (`XCL_HEAP_WINDOWS=1`, `XCL_UMA_WINDOWS=16`, `XCL_COHERENT_MB=512`, `XCL_SPARSE_LAZY=1`, `XCL_TEXTURE_LEVEL_PAGES=1`), non-blocking 100 ms PSO waits, Wave64 spin cap (`XCL_WAVE64_SPIN_LOG2=14`), and `XCL_DRED=1`.
- Strips stale inherited environment variables (`XCL_PREPARE`, `XCL_THREAD_DUMP_AT`, `XCL_PSO_PRELOAD`, etc.) before launch.
- Automatically resets XCL's NVIDIA `DXCache` files (`%LOCALAPPDATA%\NVIDIA\DXCache\*a9dbc29925*.nvph`) before launching if they reach **4 GB** — preventing driver-cap `DEVICE_REMOVED` GPU hangs. You can also reset XCL-only or all NVIDIA `DXCache` files manually anytime from **Game Detail**, **Diagnostics**, or **Settings**.

<details>
<summary>Example exported preset JSON format</summary>

```json
{
  "exportedBy": "Nightsecond",
  "version": 1,
  "preset": {
    "name": "8 GB NVIDIA Stability (Series S / Direct DXIL)",
    "description": "Tuned for 8 GB NVIDIA GPUs with Lockhart profile and Direct DXIL.",
    "tomlOverrides": {
      "console_type": "lockhart"
    },
    "envVars": {
      "XCL_DEVICE_TYPE": "lockhart",
      "XCL_DIRECT_DXIL": "all",
      "XCL_COHERENT_MB": "512",
      "XCL_WAVE64_SPIN_LOG2": "14"
    },
    "unsetEnvVars": [
      "XCL_PREPARE",
      "XCL_THREAD_DUMP_AT"
    ],
    "autoResetNvidiaDxCacheGb": 4
  }
}
```

</details>

---

## Getting Started

### Prerequisites

- **Windows 10 / 11 (x64)**
- **Node.js 22+** and **[pnpm](https://pnpm.io)**
- A compiled `xcl.exe` from [`xcl-dev/xcl`](https://github.com/xcl-dev/xcl) *(or **Git** + **Rust / Cargo** to clone and compile directly inside Nightsecond)*

### Development & Build

```bash
# 1. Clone the repository
git clone https://github.com/N2nd/nightsecond.git
cd nightsecond

# 2. Install dependencies
pnpm install

# 3. Launch in development mode
pnpm dev

# 4. Run TypeScript checks and build production bundles
pnpm build

# 5. Package Windows x64 installer (NSIS) + portable executable
pnpm package:win
```

---

## Architecture

```text
src/
├── main/                   # Electron main process (Node 22+)
│   ├── index.ts            # Window lifecycle, system tray & session reconciliation
│   ├── protocol.ts         # Sandboxed nightsecond-asset:// local artwork handler
│   ├── ipc/index.ts        # Zod-validated IPC handlers
│   └── services/           # scanner, runner, store, presets, diagnostics,
│                           # nvidia-cache, cache-stats, paths, xcl-repo
├── preload/                # Typed contextBridge API (window.nightsecond)
├── shared/                 # Zod schemas, IPC channels, XCL env & input catalogs
└── renderer/               # React 19 + Tailwind CSS v4 + shadcn/ui + Zustand
    └── src/
        ├── components/     # Sidebar, TitleBar, VirtualizedLogViewer, ui/*
        ├── features/       # library, game-detail, presets, diagnostics, settings
        └── stores/         # Zustand state & live IPC subscriptions
```

---

## Security

- Electron renderer runs with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.
- Every main-process IPC handler validates incoming arguments using **Zod** schemas from `src/shared/`.
- Local game artwork (`MicrosoftGame.config` icons & splash art) is served exclusively via `nightsecond-asset://` with canonical path verification against registered game directories.

---

## Acknowledgements & License

- Built for the **[xcl-dev/xcl](https://github.com/xcl-dev/xcl)** community.
- UI primitives powered by **[shadcn/ui](https://ui.shadcn.com)**, **Radix UI**, and **Lucide Icons**.
- Licensed under the **[MIT License](LICENSE)**.
