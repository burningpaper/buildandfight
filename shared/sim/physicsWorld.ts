import { Chain, Vec2, World, type Body } from 'planck';
import type { Tuning } from '../tuning.ts';

/**
 * Collision categories. Cars only collide with the world, never with each
 * other (spec §5: "Players' cars pass through each other").
 */
export const CATEGORY = {
  ground: 0x0001,
  car: 0x0002,
  prop: 0x0004,
  boss: 0x0008,
  shot: 0x0010,
} as const;

export const GROUND_FRICTION = 1;

export interface FixtureTag {
  kind: 'ground' | 'car' | 'wheel' | 'prop' | 'boss' | 'shot';
  /** Which player's car, for car and wheel fixtures. */
  owner?: string;
  /** Rock id, chest id, boss part, and so on. */
  id?: string;
}

export function createPhysicsWorld(tuning: Tuning): World {
  return new World({ gravity: new Vec2(0, -tuning.gravity) });
}

/** Adds a line of ground through the given points (metres, y up). */
export function addGround(world: World, points: readonly [number, number][]): Body {
  const body = world.createBody({ type: 'static' });
  body.createFixture(new Chain(points.map(([x, y]) => new Vec2(x, y)), false), {
    friction: GROUND_FRICTION,
    filterCategoryBits: CATEGORY.ground,
    userData: { kind: 'ground' } satisfies FixtureTag,
  });
  return body;
}

export function stepWorld(world: World, tuning: Tuning): void {
  world.step(tuning.step, 10, 8);
}
