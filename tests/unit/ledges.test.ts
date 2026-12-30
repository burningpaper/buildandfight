/**
 * The ledges the caches lie on (sim/ledges.ts): there for whoever comes to
 * them, and for everybody else not there at all.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { ledgeAt } from '../../shared/level/sections/ledges.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { QUIET_HILLS, starterFull } from '../support/physicsHarness.ts';
import { heli, rusher, walker, fly } from '../support/pilots.ts';
import { STEP, play } from '../support/play.ts';

const FOOT = 40;
const { ledge, cache } = ledgeAt('ledge', [FOOT, 0]);
const plain: LevelData = {
  ...QUIET_HILLS,
  chains: [{ id: 'main', points: [[-60, 20], [-60, 0], [160, 0], [160, 20]] }],
  strokes: [], earth: [], rocks: [], chests: [], caches: [], trees: [], robots: [], fights: undefined, gate: null,
  checkpoints: [{ id: 'start', x: 0, y: 0 }],
  bounds: { left: -60, right: 160, bottom: -20 },
};
const withLedge: LevelData = { ...plain, ledges: [ledge] };
const start = (level: LevelData, build: Build, x = 0, y = 1.2) => {
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  run.car.placeAt({ x, y });
  return run;
};
const BODIES: [string, Build][] = [['car', starterFull], ['helicopter', heli], ['walking robot', walker]];

describe.each(BODIES)('a ledge and a %s', (_name, build) => {
  it('is nothing at all to one that drives past below', () => {
    const [one, other] = [start(plain, build), start(withLedge, build)];
    for (let t = 0; t < 14; t += STEP) {
      one.step(rusher(one), STEP);
      other.step(rusher(other), STEP);
    }
    expect(one.car.pose().x).toBeGreaterThan(FOOT);
    expect(other.car.pose()).toEqual(one.car.pose());
  });

  it('carries one that comes back to its foot, and lets it down again', () => {
    const run = start(withLedge, build, FOOT + 5);
    const over = () => run.car.rotor !== null && run.car.rotor.heightAboveGround() < 1;
    play(run, () => ({ ...NO_CONTROLS, left: run.car.pose().x > cache[0], ...fly(over()) }), 15, () => run.car.pose().x <= cache[0]);
    expect(run.car.pose().y).toBeGreaterThan(cache[1]);
    play(run, () => ({ ...NO_CONTROLS, right: true, down: true }), 15, () => run.car.pose().x > FOOT + 6);
    expect(run.car.pose().x).toBeGreaterThan(FOOT + 6);
    expect(run.car.pose().y).toBeLessThan(2);
  });

  it('holds one that comes down on it, but not one on its way past', () => {
    const above = { x: cache[0], y: cache[1] + 2.5 };
    const landing = start(withLedge, build, above.x, above.y);
    play(landing, () => NO_CONTROLS, 3);
    expect(landing.car.pose().y).toBeGreaterThan(cache[1]);
    const passing = start(withLedge, build, above.x, above.y);
    play(passing, () => ({ ...NO_CONTROLS, right: true }), 4);
    expect(passing.car.pose().y).toBeLessThan(cache[1]);
  });

  it('never traps one put down in the middle of it', () => {
    // As by the "stuck" button, with the flag under the ledge.
    const level = { ...withLedge, checkpoints: [{ id: 'under', x: FOOT - 3, y: 0 }] };
    const run = new ExploreRun(build, level, defaultTuning(), 'me');
    run.car.placeAt({ x: FOOT + 5, y: 1.2 });
    play(run, () => ({ ...NO_CONTROLS, left: true }), 6, () => run.car.pose().x < FOOT - 4);
    run.backToCheckpoint();
    play(run, () => ({ ...NO_CONTROLS, right: true, lift: true }), 8, () => run.car.pose().x > FOOT + 6);
    expect(run.car.pose().x).toBeGreaterThan(FOOT + 6);
  });
});
