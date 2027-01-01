/**
 * The propeller, Deep Sea's prize. Hold Float:
 *
 * - out of the water, and it slows your fall. It never lifts you, and it
 *   holds you back from gliding far, so every gap and wall in the game is
 *   still as wide and as high as it was.
 * - under water, and you swim up, to a little way above the bottom. Left and
 *   right swim you along.
 *
 * A second propeller spins too, but does nothing more.
 */
import { type Body, type World } from 'planck';
import type { Tuning } from '../tuning.ts';
import type { Down } from './down.ts';
import { WATER, swimAlong, underWater } from './water.ts';

export const PROPELLER = {
  /** Falling under it settles at this speed, m/s... */
  fallSpeed: 2.5,
  /** ...and it pushes up at most this many times gravity, so a long fall is caught gently, not with a jerk. */
  mostPush: 2.5,
  /** Floating down, anything faster along than this is slowed to it, m/s, this firmly (per second). */
  glideSpeed: 6,
  glideHold: 1.6,
  /** Under water: how fast it climbs, m/s, and how high above the bottom, metres. */
  climbSpeed: 3.2,
  ceilingM: 5,
  /** The climb eases off over this much below the ceiling, metres. */
  ceilingEaseM: 1.5,
  /** Above the ceiling (past a cliff) it lets you down at this speed, m/s. */
  sinkSpeed: 1.2,
  /** Hanging from it, a car leans no further than this, degrees. */
  leanDegrees: 10,
} as const;

/** How far down to look for the bottom, metres. */
const LOOK_DOWN_M = 60;
/** The middle of a car or a walker standing on the ground is about this far above it, metres. */
const STANDING_M = 0.85;

export interface PropellerPush {
  /** m/s², the same for every part of the vehicle. `up` is away from the ground it stands on (down.ts). */
  along: number;
  up: number;
}

export class Propeller {
  private held = false;

  constructor(
    private readonly chassis: Body,
    private readonly world: World,
    private readonly tuning: Tuning,
    private readonly down: Down,
  ) {}

  /** Spinning fast, because Float is held. */
  get turning(): boolean {
    return this.held;
  }

  /** How far off the bottom it has swum, metres: robots treat it as they do a helicopter. 0 out of the water. */
  height(): number {
    return underWater(this.tuning) ? this.offTheGround() : 0;
  }

  /** Call once per physics step. Null when there's nothing to push. */
  push(held: boolean, throttle: number, grounded: boolean): PropellerPush | null {
    this.held = held;
    if (!held) return null;
    return underWater(this.tuning) ? this.swim(throttle) : this.float(grounded);
  }

  private swim(throttle: number): PropellerPush {
    const { vx, vy } = this.speed();
    const room = PROPELLER.ceilingM - this.offTheGround();
    const wanted = room > 0 ? PROPELLER.climbSpeed * Math.min(1, room / PROPELLER.ceilingEaseM) : -PROPELLER.sinkSpeed;
    const up = this.tuning.gravity + WATER.liftGain * (wanted - vy);
    return { along: throttle === 0 ? 0 : swimAlong(throttle, vx), up: Math.max(0, Math.min(WATER.maxLift, up)) };
  }

  /** Like a parachute: nothing at all on the way up, and as much as your weight at `fallSpeed`. */
  private float(grounded: boolean): PropellerPush | null {
    const { vx, vy } = this.speed();
    if (grounded || vy >= 0) return null;
    const tooFast = Math.max(0, Math.abs(vx) - PROPELLER.glideSpeed);
    return {
      along: -Math.sign(vx) * tooFast * PROPELLER.glideHold,
      up: this.tuning.gravity * Math.min(PROPELLER.mostPush, -vy / PROPELLER.fallSpeed),
    };
  }

  private speed(): { vx: number; vy: number } {
    const { x, y } = this.chassis.getLinearVelocity();
    return { vx: x, vy: this.down.own(y) };
  }

  private offTheGround(): number {
    const { x, y: worldY } = this.chassis.getPosition();
    const y = this.down.own(worldY);
    const bottom = this.down.footing(this.world, x, y, LOOK_DOWN_M);
    return bottom === null ? LOOK_DOWN_M : Math.max(0, y - bottom.y - STANDING_M);
  }
}
