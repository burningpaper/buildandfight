/**
 * One explosion is one explosion, wherever the car happens to be when it goes
 * off. A robot's last hit can land in the very step the car falls in the river,
 * and then it still costs one life and still plays out its three seconds.
 */
import { describe, expect, it, vi } from 'vitest';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, LIVES, WRECK_SECONDS } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { QUIET_HILLS, starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';

const FATAL = { amount: 1000, from: { x: 0, y: 0 }, shieldBlocks: false };
const FLAG = { id: 'start', x: 0, y: 0 };

/** Flat ground by the flag, and whatever the test wants from x = 40 to 60. */
function level(extra: Partial<LevelData>): LevelData {
  return {
    ...QUIET_HILLS,
    chains: [{ id: 'by-the-flag', points: [[-20, 0], [20, 0]] }],
    strokes: [], rocks: [], chests: [], caches: [], trees: [],
    fights: undefined,
    checkpoints: [FLAG],
    gate: null,
    bounds: { left: -200, right: 200, bottom: -60 },
    ...extra,
  };
}

const chains = (surface?: 'sinking'): LevelData['chains'] => [
  { id: 'by-the-flag', points: [[-20, 0], [20, 0]] },
  { id: 'over-there', points: [[40, 0], [60, 0]], ...(surface ? { surface } : {}) },
];
const DROP = { id: 'gap', from: 40, to: 60 };

/** What each does to a car over there, and how it says so. */
const DANGERS: [string, string, LevelData, number][] = [
  ['falling out of the level', 'wrecked', level({ bounds: { left: -200, right: 200, bottom: -10 } }), -5],
  ['falling into the clouds', 'fell', level({ cloudSeaY: -10 }), -5],
  ['falling in the water', 'splashed', level({ water: [{ id: 'river', from: 40, to: 60, y: -10 }] }), -5],
  ['sinking', 'sunk', level({ chains: chains('sinking') }), 1.2],
  ['dropping between trains', 'dropped', level({ drops: [{ ...DROP, y: -10 }] }), -5],
  ['hanging off a train', 'dropped', level({ chains: chains(), railways: [], drops: [{ ...DROP, y: 0.5 }] }), 1.2],
  ['touching the lava', 'lavaTouched', level({ lava: [{ id: 'lava', from: 40, to: 60, low: -10, high: -9 }] }), -5],
];

function overThere(data: LevelData, y: number, lives: number): ExploreRun {
  const run = new ExploreRun(starterFull, data, defaultTuning(), 'me');
  run.lives = lives;
  run.car.placeAt({ x: 50, y });
  return run;
}

const types = (run: ExploreRun) => run.step(NO_CONTROLS, STEP).map((event) => event.type);

/** How many steps go by before the danger gets the car. */
function stepsBefore(run: ExploreRun, says: string): number {
  for (let steps = 0; steps < 600; steps++) if (types(run).includes(says as never)) return steps;
  throw new Error(`never ${says}`);
}

/** Blown up by a robot in the very step the danger would have got it. */
function blownUpThen(says: string, data: LevelData, y: number, lives: number): { run: ExploreRun; seen: string[] } {
  const steps = stepsBefore(overThere(data, y, lives), says);
  const run = overThere(data, y, lives);
  for (let i = 0; i < steps; i++) types(run);
  vi.spyOn(run.robots, 'step').mockImplementationOnce((_dt, cars) => {
    cars[0]!.hurt(FATAL);
    return [];
  });
  return { run, seen: types(run) };
}

/** Seconds until it's over, and how it ended. */
function waitOut(run: ExploreRun): { seconds: number; end: string | undefined } {
  for (let steps = 1; steps < 600; steps++) {
    const end = types(run).find((type) => type === 'respawned' || type === 'livesGone');
    if (end) return { seconds: steps * STEP, end };
  }
  return { seconds: Infinity, end: undefined };
}

describe.each(DANGERS)('blown up while %s', (_name, says, data, y) => {
  it('costs one life, and the car is gone for the full three seconds', () => {
    const { run, seen } = blownUpThen(says, data, y, LIVES);
    expect(seen.filter((type) => type === 'wrecked' || type === 'respawned')).toEqual(['wrecked']);
    expect(run.lives).toBe(LIVES - 1);
    expect(run.wrecked).toBe(true);
    const { seconds, end } = waitOut(run);
    expect(end).toBe('respawned');
    expect(seconds).toBeCloseTo(WRECK_SECONDS, 1);
    expect(run.lives).toBe(LIVES - 1);
  });

  it('on the last life, asks to start the level again', () => {
    const { run } = blownUpThen(says, data, y, 1);
    expect(run.lives).toBe(0);
    const { seconds, end } = waitOut(run);
    expect(end).toBe('livesGone');
    expect(seconds).toBeCloseTo(WRECK_SECONDS, 1);
  });
});

describe('coming back at the flag', () => {
  const boosting = () => {
    const run = new ExploreRun(starterFull, QUIET_HILLS, defaultTuning(), 'me', 1);
    for (let i = 0; i < 60; i++) run.step(NO_CONTROLS, STEP);
    for (let i = 0; i < 10; i++) run.step({ ...NO_CONTROLS, boost: true }, STEP);
    expect(run.car.isBoosting()).toBe(true);
    return run;
  };

  it('stops a boost, so the car stays where it was put', () => {
    const run = boosting();
    run.backToCheckpoint();
    const { x } = run.car.pose();
    expect(run.car.isBoosting()).toBe(false);
    for (let i = 0; i < 60; i++) run.step(NO_CONTROLS, STEP);
    expect(Math.abs(run.car.pose().x - x)).toBeLessThan(0.5);
  });

  it('has the booster charged and ready', () => {
    const run = boosting();
    while (run.car.isBoosting()) run.step(NO_CONTROLS, STEP);
    run.step(NO_CONTROLS, STEP);
    expect(run.car.boostCharge()).toBeLessThan(0.5);
    run.backToCheckpoint();
    expect(run.car.boostCharge()).toBe(1);
  });

  it('but turning back over leaves the boost as it was', () => {
    const run = boosting();
    run.car.flipUpright();
    expect(run.car.isBoosting()).toBe(true);
  });
});
