/** A build changed while the Wi-Fi is off, and what happens when it comes back. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Connection } from '../../client/src/net/connection.ts';
import { ProfileClient } from '../../client/src/net/profileClient.ts';
import { RoomClient } from '../../client/src/net/roomClient.ts';
import type { Build } from '../../shared/build.ts';
import { defaultProfile } from '../../shared/profile.ts';
import { FakeSocket } from '../support/fakeSocket.ts';

const saved = defaultProfile('p1');
const mine: Build = { parts: { middle: 'cabin', rearAxle: 'wheel', frontAxle: 'wheel', nose: 'drill' }, springs: {} };
const theirs: Build = { parts: { middle: 'cabin', rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} };
const buildsSent = () => FakeSocket.newest.sent.filter((m) => m.t === 'build').map((m) => m.build);

let connection: Connection;
let room: RoomClient;
let player: ProfileClient;

/** Safari notices the Wi-Fi is back: a new socket, and the server answers hello with what it has saved. */
function reconnect(build: Build = saved.build): void {
  vi.advanceTimersByTime(500);
  FakeSocket.newest.open();
  FakeSocket.newest.says({ t: 'profile', profile: { ...saved, build } });
}

beforeEach(() => {
  vi.useFakeTimers();
  const store = new Map<string, string>();
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) });
  connection = new Connection('ws://test');
  room = new RoomClient(connection);
  connection.start();
  FakeSocket.newest.open();
  player = new ProfileClient(connection, 'p1');
  FakeSocket.newest.says({ t: 'profile', profile: saved });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a build', () => {
  it('is sent once, a moment after the last change', () => {
    player.saveBuild(theirs);
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    expect(buildsSent()).toEqual([mine]);
  });

  it('changed while the connection is down is kept, and sent when it comes back', () => {
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    reconnect();
    expect(player.profile.build).toEqual(mine);
    expect(buildsSent()).toEqual([mine]);
  });

  it('goes after rejoining the room, or the other player would not hear of it', () => {
    const me = { profile: 'p1', name: 'A', colour: '#fff', build: saved.build, connected: true, ready: false, place: 'garage', level: null, finishedLevels: [] } as const;
    FakeSocket.newest.says({ t: 'room', you: 'p1', now: 0, room: { code: 'KQXF', host: 'p1', members: [{ ...me, finishedLevels: [] }], smashedRocks: [], pick: null, runners: {} } });
    expect(room.code).toBe('KQXF');
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    reconnect();
    const order = FakeSocket.newest.sent.map((m) => m.t);
    expect(order.lastIndexOf('build')).toBeGreaterThan(order.indexOf('join'));
    expect(order).toContain('join');
  });

  it('changed on another device still arrives when nothing here is waiting', () => {
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    FakeSocket.newest.drop();
    reconnect(theirs);
    expect(player.profile.build).toEqual(theirs);
    expect(buildsSent()).toEqual([]);
  });

  it('is kept only once: later news from the server wins again', () => {
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    reconnect();
    FakeSocket.newest.says({ t: 'profile', profile: { ...saved, build: theirs } });
    expect(player.profile.build).toEqual(theirs);
  });

  it('never ends up on the other player, if you switch while the connection is down', () => {
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    player.dispose();
    new ProfileClient(connection, 'p2');
    vi.advanceTimersByTime(500);
    FakeSocket.newest.open();
    expect(buildsSent()).toEqual([]);
  });
});
