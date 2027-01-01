/**
 * What the Ammo page of the workbench says about each weapon. Worked out from
 * the player's save, with no page needed, so it can be tested.
 */
import { AMMO_PART_NAMES, CHARGE_NAMES, RELOADS, ammoPartsOf, type AmmoPartId } from '../../../shared/ammo.ts';
import { PARTS, type GunId } from '../../../shared/parts.ts';
import type { WeaponId } from '../../../shared/pieces.ts';
import { builtWeapons, canMakeCharge, isBuilt, whyNoReload } from '../../../shared/rules/ammo.ts';
import type { Collection } from '../../../shared/rules/collection.ts';
import { ammoGauge, type AmmoGauge } from './ammoGauge.ts';

export interface AmmoPartCount {
  id: AmmoPartId;
  name: string;
  count: number;
}

export interface BenchAmmo {
  id: WeaponId;
  name: string;
  gauge: AmmoGauge;
  reloadsLeft: number;
  parts: AmmoPartCount[];
  chargeName: string;
  charges: number;
  canMake: boolean;
  canReload: boolean;
  /** The button that gets the weapon going again, or null if there's nothing to do. */
  next: 'make' | 'reload' | null;
  /** What to do now, or why there's nothing to do. */
  advice: string;
  /** What to say when Make ammo, or Reload, can't be done and is tapped all the same. */
  whyNotMake: string;
  whyNotReload: string;
}

/** The parts there's one of. "Find snowballs", but "Find a red ruby". */
const ONE: ReadonlySet<AmmoPartId> = new Set(['laser-ammo-1', 'laser-ammo-2', 'pie-ammo-1', 'plunger-ammo-1', 'bubble-ammo-1', 'boombox-ammo-1']);
const WORN_OUT = "Worn out: fire the last of it and it's ruined. Then build a new one!";

const partInWords = (id: AmmoPartId): string => `${ONE.has(id) ? 'a ' : ''}${AMMO_PART_NAMES[id].toLowerCase()}`;

/** How one weapon is doing. Null if it isn't built. */
export function benchAmmo(collection: Collection, id: WeaponId): BenchAmmo | null {
  const ammo = collection.ammo[id];
  if (!ammo || !isBuilt(collection, id)) return null;
  const parts = ammoPartsOf(id).map((part) => ({ id: part, name: AMMO_PART_NAMES[part], count: collection.ammoParts[part] ?? 0 }));
  const missing = parts.filter(({ count }) => count === 0).map((part) => partInWords(part.id));
  const find = `Find ${missing.join(' and ')} in the blue boxes.`;
  const canMake = canMakeCharge(collection, id);
  const why = whyNoReload(collection, id);
  const whyNotReload = why === 'wornOut' ? WORN_OUT : why === 'full' ? "It's full!" : canMake ? 'Make the ammo first!' : find;
  const next = why === null ? 'reload' : canMake && why !== 'wornOut' ? 'make' : null;
  return {
    id,
    name: PARTS[id].name,
    gauge: ammoGauge(id, ammo),
    reloadsLeft: RELOADS - ammo.reloads,
    parts,
    chargeName: CHARGE_NAMES[id],
    charges: collection.charges[id] ?? 0,
    canMake,
    canReload: why === null,
    next,
    advice: why === null ? 'Ready to reload!' : why === 'full' && canMake ? "It's full! Make some ammo for later." : whyNotReload,
    whyNotMake: missing.length > 0 ? find : 'You have plenty!',
    whyNotReload,
  };
}

/** "3 reloads left". */
export const reloadsLeft = ({ reloadsLeft: left }: BenchAmmo): string => (left === 0 ? 'No reloads left' : `${left} ${left === 1 ? 'reload' : 'reloads'} left`);

/** Every weapon with a gauge: those on the vehicle first, as they're the ones being fired. */
export function weaponsToLoad(collection: Collection, aboard: readonly GunId[]): WeaponId[] {
  const built = builtWeapons(collection);
  return [...built.filter((id) => aboard.includes(id)), ...built.filter((id) => !aboard.includes(id))];
}

/** The weapon the page opens on: one that needs something, and the emptiest of those. */
export function weaponToLoad(collection: Collection, aboard: readonly GunId[]): WeaponId | null {
  const weapons = weaponsToLoad(collection, aboard);
  const left = (id: WeaponId) => collection.ammo[id]?.left ?? 1;
  return (
    weapons.find((id) => aboard.includes(id) && left(id) === 0) ??
    emptiest(weapons.filter((id) => whyNoReload(collection, id) === null), left) ??
    emptiest(weapons.filter((id) => canMakeCharge(collection, id)), left) ??
    weapons[0] ??
    null
  );
}

/** The first of them wins a tie. */
const emptiest = (weapons: WeaponId[], left: (id: WeaponId) => number): WeaponId | undefined => [...weapons].sort((a, b) => left(a) - left(b))[0];

/** What there is to do here, for the garage's Workbench button and the page's own tab. */
export function ammoJobs(collection: Collection): { reload: WeaponId[]; make: WeaponId[] } {
  const built = builtWeapons(collection);
  return { reload: built.filter((id) => whyNoReload(collection, id) === null), make: built.filter((id) => canMakeCharge(collection, id)) };
}
