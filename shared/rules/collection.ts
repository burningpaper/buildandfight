/**
 * The chest rules (spec §7), the most important rules in the game.
 * Every player has their own collection; opening a chest only ever touches
 * the opener's collection, and opening it again gives nothing more.
 */
import { cacheById, CACHES } from '../level/caches.ts';
import { CHESTS, chestById } from '../level/chests.ts';
import type { LevelId } from '../level/levels.ts';
import { levelData } from '../level/registry.ts';
import { BOSS_PRIZES, CHEST_PRIZES, STARTER_PARTS, type PrizeId } from '../parts.ts';
import { hasEveryPiece, isPieceId, isWeaponId, type PieceId, type WeaponId } from '../pieces.ts';
import { sanitiseFinished } from './levels.ts';

export interface Collection {
  /** What this player has found in chests, won from a boss, or built: parts, and the walking robot's body. Starter parts are always owned. */
  foundParts: PrizeId[];
  openedChests: string[];
  /** Weapon pieces found in caches. They stay here once the weapon is built: they say which caches are open. */
  foundPieces: PieceId[];
  /** Levels this player has finished: they decide which levels are open (rules/levels.ts). */
  finishedLevels: LevelId[];
}

export function emptyCollection(): Collection {
  return { foundParts: [], openedChests: [], foundPieces: [], finishedLevels: [] };
}

export function ownedParts(collection: Collection): Set<PrizeId> {
  return new Set<PrizeId>([...STARTER_PARTS, ...collection.foundParts]);
}

export function hasOpened(collection: Collection, chestId: string): boolean {
  return collection.openedChests.includes(chestId);
}

export type OpenResult =
  | { kind: 'found'; part: PrizeId; collection: Collection }
  | { kind: 'alreadyOpen'; collection: Collection }
  | { kind: 'noSuchChest'; collection: Collection };

/** Opens a chest for one player. Pure: returns a new collection. */
export function openChest(collection: Collection, chestId: string): OpenResult {
  const chest = chestById(chestId);
  if (!chest) return { kind: 'noSuchChest', collection };
  if (hasOpened(collection, chestId)) return { kind: 'alreadyOpen', collection };
  const foundParts = collection.foundParts.includes(chest.part)
    ? collection.foundParts
    : [...collection.foundParts, chest.part];
  return {
    kind: 'found',
    part: chest.part,
    collection: { ...collection, foundParts, openedChests: [...collection.openedChests, chestId] },
  };
}

/** What finishing this level wins this player: its boss's prize, the first time. Pure: returns a new collection. */
export function winPrize(collection: Collection, level: LevelId): { won: PrizeId | null; collection: Collection } {
  const prize = levelData(level).boss?.prize;
  if (!prize || collection.foundParts.includes(prize)) return { won: null, collection };
  return { won: prize, collection: { ...collection, foundParts: [...collection.foundParts, prize] } };
}

export type OpenCacheResult =
  | { kind: 'found'; piece: PieceId; collection: Collection }
  | { kind: 'alreadyOpen'; collection: Collection }
  | { kind: 'noSuchCache'; collection: Collection };

/** Opens a cache for one player. A piece counts once. */
export function openCache(collection: Collection, cacheId: string): OpenCacheResult {
  const cache = cacheById(cacheId);
  if (!cache) return { kind: 'noSuchCache', collection };
  if (collection.foundPieces.includes(cache.piece)) return { kind: 'alreadyOpen', collection };
  return { kind: 'found', piece: cache.piece, collection: { ...collection, foundPieces: [...collection.foundPieces, cache.piece] } };
}

/** The caches this player has opened, for the level they're about to drive. */
export function openedCaches(collection: Collection): string[] {
  return CACHES.filter((cache) => collection.foundPieces.includes(cache.piece)).map((cache) => cache.id);
}

export function canBuild(collection: Collection, weapon: WeaponId): boolean {
  return hasEveryPiece(collection.foundPieces, weapon) && !collection.foundParts.includes(weapon);
}

/** Makes a weapon from its pieces. With a piece missing, or a second time, nothing changes. */
export function buildWeapon(collection: Collection, weapon: WeaponId): { built: boolean; collection: Collection } {
  if (!canBuild(collection, weapon)) return { built: false, collection };
  return { built: true, collection: { ...collection, foundParts: [...collection.foundParts, weapon] } };
}

/** Cleans a collection read from disk or the network. Saves from before the caches have no pieces. */
export function sanitiseCollection(input: unknown): Collection {
  if (!input || typeof input !== 'object') return emptyCollection();
  const raw = input as { foundParts?: unknown; openedChests?: unknown; foundPieces?: unknown; finishedLevels?: unknown };
  const foundPieces = Array.isArray(raw.foundPieces) ? [...new Set(raw.foundPieces.filter(isPieceId))] : [];
  // A weapon counts only with every piece of it found.
  const canHave = (part: unknown): part is PrizeId => (isWeaponId(part) ? hasEveryPiece(foundPieces, part) : [...CHEST_PRIZES, ...BOSS_PRIZES].includes(part as PrizeId));
  const foundParts = Array.isArray(raw.foundParts)
    ? [...new Set(raw.foundParts.filter(canHave))]
    : [];
  const openedChests = Array.isArray(raw.openedChests)
    ? [...new Set(raw.openedChests.filter((c): c is string => typeof c === 'string' && CHESTS.some((k) => k.id === c)))]
    : [];
  return { foundParts, openedChests, foundPieces, finishedLevels: sanitiseFinished(raw.finishedLevels) };
}
