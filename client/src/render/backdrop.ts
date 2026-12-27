/**
 * The sky behind Green Hills: sun, drifting clouds, and two rows of hills
 * that slide past more slowly than the ground, for a sense of depth.
 */
import { Container, Graphics, Sprite } from 'pixi.js';
import { TEXTURE_SCALE, requireTexture, type TextureSet } from './textures.ts';

const SKY = '#7fd0f5';

export class Backdrop {
  readonly root = new Container();
  private readonly sky = new Graphics();
  private readonly sun: Sprite;
  private readonly clouds: Sprite[] = [];
  private readonly far = new Graphics();
  private readonly near = new Graphics();
  private period = 1;
  private width = 0;
  private height = 0;

  constructor(textures: TextureSet) {
    this.root.addChild(this.sky);
    this.sun = new Sprite(requireTexture(textures, 'sun'));
    this.root.addChild(this.sun);
    for (let i = 0; i < 4; i++) {
      const cloud = new Sprite(requireTexture(textures, 'cloud'));
      cloud.alpha = 0.95;
      this.clouds.push(cloud);
      this.root.addChild(cloud);
    }
    this.root.addChild(this.far, this.near);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const unit = height / 834; // the reference picture's height
    this.sky.clear().rect(0, 0, width, height).fill(SKY);
    this.sun.scale.set(unit / TEXTURE_SCALE);
    this.sun.position.set(width * 0.47, height * 0.12);
    // The hills repeat every `period` pixels, so sliding them never shows a seam.
    this.period = Math.round(width * 1.2);
    drawHills(this.far, this.period, height, unit, { base: 430, wobble: 55, colour: '#5fb6d8', phase: 0 });
    drawHills(this.near, this.period, height, unit, { base: 500, wobble: 45, colour: '#48b98c', phase: 1.7 });
    this.clouds.forEach((cloud, i) => {
      cloud.scale.set((unit / TEXTURE_SCALE) * (i % 2 ? 0.7 : 1));
      cloud.y = height * (0.18 + 0.1 * (i % 3));
    });
  }

  /** `cameraX` in metres; `pixelsPerMetre` from the camera. */
  update(cameraX: number, pixelsPerMetre: number, time: number): void {
    const px = cameraX * pixelsPerMetre;
    this.far.x = -(((px * 0.15) % this.period) + this.period) % this.period;
    this.near.x = -(((px * 0.3) % this.period) + this.period) % this.period;
    const span = this.width + 400;
    this.clouds.forEach((cloud, i) => {
      const x = i * (span / this.clouds.length) - px * 0.05 + time * 6;
      cloud.x = ((x % span) + span) % span - 200;
    });
  }

  get screenHeight(): number {
    return this.height;
  }
}

/**
 * A soft row of hills, drawn as a sum of sines that repeats exactly every
 * `period` pixels. Drawn two periods wide (plus a screen), then slid left.
 */
function drawHills(
  g: Graphics,
  period: number,
  height: number,
  unit: number,
  style: { base: number; wobble: number; colour: string; phase: number },
): void {
  const points: number[] = [];
  const span = period * 2 + 40;
  for (let x = 0; x <= span; x += 12) {
    const t = (x / period) * Math.PI * 2 + style.phase;
    const y = style.base - style.wobble * (Math.sin(t) * 0.7 + Math.sin(2 * t + 1.3) * 0.3);
    points.push(x, y * unit);
  }
  g.clear().poly([...points, span, height, 0, height]).fill(style.colour);
}
