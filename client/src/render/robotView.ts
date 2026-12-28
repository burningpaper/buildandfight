/**
 * Stand-in drawings of the robots until the real art arrives (Stage 13):
 * simple shapes in the game's palette, so the fight is playable now.
 *
 * Each robot shows what it's about to do. Its eye turns orange and pulses
 * while it warns, and a health bar appears once it's been hit. Bolts, the
 * Crusher's shockwave, health pickups and the pop when a robot is destroyed
 * are drawn here too. The squad owns all the state; this only draws it.
 */
import { Graphics } from 'pixi.js';
import { BOLTER, CRUSHER, ROBOTS } from '../../../shared/sim/robotKinds.ts';
import type { Robot, RobotSquad } from '../../../shared/sim/robots.ts';

const STEEL = 0x5b6577;
const STEEL_DARK = 0x3a4150;
const EYE_CALM = 0x7fd6ff;
const EYE_WARN = 0xff8a1f;
const BOLT = 0xffd23f;
const HEAL = 0x3fcf6a;
const POP_SECONDS = 0.5;

/**
 * A smooth circle. Pixi picks how many sides a circle gets from its radius in
 * local units, and ours are metres, so its own circles come out as polygons.
 */
function round(g: Graphics, x: number, y: number, r: number): Graphics {
  const sides = 32;
  const points: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    points.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  return g.poly(points);
}

interface Pop {
  x: number;
  y: number;
  size: number;
  age: number;
}

export class RobotView {
  readonly root = new Graphics();
  private readonly pops: Pop[] = [];
  private clock = 0;

  constructor(private readonly calm: boolean) {}

  /** The burst when a robot is destroyed. */
  pop(x: number, y: number, size: number): void {
    this.pops.push({ x, y, size, age: 0 });
  }

  update(squad: RobotSquad, dt: number): void {
    this.clock += dt;
    const g = this.root.clear();
    for (const pickup of squad.pickups) this.drawPickup(g, pickup.x, pickup.y);
    for (const robot of squad.robots) {
      if (robot.state === 'destroyed') continue;
      if (robot.kind === 'scrapper') this.drawScrapper(g, robot);
      else if (robot.kind === 'bolter') this.drawBolter(g, robot);
      else this.drawCrusher(g, robot);
      this.drawHealthBar(g, robot);
    }
    for (const bolt of squad.bolts) {
      round(g, bolt.x, -bolt.y, 0.22).fill({ color: BOLT, alpha: 0.35 });
      round(g, bolt.x, -bolt.y, 0.12).fill(0xfffbe0);
    }
    for (const wave of squad.waves) {
      const fade = 1 - (wave.radius - CRUSHER.halfWidth) / CRUSHER.waveReach;
      for (const side of [-1, 1]) {
        const x = wave.x + side * wave.radius;
        g.moveTo(x, -wave.y).lineTo(x - side * 0.5, -wave.y - 0.7).stroke({ color: 0xc98b4a, width: 0.18, alpha: fade, cap: 'round' });
      }
    }
    this.drawPops(g, dt);
  }

  private drawScrapper(g: Graphics, robot: Robot): void {
    const { radius, centreHeight } = ROBOTS.scrapper;
    const cy = -(robot.y + centreHeight);
    round(g, robot.x, cy, radius).fill(STEEL).stroke({ color: STEEL_DARK, width: 0.06 });
    // A little saw blade on the nose.
    round(g, robot.x + robot.facing * radius * 0.9, cy + 0.1, 0.16).fill(0xb8c0cc);
    this.drawEye(g, robot.x + robot.facing * 0.18, cy - 0.12, 0.11, robot);
  }

