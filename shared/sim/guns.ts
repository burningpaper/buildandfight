/**
 * Every gun on a vehicle. Holding Fire fires them all, each in its own time.
 * A tap fires one of them at once: whichever has recharged the most, so two
 * guns take turns. Each kind picks its own targets.
 *
 * All but the cannon run out (tanks.ts). An empty one doesn't fire, and a tap
 * goes to one that can. With nothing left that can, the pop-gun comes up.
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
import { CORK_POWER, popGunMount } from './popGun.ts';
import { Tanks } from './tanks.ts';
import { gunMounts, type Muzzle, type Target } from './turrets.ts';

export interface Fired {
  shells: Shell[];
  /** The laser cannons that fired: the beams are worked out where they land. */
  beams: Muzzle[];
  missiles: Missile[];
  sillies: SillyShot[];
  /** Weapons that have just fired the last they had. */
  ranOut: GunId[];
}

const NOTHING: Fired = { shells: [], beams: [], missiles: [], sillies: [], ranOut: [] };

const asCork = (shell: Shell): Shell => ({ ...shell, power: (shell.power ?? 1) * CORK_POWER });

type Kind = Cannons | Lasers | Launchers | SillyGuns;

export class Guns {
  readonly cannons: Cannons;
  readonly lasers: Lasers;
  readonly launchers: Launchers;
  /** One for each kind of silly weapon fitted. */
  readonly sillies: readonly SillyGuns[];
  /** Every gun fitted, in the order the parts are drawn (placements.ts). */
  readonly order: GunId[];
  private readonly kinds: ReadonlyMap<GunId, Kind>;
  private readonly popGun: Cannons;

  constructor(build: Build, freeAim: boolean, shellGravity: number, gravityShare = 1, down?: Down, readonly tanks = new Tanks()) {
    this.cannons = new Cannons(gunMounts(build, 'cannon', down), freeAim, shellGravity);
    this.order = partPlacements(build).map((p) => p.part).filter(isGun);
    this.lasers = new Lasers(gunMounts(build, 'laser', down), freeAim, this.order.length);
    this.launchers = new Launchers(gunMounts(build, 'launcher', down), freeAim);
    this.sillies = SILLY_IDS.filter((id) => this.order.includes(id)).map((id) => new SillyGuns(id, gunMounts(build, id, down), freeAim, gravityShare, this.order.length));
    this.kinds = new Map<GunId, Kind>([['cannon', this.cannons], ['laser', this.lasers], ['launcher', this.launchers], ...this.sillies.map((guns) => [guns.kind, guns] as const)]);
    this.popGun = new Cannons([popGunMount(build, down)], freeAim, shellGravity);
  }

  /** Where the pop-gun points, or null while there's no need of it. */
  get popGunAim(): number | null {
    const needed = this.order.length > 0 ? this.order.every((gun) => this.tanks.isEmpty(gun)) : this.tanks.hasLostOne;
    return needed ? this.popGun.aims[0]! : null;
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
    if (this.popGunAim !== null) return { ...NOTHING, shells: this.popGun.update(dt, firing, chassis, targets, tapped ? 0 : null).map(asCork) };
    const next = tapped ? this.mostCharged() : null;
    const trigger = (gun: GunId) => [dt, firing && !this.tanks.isEmpty(gun), chassis, targets, next?.gun === gun ? next.i : null] as const;
    const fired = {
      shells: this.cannons.update(...trigger('cannon')),
      beams: this.lasers.update(...trigger('laser')),
      missiles: this.launchers.update(...trigger('launcher')),
      sillies: this.sillies.flatMap((guns) => guns.update(...trigger(guns.kind))),
    };
    return { ...fired, ranOut: [...this.kinds].filter(([gun, { spent }]) => this.tanks.use(gun, spent)).map(([gun]) => gun) };
  }

  private mostCharged(): { gun: GunId; i: number } | null {
    const loaded = [...this.kinds].filter(([gun]) => !this.tanks.isEmpty(gun));
    const all = loaded.flatMap(([gun, kind]) => kind.aims.map((_, i) => ({ gun, i, charge: kind.charge(i) })));
    return all.reduce<(typeof all)[number] | null>((best, one) => (best && best.charge >= one.charge ? best : one), null);
  }

  /** Every gun is ready this much sooner, seconds. */
  recharge(seconds: number): void {
    for (const kind of this.kinds.values()) kind.recharge(seconds);
  }

  /** As when the vehicle is new (after a respawn). */
  reset(): void {
    this.popGun.reset();
    for (const kind of this.kinds.values()) kind.reset();
  }
}
