/**
 * Platforms that move. The rule that matters most is the one Clankosaurus
 * taught us: whatever moves, nobody is ever pushed through the floor.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import type { LevelData, LevelMotion, LevelMover } from '../../shared/level/types.ts';
import { ExploreRun, type RunControls } from '../../shared/sim/exploreRun.ts';
import { MOVER, motionAt } from '../../shared/sim/movers.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { QUIET_HILLS, bare, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, P2_SAW_FLYER, heli, walker } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const BODIES: [string, Build][] = [['a bare car', bare], ['a car', starterFull], ["Player 1's car", P1_SAW_CAR], ['a helicopter', heli], ["Player 2's helicopter", P2_SAW_FLYER], ['a walker', walker]];

const flat = (half: number): LevelMover['top'] => [[-half, 0], [half, 0]];
const platform = (motion: LevelMotion, half = 6): LevelMover => ({ id: 'ride', look: 'wagon', top: flat(half), motion });

/** Level ground at 0, all along, unless told otherwise. */
function place(movers: LevelMover[], ground: [number, number][][] = [[[-200, 0], [200, 0]]]): LevelData {
  return {
    ...QUIET_HILLS,
    id: 'train-yard',
    chains: ground.map((points, i) => ({ id: `ground-${i}`, points })),
    strokes: [],
    rocks: [],
    chests: [], caches: [],
    trees: [],
    fights: undefined,
    checkpoints: [{ id: 'start', x: 0, y: 0 }],
    gate: null,
    bounds: { left: -200, right: 200, bottom: -60 },
    movers,
  };
}

const start = (build: Build, level: LevelData, at: { x: number; y: number }) => {
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  run.car.placeAt(at);
  return run;
};

/** Set down gently on the first platform, going at its speed: how anyone gets on by driving. */
function aboard(build: Build, level: LevelData): ExploreRun {
  const run = start(build, level, { x: 0, y: 1.2 });
  run.step(NO_CONTROLS, STEP);
  const { x, y, vx, vy } = run.movers.movers[0]!;
  run.car.placeAt({ x, y: y + 1.1 });
  for (const body of run.car.bodies()) body.setLinearVelocity({ x: vx, y: vy });
  return run;
}

function hold(run: ExploreRun, seconds: number, controls: Partial<RunControls> = {}, each?: () => void) {
  for (let t = 0; t < seconds; t += STEP) {
    run.step({ ...NO_CONTROLS, ...controls }, STEP);
    each?.();
  }
}

const TRAIN: LevelMotion = { kind: 'loop', from: [-100, 5], to: [100, 5], speed: 6 };
const LIFT: LevelMotion = { kind: 'shuttle', stops: [[0, 1], [0, 13]], travel: 4, wait: 2 };
const SWING: LevelMotion = { kind: 'swing', pivot: [0, 24], length: 18, degrees: 25, period: 7 };

describe('where a platform is', () => {
  it('goes round to the start again', () => {
    expect(motionAt(TRAIN, 0)).toEqual({ x: -100, y: 5 });
    expect(motionAt(TRAIN, 10).x).toBeCloseTo(-40);
    expect(motionAt(TRAIN, 200 / 6 + 1).x).toBeCloseTo(-94);
  });

  it('waits at each stop and comes back', () => {
    expect(motionAt(LIFT, 1).y).toBe(1);
    expect(motionAt(LIFT, 4).y).toBeCloseTo(7);
    expect(motionAt(LIFT, 7).y).toBeCloseTo(13);
    expect(motionAt(LIFT, 12.5).y).toBeCloseTo(1);
    const three: LevelMotion = { kind: 'shuttle', stops: [[0, 0], [5, 0], [5, 9]], travel: 1, wait: 1 };
    expect([1, 3, 5, 7, 9].map((t) => motionAt(three, t - 0.5))).toEqual([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 9 }, { x: 5, y: 0 }, { x: 0, y: 0 }]);
  });

  it('is just as exact by a clock that has been running for years', () => {
    const now = 1_800_000_000;
    for (const motion of [TRAIN, LIFT, SWING]) {
      const [a, b] = [motionAt(motion, now), motionAt(motion, now + STEP)];
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.3);
    }
  });
});

