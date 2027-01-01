import { describe, expect, it, vi } from 'vitest';
import { DROP_GRACE_MS, Rooms } from '../../server/rooms.ts';
import type { ProfileId } from '../../shared/profile.ts';
import type { MoveState } from '../../shared/protocol.ts';
import { ROOM_CODE_ALPHABET, joinUrl, newRoomCode, normaliseRoomCode } from '../../shared/roomCode.ts';
import { fakeTimers, makeServer, type FakeDevice } from '../support/fakeServer.ts';

async function setup() {
  const made = await makeServer();
  const timers = fakeTimers();
  const rooms = new Rooms({ loadProfile: (id) => made.server['profiles'].load(id), schedule: timers.schedule, now: timers.now });
  made.server.rooms = rooms;
  const player = async (id: ProfileId, device = `${id}-ipad`): Promise<FakeDevice> => {
    const d = made.device();
    await d.say({ t: 'hello', profile: id, device });
    return d;
  };
  return { ...made, rooms, timers, player };
}

const MOVE: MoveState = {
  x: 4,
  y: 1,
  angle: 0,
  vx: 2,
  vy: 0,
  boostCharge: 1,
  boosting: false,
  grounded: true,
  wheels: [],
  place: 'level',
  level: 'green-hills',
  firing: false,
  health: 100,
  wrecked: false,
  steer: 0,
  height: 0,
  drillBox: null,
  respawns: 0,
  aims: [],
  shots: [],
  sentAt: 1,
};

async function roomOfTwo() {
  const s = await setup();
  const one = await s.player('p1');
  await one.say({ t: 'createRoom' });
  const code = one.last('room')!.room.code;
  const two = await s.player('p2');
  await two.say({ t: 'join', code });
  return { ...s, one, two, code };
}

describe('room codes', () => {
  it('are four letters with no lookalikes', () => {
    const code = newRoomCode(new Set());
    expect(code).toMatch(/^[A-Z]{4}$/);
    for (const letter of 'IL0OSBZ1') expect(ROOM_CODE_ALPHABET).not.toContain(letter);
  });

  it('never repeat a code in use', () => {
    const always = () => 0;
    expect(() => newRoomCode(new Set(['AAAA']), always)).toThrow();
    let n = 0;
    const firstThenOther = () => (n++ < 4 ? 0 : 0.5);
    expect(newRoomCode(new Set(['AAAA']), firstThenOther)).not.toBe('AAAA');
  });

  it('accept what a child types, within reason', () => {
    expect(normaliseRoomCode(' kqxf ')).toBe('KQXF');
    expect(normaliseRoomCode('KQ-XF')).toBe('KQXF');
    expect(normaliseRoomCode('KQX')).toBeNull();
    expect(normaliseRoomCode('KOXF')).toBeNull();
    expect(joinUrl('http://192.168.1.4:8080', 'KQXF')).toBe('http://192.168.1.4:8080/?join=KQXF');
  });
});

