/**
 * What makes one boss look like itself: its puppet, and the few things that
 * are drawn only for it. BossView draws the rest the same way for them all.
 */
import type { Container, Graphics } from 'pixi.js';
import type { BossSpec, BossState, Lump } from '../../../shared/sim/boss/index.ts';
import type { Bits, Kick } from './bossPuffs.ts';
import type { CarPiece } from './vehicleView.ts';

/** The parts of the boss the view draws (a Boss fits). */
export interface BossScene {
  /** As it is on this difficulty: how strong its shield is when whole. */
  readonly spec: BossSpec;
  readonly state: BossState;
  readonly lumps: readonly Lump[];
  readonly angry: boolean;
  readonly corePoint: { x: number; y: number };
}

export interface BossPuppet {
  readonly root: Container;
  /** The shield or the core was hit: it flashes. */
  hit(part: 'shield' | 'core'): void;
  update(state: BossState, shieldFull: number, dt: number, clock: number, calm: boolean): void;
  /** Every piece as it stands, to be thrown about when it's beaten. */
  pieces(): CarPiece[];
}

/** Where to draw, in centimetres, and when. `calm`: Reduce Motion is on, so nothing pulses or moves about. */
export interface Pen {
  readonly g: Graphics;
  readonly clock: number;
  readonly calm: boolean;
}

/** A bang in its last moments: seconds after the last hit, metres from its middle, metres up. */
export interface Bang {
  readonly at: number;
  readonly along: number;
  readonly up: number;
}

export interface BossLook {
  readonly spec: BossSpec;
  readonly puppet: BossPuppet;
  /** What the ground gives off under it. */
  readonly dust: number;
  /** What flies off when its shield breaks, and when something it threw lands. */
  readonly shieldBits: readonly Bits[];
  readonly landingBits: readonly Bits[];
  /** The middle of the stars going round when it's stunned. */
  readonly starsAt: { readonly ahead: number; readonly up: number };
  readonly bangs: readonly Bang[];
  /** Dust it's kicking up at the moment. */
  kick(state: BossState): Kick | null;
  /** Behind it, with the marks on the ground. */
  drawBehind?(pen: Pen, state: BossState): void;
  /** In front of it: glows and sparks. */
  drawOver(pen: Pen, scene: BossScene): void;
  drawLump(pen: Pen, lump: Lump): void;
}
