export const IPC = {
  // System & Window
  SYSTEM_INFO: 'nightsecond:system:info',
  WINDOW_MINIMIZE: 'nightsecond:window:minimize',
  WINDOW_MAXIMIZE_TOGGLE: 'nightsecond:window:maximize-toggle',
  WINDOW_CLOSE: 'nightsecond:window:close',
  WINDOW_IS_MAXIMIZED: 'nightsecond:window:is-maximized',
  PICK_DIRECTORY: 'nightsecond:dialog:pick-directory',
  PICK_FILE: 'nightsecond:dialog:pick-file',
  OPEN_PATH: 'nightsecond:shell:open-path',
  OPEN_EXTERNAL: 'nightsecond:shell:open-external',

  // Settings & XCL Builds
  SETTINGS_GET: 'nightsecond:settings:get',
  SETTINGS_UPDATE: 'nightsecond:settings:update',
  BUILD_RUN_SOURCE: 'nightsecond:build:run-source',

  // Launch Presets (JSON store, import/export)
  PRESETS_LIST: 'nightsecond:presets:list',
  PRESETS_SAVE: 'nightsecond:presets:save',
  PRESETS_DELETE: 'nightsecond:presets:delete',
  PRESETS_APPLY_TO_GAME: 'nightsecond:presets:apply-to-game',
  PRESETS_APPLY_GLOBAL: 'nightsecond:presets:apply-global',
  PRESETS_EXPORT: 'nightsecond:presets:export',
  PRESETS_IMPORT: 'nightsecond:presets:import',

  // XCL GitHub Repository
  XCL_REPO_STATUS: 'nightsecond:xcl-repo:status',
  XCL_REPO_LIST_BRANCHES: 'nightsecond:xcl-repo:list-branches',
  XCL_REPO_CLONE: 'nightsecond:xcl-repo:clone',
  XCL_REPO_UPDATE: 'nightsecond:xcl-repo:update',
  XCL_REPO_CHECKOUT: 'nightsecond:xcl-repo:checkout',
  XCL_REPO_BUILD: 'nightsecond:xcl-repo:build',

  // Library
  LIBRARY_SCAN: 'nightsecond:library:scan',
  LIBRARY_LIST: 'nightsecond:library:list',
  LIBRARY_ADD_FOLDER: 'nightsecond:library:add-folder',
  LIBRARY_REMOVE_ROOT: 'nightsecond:library:remove-root',
  LIBRARY_ADD_SINGLE_GAME: 'nightsecond:library:add-single-game',
  LIBRARY_UPDATE_GAME: 'nightsecond:library:update-game',
  LIBRARY_REMOVE_GAME: 'nightsecond:library:remove-game',

  // Per-Title xcl.toml
  XCL_CONFIG_READ: 'nightsecond:xcl-config:read',
  XCL_CONFIG_WRITE: 'nightsecond:xcl-config:write',

  // Runner & Sessions
  GAME_LAUNCH: 'nightsecond:game:launch',
  GAME_STOP: 'nightsecond:game:stop',
  SESSIONS_LIST: 'nightsecond:sessions:list',
  RUNNER_RECENT_LOGS: 'nightsecond:runner:recent-logs',

  // Diagnostics & Tools
  DIAG_CACHE_INFO: 'nightsecond:diag:cache-info',
  DIAG_CLEAR_CACHE: 'nightsecond:diag:clear-cache',
  DIAG_RESET_NVIDIA_DXCACHE: 'nightsecond:diag:reset-nvidia-dxcache',
  DIAG_READ_REPORT: 'nightsecond:diag:read-report',
  DIAG_READ_LOG: 'nightsecond:diag:read-log',
  DIAG_RUN_INSPECT: 'nightsecond:diag:run-inspect',
  DIAG_RUN_SHADERS: 'nightsecond:diag:run-shaders',
  DIAG_PRECOMPILE_SHADERS: 'nightsecond:diag:precompile-shaders',
  DIAG_CANCEL_PRECOMPILE: 'nightsecond:diag:cancel-precompile',
  DIAG_LIST_PRECOMPILES: 'nightsecond:diag:list-precompiles',
  DIAG_EXPORT_BUNDLE: 'nightsecond:diag:export-bundle'
} as const;

export const IPC_EVENTS = {
  LOG_LINE: 'nightsecond:event:log-line',
  SESSION_CHANGED: 'nightsecond:event:session-changed',
  PRECOMPILE_CHANGED: 'nightsecond:event:precompile-changed',
  BUILD_PROGRESS: 'nightsecond:event:build-progress',
  XCL_REPO_PROGRESS: 'nightsecond:event:xcl-repo-progress',
  WINDOW_MAXIMIZED_CHANGED: 'nightsecond:event:window-maximized-changed'
} as const;
