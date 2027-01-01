/**
 * Puts saves back as they were on another day, from the copies the game makes
 * (see dailyCopies.ts). Used as `npm run bring-back -- 2027-01-31 Sam`.
 *
 * It's for a bad day, so it's careful: the game must be stopped, because a
 * running one remembers the saves and would write its own over these. Every
 * copy is read before anything is changed, and whatever is about to be
 * replaced is kept first. So bringing back the wrong day can be put right too.
 */
import { copyFile, readFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { sameName, sanitiseProfile, type ProfileId } from '../shared/profile.ts';
import { copiedDays, copiesDir } from './dailyCopies.ts';
import { exists, parseSave, readSave, replaceFile, saveName, savesIn, stamp, type Writing } from './saveFiles.ts';

export interface BringBackOptions {
  dataDir: string;
  isGameRunning: () => Promise<boolean>;
  now?: () => number;
  say?: (line: string) => void;
  /** Swappable for tests of a full disk. */
  writing?: Writing;
}

/** A save in a day's copy. */
interface Copy {
  id: ProfileId;
  text: string;
  /** What they were called that day. */
  name: string;
  /** What they're called now, if they're still there and their save can be read. */
  nameNow: string | null;
}

/** Something a person can put right, said without a stack trace. */
class CannotBringBack extends Error {}

/** What the program should exit with: 0 if it did what was asked. */
export async function bringBack(args: string[], options: BringBackOptions): Promise<number> {
  const say = options.say ?? console.log;
  try {
    const [day, ...rest] = args;
    if (day === undefined) await listDays(options.dataDir, say);
    else await bringBackDay(day, rest.join(' ').trim(), options, say);
    return 0;
  } catch (error) {
    if (!(error instanceof CannotBringBack)) throw error;
    say(error.message);
    return 1;
  }
}

async function listDays(dataDir: string, say: (line: string) => void): Promise<void> {
  const days = await copiedDays(dataDir);
  if (days.length === 0) {
    say(`There are no copies yet in ${copiesDir(dataDir)}. The game makes one each day that it runs.`);
    return;
  }
  say(`The copies in ${copiesDir(dataDir)}, newest first:\n`);
  for (const day of days) say(`  ${day}  ${whoIsIn(await copiesFrom(dataDir, day, say))}`);
  say('\nTo bring back one player:  npm run bring-back -- <day> <name>');
  say('To bring back everybody:   npm run bring-back -- <day>');
}

async function bringBackDay(day: string, who: string, options: BringBackOptions, say: (line: string) => void): Promise<void> {
  const { dataDir, isGameRunning, now = Date.now, writing } = options;
  if (!(await copiedDays(dataDir)).includes(day)) {
    throw new CannotBringBack(`There's no copy for "${day}". To see the days there are: npm run bring-back`);
  }
  if (await isGameRunning()) {
    throw new CannotBringBack('The game is running. Stop it first, and then try again. Nothing was changed.');
  }
  const all = await copiesFrom(dataDir, day, say);
  const chosen = who === '' ? all : [theOneCalled(who, all, day)];
  if (chosen.length === 0) throw new CannotBringBack(`None of the saves from ${day} can be read. Nothing was changed.`);

  const when = stamp(now());
  // Everybody's is kept before anybody's is replaced: if one can't be, nothing has changed.
  for (const { id } of chosen) await keep(dataDir, id, when);
  for (const copy of chosen) {
    await replaceFile(path.join(dataDir, saveName(copy.id)), copy.text, writing);
    say(`${describe(copy)} is back as on ${day}.${copy.nameNow === null ? '' : ` What they had until now is kept in ${keptName(copy.id, when)}.`}`);
  }
  if (who === '') await sayWhoWasLeft(dataDir, all, day, say);
  say('\nDone. Start the game again, and reload the page on every iPad and phone.');
}

const keptName = (id: ProfileId, when: string): string => `${id}.before-bringing-back-${when}.json`;

/** Kept exactly as it is, even if it's damaged. Does nothing for somebody deleted since. */
async function keep(dataDir: string, id: ProfileId, when: string): Promise<void> {
  const current = path.join(dataDir, saveName(id));
  if (!(await exists(current))) return;
  const kept = path.join(dataDir, keptName(id, when));
  // It only gets its name once it's whole: a full disk could stop it halfway.
  await copyFile(current, `${kept}.tmp`);
  await rename(`${kept}.tmp`, kept);
}

/** By id, or by name: the one they had that day, or the one they have now. */
function theOneCalled(who: string, all: Copy[], day: string): Copy {
  const byId = all.find((copy) => copy.id === who);
  if (byId) return byId;
  const called = all.filter((copy) => sameName(copy.name, who) || (copy.nameNow !== null && sameName(copy.nameNow, who)));
  const [only] = called;
  if (!only) throw new CannotBringBack(`Nobody called "${who}" is in the copy for ${day}. These are: ${whoIsIn(all)}. Nothing was changed.`);
  if (called.length > 1) {
    throw new CannotBringBack(`"${who}" could be more than one player: ${whoIsIn(called)}. Use the part in brackets instead of the name. Nothing was changed.`);
  }
  return only;
}

async function copiesFrom(dataDir: string, day: string, say: (line: string) => void): Promise<Copy[]> {
  const folder = path.join(copiesDir(dataDir), day);
  const copies: Copy[] = [];
  for (const id of (await savesIn(folder)).sort()) {
    try {
      const text = await readSave(path.join(folder, saveName(id)));
      copies.push({ id, text, name: nameIn(text, id), nameNow: await nameNow(dataDir, id) });
    } catch (error) {
      say(`The copy of ${id} from ${day} can't be read, so it's left out: ${(error as Error).message}`);
    }
  }
  return copies;
}

const nameIn = (text: string, id: ProfileId): string => sanitiseProfile(parseSave(text), id).name;

async function nameNow(dataDir: string, id: ProfileId): Promise<string | null> {
  const file = path.join(dataDir, saveName(id));
  if (!(await exists(file))) return null;
  try {
    return nameIn(await readFile(file, 'utf8'), id);
  } catch {
    // Damaged: that's just the day for bringing one back, and the id will do for a name.
    return id;
  }
}

function describe({ id, name, nameNow }: Copy): string {
  const renamed = nameNow !== null && nameNow !== id && nameNow !== name;
  return renamed ? `${name} (${id}, now called ${nameNow})` : `${name} (${id})`;
}

const whoIsIn = (copies: Copy[]): string => copies.map(describe).join(', ') || 'nobody';

/** Somebody who started playing after that day isn't in the copy, and keeps what they have. */
async function sayWhoWasLeft(dataDir: string, all: Copy[], day: string, say: (line: string) => void): Promise<void> {
  for (const id of await savesIn(dataDir)) {
    if (!all.some((copy) => copy.id === id)) say(`${await nameNow(dataDir, id)} (${id}) isn't in the copy for ${day}, and was left alone.`);
  }
}
