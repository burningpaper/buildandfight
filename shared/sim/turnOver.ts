/**
 * The moment after down has changed for a vehicle (down.ts): it floats across
 * to its new ground, rolling over on the way, and comes down on its wheels.
 *
 * It rolls over sideways, as an aeroplane does, so its nose goes on pointing
 * to the right. Seen from the side that's a picture getting flatter and
 * flatter, then growing again the other way up (`roll`). The physics has no
 * such thing as half a roll: the vehicle turns into its own mirror image in
 * the middle of it, when it looks flat.
 *
 * Left to the physics, a car would land on its roof, or catch its nose and
 * spin. So every piece of it is moved as one: a steady float, and a roll
 * that always takes the same time and always ends the right way up.
 */
import type { Body } from 'planck';
import { wrapAngle } from './angles.ts';
import type { Down } from './down.ts';

export const TURN_OVER = {
  /** How long the roll takes, seconds. */
  seconds: 0.9,
  /** It gets off the ground before it starts to roll, seconds. */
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

/** Even edge on, it's this thick, as a share of its height: nothing is ever drawn with no height at all. */
const THINNEST = 0.06;

export interface Drift {
  vx: number;
  vy: number;
  spin: number;
}

export class TurnOver {
  private time = 0;
  private readonly fromAngle: number;
  /** How far round the roll it starts and ends: 0 on its wheels on a floor, π on a ceiling. */
  private readonly fromRoll: number;
  private readonly toRoll: number;

  /** `roll`: how it looks as it starts, in case it was still turning over the other way. */
  constructor(
    private readonly chassis: Body,
    private readonly down: Down,
    roll: number,
  ) {
    this.fromAngle = wrapAngle(chassis.getAngle());
    this.fromRoll = Math.acos(Math.max(-1, Math.min(1, roll)));
    this.toRoll = down.way === 1 ? 0 : Math.PI;
  }

  /** The right way up again. */
  get turned(): boolean {
    return this.time >= TURN_OVER.liftOffSeconds + TURN_OVER.seconds;
  }

  get tooLong(): boolean {
    return this.time >= TURN_OVER.longest;
  }

  /** How tall it looks, as a share of its height: 1 on its wheels, -1 the other way up, and hardly anything half-way round. */
  get roll(): number {
    const share = Math.cos(this.fromRoll + (this.toRoll - this.fromRoll) * this.progress());
    return (share < 0 ? -1 : 1) * Math.max(THINNEST, Math.abs(share));
  }

  /** How the whole vehicle moves in the next step. `steer` is -1, 0 or 1. */
  step(dt: number, steer: number): Drift {
    this.time += dt;
    const { x: vx, y: vy } = this.chassis.getLinearVelocity();
    const wanted = steer === 0 ? Math.max(-TURN_OVER.alongSpeed, Math.min(TURN_OVER.alongSpeed, vx)) : steer * TURN_OVER.alongSpeed;
    return {
      vx: towards(vx, wanted, TURN_OVER.alongAccel * dt),
      vy: towards(vy, this.down.own(-TURN_OVER.floatSpeed), TURN_OVER.floatAccel * dt),
      // However it was leaning, it's level by the time it has rolled over.
      spin: wrapAngle(this.fromAngle * (1 - this.progress()) - this.chassis.getAngle()) / dt,
    };
  }

  /** 0 to 1, gently at both ends. */
  private progress(): number {
    const t = Math.max(0, Math.min(1, (this.time - TURN_OVER.liftOffSeconds) / TURN_OVER.seconds));
    return t * t * (3 - 2 * t);
  }
}

function towards(from: number, to: number, most: number): number {
  return from + Math.max(-most, Math.min(most, to - from));
}
