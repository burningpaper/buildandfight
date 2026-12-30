/** The magnet: what it pulls, what it holds, what it leaves alone, and how it grips a train. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import type { LevelData, LevelMover } from '../../shared/level/types.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import type { RobotKind } from '../../shared/sim/robots/index.ts';
import { MAGNET } from '../../shared/sim/robots/magnet.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { QUIET_HILLS, bare, starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';

const withMagnet = (build: Build): Build => ({ ...build, parts: { ...build.parts, nose: 'magnet' } });
const magnetCar = withMagnet(bare);
const magnetFlyer = switchBody(withMagnet(starterFull), 'helicopter');

function flatRoad(extra: Partial<LevelData> = {}): LevelData {
  return {
    ...QUIET_HILLS,
    chains: [{ id: 'main', points: [[-60, 10], [-60, 0], [300, 0], [300, 10]] }],
    strokes: [], rocks: [], chests: [], caches: [], trees: [], robots: [], fights: undefined,
    checkpoints: [{ id: 'start', x: 0, y: 0 }],
    gate: { x: 290, y: 0 },
    bounds: { left: -60, right: 300, bottom: -20 },
    ...extra,
  };
}
const facing = (kind: RobotKind, x: number) => new ExploreRun(magnetCar, flatRoad({ robots: [{ id: kind, kind, x, y: 0.5 }] }), defaultTuning(), 'me');

function play(run: ExploreRun, seconds: number, controls: Partial<RunControls> = {}, each?: () => void): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...run.step({ ...NO_CONTROLS, ...controls }, STEP));
    each?.();
  }
  return events;
}
const seen = (events: ExploreEvent[], type: ExploreEvent['type']) => events.some((e) => e.type === type);

/** Plays until the magnet has the robot. */
function untilHeld(run: ExploreRun): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < 8 && run.robots.robots[0]!.gripped === 0; t += STEP) events.push(...run.step(NO_CONTROLS, STEP));
  expect(run.robots.robots[0]!.gripped).toBeGreaterThan(0);
  return events;
}

describe('small robots', () => {
  it('a Buzzbolt is pulled onto the poles, dizzy, and can hurt nobody while it hangs there', () => {
    const run = facing('buzzbolt', 8);
    untilHeld(run);
    const events = play(run, MAGNET.holdsSmall - 0.1);
    const robot = run.robots.robots[0]!;
    expect(seen(events, 'robotStunned')).toBe(true);
    expect(seen(events, 'hurt')).toBe(false);
    expect(robot.x - run.car.pose().x).toBeLessThan(2.8);
    expect(robot.lift + 2.5).toBeLessThan(1.3);
    expect(robot.health).toBeCloseTo(robot.maxHealth - MAGNET.clang);
  });

  it('a Zipbug flies in and bursts, without a bite', () => {
    const run = facing('zipbug', 8);
    untilHeld(run);
    const events = play(run, MAGNET.holdsSmall);
    expect(seen(events, 'robotDestroyed')).toBe(true);
    expect(seen(events, 'hurt')).toBe(false);
  });

  it('it drops off after a moment, and is left alone for a while', () => {
    const run = facing('buzzbolt', 8);
    untilHeld(run);
    play(run, MAGNET.holdsSmall + 0.1);
    let held = false;
    play(run, MAGNET.restSmall - 0.3, {}, () => (held ||= run.robots.robots[0]!.gripped > 0));
    expect(held).toBe(false);
  });

  it('one that is asleep, or behind the car, feels nothing', () => {
    const behind = facing('buzzbolt', -6);
    behind.robots.robots[0]!.state = 'awake';
    behind.step(NO_CONTROLS, STEP);
    expect(behind.robots.robots[0]!.gripped).toBe(0);
    const asleep = facing('zipbug', 30);
    play(asleep, 1);
    expect(asleep.robots.robots[0]!.gripped).toBe(0);
  });
});

