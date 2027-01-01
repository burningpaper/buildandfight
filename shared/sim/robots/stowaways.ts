/**
 * Boingos that jump on a mine cart (Crystal Caverns). No other robot takes any
 * notice of a platform (movers.ts). A Boingo does, if its prey is riding a
 * cart: it leaps after the cart rather than at where the cart was, comes down
 * on the deck, and rides along, hopping and squashing as it does on the road.
 *
 * Where the deck meets the next platform it gets off. If the cart leaves it
 * behind over the chasm, it climbs back to where it started.
 *
 * Nothing is remembered: what a robot is standing on says it all. So if
 * another device takes over the robots, the ride goes on.
 */
import { Vec2, type World } from 'planck';
import { CATEGORY, groundBelow, type FixtureTag } from '../physicsWorld.ts';
import { CAR_RIDE_HEIGHT, type BrainContext, type Prey, type Robot } from './types.ts';

/** A chasm with carts over it: whoever is under `y` in there has fallen. */
export interface Chasm {
  from: number;
  to: number;
  y: number;
}

interface Deck {
  y: number;
  vx: number;
}

/** A robot, or a rider's wheels, no further off a deck than this are on it, metres. */
const ON_DECK_M = 1;
/** Solid ground this near a robot's feet is what it's standing on. */
const ON_GROUND_M = 0.4;
/** Somewhere to wait under the rails is never this far below home. */
const FALLEN_M = 3;

/** The mine cart's deck under (x, y), no more than `depth` below. */
export function deckBelow(world: World, x: number, y: number, depth: number): Deck | null {
  let deck: Deck | null = null;
  world.rayCast(new Vec2(x, y), new Vec2(x, y - depth), (fixture, point, _normal, fraction) => {
    if ((fixture.getFilterCategoryBits() & CATEGORY.mover) === 0 || !(fixture.getUserData() as FixtureTag).cart) return -1;
    deck = { y: point.y, vx: fixture.getBody().getLinearVelocity().x };
    return fraction;
  });
  return deck;
}

const standsOn = (world: World, robot: Robot) => deckBelow(world, robot.x, robot.y + ON_DECK_M, 2 * ON_DECK_M);
const ridesOn = (world: World, prey: Prey) => (prey.flying ? null : deckBelow(world, prey.x, prey.y, CAR_RIDE_HEIGHT + ON_DECK_M));

/** Keeps a leap going after the cart it's meant for, with `left` seconds of it to go. A hop is only ever along the robot's own. */
export function followCart(robot: Robot, { world, prey, dt }: BrainContext, left: number): void {
  const deck = robot.hopping ? standsOn(world, robot) : ridesOn(world, prey);
  if (!deck) return;
  robot.toX += deck.vx * dt;
  robot.y += (deck.y - robot.y) * Math.min(1, dt / Math.max(dt, left));
}

/** Takes a robot that isn't in the air along with the cart it's on. */
export function rideCart(robot: Robot, world: World, dt: number): void {
  if (robot.kind !== 'boingo' || robot.state === 'busy' || robot.lift > 0.05) return;
  if (groundBelow(world, robot.x, robot.y + ON_GROUND_M, 2 * ON_GROUND_M) !== null) return;
  const deck = standsOn(world, robot);
  if (!deck) return;
  robot.x += deck.vx * dt;
  robot.y = deck.y;
}

/** Down in a chasm, well below where it waits. */
export function hasFallen(robot: Robot, chasms: readonly Chasm[]): boolean {
  if (robot.kind !== 'boingo' || robot.state === 'busy' || robot.y > robot.homeY - FALLEN_M) return false;
  return chasms.some(({ from, to, y }) => robot.x > from && robot.x < to && robot.y < y);
}
