/**
 * Deep Sea's water: bubble jets that lift you, currents that push you along,
 * and jellyfish that drift about, glow, then zap (LEVELS.md §3).
 *
 * How slow and floaty driving is comes from the level's own numbers
 * (LevelPhysics): this is only what's in the water. Everything keeps to the
 * shared clock (movers.ts), so both players see the same jellyfish.
 */
import type { LevelData } from '../level/types.ts';
import type { Prey } from './robots/index.ts';

export type SeaEvent =
  /** A jellyfish near someone has begun to glow: it zaps next. */
  | { type: 'jellyWarning'; id: string; x: number; y: number }
  | { type: 'jellyZapped'; id: string; x: number; y: number; hit: boolean };

export class Sea {
  constructor(readonly water: LevelData['sea']) {}

  /** `time` is the shared clock's. */
  step(_dt: number, _time: number, _prey: Prey): SeaEvent[] {
    return [];
  }
}
