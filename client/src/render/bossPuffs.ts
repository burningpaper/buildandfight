/** Bits flying about in a boss fight: dust, scrap and sparks, each a circle that falls and fades. */
import type { Graphics } from 'pixi.js';
import { CM } from './space.ts';

/** A burst of `count` bits. */
export interface Bits {
  readonly count: number;
  readonly size: number;
  readonly colour: number;
  readonly speed: number;
}

/** Dust coming up steadily from a place on the ground, metres and metres a second. */
export interface Kick {
  readonly x: number;
  readonly vx: number;
  readonly vy: number;
  readonly perSecond: number;
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  colour: number;
  age: number;
  life: number;
  /** It goes no lower than this. */
  floor: number;
}

export class BossPuffs {
  private readonly puffs: Puff[] = [];

  constructor(private readonly calm: boolean) {}

  kickUp({ x, vx, vy, perSecond }: Kick, colour: number, dt: number): void {
    if (this.calm || Math.random() > dt * perSecond) return;
    this.puffs.push({ x, y: 0.2, vx, vy, size: 0.35 + Math.random() * 0.3, colour, age: 0, life: 0.8, floor: 0.1 });
  }

  burst(x: number, y: number, { count, size, colour, speed }: Bits): void {
    // Under Reduce Motion, a few still puffs that fade.
    const pieces = this.calm ? Math.ceil(count / 4) : count;
    for (let i = 0; i < pieces; i++) {
      const angle = Math.PI * Math.random();
      const v = this.calm ? 0 : speed * (0.4 + 0.6 * Math.random());
      const spread = this.calm ? (i / pieces - 0.5) * 1.2 : 0;
      this.puffs.push({ x: x + spread, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, size: size * (0.6 + Math.random() * 0.7), colour, age: 0, life: 0.7, floor: Math.min(y, 0) });
    }
  }

  draw(g: Graphics, dt: number): void {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]!;
      p.age += dt;
      if (p.age > p.life) {
        this.puffs.splice(i, 1);
        continue;
      }
      p.vy -= this.calm ? 0 : 14 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(p.floor, p.y + p.vy * dt);
      g.circle(p.x * CM, -p.y * CM, p.size * CM).fill({ color: p.colour, alpha: 1 - p.age / p.life });
    }
  }
}
