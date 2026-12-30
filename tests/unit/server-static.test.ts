import { readdirSync } from 'node:fs';
import { chmod, mkdir, rm, writeFile } from 'node:fs/promises';
import { createServer, get, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStaticHandler, mimeTypeFor, resolveStaticPath } from '../../server/staticFiles.ts';
import { tempDir } from '../support/fakeServer.ts';

const root = path.resolve('/srv/game');

describe('resolveStaticPath', () => {
  it('serves index.html for the root', () => {
    expect(resolveStaticPath(root, '/')).toBe(path.join(root, 'index.html'));
  });

  it('resolves normal files and ignores the query string', () => {
    expect(resolveStaticPath(root, '/assets/app.js?v=2')).toBe(path.join(root, 'assets/app.js'));
  });

  it.each(['/../secret.txt', '/%2e%2e/secret.txt', '/assets/../../etc/passwd', '/..%2f..%2fetc'])(
    'refuses to leave the root: %s',
    (url) => {
      const result = resolveStaticPath(root, url);
      expect(result === null || result.startsWith(root + path.sep)).toBe(true);
    },
  );

  it('refuses broken encodings and null bytes', () => {
    expect(resolveStaticPath(root, '/%E0%A4%A')).toBeNull();
    expect(resolveStaticPath(root, '/index.html%00.png')).toBeNull();
  });
});

describe('mimeTypeFor', () => {
  it('knows the file types the game ships', () => {
    expect(mimeTypeFor('a.svg')).toBe('image/svg+xml');
    expect(mimeTypeFor('a.woff2')).toBe('font/woff2');
    expect(mimeTypeFor('a.JS')).toContain('javascript');
  });

  it('falls back to a safe binary type', () => {
    expect(mimeTypeFor('a.unknown')).toBe('application/octet-stream');
  });
});

describe('serving files', () => {
  const SCRIPT = 'const words = "bang ";'.repeat(500);
  let dir: string;
  let server: Server;

  beforeEach(async () => {
    dir = await tempDir();
    await mkdir(path.join(dir, 'assets'));
    await writeFile(path.join(dir, 'index.html'), '<!doctype html>');
    await writeFile(path.join(dir, 'assets/app.js'), SCRIPT);
    await writeFile(path.join(dir, 'font.woff2'), Buffer.alloc(8_000_000, 7));
    const serve = createStaticHandler(dir);
    server = createServer((req, res) => void serve(req, res));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  });
  afterEach(() => new Promise((resolve) => {
    server.closeAllConnections();
    server.close(resolve);
  }));

  const ask = (url: string, headers: Record<string, string> = {}) =>
    new Promise<IncomingMessage>((resolve, reject) => {
      get({ port: (server.address() as AddressInfo).port, host: '127.0.0.1', path: url, headers }, resolve).on('error', reject);
    });
  const bodyOf = async (res: IncomingMessage) => Buffer.concat((await res.toArray()) as Buffer[]);

  it('squeezes text for a browser that can take it', async () => {
    for (let i = 0; i < 2; i++) {
      const res = await ask('/assets/app.js', { 'accept-encoding': 'gzip, deflate' });
      const body = await bodyOf(res);
      expect(res.headers).toMatchObject({ 'content-encoding': 'gzip', vary: 'Accept-Encoding', 'content-length': String(body.length) });
      expect(body.length).toBeLessThan(SCRIPT.length / 10);
      expect(gunzipSync(body).toString()).toBe(SCRIPT);
    }
  });

  it.each(['', 'br', 'gzip;q=0'])('sends text as it is to one that can’t: "%s"', async (encoding) => {
    const res = await ask('/assets/app.js', { 'accept-encoding': encoding });
    expect(res.headers['content-encoding']).toBeUndefined();
    expect(res.headers).toMatchObject({ vary: 'Accept-Encoding', 'content-length': String(SCRIPT.length) });
    expect((await bodyOf(res)).toString()).toBe(SCRIPT);
  });

  it('sends the new file after another build, not the old squeezed one', async () => {
    const gzip = { 'accept-encoding': 'gzip' };
    await bodyOf(await ask('/index.html', gzip));
    await writeFile(path.join(dir, 'index.html'), '<!doctype html><p>New</p>');
    expect(gunzipSync(await bodyOf(await ask('/index.html', gzip))).toString()).toContain('New');
  });

  it("doesn't send a font again if the browser still has it", async () => {
    const first = await ask('/font.woff2', { 'accept-encoding': 'gzip' });
    expect(first.headers['content-encoding']).toBeUndefined();
    expect(await bodyOf(first)).toHaveLength(8_000_000);
    const again = await ask('/font.woff2', { 'if-none-match': first.headers.etag! });
    expect(again.statusCode).toBe(304);
    expect(await bodyOf(again)).toHaveLength(0);
  });

  it('says so when there is no such file', async () => {
    for (const url of ['/nope.js', '/assets', '/index.html/more']) expect((await ask(url)).statusCode).toBe(404);
  });

  it('adds the slash to a folder with a page, and stays on this site', async () => {
    await mkdir(path.join(dir, 'releases'));
    await writeFile(path.join(dir, 'releases/index.html'), '<!doctype html>');
    for (const url of ['/releases', '//releases', '/releases?a=1']) {
      const res = await ask(url);
      expect(res.statusCode).toBe(302);
      expect(res.headers.location).toBe('/releases/');
    }
    expect((await ask('/releases/')).statusCode).toBe(200);
  });

  it("survives a file that can't be read, and logs it", async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    await chmod(path.join(dir, 'assets/app.js'), 0o000);
    expect((await ask('/assets/app.js')).statusCode).toBe(500);
    expect(errors).toHaveBeenCalledOnce();
    expect((await ask('/')).statusCode).toBe(200);
    errors.mockRestore();
  });

  it('survives the files being taken away by a new build halfway through', async () => {
    const res = await ask('/font.woff2');
    await rm(dir, { recursive: true });
    expect(await bodyOf(res)).toHaveLength(8_000_000);
    expect((await ask('/')).statusCode).toBe(404);
  });

  it('lets go of a file when the browser leaves halfway through', async () => {
    const openFiles = () => readdirSync('/dev/fd').length;
    const before = openFiles();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (let i = 0; i < 10; i++) (await ask('/font.woff2')).destroy();
    await vi.waitFor(() => expect(openFiles()).toBeLessThanOrEqual(before));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});
