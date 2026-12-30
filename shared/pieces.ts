/**
 * Weapons you build (Milestone 24). A laser cannon or a rocket launcher isn't
 * found whole: its pieces lie in hidden caches, one to a level, and with all
 * of them a player can build it in the garage.
 *
 * Every name a child reads is here (the weapons' own are in parts.ts), so
 * changing one is a one-word job. Never change an id: they are in the saves.
 */
import type { PartId } from './parts.ts';

export const PIECE_IDS = [
  'laser-1', 'laser-2', 'laser-3', 'laser-4',
  'launcher-1', 'launcher-2', 'launcher-3', 'launcher-4', 'launcher-5',
] as const;
export type PieceId = (typeof PIECE_IDS)[number];

export type WeaponId = Extract<PartId, 'laser' | 'launcher'>;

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
};

/** What each weapon is made of, in the order the levels give them. */
export const WEAPONS: Record<WeaponId, readonly PieceId[]> = {
  laser: ['laser-1', 'laser-2', 'laser-3', 'laser-4'],
  launcher: ['launcher-1', 'launcher-2', 'launcher-3', 'launcher-4', 'launcher-5'],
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
