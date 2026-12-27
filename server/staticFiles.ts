import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.webmanifest': 'application/manifest+json',
};

/**
 * Turns a URL path into a file inside `root`, or null if the path tries to
 * escape it (`/../secret`, encoded or not). Directory paths get index.html.
 */
export function resolveStaticPath(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0] ?? '/');
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const relative = decoded.endsWith('/') ? `${decoded}index.html` : decoded;
  const absoluteRoot = path.resolve(root);
  const resolved = path.resolve(absoluteRoot, `.${path.posix.normalize(relative)}`);
  const insideRoot = resolved === absoluteRoot || resolved.startsWith(absoluteRoot + path.sep);
  return insideRoot ? resolved : null;
}

export function mimeTypeFor(filePath: string): string {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}

/** Vite puts a content hash in asset names, so those can be cached for a long time. */
function cacheHeaderFor(filePath: string): string {
  return filePath.includes(`${path.sep}assets${path.sep}`)
    ? 'public, max-age=31536000, immutable'
    : 'no-cache';
}

export function createStaticHandler(root: string) {
  return async function serveStatic(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const filePath = resolveStaticPath(root, req.url ?? '/');
    if (!filePath) {
      res.writeHead(400).end('Bad path');
      return;
    }
    try {
      const info = await stat(filePath);
      if (!info.isFile()) throw new Error('not a file');
      res.writeHead(200, {
        'Content-Type': mimeTypeFor(filePath),
        'Content-Length': info.size,
        'Cache-Control': cacheHeaderFor(filePath),
      });
      createReadStream(filePath).pipe(res);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    }
  };
}
