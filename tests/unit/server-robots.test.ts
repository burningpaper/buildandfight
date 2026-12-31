/** The server's half of sharing robots (Stage 18b): who runs them, and who hears about them. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QUIET_RUNNER_MS } from '../../server/robotLedger.ts';
import { DROP_GRACE_MS, Rooms } from '../../server/rooms.ts';
import type { LevelId } from '../../shared/level/levels.ts';
import { LEVEL_DATA, levelData } from '../../shared/level/registry.ts';
import type { ProfileId } from '../../shared/profile.ts';
import type { MoveState, Place, ServerMessage } from '../../shared/protocol.ts';
import type { RobotCopy, RobotHit, RobotNews, RobotsUpdate } from '../../shared/robotMessages.ts';
import { fakeTimers, makeServer, type FakeDevice } from '../support/fakeServer.ts';

const HILLS: LevelId = 'green-hills';
const DUNES: LevelId = 'dusty-dunes';
const [FIRST, SECOND] = levelData(HILLS).robots.map((r) => r.id) as [string, string];
const ROCK_ELSEWHERE = 'rock-in-another-level';
const [DUNES_ROBOT] = levelData(DUNES).robots.map((r) => r.id) as [string];

const robot = (id: string, changes: Partial<RobotCopy> = {}): RobotCopy => ({
  id,
  x: 10,
  y: 0,
  lift: 0,
  health: 20,
  maxHealth: 20,
  target: null,
  state: 'awake',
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
  ...changes,
});
const destroyed = (id: string) => robot(id, { state: 'destroyed', health: 0 });

const update = (robots: RobotCopy[], changes: Partial<RobotsUpdate> = {}): RobotsUpdate => ({
  level: HILLS,
  robots,
  pickups: [],
  sentAt: 1,
  ...changes,
});

const NEWS: RobotNews = { level: HILLS, events: [{ type: 'robotWoke', id: FIRST }], bullets: [], rockets: [], blows: [] };
const HIT: RobotHit = { level: HILLS, id: FIRST, damage: 5, shell: null };

const moveIn = (level: LevelId, place: Place = 'level'): MoveState => ({
  x: 4,
  y: 1,
  angle: 0,
  vx: 2,
  vy: 0,
  boostCharge: 1,
  boosting: false,
  grounded: true,
  wheels: [],
  place,
  level,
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
});

const goTo = (d: FakeDevice, place: Place, level: LevelId | null = null) => d.say({ t: 'ready', ready: false, place, level });
const enter = (d: FakeDevice, level: LevelId = HILLS) => goTo(d, 'level', level);
const sendRobots = (d: FakeDevice, robots: RobotCopy[], changes?: Partial<RobotsUpdate>) =>
  d.say({ t: 'robots', update: update(robots, changes) });
const all = <T extends ServerMessage['t']>(d: FakeDevice, type: T) =>
  d.inbox.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === type);
const fullCopies = (d: FakeDevice) => all(d, 'robots').filter((m) => m.full);
const runners = (d: FakeDevice) => d.last('room')!.room.runners;

async function roomOfTwo() {
  const made = await makeServer();
  const timers = fakeTimers();
  const rooms = new Rooms({ loadProfile: (id) => made.server['profiles'].load(id), schedule: timers.schedule, now: timers.now });
  made.server.rooms = rooms;
  const player = async (id: ProfileId): Promise<FakeDevice> => {
    const d = made.device();
    await d.say({ t: 'hello', profile: id, device: `${id}-ipad` });
    return d;
  };
  const one = await player('p1');
  await one.say({ t: 'createRoom' });
  const code = one.last('room')!.room.code;
  const two = await player('p2');
  await two.say({ t: 'join', code });
  return { ...made, rooms, timers, player, one, two, code };
}

/** Both in Green Hills, with p1 (the host) running the robots. */
async function bothInHills() {
  const s = await roomOfTwo();
  await enter(s.one);
  await enter(s.two);
  s.one.inbox.length = 0;
  s.two.inbox.length = 0;
  return s;
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('who runs the robots', () => {
  it('nobody, until someone is in a level', async () => {
    const { one, two } = await roomOfTwo();
    expect(runners(one)).toEqual({});
    await goTo(two, 'map');
    expect(runners(one)).toEqual({});
  });

  it('whoever was there first, even when the host arrives', async () => {
    const { one, two } = await roomOfTwo();
    await enter(two);
    expect(runners(one)).toEqual({ [HILLS]: 'p2' });
    await enter(one);
    expect(runners(one)).toEqual({ [HILLS]: 'p2' });
  });

  it('each player in their own level', async () => {
    const { one, two } = await roomOfTwo();
    await enter(one, HILLS);
    await enter(two, DUNES);
    expect(runners(one)).toEqual({ [HILLS]: 'p1', [DUNES]: 'p2' });
    await sendRobots(one, [robot(FIRST)]);
    await sendRobots(two, [robot(DUNES_ROBOT)], { level: DUNES });
    expect(all(one, 'robots')).toEqual([]);
    expect(all(two, 'robots')).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('the other player, when the runner goes to the garage', async () => {
    const { one, two } = await bothInHills();
    await goTo(one, 'garage');
    expect(runners(two)).toEqual({ [HILLS]: 'p2' });
  });

  it('the other player, when a move shows the runner has left, and the room is told', async () => {
    const { one, two } = await bothInHills();
    await one.say({ t: 'move', state: moveIn(HILLS, 'map') });
    expect(runners(two)).toEqual({ [HILLS]: 'p2' });
    expect(runners(one)).toEqual({ [HILLS]: 'p2' });
  });

  it('does not tell the room about every move', async () => {
    const { one, two } = await bothInHills();
    await one.say({ t: 'move', state: moveIn(HILLS) });
    expect(all(two, 'room')).toEqual([]);
  });

  it('the other player, when the runner leaves the room or drops out', async () => {
    const left = await bothInHills();
    await left.one.say({ t: 'leaveRoom' });
    expect(runners(left.two)).toEqual({ [HILLS]: 'p2' });

    const dropped = await bothInHills();
    await dropped.server.disconnect(dropped.one.session);
    expect(runners(dropped.two)).toEqual({ [HILLS]: 'p2' });
  });
});

describe('robots', () => {
  it('go from the runner to the other player in the level', async () => {
    const { one, two } = await bothInHills();
    await sendRobots(one, [robot(FIRST)]);
    expect(all(two, 'robots')).toEqual([{ t: 'robots', update: update([robot(FIRST)]), full: false }]);
    expect(all(one, 'robots')).toEqual([]);
  });

  it('are dropped from anyone else, and only logged once', async () => {
    const { one, two } = await bothInHills();
    for (let i = 0; i < 5; i++) await sendRobots(two, [destroyed(FIRST)]);
    expect(all(one, 'robots')).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    await goTo(one, 'garage');
    expect(fullCopies(two)).toEqual([]);
  });

  it('that are not in the level are dropped, and the rest kept', async () => {
    const { one, two } = await bothInHills();
    await sendRobots(one, [robot('made-up'), robot(FIRST)]);
    expect(two.last('robots')!.update.robots.map((r) => r.id)).toEqual([FIRST]);
  });

  it('are not passed to someone who is not in the level', async () => {
    const { one, two } = await bothInHills();
    await goTo(two, 'garage');
    await sendRobots(one, [robot(FIRST)]);
    await one.say({ t: 'robotEvents', news: NEWS });
    expect(all(two, 'robots')).toEqual([]);
    expect(all(two, 'robotEvents')).toEqual([]);
  });
});

describe('the full copy', () => {
  it('adds up every update for someone who arrives later: a destroyed robot stays destroyed', async () => {
    const { one, two } = await roomOfTwo();
    await enter(one);
    await sendRobots(one, [robot(FIRST), robot(SECOND)], { pickups: [{ id: 'old', x: 1, y: 1 }], sentAt: 1 });
    await sendRobots(one, [destroyed(FIRST)], { pickups: [{ id: 'new', x: 2, y: 2 }], sentAt: 2 });
    await enter(two);
    expect(fullCopies(two)).toEqual([
      {
        t: 'robots',
        full: true,
        update: update([destroyed(FIRST), robot(SECOND)], { pickups: [{ id: 'new', x: 2, y: 2 }], sentAt: 2 }),
      },
    ]);
  });

  it('is sent to someone who drops out and comes back, once', async () => {
    const { one, two, server, player, code } = await bothInHills();
    await sendRobots(one, [destroyed(FIRST)]);
    await server.disconnect(two.session);
    const back = await player('p2');
    await back.say({ t: 'join', code });
    expect(fullCopies(back).map((m) => m.update.robots)).toEqual([[destroyed(FIRST)]]);
    await enter(back);
    expect(fullCopies(back)).toHaveLength(1);
  });

  it('is sent to a runner who reloads before the old connection has closed', async () => {
    const { one, player, code } = await bothInHills();
    await sendRobots(one, [destroyed(FIRST)]);
    const back = await player('p1');
    await back.say({ t: 'join', code });
    expect(fullCopies(back)).toHaveLength(1);
    expect(runners(back)).toEqual({ [HILLS]: 'p1' });
  });

  it('reaches a new runner before the room message that names them, once', async () => {
    const { one, two } = await bothInHills();
    await sendRobots(one, [destroyed(FIRST)]);
    two.inbox.length = 0;
    await goTo(one, 'garage');
    expect(two.inbox.map((m) => m.t)).toEqual(['robots', 'room']);
    expect(two.last('robots')).toMatchObject({ full: true, update: { robots: [destroyed(FIRST)] } });
    expect(runners(two)).toEqual({ [HILLS]: 'p2' });
  });

  it('is forgotten when the last player leaves the level', async () => {
    const { one, two } = await bothInHills();
    await sendRobots(one, [destroyed(FIRST)]);
    await goTo(one, 'garage');
    await goTo(two, 'garage');
    expect(runners(one)).toEqual({});
    one.inbox.length = 0;
    await enter(one);
    expect(all(one, 'robots')).toEqual([]);
  });

  it('is kept for a dropped player until their minute is up', async () => {
    const { one, two, server, timers, player, code } = await bothInHills();
    await sendRobots(one, [destroyed(FIRST)]);
    await goTo(two, 'garage');
    await server.disconnect(one.session);
    expect(runners(two)).toEqual({});
    timers.advance(DROP_GRACE_MS - 1);
    const back = await player('p1');
    await back.say({ t: 'join', code });
    expect(fullCopies(back)).toHaveLength(1);

    await server.disconnect(back.session);
    timers.advance(DROP_GRACE_MS);
    two.inbox.length = 0;
    await enter(two);
    expect(all(two, 'robots')).toEqual([]);
  });
});

describe('news and hits', () => {
  it('news goes from the runner to the other player, and from nobody else', async () => {
    const { one, two } = await bothInHills();
    await one.say({ t: 'robotEvents', news: NEWS });
    expect(all(two, 'robotEvents')).toEqual([{ t: 'robotEvents', news: NEWS }]);
    await two.say({ t: 'robotEvents', news: NEWS });
    expect(all(one, 'robotEvents')).toEqual([]);
  });

  it("the other player's hits reach the runner, whoever that is", async () => {
    const { one, two } = await bothInHills();
    await two.say({ t: 'hitRobot', hit: HIT });
    expect(all(one, 'hitRobot')).toEqual([{ t: 'hitRobot', from: 'p2', hit: HIT }]);
    expect(all(two, 'hitRobot')).toEqual([]);

    await goTo(one, 'garage');
    await enter(one);
    await one.say({ t: 'hitRobot', hit: HIT });
    expect(all(two, 'hitRobot')).toEqual([{ t: 'hitRobot', from: 'p1', hit: HIT }]);
  });

  it('hits from the runner, or from outside the level, are dropped', async () => {
    const { one, two } = await bothInHills();
    await one.say({ t: 'hitRobot', hit: HIT });
    await goTo(two, 'garage');
    await two.say({ t: 'hitRobot', hit: HIT });
    expect([...all(one, 'hitRobot'), ...all(two, 'hitRobot')]).toEqual([]);
  });

  it('malformed messages are dropped', async () => {
    const { one, two } = await bothInHills();
    const bad = [
      { t: 'robots', update: update([robot(FIRST, { x: null as never })]) },
      { t: 'robots', update: { ...update([]), level: 'nowhere' } },
      { t: 'robotEvents', news: { ...NEWS, events: [{ type: 'robotSang', id: FIRST }] } },
      { t: 'robotEvents', news: { ...NEWS, blows: undefined } },
      { t: 'restartLevel', level: 'nowhere' },
      { t: 'restartLevel' },
      { t: 'restartLevel', level: HILLS, livesGone: 'yes' },
      { t: 'restartLevel', level: 'clankosaurus', livesGone: true, bossLeft: 0 },
      { t: 'restartLevel', level: 'clankosaurus', livesGone: true, bossLeft: 1.5 },
      { t: 'restartLevel', level: 'clankosaurus', livesGone: true, bossLeft: '0.5' },
    ];
    for (const message of bad) await one.say(JSON.stringify(message));
    await two.say(JSON.stringify({ t: 'hitRobot', hit: { ...HIT, damage: 1e9 } }));
    await two.say(JSON.stringify({ t: 'hitRobot', hit: { ...HIT, shell: undefined } }));
    expect(one.inbox).toEqual([]);
    expect(two.inbox).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(bad.length + 2);
  });
});

describe('a runner that goes quiet', () => {
  /** Plays on for a while, each device sending what it's asked to 10 times a second. */
  async function play(timers: ReturnType<typeof fakeTimers>, ms: number, tick: () => Promise<void>) {
    for (let t = 0; t < ms; t += 100) {
      await tick();
      timers.advance(100);
    }
  }
  const drive = (d: FakeDevice) => d.say({ t: 'move', state: moveIn(HILLS) });

  it('hands over after two seconds to the player still driving, robots first', async () => {
    const { one, two, timers } = await bothInHills();
    await sendRobots(one, [destroyed(FIRST)]);
    two.inbox.length = 0;
    await play(timers, QUIET_RUNNER_MS - 100, () => drive(two));
    expect(two.inbox).toEqual([]);
    await play(timers, 100, () => drive(two));
    expect(two.inbox.map((m) => m.t)).toEqual(['robots', 'room']);
    expect(two.last('robots')!.full).toBe(true);
    expect(runners(one)).toEqual({ [HILLS]: 'p2' });
  });

  it('keeps the job while it sends robots, even if nothing changed', async () => {
    const { one, two, timers } = await bothInHills();
    await play(timers, 10_000, async () => {
      await sendRobots(one, []);
      await drive(two);
    });
    expect(all(two, 'room')).toEqual([]);
  });

  it('gets two seconds from when the other player arrives', async () => {
    const { one, two, timers } = await roomOfTwo();
    await enter(one);
    timers.advance(10_000);
    await enter(two);
    await play(timers, QUIET_RUNNER_MS - 100, () => drive(two));
    expect(runners(two)).toEqual({ [HILLS]: 'p1' });
  });

  it('never swaps back and forth when both are silent', async () => {
    const { one, two, timers } = await bothInHills();
    await drive(one);
    await drive(two);
    timers.advance(60_000);
    expect(all(two, 'room')).toEqual([]);

    // The other device wakes: it takes over, then falls silent too, and keeps the job.
    await drive(two);
    timers.advance(60_000);
    expect(all(two, 'room')).toHaveLength(1);
    expect(runners(two)).toEqual({ [HILLS]: 'p2' });
  });

  it('is no longer listened to when it wakes up', async () => {
    const { one, two, timers } = await bothInHills();
    await play(timers, QUIET_RUNNER_MS, () => drive(two));
    two.inbox.length = 0;
    await sendRobots(one, [robot(FIRST)]);
    expect(two.inbox).toEqual([]);
  });

  it('leaves one timer while a level is shared, and none after', async () => {
    const { one, two, timers, rooms } = await bothInHills();
    await play(timers, QUIET_RUNNER_MS * 2, () => drive(two));
    expect(timers.pending()).toBe(1);
    await goTo(one, 'garage');
    expect(timers.pending()).toBe(0);
    await enter(one);
    expect(timers.pending()).toBe(1);
    await one.say({ t: 'leaveRoom' });
    await two.say({ t: 'leaveRoom' });
    expect(rooms.roomCount()).toBe(0);
    expect(timers.pending()).toBe(0);
  });
});

describe('starting the level again', () => {
  // Only Green Hills has a rock so far, so the desert borrows one.
  beforeEach(() => void levelData(DUNES).rocks.push({ ...levelData(HILLS).rocks[0]!, id: ROCK_ELSEWHERE }));
  afterEach(() => void levelData(DUNES).rocks.pop());

  it("brings back that level's robots and rocks, and tells both players who asked", async () => {
    const { one, two, player, server, code } = await bothInHills();
    await sendRobots(one, [destroyed(FIRST)]);
    await one.say({ t: 'rockSmashed', rockId: 'cave-rocks' });
    await one.say({ t: 'rockSmashed', rockId: ROCK_ELSEWHERE });
    one.inbox.length = 0;
    two.inbox.length = 0;
    await two.say({ t: 'restartLevel', level: HILLS });
    for (const d of [one, two]) {
      expect(d.inbox.map((m) => m.t)).toEqual(['room', 'restartLevel']);
      expect(d.last('restartLevel')).toEqual({ t: 'restartLevel', level: HILLS, by: 'p2', name: 'Player 2' });
      expect(d.last('room')!.room.smashedRocks).toEqual([ROCK_ELSEWHERE]);
      expect(runners(d)).toEqual({ [HILLS]: 'p1' });
    }
    await server.disconnect(two.session);
    const back = await player('p2');
    await back.say({ t: 'join', code });
    expect(all(back, 'robots')).toEqual([]);
  });

  it('only reaches players in that level, and only works from inside it', async () => {
    const { one, two } = await bothInHills();
    await enter(two, DUNES);
    await two.say({ t: 'restartLevel', level: HILLS });
    expect(all(one, 'restartLevel')).toEqual([]);
    await one.say({ t: 'restartLevel', level: HILLS });
    expect(all(one, 'restartLevel')).toHaveLength(1);
    expect(all(two, 'restartLevel')).toEqual([]);
  });

  it('tells a player in the garage too, when it is because lives ran out', async () => {
    const { one, two } = await bothInHills();
    await goTo(two, 'garage');
    await one.say({ t: 'restartLevel', level: HILLS, livesGone: true });
    for (const d of [one, two]) expect(d.last('restartLevel')).toEqual({ t: 'restartLevel', level: HILLS, by: 'p1', name: 'Player 1', livesGone: true });
  });

  it('says how hurt the boss still is when lives ran out, and never when it was a choice', async () => {
    const { one, two } = await bothInHills();
    await one.say({ t: 'restartLevel', level: HILLS, livesGone: true, bossLeft: 0.4 });
    for (const d of [one, two]) expect(d.last('restartLevel')).toMatchObject({ livesGone: true, bossLeft: 0.4 });
    await one.say({ t: 'restartLevel', level: HILLS, bossLeft: 0.4 });
    for (const d of [one, two]) expect(d.last('restartLevel')).not.toHaveProperty('bossLeft');
  });

  it('can tell which level a rock is in: no two levels share a rock id', () => {
    const ids = [...LEVEL_DATA.values()].flatMap((level) => level.rocks.map((r) => r.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("the arena's boss", () => {
  const ARENA: LevelId = 'clankosaurus';
  const boss = (health: number): NonNullable<RobotsUpdate['boss']> => ({
    phase: 'resting', attack: null, timer: 1, x: 26, facing: -1, speed: 0, health, maxHealth: 900,
    shield: 100, openFor: 0, lostThisOpening: 0, mendTo: 0, covered: 0, y: 0, aim: null, wave: null, attacks: 0, roared: false,
  });

  it('its latest state is kept for someone who comes back, and forgotten on a restart', async () => {
    const { one, two, player } = await roomOfTwo();
    await enter(one, ARENA);
    await enter(two, ARENA);
    await sendRobots(one, [], { level: ARENA, boss: boss(500) });
    expect(two.last('robots')!.update.boss!.health).toBe(500);
    // An update with no news of the boss leaves it as it was.
    await sendRobots(one, [], { level: ARENA });
    const back = await player('p2');
    await back.say({ t: 'join', code: one.last('room')!.room.code });
    await enter(back, ARENA);
    expect(fullCopies(back).at(-1)!.update.boss!.health).toBe(500);
    await one.say({ t: 'restartLevel', level: ARENA });
    const again = await player('p2');
    await again.say({ t: 'join', code: one.last('room')!.room.code });
    await enter(again, ARENA);
    expect(fullCopies(again)).toHaveLength(0);
  });

  it('is dropped anywhere else', async () => {
    const { one, two } = await bothInHills();
    await sendRobots(one, [robot(FIRST)], { boss: boss(500) });
    expect(two.last('robots')!.update.robots).toHaveLength(1);
    expect(two.last('robots')!.update.boss).toBeUndefined();
  });
});
