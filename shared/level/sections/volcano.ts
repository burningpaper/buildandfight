/**
 * Dino Volcano's own sections: lava valleys crossed on stone pillars, and
 * hollows that fill up behind you. The hills between are Green Hills'
 * (`hills.ts`), in rock.
 *
 * A valley crossing is a row of stones, each described by the gap before it,
 * its width, and how high its cap is over the last one. The caps' near edges
 * slope up, so a car that drops a little still lands on its wheels.
 */
import type { LevelBuilder } from '../builder.ts';
import { ramp, rampFoot, type GroundPoint } from '../features.ts';
import type { LevelLava } from '../types.ts';
import { descend } from './hills.ts';

/** How far the valley walls go down, well past the lowest the lava ever is. */
const VALLEY_DEPTH = 26;
/** Lava stops this far below the lower rim of its valley, so it never reaches the road or a flag. */
const BELOW_RIM = 0.7;
/** A cap's near edge slopes up over this much, metres. */
export const EDGE = { length: 2, height: 0.6 } as const;
const RAMP_DEGREES = 15;

export interface Stone {
  /** Metres of nothing before it. */
  gap: number;
  width: number;
  /** Its cap's height over the far end of the last stone (or the rim). */
  step?: number;
  /** It climbs this much to its far end, like a ramp. */
  climb?: number;
  crumbles?: boolean;
}

export interface CrossingOptions {
  id: string;
  stones: readonly Stone[];
  /** The gap after the last stone, and the far rim's height over it. */
  last: { gap: number; step?: number };
  /** How far below the lower rim the lava lies to begin with: near enough to see it from the road. */
  lavaDepth?: number;
}

/** A row of stones over a lava valley. Ends on the far rim. */
export function stoneCrossing(b: LevelBuilder, options: CrossingOptions) {
  const { id, stones, last, lavaDepth = 4.5 } = options;
  const [rim, rimY] = b.end;
  let [x, y] = b.end;
  const placed = stones.map((stone, i) => {
    const left = x + stone.gap;
    const capY = y + (stone.step ?? 0);
    const top = capOf(left, capY, stone.width, stone.climb ?? 0);
    b.pillar({ id: `${id}-${i + 1}`, top, crumbles: stone.crumbles ?? false });
    [x, y] = top[top.length - 1]!;
    return { left, right: x, middle: (left + x) / 2, top: y, crumbles: stone.crumbles ?? false };
  });
  const farRim = x + last.gap;
  const farY = y + (last.step ?? 0);
  // The far rim slopes up at its edge too, like the caps.
  b.valley(farRim - rim, farY - EDGE.height - rimY, VALLEY_DEPTH);
  b.road(edgeOf(farRim, farY));
  const lower = Math.min(rimY, farY);
  const lava: LevelLava = { id, from: rim, to: farRim, low: lower - lavaDepth, high: lower - BELOW_RIM };
  b.lava(lava);
  return { id, rim, rimY, farRim, farY, stones: placed, lava };
}

/** A near edge: up a short slope from `x` to flat ground at height `y`. */
export function edgeOf(x: number, y: number): GroundPoint[] {
  return [[x, y - EDGE.height], [x + EDGE.length, y - 0.08], [x + EDGE.length + 1, y]];
}

function capOf(left: number, y: number, width: number, climb: number): GroundPoint[] {
  const right = left + width;
  const start = edgeOf(left, y);
  if (climb === 0) return [...start, [right, y]];
  // Flat, then an even ramp that reaches the far edge at full height.
  const foot = rampFoot(0, 0, RAMP_DEGREES, 5, 6);
  const [footLength, footRise] = foot[foot.length - 1]!;
  const rampLength = footLength + (climb - footRise) / Math.tan((RAMP_DEGREES * Math.PI) / 180);
  const from = right - rampLength;
  if (from < left + EDGE.length + 1) throw new Error(`a cap ${width} m wide has no room to climb ${climb} m`);
  return [...start, ...foot.map(([fx, fy]): GroundPoint => [from + fx, y + fy]), [right, y + climb]];
}

/**
 * A hollow with solid ground at the bottom, and lava that comes up through
 * it: down 15°, `floor` metres of flat to fight on, and a 20° climb out.
 */
export function hollow(b: LevelBuilder, options: { id: string; depth: number; floor: number; lavaDepth?: number }) {
  const { id, depth, floor, lavaDepth = 4 } = options;
  const [rim, rimY] = b.end;
  const down = descend(b, { drop: depth, flat: floor });
  const out = ramp(b.x, b.y, 20, depth);
  const [ox, oy] = out.lip;
  b.road([...out.points.slice(0, -1), [ox - 1.4, oy - 0.45], [ox, oy - 0.12], [ox + 1.5, oy], [ox + 5, oy]]);
  const lava: LevelLava = { id, from: rim, to: ox, low: down.bottom - lavaDepth, high: rimY - BELOW_RIM - 0.3 };
  b.lava(lava);
  return { id, rim, floorStart: down.foot, floorEnd: down.end, bottom: down.bottom, farRim: ox, lava };
}
