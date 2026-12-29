/**
 * Decisions for the chief designer (spec §12). Everything a player reads that
 * might change lives here, so renaming the boss is a one-line edit.
 */
import type { PartId } from './parts.ts';

export const GAME_NAME = 'Build and Fight';

export const BOSS_NAME = 'Clankosaurus';
/** What players call the steel plate over the boss's red core. */
export const BOSS_SHIELD_NAME = 'shield';
export const BOSS_HINT = `Break the ${BOSS_SHIELD_NAME}, then hit the red core`;
export const BOSS_HINT_OPEN = 'Hit the red core!';
export const BOSS_HINT_MENDING = `It is mending! Break the ${BOSS_SHIELD_NAME}!`;
/** Said when it's beaten, and the line under it. */
export const BOSS_WIN_TITLE = 'You did it!';
export const BOSS_WIN_LINE = `${BOSS_NAME} is in bits!`;
export const BOSS_NASTIEST_ATTACK = 'Scrap spit';

export const LEVEL_NAME = 'Green Hills';

/** The part waiting in the hardest chest (the one up the cave step). */
export const HARDEST_CHEST_PART: PartId = 'shield';

export const PLAYER_COLOURS = { p1: '#ff7a1a', p2: '#3d8bff' } as const;
export const DEFAULT_PLAYER_NAMES = { p1: 'Player 1', p2: 'Player 2' } as const;

/** Not built in v1; noted so v2 planning has a starting point. */
export const NEXT_CHASSIS = 'Helicopter';