describe('bigger robots', () => {
  it.each(['boingo', 'rumbleball', 'blockhead'] as const)('a %s is held where it stands, for a moment only', (kind) => {
    const run = facing(kind, 7);
    untilHeld(run);
    const { x } = run.robots.robots[0]!;
    play(run, MAGNET.holdsBig - 0.1);
    expect(run.robots.robots[0]!.x).toBe(x);
    expect(run.robots.robots[0]!.health).toBe(run.robots.robots[0]!.maxHealth);
    play(run, 0.3);
    let held = 0;
    play(run, MAGNET.restBig - 0.5, {}, () => (held += run.robots.robots[0]!.gripped > 0 ? 1 : 0));
    expect(held).toBe(0);
  });

  it('Snapjaw is too heavy', () => {
    const run = facing('snapjaw', 7);
    let held = false;
    play(run, 6, {}, () => (held ||= run.robots.robots[0]!.gripped > 0));
    expect(held).toBe(false);
  });
});

describe('without a magnet, and once wrecked', () => {
  it('nothing is ever held', () => {
    const run = new ExploreRun(bare, flatRoad({ robots: [{ id: 'z', kind: 'zipbug', x: 8, y: 0.5 }] }), defaultTuning(), 'me');
    let held = false;
    play(run, 5, {}, () => (held ||= run.robots.robots[0]!.gripped > 0));
    expect(held).toBe(false);
  });

  it('a robot goes home, let go, when the car comes back from a wreck', () => {
    const run = facing('buzzbolt', 8);
    untilHeld(run);
    run.wreck();
    for (let t = 0; t < 4 && !seen(run.step(NO_CONTROLS, STEP), 'respawned'); t += STEP);
    expect(run.robots.robots[0]!.x).toBeGreaterThan(7.5);
  });
});

describe('health pickups', () => {
  const dropAt = (build: Build, x: number) => {
    const run = new ExploreRun(build, flatRoad(), defaultTuning(), 'me');
    play(run, 0.5);
    run.robots.pickups.push({ id: 'snack', x, y: 0 });
    return seen(play(run, 2), 'pickupTaken');
  };
  it('fly to a magnet that is standing still', () => expect(dropAt(magnetCar, 7)).toBe(true));
  it('stay where they are without one, or out of its reach', () => {
    expect(dropAt(bare, 7)).toBe(false);
    expect(dropAt(magnetCar, MAGNET.reach + 2)).toBe(false);
  });
});

describe('gripping trains', () => {
  const wagon: LevelMover = { id: 'wagon', look: 'wagon', top: [[-10, 0], [10, 0]], motion: { kind: 'loop', from: [0, 3], to: [200, 3], speed: 6 } };
  function aboard(build: Build): ExploreRun {
    const run = new ExploreRun(build, flatRoad({ movers: [wagon] }), defaultTuning(), 'me');
    run.step(NO_CONTROLS, STEP);
    run.car.placeAt({ x: run.movers.movers[0]!.x, y: 4.1 });
    for (const body of run.car.bodies()) body.setLinearVelocity({ x: 6, y: 0 });
    play(run, 1);
    return run;
  }
  /** How far along the wagon a shove moves it. */
  const shoved = (build: Build) => {
    const run = aboard(build);
    const along = () => run.car.pose().x - run.movers.movers[0]!.x;
    const before = along();
    run.takeBlow({ kind: 'shove', vx: -6, vy: 2 });
    play(run, 1);
    return Math.abs(along() - before);
  };

  it('a shove that sends another car sliding only nudges it', () => {
    expect(shoved(magnetCar)).toBeLessThan(shoved(bare) * 0.5);
  });

  it('it can still drive off by itself, and a helicopter can still take off', () => {
    const car = aboard(magnetCar);
    play(car, 3, { right: true });
    expect(car.car.pose().x - car.movers.movers[0]!.x).toBeGreaterThan(8);
    const flyer = aboard(magnetFlyer);
    play(flyer, 2, { lift: true });
    expect(flyer.car.pose().y).toBeGreaterThan(5);
  });

  it('weighs a little, and otherwise changes nothing on ordinary road', () => {
    const drive = (build: Build) => {
      const run = new ExploreRun(build, flatRoad(), defaultTuning(), 'me');
      play(run, 3, { right: true });
      return run.car.pose().x;
    };
    expect(drive(magnetCar)).toBeGreaterThan(drive(bare) * 0.75);
  });
});
