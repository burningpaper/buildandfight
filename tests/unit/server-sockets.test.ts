/** The live connections, over a real network: who gets in, and who is taken to have gone. */
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket, type ClientOptions } from 'ws';
import { GameServer } from '../../server/gameServer.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { Rooms } from '../../server/rooms.ts';
import { isSameHost, openSockets } from '../../server/sockets.ts';
import { SOCKET_PATH } from '../../shared/config.ts';
import type { ClientMessage, ServerMessage } from '../../shared/protocol.ts';
import { tempDir } from '../support/fakeServer.ts';

describe('which pages may connect', () => {
  it.each([
    ['http://192.168.1.20:8080', '192.168.1.20:8080'],
    ['http://jarreds-mac.local:8080', 'jarreds-mac.local:8080'],
    ['http://jarreds-mac.local:8080', 'Jarreds-Mac.local:8080'],
    ['http://localhost:8080', 'localhost:8080'],
    ['http://localhost', 'localhost'],
    ['http://192.168.1.20:8123', '192.168.1.20:8123'],
    ['http://[fe80::1]:8080', '[fe80::1]:8080'],
    // Vite serves the page on its own port in development, and passes messages on.
    ['http://192.168.1.20:5173', '192.168.1.20:8080'],
    [undefined, 'localhost:8080'],
  ])('a page from %s may talk to %s', (origin, host) => {
    expect(isSameHost(origin, host)).toBe(true);
  });

  it.each([
    ['http://evil.example', '192.168.1.20:8080'],
    ['http://192.168.1.21:8080', '192.168.1.20:8080'],
    ['http://jarreds-mac.local.evil.example', 'jarreds-mac.local:8080'],
    ['null', 'localhost:8080'],
    ['http://localhost:8080', undefined],
  ])('a page from %s may not talk to %s', (origin, host) => {
    expect(isSameHost(origin, host)).toBe(false);
  });
});

describe('connections', () => {
  const PING_MS = 40;
  let http: Server;
  let sockets: ReturnType<typeof openSockets>;
  let rooms: Rooms;
  const opened: WebSocket[] = [];

  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const profiles = new ProfileStore(await tempDir());
    await profiles.prepare();
    const game = new GameServer(profiles);
    rooms = new Rooms({ loadProfile: (id) => profiles.load(id) });
    game.rooms = rooms;
    http = createServer();
    sockets = openSockets(http, game, PING_MS);
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  });
  afterEach(async () => {
    for (const socket of opened.splice(0)) socket.terminate();
    sockets.close();
    await new Promise((resolve) => http.close(resolve));
    vi.restoreAllMocks();
  });

  function dial(options: ClientOptions = {}): WebSocket {
    const { port } = http.address() as AddressInfo;
    const socket = new WebSocket(`ws://127.0.0.1:${port}${SOCKET_PATH}`, options);
    opened.push(socket);
    return socket;
  }

  async function connect(options: ClientOptions = {}) {
    const socket = dial(options);
    const inbox: ServerMessage[] = [];
    socket.on('message', (data) => inbox.push(JSON.parse(String(data)) as ServerMessage));
    await once(socket, 'open');
    const say = (...messages: ClientMessage[]) => messages.forEach((m) => socket.send(JSON.stringify(m)));
    const room = () => inbox.flatMap((m) => (m.t === 'room' ? [m.room] : [])).at(-1);
    return { socket, inbox, say, room };
  }

  it('turns away a page from another website, and says why', async () => {
    const [error] = (await once(dial({ origin: 'http://evil.example' }), 'error')) as [Error];
    expect(error.message).toContain('401');
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('http://evil.example'));
    await connect({ origin: 'http://127.0.0.1:5173' });
  });

  it('hangs up on a message far bigger than any real one', async () => {
    const { socket } = await connect();
    socket.send('x'.repeat(300 * 1024));
    const [code] = (await once(socket, 'close')) as [number];
    expect(code).toBe(1009);
    await connect();
  });

  it('keeps a quiet device that still answers', async () => {
    const { socket } = await connect();
    await new Promise((resolve) => setTimeout(resolve, PING_MS * 8));
    expect(socket.readyState).toBe(WebSocket.OPEN);
  });

  it('drops one that stops answering, tells the friend, and loses nothing when it comes back', async () => {
    const friend = await connect();
    friend.say({ t: 'hello', profile: 'p2', device: 'two' }, { t: 'createRoom' });
    await vi.waitFor(() => expect(friend.room()).toBeDefined());
    const code = friend.room()!.code;

    const asleep = await connect({ autoPong: false });
    asleep.say(
      { t: 'hello', profile: 'p1', device: 'one' },
      { t: 'join', code },
      { t: 'openChest', chestId: 'hilltop' },
      { t: 'rockSmashed', rockId: 'cave-rocks' },
      { t: 'ready', ready: false, place: 'level', level: 'green-hills' },
    );
    await once(asleep.socket, 'close');
    await vi.waitFor(() => expect(friend.room()!.members.find((m) => m.profile === 'p1')).toMatchObject({ connected: false, place: 'level' }));

    const back = await connect();
    back.say({ t: 'hello', profile: 'p1', device: 'one' }, { t: 'join', code });
    await vi.waitFor(() => expect(friend.room()!.members.find((m) => m.profile === 'p1')).toMatchObject({ connected: true }));
    expect(back.room()).toMatchObject({ code, smashedRocks: ['cave-rocks'] });
    expect(back.room()!.members.find((m) => m.profile === 'p1')).toMatchObject({ place: 'level', level: 'green-hills' });
    expect(back.inbox.find((m) => m.t === 'profile')).toMatchObject({ profile: { openedChests: ['hilltop'] } });
    expect(rooms.roomCount()).toBe(1);
  });
});
