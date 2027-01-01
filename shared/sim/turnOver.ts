/**
 * The moment after down has changed for a vehicle (down.ts): it floats across
 * to its new ground, turning over on the way, and comes down on its wheels.
 *
 * Left to the physics, a car would land on its roof, or catch its nose and
 * spin. So every piece of it is moved as one: a steady float, and half a turn
 * that always takes the same time and always ends the right way up.
 */
import type { Body } from 'planck';
import { wrapAngle } from './angles.ts';
import type { Down } from './down.ts';

export const TURN_OVER = {
  /** How long the half turn takes, seconds. */
  seconds: 0.9,
  /** It gets off the ground before it starts to turn, or its nose would hit the floor, seconds. */
  liftOffSeconds: 0.15,
  /** How fast it floats across, m/s, and how quickly it gets to that, m/s². */
  floatSpeed: 4.5,
  floatAccel: 20,
  /** Left and right still steer it, up to this fast, m/s. Coming in faster, it's slowed to it. */
  alongSpeed: 7,
  alongAccel: 10,
  /** Something this close under its middle: it's there, metres. */
  arrivedM: 1.4,
  /** Nothing to land on for this long: it falls like anything else, seconds. */
  longest: 4,
} as const;

export interface Drift {
  vx: number;
  vy: number;
  spin: number;
}

export class TurnOver {
  private time = 0;
  private readonly from: number;
  private readonly turn: number;

  constructor(
    private readonly chassis: Body,
    private readonly down: Down,
  ) {
    this.from = chassis.getAngle();
    this.turn = halfTurn(wrapAngle(down.angleFor(0) - this.from), chassis.getLinearVelocity().x < 0 ? -1 : 1);
  }

  /** The right way up again. */
  get turned(): boolean {
    return this.time >= TURN_OVER.liftOffSeconds + TURN_OVER.seconds;
  }

  get tooLong(): boolean {
    return this.time >= TURN_OVER.longest;
  }

  /** How the whole vehicle moves in the next step. `steer` is -1, 0 or 1. */
  step(dt: number, steer: number): Drift {
    this.time += dt;
    const { x: vx, y: vy } = this.chassis.getLinearVelocity();
    const wanted = steer === 0 ? Math.max(-TURN_OVER.alongSpeed, Math.min(TURN_OVER.alongSpeed, vx)) : steer * TURN_OVER.alongSpeed;
    return {
      vx: towards(vx, wanted, TURN_OVER.alongAccel * dt),
      vy: towards(vy, this.down.own(-TURN_OVER.floatSpeed), TURN_OVER.floatAccel * dt),
      spin: (this.angleNow() - this.chassis.getAngle()) / dt,
    };
  }

  private angleNow(): number {
    const t = Math.max(0, Math.min(1, (this.time - TURN_OVER.liftOffSeconds) / TURN_OVER.seconds));
    return this.from + this.turn * t * t * (3 - 2 * t);
  }
}

/** Nearly half a turn can go either way round: nose up the way it's travelling. Much less goes the short way. */
function halfTurn(shortest: number, way: number): number {
  return Math.abs(shortest) > Math.PI / 2 && shortest * way < 0 ? shortest + 2 * Math.PI * way : shortest;
}

function towards(from: number, to: number, most: number): number {
  return from + Math.max(-most, Math.min(most, to - from));
}
