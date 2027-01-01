/** The door of the game on the internet: nobody gets past it, or learns anything from it, without the passcode. */
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer, request, type IncomingHttpHeaders, type Server, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { backToTheDoor } from '../../client/src/net/atTheDoor.ts';
import { Door, neighbourhood } from '../../server/door.ts';
import { GameServer } from '../../server/gameServer.ts';
import { GuessLimit } from '../../server/guessLimit.ts';
import { LET_IN_FOR_SECONDS, Lock } from '../../server/lock.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { readOnlineSettings } from '../../server/settings.ts';
import { openSockets } from '../../server/sockets.ts';
import { createStaticHandler } from '../../server/staticFiles.ts';
import { SOCKET_PATH } from '../../shared/config.ts';
import { tempDir } from '../support/fakeServer.ts';

const PASSCODE = 'wobbly purple rhino';
const MINUTE = 60_000;

describe('starting for the internet', () => {
  it('at home there is no door', () => {
    expect(readOnlineSettings({})).toBeNull();
    expect(readOnlineSettings({ PORT: '8080', DATA_DIR: 'x' })).toBeNull();
  });

  it('takes a good passcode, however it is spaced', () => {
    expect(readOnlineSettings({ ONLINE: '1', PASSCODE: ' Wobbly Purple-Rhino ' })).toEqual({ passcode: 'wobblypurplerhino', addressHeader: null, plainHttp: false });
  });

  it('on Fly.io, asks Fly.io who is there', () => {
    expect(readOnlineSettings({ ONLINE: '1', PASSCODE, FLY_APP_NAME: 'x', DATA_DIR: '/data' })!.addressHeader).toBe('fly-client-ip');
    expect(readOnlineSettings({ ONLINE: '1', PASSCODE, ADDRESS_HEADER: 'X-Real-IP' })!.addressHeader).toBe('x-real-ip');
  });

  it.each([
    ['no passcode', { ONLINE: '1' }, 'needs a passcode'],
    ['a passcode of spaces', { ONLINE: '1', PASSCODE: ' - - ' }, 'needs a passcode'],
    ['a short one', { ONLINE: '1', PASSCODE: 'rhino 123' }, 'too easy'],
    ['a long one that is a single word', { ONLINE: '1', PASSCODE: 'password123456' }, 'too easy'],
    ['the same word three times', { ONLINE: '1', PASSCODE: 'rhino Rhino RHINO' }, 'too easy'],
    ['words that are hardly words', { ONLINE: '1', PASSCODE: 'a b c d purple rhino' }, 'too easy'],
    ["the game's own name", { ONLINE: '1', PASSCODE: 'Build and Fight' }, 'too easy'],
    ['a passcode that would not be used', { PASSCODE }, 'ONLINE=1'],
    ['one with no letters in it that would not be used', { PASSCODE: '🦖 🦕 🐉' }, 'ONLINE=1'],
    ['Fly.io, and not told it is online', { FLY_APP_NAME: 'x' }, 'ONLINE=1'],
    ['Fly.io, without https', { ONLINE: '1', PASSCODE, FLY_APP_NAME: 'x', PLAIN_HTTP: '1' }, 'PLAIN_HTTP'],
    ['Fly.io, with nowhere lasting for the saves', { ONLINE: '1', PASSCODE, FLY_APP_NAME: 'x' }, 'DATA_DIR'],
  ])('refuses %s', (_name, env, words) => {
    expect(() => readOnlineSettings(env)).toThrow(words);
  });
});

