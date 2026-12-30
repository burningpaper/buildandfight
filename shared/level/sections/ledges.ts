/**
 * A ledge beside the road with a hidden cache on it (sim/ledges.ts): a gentle
 * ramp up from its foot, against the way the road goes, to a flat top.
 */
import type { GroundPoint } from '../features.ts';
import type { LevelLedge } from '../types.ts';

/** Gentle enough for a starter car, or a loaded walker, from a standstill. */
const RAMP_DEGREES = 17;
/** Its top is this far over the road: a car driving past underneath can't reach the cache. */
const RISE_M = 3.4;
/** Room on top for a whole vehicle and the cache. */
const FLAT_M = 6;

/** `way`: which way the road goes here, 1 for right. Everything else follows from where the foot is. */
export function ledgeAt(id: string, [footX, footY]: GroundPoint, way: 1 | -1 = 1): { ledge: LevelLedge; cache: GroundPoint } {
  const ramp = RISE_M / Math.tan((RAMP_DEGREES * Math.PI) / 180);
  const top = footY + RISE_M;
  const fromFoot: GroundPoint[] = [[footX, footY], [footX - way * ramp, top], [footX - way * (ramp + FLAT_M), top]];
  return {
    ledge: { id, points: way === 1 ? fromFoot.reverse() : fromFoot, foot: way === 1 ? 'right' : 'left' },
    cache: [footX - way * (ramp + FLAT_M * 0.6), top],
  };
}
