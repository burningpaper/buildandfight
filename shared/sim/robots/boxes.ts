/** Boxes for "is this touching that": the car's, and the test itself. */
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, type Box, type Prey } from './types.ts';

/** How far the car's roof is from its centre. */
const ROOF_M = 0.9;

/** The car's body as a box, from its centre. */
export function carBox(prey: Pick<Prey, 'x' | 'y' | 'down'>): Box {
  const [under, over] = prey.down === -1 ? [ROOF_M, CAR_RIDE_HEIGHT] : [CAR_RIDE_HEIGHT, ROOF_M];
  return { minX: prey.x - CAR_HALF_LENGTH, maxX: prey.x + CAR_HALF_LENGTH, minY: prey.y - under, maxY: prey.y + over };
}

/** Whether a shot is inside the car, `above` metres over its centre. Shots pass under it a little sooner than its wheels would say. */
export function shotHits(prey: Pick<Prey, 'down'>, above: number): boolean {
  const up = above * (prey.down ?? 1);
  return up < ROOF_M && up > -0.6;
}

export function overlaps(a: Box, b: Box): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}
