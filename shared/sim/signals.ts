/**
 * Train Yard's low signals (LEVELS.md: "watch for low signals and tunnels,
 * shown by flashing lights well before").
 *
 * An arm hangs over the line. It flashes, drops across the tops of the
 * wagons, and lifts again, over and over, by the same clock as the trains:
 * both players see the same arm at the same moment.
 */
import type { LevelSignal } from '../level/types.ts';
import type { Prey } from './robots/index.ts';

export type SignalEvent =
  /** The arm has started flashing, with someone coming. */
  | { type: 'signalFlashing'; id: string }
  /** It swept a car back along the train. */
  | { type: 'signalHit'; id: string; x: number; y: number };

export class Signals {
  constructor(readonly signals: readonly LevelSignal[] = []) {}

  /** `time` is the shared clock's (movers.ts). */
  step(_dt: number, _time: number, _prey: Prey): SignalEvent[] {
    return [];
  }
}
