/**
 * A part that does something of its own while you drive: World 2's prizes.
 * The run makes one for each kind fitted and calls it at the same points in
 * every step, so a gadget lives in a file of its own.
 */
import type { World } from 'planck';
import type { Build } from '../../build.ts';
import type { LevelData } from '../../level/types.ts';
import type { Attack } from '../robots/index.ts';
import type { Target } from '../turrets.ts';
import type { RunControls } from '../exploreRun.ts';
import type { Vehicle } from '../vehicle.ts';

export type GadgetId = 'ghost' | 'lamp' | 'helper' | 'rewind' | 'ram' | 'flip' | 'hull';

/** Something to hear, or to say once. `what` finds its words and its sound (client/src/game/gadgetWords.ts). */
export interface GadgetEvent {
  type: 'gadget';
  gadget: GadgetId;
  what: string;
  x: number;
  y: number;
}

export interface GadgetContext {
  world: World;
  car: Vehicle;
  level: LevelData;
  dt: number;
  controls: RunControls;
  gravity: number;
  /** Everything a gun could aim at. */
  targets(): Target[];
  /** Does damage to a target, as a gun would. What it does is told whoever runs the robots. */
  strike(id: string, damage: number, from: { x: number; y: number; vx: number; vy: number }): void;
  /** Dazzles a robot, so it can't aim for a moment; whoever runs the robots is told. False if it does nothing to this target. */
  dazzle(id: string): boolean;
  tell(what: string, x: number, y: number): void;
  /** Whatever robot has hold of the car is hit hard enough to let go. */
  breakFree(): void;
}

export interface Gadget {
  id: GadgetId;
  /** Just before the physics step: pushes and pulls go here. Not while wrecked. */
  before?(ctx: GadgetContext): void;
  /** Just after it. Not while wrecked. */
  after?(ctx: GadgetContext): void;
  /** What's left of a blow, after armour. */
  soften?(attack: Attack, amount: number): number;
  /** The health bar is empty. True if this gadget saves the car; the run then fills the bar up. */
  saves?(ctx: GadgetContext): boolean;
  /** A robot's shove, as a share of the usual. */
  shoveShare?(): number;
  /** Keeps the car out of water it would otherwise be put back at the flag for. */
  floats?(): boolean;
  /** A new flag was reached. */
  flag?(): void;
  /** Back at the flag after a wreck or a fall. */
  reset?(): void;
  /** A few numbers that draw it, here and on the other screens. */
  shows?(): number[];
}

export type GadgetsShown = Partial<Record<GadgetId, number[]>>;
export type MakeGadget = (build: Build) => Gadget;
