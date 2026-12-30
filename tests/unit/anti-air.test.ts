/**
 * Anti-air (Stage 49): flying high is no longer a free ride. Robots see a
 * helicopter however high it is, Buzzbolts climb after it, Boingos leap at a
 * low one and rockets turn tighter. A car meets none of this.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { MAX_HEALTH } from '../../shared/sim/health.ts';
import { ANTI_AIR, BOINGO, ROBOTS, ROCKET, launchRocket, steerRocket, type RobotKind } from '../../shared/sim/robots/index.ts';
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
    { height: 3, reached: true },
    { height: 9, reached: false },
  ])('a Boingo leaping at a helicopter $height m up: hits it = $reached', ({ height, reached }) => {
    let highest = 0;
    const { run } = hover(heli, 'boingo', height, 3, (r) => (highest = Math.max(highest, r.robots.robots[0]!.lift)));
    expect(highest).toBeGreaterThan(BOINGO.height * 0.99);
    expect(highest).toBeLessThanOrEqual(ANTI_AIR.boingoHeight);
    expect(run.health.value < MAX_HEALTH).toBe(reached);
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
