/**
 * The five robots of the later levels (Stages 128-130): Chatterbox, Rivetron,
 * Stormpuff, Saucerer and Moltworm. Each has a warning you can act on, a hit
 * if you don't, and a moment when it's weak.
 */
import { Edge, Vec2, World } from 'planck';
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import type { GroundPoint } from '../../shared/level/features.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import {
  CHATTERBOX, MOLTWORM, RIVETRON, ROBOTS, SAUCERER, STORMPUFF, isRushing, isUnderground,
  type Prey, type Robot, type RobotKind,
} from '../../shared/sim/robots/index.ts';
import { liftCar } from '../../shared/sim/robots/saucerer.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { fly } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const NEW_KINDS = ['chatterbox', 'rivetron', 'stormpuff', 'saucerer', 'moltworm'] as const;
const heli = switchBody(starterFull, 'helicopter');
const walker = switchBody(starterFull, 'walker');
const FLAT: GroundPoint[][] = [[[-100, 30], [-100, 0], [400, 0], [400, 30]]];

function level(kinds: RobotKind[], { x = 40, chains = FLAT, fence }: { x?: number; chains?: GroundPoint[][]; fence?: number } = {}): LevelData {
  const robots = kinds.map((kind, i) => ({ id: `${kind}-${i}`, kind, x: x + i * 3, y: 0.3 }));
  return {
    id: 'green-hills',
    chains: chains.map((points, i) => ({ id: `ground-${i}`, points })),
    strokes: [], earth: [], caves: [], rocks: [], chests: [], caches: [], trees: [], walls: [],
    checkpoints: [{ id: 'start', x: 0, y: 0 }],
    robots,
    ...(fence === undefined ? {} : { fights: [{ id: 'fence', x: fence, y: 0, robots: robots.map((r) => r.id), back: 0 }] }),
    gate: null,
    bounds: { left: -100, right: 400, bottom: -40 },
    flightCeilingM: 14,
  };
}

interface Drive {
  build?: Build;
  at: number;
  /** Metres up: hovers there if it's a helicopter. */
  up?: number;
  seconds: number;
  steer?: (run: ExploreRun, robot: Robot) => Partial<RunControls>;
  each?: (run: ExploreRun, robot: Robot, events: readonly ExploreEvent[]) => void;
  friend?: Prey;
}

function play(data: LevelData, { build = bare, at, up = 0.7, seconds, steer, each, friend }: Drive) {
  const run = new ExploreRun(build, data, defaultTuning(), 'me');
  if (friend) run.partners = [friend];
  run.car.placeAt({ x: at, y: up });
  const robot = run.robots.robots[0]!;
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const lift = (run.car.rotor?.heightAboveGround() ?? 0) < up;
    const flying = build.body === 'helicopter' ? fly(lift) : {};
    const now = run.step({ ...NO_CONTROLS, ...flying, fire: false, ...steer?.(run, robot) }, STEP);
    events.push(...now);
    each?.(run, robot, now);
  }
  return { run, robot, events };
}

const hurts = (events: readonly ExploreEvent[]) => events.filter((e) => e.type === 'hurt');
const at = (events: readonly ExploreEvent[], type: ExploreEvent['type']) => events.findIndex((e) => e.type === type);

/** Runs until the robot is in `state`, then hands over. */
function until(kind: RobotKind, ready: (robot: Robot) => boolean, where = 38) {
  const run = new ExploreRun(bare, level([kind]), defaultTuning(), 'me');
  run.car.placeAt({ x: where, y: 0.7 });
  const robot = run.robots.robots[0]!;
  for (let t = 0; t < 15 && !ready(robot); t += STEP) {
    run.step(NO_CONTROLS, STEP);
    run.health.reset();
  }
  expect(ready(robot)).toBe(true);
  return { run, robot };
}

function lost(run: ExploreRun, robot: Robot, damage = 10): number {
  const before = robot.health;
  run.robots.hit(robot.id, damage);
  return before - robot.health;
}

