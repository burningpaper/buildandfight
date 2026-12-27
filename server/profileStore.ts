/**
 * Saves each player's profile as one JSON file in data/ (spec §9 "Saving").
 *
 * Writes go to a temporary file first, are flushed to disk, then renamed over
 * the real file. A rename is all-or-nothing, so a crash or power cut leaves
 * either the old save or the new one, never half of each. Writes for the same
 * player are queued so two quick changes can't interleave.
 */
import { mkdir, open, readFile, rename as renameFile } from 'node:fs/promises';
import path from 'node:path';
import { defaultProfile, sanitiseProfile, type Profile, type ProfileId } from '../shared/profile.ts';

export interface ProfileStoreOptions {
  /** Swappable for tests that simulate a crash between write and rename. */
  rename?: (from: string, to: string) => Promise<void>;
}

export class ProfileStore {
  private readonly cache = new Map<ProfileId, Profile>();
  private readonly queues = new Map<ProfileId, Promise<unknown>>();
  private readonly rename: (from: string, to: string) => Promise<void>;
  private tempCounter = 0;

  constructor(
    private readonly dir: string,
    options: ProfileStoreOptions = {},
  ) {
    this.rename = options.rename ?? renameFile;
  }

  private file(id: ProfileId): string {
    return path.join(this.dir, `${id}.json`);
  }

  async load(id: ProfileId): Promise<Profile> {
    const cached = this.cache.get(id);
    if (cached) return cached;
    const profile = await this.readFromDisk(id);
    this.cache.set(id, profile);
    return profile;
  }

  private async readFromDisk(id: ProfileId): Promise<Profile> {
    let text: string;
    try {
      text = await readFile(this.file(id), 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return defaultProfile(id);
      throw new Error(`could not read the save for ${id}`, { cause: error });
    }
    try {
      return sanitiseProfile(JSON.parse(text), id);
    } catch (error) {
      // Keep the broken file for a grown-up to look at; never delete a save.
      const kept = path.join(this.dir, `${id}.unreadable-${Date.now()}.json`);
      await this.rename(this.file(id), kept).catch(() => {});
      console.error(`[profiles] the save for ${id} could not be read, kept it as ${kept}:`, error);
      return defaultProfile(id);
    }
  }

  /** Changes a profile and saves it. Resolves once it is safely on disk. */
  async update(id: ProfileId, change: (current: Profile) => Profile): Promise<Profile> {
    const [profile] = await this.transact(id, (current) => [change(current), null]);
    return profile;
  }

  /**
   * Like `update`, but the change also returns a result (such as what a chest
   * held), worked out against the very profile that gets saved.
   */
  transact<T>(id: ProfileId, change: (current: Profile) => [Profile, T]): Promise<[Profile, T]> {
    const previous = this.queues.get(id) ?? Promise.resolve();
    const next = previous
      .catch(() => {})
      .then(async (): Promise<[Profile, T]> => {
        const [updated, result] = change(await this.load(id));
        await this.write(updated);
        this.cache.set(id, updated);
        return [updated, result];
      });
    this.queues.set(id, next);
    return next;
  }

  private async write(profile: Profile): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const target = this.file(profile.id);
    const temp = `${target}.tmp-${process.pid}-${this.tempCounter++}`;
    const handle = await open(temp, 'w');
    try {
      await handle.writeFile(`${JSON.stringify(profile, null, 2)}\n`, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await this.rename(temp, target);
  }
}
