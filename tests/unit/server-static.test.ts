import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { mimeTypeFor, resolveStaticPath } from '../../server/staticFiles.ts';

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
