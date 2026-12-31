/** The server's half of Easy, Medium and Hard (Stage 124): saved with the player, and one setting for each level being played. */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Rooms } from '../../server/rooms.ts';
import { defaultProfile, sanitiseProfile, startedOver } from '../../shared/profile.ts';
import { parseClient, type MoveState } from '../../shared/protocol.ts';
import { fakeTimers, makeServer, tempDir, type FakeDevice } from '../support/fakeServer.ts';

const inHills: MoveState = {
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

afterEach(() => vi.restoreAllMocks());

describe('a save', () => {
  it('from before there was a choice is Hard, which is how it was; a new player starts on Medium', () => {
    expect(sanitiseProfile({ name: 'Sam' }, 'p1').difficulty).toBe('hard');
    expect(sanitiseProfile({ name: 'Sam', difficulty: 'nightmare' }, 'p1').difficulty).toBe('hard');
    expect(defaultProfile('p1').difficulty).toBe('medium');
  });

  it('keeps the choice when the whole game is started again', () => {
    expect(startedOver({ ...defaultProfile('p1'), difficulty: 'easy' }, 5).difficulty).toBe('easy');
  });
});

describe('choosing', () => {
  it('is saved, told back, and still there next time', async () => {
    const dir = await tempDir();
    const { device } = await makeServer(dir);
    const ipad = device();
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await ipad.say({ t: 'setDifficulty', difficulty: 'easy' });
    expect(ipad.last('profile')?.profile.difficulty).toBe('easy');
    expect(JSON.parse(await readFile(path.join(dir, 'p1.json'), 'utf8')).difficulty).toBe('easy');
    const again = (await makeServer(dir)).device();
    await again.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    expect(again.last('profile')?.profile.difficulty).toBe('easy');
  });

  it('anything else is refused', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const difficulty of ['nightmare', '', 1, null, undefined, ['easy']]) expect(parseClient(JSON.stringify({ t: 'setDifficulty', difficulty }))).toBeNull();
  });
});

describe('together', () => {
  async function pair(one: string, two: string): Promise<[FakeDevice, FakeDevice]> {
    const dir = await tempDir();
    for (const [id, difficulty] of [['p1', one], ['p2', two]]) await writeFile(path.join(dir, `${id}.json`), JSON.stringify({ name: id, difficulty }));
    const { server, device } = await makeServer(dir);
    const timers = fakeTimers();
    server.rooms = new Rooms({ loadProfile: (id) => server['profiles'].load(id), schedule: timers.schedule, now: timers.now });
    const [a, b] = [device(), device()];
    await a.say({ t: 'hello', profile: 'p1', device: 'a' });
    await b.say({ t: 'hello', profile: 'p2', device: 'b' });
    await a.say({ t: 'createRoom' });
    await b.say({ t: 'join', code: a.last('room')!.room.code });
    return [a, b];
  }
  const now = (device: FakeDevice) => device.last('room')!.room.difficulties['green-hills'];

  it('a level is as hard as the one who likes it easiest', async () => {
    const [a, b] = await pair('hard', 'easy');
    await a.say({ t: 'move', state: inHills });
    expect(now(a)).toBe('easy');
    expect(now(b)).toBe('easy');
  });

  it('stays as it is while it is played, and changes when it starts again', async () => {
    const [a, b] = await pair('hard', 'medium');
    await a.say({ t: 'move', state: inHills });
    await b.say({ t: 'move', state: inHills });
    await b.say({ t: 'setDifficulty', difficulty: 'easy' });
    expect(now(a)).toBe('medium');
    expect(a.last('room')!.room.members.find((m) => m.profile === 'p2')?.difficulty).toBe('easy');
    await a.say({ t: 'restartLevel', level: 'green-hills' });
    expect(now(a)).toBe('easy');
    expect(now(b)).toBe('easy');
  });
});
