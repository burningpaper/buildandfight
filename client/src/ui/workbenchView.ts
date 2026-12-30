/**
 * What the workbench, its button and the map have to say about weapon pieces.
 * Worked out from the player's save, with no page needed, so it can be tested.
 */
import { CACHES } from '../../../shared/level/caches.ts';
import { levelInfo, type LevelId } from '../../../shared/level/levels.ts';
import { PARTS } from '../../../shared/parts.ts';
import { PIECE_NAMES, WEAPONS, WEAPON_IDS, type PieceId, type WeaponId } from '../../../shared/pieces.ts';
import { canBuild, type Collection } from '../../../shared/rules/collection.ts';

export interface BenchPiece {
  id: PieceId;
  name: string;
  /** The name of the level it hides in. */
  level: string;
  found: boolean;
}

export interface BenchWeapon {
  id: WeaponId;
  name: string;
  state: 'collecting' | 'ready' | 'built';
  pieces: BenchPiece[];
  found: number;
}

export function benchWeapon(collection: Collection, id: WeaponId): BenchWeapon {
  const pieces = WEAPONS[id].map((piece) => ({
    id: piece,
    name: PIECE_NAMES[piece],
    level: levelInfo(CACHES.find((cache) => cache.piece === piece)!.level).name,
    found: collection.foundPieces.includes(piece),
  }));
  const state = collection.foundParts.includes(id) ? 'built' : canBuild(collection, id) ? 'ready' : 'collecting';
  return { id, name: PARTS[id].name, state, pieces, found: pieces.filter((piece) => piece.found).length };
}

/** "2 of 4", for the bench and the parts tray. */
export const pieceCount = ({ found, pieces }: BenchWeapon): string => `${found} of ${pieces.length}`;

/** Pieces found since this player last looked at the bench. */
export function newPieces(found: readonly PieceId[], seen: readonly PieceId[]): PieceId[] {
  return found.filter((piece) => !seen.includes(piece));
}

/** What the Workbench button says: a weapon ready to build matters more than how many pieces are new. */
export function benchNews(collection: Collection, seen: readonly PieceId[]): { badge: string; label: string } {
  const ready = WEAPON_IDS.filter((id) => canBuild(collection, id)).map((id) => PARTS[id].name.toLowerCase());
  if (ready.length > 0) return { badge: 'Build!', label: `Workbench. You can build the ${ready.join(' and the ')}!` };
  const count = newPieces(collection.foundPieces, seen).length;
  if (count > 0) return { badge: String(count), label: `Workbench. ${count} new ${count === 1 ? 'piece' : 'pieces'}!` };
  return { badge: '', label: 'Workbench' };
}

/** Whether a level hides a weapon piece, and whether this player has it. Null where there's nothing to find. */
export function pieceHiddenIn(level: LevelId, foundPieces: readonly PieceId[]): 'hidden' | 'found' | null {
  const caches = CACHES.filter((cache) => cache.level === level);
  if (caches.length === 0) return null;
  return caches.every((cache) => foundPieces.includes(cache.piece)) ? 'found' : 'hidden';
}
