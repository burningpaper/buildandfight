/**
 * Conveyor belts (Robot Factory).
 *
 * - How fast a belt runs, and how far its top has gone, depends on the shared
 *   clock alone, so the arrows and crates on it are in the same place on
 *   every screen.
 * - It never goes anywhere itself. Each step it's put back where it belongs
 *   and set moving at the speed of its top, and whatever touches it (wheels,
 *   feet, skids) is carried along as it would be by a wagon.
 * - Robots aren't physics bodies, so they're moved along by hand, by the
 *   device that runs them.
 */
import { Chain, Vec2, type Body, type World } from 'planck';
import type { LevelBelt } from '../../../level/sections/factory.ts';
import { CATEGORY, GROUND_FRICTION, type FixtureTag } from '../../physicsWorld.ts';
import { topAt } from '../../pillars.ts';
import { rollAlong } from '../../robots/ground.ts';
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, type Prey, type Robot } from '../../robots/types.ts';
import type { TwistContext } from '../twist.ts';

export const BELT = {
  /** A belt that switches takes this long to turn round, seconds: gently enough that nobody rolls over. */
  turnsIn: 1.5,
  /** Its lamps blink for this long first. */
  warning: 1.2,
  /** What's this close above a belt is on it, metres. */
  rideHeight: 1.6,
  /** A belt further off than this from my car stands still, where nobody sees, metres. */
  runsWithin: 45,
  /** A sleeping robot waits where it is until somebody is this close. Every robot that moves has to be told to the other iPads. */
  sleepersWithin: 24,
  /** ...and isn't carried nearer than this to the end, metres. */
  endRoom: 1.2,
  robotStepUp: 0.5,
  robotDrop: 1,
  /** A crate's half width, and its height, metres. */
  crateHalf: 0.45,
  crateHeight: 0.8,
  /** Nobody hears a belt turn round from further off than this, metres. */
  earshot: 14,
} as const;

/** These fly, and mind their own height. */
const FLIERS: readonly Robot['kind'][] = ['buzzbolt', 'stormpuff', 'saucerer'];

const wrap = (value: number, length: number): number => ((value % length) + length) % length;

/** How fast a belt's top runs at `time`, m/s: to the right when positive. */
export function beltSpeed({ speed, switches }: LevelBelt, time: number): number {
  if (!switches) return speed;
  const half = switches.every / 2;
  const t = wrap(time + switches.start, switches.every);
  const turned = Math.min(1, (2 * (t % half)) / BELT.turnsIn - 1);
  return t < half ? speed * turned : -speed * turned;
}

/** How far its top has gone since the clock began, metres. One that switches comes back to where it was each time round. */
export function beltTravel({ speed, switches }: LevelBelt, time: number): number {
  if (!switches) return speed * time;
  const half = switches.every / 2;
  const t = wrap(time + switches.start, switches.every);
  const since = t % half;
  const gone = since < BELT.turnsIn ? (since * since) / BELT.turnsIn - since : since - BELT.turnsIn;
  return speed * (t < half ? gone : half - BELT.turnsIn - gone);
}

/** Its lamps are blinking: it's about to run the other way. */
export function aboutToTurn({ switches }: LevelBelt, time: number): boolean {
  return switches !== undefined && wrap(time + switches.start, switches.every / 2) > switches.every / 2 - BELT.warning;
}

export const endsOf = ({ top }: LevelBelt): [number, number] => [top[0]![0], top[top.length - 1]![0]];

export interface Crate {
  /** Which trip of which crate: one that's been smashed is back on its next trip. */
  id: string;
  x: number;
  /** Its foot. */
  y: number;
}

/** The crates on a belt now. They drop out of a chute at one end, and down a hatch at the other. */
export function cratesOn(belt: LevelBelt, time: number): Crate[] {
  if (!belt.cratesEvery) return [];
  const [left, right] = endsOf(belt);
  const room = right - left - 2 * BELT.endRoom;
  const count = Math.max(1, Math.floor(room / belt.cratesEvery));
  return Array.from({ length: count }, (_, i) => {
    const along = (i * room) / count + beltTravel(belt, time);
    const x = left + BELT.endRoom + wrap(along, room);
    return { id: `${belt.id}-crate-${i}-${Math.floor(along / room)}`, x, y: topAt(belt.top, x)! };
  });
}

interface Running {
  def: LevelBelt;
  body: Body;
  /** Along its top, left to right, one metre long. */
  along: Vec2;
}

