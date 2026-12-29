/** Deep Sea's bubble jets, currents, jellyfish and sunken ship. */
import { Container } from 'pixi.js';
import type { LevelData } from '../../../shared/level/types.ts';
import type { ExploreEvent, ExploreRun } from '../../../shared/sim/exploreRun.ts';

export class SeaView {
  /** Drawn behind the ground, and in front of the vehicles. */
  readonly behind = new Container();
  readonly front = new Container();

  constructor(
    readonly level: LevelData,
    readonly calm: boolean,
  ) {}

  update(_run: ExploreRun, _dt: number, _view: { left: number; width: number }): void {}

  /** Bursts and splashes, as things happen. */
  show(_event: ExploreEvent): void {}

  destroy(): void {}
}