describe('the lock', () => {
  it('opens with the passcode, whatever its capitals and spaces, and nothing else', () => {
    const lock = new Lock(PASSCODE);
    for (const typed of [PASSCODE, 'Wobbly Purple Rhino', ' wobblypurplerhino', 'wobbly-purple-rhino.']) expect(lock.opensWith(typed), typed).toBe(true);
    for (const typed of ['', 'wobbly purple', `${PASSCODE}s`, 'wobbly purple rhinø']) expect(lock.opensWith(typed), typed).toBe(false);
  });

  it('lets a device in again until its pass runs out', () => {
    let now = Date.UTC(2027, 0, 1);
    const lock = new Lock(PASSCODE, () => now);
    const pass = lock.newPass();
    expect(lock.accepts(pass)).toBe(true);
    now += (LET_IN_FOR_SECONDS - 1) * 1000;
    expect(lock.accepts(pass)).toBe(true);
    now += 1000;
    expect(lock.accepts(pass)).toBe(false);
  });

  it('refuses a pass that is made up, changed, or from before the passcode was', () => {
    const lock = new Lock(PASSCODE);
    const [until, signature] = lock.newPass().split('.') as [string, string];
    const made = [undefined, '', '.', until, `${until}.`, `${Number(until) + 1}.${signature}`, `${until}.${signature.slice(1)}A`, `${until}.${signature}x`, `0${until}.${signature}`, new Lock('another good passcode').newPass()];
    // A leading nought is the same date, so that one is allowed to be genuine.
    expect(made.map((pass) => lock.accepts(pass))).toEqual(made.map((pass) => pass === `0${until}.${signature}`));
  });
});

describe('the limit on guesses', () => {
  it('counts each guesser alone, and lets them try again as the old guesses fade', () => {
    let now = 0;
    const limit = new GuessLimit({ guesses: 2, everyMs: 1000 }, () => now);
    limit.missed('a');
    now = 400;
    limit.missed('a');
    expect([limit.wait('a'), limit.wait('b')]).toEqual([600, 0]);
    now = 1000;
    expect(limit.wait('a')).toBe(0);
    limit.missed('a');
    expect(limit.wait('a')).toBe(400);
    limit.forget('a');
    expect(limit.wait('a')).toBe(0);
  });

  it('forgets old guessers rather than growing for ever', () => {
    let now = 0;
    const limit = new GuessLimit({ guesses: 2, everyMs: 1000 }, () => now);
    for (let i = 0; i < 5000; i++) limit.missed(`old ${i}`);
    now = 2000;
    limit.missed('new');
    expect((limit as unknown as { wrong: Map<string, unknown> }).wrong.size).toBe(1);
  });
});

describe('who an address belongs to', () => {
  it.each([
    ['203.0.113.9', '203.0.113.9'],
    ['::ffff:203.0.113.9', '203.0.113.9'],
    ['2001:db8:12:34:aaaa:bbbb:cccc:dddd', '2001:db8:12:34'],
    ['2001:0db8:0012:0034::1', '2001:db8:12:34'],
    ['2001:db8::1', '2001:db8:0:0'],
    ['::1', '0:0:0:0'],
  ])('%s', (address, home) => expect(neighbourhood(address)).toBe(home));
});

