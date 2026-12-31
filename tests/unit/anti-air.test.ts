/**
 * Anti-air (Stage 49): flying high is no longer a free ride. Robots see a
 * helicopter however high it is, Buzzbolts climb after it, rockets turn
 * tighter, and since Stage 119 Boingos, Rumbleballs and Zipbugs all leap as
 * high as anyone can fly. A car on the ground meets none of this.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { DEFAULT_FLIGHT_CEILING_M } from '../../shared/sim/flight.ts';
import { ExploreRun, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { MAX_HEALTH } from '../../shared/sim/health.ts';
import { ANTI_AIR, BOINGO, LEAP, ROBOTS, ROCKET, launchRocket, steerRocket, type RobotKind } from '../../shared/sim/robots/index.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';
import { fly } from '../support/pilots.ts';

const heli = switchBody(starterFull, 'helicopter');

/** Flat ground with one robot on it, 40 m from the start. */
function arena(kind: RobotKind): LevelData {
  return {
    id: 'green-hills',
    chains: [{ id: 'main', points: [[-60, 30], [-60, 0], [300, 0], [300, 30]] }],
    strokes: [],
    earth: [],
    caves: [],
    rocks: [],
    chests: [], caches: [],
    checkpoints: [{ id: 'start', x: 0, y: 0 }],
    robots: [{ id: kind, kind, x: 40, y: 0.5 }],
    gate: { x: 290, y: 0 },
    trees: [],
    walls: [],
    bounds: { left: -60, right: 300, bottom: -20 },
    flightCeilingM: 10,
  };
}

/** Hovers `height` metres up, 5 m short of the robot, for `seconds`. */
function hover(build: Build, kind: RobotKind, height: number, seconds: number, after: (run: ExploreRun) => void = () => {}) {
  const run = new ExploreRun(build, arena(kind), defaultTuning(), 'me');
  run.car.placeAt({ x: 35, y: height });
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const lift = (run.car.rotor?.heightAboveGround() ?? 0) < height;
    events.push(...run.step({ ...NO_CONTROLS, ...fly(lift), fire: false }, STEP));
    after(run);
  }
  return { run, events, robot: run.robots.robots[0]! };
}

describe('robots and helicopters', () => {
  it.each(['buzzbolt', 'blockhead'] as const)('a %s wakes for a helicopter 8 m up', (kind) => {
    const { events } = hover(heli, kind, 8, 1);
    expect(events.some((e) => e.type === 'robotWoke')).toBe(true);
  });

  it('a Buzzbolt climbs above a high helicopter, and its shots hit', () => {
    const { run, robot } = hover(heli, 'buzzbolt', 8, 5);
    expect(robot.y + robot.lift + ROBOTS.buzzbolt.centreHeight).toBeGreaterThan(run.car.pose().y);
    expect(run.health.value).toBeLessThan(MAX_HEALTH);
  });

  it('a Buzzbolt fires more often at a high helicopter than at a low one', () => {
    const bursts = (height: number) =>
      hover(heli, 'buzzbolt', height, 8).events.filter((e) => e.type === 'robotAttacked' && e.attack === 'burst').length;
    expect(bursts(ANTI_AIR.highM + 4)).toBeGreaterThan(bursts(ANTI_AIR.highM - 1));
  });

  it('a Buzzbolt over a car stays at its usual height', () => {
    let highest = 0;
    hover(starterFull, 'buzzbolt', 1, 4, (run) => (highest = Math.max(highest, run.robots.robots[0]!.lift)));
    expect(highest).toBe(0);
  });

  it.each([
    { height: 3 },
    { height: 9 },
  ])('a Boingo leaping at a helicopter $height m up hits it', ({ height }) => {
    let highest = 0;
    const { run } = hover(heli, 'boingo', height, 3, (r) => (highest = Math.max(highest, r.robots.robots[0]!.lift)));
    expect(highest).toBeGreaterThan(BOINGO.height * 0.99);
    expect(highest).toBeLessThanOrEqual(ANTI_AIR.boingoHeight);
    expect(run.health.value).toBeLessThan(MAX_HEALTH);
  });

  it('a rocket turns tighter after a helicopter', () => {
    const turned = (rate: number) => {
      const rocket = launchRocket('r', { x: 0, y: 0 }, 0, 'blockhead', 'me');
      steerRocket(rocket, { x: 0, y: 10 }, 0.1, rate);
      return Math.atan2(rocket.vy, rocket.vx);
    };
    expect(turned(ANTI_AIR.rocketTurnRate)).toBeGreaterThan(turned(ROCKET.turnRate));
  });
});

const JUMPERS = ['zipbug', 'rumbleball'] as const;

