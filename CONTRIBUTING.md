# Contributing and Change Management

This repository uses **pull requests**, **squash merges**, and **Conventional Commits** so `main` stays clean, every change is validated by CI, and GitHub release notes generate automatically.

## Branching Model

Keep `main` always releasable. Do all new work on a short-lived branch created from the latest `main`:

```text
<type>/<short-kebab-description>
```

Examples:

- `feat/controller-navigation`
- `fix/game-folder-detection`
- `docs/release-guide`
- `chore/bump-electron-36`

Delete the branch after the pull request is merged.

## Pull Request Titles and Commit Format

Every pull request title must follow the [Conventional Commits](https://www.conventionalcommits.org/) format because GitHub uses it as the squash commit message on `main` and as the entry in generated release notes:

```text
<type>(<optional-scope>): <short imperative summary>
```

### Allowed Types

| Type | When to use it | Version bump |
| --- | --- | --- |
| `feat` | A new user-facing feature or capability | Minor (`0.x.0`) |
| `fix` | A bug fix | Patch (`0.0.x`) |
| `perf` | A performance improvement | Patch (`0.0.x`) |
| `refactor` | Internal code restructuring with no behavior change | None |
| `docs` | Documentation, README, screenshots, or guides | None |
| `style` | Visual or formatting tweaks that do not change logic | None |
| `test` | Adding or updating tests | None |
| `build` | Build scripts, packaging, or dependency updates | None |
| `ci` | GitHub Actions workflows or orb setup scripts | None |
| `chore` | Routine maintenance that does not fit another type | None |
| `revert` | Reverting an earlier commit | Matches reverted change |

Add `!` right before `:` for breaking changes (for example, `feat(updater)!: drop legacy config format`) and explain the migration in the PR body under `BREAKING CHANGE:`.

### Recommended Scopes

Use a short scope when a change targets one clear area of the repo; omit it when a change spans multiple areas.

- `ui` — Renderer components, layout, and styling (`src/`)
- `updater` — Launcher self-updater (`electron/updater.ts`)
- `larp` — LARP download, install, and launch manager (`electron/larpManager.ts`)
- `electron` — Main window, preload bridge, and IPC (`electron/main.ts`, `electron/preload.ts`)
- `release` — Packaging, installer, and release automation (`package.json`, `.github/workflows/release.yml`)
- `ci` — CI pipelines and orb setup (`.github/workflows/ci.yml`, `.agents/`)
- `docs` — Documentation and screenshots (`README.md`, `CONTRIBUTING.md`, `docs/`)

### Title Guidelines

- Start the summary with a lowercase imperative verb ("add", "fix", "simplify", not "added" or "fixes").
- Keep the full title under 72 characters with no trailing period.
- Describe what changes for the user or system, not which files were touched.

Good examples:

- `feat(updater): add automatic background update checks`
- `fix(larp): keep saved settings when repairing an install`
- `docs: add launcher screenshots to README`
- `ci: validate pull request titles on open and edit`

## Pull Request Lifecycle

1. **Branch from `main`** and keep each PR focused on one change so it is easy to review and revert.
2. **Run local checks** before opening the PR:
   ```bash
   pnpm run typecheck
   pnpm run build
   ```
3. **Open a pull request** using the template in `.github/pull_request_template.md`. Include screenshots for any UI change.
4. **Wait for CI to pass.** `.github/workflows/ci.yml` verifies both the PR title format (`Conventional Commits`) and the TypeScript/Vite/Electron build.
5. **Squash and merge** into `main` using the PR title as the commit subject. Avoid merge commits so `main` stays a linear history of clean Conventional Commits.

## Release Workflow

Releases are cut from `main` using SemVer tags that match `"version"` in `package.json`:

1. Decide the next version from the PRs merged since the last tag:
   - Any breaking change (`!`) bumps major (`1.0.0`, or minor while on `0.x`).
   - Any `feat` bumps minor (`0.2.0`).
   - Only `fix` or `perf` bumps patch (`0.1.1`).
2. Open a small release PR titled `chore(release): prepare v0.2.0` that bumps `"version"` in `package.json`, wait for CI, and squash-merge it.
3. Tag `main` and push the tag:
   ```bash
   git checkout main
   git pull --ff-only origin main
   git tag v0.2.0
   git push origin v0.2.0
   ```
4. `.github/workflows/release.yml` builds the Windows NSIS installer on `windows-latest`, publishes the GitHub Release (using `.github/release.yml` to group PRs by type), and uploads `latest.yml` and `.blockmap` so existing launchers auto-update.

Use a hyphenated tag such as `v0.2.0-beta.1` to publish a GitHub prerelease.

## Recommended GitHub Repository Settings

Configure these once under **Settings → General** and **Settings → Rules → Rulesets** on GitHub:

- **Pull Requests:** Enable **Allow squash merging** with **Default commit message = Pull request title**. Disable merge commits and rebase merging, and enable **Automatically delete head branches**.
- **Branch Protection (`main`):** Require pull requests before merging, require the `Typecheck & Build` and `Validate PR Title` status checks to pass, and block force pushes.