  private drawBolter(g: Graphics, robot: Robot): void {
    const { radius, centreHeight } = ROBOTS.bolter;
    const base = -robot.y;
    const cy = -(robot.y + centreHeight);
    g.moveTo(robot.x - 0.3, base).lineTo(robot.x - 0.15, cy).stroke({ color: STEEL_DARK, width: 0.12 });
    g.moveTo(robot.x + 0.3, base).lineTo(robot.x + 0.15, cy).stroke({ color: STEEL_DARK, width: 0.12 });
    g.roundRect(robot.x - radius, cy - radius * 0.7, radius * 2, radius * 1.3, 0.2).fill(STEEL).stroke({ color: STEEL_DARK, width: 0.06 });
    // The barrel it fires bolts from, low down.
    const barrelY = -(robot.y + BOLTER.boltHeight + 0.15);
    g.rect(robot.facing > 0 ? robot.x : robot.x - radius - 0.2, barrelY - 0.09, radius + 0.2, 0.18).fill(STEEL_DARK);
    this.drawEye(g, robot.x + robot.facing * 0.25, cy - 0.15, 0.15, robot);
  }

  private drawCrusher(g: Graphics, robot: Robot): void {
    const w = CRUSHER.halfWidth;
    // It lifts while warning, then slams down.
    const lift = robot.state === 'warning' ? Math.min(1, robot.timer / CRUSHER.warning) * 0.35 : 0;
    const top = -(robot.y + CRUSHER.height + lift);
    g.roundRect(robot.x - w, top, w * 2, CRUSHER.height, 0.25).fill(STEEL).stroke({ color: STEEL_DARK, width: 0.08 });
    g.rect(robot.x - w - 0.15, -(robot.y + 0.35 + lift), w * 2 + 0.3, 0.35).fill(STEEL_DARK);
    for (const side of [-0.45, 0.45]) this.drawEye(g, robot.x + side + robot.facing * 0.15, top + 0.7, 0.2, robot);
  }

  private drawEye(g: Graphics, x: number, y: number, size: number, robot: Robot): void {
    const warning = robot.state === 'warning';
    const pulse = warning && !this.calm ? 1 + 0.35 * Math.sin(this.clock * 18) : 1;
    if (warning) round(g, x, y, size * 2.2 * pulse).fill({ color: EYE_WARN, alpha: 0.3 });
    const colour = warning ? EYE_WARN : robot.state === 'asleep' ? 0x8a93a3 : EYE_CALM;
    round(g, x, y, size).fill(colour);
  }

  private drawHealthBar(g: Graphics, robot: Robot): void {
    const full = ROBOTS[robot.kind].health;
    if (robot.health >= full) return;
    const height = robot.kind === 'crusher' ? CRUSHER.height + 0.5 : ROBOTS[robot.kind].centreHeight + ROBOTS[robot.kind].radius + 0.35;
    const width = robot.kind === 'crusher' ? 2.2 : 1.1;
    const x = robot.x - width / 2;
    const y = -(robot.y + height);
    g.roundRect(x, y, width, 0.16, 0.08).fill({ color: 0x1b1f2a, alpha: 0.75 });
    g.roundRect(x, y, (width * robot.health) / full, 0.16, 0.08).fill(0xff5a4e);
  }

  private drawPickup(g: Graphics, x: number, y: number): void {
    const bob = this.calm ? 0 : Math.sin(this.clock * 4) * 0.08;
    const cy = -(y + 0.5 + bob);
    round(g, x, cy, 0.38).fill(0xffffff).stroke({ color: HEAL, width: 0.07 });
    g.rect(x - 0.24, cy - 0.08, 0.48, 0.16).fill(HEAL);
    g.rect(x - 0.08, cy - 0.24, 0.16, 0.48).fill(HEAL);
  }

  private drawPops(g: Graphics, dt: number): void {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const pop = this.pops[i]!;
      pop.age += dt;
      const life = pop.age / POP_SECONDS;
      if (life >= 1) {
        this.pops.splice(i, 1);
        continue;
      }
      const spread = this.calm ? 0.6 : 0.4 + life * 1.6;
      round(g, pop.x, -pop.y, pop.size * spread).fill({ color: 0xffb347, alpha: 0.6 * (1 - life) });
      // A few bits of scrap flying out.
      for (let k = 0; k < 6; k++) {
        const angle = (k / 6) * Math.PI * 2 + 0.4;
        const d = pop.size * spread * 1.3;
        g.rect(pop.x + Math.cos(angle) * d - 0.07, -pop.y - Math.sin(angle) * d - 0.07, 0.14, 0.14).fill({ color: STEEL, alpha: 1 - life });
      }
    }
  }
}
