/**
 * The chest rules (spec §7), the most important rules in the game.
 * Every player has their own collection; opening a chest only ever touches
 * the opener's collection, and opening it again gives nothing more.
 */
import { cacheById, cachesIn } from '../level/caches.ts';
import { CHESTS, chestById } from '../level/chests.ts';
import { levelInfo, type LevelId } from '../level/levels.ts';
import { levelData } from '../level/registry.ts';
import { BOSS_PRIZES, CHEST_PRIZES, STARTER_PARTS, type PrizeId } from '../parts.ts';
import { hasEveryPiece, isPieceId, isWeaponId, WEAPON_IDS, WEAPONS, type PieceId, type WeaponId } from '../pieces.ts';
import type { AmmoPartId } from '../ammo.ts';
import { addAmmoPart, ammoPartToFind, emptyArsenal, loadNew, sanitiseArsenal, type Arsenal } from './ammo.ts';
import { sanitiseFinished } from './levels.ts';

export interface Collection extends Arsenal {
  /** What this player has found in chests, won from a boss, or built: parts, and the walking robot's body. Starter parts are always owned. */
  foundParts: PrizeId[];
  openedChests: string[];
  /** Weapon pieces found in caches. They stay here once the weapon is built, so no cache gives one again until it's ruined. */
  foundPieces: PieceId[];
  /** Caches this player has opened since they last finished that level. Finishing it fills them again. */
  openedCaches: string[];
  /** The weapon picked at the workbench to work towards. Null until they pick (see `goalOf`). */
  goal: WeaponId | null;
  /** Levels this player has finished: they decide which levels are open (rules/levels.ts). */
  finishedLevels: LevelId[];
}

