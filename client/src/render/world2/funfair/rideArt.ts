/**
 * The fair's other rides and its stalls: bumper cars on their floor, and
 * strong-man hammers. Everything is drawn in centimetres, y down.
 */
import { Container, Graphics } from 'pixi.js';
import type { FairColour, LevelBumperCar, LevelFunfair, LevelHammer, LevelStall } from '../../../../../shared/level/sections/funfair.ts';
import { bumperCarAt } from '../../../../../shared/sim/twists/funfair/bumpers.ts';
import { HAMMER, hammerAt } from '../../../../../shared/sim/twists/funfair/hammers.ts';
import { CM } from '../../space.ts';
import { FAIR_COLOURS } from './confetti.ts';
import { centimetres } from './loopArt.ts';

const PAINT: Record<FairColour, readonly [string, string]> = {
  red: ['#e2372f', '#9c1f22'],
  blue: ['#2f8ff0', '#1d5cb0'],
  yellow: ['#ffc93d', '#c98a12'],
  green: ['#4fbf5a', '#2b7f41'],
  pink: ['#ff7ac0', '#b83f84'],
};
const CREAM = '#fff4e0';
const POST = '#8f7ad8';
const DARK = '#1b1440';

// ---------------------------------------------------------------- bumper cars

const ROOF_M = 4.1;

/** The floor, and the wire roof its cars' poles reach up to. */
export function drawRink({ from, to, y }: LevelFunfair['rinks'][number]): Graphics {
  const g = centimetres(from, y);
  const wide = (to - from) * CM;
  const roof = -ROOF_M * CM;
  for (const x of [0, wide]) g.rect(x - 11, roof, 22, ROOF_M * CM).fill(POST);
  g.rect(0, roof, wide, 7).fill({ color: '#c3b0ff', alpha: 0.9 });
  const scallops = Math.round((to - from) / 0.9);
  for (let i = 0; i < scallops; i++) {
    const each = wide / scallops;
    const stripe = i % 2 ? CREAM : '#e2372f';
    g.rect(i * each, roof - 62, each, 46).fill(stripe).circle((i + 0.5) * each, roof - 18, each / 2).fill(stripe);
  }
  g.rect(0, 0, wide, 26).fill('#c9cfe6');
  const tiles = Math.round(to - from);
  for (let i = 0; i < tiles; i += 2) g.rect((i * wide) / tiles, 0, wide / tiles, 26).fill('#6b5fa8');
  g.rect(0, 0, wide, 5).fill({ color: '#ffffff', alpha: 0.8 });
  return g;
}

export class BumperCarArt {
  readonly root = new Container();
  private readonly spark = centimetres();
  private facing: 1 | -1 = 1;
  private jolt = 0;

  constructor(readonly car: LevelBumperCar) {
    this.root.addChild(drawBumperCar(PAINT[car.colour]), this.spark);
  }

  /** It bumped somebody: it rocks for a moment. */
  bumped(): void {
    this.jolt = 1;
  }

  update(time: number, clock: number, dt: number): void {
    const { x, y, vx } = bumperCarAt(this.car, time);
    if (Math.abs(vx) > 0.1) this.facing = vx > 0 ? 1 : -1;
    this.jolt = Math.max(0, this.jolt - dt * 2);
    this.root.position.set(x, -y);
    this.root.scale.x = this.facing;
    this.root.rotation = Math.sin(this.jolt * 14) * this.jolt * 0.16;
    this.spark.clear();
    if (Math.floor(clock * 9) % 4 !== 0 || Math.abs(vx) < 1) return;
    const [px, py] = [-62, -ROOF_M * CM + 8];
    for (const turn of [0.4, 1.5, 2.7]) this.spark.moveTo(px, py).lineTo(px + Math.cos(turn) * 34, py + Math.sin(turn) * 34);
    this.spark.stroke({ color: '#fff6c9', width: 7, cap: 'round' });
  }
}

/** Facing right: a fat rubber ring, a round body, a pole up to the roof, and a cheerful dummy driving. */
function drawBumperCar([body, shade]: readonly [string, string]): Graphics {
  const g = centimetres();
  g.moveTo(-62, -70).lineTo(-62, -ROOF_M * CM + 6).stroke({ color: '#dfe4f2', width: 7 });
  g.circle(-8, -128, 27).fill('#ffd6a0').rect(-35, -138, 54, 10).fill('#e2372f');
  g.circle(4, -126, 4).circle(16, -126, 4).fill(DARK);
  g.moveTo(0, -115).quadraticCurveTo(9, -106, 18, -115).stroke({ color: DARK, width: 4, cap: 'round' });
  g.roundRect(-34, -104, 50, 44, 14).fill('#5fd8ff');
  g.moveTo(40, -94).lineTo(56, -66).stroke({ color: DARK, width: 8, cap: 'round' });
  g.moveTo(-104, -34).quadraticCurveTo(-106, -98, -52, -98).lineTo(-40, -72).lineTo(44, -72).quadraticCurveTo(102, -72, 106, -34).closePath().fill(body);
  g.moveTo(-96, -46).lineTo(98, -46).stroke({ color: shade, width: 9 });
  g.circle(82, -58, 10).fill('#fff6c9');
  g.roundRect(-120, -42, 240, 34, 17).fill('#2a2440').roundRect(-112, -38, 224, 9, 5).fill({ color: '#ffffff', alpha: 0.3 });
  g.circle(-60, -7, 8).circle(60, -7, 8).fill('#14102a');
  return g;
}

