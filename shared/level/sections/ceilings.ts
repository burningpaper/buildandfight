/**
 * A hall you can drive upside down in (sim/upsideDown.ts): flat road, a
 * ceiling over it, pads on the floor that take you up and pads on the
 * ceiling that bring you down again.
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
  /** So thick that nobody who falls off its end can come down on top of it, and no helicopter goes over it, metres. */
  thick: 7,
  padWidth: 2.4,
} as const;

/** A shaft in the floor: there's only the ceiling to drive on. Whoever falls in is back at the flag. */
export const SHAFT = {
  depth: 24,
  /** You've fallen in once you're this far below the edge. */
  fallenM: 2.5,
} as const;

/** Lit, then dark, for this long each, seconds: long enough to see which it is from a good way off. */
export const PAD_BEAT = { lit: 2.5, dark: 2.5 } as const;

/** Metres along the hall, and for a pad that comes on and goes off, how far into its beat it starts, seconds. */
export type PadSpot = number | { at: number; start: number };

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
  floorPads: readonly PadSpot[];
  ceilingPads?: readonly PadSpot[];
  /** Shafts in the floor, from and to, metres along. */
  shafts?: readonly (readonly [number, number])[];
}

const alongOf = (spot: PadSpot): number => (typeof spot === 'number' ? spot : spot.at);

/** Lays the hall from where the road has got to, its floor flat. */
export function upsideDownHall(b: LevelBuilder, { id, length, height = HALL.height, ceilings = [[[0, 0], [length, 0]]], floorPads, ceilingPads = [], shafts = [] }: HallOptions): LevelUpsideDown {
  const [x, y] = b.end;
  const top = y + height;
  for (const line of ceilings) {
    const underside = line.map(([along, hangs]): GroundPoint => [x + along, top - hangs]);
    const [left, right] = [underside[0]!, underside[underside.length - 1]!];
    b.solid('ceiling', [...underside, [right[0], top + HALL.thick], [left[0], top + HALL.thick]]).stroke(b.edgeStyle, underside);
  }
  shafts.forEach(([from, to], i) => {
    b.road([[x + from, y]]).valley(to - from, 0, SHAFT.depth);
    b.drop({ id: `${id}-shaft-${i + 1}`, from: x + from, to: x + to, y: y - SHAFT.fallenM });
  });
  b.road([[x + length, y]]);

  const padOf = (on: 'floor' | 'ceiling', name: string) => (spot: PadSpot, i: number): LevelGravityPad => {
    const at = x + alongOf(spot);
    return { id: `${id}-${name}-${i + 1}`, x: at, y: on === 'floor' ? y : b.ceilingAt(at), width: HALL.padWidth, on, ...(typeof spot === 'number' ? {} : { beat: { ...PAD_BEAT, start: spot.start } }) };
  };
  const zone: LevelUpsideDown = { id, from: x, to: x + length, pads: [...floorPads.map(padOf('floor', 'up')), ...ceilingPads.map(padOf('ceiling', 'down'))] };
  b.upsideDown(zone);
  return zone;
}
