/**
 * Bumper cars. They drive up and down their own bit of floor, and whoever
 * they touch is bumped away from their middle: back the way you came, or, if
 * you got bumped from behind, on your way. It doesn't hurt. Then that one
 * leaves you alone for a moment, so nobody is ever held up.
 */
import type { LevelBumperCar } from '../../../level/sections/funfair.ts';
import { motionAt } from '../../movers.ts';
import { carBox, overlaps } from '../../robots/boxes.ts';
import type { Prey } from '../../robots/index.ts';
import type { TwistContext } from '../twist.ts';

export const BUMPER_CAR = {
  halfLength: 1.2,
  height: 1.5,
  /** The bump, m/s: along, and up. */
  shove: 7,
  shoveUp: 2.5,
  /** Seconds before the same one can bump the same vehicle again. */
  rest: 1.8,
} as const;

/** The floor under its middle at `time`, and its speed there, m/s. */
export function bumperCarAt({ motion }: LevelBumperCar, time: number): { x: number; y: number; vx: number } {
  const { x, y } = motionAt(motion, time);
  return { x, y, vx: (motionAt(motion, time + 0.02).x - x) / 0.02 };
}

export function bumps(car: LevelBumperCar, time: number, prey: Pick<Prey, 'x' | 'y'>): boolean {
  const { x, y } = bumperCarAt(car, time);
  return overlaps({ minX: x - BUMPER_CAR.halfLength, maxX: x + BUMPER_CAR.halfLength, minY: y, maxY: y + BUMPER_CAR.height }, carBox(prey));
}

export class BumperCars {
  /** When each may bump me again, by the shared clock. */
  private readonly until = new Map<string, number>();

  constructor(readonly cars: readonly LevelBumperCar[]) {}

  after({ me, time, tell }: TwistContext): void {
    if (!me.alive()) return;
    for (const car of this.cars) {
      const until = this.until.get(car.id) ?? 0;
      // The clock can jump back, when the server's turns out to be earlier.
      const resting = time < until && until - time <= BUMPER_CAR.rest;
      if (resting || !bumps(car, time, me)) continue;
      this.until.set(car.id, time + BUMPER_CAR.rest);
      const { x, y } = bumperCarAt(car, time);
      me.shove(Math.sign(me.x - x || 1) * BUMPER_CAR.shove, BUMPER_CAR.shoveUp);
      tell('bump', (me.x + x) / 2, y + 0.8, car.id);
    }
  }
}
