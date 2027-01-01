/**
 * The small jobs that everything touching the saves shares: which files are
 * saves, whether one can be read, and how to write one so that it's never
 * left half done.
 */
import { access, open, readFile, readdir, rename as renameFile, rm } from 'node:fs/promises';
import { isProfileId, type ProfileId } from '../shared/profile.ts';

/** The two steps of a write. Swappable for tests of a full disk or a crash. */
export interface Writing {
  write: (file: string, text: string) => Promise<void>;
  rename: (from: string, to: string) => Promise<void>;
}

const REAL_WRITING: Writing = { write: writeThrough, rename: renameFile };
let tempCounter = 0;

/**
 * All or nothing: the text goes to a temporary file, is flushed to disk, then
 * renamed over the real one. If that fails, what was there is still there.
 */
export async function replaceFile(target: string, text: string, { write, rename }: Writing = REAL_WRITING): Promise<void> {
  const temp = `${target}.tmp-${process.pid}-${tempCounter++}`;
  try {
    await write(temp, text);
    await rename(temp, target);
  } catch (error) {
    // Half a file is no use to anybody, and on a full disk it's in the way of the next try.
    await rm(temp, { force: true }).catch((why: unknown) => console.warn(`[saves] could not clear away ${temp}:`, why));
    throw error;
  }
}

/** Resolves once it's on the disk itself, and not just on its way there. */
export async function writeThrough(file: string, text: string): Promise<void> {
  const handle = await open(file, 'w');
  try {
    await handle.writeFile(text, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
}

export const saveName = (id: ProfileId): string => `${id}.json`;

/** Whose saves are in this folder. Anything else in it, folders too, is passed over. */
export async function savesIn(dir: string): Promise<ProfileId[]> {
  let files: string[];
  try {
    files = await readdir(dir);
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
  return files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -'.json'.length)).filter(isProfileId);
}

/** A save's text, exactly as it is. Throws if it's damaged, so that it's never copied over a good one. */
export async function readSave(file: string): Promise<string> {
  const text = await readFile(file, 'utf8');
  parseSave(text);
  return text;
}

/** Throws unless it's an object, as every save is: `null` and `7` are JSON too. */
export function parseSave(text: string): object {
  const save: unknown = JSON.parse(text);
  if (typeof save !== 'object' || save === null || Array.isArray(save)) throw new Error('not a save');
  return save;
}

/** A moment, as part of a file's name. */
export const stamp = (now: number): string => new Date(now).toISOString().replace(/[:.]/g, '-');

export const isMissing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT';

export const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    (error: unknown) => {
      if (isMissing(error)) return false;
      throw error;
    },
  );
