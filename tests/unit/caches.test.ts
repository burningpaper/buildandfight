/**
 * The hidden caches (Stage 104): each one is off the road, and a car, a
 * helicopter and a walking robot can all get to it and open it.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { CACHES } from '../../shared/level/caches.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { PIECE_IDS } from '../../shared/pieces.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { climbs, onwards } from '../support/towerPilots.ts';
import { heli, walker, fly } from '../support/pilots.ts';
import { play, STEP } from '../support/play.ts';

const monsterCar: Build = { ...starterFull, parts: { ...starterFull.parts, rearAxle: 'monster', frontAxle: 'monster' } };
const WITH_CACHES = LONG_LEVELS.filter((level) => level.caches.length > 0);

const foot = (level: LevelData) => level.ledges?.[0]?.points[level.ledges[0]!.foot === 'right' ? 2 : 0]![0];
/** A little past the foot of a ledge. */
const turningPlace = (level: LevelData) => foot(level)! + 4;

/** The furthest flag that comes before the place to turn round. */
function flagBefore(level: LevelData, turnAt: number, y: number): number {
  return level.checkpoints.reduce((best, flag, i) => (flag.x < turnAt && Math.abs(flag.y - y) < 8 ? i : best), 0);
}

/** Drives on past the cache, easing off, turns round, and goes back for it, like somebody who has seen it. */
function turnBack(level: LevelData, turnAt: number) {
  const cache = level.caches[0]!;
  let turned = false;
  return (run: ExploreRun): RunControls => {
    const { x, vx } = run.car.pose();
    if (x > turnAt) turned = true;
    if (x < cache.x - 6) turned = false;
    const easy = Math.abs(x - turnAt) < 22 && vx > 6;
    const way = !turned && easy ? {} : turned ? { left: x > cache.x, right: x < cache.x } : onwards(run);
    return { ...NO_CONTROLS, ...way, fire: true, ...fly(run.car.rotor !== null && climbs(run, 1)) };
  };
}

function goFor(level: LevelData, build: Build, seconds = 60) {
  const cache = level.caches[0]!;
  const turnAt = level.ledges ? turningPlace(level) : cache.x + 6.5;
  const run = new ExploreRun(build, level, defaultTuning(), 'me', flagBefore(level, turnAt, cache.y));
  const found = (events: ExploreEvent[]) => events.some((e) => e.type === 'cacheTouched');
  return { run, ...play(run, turnBack(level, turnAt), seconds, found) };
}

describe('the caches', () => {
  it('hide every piece once, in the levels the family agreed', () => {
    expect(CACHES.map((c) => c.piece).sort()).toEqual([...PIECE_IDS].sort());
    expect(CACHES.map((c) => [c.level, c.piece])).toEqual([
      ['green-hills', 'laser-1'], ['whispering-woods', 'laser-2'], ['dusty-dunes', 'laser-3'], ['frozen-peak', 'laser-4'],
      ['train-yard', 'launcher-1'], ['deep-sea', 'launcher-2'], ['giants-playroom', 'launcher-3'], ['skyscraper-site', 'launcher-4'], ['cloud-islands', 'launcher-5'],
    ]);
  });

  describe.each(WITH_CACHES.map((level) => [level.id, level] as const))('%s', (_id, level) => {
    it.each([['car', starterFull], ['car on monster wheels', monsterCar], ['helicopter', heli], ['walking robot', walker]] as const)('a %s that turns back for it opens it, once', (_name, build) => {
      const { run, events } = goFor(level, build);
      const { id, piece } = level.caches[0]!;
      expect(events.filter((e) => e.type === 'cacheTouched')).toEqual([{ type: 'cacheTouched', id, piece }]);
      expect(run.isCacheOpen(id)).toBe(true);
      expect(play(run, () => NO_CONTROLS, 1).events.some((e) => e.type === 'cacheTouched')).toBe(false);
    });

    it('is shut for good once opened', () => {
      const cache = level.caches[0]!;
      const run = new ExploreRun(starterFull, level, defaultTuning(), 'me', 0, [], [cache.id]);
      run.car.placeAt({ x: cache.x, y: cache.y + 1.2 });
      expect(run.step(NO_CONTROLS, STEP).some((e) => e.type === 'cacheTouched')).toBe(false);
    });

    it('stands on something, clear of flags and chests', () => {
      const cache = level.caches[0]!;
      const ledge = level.ledges?.[0];
      if (ledge) expect(cache.y).toBe(ledge.points[0]![1]);
      else expect(groundBelow(new ExploreRun(starterFull, level, defaultTuning(), 'me').world, cache.x, cache.y + 0.5, 1)).toBeCloseTo(cache.y, 1);
      for (const chest of level.chests) expect(Math.hypot(chest.x - cache.x, chest.y - cache.y), chest.id).toBeGreaterThan(4);
    });
  });
});
