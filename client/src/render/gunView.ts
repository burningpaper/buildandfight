/**
 * What a laser cannon and a rocket launcher fire: beams, rockets on their way
 * and the blasts they end in, everybody's alike. Drawn into the world
 * container, in metres with y flipped, one Graphics redrawn each frame.
 *
 * The run owns the rockets. A beam is over the moment it's fired, so this
 * keeps it on screen just long enough to be seen.
 */
import { Graphics } from 'pixi.js';
import { blastReach, type Missile } from '../../../shared/sim/launcher.ts';
import type { Beam } from '../../../shared/sim/laser.ts';
import { shotSize } from './shellView.ts';

const BEAM_LIFE = 0.24;
const BLAST_LIFE = 0.45;
const GLOW = 0x42e8ff;
/** Smoke puffs behind a rocket: how often, and for how long, seconds. */
const SMOKE = { every: 0.045, life: 0.5 } as const;

interface Fading {
  x: number;
  y: number;
  age: number;
}

export class GunView {
  readonly root = new Graphics();
  private readonly beams: (Beam & { age: number })[] = [];
  private readonly blasts: (Fading & { armed: boolean; power: number })[] = [];
  private readonly smoke: Fading[] = [];
  private untilSmoke = 0;

  constructor(private readonly calm: boolean) {}

  beam({ x, y, toX, toY, power = 1 }: Beam): void {
    this.beams.push({ x, y, toX, toY, power, age: 0 });
  }

  /** An unarmed rocket only thumps. */
  blast(x: number, y: number, armed: boolean, power = 1): void {
    this.blasts.push({ x, y, armed, power, age: 0 });
  }

  update(rockets: readonly Missile[], dt: number): void {
    const g = this.root.clear();
    this.untilSmoke -= dt;
    if (this.untilSmoke <= 0) {
      this.untilSmoke = SMOKE.every;
      for (const { x, y } of rockets) this.smoke.push({ x, y, age: 0 });
    }
    keepYoung(this.smoke, dt, SMOKE.life, ({ x, y }, life) => {
      g.circle(x, -y, 0.12 + 0.22 * life).fill({ color: 0xe8ecf5, alpha: 0.55 * (1 - life) });
    });
    for (const rocket of rockets) drawRocket(g, rocket);
    keepYoung(this.beams, dt, BEAM_LIFE, (beam, life) => drawBeam(g, beam, life));
    keepYoung(this.blasts, dt, BLAST_LIFE, (blast, life) => this.drawBlast(g, blast, life));
  }

  private drawBlast(g: Graphics, { x, y, armed, power }: { x: number; y: number; armed: boolean; power: number }, life: number): void {
    const fade = 1 - life;
    if (!armed) {
      g.circle(x, -y, (0.25 + 0.35 * life) * shotSize(power)).fill({ color: 0xd9c7a6, alpha: 0.7 * fade });
      return;
    }
    // The ring shows how far the blast really reaches.
    const reach = blastReach(power) * (this.calm ? 1 : 1 - fade ** 3);
    round(g, x, y, reach).fill({ color: 0xff7a1f, alpha: 0.35 * fade }).stroke({ color: 0xffe066, width: 0.14 * fade + 0.02, alpha: fade });
    round(g, x, y, reach * 0.6 * fade).fill({ color: 0xfff2a8, alpha: 0.9 * fade });
  }
}

/** Ages each one, lets go of the old, and draws the rest with how far through its life it is, 0 to 1. */
function keepYoung<T extends { age: number }>(things: T[], dt: number, life: number, draw: (thing: T, through: number) => void): void {
  for (let i = things.length - 1; i >= 0; i--) {
    const thing = things[i]!;
    thing.age += dt;
    if (thing.age >= life) things.splice(i, 1);
    else draw(thing, thing.age / life);
  }
}

/** A big circle that stays round: Pixi draws one a few metres across with corners (see space.ts). */
function round(g: Graphics, x: number, y: number, radius: number): Graphics {
  return g.poly(Array.from({ length: 48 }, (_, i) => [x + radius * Math.cos((i * Math.PI) / 24), -y + radius * Math.sin((i * Math.PI) / 24)]).flat());
}

/** Thick and bright, then thinning to nothing. */
function drawBeam(g: Graphics, { x, y, toX, toY, power }: Beam, life: number): void {
  const fade = 1 - life;
  const size = shotSize(power);
  const line = (width: number, color: number, alpha: number) => g.moveTo(x, -y).lineTo(toX, -toY)
    .stroke({ color, width: width * size, alpha, cap: 'round' });
  line(0.6 * fade, GLOW, 0.28);
  line(0.28 * fade, GLOW, 0.85);
  line(0.12 * fade, 0xffffff, 1);
  g.circle(toX, -toY, (0.2 + 0.45 * life) * size).fill({ color: GLOW, alpha: 0.5 * fade });
  g.circle(x, -y, 0.22 * fade + 0.08).fill({ color: 0xe9fdff, alpha: fade });
}

/** Nose first: red tip, steel body, red fins and a flame. */
function drawRocket(g: Graphics, { x, y, vx, vy, age, power }: Missile): void {
  const way = Math.atan2(-vy, vx);
  const size = shotSize(power);
  const [cos, sin] = [Math.cos(way) * size, Math.sin(way) * size];
  const shape = (...points: [number, number][]) => g.poly(points.flatMap(([along, across]) => [x + along * cos - across * sin, -y + along * sin + across * cos]));
  const flame = 0.45 + 0.12 * Math.sin(age * 60);
  shape([-0.42, -0.1], [-0.42 - flame, 0], [-0.42, 0.1]).fill(0xffc928);
  shape([-0.42, -0.24], [-0.16, -0.11], [-0.16, 0.11], [-0.42, 0.24]).fill(0xb3263d);
  shape([-0.42, -0.12], [0.22, -0.12], [0.22, 0.12], [-0.42, 0.12]).fill(0xe3e8f2).stroke({ color: 0x4c556a, width: 0.03 });
  shape([0.2, -0.13], [0.36, -0.09], [0.48, 0], [0.36, 0.09], [0.2, 0.13]).fill(0xff4b5c);
}