function friendAt(x: number): Prey {
  return { id: 'you', x, y: 0.66, vx: 0, steer: 0, drillBox: null, alive: () => true, hurt: () => {}, heal: () => {}, shove: () => {}, hold: () => {} };
}

describe.each(NEW_KINDS)('a %s', (kind) => {
  it.each([
    ['car', bare, 0.7], ['walker', walker, 1.2], ['helicopter low down', heli, 3], ['helicopter high up', heli, 9],
  ] as const)('warns, then hits a %s that stays put', (_, build, up) => {
    const { events } = play(level([kind]), { build, at: kind === 'rivetron' ? 32 : 38, up, seconds: 9 });
    expect(at(events, 'robotWarning')).toBeGreaterThanOrEqual(0);
    expect(at(events, 'hurt')).toBeGreaterThan(at(events, 'robotWarning'));
  });

  it('is left alone by nobody in a pack: it finds a car waiting far behind', () => {
    const { events } = play(level([kind], { x: 60, fence: 90 }), {
      at: 20, seconds: 14, each: (run, robot) => { if (robot.state === 'asleep') run.robots.hit(robot.id, 1); },
    });
    expect(hurts(events).length).toBeGreaterThan(0);
  });

  it('never leaves its fence, and never gets stuck in an attack', () => {
    let longest = 0;
    let same = 0;
    let state = '';
    play(level([kind], { x: 60, fence: 70 }), {
      at: 66, seconds: 20,
      each: (run, robot) => {
        run.health.reset();
        expect(robot.x).toBeLessThanOrEqual(70);
        same = robot.state === state ? same + STEP : 0;
        state = robot.state;
        if (state !== 'awake' && state !== 'asleep') longest = Math.max(longest, same);
      },
    });
    expect(longest).toBeLessThan(4);
  });

  it('can be beaten by the starter vehicles', () => {
    for (const build of [starterFull, heli, walker]) {
      const { robot } = play(level([kind]), { build, at: 30, up: build === heli ? 3 : 0.7, seconds: 60, steer: () => ({ fire: true }), each: (run) => run.health.reset() });
      expect(robot.state).toBe('destroyed');
    }
  });
});

describe('Chatterbox', () => {
  it('runs down after its rush, and is hurt twice as much then', () => {
    const { run, robot } = until('chatterbox', (r) => r.state === 'stunned');
    expect(lost(run, robot)).toBe(20);
    const awake = until('chatterbox', (r) => r.state === 'awake');
    expect(lost(awake.run, awake.robot)).toBe(10);
  });

  it('skids past somebody who gets behind it before it turns', () => {
    const { run, robot } = until('chatterbox', (r) => r.state === 'busy');
    const way = robot.facing;
    run.car.placeAt({ x: robot.x - way * 1.5, y: 6 });
    run.step(NO_CONTROLS, STEP);
    expect(robot.facing).toBe(way);
  });

  it('bites, chews, and only then bites again', () => {
    const bites: number[] = [];
    let time = 0;
    play(level(['chatterbox']), { at: 38, seconds: 6, each: (run, _, events) => {
      time += STEP;
      run.health.reset();
      if (events.some((e) => e.type === 'robotAttacked' && e.attack === 'bite')) bites.push(time);
    } });
    expect(bites.length).toBeGreaterThan(1);
    for (let i = 1; i < bites.length; i++) expect(bites[i]! - bites[i - 1]!).toBeGreaterThanOrEqual(CHATTERBOX.chewSeconds - STEP);
  });
});

