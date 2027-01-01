/**
 * How far each player has got in each level on this device: the last flag
 * they reached, and how many lives they have left, and how a fight with a
 * boss stands. A trip to the garage changes none of it: it's there to reload,
 * not to win lives back, and the boss doesn't get mended meanwhile.
 */
import type { LevelId } from '../../../shared/level/levels.ts';
import type { ProfileId } from '../../../shared/profile.ts';
import { MAX_HEALTH } from '../../../shared/sim/health.ts';
import { LIVES } from '../../../shared/sim/exploreRun.ts';

export interface Progress {
  checkpoint: number;
  lives: number;
  /** The share of the boss's health still to go: 1 is whole. */
  bossLeft: number;
  /** The vehicle's own health as it left the boss, or the garage would be a way to be mended that the boss hasn't got. */
  health: number;
}

const FRESH: Readonly<Progress> = { checkpoint: 0, lives: LIVES, bossLeft: 1, health: MAX_HEALTH };

export class LevelProgress {
  private readonly saved = new Map<string, Progress>();

  of(player: ProfileId, level: LevelId): Readonly<Progress> {
    return this.saved.get(`${player}:${level}`) ?? FRESH;
  }

  change(player: ProfileId, level: LevelId, change: Partial<Progress>): void {
    this.saved.set(`${player}:${level}`, { ...this.of(player, level), ...change });
  }

  /** Every level, for a player who has started the whole game again. */
  forget(player: ProfileId): void {
    for (const key of this.saved.keys()) if (key.startsWith(`${player}:`)) this.saved.delete(key);
  }

  /** Back to the first flag, with every life. */
  startAfresh(player: ProfileId, level: LevelId): void {
    this.change(player, level, FRESH);
  }
}
