/** Boxes for "is this touching that": the car's, and the test itself. */
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, type Box, type Prey } from './types.ts';

/** The car's body as a box, from its centre. */
export function carBox(prey: Pick<Prey, 'x' | 'y'>): Box {
  return { minX: prey.x - CAR_HALF_LENGTH, maxX: prey.x + CAR_HALF_LENGTH, minY: prey.y - CAR_RIDE_HEIGHT, maxY: prey.y + 0.9 };
}

export function overlaps(a: Box, b: Box): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}
