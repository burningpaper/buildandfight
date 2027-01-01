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
import type { Down } from './down.ts';
import { Lasers } from './laser.ts';
import { Launchers, type Missile } from './launcher.ts';
import { SILLY_IDS, type SillyShot } from './silly/index.ts';
import { SillyGuns } from './silly/guns.ts';
import { gunMounts, type Muzzle, type Target } from './turrets.ts';

export interface Fired {
  shells: Shell[];
  /** The laser cannons that fired: the beams are worked out where they land. */
  beams: Muzzle[];
  missiles: Missile[];
  sillies: SillyShot[];
}

type Kind = Cannons | Lasers | Launchers | SillyGuns;

export class Guns {
  readonly cannons: Cannons;
  readonly lasers: Lasers;
  readonly launchers: Launchers;
  /** One for each kind of silly weapon fitted. */
  readonly sillies: readonly SillyGuns[];
  /** Every gun fitted, in the order the parts are drawn (placements.ts). */
  private readonly order: GunId[];
  private readonly kinds: ReadonlyMap<GunId, Kind>;

  constructor(build: Build, freeAim: boolean, shellGravity: number, gravityShare = 1, down?: Down) {
    this.cannons = new Cannons(gunMounts(build, 'cannon', down), freeAim, shellGravity);
    this.order = partPlacements(build).map((p) => p.part).filter(isGun);
    this.lasers = new Lasers(gunMounts(build, 'laser', down), freeAim, this.order.length);
    this.launchers = new Launchers(gunMounts(build, 'launcher', down), freeAim);
    this.sillies = SILLY_IDS.filter((id) => this.order.includes(id)).map((id) => new SillyGuns(id, gunMounts(build, id, down), freeAim, gravityShare, this.order.length));
    this.kinds = new Map<GunId, Kind>([['cannon', this.cannons], ['laser', this.lasers], ['launcher', this.launchers], ...this.sillies.map((guns) => [guns.kind, guns] as const)]);
  }

  /**
   * Where every turret points, whatever is on it: one for each placement of
   * the build that is a gun (`isGun`), in the same order. For drawing.
   */
  get aims(): number[] {
    const next = new Map<GunId, number>();
    return this.order.map((gun) => {
      const i = next.get(gun) ?? 0;
      next.set(gun, i + 1);
      return this.kinds.get(gun)!.aims[i]!;
    });
  }

  update(dt: number, firing: boolean, chassis: Body, targets: readonly Target[], tapped = false): Fired {
    const next = tapped ? this.mostCharged() : null;
    const tappedOf = (kind: Kind) => (next?.kind === kind ? next.gun : null);
    return {
      shells: this.cannons.update(dt, firing, chassis, targets, tappedOf(this.cannons)),
      beams: this.lasers.update(dt, firing, chassis, targets, tappedOf(this.lasers)),
      missiles: this.launchers.update(dt, firing, chassis, targets, tappedOf(this.launchers)),
      sillies: this.sillies.flatMap((guns) => guns.update(dt, firing, chassis, targets, tappedOf(guns))),
    };
  }

  private mostCharged(): { kind: Kind; gun: number } | null {
    const all = [...this.kinds.values()].flatMap((kind) => kind.aims.map((_, gun) => ({ kind, gun, charge: kind.charge(gun) })));
    return all.reduce<(typeof all)[number] | null>((best, one) => (best && best.charge >= one.charge ? best : one), null);
  }

  /** Every gun is ready this much sooner, seconds. */
  recharge(seconds: number): void {
    for (const kind of this.kinds.values()) kind.recharge(seconds);
  }

  /** As when the vehicle is new (after a respawn). */
  reset(): void {
    for (const kind of this.kinds.values()) kind.reset();
  }
}
