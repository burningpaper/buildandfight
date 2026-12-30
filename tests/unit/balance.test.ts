/**
 * Are the robots dangerous? Simple players on each level, as a check on the
 * numbers (Milestone 9, made much harder in Stage 33b).
 *
 * - A player who only holds right is wrecked over and over, and never gets
 *   to the gate.
 * - A player who keeps moving and keeps firing gets there, but not for free.
 *   Where fences hold the road (Stage 67) they stop to fight instead; what
 *   rushing gets you there is in fences.test.ts.
 * - A helicopter has it about as hard as a car: see
 *   balance-helicopters.test.ts.
 * - Nobody is wrecked just for coming back at a flag.
 *
 * Like a real player, each one presses the "stuck" button when the car is
 * wedged and going nowhere.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import type { LevelId } from '../../shared/level/levels.ts';
import { DUSTY_DUNES } from '../../shared/level/dustyDunes.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { WHISPERING_WOODS } from '../../shared/level/whisperingWoods.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { LOW_M, TWO_CANNON_CAR, TWO_CANNON_FLYER, FENCED, brawler, driver, gunner, pilot } from '../support/pilots.ts';
import { STEP, playLevel } from '../support/play.ts';

/** Every part fitted: two cannons, a drill, a booster, paddles and springs. */
const FULL_BUILD = {
  parts: {
    rearDeck: 'cabin',
    rearAxle: 'paddle',
    frontAxle: 'paddle',
    bonnet: 'engine',
    cabinRoof: 'cannon',
    middle: 'cannon',
    back: 'booster',
    nose: 'drill',
  },
  springs: { rearAxle: true, frontAxle: true },
} as Build;

/**
 * How often somebody who never fires is wrecked, at least. In the Woods they
 * get to Snapjaw after two, and it holds them off for good: the flag before
 * it is close, so they press "stuck" before it can finish them.
 */
const LEAST_WRECKS: Partial<Record<LevelId, number>> = { 'whispering-woods': 2 };

describe.each(LONG_LEVELS)('$id', (level) => {
  it('a player who just drives past the robots never gets to the gate', () => {
    const { run, wrecks } = playLevel(starterFull, level, driver, FENCED.seconds);
    expect(run.finished).toBe(false);
    expect(wrecks).toBeGreaterThanOrEqual(LEAST_WRECKS[level.id] ?? 3);
  }, 120_000);

  const most = level.fights ? FENCED.wrecks : 6;

  it('a player who fights gets to the gate, wrecked a few times at most', () => {
    const { run, wrecks } = playLevel(starterFull, level, brawler, FENCED.seconds);
    expect(run.finished).toBe(true);
    expect(wrecks).toBeLessThanOrEqual(most);
  }, 120_000);

  it('no flag is a trap: standing still after coming back there is safe for 5 s', () => {
    for (let flag = 0; flag < level.checkpoints.length; flag++) {
      const run = new ExploreRun(starterFull, level, defaultTuning(), 'me', flag);
      for (let t = 0; t < 5; t += STEP) {
        const events = run.step(NO_CONTROLS, STEP);
        expect(events.some((e) => e.type === 'wrecked'), `wrecked at flag ${flag}`).toBe(false);
      }
    }
  }, 120_000);
});

it.each([['car', TWO_CANNON_CAR, gunner], ['helicopter', TWO_CANNON_FLYER, pilot(LOW_M, true)]] as const)("each player's own %s gets through Whispering Woods, but not for free", (_name, build, play1) => {
  const { run, wrecks } = playLevel(build, WHISPERING_WOODS, play1, FENCED.seconds);
  expect(run.finished).toBe(true);
  expect(wrecks).toBeGreaterThanOrEqual(1);
  expect(wrecks).toBeLessThanOrEqual(6);
}, 120_000);

// The full build can't climb out of Green Hills' cave on its paddles (it
// never could), so the full-build check runs on the desert, its home.
it('the full build gets across Dusty Dunes by firing, but driving past is still punished', () => {
  const gunning = playLevel(FULL_BUILD, DUSTY_DUNES, gunner, FENCED.seconds);
  expect(gunning.run.finished).toBe(true);
  const driving = playLevel(FULL_BUILD, DUSTY_DUNES, driver, FENCED.seconds);
  expect(driving.wrecks).toBeGreaterThanOrEqual(3);
}, 120_000);
