/** Pirate Cove (level 15), checked without a screen: a way to the gate and the chest with starter parts, and fair ships. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { levelData } from '../../shared/level/registry.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { COVE_PLACES } from '../../shared/level/world2/pirateCove.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { endsOf } from '../../shared/sim/twists/pirate/decks.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, heli, walker } from '../support/pilots.ts';
import { play } from '../support/play.ts';

const LEVEL = levelData('pirate-cove');
const QUIET: LevelData = { ...LEVEL, robots: [], fights: undefined };
const pirates = LEVEL.pirates!;
const right = (run: ExploreRun) => ({ ...NO_CONTROLS, right: true, lift: run.car.rotor !== null && run.car.rotor.heightAboveGround() < 1.5 });
const start = (build: Build, flag?: number) => new ExploreRun(build, QUIET, defaultTuning(), 'me', flag);
/** Goes on from wherever it's put back, and presses "stuck" when it's wedged. */
const keepGoing = (run: ExploreRun) => play(run, (r) => {
  if (r.stuck) r.backToCheckpoint();
  return right(r);
}, 300);

describe('getting across', () => {
  it.each([['a bare car', bare], ['a full starter car', starterFull], ['a walker', walker], ['a helicopter', heli]])('%s that just keeps going reaches the gate, by way of the boat hull', (_name, build) => {
    const run = start(build);
    const { events } = keepGoing(run);
    expect(run.finished).toBe(true);
    // A helicopter flies over the chest: it has to come down for it.
    expect(build.body === 'helicopter' || events.some((e) => e.type === 'chestTouched')).toBe(true);
  });

  it.each([['the starter car', starterFull], ["Player 1's car", P1_SAW_CAR]])('%s, starting from a standstill at any flag, can get to the next', (_name, build) => {
    for (let flag = 0; flag < QUIET.checkpoints.length - 1; flag++) {
      const run = start(build, flag);
      const { events } = play(run, right, 60, (seen) => seen.some((e) => e.type === 'checkpoint'));
      expect(events.some((e) => e.type === 'checkpoint'), QUIET.checkpoints[flag]!.id).toBe(true);
    }
  });
});

describe('the ships', () => {
  it('tilt more as the level goes on, and never too steeply to climb', () => {
    const { first, galleon, flagship, crossings } = COVE_PLACES;
    expect(first.deck.degrees).toBeLessThan(galleon.deck.degrees);
    expect(galleon.deck.degrees).toBeLessThan(flagship.deck.degrees);
    const steepest = crossings.map(({ ships }) => Math.max(...ships.map(({ deck }) => deck.degrees)));
    expect(steepest).toEqual([...steepest].sort((a, b) => a - b));
    for (const { degrees } of pirates.decks) expect(degrees).toBeLessThanOrEqual(6);
  });

  it('begin with one that has nobody and nothing on it', () => {
    const [left, far] = endsOf(pirates.decks[0]!);
    const things = [...LEVEL.robots.map(({ x }) => x), ...pirates.cannons.map(({ to }) => to.x)];
    expect(things.filter((x) => x > left && x < far)).toEqual([]);
    expect(pirates.barrels.map(({ deck }) => deck)).not.toContain(pirates.decks[0]!.id);
  });
});

it('no cannon fires at a flag, or at anyone coming back to one', () => {
  for (const { id, to } of pirates.cannons) for (const flag of LEVEL.checkpoints) expect(Math.abs(flag.x - to.x), `${id} near ${flag.id}`).toBeGreaterThan(8);
});
