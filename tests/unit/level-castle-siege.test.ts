/** Castle Siege (level 20), checked without a screen: a way to the gate and the chest with starter parts, and fair bridges and fireballs. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { levelData } from '../../shared/level/registry.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { CASTLE_PLACES } from '../../shared/level/world2/castleSiege.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { CATAPULT } from '../../shared/sim/twists/castle/catapults.ts';
import { bridgeAt, roundOf } from '../../shared/sim/twists/castle/drawbridges.ts';
import { lobAt } from '../../shared/sim/twists/lobs.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, P2_SAW_FLYER, heli, walker } from '../support/pilots.ts';
import { STEP, play } from '../support/play.ts';

const LEVEL = levelData('castle-siege');
const QUIET: LevelData = { ...LEVEL, robots: [], fights: undefined };
const { bridges, catapults, moats } = LEVEL.castle!;
/** A helicopter stays low enough to go under the gatehouses. */
const right = (run: ExploreRun) => {
  const up = run.car.rotor !== null && run.car.rotor.heightAboveGround() < 1.5;
  return { ...NO_CONTROLS, right: true, lift: up, down: run.car.rotor !== null && !up };
};
const start = (build: Build, flag?: number) => new ExploreRun(build, QUIET, defaultTuning(), 'me', flag);
/** Goes on from wherever it's put back, and presses "stuck" when it's wedged. */
const keepGoing = (run: ExploreRun) => play(run, (r) => {
  if (r.stuck) r.backToCheckpoint();
  return right(r);
}, 400);

describe('getting across', () => {
  it.each([['a bare car', bare], ['a full starter car', starterFull], ['a walker', walker], ['a helicopter', heli], ["Player 2's helicopter", P2_SAW_FLYER]])('%s that just keeps going reaches the gate, by way of the battering ram, and is never wrecked', (_name, build) => {
    const run = start(build);
    const { events } = keepGoing(run);
    expect(run.finished).toBe(true);
    expect(events.some((e) => e.type === 'chestTouched')).toBe(true);
    expect(events.filter((e) => e.type === 'wrecked')).toEqual([]);
  });

  it.each([['the starter car', starterFull], ["Player 1's car", P1_SAW_CAR], ['the walker', walker]])('%s, starting from a standstill at any flag, can get to the next', (_name, build) => {
    for (let flag = 0; flag < QUIET.checkpoints.length - 1; flag++) {
      const run = start(build, flag);
      const { events } = play(run, right, 90, (seen) => seen.some((e) => e.type === 'checkpoint'));
      expect(events.some((e) => e.type === 'checkpoint'), QUIET.checkpoints[flag]!.id).toBe(true);
    }
  });
});

describe('the drawbridges', () => {
  it('are one to a moat, and come down again after a short wait', () => {
    expect(bridges).toHaveLength(moats.length);
    for (const bridge of bridges) expect(roundOf(bridge) - bridge.down, bridge.id).toBeLessThan(9);
  });

  it('begin with one that nobody throws at, and end with three in a row that catapults guard', () => {
    const { first, one, two, three } = CASTLE_PLACES;
    expect(catapults.filter(({ to }) => to.x < first.far + 10)).toEqual([]);
    for (const { near } of [one, two, three]) expect(catapults.some(({ to }) => to.x < near && to.x > near - 5)).toBe(true);
  });

  it.each([CASTLE_PLACES.inward, CASTLE_PLACES.inner, CASTLE_PLACES.one, CASTLE_PLACES.two, CASTLE_PLACES.three].map((place) => [place.bridge.id, place] as const))('%s: a fireball lands where you would wait for it, while it is up', (_id, { bridge, near }) => {
    const catapult = catapults.find(({ to }) => to.x < near && to.x > near - 5)!;
    const round = roundOf(bridge);
    const landings: number[] = [];
    for (let t = STEP; t < round; t += STEP) {
      if (lobAt(catapult, CATAPULT, t - STEP).doing === 'flying' && lobAt(catapult, CATAPULT, t).doing !== 'flying') landings.push(t);
    }
    expect(landings.some((t) => bridgeAt(bridge, t).doing !== 'down')).toBe(true);
  });
});

it('no catapult throws at a flag, or at anyone coming back to one', () => {
  for (const { id, to } of catapults) for (const flag of LEVEL.checkpoints) expect(Math.abs(flag.x - to.x), `${id} near ${flag.id}`).toBeGreaterThan(8);
});
