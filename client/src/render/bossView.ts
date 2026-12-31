/**
 * A boss fight on screen: the boss itself, and round it everything its
 * attacks do. Marks on the ground show what a warning is about to hit; then
 * come the shockwave, whatever it throws, dust and stars. What only one boss
 * has is in its look (clankosaurusLook.ts, grudgeLook.ts).
 *
 * World layer coordinates: metres, y down. Effects are drawn in centimetres
 * so circles stay round (see space.ts).
 */
import { Container, Graphics } from 'pixi.js';
import { fullShield, type BossSpec, type BossState } from '../../../shared/sim/boss/index.ts';
import { drawStars, drawWave } from './bossGlows.ts';
import type { BossLook, BossScene, Pen } from './bossLook.ts';
import { drawMarks } from './bossMarks.ts';
import { BossPuffs } from './bossPuffs.ts';
import type { CarPiece } from './vehicleView.ts';
import { CM } from './space.ts';

export class BossView {
  readonly root = new Container();
  /** Marks on the ground, behind the boss and the cars. */
  private readonly marks = new Graphics();
  private readonly effects = new Graphics();
  private readonly puffs: BossPuffs;
  private clock = 0;
  private broken = false;

  constructor(readonly look: BossLook, private readonly calm: boolean) {
    this.puffs = new BossPuffs(calm);
    this.marks.scale.set(1 / CM);
    this.effects.scale.set(1 / CM);
    this.root.addChild(this.marks, look.puppet.root, this.effects);
  }

  hit(part: 'shield' | 'core'): void {
    this.look.puppet.hit(part);
  }

  shieldBroke(x: number, y: number): void {
    for (const bits of this.look.shieldBits) this.puffs.burst(x, y, bits);
  }

  lumpLanded(x: number, y: number): void {
    for (const bits of this.look.landingBits) this.puffs.burst(x, y, bits);
  }

  /** Its foot coming down, or its head meeting the wall. */
  thud(x: number, y = 0): void {
    this.puffs.burst(x, y + 0.2, { count: 14, size: 0.4, colour: this.look.dust, speed: 7 });
  }

  /** Every piece of it, to throw about; and then it's gone. */
  breakApart(): CarPiece[] {
    const pieces = this.look.puppet.pieces();
    this.broken = true;
    return pieces;
  }

  update(boss: BossScene, dt: number): void {
    this.clock += dt;
    const { spec, state } = boss;
    this.look.puppet.root.visible = !this.broken;
    this.marks.clear();
    if (!this.broken && state.phase !== 'defeated') this.updateBoss(spec, state, dt);
    const pen = this.pen(this.effects.clear());
    if (state.phase !== 'defeated') this.look.drawOver(pen, boss);
    if (state.wave) drawWave(pen, state.wave, this.look.spec);
    for (const lump of boss.lumps) this.look.drawLump(pen, lump);
    if (state.phase === 'stunned') drawStars(pen, state, this.look.starsAt);
    this.puffs.draw(this.effects, dt);
  }

  private updateBoss(spec: BossSpec, state: BossState, dt: number): void {
    const { look } = this;
    look.puppet.update(state, fullShield(state, spec), dt, this.clock, this.calm);
    const pen = this.pen(this.marks);
    look.drawBehind?.(pen, state);
    drawMarks(pen, state, look.spec);
    const kick = look.kick(state);
    if (kick) this.puffs.kickUp(kick, look.dust, dt);
  }

  private pen(g: Graphics): Pen {
    return { g, clock: this.clock, calm: this.calm };
  }
}
