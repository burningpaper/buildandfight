/**
 * The chest rules (spec §7), the most important rules in the game.
 * Every player has their own collection; opening a chest only ever touches
 * the opener's collection, and opening it again gives nothing more.
 */
import { CHESTS, chestById } from '../level/chests.ts';
import type { LevelId } from '../level/levels.ts';
import { CHEST_PARTS, STARTER_PARTS, isPartId, type PartId } from '../parts.ts';
import { sanitiseFinished } from './levels.ts';

export interface Collection {
  /** Chest parts this player has found. Starter parts are always owned. */
  foundParts: PartId[];
  openedChests: string[];
  /** Levels this player has finished: they decide which levels are open (rules/levels.ts). */
  finishedLevels: LevelId[];
}

export function emptyCollection(): Collection {
  return { foundParts: [], openedChests: [], finishedLevels: [] };
}

export function ownedParts(collection: Collection): Set<PartId> {
  return new Set<PartId>([...STARTER_PARTS, ...collection.foundParts]);
}

export function hasOpened(collection: Collection, chestId: string): boolean {
  return collection.openedChests.includes(chestId);
}

export type OpenResult =
  | { kind: 'found'; part: PartId; collection: Collection }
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

/** Cleans a collection read from disk or the network. */
export function sanitiseCollection(input: unknown): Collection {
  if (!input || typeof input !== 'object') return emptyCollection();
  const raw = input as { foundParts?: unknown; openedChests?: unknown; finishedLevels?: unknown };
  const foundParts = Array.isArray(raw.foundParts)
    ? [...new Set(raw.foundParts.filter((p): p is PartId => isPartId(p) && CHEST_PARTS.includes(p)))]
    : [];
  const openedChests = Array.isArray(raw.openedChests)
    ? [...new Set(raw.openedChests.filter((c): c is string => typeof c === 'string' && CHESTS.some((k) => k.id === c)))]
    : [];
  return { foundParts, openedChests, finishedLevels: sanitiseFinished(raw.finishedLevels) };
}
