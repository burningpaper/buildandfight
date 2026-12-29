/**
 * Skyscraper Site's wrecking balls, swinging at a steady beat (LEVELS.md).
 * They never speed up, slow down or aim: the trick is to go when they've
 * just gone by. They keep to the shared clock (movers.ts), so both players
 * see the same ball in the same place.
 */
import type { LevelWreckingBall } from '../level/types.ts';
import type { Prey } from './robots/index.ts';

export type WreckingBallEvent = { type: 'wreckingBallHit'; id: string; x: number; y: number };

export class WreckingBalls {
  constructor(readonly balls: readonly LevelWreckingBall[] = []) {}

  /** `time` is the shared clock's. */
  step(_dt: number, _time: number, _prey: Prey): WreckingBallEvent[] {
    return [];
  }
}