export function emptyCollection(): Collection {
  return { foundParts: [], openedChests: [], foundPieces: [], openedCaches: [], goal: null, finishedLevels: [], ...emptyArsenal() };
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

/** How often a cache holds a piece of the weapon being worked towards, when it could hold another. */
const GOAL_SHARE = 0.5;

const missingPieces = ({ foundPieces }: Collection, weapon: WeaponId): PieceId[] => WEAPONS[weapon].filter((piece) => !foundPieces.includes(piece));

const shareFound = (collection: Collection, weapon: WeaponId): number => 1 - missingPieces(collection, weapon).length / WEAPONS[weapon].length;

/**
 * The weapon this player is working towards: the one they picked, or the
 * unfinished one they're closest to if they haven't, or have all of it. Null
 * once there's nothing left to find.
 */
export function goalOf(collection: Collection): WeaponId | null {
  const unfinished = WEAPON_IDS.filter((weapon) => !hasEveryPiece(collection.foundPieces, weapon));
  if (collection.goal && unfinished.includes(collection.goal)) return collection.goal;
  // A later one has to be further along to win, so a tie goes to the first.
  return unfinished.reduce<WeaponId | null>((best, weapon) => (best && shareFound(collection, best) >= shareFound(collection, weapon) ? best : weapon), null);
}

/**
 * What a cache holds for this player: a piece they don't have, or null once
 * they have them all. When it isn't for the weapon they're working towards,
 * World 2's levels choose one of the two weapons they lean to (`leans`), for
 * as long as either has a piece missing. `random` gives 0 up to 1.
 */
export function pieceToFind(collection: Collection, random: () => number, leans: readonly WeaponId[] = []): PieceId | null {
  const goal = goalOf(collection);
  if (!goal) return null;
  const forGoal = missingPieces(collection, goal);
  const missingFrom = (weapons: readonly WeaponId[]) => weapons.filter((weapon) => weapon !== goal).flatMap((weapon) => missingPieces(collection, weapon));
  const leaned = missingFrom(leans);
  const forOthers = leaned.length > 0 ? leaned : missingFrom(WEAPON_IDS);
  const pieces = forOthers.length === 0 || random() < GOAL_SHARE ? forGoal : forOthers;
  return pieces[Math.floor(random() * pieces.length)]!;
}

export type OpenCacheResult =
  | { kind: 'found'; piece: PieceId; collection: Collection }
  | { kind: 'foundAmmo'; part: AmmoPartId; collection: Collection }
  /** There's nothing for them to find in it, so it mends their vehicle instead. */
  | { kind: 'repaired'; collection: Collection }
  | { kind: 'alreadyOpen'; collection: Collection }
  | { kind: 'noSuchCache'; collection: Collection };

/**
 * Opens a cache for one player. Until it fills again, it gives nothing more.
 * A purple one holds a weapon's piece while there is one to find, and
 * ammunition after that. A blue one only ever holds ammunition. `aboard`: the
 * weapons on the vehicle they're driving.
 */
export function openCache(collection: Collection, cacheId: string, random: () => number, aboard: readonly WeaponId[] = []): OpenCacheResult {
  const cache = cacheById(cacheId);
  if (!cache) return { kind: 'noSuchCache', collection };
  if (collection.openedCaches.includes(cacheId)) return { kind: 'alreadyOpen', collection };
  const opened = { ...collection, openedCaches: [...collection.openedCaches, cacheId] };
  const piece = cache.holds === 'pieces' ? pieceToFind(collection, random, levelInfo(cache.level).leans) : null;
  if (piece) return { kind: 'found', piece, collection: { ...opened, foundPieces: [...collection.foundPieces, piece] } };
  const part = ammoPartToFind(collection, random, aboard);
  return part ? { kind: 'foundAmmo', part, collection: addAmmoPart(opened, part) } : { kind: 'repaired', collection: opened };
}

/** Fills a level's caches again, for a player who has just finished it. Nothing else does. */
export function refillCaches(collection: Collection, level: LevelId): Collection {
  const here = cachesIn(level).map((cache) => cache.id);
  return { ...collection, openedCaches: collection.openedCaches.filter((id) => !here.includes(id)) };
}

export function canBuild(collection: Collection, weapon: WeaponId): boolean {
  return hasEveryPiece(collection.foundPieces, weapon) && !collection.foundParts.includes(weapon);
}

/** Makes a weapon from its pieces, loaded. With a piece missing, or a second time, nothing changes. */
export function buildWeapon(collection: Collection, weapon: WeaponId): { built: boolean; collection: Collection } {
  if (!canBuild(collection, weapon)) return { built: false, collection };
  return { built: true, collection: loadNew({ ...collection, foundParts: [...collection.foundParts, weapon] }, weapon) };
}

/** Cleans a collection read from disk or the network. Saves from before the caches have no pieces, and those from before they filled again have no goal and none open. */
export function sanitiseCollection(input: unknown): Collection {
  if (!input || typeof input !== 'object') return emptyCollection();
  const raw = input as { foundParts?: unknown; openedChests?: unknown; foundPieces?: unknown; openedCaches?: unknown; goal?: unknown; finishedLevels?: unknown; ammoParts?: unknown; charges?: unknown; ammo?: unknown };
  const foundPieces = Array.isArray(raw.foundPieces) ? [...new Set(raw.foundPieces.filter(isPieceId))] : [];
  // A weapon counts only with every piece of it found.
  const canHave = (part: unknown): part is PrizeId => (isWeaponId(part) ? hasEveryPiece(foundPieces, part) : [...CHEST_PRIZES, ...BOSS_PRIZES].includes(part as PrizeId));
  const foundParts = Array.isArray(raw.foundParts)
    ? [...new Set(raw.foundParts.filter(canHave))]
    : [];
  const openedChests = Array.isArray(raw.openedChests)
    ? [...new Set(raw.openedChests.filter((c): c is string => typeof c === 'string' && CHESTS.some((k) => k.id === c)))]
    : [];
  const openedCaches = Array.isArray(raw.openedCaches) ? [...new Set(raw.openedCaches.filter((id): id is string => typeof id === 'string' && cacheById(id) !== undefined))] : [];
  const goal = isWeaponId(raw.goal) ? raw.goal : null;
  return { foundParts, openedChests, foundPieces, openedCaches, goal, finishedLevels: sanitiseFinished(raw.finishedLevels), ...sanitiseArsenal(raw, foundParts) };
}
