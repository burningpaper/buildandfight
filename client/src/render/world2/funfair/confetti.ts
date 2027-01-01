/** A burst of confetti: for a loop well looped, and for a bell well rung. World metres, y down, drawn in centimetres. */
import type { Graphics } from 'pixi.js';
import { CM } from '../../space.ts';

export const FAIR_COLOURS = ['#ff5f7a', '#ffd84d', '#5fd8ff', '#8fe86a', '#ff9de8'] as const;

const CONFETTI = { seconds: 1.6, gravity: 7, drag: 1.6 } as const;

interface Scrap {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  turn: number;
  colour: string;
}

export class Confetti {
  private scraps: Scrap[] = [];

  /** `y` is up, as the level has it. */
  burst(x: number, y: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const turn = (i / count) * Math.PI * 2;
      const fast = speed * (0.5 + ((i * 7) % 5) / 8);
      this.scraps.push({ x, y: -y, vx: Math.cos(turn) * fast, vy: Math.sin(turn) * fast - 2, age: 0, turn: i, colour: FAIR_COLOURS[i % FAIR_COLOURS.length]! });
    }
  }

  draw(g: Graphics, dt: number): void {
    this.scraps = this.scraps.filter((scrap) => (scrap.age += dt) < CONFETTI.seconds);
    for (const scrap of this.scraps) {
      const slows = Math.exp(-CONFETTI.drag * dt);
      scrap.vx *= slows;
      scrap.vy = scrap.vy * slows + CONFETTI.gravity * dt;
      scrap.x += scrap.vx * dt;
      scrap.y += scrap.vy * dt;
      const turn = scrap.turn + scrap.age * 6;
      const [long, flat] = [0.16 * CM, 0.1 * CM * Math.cos(turn * 1.7)];
      const corner = (a: number, b: number) => [scrap.x * CM + a * Math.cos(turn) - b * Math.sin(turn), scrap.y * CM + a * Math.sin(turn) + b * Math.cos(turn)];
      g.poly([...corner(-long, -flat), ...corner(long, -flat), ...corner(long, flat), ...corner(-long, flat)])
        .fill({ color: scrap.colour, alpha: Math.min(1, 2 * (1 - scrap.age / CONFETTI.seconds)) });
    }
  }
}
