/**
 * Whispering Woods' hanging vines. Everyone drives straight through them. A
 * saw blade cuts them down, and the ripe fruit at the top falls and patches
 * you up a little: a reason to come back with the prize, and nothing you need.
 *
 * Each player cuts their own. They grow back when you do.
 */
import type { LevelMarker } from '../level/types.ts';
import type { Box } from './robots/index.ts';

export const VINE = {
  /** Half the width of a curtain of them. */
  halfWidth: 0.5,
  /** They hang from this high above the ground, to this far off it. */
  top: 9,
  bottom: 0.6,
  /** What the fruit gives back. */
  heals: 20,
} as const;

export interface Vine {
  id: string;
  x: number;
  /** The ground underneath. */
  y: number;
  cut: boolean;
}

export type VineEvent = { type: 'vineCut'; id: string; x: number; y: number };

export class Vines {
  readonly vines: Vine[];

  constructor(places: readonly LevelMarker[] = []) {
    this.vines = places.map(({ id, x, y }) => ({ id, x, y, cut: false }));
  }

  reset(): void {
    for (const vine of this.vines) vine.cut = false;
  }

  /** Cuts whatever the saw is touching. */
  saw(blade: Box): VineEvent[] {
    const events: VineEvent[] = [];
    for (const vine of this.vines) {
      if (vine.cut || blade.maxX < vine.x - VINE.halfWidth || blade.minX > vine.x + VINE.halfWidth) continue;
      if (blade.maxY < vine.y + VINE.bottom || blade.minY > vine.y + VINE.top) continue;
      vine.cut = true;
      events.push({ type: 'vineCut', id: vine.id, x: vine.x, y: vine.y });
    }
    return events;
  }
}
