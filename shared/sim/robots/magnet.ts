/**
 * The magnet, on the nose (Train Yard's prize). It works by itself:
 *
 * - Health pickups in front of it fly to it.
 * - Zipbugs and Buzzbolts come off their feet and clang onto its poles. A
 *   Zipbug bursts. A Buzzbolt hangs there dizzy for a moment, and can't shoot
 *   until it drops off.
 * - Bigger robots are too heavy to pull. They're held still for a moment.
 * - Snapjaw is far too heavy for either.
 *
 * Every robot gets a rest before the magnet can have it again, so it helps in
 * a fight without winning it for you.
 *
 * Robots and pickups are run by one device, and so is this. `Robot.gripped`
 * goes across with the rest of a robot, so all players see who is held.
 */
import type { World } from 'planck';
import { groundNear, rollAlong } from './ground.ts';
import { PICKUP_REACH, ROBOTS, ZIPBUG, type RobotKind } from './kinds.ts';
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, type Pickup, type Prey, type Robot, type RobotEvent } from './types.ts';

export const MAGNET = {
  /** How far in front of the car's middle it reaches, and how far up and down, metres. */
  reach: 9,
  upDown: 4.5,
  /** How fast it pulls a small robot in, and a pickup, on top of the car's own speed, m/s. */
  pullSpeed: 11,
  pickupSpeed: 9,
  /** A small robot is held this long, counting the way in, seconds. */
  holdsSmall: 1.8,
  /** What hitting the poles does to it: the end of a Zipbug, and most of a Buzzbolt. */
  clang: 40,
  /** How high up the poles are, over the ground the car stands on, metres. */
  polesUp: 0.8,
  /** A big robot stands still this long, seconds. */
  holdsBig: 1.2,
  /** Then it leaves that robot alone for this long, seconds. */
  restSmall: 4,
  restBig: 7,
} as const;

/** How hard the magnet pulls on each kind. */
const PULL: Record<RobotKind, 'small' | 'big' | 'none'> = {
  zipbug: 'small', buzzbolt: 'small', boingo: 'big', rumbleball: 'big', blockhead: 'big', snapjaw: 'none',
  chatterbox: 'big', rivetron: 'big', stormpuff: 'none', saucerer: 'none', moltworm: 'none',
};

export interface MagnetContext {
  world: World;
  dt: number;
  events: RobotEvent[];
  damage(robot: Robot, amount: number): void;
}

export class Magnets {
  /** Seconds until a magnet can have each robot again. */
  private readonly rest = new Map<string, number>();
  /** The small ones that have hit the poles this time. */
  private readonly clanged = new Set<string>();

  /** One robot's turn. True while a magnet has it: then it does nothing by itself. */
  hold(robot: Robot, preys: readonly Prey[], ctx: MagnetContext): boolean {
    this.rest.set(robot.id, Math.max(0, (this.rest.get(robot.id) ?? 0) - ctx.dt));
    const prey = preys.find((p) => p.alive() && p.magnet && inFront(p, robot, robot.gripped > 0));
    if (robot.gripped > 0) {
      robot.gripped = prey ? Math.max(0, robot.gripped - ctx.dt) : 0;
      if (!prey || robot.gripped === 0) return this.drop(robot);
    } else if (!prey || !this.catches(robot)) return false;
    // So nothing it touches is hurt by it, until it has let go.
    robot.touchRearm = Math.max(robot.touchRearm, 0.3);
    if (PULL[robot.kind] === 'small') this.pullIn(robot, prey, ctx);
    return true;
  }

  /** Pickups in front of a magnet fly to it. `collectPickups` does the rest. */
  pull(pickups: readonly Pickup[], preys: readonly Prey[], dt: number): void {
    for (const pickup of pickups) {
      const prey = preys.find((p) => p.alive() && p.magnet && inFront(p, pickup));
      if (!prey) continue;
      const [dx, dy] = [prey.x - pickup.x, prey.y - CAR_RIDE_HEIGHT - pickup.y];
      const away = Math.hypot(dx, dy);
      if (away < PICKUP_REACH / 2) continue;
      const step = Math.min(away, (MAGNET.pickupSpeed + Math.abs(prey.vx)) * dt) / away;
      pickup.x += dx * step;
      pickup.y += dy * step;
    }
  }

  private catches(robot: Robot): boolean {
    // Only on its feet and awake: nothing is stopped halfway through a leap or a charge.
    if (PULL[robot.kind] === 'none' || robot.state !== 'awake' || (this.rest.get(robot.id) ?? 0) > 0) return false;
    if (PULL[robot.kind] === 'big' && robot.lift > 0.05) return false;
    robot.gripped = PULL[robot.kind] === 'small' ? MAGNET.holdsSmall : MAGNET.holdsBig;
    return true;
  }

  private drop(robot: Robot): false {
    const small = PULL[robot.kind] === 'small';
    this.rest.set(robot.id, small ? MAGNET.restSmall : MAGNET.restBig);
    this.clanged.delete(robot.id);
    if (!small) return false;
    // It shakes itself before it goes for anyone again.
    robot.timer = 0;
    robot.cooldown = ZIPBUG.cooldown;
    return false;
  }

  /** Towards the poles, and onto them. */
  private pullIn(robot: Robot, prey: Prey, { world, dt, events, damage }: MagnetContext): void {
    const { radius, centreHeight } = ROBOTS[robot.kind];
    const want = prey.x + CAR_HALF_LENGTH + radius;
    const step = (MAGNET.pullSpeed + Math.abs(prey.vx)) * dt;
    const dx = Math.max(-step, Math.min(step, want - robot.x));
    if (robot.kind === 'zipbug') rollAlong(world, robot, dx, ZIPBUG.maxStepUp, ZIPBUG.maxDrop);
    else {
      robot.x += dx;
      robot.y = groundNear(world, robot.x, robot.y);
      const down = prey.y - CAR_RIDE_HEIGHT + MAGNET.polesUp - centreHeight - robot.y;
      robot.lift += Math.max(-step, Math.min(step, down - robot.lift));
    }
    if (Math.abs(robot.x - want) > 0.2 || this.clanged.has(robot.id)) return;
    this.clanged.add(robot.id);
    events.push({ type: 'robotStunned', id: robot.id });
    damage(robot, MAGNET.clang);
  }
}

/** Whether the magnet can feel something there. One it's already holding gets a little more room, so it doesn't let go by accident. */
function inFront(prey: Prey, { x, y, lift = 0 }: { x: number; y: number; lift?: number }, held = false): boolean {
  const slack = held ? 2 : 0;
  const ahead = x - prey.x;
  return ahead > -slack && ahead < MAGNET.reach + slack && Math.abs(y + lift - prey.y) < MAGNET.upDown + slack;
}
