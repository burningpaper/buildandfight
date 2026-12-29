/**
 * What moves in the scenery: smoke, embers, birds, beams of light. A
 * LiveLayer is wiped and drawn afresh every frame. Soft things (glows, puffs
 * of smoke) are sprites, kept and used again; hard-edged ones go in one
 * Graphics on top of them.
 *
 * The helpers are the design's own, and like the design's they depend only on
 * the time, so there is nothing to keep track of. Artboard px throughout.
 */
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { TAU, hash, wrap } from './noise.ts';
import { fade, paint } from './paint.ts';

const { sin, cos, PI, abs, max, min } = Math;
type Point = readonly [number, number];

/** Small soft white shapes, tinted as needed. Shared by every scene, and kept. */
let shapes: { glow: Texture; puff: Texture; beam: Texture; curtain: Texture; vignette: Texture } | null = null;
function softShapes(): NonNullable<typeof shapes> {
  if (shapes) return shapes;
  const radial = (stops: [number, number][], x = 64, y = 64) => paint(128, 128, (g) => {
    const gradient = g.createRadialGradient(x, y, 0, 64, 64, 64);
    for (const [at, alpha] of stops) gradient.addColorStop(at, `rgba(255,255,255,${alpha})`);
    g.fillStyle = gradient;
    g.fillRect(0, 0, 128, 128);
  }, { scale: 1 });
  shapes = {
    glow: radial([[0, 1], [0.4, 0.4], [1, 0]]),
    puff: radial([[0, 1], [0.55, 0.72], [1, 0]], 56, 52),
    beam: paint(256, 32, (g) => {
      const gradient = g.createLinearGradient(0, 0, 256, 0);
      gradient.addColorStop(0, 'rgba(255,255,255,1)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gradient;
      g.beginPath();
      g.moveTo(0, 16);
      g.lineTo(256, 0);
      g.lineTo(256, 32);
      g.fill();
    }, { scale: 1 }),
    curtain: paint(2, 128, (g) => {
      g.fillStyle = fade(g, 0, 128, 'rgba(255,255,255,0)', 'rgba(255,255,255,.25)', 'rgba(255,255,255,.5)', 'rgba(255,255,255,.75)', 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
      g.fillRect(0, 0, 2, 128);
    }, { scale: 1 }),
    vignette: paint(256, 256, (g) => {
      const gradient = g.createRadialGradient(128, 118, 90, 128, 118, 180);
      gradient.addColorStop(0, 'rgba(255,255,255,0)');
      gradient.addColorStop(1, 'rgba(255,255,255,1)');
      g.fillStyle = gradient;
      g.fillRect(0, 0, 256, 256);
    }, { scale: 1 }),
  };
  return shapes;
}

export class LiveLayer {
  readonly root = new Container();
  readonly g = new Graphics();
  private readonly soft = new Container();
  private readonly sprites: Sprite[] = [];
  private used = 0;

  constructor() {
    this.root.addChild(this.soft, this.g);
  }

  /** Wipes it, ready to draw this frame. */
  begin(): this {
    for (let i = 0; i < this.used; i++) this.sprites[i]!.visible = false;
    this.used = 0;
    this.g.clear();
    return this;
  }

  /** A picture with its middle at (x, y). */
  stamp(texture: Texture, x: number, y: number, width: number, height: number, alpha = 1, tint = 0xffffff, turn = 0): Sprite {
    let sprite = this.sprites[this.used];
    if (!sprite) {
      sprite = new Sprite();
      this.sprites.push(sprite);
      this.soft.addChild(sprite);
    }
    this.used++;
    sprite.texture = texture;
    sprite.anchor.set(0.5);
    sprite.skew.set(0);
    sprite.rotation = turn;
    sprite.position.set(x, y);
    sprite.scale.set(width / texture.width, height / texture.height);
    sprite.tint = tint;
    sprite.alpha = max(0, min(1, alpha));
    sprite.visible = true;
    return sprite;
  }

  glow(x: number, y: number, r: number, colour: number, alpha: number): void {
    this.stamp(softShapes().glow, x, y, r * 2, r * 2, alpha, colour);
  }

  dot(x: number, y: number, r: number, color: number, alpha = 1): void {
    if (r > 0 && alpha > 0.01) this.g.circle(x, y, r).fill({ color, alpha });
  }

  oval(x: number, y: number, a: number, b: number, color: number, alpha = 1): void {
    if (a > 0 && b > 0 && alpha > 0.01) this.g.ellipse(x, y, a, b).fill({ color, alpha });
  }

  line(points: readonly Point[], color: number, width: number, alpha = 1): void {
    if (alpha <= 0.01) return;
    points.forEach(([x, y], i) => (i ? this.g.lineTo(x, y) : this.g.moveTo(x, y)));
    this.g.stroke({ color, width, alpha, cap: 'round', join: 'round' });
  }

  /** Dashes sliding along a line: lava, or anything else that flows. */
  flow(points: readonly Point[], color: number, width: number, dash: number, gap: number, shift: number): void {
    for (const piece of dashesAlong(points, dash, gap, shift)) this.line(piece, color, width);
  }

  /** `count` specks drifting on the wind, each with a nearness from 0.35 to 1. */
  drift(time: number, view: { width: number; slide: number }, count: number, vx: number, vy: number, seed: number, draw: (x: number, y: number, near: number, i: number) => void): void {
    const pad = 40;
    for (let i = 0; i < count; i++) {
      const near = 0.35 + 0.65 * hash(i + seed * 100);
      const x = wrap(hash(i * 3.7 + seed) * (view.width + pad * 2) + vx * time * near - view.slide * near + sin(time * (0.4 + near * 0.5) + i) * 16, -pad, view.width + pad);
      const y = wrap(hash(i * 9.1 + seed) * 1000 + vy * time * near + cos(time * 0.6 + i * 2) * 8, -pad, 834 + pad);
      draw(x, y, near, i);
    }
  }

  /** A few birds in a loose V, flapping. */
  birds(x: number, y: number, time: number, count: number, facing: 1 | -1, color: number, size = 1): void {
    for (let i = 0; i < count; i++) {
      const off = i - (count - 1) / 2;
      const bx = x - abs(off) * 30 * size * facing + (i % 2) * 5;
      const by = y + off * 15 * size + sin(time * 0.8 + i) * 7;
      const flap = sin(time * 7 + i * 1.3) * 8 * size;
      this.g.moveTo(bx - 13 * size, by - flap)
        .quadraticCurveTo(bx - 4 * size, by - 4 * size - flap * 0.2, bx, by)
        .quadraticCurveTo(bx + 4 * size, by - 4 * size - flap * 0.2, bx + 13 * size, by - flap)
        .stroke({ color, width: 3 * size, cap: 'round' });
    }
  }

  /** Smoke blowing from (x, y): each puff travels (vx, vy) as it grows from r0 to r1 and thins out. */
  smoke(time: number, x: number, y: number, count: number, vx: number, vy: number, colour: number, alpha: number, r0: number, r1: number): void {
    for (let i = 0; i < count; i++) {
      const u = (time * 0.32 + i / count) % 1;
      const r = (r0 + (r1 - r0) * u) * 1.5;
      this.stamp(softShapes().puff, x + vx * u + sin(i * 2.2 + time) * 9 * u, y + vy * u, r * 2, r * 2, min(1, u * 9) * alpha * 1.35 * (1 - u), colour);
    }
  }

  /** Soft beams of light fanning out from the sun. */
  beams(time: number, x: number, y: number, count: number, length: number, spread: number, colour: number, alpha: number): void {
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count - 0.5;
      const turn = PI / 2 + u * spread + sin(time * 0.22 + i * 1.9) * 0.03;
      const wide = 2 * Math.tan(0.035 + 0.03 * hash(i + 3)) * length;
      this.stamp(softShapes().beam, x + (cos(turn) * length) / 2, y + (sin(turn) * length) / 2, length, wide, alpha * (0.55 + 0.45 * sin(time * 0.5 + i * 2.4)), colour, turn);
    }
  }

  /** One strip of the northern lights, its foot at y. */
  curtain(x: number, y: number, width: number, height: number, colour: number, alpha: number): void {
    this.stamp(softShapes().curtain, x + width / 2, y - height / 2 + 11, width, height + 22, alpha, colour);
  }

  /** Darkens the edges of the screen. */
  vignette(width: number, colour: number, alpha: number): void {
    this.stamp(softShapes().vignette, width / 2, 417, width, 834, alpha, colour);
  }
}

/** The dashes of a line, `shift` px further along it. */
export function dashesAlong(points: readonly Point[], dash: number, gap: number, shift: number): Point[][] {
  const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i]![0], y - points[i]![1]));
  const total = lengths.reduce((sum, l) => sum + l, 0);
  const at = (along: number): Point => {
    let left = along;
    for (let i = 0; i < lengths.length; i++) {
      if (left <= lengths[i]! || i === lengths.length - 1) {
        const [ax, ay] = points[i]!;
        const [bx, by] = points[i + 1]!;
        const u = min(1, left / lengths[i]!);
        return [ax + (bx - ax) * u, ay + (by - ay) * u];
      }
      left -= lengths[i]!;
    }
    return points[0]!;
  };
  const every = dash + gap;
  const dashes: Point[][] = [];
  for (let from = wrap(shift, 0, every) - every; from < total; from += every) {
    const a = max(0, from);
    const b = min(total, from + dash);
    if (b - a < 1) continue;
    // Any corner in between, so a dash bends with the line.
    let along = 0;
    const corners = lengths.slice(0, -1).flatMap((l, i) => ((along += l) > a && along < b ? [points[i + 1]!] : []));
    dashes.push([at(a), ...corners, at(b)]);
  }
  return dashes;
}

export { TAU };
