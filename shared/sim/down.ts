/**
 * Which way is down for one vehicle. Nearly always down the screen; in an
 * upside-down zone (upsideDown.ts) it's up.
 *
 * Everything that holds a vehicle up (legs, rotor, hover pads, bounces...)
 * works in the vehicle's own heights, which grow away from whatever it stands
 * on. `own()` turns a height, a rise or an upward push in the world into the
 * vehicle's own, and back again: on a ceiling it's just the other way round.
 * Left and right are the same either way.
 *
 * A vehicle on a ceiling is the mirror image of one on a floor: its wheels are
 * on top and its nose is still on the right. So its angle is 0 on the level
 * whichever way up it is, and what sticks out of it is mirrored (`side`).
 */
import type { Body, World } from 'planck';
import { levelOut, wrapAngle } from './angles.ts';
import { footingBelow, type Footing } from './physicsWorld.ts';

export type Way = 1 | -1;

export class Down {
  /** 1 as usual, -1 when up the screen is down. */
  way: Way = 1;
  /** Which way up it's built just now: -1 with its wheels on top. It follows `way` half-way through turning over (turnOver.ts). */
  side: Way = 1;

  own(height: number): number {
    return height * this.way;
  }

  /** What's under the vehicle, in its own heights: `from` is one too. */
  footing(world: World, x: number, from: number, depth: number): Footing | null {
    const found = footingBelow(world, x, this.own(from), depth, this.way);
    return found && { ...found, y: this.own(found.y), vy: this.own(found.vy) };
  }

  /** How far a body leans from level, −π..π. Positive lifts its right-hand end, off a floor or off a ceiling. */
  lean(body: Body): number {
    return wrapAngle(body.getAngle()) * this.way;
  }

  /** As `levelOut`, for a lean. */
  levelOut(body: Body, lean: number, gain: number): void {
    levelOut(body, lean * this.way, gain);
  }
}
