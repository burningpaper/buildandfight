/**
 * The purple chests (Stages 104 and 133): three in every long level, each off
 * the easy road, and a car, a helicopter and a walking robot can all get to it
 * and open it.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { CACHES } from '../../shared/level/caches.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { goFor, ledgeOf } from '../support/cachePilot.ts';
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

const everyCache = LONG_LEVELS.flatMap((level) => level.caches.map((cache) => ({ level, cache })));

describe('the caches', () => {
  it('are three to a long level, each with a name of its own', () => {
    for (const level of LONG_LEVELS) expect(level.caches, level.id).toHaveLength(3);
    expect(CACHES).toHaveLength(LONG_LEVELS.length * 3);
    expect(new Set(CACHES.map((cache) => cache.id)).size).toBe(CACHES.length);
    expect(CACHES).toEqual(expect.arrayContaining(everyCache.map(({ level, cache }) => ({ id: cache.id, level: level.id }))));
  });

  it('kept the first nine where they were', () => {
    for (const [id, [x, y]] of Object.entries(FIRST_NINE)) {
      const { cache } = everyCache.find((one) => one.cache.id === id)!;
      expect(cache.x, id).toBeCloseTo(x, 0);
      expect(cache.y, id).toBeCloseTo(y, 0);
    }
  });

  describe.each(everyCache.map((one) => [`${one.level.id}: ${one.cache.id}`, one] as const))('%s', (_name, { level, cache }) => {
    it.each(VEHICLES)('a %s that turns back for it opens it, once', (_vehicle, build) => {
      const { run, events } = goFor(level, cache, build);
      expect(events.filter((e) => e.type === 'cacheTouched' && e.id === cache.id)).toEqual([{ type: 'cacheTouched', id: cache.id }]);
      expect(run.isCacheOpen(cache.id)).toBe(true);
      expect(play(run, () => NO_CONTROLS, 1).events.some((e) => e.type === 'cacheTouched' && e.id === cache.id)).toBe(false);
    });

    it('stays shut to someone who opened it before', () => {
      const run = new ExploreRun(starterFull, level, defaultTuning(), 'me', 0, [], [cache.id]);
      run.car.placeAt({ x: cache.x, y: cache.y + 1.2 });
      expect(run.step(NO_CONTROLS, STEP).some((e) => e.type === 'cacheTouched')).toBe(false);
    });

    it('stands on something, clear of flags and chests', () => {
      const ledge = ledgeOf(level, cache);
      if (ledge) expect(cache.y).toBe(ledge.points[0]![1]);
      else expect(groundBelow(new ExploreRun(starterFull, level, defaultTuning(), 'me').world, cache.x, cache.y + 0.5, 1)).toBeCloseTo(cache.y, 1);
      const near = (spot: { x: number; y: number }) => Math.hypot(spot.x - cache.x, spot.y - cache.y);
      for (const chest of level.chests) expect(near(chest), chest.id).toBeGreaterThan(4);
      // The one by the wreck was there before the rule was.
      if (cache.id !== 'by-the-wreck') for (const flag of level.checkpoints) expect(near(flag)).toBeGreaterThan(4);
      for (const other of level.caches) if (other !== cache) expect(near(other)).toBeGreaterThan(20);
    });
  });
});
