/**
 * A level that goes up, not along (Skyscraper Site): floors one above
 * another, driven right, then left, then right again, with a lift at the end
 * of each.
 *
 * Everywhere else a level has one floor at each x, and much of the game says
 * "past that flag" or "near that fence" by x alone. In a tower the same x is on
 * every floor, so those places ask here which floor something is on, and how
 * far along the way it is.
 *
 * Metres, x right, y up. The ground floor is at y = 0.
 */
import type { GroundPoint } from './features.ts';

export interface LevelTower {
  /** From one floor to the next. Well over any flight ceiling. */
  storey: number;
  /** The first lift is at this x, the ones on the other side at 0. */
  span: number;
  /** Which way each floor is driven, from the ground up: 1 is right. */
  ways: readonly (1 | -1)[];
  /** Traffic cones, to look at. */
  cones: GroundPoint[];
  /** Tower cranes, by the foot of the mast: how tall, and how far the jib goes to either side. */
  cranes: { x: number; y: number; height: number; left: number; right: number }[];
}

/** A vehicle no further than this under a floor is still on it: a swinging platform dips. */
const DIPS_M = 2.5;

/** Which floor something at this height is on, counting from 0. */
export function storeyAt(tower: LevelTower, y: number): number {
  return Math.max(0, Math.min(tower.ways.length - 1, Math.floor((y + DIPS_M) / tower.storey)));
}

/** Whether two heights are on the same floor. Always, in a level that isn't a tower. */
export function sameStorey(tower: LevelTower | undefined, y: number, otherY: number): boolean {
  return !tower || storeyAt(tower, y) === storeyAt(tower, otherY);
}

/** How far a place is from the start as you drive there. In a level that isn't a tower, that is its x. */
export function alongTheWay(tower: LevelTower | undefined, { x, y }: { x: number; y: number }): number {
  if (!tower) return x;
  const floor = storeyAt(tower, y);
  return floor * tower.span + (tower.ways[floor] === 1 ? x : tower.span - x);
}
