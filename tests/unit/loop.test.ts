/** Loop the loop (sim/loop.ts), on a test track: flat road with a loop on it. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { LOOP_ROAD, loopTheLoop, loopTrack, type LoopOptions } from '../../shared/level/sections/loops.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { switchBody } from '../../shared/rules/build.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { Loops } from '../../shared/sim/loop.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';
import { ALL_SORTS, runWithTwist, toldIn } from '../support/twistRun.ts';

const AFTER = 30;
/** It starts `runUp` metres before the loop: on its left, or on its right to go back through it. */
function track(options: Partial<LoopOptions> = {}, way: 1 | -1 = 1): LevelData {
  const b = new LevelBuilder('funfair-frenzy', -20, 0, 'grass').road([[0, 0]]);
  const loop = loopTheLoop(b, { id: 'loop', after: AFTER + 20, ...options });
  const runUp = options.runUp ?? LOOP_ROAD.runUp;
  return b.flag('start', loop.x - way * runUp).endWall(12).build();
}

interface Trip { told: string[]; passed: boolean; top: number; speedOut: number; run: ExploreRun }

/** Holds the way on until it's well past the loop. `each` may change what's held. */
function drive(build: Build, level: LevelData, way: 1 | -1 = 1, seconds = 30, each?: (run: ExploreRun, t: number) => Partial<RunControls>): Trip {
  const loops = new Loops(level.loops);
  const run = runWithTwist(build, level, { after: (ctx) => loops.after(ctx), reset: () => loops.reset() });
  const { x } = level.loops![0]!;
  const trip: Trip = { told: [], passed: false, top: 0, speedOut: 0, run };
  for (let t = 0; t < seconds && !trip.passed; t += STEP) {
    const low = run.car.rotor !== null && run.car.at().y < 1.8;
    const events = run.step({ ...NO_CONTROLS, right: way === 1, left: way === -1, lift: low, ...each?.(run, t) }, STEP);
    const told = toldIn(events);
    if (told.length) trip.speedOut = run.car.pose().vx;
    trip.told.push(...told);
    trip.top = Math.max(trip.top, run.car.at().y);
    trip.passed = (run.car.at().x - x) * way > 14;
    // Driving, it's always the right way up: no loop ever tips anyone over.
    if (!loops.riding) expect(Math.abs(run.car.lean())).toBeLessThan(1);
  }
  return trip;
}

describe('a loop', () => {
  const level = track();

  it.each(Object.entries(ALL_SORTS))('carries %s right round from a standing start, both ways', (_, build) => {
    for (const way of [1, -1] as const) {
      const trip = drive(build, track({}, way), way);
      expect(trip.told).toEqual(['loopIn', 'loopRound']);
      expect(trip.passed).toBe(true);
      expect(trip.top).toBeGreaterThan(6.5);
      // Still driving, as fast as it went in.
      expect(trip.speedOut * way).toBeGreaterThan(7);
    }
  });

  it.each(Object.entries(ALL_SORTS))('never holds up %s for long, however short the run-up', (_, build) => {
    for (const way of [1, -1] as const) {
      const trip = drive(build, track({ runUp: 4 }, way), way);
      expect(trip.passed).toBe(true);
      expect(trip.told.filter((what) => what === 'loopMissed').length).toBeLessThanOrEqual(2);
    }
  });

  it('too slow, brings you back down the way you came, upright and unhurt', () => {
    // Lets go of everything once it's in the loop.
    let wentIn = false;
    const trip = drive(starterFull, track({ runUp: 5 }), 1, 12, (run) => {
      wentIn ||= run.car.at().x > 5;
      return { right: !wentIn };
    });
    expect(trip.told).toEqual(['loopIn', 'loopMissed']);
    expect(trip.speedOut).toBeLessThan(-5);
    const { x, y, angle } = trip.run.car.pose();
    expect(x).toBeLessThan(5);
    expect(y).toBeLessThan(1);
    expect(Math.abs(angle)).toBeLessThan(0.1);
    expect(trip.run.health.value).toBe(100);
  });

  it('slower still, lets you past along the road', () => {
    const trip = drive(starterFull, level, 1, 30, (run) => ({ right: run.car.pose().vx < 4 }));
    expect(trip.told).toEqual([]);
    expect(trip.passed).toBe(true);
    expect(trip.top).toBeLessThan(1.5);
  });

  it('that needs a booster is easy with one, and gets easier without', () => {
    const hard = track({ need: 1.15, runUp: 20 });
    expect(drive(starterFull, hard, 1, 30, (run) => ({ boost: run.car.at().x > 12 })).told).toEqual(['loopIn', 'loopRound']);
    const without = drive(starterFull, hard);
    expect(without.told).toEqual(['loopIn', 'loopMissed', 'loopIn', 'loopRound']);
  });

  it('lets a helicopter that is higher up fly by', () => {
    const trip = drive(switchBody(starterFull, 'helicopter'), level, 1, 30, (run) => ({ lift: run.car.at().y < 4 }));
    expect(trip.told).toEqual([]);
    expect(trip.passed).toBe(true);
  });

  it('never jerks: each step is no longer than the speed makes it', () => {
    let last: { x: number; y: number } | null = null;
    drive(starterFull, level, 1, 30, (run) => {
      const at = run.car.at();
      if (last) expect(Math.hypot(at.x - last.x, at.y - last.y)).toBeLessThan(0.3);
      last = at;
      return {};
    });
  });

  it('lets go of a car that is put back at its flag half way round', () => {
    let back = false;
    const trip = drive(starterFull, level, 1, 30, (run) => {
      if (!back && run.car.at().y > 7) {
        run.backToCheckpoint();
        back = true;
        expect(run.car.pose()).toMatchObject({ x: 0, angle: 0 });
      }
      return {};
    });
    expect(trip.told).toEqual(['loopIn', 'loopIn', 'loopRound']);
  });

  it('goes the same on every device, whatever its clock says', () => {
    const poses = [0, 1234.5].map((clock) => {
      const seen: unknown[] = [];
      drive(starterFull, level, 1, 8, (run) => {
        run.keepTime(clock);
        seen.push(run.car.pose());
        return {};
      });
      return seen;
    });
    expect(poses[0]).toEqual(poses[1]);
  });

  it('has a track to draw: a circle standing on the road', () => {
    const points = loopTrack(level.loops![0]!);
    const ys = points.map(([, y]) => y);
    expect(Math.min(...ys)).toBeCloseTo(0);
    expect(Math.max(...ys)).toBeCloseTo(10);
    expect(points[0]![0]).toBeCloseTo(points[points.length - 1]![0]);
  });
});
