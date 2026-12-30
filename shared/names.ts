/**
 * Decisions for the chief designer (spec §12). Everything a player reads that
 * might change lives here, so renaming the boss is a one-line edit.
 */
import type { PartId } from './parts.ts';
import type { BossKind } from './sim/boss/spec.ts';

export const GAME_NAME = 'Build and Fight';

/** What each boss is called, and everything said about it. */
export interface BossWords {
  name: string;
  /** What players call the thing to break first. */
  shield: string;
  hint: string;
  hintOpen: string;
  hintMending: string;
  /** Under "You did it!". */
  winLine: string;
  /** Out of lives, but the damage counts. */
  stillHurt: string;
  /** Added to "Start the level again?". */
  mended: string;
}

export const BOSS_WORDS: Readonly<Record<BossKind, BossWords>> = {
  clankosaurus: {
    name: 'Clankosaurus',
    shield: 'shield',
    hint: 'Break the shield, then hit the red core',
    hintOpen: 'Hit the red core!',
    hintMending: 'It is mending! Break the shield!',
    winLine: 'Clankosaurus is in bits!',
    stillHurt: 'Clankosaurus is still hurt!',
    mended: 'Clankosaurus gets mended too.',
  },
  'big-grudge': {
    name: 'Big Grudge',
    shield: 'tyre',
    hint: 'Pop a tyre, then hit the red engine',
    hintOpen: 'Hit the red engine!',
    hintMending: 'He is mending! Pop a tyre!',
    winLine: 'Big Grudge is in bits!',
    stillHurt: 'Big Grudge is still hurt!',
    mended: 'Big Grudge gets mended too.',
  },
};
export const BOSS_WIN_TITLE = 'You did it!';

/** The part waiting in the hardest chest (the one up the cave step). */
export const HARDEST_CHEST_PART: PartId = 'shield';

/**
 * Orange, blue and green. The green leans to yellow so it can't be taken for a
 * health pickup, and stands out from grass and from the navy behind the menus.
 */
export const PLAYER_COLOURS = { p1: '#ff7a1a', p2: '#3d8bff', p3: '#93db2e' } as const;
export const DEFAULT_PLAYER_NAMES = { p1: 'Player 1', p2: 'Player 2', p3: 'Player 3' } as const;
/** A player's favourite colour: one for each seat in a game, so nobody has to share. */
export const FAVOURITE_COLOURS = [
  { name: 'Orange', hex: PLAYER_COLOURS.p1 },
  { name: 'Blue', hex: PLAYER_COLOURS.p2 },
  { name: 'Green', hex: PLAYER_COLOURS.p3 },
] as const;
