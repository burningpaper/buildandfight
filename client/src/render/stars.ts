/**
 * Moon Base's stars, as thick as on the design's LevelMoon artboard. They
 * hardly move as you drive, being so far off, and a few of them twinkle. With
 * Reduce Motion on, none do.
 */
import { Container, Graphics } from 'pixi.js';

/** How many stars fit on one artboard (1194 × 834). */
const PER_ARTBOARD = 95;
const ARTBOARD = { width: 1194, height: 834 };
/** One star in this many twinkles. */
const TWINKLE_EVERY = 6;
/** Next to the ground's 1, how fast the stars slide past. */
const PARALLAX = 0.02;

export class Stars {
  readonly root = new Container();
  private readonly steady = new Graphics();
  private readonly twinkling = [new Graphics(), new Graphics(), new Graphics()];
  private period = 1;

  constructor(private readonly calm: boolean) {
    this.root.addChild(this.steady, ...this.twinkling);
  }

  /** Scatters the stars over a screen, and again beside it, so they can slide without a seam. */
  resize(width: number, height: number, unit: number): void {
    this.period = width;
    for (const g of [this.steady, ...this.twinkling]) g.clear();
    const count = Math.round((PER_ARTBOARD * width) / (ARTBOARD.width * unit));
    for (let i = 0; i < count; i++) {
      const x = scatter(i, 12.9898) * width;
      const y = scatter(i, 78.233) * height * 0.75;
      const radius = (1.2 + scatter(i, 39.425) * 1.9) * unit;
      const alpha = 0.6 + scatter(i, 93.989) * 0.4;
      const g = i % TWINKLE_EVERY === 0 ? this.twinkling[(i / TWINKLE_EVERY) % this.twinkling.length]! : this.steady;
      for (const at of [x, x + width]) g.circle(at, y, radius).fill({ color: 0xffffff, alpha });
    }
  }

  update(cameraPx: number, time: number): void {
    this.root.x = -((((cameraPx * PARALLAX) % this.period) + this.period) % this.period);
    if (this.calm) return;
    this.twinkling.forEach((g, i) => (g.alpha = 0.6 + 0.4 * Math.sin(time * (1.3 + i * 0.5) + i * 2)));
  }
}

/** An even-looking scatter, 0 to 1, the same every time. */
function scatter(i: number, seed: number): number {
  const n = Math.sin((i + 1) * seed) * 43758.5453;
  return n - Math.floor(n);
}