describe.each(BODIES)('%s', (_name, build) => {
  it('rides a train without sliding', () => {
    const run = aboard(build, place([platform({ ...TRAIN, start: 80 })]));
    hold(run, 1.5);
    const mover = run.movers.movers[0]!;
    const from = run.car.pose().x - mover.x;
    hold(run, 5);
    expect(run.movers.under(run.car.pose().x, run.car.pose().y)).toBe(mover);
    expect(Math.abs(run.car.pose().x - mover.x - from)).toBeLessThan(0.5);
    expect(run.car.pose().x).toBeGreaterThan(10);
  });

  it('can drive along a moving train, both ways', () => {
    for (const way of ['left', 'right'] as const) {
      const run = aboard(build, place([platform({ ...TRAIN, start: 80 }, 60)]));
      hold(run, 1);
      const from = run.car.pose().x - run.movers.movers[0]!.x;
      hold(run, 2.5, { [way]: true, lift: true });
      const moved = run.car.pose().x - run.movers.movers[0]!.x - from;
      expect(way === 'right' ? moved : -moved).toBeGreaterThan(4);
      expect(run.car.pose().y).toBeGreaterThan(5);
    }
  });

  it('stays on a lift, up and down', () => {
    const run = start(build, place([platform(LIFT)]), { x: 0, y: 2.4 });
    let highest = 0;
    hold(run, 24, {}, () => {
      const { x, y } = run.car.pose();
      highest = Math.max(highest, y);
      const lift = run.movers.movers[0]!;
      expect(y - lift.y).toBeGreaterThan(0);
      expect(y - lift.y).toBeLessThan(2);
      expect(Math.abs(x)).toBeLessThan(1);
    });
    expect(highest).toBeGreaterThan(13);
  });

  it('stays on a swinging platform', () => {
    const run = aboard(build, place([platform(SWING, 5)], [[[-200, -30], [200, -30]]]));
    hold(run, 21, {}, () => expect(run.car.pose().y).toBeGreaterThan(5));
  });

  it('is never squashed: a platform coming down on it passes through', () => {
    // Down to the ground, and below it, onto something parked underneath.
    const down: LevelMotion = { kind: 'shuttle', stops: [[0, 12], [0, -1]], travel: 1.5, wait: 0.5 };
    for (const x of [-7, -5, -1, 0, 3, 6]) {
      const run = start(build, place([platform(down)]), { x, y: 1.2 });
      hold(run, 12, {}, () => expect(run.car.pose().y).toBeGreaterThan(0));
      expect(run.wrecked).toBe(false);
    }
  });

  it('is never pushed through a wall, or the floor, by a train', () => {
    const wall: [number, number][] = [[-200, 0], [20, 0], [20, 30]];
    for (const deck of [0.3, 0.8, 1.5, 2.5]) {
      const run = start(build, place([platform({ kind: 'loop', from: [-40, deck], to: [60, deck], speed: 9, start: 10 })], [wall]), { x: 15, y: 1.2 });
      hold(run, 14, { right: true }, () => {
        expect(run.car.pose().y).toBeGreaterThan(0);
        expect(run.car.pose().x).toBeLessThan(20);
      });
    }
  });
});

