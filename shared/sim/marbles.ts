/**
 * Giant's Playroom's marbles, each as big as a car, and the run they come down.
 *
 * While a car is near, a marble comes down the track every few seconds. You
 * see and hear it coming all the way along (the warning), then it drops off
 * the end and rolls along the road, towards the car. Hop it, get out of its
 * way, or shoot it: a shell sends it back the way it came. Whatever it rolls
 * into gets flattened, and it isn't fussy: robots count.
 *
 * Some runs have a switch by the end of the track. Shoot it or bump it, and the marbles
 * after that roll the other way, towards the robots. Nobody needs it to
 * finish.
 *
 * Each player has marbles of their own, as with logs and snowballs.
 *
 * Metres, x right, y up.
 */
import type { World } from 'planck';
import type { LevelMarbleRun } from '../level/types.ts';

export const MARBLE = {
  /** About as tall as a car. */
  radius: 0.8,
} as const;

export interface Marble {
  id: string;
  /** Which colour it is: 0 to 5, in the design's order. */
  colour: number;
  /** Coming down the track (nothing can touch it), dropping off the end, on the road, or finished with. */
  state: 'coming' | 'falling' | 'rolling' | 'gone';
  /** Its centre. */
  x: number;
  y: number;
  /** 1 rolling right, -1 rolling left. */
  way: 1 | -1;
  speed: number;
  /** How far it has rolled, for drawing it turning. */
  rolled: number;
}

export interface MarbleRun {
  readonly def: LevelMarbleRun;
  readonly marbles: Marble[];
  /** Which way the next marble will roll: -1 towards the cars, until the switch is hit. */
  way: 1 | -1;
}

export type MarbleEvent =
  /** One has started down the track. */
  | { type: 'marbleComing'; id: string; x: number; y: number }
  /** It dropped off the end, onto the road. */
  | { type: 'marbleLanded'; id: string; x: number; y: number }
  /** A shell sent it back. */
  | { type: 'marbleTurned'; id: string; x: number; y: number }
  /** It broke: on a car, on a robot, or at the end of its road. */
  | { type: 'marbleBroken'; id: string; x: number; y: number; colour: number; hit: 'car' | 'robot' | null }
  | { type: 'marbleSwitched'; id: string; x: number; y: number; way: 1 | -1 };

export class Marbles {
  readonly runs: MarbleRun[];

  constructor(
    protected readonly world: World,
    data: readonly LevelMarbleRun[] = [],
  ) {
    this.runs = data.map((def) => ({ def, marbles: [], way: -1 }));
  }
}
