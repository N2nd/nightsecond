export interface XclEnvVarSpec {
  key: string;
  label: string;
  category: 'performance' | 'pipeline' | 'diagnostics';
  valueType: 'number' | 'boolean01' | 'enum' | 'string';
  defaultHint: string;
  options?: string[];
  min?: number;
  max?: number;
  description: string;
}

export const XCL_ENV_CATALOG: XclEnvVarSpec[] = [
  {
    key: 'XCL_PIPELINE_THREADS',
    label: 'Pipeline Compiler Threads',
    category: 'performance',
    valueType: 'number',
    defaultHint: '4',
    min: 1,
    max: 64,
    description:
      'Parallel driver compilation worker threads used for graphics and compute pipeline compilation. Matching physical CPU cores speeds up shader builds.'
  },
  {
    key: 'XCL_DXIL_CACHE',
    label: 'DXIL Shader Cache Directory',
    category: 'pipeline',
    valueType: 'string',
    defaultHint: '%LOCALAPPDATA%\\XCL\\dxil',
    description:
      'Overrides where XCL stores translated DXIL shader bytecode for this title. Leave blank to inherit the global Shader Cache Directory setting.'
  },
  {
    key: 'XCL_DIRECT_DXIL',
    label: 'Direct DXIL Translator',
    category: 'pipeline',
    valueType: 'enum',
    defaultHint: 'unset',
    options: ['all', 'compute', '0'],
    description:
      'Routes shader stages directly through XCL’s direct DXIL translator instead of slow DXC compiles ("all" covers vertex, pixel, and compute).'
  },
  {
    key: 'XCL_DEVICE_TYPE',
    label: 'Device Type Override',
    category: 'pipeline',
    valueType: 'enum',
    defaultHint: 'anaconda',
    options: ['anaconda', 'lockhart'],
    description:
      'Overrides console hardware profile via environment ("lockhart" = Xbox Series S for lower render-target VRAM on 8 GB GPUs).'
  },
  {
    key: 'XCL_NETWORK',
    label: 'Console Networking',
    category: 'pipeline',
    valueType: 'boolean01',
    defaultHint: '1',
    description: 'Set to 0 to keep console networking disabled for offline runs.'
  },
  {
    key: 'XCL_HEAP_WINDOWS',
    label: 'UMA Heap Windows',
    category: 'performance',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Enables windowed GPU UMA heap views (paired with XCL_UMA_WINDOWS).'
  },
  {
    key: 'XCL_UMA_WINDOWS',
    label: 'UMA View Window Count',
    category: 'performance',
    valueType: 'number',
    defaultHint: '16',
    min: 1,
    max: 64,
    description: 'Number of GPU view windows used to map the title’s unified memory block.'
  },
  {
    key: 'XCL_COHERENT_MB',
    label: 'Coherent Memory Window (MB)',
    category: 'performance',
    valueType: 'number',
    defaultHint: '512',
    min: 64,
    max: 16384,
    description: 'Caps the coherent CPU/GPU memory window size (e.g. 512 MB for 8 GB cards).'
  },
  {
    key: 'XCL_COHERENT_HEAP_WINDOWS',
    label: 'Coherent Heap Window (MB)',
    category: 'performance',
    valueType: 'number',
    defaultHint: '258',
    min: 0,
    max: 4096,
    description: 'Dedicated UMA window size (MB) for a title GPU heap outside the coherent window.'
  },
  {
    key: 'XCL_COHERENT_POLL',
    label: 'Coherent Cross-Group Poll',
    category: 'performance',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Set to 0 to disable cross-group coherent polling when investigating GPU TDRs.'
  },
  {
    key: 'XCL_SPARSE_LAZY',
    label: 'Lazy Sparse VRAM Allocation',
    category: 'performance',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Allocates VRAM for committed pool pages only on first use (saves VRAM on 8 GB cards).'
  },
  {
    key: 'XCL_TEXTURE_LEVEL_PAGES',
    label: 'Per-Mip Texture Page Allocation',
    category: 'performance',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Allocates VRAM for streamed texture mip levels only when loaded.'
  },
  {
    key: 'XCL_TEXTURE_SAFE_READ',
    label: 'Texture Safe Read',
    category: 'pipeline',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Enables safe texture read guards to avoid known texture-read crashes.'
  },
  {
    key: 'XCL_TWO_PASS_MB',
    label: 'Two-Pass Buffer Size (MB)',
    category: 'performance',
    valueType: 'number',
    defaultHint: '1024',
    min: 128,
    max: 16384,
    description: 'Memory budget for two-pass draw staging (e.g. 1024 MB for 8 GB GPUs).'
  },
  {
    key: 'XCL_TWO_PASS_OWN_ARGS',
    label: 'Two-Pass Indirect Own Args',
    category: 'pipeline',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Prevents skipping GPU-culled indirect mesh draws whose args lie outside memory windows.'
  },
  {
    key: 'XCL_GFX_PSO_WAIT_MS',
    label: 'Graphics PSO Wait Limit (ms)',
    category: 'pipeline',
    valueType: 'number',
    defaultHint: '100',
    min: 0,
    max: 60000,
    description: 'Maximum milliseconds a draw waits for a graphics PSO compiling in the background.'
  },
  {
    key: 'XCL_CS_PSO_WAIT_MS',
    label: 'Compute PSO Wait Limit (ms)',
    category: 'pipeline',
    valueType: 'number',
    defaultHint: '100',
    min: 0,
    max: 60000,
    description: 'Maximum milliseconds compute work waits for a compiling compute PSO.'
  },
  {
    key: 'XCL_PSO_DISK_CACHE_MIN_MS',
    label: 'PSO Disk Cache Min Compile (ms)',
    category: 'performance',
    valueType: 'number',
    defaultHint: '0',
    min: 0,
    max: 10000,
    description: 'Minimum compile time before caching a driver PSO blob to disk (0 caches every PSO).'
  },
  {
    key: 'XCL_COPY_THREADS',
    label: 'Copy Worker Threads',
    category: 'performance',
    valueType: 'number',
    defaultHint: '8',
    min: 1,
    max: 32,
    description: 'Worker threads used for GPU/CPU memory copy operations.'
  },
  {
    key: 'XCL_WATCH_TRAP',
    label: 'Memory Watch Trap',
    category: 'performance',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Removes unmodified memory pages from per-submit scans to reduce submit latency.'
  },
  {
    key: 'XCL_WATCH_HOT_MS',
    label: 'Memory Watch Hot Window (ms)',
    category: 'performance',
    valueType: 'number',
    defaultHint: '60000',
    min: 0,
    max: 600000,
    description: 'Hot-page tracking duration in milliseconds to avoid device removals in menus.'
  },
  {
    key: 'XCL_WAVE64_SPIN_LOG2',
    label: 'Wave64 Spin Limit (log2)',
    category: 'pipeline',
    valueType: 'number',
    defaultHint: '14',
    min: 8,
    max: 24,
    description: 'Split-wave64 spin cap as 2^N iterations (14 avoids GPU hangs vs default 20).'
  },
  {
    key: 'XCL_TITLE_PRIORITIES',
    label: 'Adjust Title Thread Priorities',
    category: 'performance',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Maps idle-priority title threads to lowest priority to prevent starvation.'
  },
  {
    key: 'XCL_DRED',
    label: 'Enable D3D12 DRED Breadcrumbs',
    category: 'diagnostics',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Captures D3D12 DRED breadcrumbs and page-fault telemetry on GPU device removal.'
  },
  {
    key: 'XCL_ACTIVITY',
    label: 'Log Memory & Timing Activity',
    category: 'diagnostics',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Writes periodic memory and timing counters into xcl.log.'
  },
  {
    key: 'XCL_GPU_TIMES',
    label: 'GPU Frame Timing Filter',
    category: 'diagnostics',
    valueType: 'string',
    defaultHint: '4,slow',
    description: 'Records per-program GPU execution times (e.g. "4,slow" for the first 4 slow frames).'
  },
  {
    key: 'XCL_SPIN_STATS',
    label: 'Wave64 Spin & Loop Stats Level',
    category: 'diagnostics',
    valueType: 'enum',
    defaultHint: '0',
    options: ['0', '1', '2'],
    description: 'Logs split-wave64 spin/barrier counts and pixel shader loop budget counts (=2).'
  },
  {
    key: 'XCL_MEM_TRACE',
    label: 'Memory Trace Thread',
    category: 'diagnostics',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Enables the background memory trace thread.'
  },
  {
    key: 'XCL_PLAYSTATION_PAD',
    label: 'PlayStation Controller Support',
    category: 'pipeline',
    valueType: 'boolean01',
    defaultHint: '1',
    description:
      'Use DualShock 4 (USB/Bluetooth) or DualSense (wired) as the gamepad when no XInput controller is connected. Set to 0 to disable.'
  },
  {
    key: 'XCL_PSO_PRELOAD',
    label: 'Preload Pipeline State Objects (PSO)',
    category: 'pipeline',
    valueType: 'boolean01',
    defaultHint: '1',
    description:
      'Keep enabled (1) to preload cached PSOs before gameplay. Disabling (0) can cause heavy hitching or intro stalls.'
  },
  {
    key: 'XCL_PSO_WAIT_MS',
    label: 'PSO Compilation Wait Timeout (ms)',
    category: 'pipeline',
    valueType: 'number',
    defaultHint: '5000',
    min: 100,
    max: 120000,
    description: 'Maximum milliseconds to wait for synchronous PSO compilation before continuing.'
  },
  {
    key: 'XCL_WAIT_TIMEOUT_MS',
    label: 'GPU Sync Wait Timeout (ms)',
    category: 'pipeline',
    valueType: 'number',
    defaultHint: '10000',
    min: 500,
    max: 120000,
    description: 'Synchronization wait timeout for GPU and render pipeline fences.'
  },
  {
    key: 'XCL_HUGE_PSO_CONCURRENCY',
    label: 'Huge PSO Concurrency',
    category: 'performance',
    valueType: 'number',
    defaultHint: '2',
    min: 1,
    max: 32,
    description:
      'Limits concurrent compilation of very large translated shaders to avoid choking GPU driver memory.'
  },
  {
    key: 'XCL_MEDIUM_PSO_CONCURRENCY',
    label: 'Medium PSO Concurrency',
    category: 'performance',
    valueType: 'number',
    defaultHint: '4',
    min: 1,
    max: 32,
    description: 'Limits concurrent compilation of medium-sized shader pipelines.'
  },
  {
    key: 'XCL_PSO_REBUILD_RECIPES',
    label: 'Rebuild PSO Recipes',
    category: 'pipeline',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Force rebuilding PSO cache recipes on boot when investigating stale pipeline artifacts.'
  },
  {
    key: 'XCL_PSO_IMAGE_SKIP',
    label: 'Skip Image PSO States',
    category: 'pipeline',
    valueType: 'string',
    defaultHint: '',
    description: 'Developer filter for skipping specific image states during heavy asset loads.'
  },
  {
    key: 'XCL_PSO_TRACE',
    label: 'Trace PSO Compilations',
    category: 'diagnostics',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Logs every individual driver shader and pipeline compile event into xcl.log.'
  },
  {
    key: 'XCL_PSO_MANIFEST',
    label: 'Write PSO Manifest',
    category: 'diagnostics',
    valueType: 'boolean01',
    defaultHint: '0',
    description:
      'Records per-run PSO request order (ready vs. cold), DXIL sizes, and milestone timings.'
  },
  {
    key: 'XCL_TRACE_MEM',
    label: 'Trace Memory Allocations',
    category: 'diagnostics',
    valueType: 'boolean01',
    defaultHint: '0',
    description: 'Enables verbose memory allocation tracing in xcl.log for debugging OOM/VRAM limits.'
  },
  {
    key: 'RUST_LOG',
    label: 'Rust Log Filter (RUST_LOG)',
    category: 'diagnostics',
    valueType: 'enum',
    defaultHint: 'info',
    options: ['error', 'warn', 'info', 'debug', 'trace'],
    description: 'Standard Rust tracing verbosity filter passed to the XCL runtime.'
  }
];
