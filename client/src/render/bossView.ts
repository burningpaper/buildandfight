/**
 * The boss fight on screen: Clankosaurus itself (bossRig.ts), and round it
 * everything its attacks do. Marks on the ground show what a warning is
 * about to hit; then come the shockwave, the lumps of scrap, dust and stars.
 *
 * World layer coordinates: metres, y down. Effects are drawn in centimetres
 * so circles stay round (see space.ts).
 */
import { Container, Graphics } from 'pixi.js';
import { BOSS, POUNCE, SPIT, STOMP, SWEEP, fullShield, isMending, lumpsInSpit, spreadOf, WARNING, type BossState, type Lump } from '../../../shared/sim/boss/index.ts';
import { BossRig, type BossTextures } from './bossRig.ts';
import type { CarPiece } from './vehicleView.ts';
import { CM } from './space.ts';

/** The parts of the boss the view draws (a Boss fits). */
export interface BossScene {
  readonly state: BossState;
  readonly lumps: readonly Lump[];
  readonly angry: boolean;
  readonly corePoint: { x: number; y: number };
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

const DANGER = 0xff5a3c;
const GLOW = 0xffb02e;
const HOT = 0xfff2a8;
const SCRAP = 0x7d879c;
const SCRAP_DARK = 0x454e63;
const DUST = 0xc98a78;
const STAR = 0xffd23f;
const MEND = 0x7dff9b;

export class BossView {
  readonly root = new Container();
  private readonly rig: BossRig;
  /** Marks on the ground, behind the boss and the cars. */
  private readonly marks = new Graphics();
  private readonly effects = new Graphics();
  private readonly puffs: Puff[] = [];
  private clock = 0;
  private broken = false;

  constructor(textures: BossTextures, private readonly calm: boolean) {
    this.rig = new BossRig(textures);
    this.marks.scale.set(1 / CM);
    this.effects.scale.set(1 / CM);
    this.root.addChild(this.marks, this.rig.root, this.effects);
  }

  hit(part: 'shield' | 'core'): void {
    this.rig.hit(part);
  }

  /** Steel flying off as the shield breaks. */
  shieldBroke(x: number, y: number): void {
    this.burst(x, y, 16, 0.22, SCRAP, 8);
    this.burst(x, y, 8, 0.14, HOT, 9);
  }

  lumpLanded(x: number, y: number): void {
    this.burst(x, y, 7, 0.2, SCRAP, 5);
    this.burst(x, y, 5, 0.3, DUST, 3);
  }

  /** Its foot coming down, or its head meeting the wall. */
  thud(x: number, y = 0): void {
    this.burst(x, y + 0.2, 14, 0.4, DUST, 7);
  }

  /** Every piece of it, to throw about; and then it's gone. */
  breakApart(): CarPiece[] {
    const pieces = this.rig.pieces();
    this.broken = true;
    return pieces;
  }

  update(boss: BossScene, dt: number): void {
    this.clock += dt;
    const { state } = boss;
    this.rig.root.visible = !this.broken;
    if (this.broken || state.phase === 'defeated') {
      this.marks.clear();
    } else {
      this.rig.update(state, fullShield(state), dt, this.clock, this.calm);
      this.drawMarks(this.marks.clear(), state);
      this.kickUpDust(state, dt);
    }
    const g = this.effects.clear();
    if (state.phase !== 'defeated') this.drawFace(g, boss);
    if (state.wave) this.drawWave(g, state.wave);
    for (const lump of boss.lumps) this.drawLump(g, lump);
    if (state.phase === 'stunned') this.drawStars(g, state);
    this.drawPuffs(g, dt);
  }

  // ---------------------------------------------------------------- warnings

