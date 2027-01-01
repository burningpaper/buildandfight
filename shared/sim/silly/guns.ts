/** Every silly weapon of one kind on a vehicle: turrets (turrets.ts) that fire what the weapon's own file says. */
import type { Body } from 'planck';
import { Vec2 } from 'planck';
import { Turrets, straightAt, type Mount, type Target } from '../turrets.ts';
import { SILLY, type SillyId, type SillyShot } from './index.ts';

/** For a gun on the nose: in front of the vehicle, over it, or right up against it. */
const inFront = (chassis: Body, target: Target): boolean => chassis.getLocalPoint(new Vec2(target.x, target.y)).x > -2.8;

export class SillyGuns {
  private readonly turrets: Turrets;

  /** `guns`: how many the vehicle has, of every kind. */
  constructor(readonly kind: SillyId, mounts: readonly Mount[], freeAim: boolean, gravityShare: number, guns = mounts.length) {
    const { reload, slowerEach = 0, quick, angleTo } = SILLY[kind];
    this.turrets = new Turrets(mounts, { reload: reload * (1 + slowerEach * Math.max(0, guns - 1)), quick, freeAim, angleTo: (from, target) => (angleTo ? angleTo(from, target, gravityShare) : straightAt(from, target)) });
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

  update(dt: number, firing: boolean, chassis: Body, targets: readonly Target[], tapped: number | null = null): SillyShot[] {
    const weapon = SILLY[this.kind];
    const { x, y } = chassis.getPosition();
    const inReach = targets.filter((t) => Math.hypot(t.x - x, t.y - y) - t.radius <= weapon.rangeM && (!weapon.frontOnly || inFront(chassis, t)));
    return this.turrets.update(dt, firing, chassis, inReach, tapped).flatMap((muzzle) => weapon.launch(muzzle, inReach, chassis.getLinearVelocity()));
  }

  recharge(seconds: number): void {
    this.turrets.recharge(seconds);
  }

  reset(): void {
    this.turrets.reset();
  }
}
