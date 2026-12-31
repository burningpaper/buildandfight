/**
 * Easy, Medium and Hard (Milestone 29).
 *
 * Each player has their own, saved with their name. Together, everyone meets
 * the same robots, so the game goes by the easiest among them.
 *
 * How strong that makes the robots and the bosses is in sim/strength.ts, and
 * which robots are left out in level/thinned.ts.
 */
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** For somebody new. */
export const NEW_PLAYERS_DIFFICULTY: Difficulty = 'medium';
/** For a save from before there was a choice: the game as they knew it. */
export const OLD_SAVES_DIFFICULTY: Difficulty = 'hard';

export const DIFFICULTY_WORDS: Readonly<Record<Difficulty, { name: string; about: string }>> = {
  easy: { name: 'Easy', about: 'Fewer robots, and they hit softly.' },
  medium: { name: 'Medium', about: 'Some robots stay at home.' },
  hard: { name: 'Hard', about: 'All the robots, at full strength.' },
};

export const isDifficulty = (value: unknown): value is Difficulty => (DIFFICULTIES as readonly unknown[]).includes(value);

/** What a game together is played at. Hard for nobody at all. */
export function easiest(all: readonly Difficulty[]): Difficulty {
  return DIFFICULTIES.find((difficulty) => all.includes(difficulty)) ?? 'hard';
}
