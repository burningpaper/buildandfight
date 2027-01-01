/**
 * Crystal Caverns (level 16), checked without a screen: everybody gets across
 * every chasm with starter parts, nobody is hurt by a fall or ever stuck,
 * the carts come round often, and spikes warn before they drop.
 * The carts themselves are tried in mine-carts.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { CART, sampleRails } from '../../shared/level/sections/mine.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { CAVERNS, CRYSTAL_CAVERNS } from '../../shared/level/world2/crystalCaverns.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { SPIKE, STOP_GATE, gateOpen, spikeAt } from '../../shared/sim/twists/crystalCaverns.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, fly, heli, walker } from '../support/pilots.ts';
import { STEP, play } from '../support/play.ts';
import { ALL_SORTS, toldIn } from '../support/twistRun.ts';

const LEVEL = CRYSTAL_CAVERNS!;
const MINE = LEVEL.mine!;
const QUIET: LevelData = { ...LEVEL, robots: [], fights: undefined };
const EVERYONE = { ...ALL_SORTS, "Player 1's car": P1_SAW_CAR };
const LINES = Object.entries(CAVERNS);

const still = (): RunControls => NO_CONTROLS;
const right = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, right: true, ...(run.car.rotor ? fly(run.car.rotor.heightAboveGround() < 2) : {}) });
const count = (events: ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;
const start = (build: Build, flag = 0, level = QUIET) => new ExploreRun(build, level, defaultTuning(), 'me', flag);
const putAt = (x: number, y: number, build: Build = starterFull) => {
  const run = start(build);
  run.car.placeAt({ x, y });
  return run;
};

describe('getting through', () => {
  it.each(Object.entries(EVERYONE))('%s that only holds Right reaches the gate, and never falls more than now and then', (_name, build) => {
    const run = start(build);
    const { events } = play(run, right, 300);
    expect(run.finished).toBe(true);
    expect(count(events, 'dropped')).toBeLessThanOrEqual(3);
    expect(count(events, 'wrecked')).toBe(0);
  });

  it.each(Object.entries({ 'a bare car': bare, 'the starter car': starterFull, 'a heavy car': heavyOneEngine, 'a walking robot': walker, 'a helicopter': heli }))('%s, from a standstill at any flag and at any moment, gets to the next', (_name, build) => {
    for (let flag = 0; flag < QUIET.checkpoints.length - 1; flag++) {
      for (const wait of [0, 1.3, 2.7]) {
        const run = start(build, flag);
        play(run, still, wait);
        const { events } = play(run, right, 45, (seen) => count(seen, 'checkpoint') > 0);
        expect(count(events, 'checkpoint'), `${QUIET.checkpoints[flag]!.id} after ${wait} s`).toBeGreaterThan(0);
      }
    }
  });

  it('holds the prize chest about two thirds along', () => {
    const [chest] = LEVEL.chests;
    expect(chest!.part).toBe('lamp');
    expect(chest!.x / LEVEL.gate!.x).toBeGreaterThan(0.58);
    expect(chest!.x / LEVEL.gate!.x).toBeLessThan(0.72);
  });
});

describe('the carts', () => {
  it.each(LINES)('on the %s line never touch, and never pull too hard', (_name, { line: { id, marks } }) => {
    const way = sampleRails(marks);
    for (let i = 2; i < way.length; i++) {
      const pull = (k: 0 | 1) => (way[i]![k] - 2 * way[i - 1]![k] + way[i - 2]![k]) * 400;
      expect(Math.abs(pull(0)), `at ${way[i]![0]}`).toBeLessThan(7);
      expect(pull(1), `at ${way[i]![0]}`).toBeGreaterThan(-9);
    }
    const carts = QUIET.movers!.filter((mover) => mover.id.startsWith(`${id}-`));
    expect(marks.at(-1)!.t / carts.length).toBeGreaterThanOrEqual(CART.apart);
  });

  it('are never long in coming', () => {
    const run = start(bare);
    const shut = new Map(MINE.lines.map(({ id }) => [id, 0]));
    for (let t = 0; t < 30; t += STEP) {
      run.step(NO_CONTROLS, STEP);
      for (const line of MINE.lines) {
        const waited = gateOpen(line, run.movers.movers) ? 0 : shut.get(line.id)! + STEP;
        shut.set(line.id, waited);
        expect(waited, line.id).toBeLessThan(5);
      }
    }
  });

  it.each(LINES)('a fall from the %s line is back at the flag, unharmed', (_name, { from, to, deckAt }) => {
    for (const share of [0.25, 0.5, 0.75]) {
      const x = from + (to - from) * share;
      const run = putAt(x, deckAt(x) - 2.5);
      const { events } = play(run, still, 6, (seen) => count(seen, 'dropped') > 0);
      expect(count(events, 'dropped')).toBe(1);
      expect(count(events, 'hurt') + count(events, 'wrecked')).toBe(0);
    }
  });

  it('a stop gate lets nobody over the edge till there is a cart to land on, however fast they come', () => {
    const { first } = CAVERNS;
    for (let wait = 0; wait < CART.apart; wait += 0.4) {
      const run = putAt(first.from - 30, 1);
      play(run, still, wait);
      play(run, (r) => ({ ...right(r), boost: true }), 30, () => run.car.pose().x > first.from);
      const { x } = run.car.pose();
      expect(run.movers.movers.some((cart) => Math.abs(cart.x - x) < CART.length / 2), `after ${wait} s`).toBe(true);
      expect(count(play(run, right, 30, () => run.car.pose().x > first.to).events, 'dropped')).toBe(0);
    }
  });

  it('nobody backs off the platform they have just got to', () => {
    const { first } = CAVERNS;
    const run = putAt(first.to + 9, first.toY + 1);
    const { events } = play(run, () => ({ ...NO_CONTROLS, left: true }), 8);
    expect(count(events, 'dropped')).toBe(0);
  });
});

describe('robots that come aboard', () => {
  it('a Boingo under the slow line jumps on beside you', () => {
    const { slow } = CAVERNS;
    const run = new ExploreRun(starterFull, LEVEL, defaultTuning(), 'me', LEVEL.checkpoints.findIndex(({ id }) => id === 'slow-cart'), [], [], 1, 'easy');
    let aboard = false;
    play(run, right, 40, () => {
      aboard ||= run.robots.robots.some((r) => r.kind === 'boingo' && r.lift === 0 && r.x > slow.from && r.x < slow.to && Math.abs(r.y - slow.deckAt(r.x)) < 0.1);
      return aboard;
    });
    expect(aboard).toBe(true);
  });
});

describe('crystal spikes', () => {
  const [spike] = MINE.spikes;

  it('glow and shake before they fall, and grow back', () => {
    const phases: string[] = [];
    for (let t = 0; t < spike!.every; t += STEP) {
      const { shaking, fallen } = spikeAt(spike!, t);
      const phase = fallen === null ? 'gone' : fallen > 0 ? 'falling' : shaking > 0 ? 'shaking' : 'quiet';
      if (phases.at(-1) !== phase) phases.push(phase);
    }
    expect(phases).toEqual(['gone', 'quiet', 'shaking', 'falling']);
    expect(SPIKE.warning).toBeGreaterThanOrEqual(1);
  });

  it('say so, hit whoever stays underneath once, and miss whoever keeps clear', () => {
    const wait = (x: number) => play(putAt(x, spike!.bottom + 1), still, spike!.every + 1).events;
    const under = wait(spike!.x);
    expect(toldIn(under)).toEqual(expect.arrayContaining(['spikeLoose', 'spikeHit', 'spikeBroke']));
    expect(count(under, 'hurt')).toBe(1);
    expect(count(wait(spike!.x - 6), 'hurt')).toBe(0);
  });

  it('never hang over a flag, a chest or a stop gate', () => {
    for (const { x } of MINE.spikes) {
      for (const place of [...LEVEL.checkpoints, ...LEVEL.chests]) expect(Math.abs(place.x - x)).toBeGreaterThan(6);
      for (const { from } of MINE.lines) expect(Math.abs(from[0] - STOP_GATE.room - x)).toBeGreaterThan(5);
    }
  });
});