describe('riding along', () => {
  it("tells the other players which one I'm on, and where on it", () => {
    const run = aboard(starterFull, place([platform({ ...TRAIN, start: 60 })]));
    hold(run, 1);
    const { ride } = run.asSeen();
    const { x, y } = run.car.at();
    expect(ride!.id).toBe('ride');
    expect(run.movers.placeOf(ride!)!.x).toBeCloseTo(x);
    expect(run.movers.placeOf(ride!)!.y).toBeCloseTo(y);
    hold(run, 1);
    expect(run.movers.placeOf(ride!)!.x).toBeCloseTo(x + TRAIN.speed, 1);
  });

  it('says nothing on solid ground', () => {
    const run = start(starterFull, place([platform(TRAIN)]), { x: 0, y: 1.2 });
    hold(run, 1);
    expect(run.asSeen()).not.toHaveProperty('ride');
  });
});

describe('the shared clock', () => {
  const level = place([platform(TRAIN), { ...platform(LIFT), id: 'lift' }]);
  const now = 1_800_000_000;

  it('puts every platform in the same place on both devices, however long each has been playing', () => {
    const early = start(starterFull, level, { x: 0, y: 1.2 });
    const late = start(heli, level, { x: 0, y: 1.2 });
    hold(early, 5);
    for (let t = 0; t < 6; t += STEP) {
      // One device's clock is a tenth of a second out, and its frames come in lumps.
      early.keepTime(now + t);
      late.keepTime(now + Math.floor(t * 20) / 20);
      early.step(NO_CONTROLS, STEP);
      late.step(NO_CONTROLS, STEP);
    }
    early.movers.movers.forEach((mover, i) => {
      const other = late.movers.movers[i]!;
      expect(Math.hypot(mover.x - other.x, mover.y - other.y)).toBeLessThan(0.6);
    });
  });

  it('drifts back gently when it is a little out, and nobody falls off', () => {
    const run = aboard(starterFull, place([platform({ ...TRAIN, start: 60 })]));
    hold(run, 1);
    for (let t = run.movers.time; t < 8; t += STEP) {
      expect(run.keepTime(t + 0.8)).toEqual([]);
      hold(run, STEP / 2);
      expect(Math.abs(run.movers.movers[0]!.vx)).toBeLessThan(TRAIN.speed * (1 + MOVER.mostHurry) + 0.01);
    }
    expect(run.movers.under(run.car.pose().x, run.car.pose().y)).not.toBeNull();
  });

  it('once the clock has gone quiet, keeps its own time again', () => {
    const run = start(starterFull, place([platform(TRAIN)]), { x: 0, y: 1.2 });
    hold(run, 1);
    run.keepTime(run.movers.time + 0.5);
    hold(run, MOVER.heedS + 0.1);
    const { time } = run.movers;
    let seconds = 0;
    hold(run, 10, {}, () => (seconds += STEP));
    expect(run.movers.time - time).toBeCloseTo(seconds, 5);
  });

  it('after a long sleep, puts whoever was riding back at the flag', () => {
    const run = aboard(starterFull, place([platform({ ...TRAIN, start: 80 })]));
    hold(run, 1);
    expect(run.keepTime(now)).toEqual([{ type: 'respawned' }]);
    expect(run.car.pose().x).toBe(0);
  });
});

it('a drop puts you back at the flag, not wrecked', () => {
  const level = { ...place([], [[[-200, 0], [10, 0], [10, -20], [40, -20]]]), drops: [{ id: 'gap', from: 10, to: 40, y: -3 }] };
  const run = start(starterFull, level, { x: 0, y: 1.2 });
  const seen: string[] = [];
  for (let t = 0; t < 4; t += STEP) seen.push(...run.step({ ...NO_CONTROLS, right: true }, STEP).map((e) => e.type));
  expect(seen).toContain('dropped');
  expect(seen).not.toContain('wrecked');
});

it('a car on its roof on a moving train turns itself over', () => {
  const run = start(bare, place([platform({ ...TRAIN, start: 60 }, 20)]), { x: -40, y: 7 });
  for (const body of run.car.bodies()) body.setTransform(body.getPosition(), Math.PI);
  hold(run, 6);
  expect(Math.cos(run.car.pose().angle)).toBeGreaterThan(0.9);
});
