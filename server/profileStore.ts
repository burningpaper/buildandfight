/**
 * Saves each player's profile as one JSON file in data/ (spec §9 "Saving").
 *
 * Writes go to a temporary file first, are flushed to disk, then renamed over
 * the real file. A rename is all-or-nothing, so a crash or power cut leaves
 * either the old save or the new one, never half of each. Writes for the same
 * player are queued so two quick changes can't interleave.
 *
 * Each start also copies every good save to `p1.json.bak`. To go back to it,
 * stop the game and rename it to `p1.json`. Starting the whole game again
 * keeps a copy of its own, with the time in its name, and nothing replaces that.
 *
 * A player exists if their file does. The first start since players got names
 * (Stage 115) copies every save into `before-named-players/`, once, and makes
 * any of the first three who never played.
 */
import { randomBytes } from 'node:crypto';
import { access, copyFile, mkdir, open, readFile, readdir, rename as renameFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { NEW_PLAYERS_DIFFICULTY, type Difficulty } from '../shared/difficulty.ts';
import { FIRST_PLAYERS, defaultProfile, isProfileId, sanitiseProfile, startedOver, type Profile, type ProfileId } from '../shared/profile.ts';

const BEFORE_NAMES = 'before-named-players';

export interface ProfileStoreOptions {
  /** Swappable for tests that simulate a crash between write and rename. */
  rename?: (from: string, to: string) => Promise<void>;
}

export class ProfileStore {
  private readonly cache = new Map<ProfileId, Profile>();
  private readonly queues = new Map<ProfileId, Promise<unknown>>();
  private readonly rename: (from: string, to: string) => Promise<void>;
  /** Players whose damaged save is still in the way: nothing may be written over it. */
  private readonly inTheWay = new Set<ProfileId>();
  /** Deleted since we started: a late message mustn't bring one back. */
  private readonly deleted = new Set<ProfileId>();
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

  /** Moves the saves from before players had names over to now. Does nothing if it's been done. */
  async prepare(): Promise<void> {
    const kept = path.join(this.dir, BEFORE_NAMES);
    if (await exists(kept)) return;
    // Copied to one side first: the folder only gets its name once everything is in it.
    const half = `${kept}.tmp`;
    await rm(half, { recursive: true, force: true });
    await mkdir(half, { recursive: true });
    for (const id of await this.ids()) await copyFile(this.file(id), path.join(half, `${id}.json`));
    for (const id of FIRST_PLAYERS) if (!(await this.has(id))) await this.update(id, (p) => p);
    await renameFile(half, kept);
    console.log(`[profiles] players have names now. The saves as they were are in ${kept}`);
  }

  /** Everybody, the first three first and then by name. */
  async list(): Promise<Profile[]> {
    const players = await Promise.all((await this.ids()).map((id) => this.load(id)));
    const place = (id: ProfileId) => (FIRST_PLAYERS as readonly string[]).indexOf(id) + 1 || FIRST_PLAYERS.length + 1;
    return players.sort((a, b) => place(a.id) - place(b.id) || a.name.localeCompare(b.name));
  }

  has(id: ProfileId): Promise<boolean> {
    return this.deleted.has(id) ? Promise.resolve(false) : exists(this.file(id));
  }

  private async ids(): Promise<ProfileId[]> {
    let files: string[];
    try {
      files = await readdir(this.dir);
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
    return files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -'.json'.length)).filter(isProfileId);
  }

  /** Someone new, with an id nobody has had. */
  async create(name: string, colour: string, difficulty: Difficulty = NEW_PLAYERS_DIFFICULTY): Promise<Profile> {
    const id = `p${randomBytes(5).toString('hex')}`;
    return this.update(id, (p) => ({ ...p, name, colour, difficulty }));
  }

  /** Off the list. The save is renamed, never thrown away. */
  delete(id: ProfileId, now: number): Promise<void> {
    return this.inLine(id, async () => {
      const kept = path.join(this.dir, `${id}.deleted-${stamp(now)}.json`);
      await this.rename(this.file(id), kept);
      this.deleted.add(id);
      this.cache.delete(id);
      console.log(`[profiles] ${id} was deleted. Their save is kept as ${kept}`);
    });
  }

  /** Copies each save that can be read. A damaged one never replaces a good copy. */
  async backUp(): Promise<void> {
    for (const id of await this.ids()) {
      try {
        const text = await readFile(this.file(id), 'utf8');
        parseSave(text);
        await this.replace(`${this.file(id)}.bak`, text);
      } catch (error) {
        if (isMissing(error)) continue;
        console.error(`[profiles] could not back up the save for ${id}; any older copy is still there:`, error);
      }
    }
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
      if (isMissing(error)) return defaultProfile(id);
      throw new Error(`could not read the save for ${id}`, { cause: error });
    }
    try {
      return sanitiseProfile(parseSave(text), id);
    } catch (error) {
      console.error(`[profiles] the save for ${id} could not be read. If there's a good copy, it's in ${this.file(id)}.bak:`, error);
      this.inTheWay.add(id);
      await this.moveAside(id).catch((why: unknown) => console.error(`[profiles] nothing will be saved for ${id} until it can be moved aside:`, why));
      return defaultProfile(id);
    }
  }

  /** Keeps the broken file for a grown-up to look at; never deletes a save. */
  private async moveAside(id: ProfileId): Promise<void> {
    const kept = path.join(this.dir, `${id}.unreadable-${Date.now()}.json`);
    try {
      await this.rename(this.file(id), kept);
      console.error(`[profiles] kept it as ${kept}`);
    } catch (error) {
      // Somebody may have moved it by hand since.
      if (!isMissing(error)) throw error;
    }
    this.inTheWay.delete(id);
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
    return this.inLine(id, async () => {
      if (this.deleted.has(id)) throw new Error(`${id} has been deleted`);
      const [updated, result] = change(await this.load(id));
      await this.write(updated);
      this.cache.set(id, updated);
      return [updated, result];
    });
  }

  /** Runs a job once everything asked for this player before it is done. */
  private inLine<T>(id: ProfileId, job: () => Promise<T>): Promise<T> {
    const next = (this.queues.get(id) ?? Promise.resolve()).catch(() => {}).then(job);
    this.queues.set(id, next);
    return next;
  }

  /** Copies a save before it's started over. Throws if it can't, so that nothing is lost. */
  async keep(id: ProfileId, now: number): Promise<void> {
    await this.inLine(id, async () => {
      await this.load(id); // a damaged save is moved aside first
      let text: string;
      try {
        text = await readFile(this.file(id), 'utf8');
      } catch (error) {
        if (isMissing(error)) return; // never played: nothing to keep
        throw error;
      }
      const kept = path.join(this.dir, `${id}.before-starting-over-${stamp(now)}.json`);
      await this.replace(kept, text);
      console.log(`[profiles] ${id} is starting the whole game again. The old save is kept as ${kept}`);
    });
  }

  /** The whole game from the beginning, name kept. Call `keep` first. */
  startOver(id: ProfileId, now: number): Promise<Profile> {
    return this.update(id, (p) => startedOver(p, now));
  }

  private async write(profile: Profile): Promise<void> {
    if (this.inTheWay.has(profile.id)) await this.moveAside(profile.id);
    await mkdir(this.dir, { recursive: true });
    await this.replace(this.file(profile.id), `${JSON.stringify(profile, null, 2)}\n`);
  }

  private async replace(target: string, text: string): Promise<void> {
    const temp = `${target}.tmp-${process.pid}-${this.tempCounter++}`;
    const handle = await open(temp, 'w');
    try {
      await handle.writeFile(text, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await this.rename(temp, target);
  }
}

const stamp = (now: number) => new Date(now).toISOString().replace(/[:.]/g, '-');

const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    (error: unknown) => {
      if (isMissing(error)) return false;
      throw error;
    },
  );

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

/** Throws unless it's an object, as every save is: `null` and `7` are JSON too. */
function parseSave(text: string): object {
  const save: unknown = JSON.parse(text);
  if (typeof save !== 'object' || save === null || Array.isArray(save)) throw new Error('not a save');
  return save;
}
