/** Robot Factory's belts and presses (sim/twists/factory), on short test tracks. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { floorBelt, pitBelts, press, type LevelBelt } from '../../shared/level/sections/factory.ts';
import { hill } from '../../shared/level/sections/hills.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { aboutToTurn, beltSpeed, beltTravel, cratesOn } from '../../shared/sim/twists/factory/belts.ts';
import { PRESS, pressAt, pressHeight } from '../../shared/sim/twists/factory/presses.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { heli, walker } from '../support/pilots.ts';
import { play } from '../support/play.ts';
import { ALL_SORTS, toldIn } from '../support/twistRun.ts';

const SORTS = Object.entries(ALL_SORTS);
const ON_THE_GROUND = SORTS.filter(([, { body }]) => body !== 'helicopter');
const start = (build: Build, level: LevelData) => new ExploreRun(build, level, defaultTuning(), 'me');
const floor = (length = 120) => new LevelBuilder('robot-factory', -20, 0, 'rock').road([[length, 0]]).flag('start', 0);
const finish = (b: LevelBuilder) => b.endWall(12).build();
const still = () => NO_CONTROLS;
const onwards = (run: ExploreRun) => ({ ...NO_CONTROLS, right: true, lift: run.car.rotor !== null && run.car.rotor.heightAboveGround() < 1.5 });

function belted(speed: number, more: Partial<LevelBelt> = {}): LevelData {
  const b = floor();
  floorBelt(b, 'belt', 20, 60, { speed, ...more });
  return finish(b);
}

/** Seconds before its first warning. */
const QUIET = 0.2;
function pressed(...at: number[]): LevelData {
  const b = floor();
  at.forEach((x) => press(b, x, PRESS.every - QUIET));
  return finish(b);
}

const SWITCHING = { switches: { every: 10, start: 0 } };
/** Seconds into the beat when it lands. */
const LANDS = PRESS.warning + PRESS.falling;

describe('a belt', () => {
  it.each(ON_THE_GROUND)('carries %s along, parked, at its own speed', (_name, build) => {
    for (const speed of [3, -3]) {
      const run = start(build, belted(speed));
      run.car.placeAt({ x: 40, y: 1.5 });
      play(run, still, 1.5);
      const from = run.car.at().x;
      play(run, still, 3);
      expect(run.car.at().x - from).toBeGreaterThan(speed * 3 - 1.5);
      expect(run.car.at().x - from).toBeLessThan(speed * 3 + 1.5);
      expect(run.health.value).toBe(100);
    }
  });

  it.each(SORTS)('running against %s never stops it getting along, on the flat or up a slope', (_name, build) => {
    const b = floor(20);
    const { start: from } = hill(b, { height: 4, top: 30 });
    b.road([[b.x + 30, 0]]);
    floorBelt(b, 'flat', from - 18, from + 3, { speed: -3.5 });
    const run = start(build, finish(b));
    play(run, onwards, 30, () => run.car.at().x > b.x - 12);
    expect(run.car.at().x).toBeGreaterThan(b.x - 13);
  });

  it('carries a helicopter that has landed on it, and no other', () => {
    const run = start(heli, belted(3));
    run.car.placeAt({ x: 30, y: 1.2 });
    play(run, still, 4);
    const from = run.car.at().x;
    play(run, still, 2);
    expect(run.car.at().x - from).toBeGreaterThan(4);
    play(run, () => ({ ...NO_CONTROLS, lift: true }), 1);
    play(run, still, 2);
    const hovering = run.car.at().x;
    play(run, still, 2);
    expect(Math.abs(run.car.at().x - hovering)).toBeLessThan(0.3);
  });

  it('that switches blinks first, then turns round gently, and ends up where it began', () => {
    const belt: LevelBelt = { id: 'b', top: [[0, 0], [20, 0]], speed: 3, ...SWITCHING };
    const speeds = Array.from({ length: 600 }, (_, i) => beltSpeed(belt, i / 60));
    expect(Math.max(...speeds)).toBe(3);
    expect(Math.min(...speeds)).toBe(-3);
    for (let i = 1; i < speeds.length; i++) expect(Math.abs(speeds[i]! - speeds[i - 1]!)).toBeLessThan(0.1);
    let gone = beltTravel(belt, 0);
    for (let i = 0; i < 1200; i++) gone += beltSpeed(belt, (i + 0.5) / 60) / 60;
    expect(gone).toBeCloseTo(beltTravel(belt, 20), 1);
    expect(beltTravel(belt, 20)).toBeCloseTo(beltTravel(belt, 0), 6);
    expect(aboutToTurn(belt, 4.5)).toBe(true);
    expect(aboutToTurn(belt, 5.1)).toBe(false);
  });

  it('carries the robots on it: one that is awake right along, one asleep no further than its end', () => {
    const b = floor();
    floorBelt(b, 'belt', 30, 60, { speed: -3 });
    b.robot('zipbug', 36).robot('blockhead', 58);
    const level = finish(b);
    const near = start(starterFull, level);
    near.car.placeAt({ x: 48, y: 1.5 });
    play(near, still, 1);
    expect(near.robots.robots[1]!.x).toBeLessThan(56.5);
    const far = start(starterFull, level);
    far.car.placeAt({ x: 16, y: 1.5 });
    play(far, still, 4);
    const [bug, block] = far.robots.robots;
    expect(bug!.state).toBe('asleep');
    expect(bug!.x).toBeGreaterThan(31);
    expect(bug!.x).toBeLessThan(31.5);
    // Nobody is near this one to see it move.
    expect(block!.x).toBe(58);
  });

  it('leaves the robots to the device that runs them', () => {
    const b = floor();
    floorBelt(b, 'belt', 30, 60, { speed: -3 });
    b.robot('blockhead', 50);
    const run = start(starterFull, finish(b));
    run.robots.follow([]);
    run.car.placeAt({ x: 20, y: 1.5 });
    play(run, still, 2);
    expect(run.robots.robots[0]!.x).toBe(50);
  });

  it('has crates that go along with it, break when you drive into them, and never hurt', () => {
    const level = belted(-2, { cratesEvery: 8 });
    const belt = level.factory!.belts[0]!;
    const [before, after] = [cratesOn(belt, 10), cratesOn(belt, 10.5)];
    expect(before.length).toBeGreaterThan(3);
    const same = before.filter(({ id }) => after.some((crate) => crate.id === id));
    for (const { id, x } of same) expect(after.find((crate) => crate.id === id)!.x - x).toBeCloseTo(-1, 5);
    const run = start(starterFull, level);
    const { events } = play(run, onwards, 12, () => run.car.at().x > 65);
    expect(toldIn(events).filter((what) => what === 'crateSmashed').length).toBeGreaterThan(2);
    expect(run.health.value).toBe(100);
  });
});

