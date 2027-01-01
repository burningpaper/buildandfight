/**
 * A hall you can drive upside down in (sim/upsideDown.ts): flat road, a
 * ceiling over it, a pad on the floor that takes you up and one on the
 * ceiling that brings you down again.
 *
 * A vehicle floating across also goes up to 13 m along (16 m in a hall 10 m
 * high), so there has to be ceiling that far past a floor pad, and floor that
 * far past a ceiling pad.
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';
import type { LevelGravityPad, LevelUpsideDown } from '../types.ts';

export const HALL = {
  /** Floor to ceiling, metres. From 7 to 10 is good: any lower is cramped, any higher is a long way to float. */
  height: 8,
  /** So thick that nobody who falls off its end can come down on top of it, metres. */
  thick: 5,
  padWidth: 2.4,
} as const;

export interface HallOptions {
  id: string;
  length: number;
  height?: number;
  /**
   * The pieces of ceiling, each a line of [metres along the hall, metres it
   * hangs down below the hall's height], left to right. One flat piece from
   * end to end when left out. Between two pieces there's a gap.
   */
  ceilings?: readonly (readonly GroundPoint[])[];
  /** Metres along the hall. */
  floorPads: readonly number[];
  ceilingPads?: readonly number[];
}

/** Lays the hall from where the road has got to, its floor flat. */
export function upsideDownHall(b: LevelBuilder, { id, length, height = HALL.height, ceilings = [[[0, 0], [length, 0]]], floorPads, ceilingPads = [] }: HallOptions): LevelUpsideDown {
  const [x, y] = b.end;
  const top = y + height;
  const undersides = ceilings.map((line) => line.map(([along, hangs]): GroundPoint => [x + along, top - hangs]));
  for (const underside of undersides) {
    const [left, right] = [underside[0]!, underside[underside.length - 1]!];
    b.solid('ceiling', [...underside, [right[0], top + HALL.thick], [left[0], top + HALL.thick]]).stroke(b.edgeStyle, underside);
  }
  const pads: LevelGravityPad[] = [
    ...floorPads.map((along, i) => ({ id: `${id}-up-${i + 1}`, x: x + along, y, width: HALL.padWidth, on: 'floor' as const })),
    ...ceilingPads.map((along, i) => ({ id: `${id}-down-${i + 1}`, x: x + along, y: heightOn(undersides, x + along), width: HALL.padWidth, on: 'ceiling' as const })),
  ];
  const zone: LevelUpsideDown = { id, from: x, to: x + length, pads };
  b.road([[x + length, y]]).upsideDown(zone);
  return zone;
}

function heightOn(lines: readonly (readonly GroundPoint[])[], x: number): number {
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [[ax, ay], [bx, by]] = [line[i - 1]!, line[i]!];
      if (x >= ax && x <= bx && bx > ax) return ay + ((x - ax) / (bx - ax)) * (by - ay);
    }
  }
  throw new Error(`no ceiling at x = ${x} for a gravity pad`);
}
