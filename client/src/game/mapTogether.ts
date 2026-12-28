/**
 * The level map's sums, kept apart from the screen so they can be tested.
 *
 * Alone, the levels open are the ones this player has opened. Together, a
 * level open for either player is open for both, and whoever taps a stop
 * first takes everyone on the map there.
 */
import type { LevelId } from '../../../shared/level/levels.ts';
import type { LevelPick, RoomMember } from '../../../shared/protocol.ts';
import { openLevels } from '../../../shared/rules/levels.ts';
import type { MapView } from '../screens/mapScreen.ts';

export function mapView(mine: readonly LevelId[], partner: RoomMember | null): MapView {
  const lists = partner ? [mine, partner.finishedLevels] : [mine];
  return {
    open: openLevels(lists),
    finished: new Set(mine),
    partner: partner?.connected
      ? { name: partner.name, colour: partner.colour, level: partner.place === 'level' ? partner.level : null }
      : null,
  };
}

/**
 * A pick made since this player came to the map, which they should follow.
 * Picks from before (`seen` is the count when the map opened) are old news:
 * that was the last trip.
 */
export function newPick(pick: LevelPick | null, seen: number): LevelPick | null {
  return pick && pick.n > seen ? pick : null;
}