describe('belts over a pit', () => {
  const pit = (speeds: number[]) => {
    const b = floor(40);
    const made = pitBelts(b, 'pit', speeds.map((speed) => ({ width: 18, speed })));
    b.road([[b.x + 30, b.y]]);
    return { made, level: finish(b) };
  };

  it.each(SORTS)('let %s across, whichever way they run', (_name, build) => {
    for (const speeds of [[2.5, 2.5], [-2.5, 2.5], [2.5, -2.5], [-3, -3]]) {
      const { made, level } = pit(speeds);
      const run = start(build, level);
      const { events } = play(run, onwards, 40, () => run.car.at().x > made.far + 8);
      expect(run.car.at().x, `${speeds}, put back ${events.filter((e) => e.type === 'dropped').length} times`).toBeGreaterThan(made.far + 7);
    }
  }, 60_000);

  it.each(ON_THE_GROUND)('never hold %s that stopped half way over a gap', (_name, build) => {
    const { made, level } = pit([-2.5, -2.5]);
    for (const over of [0, 1, 2, 3]) {
      const run = start(build, level);
      run.car.placeAt({ x: made.rim + over, y: 0.9 });
      play(run, still, 2);
      play(run, onwards, 30, () => run.stuck || run.car.at().x > made.far + 8);
      expect(run.stuck, `${over} m over the rim`).toBe(false);
      expect(run.car.at().x).toBeGreaterThan(made.far + 7);
    }
  }, 60_000);

  it('put back whoever falls in, unharmed', () => {
    const { made, level } = pit([2, 2]);
    const run = start(starterFull, level);
    run.car.placeAt({ x: made.rim + 1, y: -1 });
    const { events } = play(run, still, 3);
    expect(events.filter((e) => e.type === 'dropped').length).toBe(1);
    expect(run.car.at().x).toBeCloseTo(0, 0);
    expect(run.health.value).toBe(100);
  });
});