  /** What the warned attack will hit, marked on the ground. */
  private drawMarks(g: Graphics, state: BossState): void {
    if (state.phase !== 'warning') return;
    const pulse = this.calm ? 0.75 : 0.65 + 0.3 * Math.sin(this.clock * 12);
    const strip = (from: number, to: number) => {
      const [left, right] = [Math.min(from, to), Math.max(from, to)];
      g.roundRect(left * CM, -0.2 * CM, (right - left) * CM, 0.4 * CM, 0.2 * CM).fill({ color: GLOW, alpha: pulse });
    };
    if (state.attack === 'stomp') {
      const foot = state.x + state.facing * BOSS.body.ahead;
      strip(foot, foot + state.facing * STOMP.length);
    } else if (state.attack === 'sweep') {
      strip(state.x, state.x - state.facing * SWEEP.reach);
    } else if (state.attack === 'charge') {
      // Arrows running the way it will go.
      for (let i = 0; i < 6; i++) {
        const along = 2.6 + i * 2.2 + (this.calm ? 0 : (this.clock * 5) % 2.2);
        const x = (state.x + state.facing * along) * CM;
        const tip = x + state.facing * 0.8 * CM;
        g.poly([x, -0.25 * CM, tip, 0.15 * CM, x, 0.55 * CM]).fill({ color: GLOW, alpha: 0.95 - i * 0.12 });
      }
    } else if (state.attack === 'pounce' && state.aim) {
      // Where it will come down, filling up until it springs.
      const { x } = state.aim;
      const wide = (BOSS.body.ahead + BOSS.body.behind) / 2;
      g.ellipse(x * CM, 0, wide * CM, 0.42 * CM).stroke({ color: DANGER, width: 0.14 * CM, alpha: 0.95 });
      const full = Math.min(1, state.timer / (WARNING.pounce - POUNCE.lockSeconds));
      g.ellipse(x * CM, 0, wide * full * CM, 0.42 * full * CM).fill({ color: DANGER, alpha: pulse * 0.7 });
    } else if (state.attack === 'spit' && state.aim) {
      const { x, y } = state.aim;
      const lumps = lumpsInSpit(state);
      const cy = (-y + 0.7) * CM;
      const reach = (spreadOf(lumps) * ((lumps - 1) / 2) + SPIT.splash) * CM;
      g.ellipse(x * CM, cy, reach, reach * 0.2).fill({ color: DANGER, alpha: pulse * 0.6 });
      g.ellipse(x * CM, cy, reach, reach * 0.2).stroke({ color: GLOW, width: 0.09 * CM, alpha: 0.9 });
    }
  }

  /** The eye, which burns brighter once it's angry, and the glow in its mouth before it spits. */
  private drawFace(g: Graphics, { state, angry, corePoint }: BossScene): void {
    const at = (ahead: number, up: number) => ({ x: (state.x + state.facing * ahead) * CM, y: -(state.y + up) * CM });
    if (angry && state.phase !== 'stunned') {
      const eye = at(1.8, 4.38);
      const size = this.calm ? 0.5 : 0.48 + 0.08 * Math.sin(this.clock * 7);
      g.circle(eye.x, eye.y, size * CM).fill({ color: 0xff2b3c, alpha: 0.35 });
      g.circle(eye.x, eye.y, size * 0.55 * CM).fill({ color: 0xff6a4a, alpha: 0.5 });
    }
    if (state.phase === 'warning' && state.attack === 'spit') {
      const mouth = at(2, 3.45);
      const grown = Math.min(1, state.timer / 0.8);
      g.circle(mouth.x, mouth.y, (0.25 + 0.55 * grown) * CM).fill({ color: GLOW, alpha: 0.45 });
      g.circle(mouth.x, mouth.y, (0.12 + 0.3 * grown) * CM).fill({ color: HOT, alpha: 0.9 });
    }
    if (state.phase === 'warning' && state.attack === 'roar') {
      const mouth = at(2.7, 4.1);
      for (let i = 0; i < 3; i++) {
        const t = this.calm ? (i + 1) / 3 : (this.clock * 1.4 + i / 3) % 1;
        g.circle(mouth.x, mouth.y, (0.5 + 2.6 * t) * CM).stroke({ color: HOT, width: 0.14 * CM, alpha: 0.7 * (1 - t * 0.8) });
      }
    }
    if (isMending(state)) {
      // Green sparks climbing up it: it's winning health back.
      for (let i = 0; i < 7; i++) {
        const t = this.calm ? (i + 0.5) / 7 : (this.clock * 0.7 + i / 7) % 1;
        const spark = at(Math.sin(i * 2.4) * 1.5, 0.6 + 3.6 * t);
        const size = 0.26 * CM;
        const alpha = Math.sin(Math.PI * t) * 0.95;
        g.rect(spark.x - size, spark.y - size * 0.32, size * 2, size * 0.64).rect(spark.x - size * 0.32, spark.y - size, size * 0.64, size * 2).fill({ color: MEND, alpha });
      }
    }
    if (state.openFor > 0) {
      // The open core shines, and flickers when it's about to close.
      const closing = state.openFor < 1.5 && !this.calm ? 0.5 + 0.5 * Math.sin(this.clock * 22) : 1;
      const shine = this.calm ? 0.95 : 0.9 + 0.12 * Math.sin(this.clock * 5);
      g.circle(corePoint.x * CM, -corePoint.y * CM, shine * CM).stroke({ color: HOT, width: 0.12 * CM, alpha: 0.85 * closing });
    }
  }

