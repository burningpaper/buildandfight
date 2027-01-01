/**
 * Robots on ceilings (The Mothership). Up there, down is up: a robot stands
 * with its feet on the ceiling, and one that flies hangs under whoever is
 * driving along it.
 *
 * None of the robots' brains know this. A robot on a ceiling has its turn in a
 * world that is the other way up: its own height, the players, the walls and
 * everything it fires are turned over before it thinks, and back again after.
 * So each of them walks, leaps, aims and grabs up there just as it does on the
 * floor, and a player on the floor is, to it, somebody flying overhead.
 *
 * Robots that walk stay on the side the level put them on. Those that fly go
 * over to whichever side the player they're after is on.
 */
import { Vec2, type World } from 'planck';
import { groundBelow } from '../physicsWorld.ts';
import { ANTI_AIR, FLYING_KINDS, ROBOTS } from './kinds.ts';
import { CAR_RIDE_HEIGHT, type Box, type BrainContext, type Prey, type Robot, type RobotEvent } from './types.ts';

/** The parts of the world a robot's brain asks anything of. */
type Rays = Pick<World, 'rayCast'>;

/** This far from the ceiling it drives on, a vehicle is flying as far as the robots up there can tell, metres. */
const OFF_CEILING_M = 1.5;
/** A flyer looks this far up for a ceiling to hang from, metres. */
const CEILING_WITHIN_M = 14;

/** 1 for a robot the usual way up, -1 for one on a ceiling. */
export const wayOf = (robot: Pick<Robot, 'way'>): 1 | -1 => robot.way ?? 1;

/** The height of a point so many metres above the ground a robot is on, its own way up, whatever its lift. */
export const heightOver = (robot: Pick<Robot, 'y' | 'lift' | 'way'>, up: number): number => robot.y + wayOf(robot) * (robot.lift + up);

/** The height of its middle: what shots hit. */
export const middleOf = (robot: Pick<Robot, 'kind' | 'y' | 'lift' | 'way'>): number => heightOver(robot, ROBOTS[robot.kind].centreHeight);

const turned = (y: number): number => 0 - y;

/** The same world, turned over. */
export function turnedWorld(world: World): World {
  const rays: Rays = {
    rayCast: (from, to, see) =>
      world.rayCast(new Vec2(from.x, -from.y), new Vec2(to.x, -to.y), (fixture, point, normal, fraction) =>
        see(fixture, new Vec2(point.x, -point.y), new Vec2(normal.x, -normal.y), fraction)),
  };
  // Looking along a line is all that robots ever do with it.
  return rays as World;
}

const turnedBox = (box: Box): Box => ({ ...box, minY: turned(box.maxY), maxY: turned(box.minY) });

/** A player as the robots on a ceiling see them. `world` is the turned one. */
export function turnedPrey(prey: Prey, world: World): Prey {
  const y = turned(prey.y);
  const up = y - (groundBelow(world, prey.x, y, ANTI_AIR.sightUp) ?? -Infinity) - CAR_RIDE_HEIGHT;
  const onFloor = prey.down !== -1;
  return {
    ...prey,
    y,
    down: onFloor ? -1 : undefined,
    flying: onFloor || up > OFF_CEILING_M,
    flyingHigh: onFloor || up > ANTI_AIR.highM,
    drillBox: prey.drillBox && turnedBox(prey.drillBox),
    hurt: (attack) => prey.hurt({ ...attack, from: { x: attack.from.x, y: turned(attack.from.y) } }),
    shove: (vx, vy) => prey.shove(vx, turned(vy)),
    hold: (x, toY) => prey.hold(x, turned(toY)),
  };
}

/** Turns a robot's own heights over, and back. */
function turnHeights(robot: Robot): void {
  robot.y = turned(robot.y);
  robot.homeY = turned(robot.homeY);
}

const turnedEvent = (event: RobotEvent): RobotEvent => ('y' in event ? { ...event, y: turned(event.y) } : event);

/** One step for all the robots on ceilings. `real` is the step as the robots on the floor have it. */
export class CeilingStep {
  private turnedContext: BrainContext | null = null;

  constructor(private readonly real: BrainContext) {}

  /** Gives a robot on a ceiling its turn. `think` gets the whole step the other way up, and must use nothing else. */
  take(robot: Robot, think: (context: BrainContext) => void): void {
    const context = (this.turnedContext ??= this.turnOver());
    turnHeights(robot);
    think(context);
    turnHeights(robot);
    this.putBack(context);
  }

  private turnOver(): BrainContext {
    const { real } = this;
    const world = turnedWorld(real.world);
    return {
      ...real,
      world,
      preys: real.preys.map((prey) => turnedPrey(prey, world)),
      events: [],
      rockets: [],
      bullets: [],
      damage: (robot, amount) => {
        turnHeights(robot);
        real.damage(robot, amount);
        turnHeights(robot);
      },
    };
  }

  /** What it did and fired goes into the real step, the right way up. */
  private putBack(context: BrainContext): void {
    this.real.events.push(...context.events.splice(0).map(turnedEvent));
    for (const shot of context.bullets.splice(0)) this.real.bullets.push({ ...shot, y: turned(shot.y), vy: turned(shot.vy) });
    for (const shot of context.rockets.splice(0)) this.real.rockets.push({ ...shot, y: turned(shot.y), vy: turned(shot.vy) });
  }
}

/**
 * A flyer goes over to the side its prey is on, between attacks: from above
 * somebody on the floor to below somebody on the ceiling. Nothing about where
 * it is changes, only which way is up for it.
 */
export function followOver(robot: Robot, prey: Prey, world: World): void {
  const way = prey.down ?? 1;
  if (way === wayOf(robot) || robot.state !== 'awake' || robot.holding || !FLYING_KINDS.includes(robot.kind)) return;
  const middle = middleOf(robot);
  const ground = way === 1 ? groundBelow(world, robot.x, middle, CEILING_WITHIN_M) : ceilingAbove(world, robot.x, middle, CEILING_WITHIN_M);
  if (ground === null) return;
  robot.way = way;
  robot.y = ground;
  robot.lift = way * (middle - ground) - ROBOTS[robot.kind].centreHeight;
}

/** The underside of the first thing over a point, within so many metres, or null. */
export function ceilingAbove(world: World, x: number, fromY: number, within: number): number | null {
  const under = groundBelow(turnedWorld(world), x, -fromY, within);
  return under === null ? null : -under;
}