// ---------------------------------------------------------------- hammers

const GANTRY_M = 8.6;
const POSTS_M = 1.9;
/** How far the ends of the see-saw go up. */
const TILT_M = 0.55;

export class HammerArt {
  /** Behind the cars: the frame, the tower with its bell, and the see-saw. */
  readonly over = new Container();
  /** In front of them: the hammer. */
  readonly near = centimetres();
  private readonly plank: Graphics;
  private readonly lights: Graphics;
  private readonly bell: Graphics;
  private rung = 0;

  constructor(readonly hammer: LevelHammer, private readonly calm: boolean) {
    const { x, y, pad } = hammer;
    this.plank = centimetres(x, y);
    this.lights = centimetres(x, y);
    this.bell = drawBell();
    this.bell.position.set(pad, -y - HAMMER.bell);
    this.over.addChild(drawFrame(hammer), this.bell, this.lights, this.plank);
    drawMallet(this.near);
  }

  get span(): readonly [number, number] {
    const { x, pad } = this.hammer;
    return [Math.min(x, pad) - 3, Math.max(x, pad) + 3];
  }

  show(seen: boolean): void {
    this.over.visible = this.near.visible = seen;
  }

  ring(): void {
    this.rung = 1;
  }

  update(time: number, dt: number): void {
    const { phase, share, up } = hammerAt(this.hammer, time);
    const { x, y } = this.hammer;
    const shaking = phase === 'shaking';
    const jitter = shaking && !this.calm ? Math.sin(share * 60) * 0.07 : 0;
    this.near.position.set(x + jitter, -y - up);
    this.rung = Math.max(0, this.rung - dt * 0.8);
    this.bell.rotation = this.calm ? 0 : Math.sin(this.rung * 30) * this.rung * 0.5;
    // The hammer holds its end down, and it drops back as the hammer lifts off.
    this.drawPlank(phase === 'down' ? 1 : phase === 'rising' ? Math.max(0, 1 - share * 3) : 0);
    this.drawLights(shaking, share);
  }

  /** `hit`: 0 with the star's end down, 1 with it thrown up. */
  private drawPlank(hit: number): void {
    const g = this.plank.clear();
    const star = (this.hammer.pad - this.hammer.x) * CM;
    const middle = star / 2;
    const [underHammer, underStar] = [-(1 - hit) * TILT_M * CM, -hit * TILT_M * CM];
    g.poly([middle - 34, 2, middle, -TILT_M * CM * 0.55, middle + 34, 2]).fill(POST);
    const beyond = Math.sign(star) * 95;
    g.moveTo(-beyond, underHammer - 8).lineTo(star + beyond, underStar - 8).stroke({ color: '#e2372f', width: 22, cap: 'round' });
    g.star(star, underStar - 14, 5, 44, 20).fill('#ffd84d').stroke({ color: '#a8651a', width: 5, join: 'round' });
  }

  /** Red lamps under the hammer as it's about to fall, and lights up the tower to the bell. */
  private drawLights(shaking: boolean, share: number): void {
    const g = this.lights.clear();
    const on = shaking && Math.floor(share * 6) % 2 === 0;
    if (shaking) g.ellipse(0, 4, 150, 22).fill({ color: '#ff3b30', alpha: on ? 0.75 : 0.4 });
    for (const side of [-1, 1]) {
      const [x, y] = [side * POSTS_M * CM, -GANTRY_M * CM - 20];
      if (on) g.circle(x, y, 46).fill({ color: '#ff3b30', alpha: 0.3 });
      g.circle(x, y, 22).fill(on ? '#ff5f4a' : '#7a2030');
    }
    const tower = (this.hammer.pad - this.hammer.x) * CM;
    const reach = this.rung > 0 ? 6 : 1;
    for (let i = 0; i < 6; i++) g.circle(tower, -(1.1 + i * 0.75) * CM, 15).fill(i < reach ? '#ffe89a' : FAIR_COLOURS[i % FAIR_COLOURS.length]!);
  }
}

function drawFrame({ x, y, pad }: LevelHammer): Graphics {
  const g = centimetres(x, y);
  for (const side of [-1, 1]) g.rect(side * POSTS_M * CM - 13, -GANTRY_M * CM, 26, GANTRY_M * CM + 10).fill(POST);
  g.roundRect(-POSTS_M * CM - 30, -GANTRY_M * CM - 20, 2 * POSTS_M * CM + 60, 42, 14).fill('#ffd84d').stroke({ color: '#e2372f', width: 8 });
  const tower = (pad - x) * CM;
  g.roundRect(tower - 40, -(HAMMER.bell - 0.5) * CM, 80, (HAMMER.bell - 0.5) * CM + 10, 14).fill('#2f8ff0').stroke({ color: CREAM, width: 9 });
  return g;
}

