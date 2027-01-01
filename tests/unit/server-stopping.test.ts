/** Stopping the server: what was asked for is finished first, and nothing is ever left half saved. */
import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { readFile, readdir } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { GameServer } from '../../server/gameServer.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { writeThrough } from '../../server/saveFiles.ts';
import { openSockets } from '../../server/sockets.ts';
import { stopOnSignals } from '../../server/stopping.ts';
import { SOCKET_PATH } from '../../shared/config.ts';
import type { ClientMessage, ServerMessage } from '../../shared/protocol.ts';
import { tempDir } from '../support/fakeServer.ts';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Opens a connection that remembers what it hears. */
async function connect(port: number, options = {}) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}${SOCKET_PATH}`, options);
  const inbox: ServerMessage[] = [];
  socket.on('message', (data) => inbox.push(JSON.parse(String(data)) as ServerMessage));
  socket.on('error', () => {});
  await once(socket, 'open');
  return { socket, inbox, say: (message: ClientMessage) => socket.send(JSON.stringify(message)) };
}

describe('stopping', () => {
  let dir: string;
  let http: Server;
  let port: number;
  let signals: EventEmitter;
  let exits: number[];
  /** How long each write takes. */
  let slow: number;
  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    dir = await tempDir();
    slow = 0;
    exits = [];
    signals = new EventEmitter();
    const profiles = new ProfileStore(dir, { write: (file, text) => wait(slow).then(() => writeThrough(file, text)) });
    await profiles.prepare();
    const game = new GameServer(profiles);
    http = createServer();
    const sockets = openSockets(http, game);
    stopOnSignals({ httpServer: http, sockets, game, profiles }, { signals, exit: (code) => exits.push(code), giveUpAfterMs: 600 });
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    port = (http.address() as AddressInfo).port;
  });
  afterEach(() => vi.restoreAllMocks());

  const exited = () => vi.waitFor(() => expect(exits.length).toBeGreaterThan(0), { timeout: 3000, interval: 5 });
  const saved = async (id: string) => new ProfileStore(dir).load(id);

  it.each(['SIGINT', 'SIGTERM'])('on %s with nobody playing, it stops straight away', async (signal) => {
    const from = performance.now();
    signals.emit(signal);
    await exited();
    expect(exits).toEqual([0]);
    expect(performance.now() - from).toBeLessThan(200);
  });

  it('finishes what was asked for, hangs up, and lets nobody new in', async () => {
    const { socket, say, inbox } = await connect(port);
    const closed = once(socket, 'close');
    say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await vi.waitFor(() => expect(inbox.some((m) => m.t === 'profile')).toBe(true));
    slow = 100;
    say({ t: 'openChest', chestId: 'hilltop' });
    say({ t: 'finishLevel', level: 'green-hills' });
    await wait(30);
    signals.emit('SIGTERM');
    expect((await closed)[0]).toBe(1001);
    await expect(connect(port)).rejects.toThrow();
    expect(exits).toEqual([]);
    await exited();
    expect(exits).toEqual([0]);
    expect(await saved('p1')).toMatchObject({ openedChests: ['hilltop'], finishedLevels: ['green-hills'] });
  });

  it("doesn't wait for a device that never says goodbye", async () => {
    const { socket } = await connect(port);
    socket.pause(); // asleep: it hears nothing and answers nothing
    signals.emit('SIGTERM');
    await exited();
    expect(exits).toEqual([0]);
    socket.terminate();
  });

  it('gives up on a write that never ends, and says so', async () => {
    const { say, inbox } = await connect(port);
    say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await vi.waitFor(() => expect(inbox.some((m) => m.t === 'profile')).toBe(true));
    slow = 2000;
    say({ t: 'openChest', chestId: 'hilltop' });
    await wait(30);
    signals.emit('SIGTERM');
    await exited();
    expect(exits).toEqual([1]);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('stopped before everything was saved'), expect.anything());
    expect((await saved('p1')).openedChests).toEqual([]);
  });

  it('one press heard twice is one press, and a second press stops it at once', async () => {
    const { say, inbox } = await connect(port);
    say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await vi.waitFor(() => expect(inbox.some((m) => m.t === 'profile')).toBe(true));
    slow = 400;
    say({ t: 'openChest', chestId: 'hilltop' });
    await wait(30);
    signals.emit('SIGINT');
    signals.emit('SIGINT');
    expect(exits).toEqual([]);
    await wait(200);
    signals.emit('SIGINT');
    expect(exits).toEqual([1]);
  });
});

describe('the real server, told to stop in the middle of a burst of saves', () => {
  let server: ChildProcess | undefined;
  afterEach(() => server?.kill('SIGKILL'));

  async function freePort(): Promise<number> {
    const probe = createServer();
    await new Promise<void>((resolve) => probe.listen(0, resolve));
    const { port } = probe.address() as AddressInfo;
    await new Promise((resolve) => probe.close(resolve));
    return port;
  }

  it.each(['SIGTERM', 'SIGINT'] as const)('%s: every save is whole, and has everything that was acknowledged', async (signal) => {
    const dir = await tempDir();
    const port = await freePort();
    server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts', '--dev'], { env: { ...process.env, DATA_DIR: dir, PORT: String(port) } });
    const ended = once(server, 'exit');
    let said = '';
    server.stdout!.on('data', (data) => (said += String(data)));
    server.stderr!.on('data', (data) => (said += String(data)));
    await vi.waitFor(() => expect(said).toContain('Game server'), { timeout: 15_000 });

    const device = await connect(port);
    device.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    for (let n = 1; n <= 400; n++) device.say({ t: 'rename', profile: 'p1', name: `Sam ${n}` });
    const acknowledged = () => device.inbox.flatMap((m) => (m.t === 'profile' && m.profile.name.startsWith('Sam ') ? [Number(m.profile.name.slice(4))] : [])).at(-1) ?? 0;
    await vi.waitFor(() => expect(acknowledged()).toBeGreaterThan(5), { interval: 2 });
    expect(acknowledged()).toBeLessThan(400); // or it wasn't the middle
    const before = performance.now();
    server.kill(signal);
    expect((await ended)[0]).toBe(0);
    expect(performance.now() - before).toBeLessThan(4000);

    const files = await readdir(dir);
    expect(files.filter((f) => f.includes('.tmp'))).toEqual([]);
    for (const file of files.filter((f) => f.endsWith('.json'))) expect(JSON.parse(await readFile(path.join(dir, file), 'utf8'))).toHaveProperty('name');
    const { name } = await new ProfileStore(dir).load('p1');
    expect(Number(name.slice(4))).toBeGreaterThanOrEqual(acknowledged());
    expect(said).toContain('Everything is saved');
  });
});
