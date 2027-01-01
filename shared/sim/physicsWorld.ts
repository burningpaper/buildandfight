import { Chain, Vec2, World, type Body, type Contact, type Fixture } from 'planck';
import type { GroundPoint } from '../level/features.ts';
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
  /** Platforms that move (movers.ts). Only vehicles feel them. */
  mover: 0x0020,
} as const;

export const GROUND_FRICTION = 1;

/**
 * What the ground is made of, where it isn't ordinary earth: sand, or the
 * sinking sand of a pit, which is sand that also holds you back and swallows
 * a car that stops in it. Snow and moon dust grip like ordinary earth; they
 * only fly up behind the wheels. What jelly and toffee do is in
 * twists/sugarRush.ts.
 */
export type Surface = 'sand' | 'sinking' | 'ice' | 'snow' | 'moondust' | 'jelly' | 'toffee';

export const isSandy = (surface: Surface | null | undefined): boolean => surface === 'sand' || surface === 'sinking';

/** What rolls (or floats) on an axle. */
export type Tread = 'wheel' | 'paddle' | 'spikes' | 'hover' | 'ball' | 'monster' | 'toffee' | 'tracks';

export interface FixtureTag {
  kind: 'ground' | 'car' | 'wheel' | 'prop' | 'boss' | 'shot';
  /** Which player's car, for car and wheel fixtures. */
  owner?: string;
  /** Rock id, chest id, boss part, and so on. */
  id?: string;
  /** Ground only; ordinary ground when left out. */
  surface?: Surface;
  /** Wheel only: a plain, paddle or spiked or bouncy wheel, or a hover pad. */
  tread?: Tread;
  /** The top of a moving platform, from its own middle, or of a one-way floor: it only holds up what's above it. */
  deck?: readonly GroundPoint[];
  /** That deck is part of a tower, which holds up the whole of a vehicle or none of it (oneWayFloors.ts). */
  storey?: boolean;
  /** That platform is a wagon: it goes along and round, not up and down. */
  train?: boolean;
  /** It's a mine cart, which a Boingo may jump on to. */
  cart?: boolean;
}

export function createPhysicsWorld(tuning: Tuning): World {
  const world = new World({ gravity: new Vec2(0, -tuning.gravity) });
  // Grip is set per touch, so sand can take it away from a wheel but not from a paddle wheel,
  // and ice can take it from a wheel but not from a spiked one.
  world.on('pre-solve', (contact: Contact) => {
    const grip = wheelGrip(contact.getFixtureA(), contact.getFixtureB(), tuning);
    if (grip !== null) contact.setFriction(grip);
  });
  return world;
}

const tagOf = (fixture: Fixture) => fixture.getUserData() as FixtureTag | null;

/** The grip for a wheel touching sand or ice, or null to leave the touch as it is. */
function wheelGrip(a: Fixture, b: Fixture, tuning: Tuning): number | null {
  const [wheel, ground] = tagOf(a)?.kind === 'wheel' ? [tagOf(a), tagOf(b)] : [tagOf(b), tagOf(a)];
  if (wheel?.kind !== 'wheel') return null;
  // A hover pad never really touches the ground, so nothing on it can make it slip.
  if (wheel.tread === 'hover') return null;
  // Toffee clings to anything: sand, ice or a cliff.
  if (wheel.tread === 'toffee') return tuning.toffeeGrip;
  if (isSandy(ground?.surface)) return wheel.tread === 'paddle' ? tuning.tyreGrip : tuning.sandGrip;
  if (ground?.surface === 'ice') return wheel.tread === 'spikes' ? tuning.tyreGrip : tuning.iceGrip;
  return null;
}

/** The surface under a body: the first unusual one among its touches. */
export function touchingSurface(body: Body): Surface | null {
  for (let edge = body.getContactList(); edge; edge = edge.next) {
    const contact = edge.contact;
    if (!contact.isTouching()) continue;
    const other = contact.getFixtureA().getBody() === body ? contact.getFixtureB() : contact.getFixtureA();
    const surface = tagOf(other)?.surface;
    if (surface) return surface;
  }
  return null;
}

/** Adds a line of ground through the given points (metres, y up), optionally of sand, ice or snow. */
export function addGround(world: World, points: readonly [number, number][], surface?: Surface): Body {
  const body = world.createBody({ type: 'static' });
  body.createFixture(new Chain(points.map(([x, y]) => new Vec2(x, y)), false), {
    friction: GROUND_FRICTION,
    filterCategoryBits: CATEGORY.ground,
    userData: { kind: 'ground', ...(surface ? { surface } : {}) } satisfies FixtureTag,
  });
  return body;
}

/**
 * The height of the first ground (or rock) below a point, looking at most
 * `depth` metres down, or null if there's none. Robots use it to keep their
 * feet on the ground without being physics bodies.
 */
export function groundBelow(world: World, x: number, fromY: number, depth: number): number | null {
  let hitY: number | null = null;
  world.rayCast(new Vec2(x, fromY), new Vec2(x, fromY - depth), (fixture, point, _normal, fraction) => {
    if ((fixture.getFilterCategoryBits() & (CATEGORY.ground | CATEGORY.prop)) === 0) return -1;
    hitY = point.y;
    return fraction;
  });
  return hitY;
}

/** How far along from→to (0 to 1) the first ground or rock is, or Infinity if the way is clear. */
export function firstWall(world: World, from: { x: number; y: number }, to: { x: number; y: number }): number {
  let nearest = Infinity;
  world.rayCast(new Vec2(from.x, from.y), new Vec2(to.x, to.y), (fixture, _point, _normal, fraction) => {
    if ((fixture.getFilterCategoryBits() & (CATEGORY.ground | CATEGORY.prop)) === 0) return -1;
    nearest = Math.min(nearest, fraction);
    return fraction;
  });
  return nearest;
}

/** Somewhere a vehicle can stand, and how fast it is moving. */
export interface Footing {
  y: number;
  vx: number;
  vy: number;
  /** What it's made of, where it isn't ordinary ground. */
  surface: Surface | null;
}

/** The same for a vehicle, which can stand on moving platforms as well. `down` is -1 for one that stands on ceilings (down.ts). */
export function footingBelow(world: World, x: number, fromY: number, depth: number, down: 1 | -1 = 1): Footing | null {
  let found: Footing | null = null;
  world.rayCast(new Vec2(x, fromY), new Vec2(x, fromY - depth * down), (fixture, point, _normal, fraction) => {
    if ((fixture.getFilterCategoryBits() & (CATEGORY.ground | CATEGORY.prop | CATEGORY.mover)) === 0) return -1;
    // Just there: the end of a tilting deck moves, though its middle doesn't.
    const { x: vx, y: vy } = fixture.getBody().getLinearVelocityFromWorldPoint(point);
    found = { y: point.y, vx, vy, surface: tagOf(fixture)?.surface ?? null };
    return fraction;
  });
  return found;
}

export function stepWorld(world: World, tuning: Tuning): void {
  world.step(tuning.step, 10, 8);
}