describe('Rivetron', () => {
  it('fires three rivets, then reloads with its light on, hurt twice as much', () => {
    const { run, robot } = until('rivetron', (r) => r.open > 0);
    expect(robot.shots).toBe(RIVETRON.rivets);
    expect(lost(run, robot)).toBe(20);
  });

  it('backs away from somebody close', () => {
    // Two in a pack: while one has the turn to attack, the other walks.
    const pack = new ExploreRun(bare, level(['rivetron', 'rivetron'], { x: 40, fence: 120 }), defaultTuning(), 'me');
    pack.car.placeAt({ x: 38, y: 0.7 });
    let furthest = 0;
    for (let t = 0; t < 4; t += STEP) {
      pack.step(NO_CONTROLS, STEP);
      pack.health.reset();
      furthest = Math.max(furthest, ...pack.robots.robots.map((r) => r.x - pack.car.pose().x));
    }
    expect(furthest).toBeGreaterThan(RIVETRON.keepAway);
  });

  it('holds its fire while there is rock in between', () => {
    const wall: GroundPoint[][] = [[[-100, 30], [-100, 0], [34, 0], [34, 8], [35, 8], [35, 0], [400, 0], [400, 30]]];
    const { events } = play(level(['rivetron'], { chains: wall }), { at: 30, seconds: 5 });
    expect(hurts(events)).toHaveLength(0);
  });
});

describe('Stormpuff', () => {
  it('misses somebody who drives out of the glow', () => {
    const { events, run } = play(level(['stormpuff']), {
      build: starterFull, at: 38, seconds: 4,
      steer: (_, robot) => ({ right: robot.state === 'warning' || robot.state === 'busy' }),
      each: (r, robot) => { if (robot.state === 'busy' && robot.timer > 0.2) robot.cooldown = 99; },
    });
    expect(at(events, 'robotAttacked')).toBeGreaterThanOrEqual(0);
    expect(run.wrecked).toBe(false);
    expect(hurts(events)).toHaveLength(0);
  });

  it('is half hidden in its cloud, until a boosting friend blows it away', () => {
    const { run, robot } = until('stormpuff', (r) => r.state === 'awake');
    expect(lost(run, robot)).toBe(5);
    run.partners = [{ ...friendAt(robot.x), rushing: true }];
    run.step(NO_CONTROLS, STEP);
    expect(robot.open).toBeGreaterThan(STORMPUFF.bareSeconds - 0.1);
    expect(lost(run, robot, 20)).toBeGreaterThanOrEqual(20);
  });

  it('makes no lightning while it is bare', () => {
    const { run, robot } = until('stormpuff', (r) => r.state === 'warning');
    run.partners = [{ ...friendAt(robot.x), rushing: true }];
    run.step(NO_CONTROLS, STEP);
    run.partners = [];
    for (let t = 0; t < STORMPUFF.bareSeconds - 0.2; t += STEP) {
      run.step(NO_CONTROLS, STEP);
      expect(robot.state).toBe('awake');
    }
  });

  it('counts boosting, or flying flat out, as rushing; just driving fast is not', () => {
    expect(isRushing(true, false, 5)).toBe(true);
    expect(isRushing(false, true, -12)).toBe(true);
    expect(isRushing(false, true, 4)).toBe(false);
    expect(isRushing(false, false, 20)).toBe(false);
  });
});

