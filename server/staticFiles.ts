import { existsSync, type Stats } from 'node:fs';
import { open, type FileHandle } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

const gzipAsync = promisify(gzip);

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

/** Text shrinks to about a third. Pictures, fonts and recordings are packed already. */
const SHRINKS = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest']);

/** What it means when there's simply no such file, as opposed to something going wrong. */
const NO_SUCH_FILE = new Set(['ENOENT', 'ENOTDIR']);
/** They closed the page halfway through a download: nothing is wrong. */
const THEY_LEFT = new Set(['ERR_STREAM_PREMATURE_CLOSE', 'ERR_STREAM_UNABLE_TO_PIPE']);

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

/** Vite puts a content hash in asset names, so those can be kept for a long time: by the device, and by nothing in between that would hand them to somebody with no passcode. */
function cacheHeaderFor(filePath: string): string {
  return filePath.includes(`${path.sep}assets${path.sep}`)
    ? 'private, max-age=31536000, immutable'
    : 'no-cache';
}

/** Changes whenever the file does, so a browser can ask "still the same?" and skip the download. */
const tagFor = (info: Stats) => `W/"${info.size.toString(36)}-${Math.trunc(info.mtimeMs).toString(36)}"`;

const takesGzip = (req: IncomingMessage) => /\bgzip\b(?!\s*;\s*q=0(\.0*)?\s*(,|$))/i.test(String(req.headers['accept-encoding'] ?? ''));

/**
 * Text files, squeezed once each and kept. Gzip and not Brotli, because
 * browsers only ask for Brotli over https, and this game is plain http.
 */
class SqueezedFiles {
  private readonly kept = new Map<string, { tag: string; bytes: Promise<Buffer> }>();

  get(filePath: string, tag: string, file: FileHandle): Promise<Buffer> {
    const known = this.kept.get(filePath);
    if (known?.tag === tag) return known.bytes;
    const bytes = file.readFile().then((plain) => gzipAsync(plain, { level: 9 }));
    this.kept.set(filePath, { tag, bytes });
    // A failure isn't worth keeping: the next request tries again.
    bytes.catch(() => this.kept.delete(filePath));
    return bytes;
  }
}

async function openFile(filePath: string): Promise<FileHandle | null> {
  try {
    return await open(filePath);
  } catch (error) {
    if (NO_SUCH_FILE.has((error as NodeJS.ErrnoException).code ?? '')) return null;
    throw error;
  }
}

export function createStaticHandler(root: string) {
  const squeezed = new SqueezedFiles();

  async function sendFile(req: IncomingMessage, res: ServerResponse, filePath: string, file: FileHandle): Promise<void> {
    const info = await file.stat();
    if (info.isDirectory()) return sendToFolder(res, filePath);
    if (!info.isFile()) return notFound(res);
    const tag = tagFor(info);
    const shrinks = SHRINKS.has(path.extname(filePath).toLowerCase());
    res.setHeader('Cache-Control', cacheHeaderFor(filePath));
    res.setHeader('ETag', tag);
    if (shrinks) res.setHeader('Vary', 'Accept-Encoding');
    if (req.headers['if-none-match'] === tag) {
      res.writeHead(304).end();
      return;
    }
    res.setHeader('Content-Type', mimeTypeFor(filePath));
    if (shrinks && takesGzip(req)) {
      const bytes = await squeezed.get(filePath, tag, file);
      res.writeHead(200, { 'Content-Encoding': 'gzip', 'Content-Length': bytes.length }).end(bytes);
      return;
    }
    res.writeHead(200, { 'Content-Length': info.size });
    await pipeline(file.createReadStream({ autoClose: false }), res);
  }

  /** `/releases` means `/releases/`, if that folder has a page. The address is rebuilt from the folder, so it can't lead to another site. */
  function sendToFolder(res: ServerResponse, folder: string): void {
    if (!existsSync(path.join(folder, 'index.html'))) return notFound(res);
    const inside = path.relative(path.resolve(root), folder).split(path.sep).map(encodeURIComponent).join('/');
    res.writeHead(302, { Location: `/${inside}/` }).end();
  }

  return async function serveStatic(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const filePath = resolveStaticPath(root, req.url ?? '/');
    if (!filePath) {
      res.writeHead(400).end('Bad path');
      return;
    }
    let file: FileHandle | null = null;
    try {
      file = await openFile(filePath);
      if (file) await sendFile(req, res, filePath, file);
      else notFound(res);
    } catch (error) {
      if (THEY_LEFT.has((error as NodeJS.ErrnoException).code ?? '')) return;
      console.error('[server] failed to serve', req.url, error);
      failed(res);
    } finally {
      await file?.close();
    }
  };
}

function notFound(res: ServerResponse): void {
  res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
}

function failed(res: ServerResponse): void {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  for (const name of res.getHeaderNames()) res.removeHeader(name);
  res.writeHead(500, { 'Content-Type': 'text/plain' }).end('Server error');
}
