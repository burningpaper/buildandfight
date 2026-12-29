/**
 * Snow falling over the whole screen, as on the Ice artboard: soft white
 * flakes of a few sizes, drifting down and swaying, in front of the level.
 * The flakes live in screen pixels and slide a little as the camera moves,
 * so driving feels like moving through the snow.
 *
 * On Dino Volcano the same flakes are embers: orange, and floating up.
 *
 * With Reduce Motion on, the flakes stay still: snow on the glass, not a
 * blizzard.
 */
import { Graphics } from 'pixi.js';

interface Flake {
  /** Where it is, as a share of the screen (0–1), so a resize keeps the spread. */
  x: number;
  y: number;
  /** Radius in artboard px (the artboard's flakes are 2–6). */
  size: number;
  alpha: number;
  /** Falling speed, screen heights per second. */
  fall: number;
  phase: number;
}

const FLAKES = 70;
/** The artboard is 834 px tall; flake sizes scale with the screen. */
const ARTBOARD_HEIGHT = 834;
/** How much the flakes slide against the camera, as a share of the ground's movement. */
const PARALLAX = 0.25;

export interface FlakeLook {
  colour: number;
  /** They float up instead of falling. */
  rise?: boolean;
}
export const SNOWFLAKES: FlakeLook = { colour: 0xffffff };
export const EMBERS: FlakeLook = { colour: 0xffa940, rise: true };

export class Snowfall {
  readonly root = new Graphics();
  private readonly flakes: Flake[];
  private width = 1;
  private height = 1;
  private lastCameraX: number | null = null;
  private clock = 0;

  constructor(
    private readonly calm: boolean,
    random: () => number = Math.random,
    private readonly look: FlakeLook = SNOWFLAKES,
  ) {
    this.flakes = Array.from({ length: FLAKES }, () => ({
      x: random(),
      y: random(),
      size: 2 + random() * 4,
      alpha: 0.45 + random() * 0.5,
      fall: 0.05 + random() * 0.08,
      phase: random() * Math.PI * 2,
    }));
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  /** `cameraX` in metres and `pixelsPerMetre` from the camera. */
  update(dt: number, cameraX: number, pixelsPerMetre: number): void {
    this.clock += dt;
    const moved = this.lastCameraX === null ? 0 : (cameraX - this.lastCameraX) * pixelsPerMetre * PARALLAX;
    this.lastCameraX = cameraX;
    if (!this.calm) {
      for (const flake of this.flakes) {
        flake.y = wrap(flake.y + flake.fall * dt * (this.look.rise ? -1 : 1));
        flake.x = wrap(flake.x - moved / this.width + Math.sin(this.clock * 1.3 + flake.phase) * 0.02 * dt);
      }
    }
    this.draw();
  }

  private draw(): void {
    const g = this.root.clear();
    const unit = this.height / ARTBOARD_HEIGHT;
    for (const flake of this.flakes) {
      g.circle(flake.x * this.width, flake.y * this.height, flake.size * unit).fill({ color: this.look.colour, alpha: flake.alpha });
    }
  }

  /** The flakes' screen positions, for tests. */
  positions(): { x: number; y: number }[] {
    return this.flakes.map((f) => ({ x: f.x * this.width, y: f.y * this.height }));
  }
}

const wrap = (value: number) => ((value % 1) + 1) % 1;
