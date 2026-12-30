/**
 * Rope bridges on their own (Stage 61): they hold whatever drives, walks or
 * flies onto them, dip more under more weight, and settle again. And the
 * water underneath: a dip, a splash, and back to the last flag.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { BRIDGE, LOWEST_DECK, deckAt } from '../../shared/sim/bridges.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import type { Prey } from '../../shared/sim/robots/index.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';

const FROM = 20;
const TO = 36;
const MIDDLE = (FROM + TO) / 2;
const right: RunControls = { ...NO_CONTROLS, right: true };

const levelWith = (to: number) => {
  const b = new LevelBuilder('whispering-woods', -12, 0, 'grass');
  b.road([[FROM, 0]]).flag('start', 0);
  b.valley(to - FROM, 0, 6);
  b.bridge({ id: 'test', from: [FROM, 0], to: [to, 0] }).water({ id: 'pool', from: FROM, to, y: -3 });
  b.road([[to + 44, 0]]).finish(6);
  return b.build();
};
const level = levelWith(TO);

const newRun = (build: Build = bare) => new ExploreRun(build, level, defaultTuning(), 'me');
const deck = (run: ExploreRun, x = MIDDLE) => deckAt(run.bridges.bridges[0]!, x)!;

function play(run: ExploreRun, controls: RunControls, seconds: number, each?: () => void): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds && !run.finished; t += STEP) {
    events.push(...run.step(controls, STEP));
    each?.();
  }
  return events;
}

/** How low the middle hangs once `build` has stood there a while. */
function dipUnder(build: Build): number {
  const run = newRun(build);
  run.car.placeAt({ x: MIDDLE, y: 0.9 });
  play(run, NO_CONTROLS, 6);
  return -deck(run);
}

const paddles: Build = { ...starterFull, parts: { ...starterFull.parts, rearAxle: 'paddle', frontAxle: 'paddle' } };
const hovering: Build = { ...starterFull, parts: { ...starterFull.parts, rearAxle: 'hover', frontAxle: 'hover' } };
const spiked: Build = { ...starterFull, parts: { ...starterFull.parts, rearAxle: 'spikes', frontAxle: 'spikes' } };
const walker = switchBody(starterFull, 'walker');
const heli = switchBody(starterFull, 'helicopter');

describe('crossing', () => {
  const builds: [string, Build][] = [['bare', bare], ['full', starterFull], ['heaviest', heavyOneEngine], ['paddle', paddles], ['spiked', spiked], ['hovering', hovering], ['walking', walker]];

  it.each(builds)('a %s vehicle gets over, driving in from the flag', (_name, build) => {
    const run = newRun(build);
    const events = play(run, right, 30);
    expect(run.finished).toBe(true);
    expect(events.some((e) => e.type === 'splashed')).toBe(false);
  });

  it.each(builds)('a %s vehicle that stops in the middle is held up, and gets going again', (_name, build) => {
    const run = newRun(build);
    run.car.placeAt({ x: MIDDLE, y: 0.9 });
    play(run, NO_CONTROLS, 5, () => expect(run.car.pose().y).toBeGreaterThan(-LOWEST_DECK));
    expect(run.stuck).toBe(false);
    play(run, right, 30);
    expect(run.finished).toBe(true);
  });

  it.each(builds)('a %s vehicle can go back the other way', (_name, build) => {
    const run = newRun(build);
    run.car.placeAt({ x: MIDDLE, y: 0.9 });
    play(run, NO_CONTROLS, 2);
    play(run, { ...NO_CONTROLS, left: true }, 12);
    expect(run.car.pose().x).toBeLessThan(FROM);
  });

  it('holds a helicopter that lands on it, and lets it take off', () => {
    const run = newRun(heli);
    run.car.placeAt({ x: MIDDLE, y: 5 });
    play(run, NO_CONTROLS, 8);
    expect(Math.abs(run.car.pose().y - deck(run))).toBeLessThan(BRIDGE.touchHeight);
    play(run, { ...NO_CONTROLS, lift: true }, 3);
    expect(run.car.pose().y).toBeGreaterThan(3);
  });

  it('holds a heavy car dropped on it from high up', () => {
    const run = newRun(heavyOneEngine);
    run.car.placeAt({ x: MIDDLE, y: 9 });
    const events = play(run, NO_CONTROLS, 5);
    expect(events.some((e) => e.type === 'splashed')).toBe(false);
    expect(run.car.pose().y).toBeGreaterThan(-LOWEST_DECK);
  });
});

