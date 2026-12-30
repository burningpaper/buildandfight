/** Winning a boss's prize (Stage 113): who gets it, once each, and what the server believes. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProfileStore } from '../../server/profileStore.ts';
import { Rooms } from '../../server/rooms.ts';
import type { Build } from '../../shared/build.ts';
import { LEVELS, type LevelId } from '../../shared/level/levels.ts';
import { levelData } from '../../shared/level/registry.ts';
import { BOSS_PRIZES } from '../../shared/parts.ts';
import type { ProfileId } from '../../shared/profile.ts';
import { emptyCollection, sanitiseCollection, winPrize } from '../../shared/rules/collection.ts';
import { openLevels } from '../../shared/rules/levels.ts';
import { makeServer, type FakeDevice } from '../support/fakeServer.ts';
import { bare } from '../support/physicsHarness.ts';

const ARENA: LevelId = 'big-grudge';
const ON_MONSTERS: Build = { ...bare, parts: { ...bare.parts, rearAxle: 'monster', frontAxle: 'monster' } };

/** The levels to finish, in order, until Big Grudge's stadium is open. */
const WAY_THERE: LevelId[] = (() => {
  const done: LevelId[] = [];
  while (!openLevels([done]).has(ARENA)) {
    done.push(LEVELS.find(({ id }) => openLevels([done]).has(id) && !done.includes(id) && !levelData(id).boss)!.id);
  }
  return done;
})();

async function player(device: FakeDevice, profile: ProfileId, levels: readonly LevelId[] = []): Promise<FakeDevice> {
  await device.say({ t: 'hello', profile, device: `${profile}-ipad` });
  for (const level of levels) await device.say({ t: 'finishLevel', level });
  return device;
}
const beatHim = (device: FakeDevice, startedAt?: number) => device.say({ t: 'finishLevel', level: ARENA, ...(startedAt === undefined ? {} : { startedAt }) });
const wins = (device: FakeDevice) => device.inbox.filter((m) => m.t === 'collection' && m.wonIn);

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the rule', () => {
  it("gives a boss's prize once, and nothing for any other level", () => {
    const first = winPrize(emptyCollection(), ARENA);
    expect(first).toMatchObject({ won: 'monster', collection: { foundParts: ['monster'] } });
    expect(winPrize(first.collection, ARENA)).toEqual({ won: null, collection: first.collection });
    for (const level of ['green-hills', 'clankosaurus'] as const) expect(winPrize(emptyCollection(), level).won).toBeNull();
  });

  it('every boss part can be won somewhere, and is kept in a save', () => {
    const prizes = LEVELS.filter(({ id }) => id === ARENA || id === 'clankosaurus').map(({ id }) => levelData(id).boss!.prize);
    for (const part of BOSS_PRIZES) {
      expect(prizes).toContain(part);
      expect(sanitiseCollection({ foundParts: [part, part] }).foundParts).toEqual([part]);
    }
  });
});

describe('the server', () => {
  it('gives monster wheels to whoever beats Big Grudge, and saves them', async () => {
    const { device, dir } = await makeServer();
    const one = await player(device(), 'p1', WAY_THERE);
    expect(wins(one)).toEqual([]);
    await beatHim(one);
    expect(one.last('collection')).toMatchObject({ found: 'monster', chestId: null, wonIn: ARENA });
    const saved = await new ProfileStore(dir).load('p1');
    expect(saved.foundParts).toContain('monster');
    expect(saved.finishedLevels).toContain(ARENA);
    await one.say({ t: 'build', build: ON_MONSTERS });
    expect((await new ProfileStore(dir).load('p1')).build.parts.rearAxle).toBe('monster');
  });

  it('gives nothing twice, even when he is beaten twice at once', async () => {
    const { device, dir } = await makeServer();
    const one = await player(device(), 'p1', WAY_THERE);
    await Promise.all([beatHim(one), beatHim(one)]);
    await beatHim(one);
    expect(wins(one)).toHaveLength(1);
    expect(one.last('collection')).toMatchObject({ found: null });
    expect((await new ProfileStore(dir).load('p1')).foundParts).toEqual(['monster']);
  });

  it("doesn't take a page's word for it: he can't be beaten before his stadium is open, nor the part just fitted", async () => {
    const { device, dir } = await makeServer();
    const one = await player(device(), 'p1');
    await beatHim(one);
    await one.say({ t: 'build', build: ON_MONSTERS });
    expect(wins(one)).toEqual([]);
    expect(warn).toHaveBeenCalled();
    const saved = await new ProfileStore(dir).load('p1');
    expect(saved.foundParts).toEqual([]);
    expect(saved.build.parts.rearAxle).toBeUndefined();
  });

  it('gives everyone in the fight their own, even a friend who has done no other level', async () => {
    const { device, server, dir } = await makeServer();
    server.rooms = new Rooms({ loadProfile: (id) => server['profiles'].load(id) });
    const one = await player(device(), 'p1', WAY_THERE);
    await one.say({ t: 'createRoom' });
    const two = await player(device(), 'p2');
    await two.say({ t: 'join', code: one.last('room')!.room.code });
    await beatHim(one);
    // Only whoever's own device says he fell.
    expect(wins(two)).toEqual([]);
    expect((await new ProfileStore(dir).load('p2')).foundParts).toEqual([]);
    await beatHim(two);
    for (const each of [one, two]) expect(wins(each)).toHaveLength(1);
    expect((await new ProfileStore(dir).load('p2')).foundParts).toEqual(['monster']);
  });

  it('takes them away when the whole game is started again, and a win from the old game brings nothing back', async () => {
    const { device, dir } = await makeServer();
    const one = await player(device(), 'p1', WAY_THERE);
    const { startedAt } = one.last('profile')!.profile;
    await beatHim(one, startedAt);
    await one.say({ t: 'build', build: ON_MONSTERS });
    await one.say({ t: 'startOver', players: ['p1'] });
    const parts = async () => {
      const { foundParts, build } = await new ProfileStore(dir).load('p1');
      return [...foundParts, build.parts.rearAxle];
    };
    expect(await parts()).toEqual(['wheel']);
    await beatHim(one, startedAt);
    expect(await parts()).toEqual(['wheel']);
  });
});
