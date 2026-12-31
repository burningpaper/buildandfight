/** Keeps count of each fight at a fence, and hands over a record when it ends (shared/fightRecord.ts). */
import type { Difficulty } from '../../../shared/difficulty.ts';
import type { FightRecord } from '../../../shared/fightRecord.ts';
import type { LevelId } from '../../../shared/level/levels.ts';
import type { ExploreEvent } from '../../../shared/sim/exploreRun.ts';

interface Tally {
  seconds: number;
  wrecks: number;
  damage: number;
}

export class FightNotes {
  /** Fights under way, by fence. */
  private readonly going = new Map<string, Tally>();

  constructor(
    private readonly level: LevelId,
    private readonly difficulty: Difficulty,
    private readonly together: () => boolean,
    private readonly tell: (record: FightRecord) => void,
  ) {}

  step(dt: number): void {
    for (const tally of this.going.values()) tally.seconds += dt;
  }

  note(event: ExploreEvent): void {
    if (event.type === 'fightStarted') this.going.set(event.id, { seconds: 0, wrecks: 0, damage: 0 });
    else if (event.type === 'fenceOpened') this.end(event.id, true);
    else if (event.type === 'hurt') for (const tally of this.going.values()) tally.damage += event.amount;
    else if (event.type === 'wrecked') for (const tally of this.going.values()) tally.wrecks++;
  }

  /** Leaving the level: fights still going were not won. */
  stop(): void {
    for (const id of [...this.going.keys()]) this.end(id, false);
  }

  private end(fence: string, won: boolean): void {
    const tally = this.going.get(fence);
    if (!tally) return;
    this.going.delete(fence);
    const { seconds, wrecks, damage } = tally;
    this.tell({ level: this.level, fence, won, seconds: Math.round(seconds * 10) / 10, wrecks, damage: Math.round(damage), together: this.together(), difficulty: this.difficulty });
  }
}