describe('the door itself', () => {
  let http: Server;
  let sockets: ReturnType<typeof openSockets>;
  let now: number;
  let port: number;

  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    now = Date.now();
    const dir = await tempDir();
    for (const folder of ['assets', 'fonts', 'releases']) await mkdir(path.join(dir, folder));
    await writeFile(path.join(dir, 'index.html'), 'SECRET game');
    await writeFile(path.join(dir, 'door.html'), 'the door page');
    await writeFile(path.join(dir, 'assets/game.js'), 'SECRET code');
    await writeFile(path.join(dir, 'releases/index.html'), 'SECRET news');
    await writeFile(path.join(dir, 'fonts/nunito-latin.woff2'), 'letters');
    await writeFile(path.join(dir, 'fonts/other.woff2'), 'SECRET letters');
    const door = new Door(readOnlineSettings({ ONLINE: '1', PASSCODE, ADDRESS_HEADER: 'x-who' })!, path.join(dir, 'door.html'), () => now);
    const serve = door.guard(createStaticHandler(dir));
    http = createServer((req, res) => void serve(req, res));
    const profiles = new ProfileStore(await tempDir());
    sockets = openSockets(http, new GameServer(profiles), undefined, door);
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    port = (http.address() as AddressInfo).port;
  });
  afterEach(async () => {
    sockets.close();
    http.closeAllConnections();
    await new Promise((resolve) => http.close(resolve));
    vi.restoreAllMocks();
  });

  interface Answer {
    status: number;
    headers: IncomingHttpHeaders;
    body: string;
  }

  /** Node's own, so that an address arrives exactly as it's written. */
  function ask(url: string, { method = 'GET', headers = {}, body = '' }: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<Answer> {
    return new Promise((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port, path: url, method, headers: { accept: 'text/html', ...headers } }, (res) => {
        let text = '';
        res.on('data', (chunk: Buffer) => (text += chunk.toString()));
        res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body: text }));
      });
      req.on('error', reject);
      req.end(body);
    });
  }

  const knock = (body: string, who = '203.0.113.1') => ask('/door', { method: 'POST', headers: { 'x-who': who }, body });
  const cookieFrom = ({ headers }: Answer) => headers['set-cookie']![0]!.split(';')[0]!;

  it.each(['/', '/?join=ABCD', '/index.html', '/releases/', '/releases', '/assets/game.js', '/assets/nothing.js', '/fonts/other.woff2', '/data/p1.json', '//', '/%2e%2e/index.html', '/fonts/nunito-latin.woff2/../../index.html', '/fonts/%2e%2e/index.html', '/door/../index.html', '/healthz/../index.html', '/healthz/', '/DOOR'])(
    'shows a stranger who asks for %s the same page, and nothing else',
    async (url) => {
      const { status, body, headers } = await ask(url);
      expect([status, body]).toEqual([401, 'the door page']);
      expect(headers['cache-control']).toBe('no-store');
      expect(headers['x-robots-tag']).toContain('noindex');
      const quiet = await ask(url, { headers: { accept: '*/*' } });
      expect([quiet.status, quiet.body]).toEqual([401, 'Closed']);
    },
  );

  it('shows anybody the fonts it is drawn with, and that it is alive', async () => {
    expect(await ask('/fonts/nunito-latin.woff2')).toMatchObject({ status: 200, body: 'letters' });
    expect(await ask('/healthz')).toMatchObject({ status: 200, body: 'ok' });
  });

  it('gives the right passcode a cookie no script or other site can use, and then the game', async () => {
    const answer = await knock('Wobbly purple rhino');
    expect(answer.status).toBe(200);
    expect(answer.headers['set-cookie']).toEqual([expect.stringMatching(/^__Host-door=\d+\.[\w-]{43}; Path=\/; Max-Age=34560000; HttpOnly; SameSite=Lax; Secure$/)]);
    expect(answer.headers['strict-transport-security']).toContain('max-age=');
    const cookie = `theme=dark; ${cookieFrom(answer)}`;
    expect(await ask('/', { headers: { cookie } })).toMatchObject({ status: 200, body: 'SECRET game' });
    expect(await ask('/assets/game.js', { headers: { cookie } })).toMatchObject({ status: 200, body: 'SECRET code' });
  });

  it.each(['', 'wobbly', '{"passcode":true}', 'x'.repeat(5000)])('gives a wrong one nothing: %#', async (typed) => {
    const { status, headers, body } = await knock(typed);
    expect([status, body, headers['set-cookie']]).toEqual([403, 'Wrong', undefined]);
  });

  it('has a real page that gives strangers no hint, in its words or its workings', async () => {
    expect(await readFile('client/public/door.html', 'utf8')).not.toMatch(/game|fight|build|\bplay|child|kid|grown|server|\.ts\b/i);
  });

  it('thinks nothing of somebody who leaves halfway through a knock', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const req = request({ host: '127.0.0.1', port, path: '/door', method: 'POST', headers: { 'content-length': '50' } });
    req.on('error', () => {});
    const arrived = once(http, 'request');
    req.write('wobb');
    const [received] = (await arrived) as [IncomingMessage];
    const gone = new Promise((resolve) => received.once('close', resolve));
    req.destroy();
    await gone;
    // A rejection that nobody caught would fail this test too.
    expect((await knock(PASSCODE)).status).toBe(200);
    expect(errors).not.toHaveBeenCalled();
  });

  it('only listens to a knock, not to a passcode in an address', async () => {
    expect((await ask(`/door?${PASSCODE.replaceAll(' ', '+')}`)).status).toBe(405);
  });

  it('after ten wrong guesses one address has to wait, even with the right one, and others need not', async () => {
    for (let i = 0; i < 10; i++) expect((await knock(`guess ${i}`)).status).toBe(403);
    const refused = await knock(PASSCODE);
    expect([refused.status, refused.headers['retry-after']]).toEqual([429, '900']);
    expect((await knock(PASSCODE, '203.0.113.2')).status).toBe(200);
    now += 15 * MINUTE;
    expect((await knock(PASSCODE)).status).toBe(200);
  });

  it('many guesses at the same moment count one by one', async () => {
    const answers = await Promise.all(Array.from({ length: 40 }, (_, i) => knock(`guess ${i}`)));
    expect(answers.filter(({ status }) => status === 403).length).toBe(10);
  });

  it('after a hundred from everywhere nobody new gets in for a while, and those who are in stay in', async () => {
    const headers = { cookie: cookieFrom(await knock(PASSCODE)) };
    for (let i = 0; i < 100; i++) expect((await knock('guess', `198.51.100.${i}`)).status).toBe(403);
    expect((await knock(PASSCODE, '192.0.2.1')).status).toBe(429);
    expect((await ask('/', { headers })).status).toBe(200);
  });

  describe('a live connection', () => {
    async function dial(headers: Record<string, string>): Promise<number | 'open'> {
      const socket = new WebSocket(`ws://127.0.0.1:${port}${SOCKET_PATH}`, { headers });
      socket.on('error', () => {});
      const refused = once(socket, 'unexpected-response').then(([, res]) => (res as { statusCode: number }).statusCode);
      const result = await Promise.race([once(socket, 'open').then(() => 'open' as const), refused]);
      socket.terminate();
      return result;
    }

    it('is for devices that have given the passcode', async () => {
      expect(await dial({})).toBe(401);
      expect(await dial({ cookie: '__Host-door=9999999999.nonsense' })).toBe(401);
      expect(await dial({ cookie: cookieFrom(await knock(PASSCODE)) })).toBe('open');
    });

    it('is refused to a page from another site, cookie or not', async () => {
      const cookie = cookieFrom(await knock(PASSCODE));
      expect(await dial({ cookie, origin: 'https://evil.example' })).toBe(401);
    });

    it('lets nobody fill the log: strangers write nothing in it, and the rest not much', async () => {
      const origin = `https://${'evil.'.repeat(1000)}example`;
      expect(await dial({ origin })).toBe(401);
      expect(console.warn).not.toHaveBeenCalled();
      await dial({ origin, cookie: cookieFrom(await knock(PASSCODE)) });
      expect(String(vi.mocked(console.warn).mock.calls[0]![0]).length).toBeLessThan(300);
    });
  });
});

describe('a page that is refused its connection', () => {
  afterEach(() => vi.unstubAllGlobals());
  const asked = async (answer: () => Promise<{ status: number }>) => {
    vi.stubGlobal('location', { pathname: '/' });
    vi.stubGlobal('fetch', vi.fn(answer));
    const reload = vi.fn();
    await backToTheDoor(reload);
    return reload.mock.calls.length;
  };

  it('goes back to the door if that is why, and stays put if the server is only away', async () => {
    expect(await asked(() => Promise.resolve({ status: 401 }))).toBe(1);
    expect(await asked(() => Promise.resolve({ status: 200 }))).toBe(0);
    expect(await asked(() => Promise.reject(new Error('no internet')))).toBe(0);
  });
});
