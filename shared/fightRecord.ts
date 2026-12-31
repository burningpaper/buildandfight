/**
 * How a fight at a fence went, so the difficulty can be tuned from what
 * happened as well as what everyone remembers (Stage 70). The server writes
 * these to a file next to the saves, and they go nowhere else.
 */
import { isDifficulty, type Difficulty } from './difficulty.ts';
import { isLevelId, type LevelId } from './level/levels.ts';

export interface FightRecord {
  level: LevelId;
  /** The fence's id. */
  fence: string;
  /** False when the player left before beating it. */
  won: boolean;
  seconds: number;
  /** This player's own wrecks, and damage taken, from waking the pack to the end. */
  wrecks: number;
  damage: number;
  together: boolean;
  /** What it was played on, which with friends may not be this player's own. */
  difficulty: Difficulty;
}

const isAmount = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= most;

/** A clean record from an untrusted message, or null. Only the known fields are kept. */
export function parseFightRecord(v: unknown): FightRecord | null {
  if (typeof v !== 'object' || v === null) return null;
  const { level, fence, won, seconds, wrecks, damage, together, difficulty } = v as Record<string, unknown>;
  if (!isLevelId(level) || typeof fence !== 'string' || !/^[a-z0-9-]{1,32}$/.test(fence)) return null;
  if (typeof won !== 'boolean' || typeof together !== 'boolean' || !isDifficulty(difficulty)) return null;
  if (!isAmount(seconds, 86_400) || !isAmount(wrecks, 10_000) || !isAmount(damage, 1_000_000)) return null;
  return { level, fence, won, seconds, wrecks, damage, together, difficulty };
}
