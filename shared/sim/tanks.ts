/**
 * The ammunition in the weapons aboard (Stage 148). Two of the same weapon
 * share one tank, so they empty it twice as fast. A quick tap is less than a
 * full shot, and uses less. The cannon never runs out, and neither does
 * anything in a run that isn't told what's in it.
 */
import { CHARGE_SHOTS } from '../ammo.ts';
import type { GunId } from '../parts.ts';
import type { WeaponId } from '../pieces.ts';
import type { Arsenal } from '../rules/ammo.ts';

/** Less than this is nothing: saves are kept to four places (rules/ammo.ts), and a crumb would be rounded away there. */
const LEAST_LEFT = 5e-5;

export class Tanks {
  private readonly left = new Map<WeaponId, number>();

  constructor(
    ammo?: Arsenal['ammo'],
    /** They have a weapon that was ruined, so with no gun at all they still get the pop-gun. */
    readonly hasLostOne = false,
  ) {
    for (const [weapon, { left }] of Object.entries(ammo ?? {})) this.left.set(weapon as WeaponId, left);
  }

  isEmpty(gun: GunId): boolean {
    return gun !== 'cannon' && this.left.get(gun) === 0;
  }

  /** Charges left, or null for what never runs out. */
  leftIn(gun: GunId): number | null {
    return gun === 'cannon' ? null : (this.left.get(gun) ?? null);
  }

  /** Takes this many full shots out. True if that was the last of it. */
  use(gun: GunId, shots: number): boolean {
    const before = this.leftIn(gun);
    if (gun === 'cannon' || before === null || before === 0 || shots <= 0) return false;
    const after = before - shots / CHARGE_SHOTS[gun];
    this.left.set(gun, after < LEAST_LEFT ? 0 : after);
    return after < LEAST_LEFT;
  }
}
