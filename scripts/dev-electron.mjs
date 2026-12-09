import { spawn } from 'node:child_process';
import { context } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import waitOn from 'wait-on';
import electronPath from 'electron';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const sharedOptions = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  sourcemap: true,
  external: ['electron', 'electron-updater'],
};

const mainCtx = await context({
  ...sharedOptions,
  entryPoints: [path.join(rootDir, 'electron/main.ts')],
  outfile: path.join(rootDir, 'dist-electron/main.cjs'),
});

const preloadCtx = await context({
  ...sharedOptions,
  entryPoints: [path.join(rootDir, 'electron/preload.ts')],
  outfile: path.join(rootDir, 'dist-electron/preload.cjs'),
});

await Promise.all([mainCtx.rebuild(), preloadCtx.rebuild()]);
await waitOn({ resources: ['http://localhost:5173'], timeout: 30000 });

const child = spawn(String(electronPath), ['.'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_DEV_SERVER_URL: 'http://localhost:5173',
  },
});

const cleanup = async () => {
  await Promise.all([mainCtx.dispose(), preloadCtx.dispose()]);
};

child.on('exit', async (code) => {
  await cleanup();
  process.exit(code ?? 0);
});

process.on('SIGINT', () => {
  child.kill('SIGINT');
});
process.on('SIGTERM', () => {
  child.kill('SIGTERM');
});
