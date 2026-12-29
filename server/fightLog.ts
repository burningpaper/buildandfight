/**
 * Writes down how fights went, one line of JSON each, in data/fights.jsonl.
 * It stays on this computer, and git ignores the folder. Losing a line never
 * matters to a player, so a failed write is only logged.
 */
import { appendFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { FightRecord } from '../shared/fightRecord.ts';
import type { Profile } from '../shared/profile.ts';

/** Years of playing. Past this it stops, so a broken page can't fill the disk. */
const MOST_BYTES = 5_000_000;

export class FightLog {
  readonly file: string;

  constructor(
    private readonly dir: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.file = path.join(dir, 'fights.jsonl');
  }

  async write(player: Profile, record: FightRecord): Promise<void> {
    try {
      if ((await this.size()) > MOST_BYTES) return;
      await mkdir(this.dir, { recursive: true });
      const line = { at: this.now().toISOString(), player: player.id, body: player.build.body ?? 'car', parts: player.build.parts, ...record };
      await appendFile(this.file, `${JSON.stringify(line)}\n`, 'utf8');
    } catch (error) {
      console.error('[fights] could not write down a fight:', error);
    }
  }

  private async size(): Promise<number> {
    try {
      return (await stat(this.file)).size;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0;
      throw error;
    }
  }
}