export class Belts {
  private readonly belts: Running[];
  private readonly smashed = new Set<string>();
  private readonly turning = new Map<string, boolean>();

  constructor(world: World, defs: readonly LevelBelt[]) {
    this.belts = defs.map((def) => {
      const [from, to] = [def.top[0]!, def.top[def.top.length - 1]!];
      const along = new Vec2(to[0] - from[0], to[1] - from[1]);
      along.normalize();
      return { def, body: addBelt(world, def), along };
    });
  }

  /** Before the physics step: every belt near my car runs, and carries the robots on it. */
  before({ time, dt, car, world, robots, me, others, leads }: TwistContext): void {
    const { x } = car.at();
    for (const { def, body, along } of this.belts) {
      const speed = beltSpeed(def, time);
      const [left, right] = endsOf(def);
      const near = x > left - BELT.runsWithin && x < right + BELT.runsWithin;
      if (near || body.getLinearVelocity().lengthSquared() > 0) {
        body.setTransform(new Vec2(0, 0), 0);
        body.setLinearVelocity(near ? along.clone().mul(speed) : new Vec2(0, 0));
      }
      if (leads) for (const robot of robots) if (rides(robot, def)) carry(world, robot, def, speed * along.x * dt, [me, ...others]);
    }
  }

  after({ time, me, tell }: TwistContext): void {
    for (const { def } of this.belts) {
      const [left, right] = endsOf(def);
      const turning = aboutToTurn(def, time);
      const near = me.x > left - BELT.earshot && me.x < right + BELT.earshot;
      if (near && turning && this.turning.get(def.id) === false) tell('beltTurning', Math.max(left, Math.min(right, me.x)), def.top[0]![1], def.id);
      this.turning.set(def.id, turning);
      if (near) this.smash(def, time, me, tell);
    }
  }

  isSmashed(crate: string): boolean {
    return this.smashed.has(crate);
  }

  /** The belt something is on, if it's on one. */
  under({ x, y }: { x: number; y: number }): LevelBelt | null {
    return this.belts.find(({ def }) => {
      const top = topAt(def.top, x);
      return top !== null && y > top && y < top + BELT.rideHeight;
    })?.def ?? null;
  }

  /** Driving into a crate breaks it, and that's all: they're there for the fun of it. */
  private smash(belt: LevelBelt, time: number, me: Prey, tell: TwistContext['tell']): void {
    if (!me.alive()) return;
    for (const { id, x, y } of cratesOn(belt, time)) {
      const under = me.y - CAR_RIDE_HEIGHT - y;
      if (this.smashed.has(id) || Math.abs(x - me.x) > CAR_HALF_LENGTH + BELT.crateHalf || under > BELT.crateHeight || under < -1) continue;
      this.smashed.add(id);
      tell('crateSmashed', x, y + BELT.crateHeight / 2, id);
    }
  }
}

/** A robot standing on this belt, and not in the middle of a leap. */
function rides(robot: Robot, belt: LevelBelt): boolean {
  if (robot.state === 'destroyed' || robot.state === 'away' || robot.lift > 0 || robot.leaping || robot.hopping || FLIERS.includes(robot.kind)) return false;
  const top = topAt(belt.top, robot.x);
  return top !== null && Math.abs(top - robot.y) < BELT.robotStepUp;
}

function carry(world: World, robot: Robot, belt: LevelBelt, distance: number, players: readonly { x: number }[]): void {
  if (robot.state === 'asleep') {
    const [left, right] = endsOf(belt);
    const to = robot.x + distance;
    if (to < left + BELT.endRoom || to > right - BELT.endRoom || !players.some(({ x }) => Math.abs(x - robot.x) < BELT.sleepersWithin)) return;
  }
  rollAlong(world, robot, distance, BELT.robotStepUp, BELT.robotDrop);
}

/** On the ground a belt is a line lying on it. Over a pit it's a slab. */
function addBelt(world: World, { id, top, thick }: LevelBelt): Body {
  const body = world.createBody({ type: 'kinematic' });
  const under = thick ? [...top].reverse().map(([x, y]) => new Vec2(x, Math.min(y, top[top.length - 1]![1]) - thick)) : [];
  body.createFixture(new Chain([...top.map(([x, y]) => new Vec2(x, y)), ...under], under.length > 0), {
    friction: GROUND_FRICTION,
    filterCategoryBits: CATEGORY.ground,
    userData: { kind: 'ground', id } satisfies FixtureTag,
  });
  return body;
}
