/**
 * Which weapon pieces a player has already looked at on the workbench, kept on
 * this device. Forgetting it only means a piece is pointed out twice.
 *
 * A ruined weapon's pieces have to be found all over again, and then they're
 * new again. So with the pieces goes which set of each weapon's they were: the
 * first, the second once one has been ruined, and so on.
 */
import { WEAPON_IDS, isPieceId, weaponOf, type PieceId, type WeaponId } from '../../../shared/pieces.ts';
import type { Profile } from '../../../shared/profile.ts';

const keyOf = ({ id }: Pick<Profile, 'id'>) => `bnf.seenPieces.${id}`;

type Player = Pick<Profile, 'id' | 'startedAt' | 'foundParts' | 'ammo'>;

/** How many sets of this weapon's pieces were used up before the one they're finding now, or have built. */
const setsBefore = ({ ammo, foundParts }: Player, weapon: WeaponId): number => (ammo[weapon]?.made ?? 0) - (foundParts.includes(weapon) ? 1 : 0);

const allSets = (player: Player): Partial<Record<WeaponId, number>> => Object.fromEntries(WEAPON_IDS.map((weapon) => [weapon, setsBefore(player, weapon)]));

export function seenPieces(player: Player): PieceId[] {
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(player)) ?? 'null') as { startedAt?: unknown; pieces?: unknown; sets?: Partial<Record<WeaponId, unknown>> } | null;
    // In a game started again, every piece is new again.
    if (saved?.startedAt !== player.startedAt || !Array.isArray(saved.pieces)) return [];
    // From before weapons could be ruined, they're all of the first set.
    const sets = saved.sets ?? {};
    return saved.pieces.filter(isPieceId).filter((piece) => (sets[weaponOf(piece)] ?? 0) === setsBefore(player, weaponOf(piece)));
  } catch {
    return []; // private browsing, or not what we wrote
  }
}

export function markPiecesSeen(player: Player & Pick<Profile, 'foundPieces'>): void {
  try {
    localStorage.setItem(keyOf(player), JSON.stringify({ startedAt: player.startedAt, pieces: player.foundPieces, sets: allSets(player) }));
  } catch (error) {
    console.warn('[workbench] could not remember which pieces were seen:', (error as Error).message);
  }
}