describe('a press', () => {
  it('warns, lands, and goes up again, in the same place on every device', () => {
    const def = { id: 'p', x: 0, y: 0, every: PRESS.every, start: 0 };
    expect(pressAt(def, 0.5).doing).toBe('warning');
    expect(pressHeight(pressAt(def, 0.5))).toBe(PRESS.lift);
    expect(pressHeight(pressAt(def, LANDS + 0.1))).toBe(0);
    expect(pressAt(def, 5).doing).toBe('waiting');
    expect(pressAt(def, 5 + 3 * PRESS.every)).toEqual(pressAt(def, 5 + PRESS.every));
  });

  it.each(SORTS)('hits %s once, parked under it, squashes it flat for a moment, and never holds it', (_name, build) => {
    const run = start(build, pressed(30));
    run.car.placeAt({ x: 30, y: 1.5 });
    const { events } = play(run, still, QUIET + LANDS + 0.2);
    expect(toldIn(events)).toContain('pressWarning');
    expect(events.filter((e) => e.type === 'hurt').length).toBe(1);
    expect(run.health.value).toBeGreaterThanOrEqual(100 - PRESS.damage);
    expect(run.twist!.flatness!('me')).toBe(1);
    play(run, still, 2);
    expect(run.twist!.flatness!('me')).toBe(0);
    play(run, onwards, 12, () => run.car.at().x > 45);
    expect(run.car.at().x).toBeGreaterThan(44);
  });

  it('leaves whoever it has just hit alone the next time, and so do the others', () => {
    const run = start(starterFull, pressed(30));
    const { events } = play(run, () => {
      if (Math.abs(run.car.at().x - 30) > 0.5) run.car.placeAt({ x: 30, y: 0.8 });
      return NO_CONTROLS;
    }, PRESS.every * 2);
    expect(events.filter((e) => e.type === 'hurt').length).toBe(1);
  });

  it.each(SORTS)('lets %s through a row of three in good time, whenever it comes', (_name, build) => {
    for (const wait of [0, 1, 2, 3, 4, 5]) {
      const run = start(build, pressed(24, 34, 44));
      play(run, still, wait);
      const { seconds, events } = play(run, onwards, 40, () => run.car.at().x > 55);
      expect(run.car.at().x, `after ${wait} s`).toBeGreaterThan(54);
      expect(seconds).toBeLessThan(18);
      expect(events.filter((e) => e.type === 'hurt').length).toBeLessThanOrEqual(2);
    }
  }, 60_000);

  it('stands in the way of whoever comes while it is down', () => {
    const run = start(starterFull, pressed(30));
    play(run, still, QUIET + LANDS - 0.1);
    run.car.placeAt({ x: 24, y: 0.8 });
    play(run, onwards, 0.5);
    expect(run.car.at().x).toBeLessThan(28.5);
    expect(run.health.value).toBe(100);
  });

  it('squashes robots: a Zipbug for good, a Blockhead half way, shield or not', () => {
    const b = floor();
    press(b, 40);
    b.robot('zipbug', 39.5).robot('blockhead', 40.5);
    const run = start(starterFull, finish(b));
    run.car.placeAt({ x: 10, y: 1 });
    play(run, still, LANDS + 0.1);
    const [bug, block] = run.robots.robots;
    expect(bug!.state).toBe('destroyed');
    expect(block!.health / block!.maxHealth).toBeCloseTo(1 - PRESS.robotShare, 1);
  });

  it('squashes no robots on a device that only follows them', () => {
    const b = floor();
    press(b, 40);
    b.robot('zipbug', 40);
    const run = start(starterFull, finish(b));
    run.robots.follow([]);
    play(run, still, LANDS + 0.1);
    expect(run.robots.claims).toEqual([]);
  });

  it('shows a friend under it going flat, without hurting them from here', () => {
    const run = start(starterFull, pressed(30));
    let hurt = 0;
    run.partners = [{ ...(run as unknown as { prey(events: unknown[]): import('../../shared/sim/robots/index.ts').Prey }).prey([]), id: 'friend', remote: true, x: 30, y: 0.7, alive: () => true, hurt: () => hurt++ }];
    play(run, still, QUIET + LANDS + 0.1);
    expect(run.twist!.flatness!('friend')).toBe(1);
    expect(hurt).toBe(0);
  });
});

it('a walker rides a belt under a press like anyone else', () => {
  const b = floor();
  floorBelt(b, 'belt', 20, 50, { speed: 2.5 });
  press(b, 35);
  const run = start(walker, finish(b));
  run.car.placeAt({ x: 23, y: 1 });
  play(run, still, 12);
  expect(run.car.at().x).toBeGreaterThan(48);
});
