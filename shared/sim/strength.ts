/**
 * How strong the robots and bosses are: nine steps, from Easy alone to Hard
 * with three players. Every number that tells one step from another is here.
 *
 * The order is the family's: more players is always harder for each of them,
 * and any Hard is harder than any Medium, and that than any Easy. Before,
 * friends made it far easier. Robots take turns, so three players shared out
 * the hits one would have taken, and brought three times the guns.
 *
 * Hard alone is the game as it was before there was a choice: every figure
 * is 1. `tests/unit/difficulty-ladder.test.ts` measures the steps.
 */
import type { Difficulty } from '../difficulty.ts';

export interface Strength {
  /** How hard robots hit. */
  damage: number;
  /** The time between one robot's attack, or bite, and the next one's. Less is harder. */
  pause: number;
  /** Robots' health. */
  health: number;
  /** How hard a boss hits. */
  bossDamage: number;
}

type Steps = readonly [alone: Strength, two: Strength, three: Strength];

export const STRENGTH: Readonly<Record<Difficulty, Steps>> = {
  hard: [
    { damage: 1, pause: 1, health: 1, bossDamage: 1 },
    { damage: 1.25, pause: 0.44, health: 2, bossDamage: 1.5 },
    { damage: 1.4, pause: 0.29, health: 3.2, bossDamage: 1.8 },
  ],
  medium: [
    { damage: 0.75, pause: 1.15, health: 0.85, bossDamage: 0.7 },
    { damage: 1, pause: 0.52, health: 1.7, bossDamage: 0.95 },
    { damage: 1.15, pause: 0.33, health: 2.7, bossDamage: 1.3 },
  ],
  easy: [
    { damage: 0.5, pause: 1.5, health: 0.7, bossDamage: 0.4 },
    { damage: 0.75, pause: 0.62, health: 1.35, bossDamage: 0.55 },
    { damage: 0.95, pause: 0.42, health: 2.1, bossDamage: 0.85 },
  ],
};

export const strengthOf = (difficulty: Difficulty, players: number): Strength => STRENGTH[difficulty][Math.max(1, Math.min(3, players)) - 1]!;

/** A boss as it is on this difficulty: how much there is of it, and how long it rests. How many are fighting it comes on top (BossSpec.togetherHealth). */
export const BOSS_STRENGTH: Readonly<Record<Difficulty, { health: number; rest: number }>> = {
  hard: { health: 1, rest: 1 },
  medium: { health: 0.75, rest: 1.25 },
  easy: { health: 0.5, rest: 1.6 },
};