/** It hangs, and swings, from the top of the tower. */
function drawBell(): Graphics {
  const g = centimetres();
  g.moveTo(-58, 40).quadraticCurveTo(-44, 24, -40, -8).quadraticCurveTo(-36, -48, 0, -50).quadraticCurveTo(36, -48, 40, -8).quadraticCurveTo(44, 24, 58, 40).closePath();
  g.fill('#ffd84d').stroke({ color: '#a8651a', width: 7, join: 'round' });
  g.circle(0, 48, 13).fill('#a8651a');
  return g;
}

/** The origin is the middle of the underside of its head. */
function drawMallet(g: Graphics): void {
  const [half, tall] = [HAMMER.halfWidth * CM, HAMMER.head * CM];
  g.rect(-15, -tall - 270, 30, 280).fill('#c98a4a').rect(-15, -tall - 270, 10, 280).fill('#e8b070');
  g.roundRect(-half, -tall, 2 * half, tall, 30).fill('#e2372f');
  g.rect(-half, -tall + 34, 2 * half, 20).rect(-half, -54, 2 * half, 20).fill('#ffd84d');
  g.roundRect(-half + 16, -tall + 10, 2 * half - 32, 14, 7).fill({ color: '#ffffff', alpha: 0.45 });
  g.star(0, -tall / 2, 5, 38, 17).fill(CREAM);
  g.roundRect(-half, -18, 2 * half, 18, 9).fill({ color: '#5a1015', alpha: 0.45 });
}

// ---------------------------------------------------------------- stalls

const STALL_PAINT: Record<LevelStall['kind'], string> = { tickets: '#2f8ff0', candyFloss: '#ff7ac0', popcorn: '#e2372f', prizes: '#ffb43d' };

export function drawStall({ x, y, kind }: LevelStall): Graphics {
  const g = centimetres(x, y);
  const colour = STALL_PAINT[kind];
  const half = kind === 'prizes' ? 260 : 150;
  const stripes = kind === 'prizes' ? 12 : 8;
  g.rect(-half + 12, -270, 2 * half - 24, 290).fill(DARK);
  for (const side of [-1, 1]) g.rect(side * (half - 12) - 8, -300, 16, 320).fill(CREAM);
  STALL_GOODS[kind](g, half);
  g.rect(-half, -110, 2 * half, 130).fill(colour).rect(-half, -110, 2 * half, 16).fill(CREAM);
  const wide = (2 * half + 40) / stripes;
  for (let i = 0; i < stripes; i++) {
    const left = -half - 20 + i * wide;
    const stripe = i % 2 ? CREAM : colour;
    g.poly([left + wide * 0.5 + (stripes / 2 - i - 0.5) * 10, -360, left, -290, left + wide, -290]).rect(left, -292, wide, 16).fill(stripe);
    g.circle(left + wide / 2, -276, wide / 2).fill(stripe);
  }
  g.roundRect(-half + 20, -372, 2 * half - 40, 18, 9).fill('#ffd84d');
  return g;
}

/** What's on the counter. */
const STALL_GOODS: Record<LevelStall['kind'], (g: Graphics, half: number) => void> = {
  tickets: (g) => {
    g.circle(0, -178, 24).fill('#ffd6a0').roundRect(-30, -214, 60, 20, 8).fill('#e2372f');
    g.circle(-8, -178, 4).circle(8, -178, 4).fill(DARK);
  },
  candyFloss: (g) => {
    for (const x of [-80, 0, 80]) {
      g.moveTo(x, -110).lineTo(x, -170).stroke({ color: CREAM, width: 8 });
      g.circle(x - 14, -186, 24).circle(x + 14, -186, 24).circle(x, -208, 24).fill('#ffb8e0');
    }
  },
  popcorn: (g) => {
    for (const x of [-64, 64]) {
      for (let i = 0; i < 5; i++) g.circle(x - 28 + i * 14, -184 - (i % 2) * 12, 13).fill('#fff2b0');
      g.poly([x - 38, -180, x + 38, -180, x + 28, -110, x - 28, -110]).fill(CREAM).poly([x - 12, -180, x + 12, -180, x + 9, -110, x - 9, -110]).fill('#e2372f');
    }
  },
  prizes: (g, half) => {
    // Teddies in a row, but not behind the chest.
    for (const x of [-half + 66, half - 66]) {
      g.circle(x - 22, -222, 13).circle(x + 22, -222, 13).circle(x, -198, 31).ellipse(x, -140, 38, 42).fill('#c98a4a');
      g.circle(x - 10, -202, 4).circle(x + 10, -202, 4).circle(x, -190, 6).fill(DARK);
    }
  },
};
