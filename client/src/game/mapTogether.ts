/**
 * The level map's sums, kept apart from the screen so they can be tested.
 *
 * Alone, the levels open are the ones this player has opened. Together, a
 * level open for any player is open for all, and whoever taps a stop
 * first takes everyone on the map there.
 */
import { DIFFICULTY_WORDS, easiest, type Difficulty } from '../../../shared/difficulty.ts';
import type { LevelId } from '../../../shared/level/levels.ts';
import { levelData } from '../../../shared/level/registry.ts';
import type { LevelPick, RoomMember } from '../../../shared/protocol.ts';
import { openLevels } from '../../../shared/rules/levels.ts';
import type { MapView } from '../screens/mapScreen.ts';
import { listNames } from './friends.ts';

export function mapView(mine: readonly LevelId[], friends: readonly RoomMember[], difficulty: Difficulty, openedCaches: readonly string[] = []): MapView {
  return {
    open: openLevels([mine, ...friends.map((friend) => friend.finishedLevels)]),
    finished: new Set(mine),
    friends: friends
      .filter((friend) => friend.connected)
      .map(({ name, colour, place, level }) => ({ name, colour, level: place === 'level' ? level : null })),
    difficulty,
    playedAt: playedAt(difficulty, friends),
    openedCaches,
    robotsAt: easiest([difficulty, ...friends.map((friend) => friend.difficulty)]),
  };
}

/** Together: how hard the next level is, and because of whom. Null alone, where it's simply your own. */
export function playedAt(mine: Difficulty, friends: readonly RoomMember[]): string | null {
  if (friends.length === 0) return null;
  const everyone = [{ name: 'you', difficulty: mine }, ...friends];
  const difficulty = easiest(everyone.map((player) => player.difficulty));
  const { name } = DIFFICULTY_WORDS[difficulty];
  const because = everyone.filter((player) => player.difficulty === difficulty);
  if (because.length === everyone.length) return `You're ${everyone.length === 2 ? 'both' : 'all'} playing on ${name}`;
  const are = because.length > 1 || mine === difficulty;
  return `Playing on ${name}, because ${listNames(because.map((player) => player.name))} ${are ? 'are' : 'is'}`;
}

/**
 * A pick made since this player came to the map, which they should follow.
 * Picks from before (`seen` is the count when the map opened) are old news:
 * that was the last trip.
 */
export function newPick(pick: LevelPick | null, seen: number): LevelPick | null {
  return pick && pick.n > seen ? pick : null;
}

/**
 * Someone starts the level again while your win card is up. You've won it, so
 * it isn't yours to play again: off to the map, and leave them to it. The boss
 * is different: everyone there beats it at the same moment, and any player's
 * "Play again" is a new fight for all.
 */
export function restartReachesWinners(level: LevelId, mine: boolean): boolean {
  return mine || levelData(level).boss !== undefined;
}