describe('rooms', () => {
  it('makes a room with the creator as host', async () => {
    const s = await setup();
    const one = await s.player('p1');
    await one.say({ t: 'createRoom' });
    const msg = one.last('room')!;
    expect(msg.you).toBe('p1');
    expect(msg.room.host).toBe('p1');
    expect(msg.room.members.map((m) => m.profile)).toEqual(['p1']);
    expect(msg.room.members[0]).toMatchObject({ ready: false, connected: true, place: 'garage' });
  });

  it('lets the other player join by code, typed in lower case', async () => {
    const s = await setup();
    const one = await s.player('p1');
    await one.say({ t: 'createRoom' });
    const two = await s.player('p2');
    await two.say({ t: 'join', code: one.last('room')!.room.code.toLowerCase() });
    expect(two.last('room')!.room.members.map((m) => m.profile)).toEqual(['p1', 'p2']);
    expect(one.last('room')!.room.members).toHaveLength(2);
    expect(two.last('room')!.you).toBe('p2');
  });

  it('says so when the code is wrong', async () => {
    const s = await setup();
    const two = await s.player('p2');
    await two.say({ t: 'join', code: 'QQQQ' });
    expect(two.last('roomGone')).toEqual({ t: 'roomGone', reason: 'notFound' });
  });

  it('stops looking after thirty wrong codes from one player, until ten minutes have gone by', async () => {
    const { code, player, timers } = await roomOfTwo();
    const three = await player('p3');
    for (let i = 0; i < 30; i++) await three.say({ t: 'join', code: 'QQQQ' });
    await three.say({ t: 'join', code });
    expect(three.last('room')).toBeUndefined();
    timers.advance(10 * 60_000);
    await three.say({ t: 'join', code });
    expect(three.last('room')!.room.members).toHaveLength(3);
  });

  it('refuses the same player twice on two devices', async () => {
    const { code, player } = await roomOfTwo();
    const another = await player('p1', 'p1-phone');
    await another.say({ t: 'join', code });
    expect(another.last('cantPlay')).toMatchObject({ profile: 'p1', reason: 'busy' });
    expect(another.last('room')).toBeUndefined();
  });

  it('needs a player before anything happens', async () => {
    const s = await setup();
    const nobody = s.device();
    await nobody.say({ t: 'createRoom' });
    expect(nobody.last('room')).toBeUndefined();
    expect(s.rooms.roomCount()).toBe(0);
  });

  it('passes the build, ready and place along', async () => {
    const { one, two } = await roomOfTwo();
    await two.say({ t: 'ready', ready: true, place: 'garage', level: null });
    expect(one.last('room')!.room.members[1]).toMatchObject({ profile: 'p2', ready: true });
    await two.say({ t: 'build', build: { parts: { cabinRoof: 'wing', rearAxle: 'wheel' }, springs: {} } });
    // p2 doesn't own the wing yet, so the saved (cleaned) build is what's passed on.
    const passedOn = one.last('room')!.room.members[1]!.build.parts;
    expect(passedOn.cabinRoof).toBeUndefined();
    expect(passedOn.rearAxle).toBe('wheel');
  });

  it('sends moves to the other player only', async () => {
    const { one, two } = await roomOfTwo();
    await one.say({ t: 'move', state: MOVE });
    expect(two.last('move')).toEqual({ t: 'move', from: 'p1', state: MOVE });
    expect(one.last('move')).toBeUndefined();
  });

  it('remembers smashed rocks for anyone joining later', async () => {
    const { one, two, code, player } = await roomOfTwo();
    await one.say({ t: 'rockSmashed', rockId: 'cave-rocks' });
    expect(two.last('rockSmashed')).toEqual({ t: 'rockSmashed', rockId: 'cave-rocks' });
    await two.say({ t: 'goodbye' });
    const back = await player('p2', 'p2-other');
    await back.say({ t: 'join', code });
    expect(back.last('room')!.room.smashedRocks).toEqual(['cave-rocks']);
  });

  it("forgets about a rock it doesn't know", async () => {
    const { one, two, code, player } = await roomOfTwo();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await one.say({ t: 'rockSmashed', rockId: 'no-such-rock' });
    expect(two.last('rockSmashed')).toBeUndefined();
    await two.say({ t: 'leaveRoom' });
    const back = await player('p2');
    await back.say({ t: 'join', code });
    expect(back.last('room')!.room.smashedRocks).toEqual([]);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('tells others who found something, but not what', async () => {
    const { one, two } = await roomOfTwo();
    await one.say({ t: 'openChest', chestId: 'hilltop' });
    expect(two.last('foundSomething')).toEqual({ t: 'foundSomething', by: 'p1', name: 'Player 1' });
    expect(two.last('collection')).toBeUndefined();
  });

  it('leaving on purpose hands the room to the other player', async () => {
    const { one, two } = await roomOfTwo();
    await one.say({ t: 'leaveRoom' });
    expect(one.last('roomGone')).toEqual({ t: 'roomGone', reason: 'left' });
    const left = two.last('room')!.room;
    expect(left.host).toBe('p2');
    expect(left.members.map((m) => m.profile)).toEqual(['p2']);
  });

  it('closes a room when the last player leaves', async () => {
    const { one, two, rooms } = await roomOfTwo();
    await one.say({ t: 'leaveRoom' });
    await two.say({ t: 'leaveRoom' });
    expect(rooms.roomCount()).toBe(0);
  });

  it('switching player on a device leaves the room', async () => {
    const { one, two } = await roomOfTwo();
    await one.say({ t: 'hello', profile: 'p2', device: 'p1-ipad' });
    expect(two.last('room')!.room.members.map((m) => m.profile)).toEqual(['p2']);
  });
});

describe('picking a level together', () => {
  it('tells both players which level was picked, and by whom', async () => {
    const { one, two } = await roomOfTwo();
    await two.say({ t: 'pickLevel', level: 'green-hills' });
    expect(one.last('room')!.room.pick).toEqual({ level: 'green-hills', by: 'p2', n: 1 });
    expect(two.last('room')!.room.pick).toEqual({ level: 'green-hills', by: 'p2', n: 1 });
  });

  it('counts each pick, so picking the same level again still moves everyone', async () => {
    const { one } = await roomOfTwo();
    await one.say({ t: 'pickLevel', level: 'green-hills' });
    await one.say({ t: 'pickLevel', level: 'green-hills' });
    expect(one.last('room')!.room.pick?.n).toBe(2);
  });

  it("ignores a pick of a level that isn't open for either player", async () => {
    const { one } = await roomOfTwo();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await one.say({ t: 'pickLevel', level: 'dino-volcano' });
    expect(one.last('room')!.room.pick).toBeNull();
    warn.mockRestore();
  });

  it("shows each player's finished levels, and updates them when one finishes", async () => {
    const { one, two } = await roomOfTwo();
    expect(one.last('room')!.room.members.map((m) => m.finishedLevels)).toEqual([[], []]);
    await two.say({ t: 'finishLevel', level: 'green-hills' });
    expect(one.last('room')!.room.members[1]).toMatchObject({ profile: 'p2', finishedLevels: ['green-hills'] });
  });
});

describe('dropping out', () => {
  it('keeps a dropped player for a minute and makes the other host', async () => {
    const { one, two, server } = await roomOfTwo();
    await server.disconnect(one.session);
    const room = two.last('room')!.room;
    expect(room.host).toBe('p2');
    expect(room.members[0]).toMatchObject({ profile: 'p1', connected: false, ready: false });
  });

  it('lets them come back within the minute, on a new connection', async () => {
    const { one, two, code, server, timers, player } = await roomOfTwo();
    await server.disconnect(one.session);
    timers.advance(DROP_GRACE_MS - 1000);
    const back = await player('p1');
    await back.say({ t: 'join', code });
    expect(back.last('room')!.room.members[0]).toMatchObject({ profile: 'p1', connected: true });
    timers.advance(5000);
    expect(two.last('room')!.room.members.map((m) => m.connected)).toEqual([true, true]);
  });

  it('lets them back in on a new connection even before the old one has closed', async () => {
    const { code, player, two } = await roomOfTwo();
    const reloaded = await player('p1');
    await reloaded.say({ t: 'join', code });
    expect(reloaded.last('room')!.you).toBe('p1');
    expect(two.last('room')!.room.members).toHaveLength(2);
  });

  it('takes them out after a minute', async () => {
    const { one, two, server, timers } = await roomOfTwo();
    await server.disconnect(one.session);
    timers.advance(DROP_GRACE_MS);
    expect(two.last('room')!.room.members.map((m) => m.profile)).toEqual(['p2']);
  });

  it('closes the room when both drop and nobody comes back', async () => {
    const { one, two, server, timers, rooms } = await roomOfTwo();
    await server.disconnect(one.session);
    await server.disconnect(two.session);
    expect(rooms.roomCount()).toBe(1);
    timers.advance(DROP_GRACE_MS);
    expect(rooms.roomCount()).toBe(0);
  });

  it('a renamed player shows their new name in the room', async () => {
    const { one, two } = await roomOfTwo();
    await one.say({ t: 'rename', profile: 'p1', name: 'Sam' });
    expect(two.last('room')!.room.members[0]!.name).toBe('Sam');
  });
});

/** Messages that arrive together, as they do after the Wi-Fi blinks: nobody waits for an answer in between. */
describe('messages in a hurry', () => {
  it('two quick taps on "New game" leave one room, which closes when they leave', async () => {
    const { player, rooms } = await setup();
    const one = await player('p1');
    await Promise.all([one.say({ t: 'createRoom' }), one.say({ t: 'createRoom' })]);
    expect(rooms.roomCount()).toBe(1);
    await one.say({ t: 'leaveRoom' });
    expect(rooms.roomCount()).toBe(0);
  });

  it('a room made by somebody who has already gone closes after a minute', async () => {
    const { player, rooms, server, timers } = await setup();
    const one = await player('p1');
    await Promise.all([one.say({ t: 'createRoom' }), server.disconnect(one.session)]);
    timers.advance(DROP_GRACE_MS);
    expect(rooms.roomCount()).toBe(0);
  });

  it('coming back after more than a minute, where they are isn’t lost behind the join', async () => {
    const { one, two, code, server, timers, device } = await roomOfTwo();
    await server.disconnect(one.session);
    timers.advance(DROP_GRACE_MS);
    const back = device();
    await Promise.all([
      back.say({ t: 'hello', profile: 'p1', device: 'p1-ipad' }),
      back.say({ t: 'join', code }),
      back.say({ t: 'ready', ready: false, place: 'level', level: 'green-hills' }),
    ]);
    expect(two.last('room')!.room.members.find((m) => m.profile === 'p1')).toMatchObject({ place: 'level', level: 'green-hills' });
  });

  it('a chest opened just before the connection went still counts', async () => {
    const { one, server } = await roomOfTwo();
    await Promise.all([one.say({ t: 'openChest', chestId: 'hilltop' }), server.disconnect(one.session)]);
    expect((await server['profiles'].load('p1')).openedChests).toEqual(['hilltop']);
  });
});