describe('Saucerer', () => {
  it('lifts whoever it catches, then slams them', () => {
    let highest = 0;
    const { events } = play(level(['saucerer']), { at: 38, seconds: 6, each: (run, robot) => { if (robot.holding) highest = Math.max(highest, run.car.pose().y); } });
    expect(highest).toBeGreaterThan(SAUCERER.rise * 0.9);
    expect(events.some((e) => e.type === 'robotAttacked' && e.attack === 'slam')).toBe(true);
    expect(at(events, 'hurt')).toBeGreaterThan(at(events, 'robotAttacked'));
  });

  it('misses somebody who drives out of the beam', () => {
    const { robot, events } = play(level(['saucerer']), {
      build: starterFull, at: 38, seconds: 3.5, steer: (_, r) => ({ right: r.state === 'warning' }),
    });
    expect(at(events, 'robotWarning')).toBeGreaterThanOrEqual(0);
    expect(robot.holding).toBe(false);
  });

  it('lets go when a friend shoots it enough, with no slam', () => {
    const { run, robot } = until('saucerer', (r) => r.holding);
    run.robots.hit(robot.id, 10);
    run.step(NO_CONTROLS, STEP);
    expect(robot.holding).toBe(true);
    run.robots.hit(robot.id, robot.maxHealth * SAUCERER.breakShare);
    const events = run.step(NO_CONTROLS, STEP);
    expect(robot.holding).toBe(false);
    expect(robot.state).toBe('stunned');
    expect(hurts(events)).toHaveLength(0);
  });

  it('lets go of somebody who wiggles', () => {
    const { run, robot } = until('saucerer', (r) => r.holding);
    let left = false;
    for (let t = 0; t < 1.5 && robot.holding; t += STEP) {
      if (Math.round(t / STEP) % 6 === 0) left = !left;
      run.step({ ...NO_CONTROLS, left, right: !left }, STEP);
    }
    expect(robot.state).toBe('stunned');
  });

  it('never lifts anyone into a ceiling', () => {
    const world = new World();
    world.createBody().createFixture(new Edge(new Vec2(-5, 3), new Vec2(5, 3)));
    const { robot } = until('saucerer', (r) => r.holding);
    Object.assign(robot, { fromX: 0, leapHeight: 0.7, timer: SAUCERER.riseSeconds });
    let y = 0;
    liftCar(robot, { hold: (_, to) => (y = to) }, world);
    expect(y).toBeCloseTo(1.8, 1);
  });

  it('two never have hold of the same player', () => {
    play(level(['saucerer', 'saucerer']), { at: 38, seconds: 15, each: (run) => {
      run.health.reset();
      expect(run.robots.robots.filter((r) => r.holding).length).toBeLessThanOrEqual(1);
    } });
  });
});

describe('Moltworm', () => {
  it('cannot be aimed at or hurt under the ground', () => {
    const { run, robot } = until('moltworm', (r) => r.state === 'warning');
    expect(isUnderground(robot)).toBe(true);
    expect(lost(run, robot)).toBe(0);
    expect(run.robots.targets()).toHaveLength(0);
  });

  it('is out of breath after it lands, and hurt twice as much', () => {
    const { run, robot } = until('moltworm', (r) => r.state === 'stunned');
    expect(run.robots.targets()).toHaveLength(1);
    expect(lost(run, robot)).toBe(20);
  });

  it('misses somebody who drives off while the ground bubbles', () => {
    const { events, robot } = play(level(['moltworm']), {
      build: starterFull, at: 38, seconds: 4,
      steer: (_, r) => ({ left: r.state === 'warning' || r.state === 'busy' }),
      each: (_, r) => { if (r.state === 'stunned') r.cooldown = 99; },
    });
    expect(at(events, 'robotAttacked')).toBeGreaterThanOrEqual(0);
    expect(robot.leapHit).toBe(false);
    expect(hurts(events)).toHaveLength(0);
  });

  it('gets a car leaning on its fence', () => {
    const { events } = play(level(['moltworm'], { x: 60, fence: 70 }), { build: starterFull, at: 50, seconds: 20, steer: () => ({ right: true }), each: (run) => run.health.reset() });
    expect(hurts(events).length).toBeGreaterThan(1);
  });

  it('comes down on ground, not in a gap', () => {
    const gap: GroundPoint[][] = [[[-100, 30], [-100, 0], [42, 0], [42, -30]], [[60, -30], [60, 0], [400, 0], [400, 30]]];
    play(level(['moltworm'], { x: 38, chains: gap }), { at: 41, seconds: 12, each: (run, robot) => {
      run.health.reset();
      if (robot.state === 'stunned') expect(robot.x).toBeLessThanOrEqual(42);
      expect(robot.y).toBeGreaterThan(-1);
    } });
  });

  it('reaches its full height at the top of its arc', () => {
    let top = 0;
    play(level(['moltworm']), { at: 38, seconds: 5, each: (_, robot) => (top = Math.max(top, robot.lift)) });
    expect(top).toBeGreaterThan(MOLTWORM.height * 0.95);
    expect(ROBOTS.moltworm.radius).toBeLessThan(MOLTWORM.height);
  });
});
