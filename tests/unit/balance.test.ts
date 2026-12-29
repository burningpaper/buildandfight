/**
 * Are the robots dangerous? Simple players on each level, as a check on the
 * numbers (Milestone 9, made much harder in Stage 33b).
 *
 * - A player who only holds right is wrecked over and over, and never gets
 *   to the gate.
 * - A player who keeps moving and keeps firing gets there, but not for free.
 *   Where fences hold the road (Stage 67) they stop to fight instead; what
 *   rushing gets you there is in fences.test.ts.
 * - A helicopter has it about as hard as a car, however high it flies
 *   (anti-air, Stage 49).
 * - Nobody is wrecked just for coming back at a flag.
 *
 * Like a real player, each one presses the "stuck" button when the car is
 * wedged and going nowhere.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import type { LevelId } from '../../shared/level/levels.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { CLOUD_ISLANDS } from '../../shared/level/cloudIslands.ts';
import { DINO_VOLCANO } from '../../shared/level/dinoVolcano.ts';
import { DUSTY_DUNES } from '../../shared/level/dustyDunes.ts';
import { FROZEN_PEAK } from '../../shared/level/frozenPeak.ts';
import { GREEN_HILLS } from '../../shared/level/greenHills.ts';
import { ExploreRun, type RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { WHISPERING_WOODS } from '../../shared/level/whisperingWoods.ts';
import { MOON_BASE } from '../../shared/level/moonBase.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { HIGH_M, LOW_M, SHIELD_FLYER, TWO_CANNON_CAR, TWO_CANNON_FLYER, FENCED, brawler, driver, flyingBrawler, gunner, heli, pilot } from '../support/pilots.ts';

const STEP = 1 / 60;
const LONGEST_RUN_S = FENCED.seconds;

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

function play(build: Build, level: LevelData, player: (run: ExploreRun) => RunControls, untilWrecks = Infinity) {
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  let wrecks = 0;
  for (let t = 0; t < LONGEST_RUN_S && !run.finished && wrecks < untilWrecks; t += STEP) {
    if (run.stuck) run.backToCheckpoint();
    for (const event of run.step(player(run), STEP)) if (event.type === 'wrecked') wrecks++;
  }
  return { run, wrecks };
}

/**
 * How often somebody who never fires is wrecked, at least. In the Woods they
 * get to Snapjaw after two, and it holds them off for good: the flag before
 * it is close, so they press "stuck" before it can finish them.
 */
const LEAST_WRECKS: Partial<Record<LevelId, number>> = { 'whispering-woods': 2 };

describe.each([GREEN_HILLS, WHISPERING_WOODS, DUSTY_DUNES, FROZEN_PEAK, CLOUD_ISLANDS, MOON_BASE, DINO_VOLCANO])('$id', (level) => {
  it('a player who just drives past the robots never gets to the gate', () => {
    const { run, wrecks } = play(starterFull, level, driver);
    expect(run.finished).toBe(false);
    expect(wrecks).toBeGreaterThanOrEqual(LEAST_WRECKS[level.id] ?? 3);
  }, 120_000);

  const most = level.fights ? FENCED.wrecks : 6;

  it('a player who fights gets to the gate, wrecked a few times at most', () => {
    const { run, wrecks } = play(starterFull, level, brawler);
    expect(run.finished).toBe(true);
    expect(wrecks).toBeLessThanOrEqual(most);
  }, 120_000);

  it('a helicopter flying as high as it can is still wrecked at least once, but gets to the gate', () => {
    const { run, wrecks } = play(heli, level, flyingBrawler(HIGH_M));
    expect(run.finished).toBe(true);
    expect(wrecks).toBeGreaterThanOrEqual(1);
    expect(wrecks).toBeLessThanOrEqual(most);
  }, 120_000);

  it('a helicopter flying low gets to the gate, wrecked a few times at most', () => {
    const { run, wrecks } = play(heli, level, flyingBrawler(LOW_M));
    expect(run.finished).toBe(true);
    expect(wrecks).toBeLessThanOrEqual(most);
  }, 120_000);

  it('a helicopter that never fires never gets to the gate', () => {
    expect(play(heli, level, pilot(HIGH_M, false)).run.finished).toBe(false);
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

it.each([['a shield', SHIELD_FLYER], ['two cannons', TWO_CANNON_FLYER]])("the players' own helicopter with %s gets across Dino Volcano, but not for free", (_name, build) => {
  for (const height of [HIGH_M, LOW_M]) {
    const { run, wrecks } = play(build, DINO_VOLCANO, pilot(height, true));
    expect(run.finished).toBe(true);
    expect(wrecks, `flying at ${height} m`).toBeGreaterThanOrEqual(1);
    // Flown low they have it harder, as on Cloud Islands (11 and 9 there): bigger targets than the simple one.
    expect(wrecks).toBeLessThanOrEqual(height === LOW_M ? 12 : 6);
  }
}, 120_000);

it.each([['car', TWO_CANNON_CAR, gunner], ['helicopter', TWO_CANNON_FLYER, pilot(LOW_M, true)]] as const)("each player's own %s gets through Whispering Woods, but not for free", (_name, build, play1) => {
  const { run, wrecks } = play(build, WHISPERING_WOODS, play1);
  expect(run.finished).toBe(true);
  expect(wrecks).toBeGreaterThanOrEqual(1);
  expect(wrecks).toBeLessThanOrEqual(6);
}, 120_000);

// The full build can't climb out of Green Hills' cave on its paddles (it
// never could), so the full-build check runs on the desert, its home.
it('the full build gets across Dusty Dunes by firing, but driving past is still punished', () => {
  const gunning = play(FULL_BUILD, DUSTY_DUNES, gunner);
  expect(gunning.run.finished).toBe(true);
  const driving = play(FULL_BUILD, DUSTY_DUNES, driver);
  expect(driving.wrecks).toBeGreaterThanOrEqual(3);
}, 120_000);
