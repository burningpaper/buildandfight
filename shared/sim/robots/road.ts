/**
 * The road a pack may chase along: from its fence, back past its flag, for as
 * long as every step of the way could be driven in both directions. It ends
 * at a cliff, a ledge, a wall or lava. A robot that stays on it can always
 * get back, and a player can always get at it, so none is ever left
 * somewhere that would keep its fence shut for good.
 */
import type { World } from 'planck';
import type { LevelFight, LevelLava } from '../../level/types.ts';
import { groundBelow } from '../physicsWorld.ts';

/** Feeling along the road this far at a time, and calling anything steeper a ledge, metres. */
const STEP_M = 0.25;
const MOST_STEP_UP_OR_DOWN_M = 0.45;
/** A little off the whole metres, where one stretch of ground joins the next. */
const OFF_THE_JOINS_M = 0.013;
/** Nobody chases further back than this from the flag, so finding the road stays quick. */
const FURTHEST_PAST_FLAG_M = 150;
/** An arch or a roof up to this high is something a Boingo could land on top of. */
const ROOF_WITHIN_M = 10;

export class Road {
  /** Where it ends: rolling robots go no further left. */
  readonly left: number;
  /** The same for a Boingo. It hops over gaps, but stays off roofs it couldn't get down from. */
  readonly hopLeft: number;
  /** The ground's height every STEP_M, from the fence leftwards. */
  private readonly heights: number[] = [];
  private readonly from: number;

  constructor(world: World, fight: LevelFight, lava: readonly LevelLava[] = []) {
    this.from = fight.x - 1 - OFF_THE_JOINS_M;
    let x = this.from;
    let y = groundBelow(world, x, fight.y + 1, 6) ?? fight.y;
    this.heights.push(y);
    let roof: number | null = null;
    while (x > fight.back - FURTHEST_PAST_FLAG_M) {
      const next = x - STEP_M;
      const ground = groundBelow(world, next, y + MOST_STEP_UP_OR_DOWN_M, 2 * MOST_STEP_UP_OR_DOWN_M);
      const inLava = lava.some(({ from, to }) => next > from && next < to);
      if (ground === null || inLava) break;
      x = next;
      y = ground;
      this.heights.push(y);
      if (roof === null && x < fight.back && groundBelow(world, x, y + ROOF_WITHIN_M, ROOF_WITHIN_M - 1) !== null) roof = x;
    }
    this.left = x;
    // From its flag on, a fight has no gap a Boingo can't hop back over.
    this.hopLeft = Math.min(fight.back, roof ?? x);
  }

  /** How high the road is at `x`, or null off the end of it. */
  heightAt(x: number): number | null {
    return this.heights[Math.round((this.from - x) / STEP_M)] ?? null;
  }
}