describe('sagging and swaying', () => {
  it('hangs down in the middle, and is level with both banks', () => {
    const run = newRun();
    expect(deck(run)).toBeCloseTo(-BRIDGE.sag, 1);
    expect(deck(run, FROM)).toBeCloseTo(0, 5);
    expect(deck(run, TO)).toBeCloseTo(0, 5);
  });

  it('dips more under a heavier vehicle', () => {
    const light = dipUnder(bare);
    const heavy = dipUnder(heavyOneEngine);
    expect(light).toBeGreaterThan(BRIDGE.sag + 0.15);
    expect(heavy).toBeGreaterThan(light + 0.15);
    expect(heavy).toBeLessThanOrEqual(LOWEST_DECK);
  });

  it('goes on swaying after a car has gone, then settles', () => {
    const swaying = newRun(starterFull);
    swaying.car.placeAt({ x: MIDDLE, y: 0.9 });
    play(swaying, NO_CONTROLS, 3);
    swaying.car.placeAt({ x: 60, y: 1 });
    const range = (seconds: number) => {
      const heights: number[] = [];
      play(swaying, NO_CONTROLS, seconds, () => heights.push(deck(swaying)));
      return Math.max(...heights) - Math.min(...heights);
    };
    expect(range(1.2)).toBeGreaterThan(0.2);
    play(swaying, NO_CONTROLS, 5);
    expect(range(3)).toBeLessThan(3 * BRIDGE.breeze);
  });

  it('dips under the other player too, and further under both', () => {
    const friend = { id: 'p2', x: MIDDLE, y: 0.5, alive: () => true } as unknown as Prey;
    const alone = newRun(starterFull);
    alone.partners = [friend];
    play(alone, NO_CONTROLS, 4);
    const one = -deck(alone);
    expect(one).toBeGreaterThan(BRIDGE.sag + 0.15);
    alone.car.placeAt({ x: MIDDLE + 1, y: 0.9 });
    play(alone, NO_CONTROLS, 4);
    expect(-deck(alone)).toBeGreaterThan(one + 0.1);
    expect(alone.car.pose().y).toBeGreaterThan(-LOWEST_DECK);
  });

  it('takes no notice of a helicopter flying over, or someone underneath', () => {
    for (const y of [4, -2]) {
      const run = newRun();
      run.partners = [{ id: 'p2', x: MIDDLE, y, alive: () => true } as unknown as Prey];
      play(run, NO_CONTROLS, 3);
      expect(-deck(run)).toBeLessThan(BRIDGE.sag + 2 * BRIDGE.breeze);
    }
  });
});

it.each([4, 13, 34, 60])('a bridge %i m long is steady: it dips under a car, never further than it should, and settles', (length) => {
  const run = new ExploreRun(heavyOneEngine, levelWith(FROM + length), defaultTuning(), 'me');
  const lowest: number[] = [];
  play(run, right, 40, () => lowest.push(Math.min(...run.bridges.bridges[0]!.deck.map((joint) => joint.y))));
  expect(run.finished).toBe(true);
  expect(Math.min(...lowest)).toBeGreaterThanOrEqual(-LOWEST_DECK);
  expect(lowest.at(-1)).toBeCloseTo(-BRIDGE.sag, 0);
});

describe('the water', () => {
  it('puts you back at the last flag, not wrecked', () => {
    const run = newRun();
    run.car.placeAt({ x: MIDDLE, y: -2.6 });
    const events = play(run, NO_CONTROLS, 1);
    expect(events.map((e) => e.type)).toEqual(['splashed', 'respawned']);
    expect(run.wrecked).toBe(false);
    expect(run.car.pose().x).toBeCloseTo(0, 0);
  });
});
