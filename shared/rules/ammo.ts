/**
 * The ammunition rules (Milestone 33), as pure functions over what a player
 * has: finding parts, making a charge, reloading, using it up, and the end of
 * a weapon. The server and the page both go through these.
 */
import { RELOADS, ammoPartsOf, freshAmmo, isAmmoPartId, type AmmoPartId, type WeaponAmmo } from '../ammo.ts';
import type { PrizeId } from '../parts.ts';
import { WEAPON_IDS, weaponOf, type PieceId, type WeaponId } from '../pieces.ts';

/** The part of a player's collection that is about ammunition. */
export interface Arsenal {
  /** Ammunition parts found and not used yet. */
  ammoParts: Partial<Record<AmmoPartId, number>>;
  /** Charges made and not loaded yet. */
  charges: Partial<Record<WeaponId, number>>;
  /** Every weapon that has ever been built, and how it's doing. It stays after the weapon is ruined, to count how many there have been. */
  ammo: Partial<Record<WeaponId, WeaponAmmo>>;
}

/** What the rules below need to know besides. */
interface Owner extends Arsenal {
  foundParts: PrizeId[];
  foundPieces: PieceId[];
}

/** More than anybody could use, so a save can't grow for ever. */
const MOST = 99;
/** Steps too small to see are dropped, so what a page says and what is saved are the same number. */
const tidy = (left: number): number => Math.round(Math.max(0, left) * 10_000) / 10_000;

export const emptyArsenal = (): Arsenal => ({ ammoParts: {}, charges: {}, ammo: {} });

export const builtWeapons = ({ foundParts }: Pick<Owner, 'foundParts'>): WeaponId[] => WEAPON_IDS.filter((weapon) => foundParts.includes(weapon));

export const isBuilt = ({ foundParts }: Pick<Owner, 'foundParts'>, weapon: WeaponId): boolean => foundParts.includes(weapon);

/** They've had a weapon ruined and haven't built it again. */
export const hasLostOne = (owner: Pick<Owner, 'foundParts' | 'ammo'>): boolean => WEAPON_IDS.some((weapon) => owner.ammo[weapon] && !isBuilt(owner, weapon));

const partCount = ({ ammoParts }: Arsenal, part: AmmoPartId): number => ammoParts[part] ?? 0;
const chargeCount = ({ charges }: Arsenal, weapon: WeaponId): number => charges[weapon] ?? 0;

/** How often a part is for a weapon that's on the vehicle, when there is one. */
const ABOARD_SHARE = 0.6;

/**
 * The ammunition part a cache holds for this player: only ever for a weapon
 * they have built, and null if there's none. More often than not it's for one
 * that's aboard, and always the part they have fewer of, so parts make pairs.
 */
export function ammoPartToFind(owner: Owner, random: () => number, aboard: readonly WeaponId[] = []): AmmoPartId | null {
  const built = builtWeapons(owner);
  if (built.length === 0) return null;
  const useful = aboard.filter((weapon) => built.includes(weapon));
  const from = useful.length > 0 && random() < ABOARD_SHARE ? useful : built;
  const [first, second] = ammoPartsOf(from[Math.floor(random() * from.length)]!);
  const more = partCount(owner, first) - partCount(owner, second);
  if (more !== 0) return more < 0 ? first : second;
  return random() < 0.5 ? first : second;
}

export function addAmmoPart<O extends Owner>(owner: O, part: AmmoPartId): O {
  return { ...owner, ammoParts: { ...owner.ammoParts, [part]: Math.min(MOST, partCount(owner, part) + 1) } };
}

export const canMakeCharge = (owner: Owner, weapon: WeaponId): boolean => ammoPartsOf(weapon).every((part) => partCount(owner, part) > 0) && chargeCount(owner, weapon) < MOST;

/** Two parts into one charge. With one missing, nothing changes. */
export function makeCharge<O extends Owner>(owner: O, weapon: WeaponId): { done: boolean; owner: O } {
  if (!canMakeCharge(owner, weapon)) return { done: false, owner };
  const ammoParts = { ...owner.ammoParts };
  for (const part of ammoPartsOf(weapon)) ammoParts[part] = partCount(owner, part) - 1;
  return { done: true, owner: { ...owner, ammoParts, charges: { ...owner.charges, [weapon]: chargeCount(owner, weapon) + 1 } } };
}

/** Why a weapon can't be reloaded, or null if it can. */
export function whyNoReload(owner: Owner, weapon: WeaponId): 'notBuilt' | 'noCharge' | 'full' | 'wornOut' | null {
  const ammo = owner.ammo[weapon];
  if (!isBuilt(owner, weapon) || !ammo) return 'notBuilt';
  if (ammo.reloads >= RELOADS) return 'wornOut';
  if (ammo.left >= 1) return 'full';
  return chargeCount(owner, weapon) > 0 ? null : 'noCharge';
}

