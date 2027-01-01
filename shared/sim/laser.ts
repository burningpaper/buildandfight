/**
 * The laser cannon (Milestone 24): a straight beam that arrives the moment
 * it's fired, then a while to recharge. It can't miss by being slow, so it's
 * the gun for what flies and what darts about.
 *
 * It goes through every robot in line. The ground stops it, a rock stops it,
 * and so does what stops a shell: Blockhead's shield, and the boss's shutter.
 */
import type { Body, World } from 'planck';
import { segmentHitsCircle } from './cannon.ts';
import { firstWall } from './physicsWorld.ts';
import { Turrets, straightAt, type Mount, type Muzzle, type Target } from './turrets.ts';

export const LASER = {
  /** Seconds to recharge. */
  reload: 1.3,
  /** Tapping Fire does this many times the damage of holding it (turrets.ts). */
  quick: 1.2,
  /**
   * A laser drinks a lot of power: every other gun on the vehicle slows it by
   * this much. Otherwise two lasers, or a laser and a cannon, clear the road
   * for whoever just drives with Fire held.
   */
  slowerEach: 0.35,
  /** How far it reaches: as far as a cannon is aimed. */
  rangeM: 26,
  /** The first robot it reaches takes as much as this many shells... */
  shells: 2,
  /** ...and everything it goes on through, this many. */
  shellsBeyond: 1,
};

/** A beam as drawn: from the barrel to where it stopped. */
export interface Beam {
  x: number;
  y: number;
  toX: number;
  toY: number;
  /** A quick shot's share of a full one: it's thinner. */
  power?: number;
}

export interface BeamHit {
  target: Target;
  /** Worth this many shells. */
  shells: number;
  x: number;
  y: number;
}

/** A car's laser cannons. */
export class Lasers {
  private readonly turrets: Turrets;

  /** `guns`: how many the vehicle has, of every kind. */
  constructor(mounts: readonly Mount[], freeAim: boolean, guns = mounts.length) {
    this.turrets = new Turrets(mounts, { reload: rechargeSeconds(guns), quick: LASER.quick, freeAim, angleTo: straightAt });
  }

  /** How far gun `i` has recharged, 0 to 1. */
  charge(i: number): number {
    return this.turrets.charge(i);
  }

  get aims(): readonly number[] {
    return this.turrets.aims;
  }

  /** Full shots fired in the last step. */
  get spent(): number {
    return this.turrets.spent;
  }

  /** Aims, recharges, and fires every ready laser if `firing`. */
  update(dt: number, firing: boolean, chassis: Body, targets: readonly Target[], tapped: number | null = null): Muzzle[] {
    return this.turrets.update(dt, firing, chassis, targets, tapped);
  }

  recharge(seconds: number): void {
    this.turrets.recharge(seconds);
  }

  reset(): void {
    this.turrets.reset();
  }
}

/** How long a laser takes to recharge on a vehicle with this many guns, itself included. */
export function rechargeSeconds(guns: number): number {
  return LASER.reload * (1 + LASER.slowerEach * Math.max(0, guns - 1));
}

/** Where a beam goes, and all it goes through, nearest first. `stops`: whether this target stops it dead. */
export function shine(from: Muzzle, world: World, targets: readonly Target[], stops: (target: Target) => boolean): { beam: Beam; hits: BeamHit[] } {
  const to = { x: from.x + Math.cos(from.angle) * LASER.rangeM, y: from.y + Math.sin(from.angle) * LASER.rangeM };
  let end = Math.min(1, firstWall(world, from, to));
  const along = (share: number) => ({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share });
  const hits: BeamHit[] = [];
  let spent = false;
  for (const { target, share } of inLine(from, to, targets)) {
    if (share > end) break;
    hits.push({ target, shells: (spent ? LASER.shellsBeyond : LASER.shells) * from.power, ...along(share) });
    // Robots' rockets and logs burst at a touch: they take nothing out of it.
    if (!target.urgent) spent = true;
    if (stops(target)) end = share;
  }
  const { x, y } = along(end);
  return { beam: { x: from.x, y: from.y, toX: x, toY: y }, hits };
}

function inLine(from: { x: number; y: number }, to: { x: number; y: number }, targets: readonly Target[]): { target: Target; share: number }[] {
  const crossed: { target: Target; share: number }[] = [];
  for (const target of targets) {
    const share = segmentHitsCircle(from, to, target);
    if (share !== null) crossed.push({ target, share });
  }
  return crossed.sort((a, b) => a.share - b.share);
}
