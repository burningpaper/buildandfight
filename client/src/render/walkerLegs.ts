/**
 * Where to draw the walking robot's leg pieces, in chassis art units, given
 * where its soles are. The game moves them every frame; the build screen
 * draws them once, standing still.
 *
 * Each leg is two bones of fixed length, so once the hip and ankle are known
 * there are only two places the knee can be: it takes the outer one, as the
 * design draws it. A leg reaching too far down stretches a little.
 */
import { WALKER_ART } from '../../../shared/mounts.ts';
import { wrapAngle } from '../../../shared/sim/angles.ts';

export type LegArt = 'walker-thigh' | 'walker-shin' | 'walker-foot';

export interface LegPiece {
  art: LegArt;
  /** Where the piece's own (0, 0), its joint, goes. */
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

/** Each picture's box around its joint, in its own units. */
export const LEG_BOXES: Record<LegArt, { x: number; y: number; w: number; h: number }> = {
  'walker-thigh': { x: -10, y: -10, w: 77, h: 20 },
  'walker-shin': { x: -14, y: -14, w: 84, h: 28 },
  'walker-foot': { x: -34, y: -2, w: 60, h: 16 },
};

export type Point = { x: number; y: number };

/** Standing still, for the build screen: back foot, then front. */
export const STANDING_FEET: readonly Point[] = [
  { x: WALKER_ART.hips.back.x - 6, y: WALKER_ART.groundY },
  { x: WALKER_ART.hips.front.x + 6, y: WALKER_ART.groundY },
];

export function kneeOf(hip: Point, ankle: Point, side: -1 | 1): { knee: Point; stretch: number } {
  const dx = ankle.x - hip.x;
  const dy = ankle.y - hip.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const stretch = Math.max(1, distance / (WALKER_ART.thigh + WALKER_ART.shin));
  const thigh = WALKER_ART.thigh * stretch;
  const shin = WALKER_ART.shin * stretch;
  const along = Math.max(-thigh, Math.min(thigh, (thigh ** 2 - shin ** 2 + distance ** 2) / (2 * distance)));
  const out = side * Math.sqrt(Math.max(0, thigh ** 2 - along ** 2));
  const knee = { x: hip.x + (dx * along + dy * out) / distance, y: hip.y + (dy * along - dx * out) / distance };
  return { knee, stretch };
}

/** By itself it never leans more than this, radians (its legs keep it to 15°). */
const MOST_LEAN = Math.PI / 9;

/**
 * How far to turn the feet back so they're flat on a floor, or on a ceiling.
 * Leaning more than it does by itself, it's turning over or running round a
 * loop, and its feet go with it.
 */
export function footTilt(angle: number): number {
  const fromFloor = wrapAngle(angle);
  const fromCeiling = wrapAngle(angle - Math.PI);
  if (Math.abs(fromFloor) < MOST_LEAN) return fromFloor;
  return Math.abs(fromCeiling) < MOST_LEAN ? fromCeiling : 0;
}

/** `tilt` turns the feet, to keep them flat on the ground while the body leans. */
export function legPieces(soles: readonly Point[], tilt = 0): LegPiece[] {
  const s = WALKER_ART.legScale;
  return ([['back', -1], ['front', 1]] as const).flatMap(([leg, side], i) => {
    const hip = WALKER_ART.hips[leg];
    const sole = soles[i] ?? STANDING_FEET[i]!;
    const ankle = { x: sole.x, y: sole.y - WALKER_ART.ankleHeight };
    const { knee, stretch } = kneeOf(hip, ankle, side);
    const turn = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);
    return [
      { art: 'walker-thigh', ...hip, rotation: turn(hip, knee), scaleX: s * stretch, scaleY: s },
      { art: 'walker-shin', ...knee, rotation: turn(knee, ankle), scaleX: s * stretch, scaleY: s },
      // The front foot is the back one, turned round.
      { art: 'walker-foot', ...ankle, rotation: tilt, scaleX: -side * s, scaleY: s },
    ] satisfies LegPiece[];
  });
}