/**
 * Loads a charge on top of what's left. `reloads` is how many it had when it
 * was asked for, so the same tap arriving twice loads one.
 */
export function reloadWeapon<O extends Owner>(owner: O, weapon: WeaponId, reloads: number): { done: boolean; owner: O } {
  const ammo = owner.ammo[weapon];
  if (!ammo || ammo.reloads !== reloads || whyNoReload(owner, weapon) !== null) return { done: false, owner };
  const loaded: WeaponAmmo = { ...ammo, reloads: ammo.reloads + 1, left: tidy(ammo.left + 1) };
  return { done: true, owner: { ...owner, charges: { ...owner.charges, [weapon]: chargeCount(owner, weapon) - 1 }, ammo: { ...owner.ammo, [weapon]: loaded } } };
}

/** What a page says is left in a weapon. */
export interface AmmoLeft extends WeaponAmmo {
  weapon: WeaponId;
}

/**
 * Some has been fired. It only ever goes down, and only for the same charge
 * of the same weapon, so this can arrive late, twice or out of order. When
 * the last reload runs out, the weapon is ruined.
 */
export function useAmmo<O extends Owner>(owner: O, { weapon, made, reloads, left }: AmmoLeft): { ruined: boolean; owner: O } {
  const ammo = owner.ammo[weapon];
  if (!ammo || !isBuilt(owner, weapon) || ammo.made !== made || ammo.reloads !== reloads || tidy(left) >= ammo.left) return { ruined: false, owner };
  const used = { ...owner, ammo: { ...owner.ammo, [weapon]: { ...ammo, left: tidy(left) } } };
  return used.ammo[weapon]!.left === 0 && reloads >= RELOADS ? { ruined: true, owner: ruin(used, weapon) } : { ruined: false, owner: used };
}

/** Unbuilt, with every piece to be found again. Spare parts and charges are kept for the next one. */
function ruin<O extends Owner>(owner: O, weapon: WeaponId): O {
  return { ...owner, foundParts: owner.foundParts.filter((part) => part !== weapon), foundPieces: owner.foundPieces.filter((piece) => weaponOf(piece) !== weapon) };
}

/** A weapon has just been built: it comes loaded. */
export function loadNew<O extends Owner>(owner: O, weapon: WeaponId): O {
  return { ...owner, ammo: { ...owner.ammo, [weapon]: freshAmmo(owner.ammo[weapon]?.made) } };
}

/** The lower of what two copies say is left, where both mean the same charge. Everything else is as in `theirs`. */
export function lowerAmmo(theirs: Arsenal['ammo'], mine: Arsenal['ammo']): Arsenal['ammo'] {
  const all = { ...theirs };
  for (const weapon of WEAPON_IDS) {
    const [a, b] = [theirs[weapon], mine[weapon]];
    if (a && b && a.made === b.made && a.reloads === b.reloads && b.left < a.left) all[weapon] = b;
  }
  return all;
}

/** Cleans what's read from a save. A weapon built before there was ammunition is full, with every reload to go. */
export function sanitiseArsenal(raw: { ammoParts?: unknown; charges?: unknown; ammo?: unknown }, foundParts: PrizeId[]): Arsenal {
  const arsenal = emptyArsenal();
  for (const [part, n] of entries(raw.ammoParts)) if (isAmmoPartId(part) && isCount(n, MOST)) arsenal.ammoParts[part] = n;
  const charges = new Map(entries(raw.charges));
  const ammo = new Map(entries(raw.ammo));
  for (const weapon of WEAPON_IDS) {
    const n = charges.get(weapon);
    if (isCount(n, MOST)) arsenal.charges[weapon] = n;
    const was = readAmmo(ammo.get(weapon));
    if (was) arsenal.ammo[weapon] = was;
    else if (foundParts.includes(weapon)) arsenal.ammo[weapon] = freshAmmo();
  }
  return arsenal;
}

const entries = (raw: unknown): [string, unknown][] => (raw && typeof raw === 'object' && !Array.isArray(raw) ? Object.entries(raw) : []);
const isCount = (n: unknown, most: number): n is number => Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= most;

/** A weapon's ammunition, from a save or a message, or null if it makes no sense. */
export function readAmmo(raw: unknown): WeaponAmmo | null {
  if (!raw || typeof raw !== 'object') return null;
  const { made, reloads, left } = raw as Record<string, unknown>;
  if (!isCount(made, Number.MAX_SAFE_INTEGER) || made < 1 || !isCount(reloads, RELOADS)) return null;
  return typeof left === 'number' && left >= 0 && left <= 2 ? { made, reloads, left: tidy(left) } : null;
}

