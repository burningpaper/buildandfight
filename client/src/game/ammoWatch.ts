/**
 * Ammunition on a drive (Stage 148): the gauges over the Fire button, a word
 * when a weapon is low, empty or ruined, and telling the save what was fired.
 * The simulation does the counting (shared/sim/tanks.ts).
 */
import { isLastCharge } from '../../../shared/ammo.ts';
import type { Build } from '../../../shared/build.ts';
import { PARTS } from '../../../shared/parts.ts';
import { isWeaponId, type WeaponId } from '../../../shared/pieces.ts';
import type { Arsenal } from '../../../shared/rules/ammo.ts';
import { weaponKinds } from '../../../shared/rules/build.ts';
import { Tanks } from '../../../shared/sim/tanks.ts';
import { LOW } from '../ui/ammoGauge.ts';
import { FireGauges } from '../ui/fireGauges.ts';

/** How the drive screen talks to the save about ammunition (a ProfileClient fits). */
export interface AmmoLink {
  /** What's left in each weapon as the drive starts. */
  ammo: Arsenal['ammo'];
  /** They have had a weapon ruined and not built it again. */
  hasLostOne: boolean;
  /** This many charges are left in a weapon now. */
  onFired(weapon: WeaponId, left: number): void;
}

/** What a gun on the vehicle is fit for. */
export type GunState = 'ready' | 'empty' | 'ruined';

/** Both words matter more than "Checkpoint!", so they stay up longer. */
const SAY_SECONDS = 3.5;

export class AmmoWatch {
  readonly tanks: Tanks;
  readonly gauges: FireGauges;
  private readonly weapons: WeaponId[];
  private readonly shown = new Map<WeaponId, number>();
  private readonly warned = new Set<WeaponId>();

  constructor(
    build: Build,
    private readonly link: AmmoLink,
    private readonly say: (text: string, seconds: number) => void,
  ) {
    this.weapons = weaponKinds(build).filter(isWeaponId).filter((weapon) => link.ammo[weapon]);
    this.tanks = new Tanks(link.ammo, link.hasLostOne);
    this.gauges = new FireGauges(this.weapons.map((weapon) => ({ weapon, lastCharge: this.onLastCharge(weapon) })));
    for (const weapon of this.weapons) this.show(weapon, this.tanks.leftIn(weapon)!);
  }

  /** Call every frame: it only does anything for a weapon that has been fired. */
  update(): void {
    for (const weapon of this.weapons) {
      const left = this.tanks.leftIn(weapon)!;
      if (left === this.shown.get(weapon)) continue;
      this.show(weapon, left);
      this.link.onFired(weapon, left);
      if (left > 0 && left <= LOW) this.warn(weapon);
    }
  }

  /** It has just fired the last it had. */
  ranOut(weapon: WeaponId): void {
    const { name } = PARTS[weapon];
    if (this.isRuined(weapon)) this.say(`Weapon Ruined! Find the ${name.toLowerCase()}'s pieces again.`, SAY_SECONDS);
    else this.say(`${name} empty! Reload it at the workbench.`, SAY_SECONDS);
  }

  isRuined(weapon: WeaponId): boolean {
    return this.tanks.isEmpty(weapon) && this.onLastCharge(weapon);
  }

  /** What each gun on the vehicle is fit for, in the order given. */
  states(order: readonly Parameters<Tanks['isEmpty']>[0][]): GunState[] {
    return order.map((gun) => (!this.tanks.isEmpty(gun) ? 'ready' : isWeaponId(gun) && this.isRuined(gun) ? 'ruined' : 'empty'));
  }

  private onLastCharge(weapon: WeaponId): boolean {
    return isLastCharge(this.link.ammo[weapon]!);
  }

  private show(weapon: WeaponId, left: number): void {
    this.shown.set(weapon, left);
    this.gauges.show(weapon, { ...this.link.ammo[weapon]!, left });
  }

  private warn(weapon: WeaponId): void {
    if (this.warned.has(weapon)) return;
    this.warned.add(weapon);
    const name = PARTS[weapon].name;
    this.say(this.onLastCharge(weapon) ? `${name}: nearly worn out!` : `${name}: nearly empty!`, 2);
  }
}
