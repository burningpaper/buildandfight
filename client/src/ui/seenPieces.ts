/**
 * Which weapon pieces a player has already looked at on the workbench, kept on
 * this device. Forgetting it only means a piece is pointed out twice.
 */
import { isPieceId, type PieceId } from '../../../shared/pieces.ts';
import type { Profile } from '../../../shared/profile.ts';

const keyOf = ({ id }: Pick<Profile, 'id'>) => `bnf.seenPieces.${id}`;

export function seenPieces(profile: Pick<Profile, 'id' | 'startedAt'>): PieceId[] {
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(profile)) ?? 'null') as { startedAt?: unknown; pieces?: unknown } | null;
    // In a game started again, every piece is new again.
    if (saved?.startedAt !== profile.startedAt || !Array.isArray(saved.pieces)) return [];
    return saved.pieces.filter(isPieceId);
  } catch {
    return []; // private browsing, or not what we wrote
  }
}

export function markPiecesSeen(profile: Pick<Profile, 'id' | 'startedAt' | 'foundPieces'>): void {
  try {
    localStorage.setItem(keyOf(profile), JSON.stringify({ startedAt: profile.startedAt, pieces: profile.foundPieces }));
  } catch (error) {
    console.warn('[workbench] could not remember which pieces were seen:', (error as Error).message);
  }
}