  // ---------------------------------------------------------------- attacks

  private drawWave(g: Graphics, wave: NonNullable<BossState['wave']>): void {
    const gone = Math.abs(wave.x - wave.from) / STOMP.length;
    const back = -wave.direction;
    for (let i = 0; i < 4; i++) {
      const x = (wave.x + back * i * 0.55) * CM;
      const height = (0.95 - i * 0.2) * (1 - gone * 0.5) * CM;
      g.ellipse(x, 0, 0.45 * CM, height).fill({ color: i === 0 ? HOT : GLOW, alpha: 0.85 - i * 0.2 });
    }
  }

  private drawLump(g: Graphics, lump: Lump): void {
    const x = lump.x * CM;
    const y = -lump.y * CM;
    const r = SPIT.radius * CM;
    const speed = Math.hypot(lump.vx, lump.vy) || 1;
    g.moveTo(x, y).lineTo(x - (lump.vx / speed) * r * 3.4, y + (lump.vy / speed) * r * 3.4).stroke({ color: GLOW, width: r * 1.1, alpha: 0.35, cap: 'round' });
    // A rough nut of scrap, tumbling.
    const turn = this.calm ? 0 : lump.age * 9;
    const corners: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = turn + (i * Math.PI) / 3;
      const reach = r * (i % 2 ? 1.05 : 1.3);
      corners.push(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
    }
    g.poly(corners).fill(SCRAP).stroke({ color: SCRAP_DARK, width: r * 0.2, join: 'round' });
    g.circle(x, y, r * 0.42).fill(SCRAP_DARK);
  }

  private drawStars(g: Graphics, state: BossState): void {
    for (let i = 0; i < 4; i++) {
      const a = (this.calm ? 0 : this.clock * 3) + (i * Math.PI) / 2;
      const x = (state.x + state.facing * 1.5 + Math.cos(a) * 1.3) * CM;
      const y = (-5.1 + Math.sin(a) * 0.35) * CM;
      g.star(x, y, 5, 0.28 * CM, 0.13 * CM).fill(STAR);
    }
  }

  private kickUpDust(state: BossState, dt: number): void {
    const running = state.phase === 'attacking' && state.attack === 'charge';
    const pawing = state.phase === 'warning' && state.attack === 'charge';
    if (this.calm || (!running && !pawing) || Math.random() > dt * 26) return;
    this.puffs.push({ x: state.x - state.facing * (running ? 1.4 : 0.2), y: 0.2, vx: -state.facing * 2, vy: 1.2, size: 0.35 + Math.random() * 0.3, colour: DUST, age: 0, life: 0.8, floor: 0.1 });
  }

  // ---------------------------------------------------------------- bits flying about

  private burst(x: number, y: number, count: number, size: number, colour: number, speed: number): void {
    // Under Reduce Motion, a few still puffs that fade.
    const pieces = this.calm ? Math.ceil(count / 4) : count;
    for (let i = 0; i < pieces; i++) {
      const angle = Math.PI * Math.random();
      const v = this.calm ? 0 : speed * (0.4 + 0.6 * Math.random());
      const spread = this.calm ? (i / pieces - 0.5) * 1.2 : 0;
      this.puffs.push({ x: x + spread, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, size: size * (0.6 + Math.random() * 0.7), colour, age: 0, life: 0.7, floor: Math.min(y, 0) });
    }
  }

  private drawPuffs(g: Graphics, dt: number): void {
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
