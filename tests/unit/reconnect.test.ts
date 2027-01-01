/** Coming back after a sleep or a Wi-Fi drop: a live connection, and nothing said to the server before it can count. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Connection } from '../../client/src/net/connection.ts';
import { ProfileClient } from '../../client/src/net/profileClient.ts';
import { RoomClient } from '../../client/src/net/roomClient.ts';
import { defaultProfile } from '../../shared/profile.ts';
import type { RoomState } from '../../shared/protocol.ts';
import { FakeSocket } from '../support/fakeSocket.ts';

const me = defaultProfile('p1');
const ROOM: RoomState = {
  code: 'KQXF',
  host: 'p1',
  members: [{ profile: 'p1', name: me.name, colour: me.colour, build: me.build, connected: true, difficulty: 'hard', ready: false, place: 'garage', level: null, finishedLevels: [] }],
  smashedRocks: [],
  pick: null,
  runners: {}, difficulties: {},
};
const newest = () => FakeSocket.newest;
const sent = () => newest().sent.map((m) => m.t);
const greeted = () => newest().says({ t: 'profile', profile: me });
const inRoom = () => newest().says({ t: 'room', room: ROOM, you: 'p1', now: 0 });

let connection: Connection;
let room: RoomClient;
let player: ProfileClient;

/** The Wi-Fi goes; `reopen` brings it back, as far as the server's first word. */
const drop = () => newest().drop();
function reopen(): void {
  vi.advanceTimersByTime(500);
  newest().open();
}

function sleep(seconds: number): void {
  connection.hidden();
  vi.advanceTimersByTime(seconds * 1000);
  connection.wake();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  connection = new Connection('ws://test');
  room = new RoomClient(connection);
  connection.start();
  newest().open();
  player = new ProfileClient(connection, 'p1');
  greeted();
  inRoom();
  room.setReady(false, 'level', 'green-hills');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a connection that died without a word', () => {
  const connections = () => FakeSocket.made;

  it('is given up when the server never answers, and the next one asks again', () => {
    const old = newest();
    connection.send({ t: 'listPlayers' });
    vi.advanceTimersByTime(7900);
    expect(newest()).toBe(old);
    vi.advanceTimersByTime(200);
    expect(newest()).not.toBe(old);
    newest().open();
    expect(sent()).toContain('hello');
    // That one is silent too: on to the next, for as long as it takes.
    const second = newest();
    vi.advanceTimersByTime(8100);
    expect(newest()).not.toBe(second);
  });

  it('is believed in as soon as anything is heard, and when nothing was asked', () => {
    const before = connections();
    connection.send({ t: 'listPlayers' });
    vi.advanceTimersByTime(5000);
    newest().says({ t: 'players', players: [] });
    vi.advanceTimersByTime(60_000);
    expect(connections()).toBe(before);
  });

  it('that closes while we wait is replaced once, and not twice', () => {
    connection.send({ t: 'listPlayers' });
    drop();
    const before = connections();
    reopen();
    greeted();
    vi.advanceTimersByTime(20_000);
    expect(connections()).toBe(before + 1);
  });
});

describe('waking up', () => {
  it('after a long sleep connects afresh at once, and goes back to the room', () => {
    const old = newest();
    sleep(25);
    expect(newest()).not.toBe(old);
    newest().open();
    greeted();
    expect(sent()).toEqual(['hello', 'join']);
  });

  it('after a short one keeps the connection', () => {
    const old = newest();
    sleep(5);
    expect(newest()).toBe(old);
  });

  it('ignores the old connection from then on', () => {
    const old = newest();
    sleep(25);
    const fresh = newest();
    fresh.open();
    greeted();
    old.says({ t: 'roomGone', reason: 'left' });
    old.drop();
    vi.advanceTimersByTime(10_000);
    expect(newest()).toBe(fresh);
    expect(connection.status).toBe('open');
    expect(room.code).toBe('KQXF');
  });

  it('closes the old one only once back in the room, so the friend never sees us leave', () => {
    const old = newest();
    sleep(25);
    newest().open();
    greeted();
    expect(old.closed).toBe(false);
    inRoom();
    expect(old.closed).toBe(true);
  });

  it('counts each sleep by itself', () => {
    const old = newest();
    sleep(15);
    vi.advanceTimersByTime(60_000);
    sleep(15);
    expect(newest()).toBe(old);
  });
});

it('tries again within two seconds, however long the connection has been gone', () => {
  for (let tries = 0; tries < 10; tries++) {
    const last = newest();
    last.drop();
    vi.advanceTimersByTime(2000);
    expect(newest()).not.toBe(last);
  }
});

describe('after a drop, in a room', () => {
  it('what the room should hear waits until we are back in it', () => {
    drop();
    room.smashRock('rock-1');
    player.openChest('chest-1');
    player.finishLevel('green-hills');
    reopen();
    room.smashRock('rock-2');
    greeted();
    expect(sent()).toEqual(['hello', 'join']);
    inRoom();
    expect(sent().slice(2).sort()).toEqual(['finishLevel', 'openChest', 'ready', 'rockSmashed', 'rockSmashed']);
  });

  it('a room that has gone is not told, but chests and wins are still saved', () => {
    drop();
    room.smashRock('rock-1');
    player.openChest('chest-1');
    player.finishLevel('green-hills');
    reopen();
    greeted();
    newest().says({ t: 'roomGone', reason: 'notFound' });
    expect(sent()).toEqual(['hello', 'join', 'openChest', 'finishLevel']);
  });

  it('starting the level again or picking one is never sent late', () => {
    drop();
    expect(room.restartLevel('green-hills', true)).toBe(false);
    room.pickLevel('green-hills');
    reopen();
    // Connected, but not yet in the room: the caller must know nobody heard.
    expect(room.restartLevel('green-hills')).toBe(false);
    greeted();
    inRoom();
    expect(sent()).toEqual(['hello', 'join', 'ready']);
    expect(room.restartLevel('green-hills')).toBe(true);
  });

  it('the room hears where we are now, even if that is the garage', () => {
    drop();
    room.setReady(false, 'garage');
    reopen();
    greeted();
    inRoom();
    expect(newest().sent.at(-1)).toEqual({ t: 'ready', ready: false, place: 'garage', level: null });
  });

  it('a build changed just as we reconnect goes after the join', () => {
    drop();
    vi.advanceTimersByTime(300);
    player.saveBuild(me.build);
    reopen();
    vi.advanceTimersByTime(300);
    expect(sent()).toEqual(['hello']);
    greeted();
    expect(sent()).toEqual(['hello', 'join', 'build']);
  });

  it('leaving the game while cut off forgets what its room was to hear', () => {
    drop();
    room.smashRock('rock-1');
    room.leave();
    room.create();
    reopen();
    greeted();
    inRoom();
    expect(sent()).toEqual(['hello', 'leaveRoom', 'createRoom']);
  });

  it('a second drop before getting back in still ends up in the room', () => {
    drop();
    room.smashRock('rock-1');
    reopen();
    greeted();
    drop();
    reopen();
    greeted();
    inRoom();
    expect(sent()).toEqual(['hello', 'join', 'rockSmashed', 'ready']);
  });
});

it('alone, what was waiting goes as soon as the connection opens', () => {
  room.leave();
  drop();
  player.openChest('chest-1');
  reopen();
  expect(sent()).toEqual(['hello', 'openChest']);
});
