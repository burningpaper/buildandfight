/**
 * Weapons you build (Milestones 24 and 31). Every weapon but the cannon comes
 * in pieces. They turn up in the purple chests, and with all of a weapon's
 * pieces a player can build it in the garage.
 *
 * Every name a child reads is here (the weapons' own are in parts.ts), so
 * changing one is a one-word job. Never change an id: they are in the saves.
 */
import type { GunId } from './parts.ts';

export const PIECE_IDS = [
  'laser-1', 'laser-2', 'laser-3', 'laser-4',
  'launcher-1', 'launcher-2', 'launcher-3', 'launcher-4', 'launcher-5',
  'banana-1', 'banana-2', 'banana-3', 'banana-4',
  'pie-1', 'pie-2', 'pie-3', 'pie-4',
  'snowman-1', 'snowman-2', 'snowman-3', 'snowman-4',
  'plunger-1', 'plunger-2', 'plunger-3', 'plunger-4',
  'bubble-1', 'bubble-2', 'bubble-3', 'bubble-4',
  'punch-1', 'punch-2', 'punch-3', 'punch-4',
  'slime-1', 'slime-2', 'slime-3', 'slime-4',
  'boombox-1', 'boombox-2', 'boombox-3', 'boombox-4',
  'quack-1', 'quack-2', 'quack-3', 'quack-4',
  'popcorn-1', 'popcorn-2', 'popcorn-3', 'popcorn-4',
] as const;
export type PieceId = (typeof PIECE_IDS)[number];

export type WeaponId = Exclude<GunId, 'cannon'>;

export const PIECE_NAMES: Record<PieceId, string> = {
  'laser-1': 'Battery',
  'laser-2': 'Mirror',
  'laser-3': 'Lens',
  'laser-4': 'Barrel',
  'launcher-1': 'Tube',
  'launcher-2': 'Fins',
  'launcher-3': 'Fuel tank',
  'launcher-4': 'Fuse',
  'launcher-5': 'Aimer',
  'banana-1': 'Fork',
  'banana-2': 'Elastic',
  'banana-3': 'Banana bunch',
  'banana-4': 'Base',
  'pie-1': 'Spring arm',
  'pie-2': 'Pie tin',
  'pie-3': 'Cream',
  'pie-4': 'Cherry',
  'snowman-1': 'Snow tank',
  'snowman-2': 'Fan',
  'snowman-3': 'Top hat',
  'snowman-4': 'Carrot',
  'plunger-1': 'Rubber cup',
  'plunger-2': 'Tube',
  'plunger-3': 'Rope',
  'plunger-4': 'Wheel',
  'bubble-1': 'Soap tank',
  'bubble-2': 'Horn',
  'bubble-3': 'Bubble wand',
  'bubble-4': 'Pump',
  'punch-1': 'Glove',
  'punch-2': 'Big spring',
  'punch-3': 'Punch box',
  'punch-4': 'Trigger',
  'slime-1': 'Flask',
  'slime-2': 'Goo',
  'slime-3': 'Nozzle',
  'slime-4': 'Cork',
  'boombox-1': 'Left speaker',
  'boombox-2': 'Right speaker',
  'boombox-3': 'Handle',
  'boombox-4': 'Mixtape',
  'quack-1': 'Rubber duck',
  'quack-2': 'Fuse',
  'quack-3': 'Duck pond',
  'quack-4': 'Ramp',
  'popcorn-1': 'Corn',
  'popcorn-2': 'Popping pot',
  'popcorn-3': 'Striped tub',
  'popcorn-4': 'Chute',
};

/** What each weapon is made of. */
export const WEAPONS: Record<WeaponId, readonly PieceId[]> = {
  laser: ['laser-1', 'laser-2', 'laser-3', 'laser-4'],
  launcher: ['launcher-1', 'launcher-2', 'launcher-3', 'launcher-4', 'launcher-5'],
  banana: ['banana-1', 'banana-2', 'banana-3', 'banana-4'],
  pie: ['pie-1', 'pie-2', 'pie-3', 'pie-4'],
  snowman: ['snowman-1', 'snowman-2', 'snowman-3', 'snowman-4'],
  plunger: ['plunger-1', 'plunger-2', 'plunger-3', 'plunger-4'],
  bubble: ['bubble-1', 'bubble-2', 'bubble-3', 'bubble-4'],
  punch: ['punch-1', 'punch-2', 'punch-3', 'punch-4'],
  slime: ['slime-1', 'slime-2', 'slime-3', 'slime-4'],
  boombox: ['boombox-1', 'boombox-2', 'boombox-3', 'boombox-4'],
  quack: ['quack-1', 'quack-2', 'quack-3', 'quack-4'],
  popcorn: ['popcorn-1', 'popcorn-2', 'popcorn-3', 'popcorn-4'],
};

export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

export function isPieceId(value: unknown): value is PieceId {
  return typeof value === 'string' && (PIECE_IDS as readonly string[]).includes(value);
}

export function isWeaponId(value: unknown): value is WeaponId {
  return typeof value === 'string' && (WEAPON_IDS as readonly string[]).includes(value);
}

/** The weapon a piece belongs to. */
export function weaponOf(piece: PieceId): WeaponId {
  return WEAPON_IDS.find((weapon) => WEAPONS[weapon].includes(piece))!;
}

export function hasEveryPiece(found: readonly PieceId[], weapon: WeaponId): boolean {
  return WEAPONS[weapon].every((piece) => found.includes(piece));
}
