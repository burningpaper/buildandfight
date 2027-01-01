/**
 * What's special about driving in one of World 2's levels: jelly, mine carts,
 * upside-down gravity. Each level's is in a file of its own. The run calls it
 * at the same points in every step, and knows nothing about what it does.
 *
 * Whatever moves by itself must depend on `time` alone, the clock every
 * device shares, so it's in the same place on every screen.
 */
import type { World } from 'planck';
import type { LevelData } from '../../level/types.ts';
import type { Prey } from '../robots/index.ts';
import type { RunControls } from '../exploreRun.ts';
import type { Target } from '../turrets.ts';
import type { Tuning } from '../../tuning.ts';
import type { Vehicle } from '../vehicle.ts';

/** Something to see, hear, or say once. `what` finds its words and its sound (client/src/game/twistWords/). */
export interface TwistEvent {
  type: 'twist';
  what: string;
  x: number;
  y: number;
  /** Which of several. */
  id?: string;
}

export interface TwistContext {
  world: World;
  level: LevelData;
  tuning: Tuning;
  car: Vehicle;
  dt: number;
  /** The shared clock, seconds. */
  time: number;
  controls: RunControls;
  /** My car as the robots see it. Hurting it here is heard and seen as usual. */
  me: Prey;
  /** Every other player in the level that this device knows about. */
  others: readonly Prey[];
  tell(what: string, x: number, y: number, id?: string): void;
  /** Straight back to the last flag, unharmed. */
  putBack(): void;
}

export interface Twist {
  /** Just before the physics step: pushes, and moving things along. */
  before?(ctx: TwistContext): void;
  /** Just after it: who touched what. */
  after?(ctx: TwistContext): void;
  /** Things to shoot at. */
  targets?(): Target[];
  /** One of them was hit. Null if `id` isn't one of them. */
  hit?(id: string, damage: number): TwistEvent[] | null;
  /** My car is back at a flag. */
  reset?(): void;
  /** A few numbers for the other players' devices, which find them in `others` (Prey.twist). For what a player sets off, not the clock. */
  says?(): number[];
}

export type MakeTwist = (world: World, level: LevelData, tuning: Tuning) => Twist;
