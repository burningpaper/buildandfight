/**
 * Gusts of wind (Cloud Islands): "let the wind carry your jumps".
 *
 * A gust follows a path through the air, usually from the edge of one island
 * to the next. A car that drives into it is lifted onto the path and carried
 * along it, however slowly it drove in, so nobody needs a run-up. Some gusts
 * puff: they blow for a few seconds, then rest. Setting off while one rests
 * drops you into the clouds, but a gust that has caught you never lets go
 * half way.
 *
 * No physics bodies here: this only says which way the wind wants to carry
 * something at a point. `Vehicle.blow` does the pushing.
 */
import type { LevelGust } from '../level/types.ts';

export const GUST = {
  /** How fast it carries you along, m/s. */
  speed: 12,
  /** How far below and above its path it still catches you, metres. */
  reachBelow: 4,
  reachAbove: 5,
  /** How firmly it brings you back to its path (m/s per metre). */
  pathGain: 2.5,
  /** The fastest it lifts you, and lets you down, m/s. */
  maxRise: 9,
  maxSink: 7,
  /** How quickly your speed follows the wind's (per second), and its hardest push along, m/s². */
  gain: 6,
  maxPush: 16,
  /** Coming back at a flag moves the puffs on by this much, seconds, times how often you have. */
  shiftAfterFall: 1.7,
  /** The hardest it lifts, over holding you up, m/s². */
  maxLift: 22,
} as const;

/** The velocity the wind is carrying things at. */
export interface Wind {
  vx: number;
  vy: number;
}

export class Gusts {
  private time = 0;
  /** How many times the car has been put back at a flag. */
  private returns = 0;
  /** The gust carrying the car now: it holds on to the end, even once it stops blowing. */
  private riding: string | null = null;

  constructor(readonly gusts: readonly LevelGust[] = []) {}

  /** Moves time on, and says how the wind carries a car at (x, y), or null where the air is still. */
  step(dt: number, x: number, y: number): Wind | null {
    this.time += dt;
    const gust = this.gusts.find((g) => inReach(g, x, y));
    if (!gust || (this.riding !== gust.id && !this.isBlowing(gust))) {
      this.riding = null;
      return null;
    }
    this.riding = gust.id;
    const { height, slope } = pathAt(gust, x);
    const vy = slope * GUST.speed + GUST.pathGain * (height - y);
    return { vx: GUST.speed, vy: Math.max(-GUST.maxSink, Math.min(GUST.maxRise, vy)) };
  }

  isBlowing(gust: LevelGust): boolean {
    if (!gust.puffs) return true;
    const { blow, rest } = gust.puffs;
    return this.time % (blow + rest) < blow;
  }

  /** 0 (resting) to 1 (blowing), easing in and out so you can see a puff coming: for drawing. */
  strength(gust: LevelGust): number {
    if (!gust.puffs || this.riding === gust.id) return 1;
    const { blow, rest } = gust.puffs;
    const ease = 0.6;
    const t = this.time % (blow + rest);
    if (t < blow) return Math.min(1, 0.6 + t / ease, (blow - t) / ease);
    return Math.max(0, (0.6 * (t - (blow + rest - ease))) / ease);
  }

  /**
   * The car has been put back at a flag: whatever was carrying it isn't now.
   * The puffs shift a little too. Otherwise a drive that just missed one, set
   * off again the same way, could go on missing it for ever. Each shift is
   * bigger than the last, so no rhythm of driving can stay in step with them.
   */
  letGo(): void {
    this.riding = null;
    this.returns++;
    this.time += GUST.shiftAfterFall * this.returns;
  }
}

function inReach(gust: LevelGust, x: number, y: number): boolean {
  const { path } = gust;
  if (x < path[0]![0] || x > path[path.length - 1]![0]) return false;
  const above = y - pathAt(gust, x).height;
  return above > -GUST.reachBelow && above < GUST.reachAbove;
}

/** The gust's path at `x`: how high it is, and how steeply it climbs. */
export function pathAt(gust: LevelGust, x: number): { height: number; slope: number } {
  const { path } = gust;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1]!;
    const [bx, by] = path[i]!;
    if (x > bx && i < path.length - 1) continue;
    const slope = (by - ay) / (bx - ax);
    return { height: ay + (x - ax) * slope, slope };
  }
  throw new Error(`gust ${gust.id} needs a path of at least two points`);
}
