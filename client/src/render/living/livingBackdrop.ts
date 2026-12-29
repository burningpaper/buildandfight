/**
 * A level's living scenery (the design canvas's animated backgrounds): paints
 * it as the level opens, then slides and animates it. `back` goes behind the
 * level and `front` over it.
 */
import type { LevelId } from '../../../../shared/level/levels.ts';
import { ARTBOARD_HEIGHT } from './paint.ts';
import { SceneSet, type SceneFrame } from './scene.ts';
import { sceneFor } from './scenes/index.ts';

/** The moment that stands still under Reduce Motion: the design's own first frame. */
const STILL_SECONDS = 3;

export class LivingBackdrop {
  private readonly set = new SceneSet();
  private readonly frame: SceneFrame;
  private width = 1;
  private unit = 1;

  constructor(level: LevelId, private readonly calm: boolean) {
    this.frame = sceneFor(level)(this.set);
  }

  get back(): SceneSet['back'] {
    return this.set.back;
  }

  get front(): SceneSet['front'] {
    return this.set.front;
  }

  resize(width: number, height: number): void {
    this.unit = height / ARTBOARD_HEIGHT;
    this.width = width / this.unit;
    this.set.back.scale.set(this.unit);
    this.set.front.scale.set(this.unit);
  }

  /** `cameraX` and `climb` in metres; `pixelsPerMetre` from the camera. */
  update(cameraX: number, pixelsPerMetre: number, seconds: number, climb = 0): void {
    const view = { time: this.calm ? STILL_SECONDS : STILL_SECONDS + seconds, width: this.width, scroll: (cameraX * pixelsPerMetre) / this.unit, climb };
    this.set.slide(view);
    this.frame(view);
  }

  destroy(): void {
    this.set.destroy();
  }
}
