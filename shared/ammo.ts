/**
 * Ammunition (Milestone 33). Every weapon you build runs out. Two parts make
 * one charge, and a charge loaded at the workbench fills the weapon again.
 * After five reloads it's worn out, and the last shot ruins it. The cannon
 * never runs out.
 *
 * Every name a child reads is here, so changing one is a one-word job. Never
 * change an id: they are in the saves. No name is also a weapon piece's
 * (pieces.ts): a child would think they had found the wrong thing.
 */
import { WEAPON_IDS, isWeaponId, type WeaponId } from './pieces.ts';

export type AmmoPartId = `${WeaponId}-ammo-${1 | 2}`;

/** How many times a weapon can be reloaded. With what it's built with, that's one charge more. */
export const RELOADS = 5;

/** What one charge is made of. */
export const ammoPartsOf = (weapon: WeaponId): readonly [AmmoPartId, AmmoPartId] => [`${weapon}-ammo-1`, `${weapon}-ammo-2`];

export const AMMO_PART_IDS: readonly AmmoPartId[] = WEAPON_IDS.flatMap(ammoPartsOf);

export const AMMO_PART_NAMES: Record<AmmoPartId, string> = {
  'laser-ammo-1': 'Red ruby',
  'laser-ammo-2': 'Jar of sparks',
  'launcher-ammo-1': 'Rocket fuel',
  'launcher-ammo-2': 'Fireworks',
  'banana-ammo-1': 'Ripe bananas',
  'banana-ammo-2': 'Bouncy string',
  'pie-ammo-1': 'Pie crust',
  'pie-ammo-2': 'Custard',
  'snowman-ammo-1': 'Snowballs',
  'snowman-ammo-2': 'Coal buttons',
  'plunger-ammo-1': 'Wooden stick',
  'plunger-ammo-2': 'Sticky glue',
  'bubble-ammo-1': 'Bar of soap',
  'bubble-ammo-2': 'Rainbow water',
  'punch-ammo-1': 'Boxing tape',
  'punch-ammo-2': 'Bounce powder',
  'slime-ammo-1': 'Water',
  'slime-ammo-2': 'Green crystals',
  'boombox-ammo-1': 'Disco ball',
  'boombox-ammo-2': 'Drumsticks',
  'quack-ammo-1': 'Duck eggs',
  'quack-ammo-2': 'Fizzy powder',
  'popcorn-ammo-1': 'Corn cobs',
  'popcorn-ammo-2': 'Butter',
};

/** What a charge is called once it's made. */
export const CHARGE_NAMES: Record<WeaponId, string> = {
  laser: 'Laser juice',
  launcher: 'Rockets',
  banana: 'Boomerang bananas',
  pie: 'Custard pies',
  snowman: 'Snow mix',
  plunger: 'Plungers',
  bubble: 'Bubble mix',
  punch: 'Punch power',
  slime: 'Slime',
  boombox: 'Party music',
  quack: 'Quackers',
  popcorn: 'Popcorn',
};

/**
 * How many full shots are in one charge: about half a level's worth. A quick
 * tap is less than a full shot, and uses less.
 *
 * In the fights the players' games wrote down up to 2027-01-01, a level took
 * about four and a half minutes, with Fire held for about 160 seconds of it,
 * and nearly everyone had two of the same weapon. So each is what two of them
 * (or one, where only one fits) fire in 80 seconds. One alone lasts longer.
 */
export const CHARGE_SHOTS: Record<WeaponId, number> = {
  laser: 90,
  launcher: 55,
  banana: 115,
  pie: 105,
  snowman: 100,
  plunger: 105,
  bubble: 105,
  punch: 60,
  slime: 60,
  boombox: 90,
  quack: 50,
  popcorn: 145,
};

/** How one built weapon is doing. */
export interface WeaponAmmo {
  /** How many times it has been built: news about one that was ruined can't touch the next. */
  made: number;
  /** How many times this one has been reloaded, up to RELOADS. */
  reloads: number;
  /** Charges left in it: 1 is full. Loading one on top of what's left goes over 1, so nothing is wasted. */
  left: number;
}

/** A weapon just built comes loaded. */
export const freshAmmo = (madeBefore = 0): WeaponAmmo => ({ made: madeBefore + 1, reloads: 0, left: 1 });

/** Once what's in it has gone, it's ruined. */
export const isLastCharge = ({ reloads }: WeaponAmmo): boolean => reloads >= RELOADS;

/** Whole shots left, for showing. Never 0 while there is anything left. */
export const shotsLeft = (weapon: WeaponId, { left }: WeaponAmmo): number => (left > 0 ? Math.max(1, Math.ceil(left * CHARGE_SHOTS[weapon] - 1e-6)) : 0);

export function isAmmoPartId(value: unknown): value is AmmoPartId {
  return typeof value === 'string' && (AMMO_PART_IDS as readonly string[]).includes(value);
}

/** The weapon an ammunition part is for. */
export function weaponOfAmmo(part: AmmoPartId): WeaponId {
  const weapon = part.slice(0, part.indexOf('-'));
  if (!isWeaponId(weapon)) throw new Error(`${part} is for no weapon`);
  return weapon;
}
