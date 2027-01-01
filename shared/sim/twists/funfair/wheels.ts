/**
 * Keeps whoever is going up a big wheel's wall the right way up. Arriving at
 * full speed just as a cabin sets off, a car gets its front wheels on and not
 * its back ones, and without this it would go over on its roof.
 */
import type { LevelBigWheel } from '../../../level/sections/funfair.ts';
import { levelOut } from '../../angles.ts';
import type { TwistContext } from '../twist.ts';

/** Within this much of the wall, either side of it, a vehicle is on the lift or just getting off, metres. */
const AT_THE_WALL_M = 5.5;
/** It may lean this far before it's helped, radians. */
const MAY_LEAN = 0.2;
/** How hard it's levelled out. */
const HELPS = 60;

export class WheelLifts {
  constructor(private readonly wheels: readonly LevelBigWheel[]) {}

  before({ car }: TwistContext): void {
    const { x, y } = car.at();
    const here = this.wheels.some(({ wall, road, bank }) => Math.abs(x - wall) < AT_THE_WALL_M && y > road && y < bank + 2);
    if (here && Math.abs(car.lean()) > MAY_LEAN) levelOut(car.chassis, 0, HELPS);
  }
}
