/**
 * Frozen Peak's dangers on screen: the giant snowball and the icicles. The
 * snowball is the Ice artboard's: a big white ball, shaded underneath, with
 * white speed lines streaming behind it and puffs of snow kicked up where it
 * rolls. While it rumbles it shudders at the top of the slide. Icicles hang
 * pale blue from the tunnel roof, shiver before they drop, and burst into
 * shards on the ground or the car.
 *
 * The camera looks ahead, so a snowball chasing the car is usually off the
 * left of the screen. While it is, a pulsing snowball badge with an arrow sits
 * on the left edge, so you know it is coming.
 *
 * With Reduce Motion on, nothing shudders or shivers: a warning glow shows
 * instead.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres so circles
 * stay round (see DustView).
 */
import { Graphics } from 'pixi.js';
import { ICICLE, SNOWBALL, type Hazards } from '../../../shared/sim/hazards.ts';

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  size: number;
  colour: number;
}

const CM = 100;
const SNOW = 0xffffff;
const SNOW_SHADE = 0xc9e3f5;
const ICE = 0xcfeafb;
const ICE_SHADE = 0x9dcbe8;
const WARNING = 0xff5a5a;
const SHARD_LIFE = 0.7;

export class HazardView {
  readonly root = new Graphics();
  private readonly shards: Shard[] = [];
  private clock = 0;

  constructor(private readonly calm: boolean) {
    this.root.scale.set(1 / CM);
  }

  /** A snowball bursting: a big spray of snow. */
  snowballBurst(x: number, y: number, random: () => number = Math.random): void {
    this.spray(x, -y, 18, 0.25, SNOW, 9, random);
  }

  /** An icicle shattering: a few glassy shards. */
  icicleShatter(x: number, y: number, random: () => number = Math.random): void {
    this.spray(x, -y, 8, 0.12, ICE, 5, random);
  }

  /** `leftEdge`: the world x at the left of the screen, for the chase badge. */
  update(hazards: Hazards, dt: number, leftEdge: number): void {
    this.clock += dt;
    const g = this.root.clear();
    for (const ball of hazards.snowballs) {
      if (ball.state !== 'rumbling' && ball.state !== 'rolling') continue;
      this.drawSnowball(g, ball.x, -ball.y, ball.rolled, ball.state === 'rumbling', ball.speed);
      if (ball.x + SNOWBALL.radius < leftEdge) this.drawChaseBadge(g, leftEdge, -ball.y, leftEdge - ball.x);
    }
    for (const icicle of hazards.icicles) {
      if (icicle.state === 'shattered') continue;
      this.drawIcicle(g, icicle.x, -icicle.rootY + icicle.drop, icicle.state === 'wobbling');
    }
    this.drawShards(g, dt);
  }

  private drawSnowball(g: Graphics, x: number, y: number, rolled: number, rumbling: boolean, speed: number): void {
    const r = SNOWBALL.radius;
    const shudder = rumbling && !this.calm ? Math.sin(this.clock * 55) * 0.08 : 0;
    const cx = (x + shudder) * CM;
    const cy = y * CM;
    if (rumbling && this.calm) g.circle(cx, cy, (r + 0.4) * CM).fill({ color: WARNING, alpha: 0.25 });
    // Speed lines streaming out behind, as on the artboard.
    if (!rumbling && speed > 5) {
      for (const [dy, len] of [[-0.9, 1.2], [-0.1, 1.6], [0.7, 1.0]] as const) {
        g.moveTo((x - r - 0.3) * CM, (y + dy) * CM)
          .lineTo((x - r - 0.3 - len * (speed / SNOWBALL.topSpeed)) * CM, (y + dy - 0.2) * CM)
          .stroke({ color: SNOW, width: 0.14 * CM, cap: 'round', alpha: 0.9 });
      }
      // Puffs kicked up where it touches the ground.
      for (let i = 0; i < 4; i++) {
        const back = r * (0.2 + i * 0.45);
        g.circle((x - back) * CM, (y + r * 0.85) * CM, (0.45 - i * 0.08) * CM).fill({ color: SNOW, alpha: 0.75 - i * 0.15 });
      }
    }
    g.circle(cx, cy, r * CM).fill(SNOW);
    // Shade underneath, like the artboard's ball.
    g.circle(cx, cy + 0.35 * r * CM, r * 0.82 * CM).fill({ color: SNOW_SHADE, alpha: 0.45 });
    g.circle(cx - 0.3 * r * CM, cy - 0.35 * r * CM, r * 0.45 * CM).fill({ color: SNOW, alpha: 0.9 });
    // A few lumps going round, so it reads as rolling.
    const turn = rolled / r;
    for (let i = 0; i < 3; i++) {
      const a = turn + (i * Math.PI * 2) / 3;
      g.circle(cx + Math.cos(a) * r * 0.6 * CM, cy + Math.sin(a) * r * 0.6 * CM, 0.18 * CM).fill({ color: SNOW_SHADE, alpha: 0.8 });
    }
  }

  /** A snowball badge on the left edge with an arrow pointing back at it; bigger as it gets closer. */
  private drawChaseBadge(g: Graphics, leftEdge: number, y: number, distance: number): void {
    const near = Math.max(0, 1 - distance / 30);
    const pulse = this.calm ? 0 : Math.sin(this.clock * 8) * 0.06;
    const r = 0.45 + 0.25 * near + pulse;
    const cx = (leftEdge + 0.75 + r) * CM;
    const cy = y * CM;
    g.circle(cx, cy, (r + 0.12) * CM).fill({ color: WARNING, alpha: 0.85 });
    g.circle(cx, cy, r * CM).fill(SNOW);
    g.circle(cx, cy + r * 0.3 * CM, r * 0.75 * CM).fill({ color: SNOW_SHADE, alpha: 0.5 });
    const tip = (leftEdge + 0.2) * CM;
    const back = (leftEdge + 0.62) * CM;
    g.poly([tip, cy, back, cy - 0.28 * CM, back, cy + 0.28 * CM]).fill(WARNING);
  }

  private drawIcicle(g: Graphics, x: number, rootY: number, wobbling: boolean): void {
    const half = 0.22;
    const lean = wobbling && !this.calm ? Math.sin(this.clock * 40) * 0.12 : 0;
    const tip = rootY + ICICLE.length;
    const pts = [x - half, rootY, x + half, rootY, x + lean, tip].map((v) => v * CM);
    if (wobbling && this.calm) g.circle(x * CM, (rootY + ICICLE.length / 2) * CM, 0.6 * CM).fill({ color: WARNING, alpha: 0.3 });
    g.poly(pts).fill(ICE);
    g.poly([x, rootY, x + half, rootY, x + lean, tip].map((v) => v * CM)).fill(ICE_SHADE);
  }

  private spray(x: number, y: number, count: number, size: number, colour: number, speed: number, random: () => number): void {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * random();
      const v = speed * (0.4 + 0.6 * random());
      this.shards.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, age: 0, size: size * (0.6 + random()), colour });
    }
  }

  private drawShards(g: Graphics, dt: number): void {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]!;
      s.age += dt;
      if (s.age > SHARD_LIFE) {
        this.shards.splice(i, 1);
        continue;
      }
      s.vy += 18 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      g.circle(s.x * CM, s.y * CM, s.size * CM).fill({ color: s.colour, alpha: 1 - s.age / SHARD_LIFE });
    }
  }
}
