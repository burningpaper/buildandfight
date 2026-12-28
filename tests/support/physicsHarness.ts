import { GREEN_HILLS } from '../../shared/level/greenHills.ts';
/**
 * Tiny driving rig for headless physics tests: make a world, lay ground,
 * drop a car on it, hold some buttons, and run time forward.
 */
import { addGround, createPhysicsWorld, stepWorld, type Surface } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS, Vehicle, type Controls } from '../../shared/sim/vehicle.ts';
import type { Build } from '../../shared/build.ts';
import { defaultTuning, type Tuning } from '../../shared/tuning.ts';
import { addLevel, type LevelBodies } from '../../shared/sim/levelWorld.ts';
import type { LevelData } from '../../shared/level/types.ts';

export type Point = [number, number];

export function flatGround(from = -50, to = 400): Point[] {
  return [[from, 0], [to, 0]];
}

/** Flat run-up, then a long straight slope at `degrees`. */
export function slopeGround(degrees: number, runUp = 8, length = 200): Point[] {
  const rad = (degrees * Math.PI) / 180;
  return [[-30, 0], [runUp, 0], [runUp + length * Math.cos(rad), length * Math.sin(rad)]];
}

/**
 * Flat run-up, a ramp at `degrees` rising `rise` metres to a lip, then a deep
 * drop so the car flies until it falls back past lip height.
 */
export function rampGround(degrees: number, runUp: number, rise: number): { points: Point[]; lipX: number; lipY: number } {
  const rad = (degrees * Math.PI) / 180;
  const lipX = runUp + rise / Math.tan(rad);
  return { points: [[-30, 0], [runUp, 0], [lipX, rise], [lipX, -60], [lipX + 200, -60]], lipX, lipY: rise };
}

export interface Rig {
  car: Vehicle;
  tuning: Tuning;
  run(seconds: number, controls?: Partial<Controls>, each?: (t: number) => boolean | void): void;
}

let nextGroup = -1;

export function makeRig(
  build: Build,
  ground: Point[],
  spawn = { x: 0, y: 1.2 },
  tuning = defaultTuning(),
  surface?: Surface,
): Rig {
  const world = createPhysicsWorld(tuning);
  addGround(world, ground, surface);
  const car = new Vehicle(world, build, spawn, tuning, 'test', nextGroup--);
  let time = 0;
  return {
    car,
    tuning,
    run(seconds, controls = {}, each) {
      car.setControls({ ...NO_CONTROLS, ...controls });
      const steps = Math.round(seconds / tuning.step);
      for (let i = 0; i < steps; i++) {
        car.update(tuning.step);
        stepWorld(world, tuning);
        time += tuning.step;
        if (each?.(time)) return;
      }
    },
  };
}

export const bare: Build = { parts: { middle: 'cabin', rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} };
export const withEngine: Build = { parts: { ...bare.parts, rearDeck: 'engine' }, springs: {} };
export const starterFull: Build = {
  parts: { middle: 'cabin', cabinRoof: 'cannon', rearDeck: 'engine', back: 'booster', nose: 'armour', rearAxle: 'wheel', frontAxle: 'wheel' },
  springs: {},
};
/** The heaviest legal build with exactly one engine. */
export const heavyOneEngine: Build = {
  parts: { middle: 'cabin', cabinRoof: 'cannon', rearDeck: 'engine', bonnet: 'cannon', back: 'booster', nose: 'armour', rearAxle: 'wheel', frontAxle: 'wheel' },
  springs: { rearAxle: true, frontAxle: true },
};

/** A rig on a whole level, rocks and all. */
export function makeLevelRig(build: Build, level: LevelData, spawn: { x: number; y: number }, tuning = defaultTuning()): Rig & { level: LevelBodies } {
  const world = createPhysicsWorld(tuning);
  const bodies = addLevel(world, level);
  const car = new Vehicle(world, build, spawn, tuning, 'test', nextGroup--);
  let time = 0;
  return {
    car,
    tuning,
    level: bodies,
    run(seconds, controls = {}, each) {
      car.setControls({ ...NO_CONTROLS, ...controls });
      const steps = Math.round(seconds / tuning.step);
      for (let i = 0; i < steps; i++) {
        car.update(tuning.step);
        stepWorld(world, tuning);
        time += tuning.step;
        if (each?.(time)) return;
      }
    },
  };
}

/** Green Hills with no robots, for tests about driving, chests and checkpoints. */
export const QUIET_HILLS: LevelData = { ...GREEN_HILLS, robots: [] };
