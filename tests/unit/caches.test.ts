/**
 * The caches. The purple chests (Stages 104 and 133): three in every long
 * level, each off the easy road. The blue ones with ammunition in (Stage 150):
 * six in every long level, each on the road, where nobody has to look for it.
 * A car, a helicopter and a walking robot can all open every one.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { CACHES, cachesIn } from '../../shared/level/caches.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { alongTheWay, sameStorey } from '../../shared/level/tower.ts';
import type { LevelCache, LevelData } from '../../shared/level/types.ts';
import { emptyCollection, openCache, refillCaches } from '../../shared/rules/collection.ts';
import { BLUE_CACHE_MENDS, ExploreRun } from '../../shared/sim/exploreRun.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { driveBy, goFor, ledgeOf } from '../support/cachePilot.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { heli, walker } from '../support/pilots.ts';
import { play, STEP } from '../support/play.ts';

const monsterCar: Build = { ...starterFull, parts: { ...starterFull.parts, rearAxle: 'monster', frontAxle: 'monster' } };
const VEHICLES = [['car', starterFull], ['car on monster wheels', monsterCar], ['helicopter', heli], ['walking robot', walker]] as const;

/** Where they were when each level had only one. Saves and friends' older pages know them by these names. */
const FIRST_NINE = {
  'under-the-road': [948.9, -12.8],
  'over-the-glade': [583.9, 3.3],
  'desert-shelf': [548.3, 3.4],
  'over-the-tunnel': [1088, -2.1],
  'signal-box-roof': [878.3, 10.5],
  'by-the-wreck': [195.3, 3.4],
  'ruler-shelf': [340.2, 3.4],
  'site-lookout': [57.3, 75.4],
  'quiet-island': [359.9, 3.4],
} as const;

const PURPLE_EACH = 3;
const BLUE_EACH = 6;
/** Far higher than any helicopter can go, so it flies at its ceiling: if it opens a blue one from there, it does from lower down. */
const AS_HIGH_AS_IT_GOES = 50;
/** A pack sees a vehicle coming from about here, and the fight is still on until this far past the fence. */
const BEFORE_A_PACK = 12;
const PAST_A_FENCE = 4;

interface Place {
  level: LevelData;
  cache: LevelCache;
}

const everyCache: Place[] = LONG_LEVELS.flatMap((level) => level.caches.map((cache) => ({ level, cache })));
const named = (places: Place[]) => places.map((one) => [`${one.level.id}: ${one.cache.id}`, one] as const);
const purple = named(everyCache.filter(({ cache }) => !cache.ammo));
const blue = named(everyCache.filter(({ cache }) => cache.ammo));

const touches = (events: { type: string; id?: string }[], cache: LevelCache) => events.filter((e) => e.type === 'cacheTouched' && e.id === cache.id);

/** On a ledge or on the ground, and not so close to anything else that one press of the pedal gets both. */
function standsClear({ level, cache }: Place): void {
  const ledge = ledgeOf(level, cache);
  if (ledge) expect(cache.y).toBe(ledge.points[0]![1]);
  else expect(groundBelow(new ExploreRun(starterFull, level, defaultTuning(), 'me').world, cache.x, cache.y + 0.5, 1)).toBeCloseTo(cache.y, 1);
  const near = (spot: { x: number; y: number }) => Math.hypot(spot.x - cache.x, spot.y - cache.y);
  for (const chest of level.chests) expect(near(chest), chest.id).toBeGreaterThan(4);
  // The one by the wreck was there before the rule was.
  if (cache.id !== 'by-the-wreck') for (const flag of level.checkpoints) expect(near(flag), flag.id).toBeGreaterThan(4);
  for (const other of level.caches) if (other !== cache) expect(near(other), other.id).toBeGreaterThan(20);
}

/** Drives over a cache, and says where the vehicle was at every step of it. */
function rollOver({ level, cache }: Place, opened: readonly string[]) {
  const run = new ExploreRun(starterFull, level, defaultTuning(), 'me', 0, [], opened);
  run.car.placeAt({ x: cache.x - 1, y: cache.y + 1.2 });
  const seen = Array.from({ length: 30 }, () => ({ events: run.step({ ...NO_CONTROLS, right: true }, STEP), at: run.car.at() }));
  return { touched: touches(seen.flatMap(({ events }) => events), cache).length, track: seen.map(({ at }) => at) };
}

