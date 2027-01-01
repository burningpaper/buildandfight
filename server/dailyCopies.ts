/**
 * A copy of every save for each day, in `data/copies/2027-01-31/`, so that a
 * mistake or a fault costs a day at most. `npm run bring-back` puts one back.
 *
 * A day's folder only gets its name once everything is in it, so one that's
 * there is whole, and is never written to again. If the game is stopped or the
 * disk fills up halfway, all that's left is `unfinished.tmp`, and the next try
 * starts afresh.
 */
import { copyFile, mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { exists, isMissing, readSave, saveName, savesIn, writeThrough } from './saveFiles.ts';

const COPIES = 'copies';
const UNFINISHED = 'unfinished.tmp';
const FIGHTS = 'fights.jsonl';
export const DAYS_KEPT = 30;
/**
 * It looks this often whether today has a copy, and doesn't wait for midnight:
 * a Mac that was asleep then still gets one, and a try that failed has another.
 */
export const LOOK_EVERY_MS = 60 * 60 * 1000;

export const copiesDir = (dataDir: string): string => path.join(dataDir, COPIES);

/** The day where the computer is, as a folder's name. */
export function dayOf(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The days there are copies of, newest first. Nothing else in the folder counts, so nothing else is ever deleted. */
export async function copiedDays(dataDir: string): Promise<string[]> {
  try {
    const entries = await readdir(copiesDir(dataDir), { withFileTypes: true });
    const days = entries.filter((entry) => entry.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(entry.name));
    return days.map((entry) => entry.name).sort().reverse();
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

export interface DailyCopiesOptions {
  now?: () => Date;
  /** Runs something later. Returns a way to call it off. */
  schedule?: (fn: () => void, ms: number) => () => void;
  /** Swappable for tests of a full disk. */
  write?: (file: string, text: string) => Promise<void>;
}

export class DailyCopies {
  private readonly now: () => Date;
  private readonly schedule: NonNullable<DailyCopiesOptions['schedule']>;
  private readonly write: NonNullable<DailyCopiesOptions['write']>;

  constructor(
    private readonly dataDir: string,
    options: DailyCopiesOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.schedule = options.schedule ?? later;
    this.write = options.write ?? writeThrough;
  }

  /** Makes today's copy if there isn't one, and goes on looking for as long as the game runs. */
  async start(): Promise<void> {
    await this.look();
    this.schedule(() => void this.start(), LOOK_EVERY_MS);
  }

  /** Never throws: the game goes on without a copy, and the next look tries again. */
  private async look(): Promise<void> {
    const day = dayOf(this.now());
    try {
      if (await exists(path.join(copiesDir(this.dataDir), day))) return;
      if (await this.copy(day)) await this.forgetTheOldest();
    } catch (error) {
      console.error(`[copies] could not finish the copy of the saves for ${day}. The saves themselves are fine, and it will try again within the hour:`, error);
    }
  }

  /** False if there was nothing to copy: an empty folder would only look like a copy. */
  private async copy(day: string): Promise<boolean> {
    const unfinished = path.join(copiesDir(this.dataDir), UNFINISHED);
    await rm(unfinished, { recursive: true, force: true });
    await mkdir(unfinished, { recursive: true });
    try {
      const copied = await this.copySaves(unfinished);
      if (copied === 0) return false;
      await this.copyFights(unfinished);
      await rename(unfinished, path.join(copiesDir(this.dataDir), day));
      console.log(`[copies] kept a copy of ${copied} ${copied === 1 ? 'save' : 'saves'} for ${day}`);
      return true;
    } finally {
      // Gone already if all went well. On a full disk, what's left would be in the way of the saves.
      await rm(unfinished, { recursive: true, force: true });
    }
  }

  /** A save that can't be read is reported and left out. One that can't be written stops the copy. */
  private async copySaves(into: string): Promise<number> {
    let copied = 0;
    for (const id of await savesIn(this.dataDir)) {
      let text: string;
      try {
        text = await readSave(path.join(this.dataDir, saveName(id)));
      } catch (error) {
        if (!isMissing(error)) console.error(`[copies] the save for ${id} could not be read, so today's copy is without it. Older copies may have it:`, error);
        continue;
      }
      await this.write(path.join(into, saveName(id)), text);
      copied++;
    }
    return copied;
  }

  /** The notes about fights are nice to have, and never worth losing a copy of the saves for. */
  private async copyFights(into: string): Promise<void> {
    const kept = path.join(into, FIGHTS);
    try {
      await copyFile(path.join(this.dataDir, FIGHTS), kept);
    } catch (error) {
      if (isMissing(error)) return;
      console.error("[copies] today's copy is without the notes about fights:", error);
      await rm(kept, { force: true });
    }
  }

  /** Counts days there are copies of, and not days gone by: after a month switched off, the old ones are all there is. */
  private async forgetTheOldest(): Promise<void> {
    for (const day of (await copiedDays(this.dataDir)).slice(DAYS_KEPT)) {
      await rm(path.join(copiesDir(this.dataDir), day), { recursive: true });
      console.log(`[copies] let go of the copy for ${day}: the newest ${DAYS_KEPT} are kept`);
    }
  }
}

/** Waiting for the next look is no reason to keep the program running. */
function later(fn: () => void, ms: number): () => void {
  const timer = setTimeout(fn, ms);
  timer.unref();
  return () => clearTimeout(timer);
}
