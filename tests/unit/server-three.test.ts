/** Three players in one room (Stage 98): who hears what, who runs the robots, and whose save is whose. */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { CACHES } from '../../shared/level/caches.ts';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QUIET_RUNNER_MS } from '../../server/robotLedger.ts';
import { DROP_GRACE_MS, Rooms } from '../../server/rooms.ts';
import type { LevelId } from '../../shared/level/levels.ts';
import { levelData } from '../../shared/level/registry.ts';
import { FIRST_PLAYERS, defaultProfile, isProfileId, type ProfileId } from '../../shared/profile.ts';
import type { MoveState, ServerMessage } from '../../shared/protocol.ts';
import type { RobotCopy, RobotHit, RobotsUpdate } from '../../shared/robotMessages.ts';
import { fakeTimers, makeServer, tempDir, type FakeDevice } from '../support/fakeServer.ts';

const HILLS: LevelId = 'green-hills';
const DUNES: LevelId = 'dusty-dunes';
const [FIRST, SECOND] = levelData(HILLS).robots.map((r) => r.id) as [string, string];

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
  level: HILLS,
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

const robot = (id: string, health: number): RobotCopy => ({
  id,
  x: 10,
  y: 0,
  lift: 0,
  health,
  maxHealth: 20,
  target: null,
  state: health > 0 ? 'awake' : 'destroyed',
  facing: 1,
  timer: 0,
  cooldown: 0,
  recoil: 0,
  open: 0,
  touchRearm: 0,
  fromX: 0,
  toX: 0,
  shots: 0,
  leapHeight: 0,
  leapHit: false,
  hopping: false,
  leaping: false,
  holding: false,
  wiggles: 0,
  lastSteer: 0,
  heldDamage: 0,
  gripped: 0, trick: null, trickTime: 0, trickWay: 1, trickRest: 0,
});
const robotsNow = (...robots: RobotCopy[]): RobotsUpdate => ({ level: HILLS, robots, pickups: [], sentAt: 1 });
const HIT: RobotHit = { level: HILLS, id: FIRST, damage: 5, shell: null };

const enter = (d: FakeDevice, level: LevelId = HILLS) => d.say({ t: 'ready', ready: false, place: 'level', level });
const all = <T extends ServerMessage['t']>(d: FakeDevice, type: T) =>
  d.inbox.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === type);
const roomSeenBy = (d: FakeDevice) => d.last('room')!.room;
const namesIn = (d: FakeDevice) => roomSeenBy(d).members.map((m) => m.profile);

async function roomOfThree() {
  const made = await makeServer();
  const timers = fakeTimers();
  const rooms = new Rooms({ loadProfile: (id) => made.server['profiles'].load(id), schedule: timers.schedule, now: timers.now });
  made.server.rooms = rooms;
  const player = async (id: ProfileId, device = `${id}-ipad`): Promise<FakeDevice> => {
    const d = made.device();
    await d.say({ t: 'hello', profile: id, device });
    return d;
  };
  const one = await player('p1');
  await one.say({ t: 'createRoom' });
  const { code } = roomSeenBy(one);
  const [two, three] = [await player('p2'), await player('p3')];
  for (const d of [two, three]) await d.say({ t: 'join', code });
  return { ...made, rooms, timers, player, one, two, three, everyone: [one, two, three], code };
}

