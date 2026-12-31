/**
 * What the workbench, its button and the map have to say about weapon pieces.
 * Worked out from the player's save, with no page needed, so it can be tested.
 */
import { cachesIn } from '../../../shared/level/caches.ts';
import type { LevelId } from '../../../shared/level/levels.ts';
import { PARTS } from '../../../shared/parts.ts';
import { PIECE_NAMES, WEAPONS, WEAPON_IDS, type PieceId, type WeaponId } from '../../../shared/pieces.ts';
import { canBuild, goalOf, type Collection } from '../../../shared/rules/collection.ts';

export interface BenchPiece {
  id: PieceId;
  name: string;
  found: boolean;
}

export interface BenchWeapon {
  id: WeaponId;
  name: string;
  state: 'collecting' | 'ready' | 'built';
  /** The one being worked towards: its pieces turn up most. */
  isNext: boolean;
  pieces: BenchPiece[];
  found: number;
}

export function benchWeapon(collection: Collection, id: WeaponId): BenchWeapon {
  const pieces = WEAPONS[id].map((piece) => ({ id: piece, name: PIECE_NAMES[piece], found: collection.foundPieces.includes(piece) }));
  const state = collection.foundParts.includes(id) ? 'built' : canBuild(collection, id) ? 'ready' : 'collecting';
  return { id, name: PARTS[id].name, state, isNext: goalOf(collection) === id, pieces, found: pieces.filter((piece) => piece.found).length };
}

/** "2 of 4", for the bench and the parts tray. */
export const pieceCount = ({ found, pieces }: BenchWeapon): string => `${found} of ${pieces.length}`;

/** "1 more piece to find". */
export function piecesLeft({ found, pieces }: BenchWeapon): string {
  const left = pieces.length - found;
  return `${left} more ${left === 1 ? 'piece' : 'pieces'} to find`;
}

/** Pieces found since this player last looked at the bench. */
export function newPieces(found: readonly PieceId[], seen: readonly PieceId[]): PieceId[] {
  return found.filter((piece) => !seen.includes(piece));
}

/** The weapon to show first: ready to build, or with something new in it, or the one being worked towards. */
export function weaponToShow(collection: Collection, fresh: readonly PieceId[]): WeaponId {
  const useful =
    WEAPON_IDS.find((id) => canBuild(collection, id)) ??
    WEAPON_IDS.find((id) => !collection.foundParts.includes(id) && WEAPONS[id].some((piece) => fresh.includes(piece)));
  return useful ?? goalOf(collection) ?? WEAPON_IDS[0]!;
}

/** What the Workbench button says: a weapon ready to build matters more than how many pieces are new. */
export function benchNews(collection: Collection, seen: readonly PieceId[]): { badge: string; label: string } {
  const ready = WEAPON_IDS.filter((id) => canBuild(collection, id)).map((id) => PARTS[id].name.toLowerCase());
  if (ready.length > 0) return { badge: 'Build!', label: `Workbench. You can build the ${ready.join(' and the ')}!` };
  const count = newPieces(collection.foundPieces, seen).length;
  if (count > 0) return { badge: String(count), label: `Workbench. ${count} new ${count === 1 ? 'piece' : 'pieces'}!` };
  return { badge: '', label: 'Workbench' };
}

/** How many of a level's purple chests this player hasn't opened since they last finished it. Null where there are none. */
export function chestsLeftIn(level: LevelId, openedCaches: readonly string[]): { left: number; all: number } | null {
  const caches = cachesIn(level);
  if (caches.length === 0) return null;
  return { left: caches.filter((cache) => !openedCaches.includes(cache.id)).length, all: caches.length };
}
