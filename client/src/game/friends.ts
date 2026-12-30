/** The friends in a game together: who's in a level with me, and how to name them all in a sentence. */
import type { LevelId } from '../../../shared/level/levels.ts';
import type { RoomMember } from '../../../shared/protocol.ts';

/** Out driving in this level now. */
export function friendsIn(level: LevelId, friends: readonly RoomMember[]): RoomMember[] {
  return friends.filter((friend) => friend.connected && friend.place === 'level' && friend.level === level);
}

/** "Sam", "Sam and Alex", "You, Sam and Alex". */
export function listNames(names: readonly string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