/** All three in Green Hills, with p1 running the robots, and nothing heard yet. */
async function allInHills() {
  const s = await roomOfThree();
  for (const d of s.everyone) await enter(d);
  for (const d of s.everyone) d.inbox.length = 0;
  return s;
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('a room of three', () => {
  it('shows everyone all three', async () => {
    const { everyone } = await roomOfThree();
    for (const d of everyone) expect(namesIn(d)).toEqual(['p1', 'p2', 'p3']);
  });

  it('still refuses the same player twice', async () => {
    const { player } = await roomOfThree();
    const again = await player('p3', 'a-phone');
    expect(again.last('cantPlay')).toMatchObject({ profile: 'p3', reason: 'busy' });
    expect(again.last('profile')).toBeUndefined();
  });

  it('sends moves to both of the others, saying whose they are', async () => {
    const { one, two, three } = await roomOfThree();
    await three.say({ t: 'move', state: MOVE });
    for (const d of [one, two]) expect(d.last('move')).toEqual({ t: 'move', from: 'p3', state: MOVE });
    expect(three.last('move')).toBeUndefined();
  });

  it('tells both of the others who found something', async () => {
    const { one, two, three } = await roomOfThree();
    await three.say({ t: 'openChest', chestId: 'hilltop' });
    for (const d of [one, two]) expect(d.last('foundSomething')).toEqual({ t: 'foundSomething', by: 'p3', name: 'Player 3' });
    expect(three.last('foundSomething')).toBeUndefined();
  });

  it('says a friend built a weapon, but not which', async () => {
    const { one, two, three } = await roomOfThree();
    for (const { id } of CACHES) await three.say({ t: 'openCache', cacheId: id });
    await three.say({ t: 'buildWeapon', weapon: 'laser' });
    for (const d of [one, two]) expect(d.last('foundSomething')).toEqual({ t: 'foundSomething', by: 'p3', name: 'Player 3', built: true });
  });

  it('opens a level for all of them once any one has opened it', async () => {
    const { one, three, everyone } = await roomOfThree();
    await one.say({ t: 'pickLevel', level: DUNES });
    expect(roomSeenBy(one).pick).toBeNull();
    await three.say({ t: 'finishLevel', level: HILLS });
    await one.say({ t: 'pickLevel', level: DUNES });
    for (const d of everyone) expect(roomSeenBy(d).pick).toEqual({ level: DUNES, by: 'p1', n: 1 });
  });

  it('tells all three when lives run out, wherever they are', async () => {
    const { one, two, everyone } = await roomOfThree();
    await enter(one);
    await enter(two, DUNES);
    await one.say({ t: 'restartLevel', level: HILLS, livesGone: true });
    for (const d of everyone) expect(d.last('restartLevel')).toMatchObject({ level: HILLS, by: 'p1', livesGone: true });
  });
});

describe('dropping out of a room of three', () => {
  it('leaves the other two playing, with one of them the host', async () => {
    const { one, two, three, server } = await roomOfThree();
    await server.disconnect(one.session);
    for (const d of [two, three]) {
      expect(roomSeenBy(d).host).toBe('p2');
      expect(roomSeenBy(d).members.map((m) => m.connected)).toEqual([false, true, true]);
    }
    await two.say({ t: 'leaveRoom' });
    expect(roomSeenBy(three).host).toBe('p3');
  });

  it('lets them back within the minute, even if a second one has dropped out since', async () => {
    const { two, three, server, timers, player, code } = await roomOfThree();
    await server.disconnect(three.session);
    timers.advance(DROP_GRACE_MS / 2);
    await server.disconnect(two.session);
    const back = await player('p3');
    await back.say({ t: 'join', code });
    expect(roomSeenBy(back).members.map((m) => m.connected)).toEqual([true, false, true]);
    timers.advance(DROP_GRACE_MS);
    expect(namesIn(back)).toEqual(['p1', 'p3']);
  });

  it('closes the room only when the last of them has gone', async () => {
    const { everyone, rooms } = await roomOfThree();
    for (const [i, d] of everyone.entries()) {
      expect(rooms.roomCount(), `${i} gone`).toBe(1);
      await d.say({ t: 'leaveRoom' });
    }
    expect(rooms.roomCount()).toBe(0);
  });
});

describe('one device runs the robots for three', () => {
  it('and both of the others hear about them', async () => {
    const { one, two, three } = await allInHills();
    await one.say({ t: 'robots', update: robotsNow(robot(FIRST, 12)) });
    for (const d of [two, three]) expect(d.last('robots')).toMatchObject({ full: false, update: { robots: [{ id: FIRST, health: 12 }] } });
    expect(one.last('robots')).toBeUndefined();
  });

  it("and gets both of the others' hits, which nobody else does", async () => {
    const { one, two, three } = await allInHills();
    await two.say({ t: 'hitRobot', hit: HIT });
    await three.say({ t: 'hitRobot', hit: HIT });
    expect(all(one, 'hitRobot').map((m) => m.from)).toEqual(['p2', 'p3']);
    for (const d of [two, three]) expect(all(d, 'hitRobot')).toHaveLength(0);
  });

  it('hands over when it goes, and again when the next one goes', async () => {
    const { one, two, three, server } = await allInHills();
    await one.say({ t: 'robots', update: robotsNow(robot(FIRST, 0), robot(SECOND, 7)) });
    await server.disconnect(one.session);
    expect(roomSeenBy(three).runners).toEqual({ [HILLS]: 'p2' });
    expect(two.last('robots')).toMatchObject({ full: true, update: { robots: [{ id: FIRST, state: 'destroyed' }, { id: SECOND, health: 7 }] } });
    await two.say({ t: 'robots', update: robotsNow(robot(SECOND, 3)) });
    await two.say({ t: 'leaveRoom' });
    expect(roomSeenBy(three).runners).toEqual({ [HILLS]: 'p3' });
    expect(three.last('robots')).toMatchObject({ full: true, update: { robots: [{ id: FIRST, state: 'destroyed' }, { id: SECOND, health: 3 }] } });
  });

  it('goes, when it falls silent, to whoever is still driving, not to another silent one', async () => {
    const { three, timers } = await allInHills();
    timers.advance(QUIET_RUNNER_MS - 100);
    await three.say({ t: 'move', state: MOVE });
    timers.advance(200);
    expect(roomSeenBy(three).runners).toEqual({ [HILLS]: 'p3' });
    expect(warn).toHaveBeenCalled();
  });

  it('for each level, when they are spread about', async () => {
    const { one, two, three } = await roomOfThree();
    await enter(two);
    await enter(three, DUNES);
    await enter(one);
    expect(roomSeenBy(one).runners).toEqual({ [HILLS]: 'p2', [DUNES]: 'p3' });
    for (const d of [one, two, three]) d.inbox.length = 0;
    await two.say({ t: 'robots', update: robotsNow(robot(FIRST, 0)) });
    expect(all(one, 'robots')).toHaveLength(1);
    expect(all(three, 'robots')).toHaveLength(0);
    // The third comes over: their old level is nobody's, and they hear how things stand here.
    await enter(three);
    expect(roomSeenBy(one).runners).toEqual({ [HILLS]: 'p2' });
    expect(all(three, 'robots')).toMatchObject([{ full: true, update: { robots: [{ id: FIRST, state: 'destroyed' }] } }]);
  });
});

describe('the third save', () => {
  it('is one of the three a new game starts with', () => {
    expect(FIRST_PLAYERS).toEqual(['p1', 'p2', 'p3']);
    expect(FIRST_PLAYERS.every(isProfileId)).toBe(true);
  });

  it('is a new game beside two old saves, which are left as they were', async () => {
    const dir = await tempDir();
    const saves = { p1: { ...defaultProfile('p1'), name: 'Sam', foundParts: ['drill'] }, p2: { ...defaultProfile('p2'), name: 'Alex' } };
    for (const [id, save] of Object.entries(saves)) await writeFile(path.join(dir, `${id}.json`), JSON.stringify(save));
    const { device } = await makeServer(dir);
    const ipad = device();
    await ipad.say({ t: 'listPlayers' });
    expect(ipad.last('players')?.players.map((p) => p.name)).toEqual(['Sam', 'Alex', 'Player 3']);
    await ipad.say({ t: 'hello', profile: 'p3', device: 'ipad' });
    await ipad.say({ t: 'openChest', chestId: 'hilltop' });
    expect((await readdir(dir)).filter((f) => f.endsWith('.json')).sort()).toEqual(['p1.json', 'p2.json', 'p3.json']);
    for (const [id, save] of Object.entries(saves)) expect(await readFile(path.join(dir, `${id}.json`), 'utf8')).toBe(JSON.stringify(save));
  });
});
