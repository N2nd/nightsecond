import fs from 'node:fs/promises';
import path from 'node:path';
import { net, protocol } from 'electron';
import { pathToFileURL } from 'node:url';

export const ASSET_SCHEME = 'nightsecond-asset';

const allowedRoots = new Set<string>();
const allowedFiles = new Set<string>();

export function registerAllowedAssetRoots(roots: string[], extraFiles: string[] = []): void {
  allowedRoots.clear();
  allowedFiles.clear();
  for (const r of roots) {
    if (r) allowedRoots.add(path.resolve(r));
  }
  for (const f of extraFiles) {
    if (f) allowedFiles.add(path.resolve(f));
  }
}

export function buildAssetUrl(filePath?: string): string | undefined {
  if (!filePath) return undefined;
  return `${ASSET_SCHEME}://local?path=${encodeURIComponent(path.resolve(filePath))}`;
}

function isAllowedPath(candidate: string): boolean {
  const resolved = path.resolve(candidate);
  if (allowedFiles.has(resolved)) return true;
  for (const root of allowedRoots) {
    if (resolved === root || resolved.startsWith(`${root}${path.sep}`)) {
      return true;
    }
  }
  return false;
}

export function setupAssetProtocol(): void {
  protocol.handle(ASSET_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      const rawPath = url.searchParams.get('path');
      if (!rawPath) {
        return new Response('Missing path', { status: 400 });
      }
      const resolved = path.resolve(rawPath);
      if (!isAllowedPath(resolved)) {
        return new Response('Forbidden asset path', { status: 403 });
      }
      const stat = await fs.stat(resolved);
      if (!stat.isFile()) {
        return new Response('Not a file', { status: 404 });
      }
      const upstream = await net.fetch(pathToFileURL(resolved).toString());
      const headers = new Headers(upstream.headers);
      headers.set('Cache-Control', 'private, max-age=3600');
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers
      });
    } catch {
      return new Response('Asset not found', { status: 404 });
    }
  });
}