/** Right over the robot, `height` up; `steer` says which way to fly each step. Uses `level` if given. */
function overhead(kind: RobotKind, height: number, seconds: number, options: { level?: LevelData; steer?: (run: ExploreRun) => { left?: boolean; right?: boolean }; after?: (run: ExploreRun) => void } = {}) {
  const run = new ExploreRun(heli, options.level ?? arena(kind), defaultTuning(), 'me');
  run.car.placeAt({ x: 40, y: height });
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const lift = (run.car.rotor?.heightAboveGround() ?? 0) < height;
    events.push(...run.step({ ...NO_CONTROLS, ...fly(lift), ...options.steer?.(run), fire: false }, STEP));
    options.after?.(run);
  }
  return { run, events, robot: run.robots.robots[0]! };
}

const hurts = (events: ExploreEvent[]) => events.filter((e) => e.type === 'hurt');

describe('leaping at whoever is overhead', () => {
  it.each(JUMPERS.flatMap((kind) => [2.5, 5, 9].map((height) => [kind, height] as const)))('a %s hits a helicopter hanging still %s m up, after a warning', (kind, height) => {
    const { events } = overhead(kind, height, 4);
    const warned = events.findIndex((e) => e.type === 'robotWarning');
    const hurt = events.findIndex((e) => e.type === 'hurt');
    expect(warned).toBeGreaterThanOrEqual(0);
    expect(hurt).toBeGreaterThan(warned);
  });

  it.each(JUMPERS)('flying off as a %s crouches dodges it', (kind) => {
    let warned = false;
    let done = false;
    const { events } = overhead(kind, 6, 2.6, {
      steer: () => (warned && !done ? { right: true } : {}),
      after: (run) => {
        warned ||= run.robots.robots[0]!.leaping;
        done ||= warned && !run.robots.robots[0]!.leaping;
      },
    });
    expect(warned).toBe(true);
    expect(hurts(events)).toHaveLength(0);
  });

  it.each(JUMPERS)('a %s can be shot on the way up', (kind) => {
    let shot: number | null = null;
    overhead(kind, 6, 3, {
      after: (run) => {
        const robot = run.robots.robots[0]!;
        if (shot !== null || robot.lift < 1) return;
        run.robots.hit(kind, 5);
        shot = robot.maxHealth - robot.health;
      },
    });
    expect(shot).toBe(5);
  });

  it('a Rumbleball that misses lands dizzy', () => {
    const { events } = overhead('rumbleball', 6, 3.5, { steer: (run) => (run.robots.robots[0]!.leaping ? { right: true } : {}) });
    expect(events.some((e) => e.type === 'robotStunned')).toBe(true);
  });

  it.each(JUMPERS)('a %s with a drop on both sides comes down where it took off', (kind) => {
    const level = arena(kind);
    level.chains = [{ id: 'main', points: [[-60, 30], [-60, -9], [39, -9], [39, 0], [41, 0], [41, -9], [300, -9], [300, 30]] }];
    const { robot, events } = overhead(kind, 5, 6, { level, steer: (run) => ({ right: run.car.pose().x < 41.5, left: run.car.pose().x > 42.5 }) });
    expect(events.some((e) => e.type === 'robotAttacked')).toBe(true);
    expect(robot.y).toBeCloseTo(0, 1);
  });

  it.each(JUMPERS)('a %s does not leap through a roof', (kind) => {
    const level = arena(kind);
    level.chains.push({ id: 'roof', points: [[30, 3], [50, 3]] });
    const { events } = overhead(kind, 6, 4, { level });
    expect(events.some((e) => e.type === 'robotWarning')).toBe(false);
  });

  it.each(JUMPERS)('a %s never leaps at a car on the ground', (kind) => {
    const run = new ExploreRun(starterFull, arena(kind), defaultTuning(), 'me');
    let leapt = false;
    for (let t = 0; t < 12; t += STEP) {
      run.step({ ...NO_CONTROLS, right: run.car.pose().x < 34 }, STEP);
      leapt ||= run.robots.robots[0]!.leaping;
    }
    expect(leapt).toBe(false);
  });

  it('reaches higher than any level lets you fly', () => {
    for (const level of LONG_LEVELS) expect(level.flightCeilingM ?? DEFAULT_FLIGHT_CEILING_M).toBeLessThan(LEAP.reachM);
  });
});

it('a Rumbleball does not wait at a distance for a car up a slope', () => {
  const level = arena('rumbleball');
  level.chains = [{ id: 'main', points: [[-60, 30], [-60, 0], [30, 0], [42, 6], [300, 6], [300, 30]] }];
  level.robots = [{ id: 'rumbleball', kind: 'rumbleball', x: 20, y: 0.5 }];
  const run = new ExploreRun(starterFull, level, defaultTuning(), 'me');
  run.car.placeAt({ x: 46, y: 7 });
  run.robots.hit('rumbleball', 1);
  let warned = false;
  for (let t = 0; t < 12; t += STEP) warned ||= run.step(NO_CONTROLS, STEP).some((e) => e.type === 'robotWarning');
  expect(warned).toBe(true);
});
