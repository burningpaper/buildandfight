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

/** The part waiting in the hardest chest (the one up the cave step). */
export const HARDEST_CHEST_PART: PartId = 'shield';

/**
 * Orange, blue and green. The green leans to yellow so it can't be taken for a
 * health pickup, and stands out from grass and from the navy behind the menus.
 */
export const PLAYER_COLOURS = { p1: '#ff7a1a', p2: '#3d8bff', p3: '#8be000' } as const;
export const DEFAULT_PLAYER_NAMES = { p1: 'Player 1', p2: 'Player 2', p3: 'Player 3' } as const;
