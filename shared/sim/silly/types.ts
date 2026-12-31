/**
 * What the ten silly weapons (Milestone 31) have in common. Each has a file of
 * its own that says how it fires and how what it fires behaves; silly/index.ts
 * lists them. Everything else (aiming, reloading, telling other devices,
 * strong and weak, tricks on robots) is shared.
 *
 * A shot is plain numbers and strings, because it is sent to the other
 * devices as it is, and flown there too, only to be seen.
 */
import type { World } from 'planck';
import type { GunId } from '../../parts.ts';
import type { Muzzle, Target } from '../turrets.ts';

export type SillyId = Exclude<GunId, 'cannon' | 'laser' | 'launcher'>;

interface Point {
  x: number;
  y: number;
}

export interface SillyShot {
  kind: SillyId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  /** Where it was fired from. */
  fromX: number;
  fromY: number;
  /** Which one of a spray it is, from 0. */
  n: number;
  /** What it is after. */
  target: string | null;
  /** A quick shot's share of a full one. */
  power?: number;
  /** A banana on its way back, or a duck that has landed. */
  turned?: boolean;
  /** What it has already hit (since it turned, for a banana). Never sent. */
  hit?: string[];
}

/** `vx`, `vy`: which way the hit came from, for shields and for which way a robot is knocked or dragged. */
export interface SillyHit {
  target: Target;
  /** Worth this many cannon shells, before strong and weak. */
  shells: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface FlightContext {
  world: World;
  targets: readonly Target[];
  dt: number;
  /** Gravity here, as a share of the usual. */
  gravityShare: number;
  /** The vehicle that fired it, now. Null for another player's shot. */
  home: Point | null;
}

export interface Flight {
  hits: SillyHit[];
  /** Its last step: draw its splat, pop or bang here. */
  ended: Point | null;
}

export interface SillyWeapon {
  /** Seconds between shots with Fire held. */
  reload: number;
  /** Tapping Fire does this many times the damage of holding it (turrets.ts). */
  quick: number;
  /**
   * Every other gun on the vehicle slows it by this much. The nose and the
   * back are room for a third gun that nobody had before: without this, three
   * at once clear the road for whoever just drives with Fire held.
   */
  slowerEach?: number;
  /** It only aims at what's this close, metres. */
  rangeM: number;
  /** It only aims at what's in front of the vehicle: it's on the nose, and can't shoot back through its own car. */
  frontOnly?: true;
  /** The angle to fire at to hit a target. Straight at it when left out. */
  angleTo?(from: Point, target: Point, gravityShare: number): number;
  /** What comes out: one shot, or a spray. `velocity` is the vehicle's own. */
  launch(muzzle: Muzzle, targets: readonly Target[], velocity: Point): SillyShot[];
  /** Moves a shot one step (and its age). */
  fly(shot: SillyShot, ctx: FlightContext): Flight;
}
