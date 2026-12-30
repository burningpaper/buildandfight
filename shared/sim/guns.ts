/**
 * Every gun on a vehicle. Holding Fire fires them all, each in its own time.
 * A tap fires one of them at once: whichever has recharged the most, so two
 * guns take turns. Each kind picks its own targets.
 */
import type { Body } from 'planck';
import type { Build } from '../build.ts';
import { isGun, type GunId } from '../parts.ts';
import { partPlacements } from '../placements.ts';
import { Cannons, type Shell } from './cannon.ts';
import { Lasers } from './laser.ts';
import { Launchers, type Missile } from './launcher.ts';
import { gunMounts, type Muzzle, type Target } from './turrets.ts';

export interface Fired {
  shells: Shell[];
  /** The laser cannons that fired: the beams are worked out where they land. */
  beams: Muzzle[];
  missiles: Missile[];
}

export class Guns {
  readonly cannons: Cannons;
  readonly lasers: Lasers;
  readonly launchers: Launchers;
  /** Every gun fitted, in the order the parts are drawn (placements.ts). */
  private readonly order: GunId[];

  constructor(build: Build, freeAim: boolean, shellGravity: number) {
    this.cannons = new Cannons(gunMounts(build, 'cannon'), freeAim, shellGravity);
    this.order = partPlacements(build).map((p) => p.part).filter(isGun);
    this.lasers = new Lasers(gunMounts(build, 'laser'), freeAim, this.order.length);
    this.launchers = new Launchers(gunMounts(build, 'launcher'), freeAim);
  }

  /**
   * Where every turret points, whatever is on it: one for each placement of
   * the build that is a gun (`isGun`), in the same order. For drawing.
   */
  get aims(): number[] {
    const next: Record<GunId, number> = { cannon: 0, laser: 0, launcher: 0 };
    const aims: Record<GunId, readonly number[]> = { cannon: this.cannons.aims, laser: this.lasers.aims, launcher: this.launchers.aims };
    return this.order.map((gun) => aims[gun][next[gun]++]!);
  }

  update(dt: number, firing: boolean, chassis: Body, targets: readonly Target[], tapped = false): Fired {
    const next = tapped ? this.mostCharged() : null;
    const tappedOf = (kind: Cannons | Lasers | Launchers) => (next?.kind === kind ? next.gun : null);
    return {
      shells: this.cannons.update(dt, firing, chassis, targets, tappedOf(this.cannons)),
      beams: this.lasers.update(dt, firing, chassis, targets, tappedOf(this.lasers)),
      missiles: this.launchers.update(dt, firing, chassis, targets, tappedOf(this.launchers)),
    };
  }

  private mostCharged(): { kind: Cannons | Lasers | Launchers; gun: number } | null {
    const all = [this.cannons, this.lasers, this.launchers].flatMap((kind) => kind.aims.map((_, gun) => ({ kind, gun, charge: kind.charge(gun) })));
    return all.reduce<(typeof all)[number] | null>((best, one) => (best && best.charge >= one.charge ? best : one), null);
  }

  /** As when the vehicle is new (after a respawn). */
  reset(): void {
    this.cannons.reset();
    this.lasers.reset();
    this.launchers.reset();
  }
}
