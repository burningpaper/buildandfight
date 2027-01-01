/**
 * Which way is down for one vehicle. Nearly always down the screen; in an
 * upside-down zone (upsideDown.ts) it's up.
 *
 * Everything that holds a vehicle up (legs, rotor, hover pads, bounces...)
 * works in the vehicle's own heights, which grow away from whatever it stands
 * on. `own()` turns a height, a rise or an upward push in the world into the
 * vehicle's own, and back again: on a ceiling it's just the other way round.
 * Left and right are the same either way.
 */
import type { Body, World } from 'planck';
import { levelOut, wrapAngle } from './angles.ts';
import { footingBelow, type Footing } from './physicsWorld.ts';

export type Way = 1 | -1;

export class Down {
  /** 1 as usual, -1 when up the screen is down. */
  way: Way = 1;

  own(height: number): number {
    return height * this.way;
  }

  /** What's under the vehicle, in its own heights: `from` is one too. */
  footing(world: World, x: number, from: number, depth: number): Footing | null {
    const found = footingBelow(world, x, this.own(from), depth, this.way);
    return found && { ...found, y: this.own(found.y), vy: this.own(found.vy) };
  }

  /** How far a body leans from the right way up, −π..π. Positive lifts its right-hand end, off a floor or off a ceiling. */
  lean(body: Body): number {
    return wrapAngle(this.angleFor(0) - body.getAngle()) * -this.way;
  }

  /** The angle in the world of a vehicle that leans this much. */
  angleFor(lean: number): number {
    return this.way === 1 ? lean : Math.PI - lean;
  }

  /** As `levelOut`, for a lean. */
  levelOut(body: Body, lean: number, gain: number): void {
    if (this.way === 1) return levelOut(body, lean, gain);
    const accel = gain * wrapAngle(this.angleFor(lean) - body.getAngle()) - 2 * Math.sqrt(gain) * body.getAngularVelocity();
    body.applyTorque(body.getInertia() * accel, true);
  }
}