describe('the caches', () => {
  it('are three purple and six blue to a long level, each with a name of its own', () => {
    for (const { id } of LONG_LEVELS) {
      expect(cachesIn(id).filter((cache) => cache.holds === 'pieces'), id).toHaveLength(PURPLE_EACH);
      expect(cachesIn(id).filter((cache) => cache.holds === 'ammo'), id).toHaveLength(BLUE_EACH);
    }
    expect(CACHES).toHaveLength((PURPLE_EACH + BLUE_EACH) * LONG_LEVELS.length);
    expect(new Set(CACHES.map((cache) => cache.id)).size).toBe(CACHES.length);
    expect(CACHES).toEqual(expect.arrayContaining(everyCache.map(({ level, cache }) => ({ id: cache.id, level: level.id, holds: cache.ammo ? 'ammo' : 'pieces' }))));
  });

  it('have names short enough to save', () => {
    for (const { id } of CACHES) expect(id.length, id).toBeLessThanOrEqual(32);
  });

  it('kept the first nine where they were', () => {
    for (const [id, [x, y]] of Object.entries(FIRST_NINE)) {
      const { cache } = everyCache.find((one) => one.cache.id === id)!;
      expect(cache.x, id).toBeCloseTo(x, 0);
      expect(cache.y, id).toBeCloseTo(y, 0);
    }
  });

  describe.each(purple)('the purple %s', (_name, { level, cache }) => {
    it.each(VEHICLES)('a %s that turns back for it opens it, once', (_vehicle, build) => {
      const { run, events } = goFor(level, cache, build);
      expect(touches(events, cache)).toEqual([{ type: 'cacheTouched', id: cache.id }]);
      expect(run.isCacheOpen(cache.id)).toBe(true);
      expect(touches(play(run, () => NO_CONTROLS, 1).events, cache)).toEqual([]);
    });

    it('stays shut to someone who opened it before', () => {
      const run = new ExploreRun(starterFull, level, defaultTuning(), 'me', 0, [], [cache.id]);
      run.car.placeAt({ x: cache.x, y: cache.y + 1.2 });
      expect(run.step(NO_CONTROLS, STEP).some((e) => e.type === 'cacheTouched')).toBe(false);
    });

    it('stands on something, clear of flags and chests', () => standsClear({ level, cache }));
  });
});

describe('the blue ones', () => {
  it.each(LONG_LEVELS.map((level) => [level.id, level] as const))('are spread over %s: never more than a quarter of it without one', (_id, level) => {
    const way = (spot: { x: number; y: number }) => alongTheWay(level.tower, spot);
    const [start, end] = [level.bounds.left, way(level.gate!)];
    const stops = [start, ...level.caches.filter((cache) => cache.ammo).map(way), end];
    for (const [i, stop] of stops.slice(1).entries()) {
      expect(stop, 'in the order they are driven past').toBeGreaterThan(stops[i]!);
      expect(stop - stops[i]!).toBeLessThanOrEqual((end - start) / 4);
    }
  });

  it('mend only some of a vehicle when they hold nothing for its player, and a purple one all of it', () => {
    const level = LONG_LEVELS[0]!;
    const run = new ExploreRun(starterFull, level, defaultTuning(), 'me');
    run.health.value = 10;
    run.repair(level.caches.find((cache) => cache.ammo)!.id);
    expect(run.health.value).toBe(10 + BLUE_CACHE_MENDS);
    run.repair(level.caches.find((cache) => !cache.ammo)!.id);
    expect(run.health.value).toBe(100);
  });

  it('fill again when their level is finished, and not when another is', () => {
    const [[, { level, cache }]] = blue as [(typeof blue)[number]];
    const { kind, collection } = openCache(emptyCollection(), cache.id, () => 0);
    expect(kind, 'no weapon piece in a blue one').not.toBe('found');
    expect(openCache(collection, cache.id, () => 0).kind).toBe('alreadyOpen');
    const other = LONG_LEVELS.find((one) => one !== level)!;
    expect(refillCaches(collection, other.id).openedCaches).toEqual([cache.id]);
    expect(refillCaches(collection, level.id).openedCaches).toEqual([]);
  });

  describe.each(blue)('%s', (_name, { level, cache }) => {
    it.each(VEHICLES)('a %s that just drives on opens it, once', (_vehicle, build) => {
      const { run, events } = driveBy(level, cache, build, AS_HIGH_AS_IT_GOES);
      expect(touches(events, cache)).toEqual([{ type: 'cacheTouched', id: cache.id }]);
      expect(touches(play(run, () => NO_CONTROLS, 0.5).events, cache)).toEqual([]);
    });

    it('moves nobody by opening, and stays shut to someone who opened it before', () => {
      const [first, again] = [rollOver({ level, cache }, []), rollOver({ level, cache }, [cache.id])];
      expect([first.touched, again.touched]).toEqual([1, 0]);
      expect(first.track).toEqual(again.track);
    });

    it('stands on something, clear of flags, chests and the other caches', () => standsClear({ level, cache }));

    it('is out of every fight, with road either side of it', () => {
      const way = (spot: { x: number; y: number }) => alongTheWay(level.tower, spot);
      for (const fight of (level.fights ?? []).filter((one) => sameStorey(level.tower, one.y, cache.y))) {
        const pack = Math.min(...level.robots.filter((robot) => fight.robots.includes(robot.id)).map(way));
        const inIt = way(cache) > pack - BEFORE_A_PACK && way(cache) < way(fight) + PAST_A_FENCE;
        expect(inIt, fight.id).toBe(false);
      }
      const { world } = new ExploreRun(starterFull, level, defaultTuning(), 'me');
      for (const side of [-3, 3]) expect(groundBelow(world, cache.x + side, cache.y + 3, 6), `${side} m from it`).not.toBeNull();
    });
  });
});
