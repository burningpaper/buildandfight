/**
 * How far each player has got in each level on this device: the last flag
 * they reached, and how many lives they have left. A trip to the garage
 * changes neither, so it can't be used to win lives back.
 */
import type { LevelId } from '../../../shared/level/levels.ts';
import type { ProfileId } from '../../../shared/profile.ts';
import { LIVES } from '../../../shared/sim/exploreRun.ts';

export interface Progress {
  checkpoint: number;
  lives: number;
}

const FRESH: Readonly<Progress> = { checkpoint: 0, lives: LIVES };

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
