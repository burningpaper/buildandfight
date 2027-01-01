/**
 * Brings a copy of everybody's save from the internet to this computer:
 * `npm run fetch-saves`. Changes nothing there, and nothing in data/ here. It's
 * for the day the host itself is the trouble.
 *
 * They go in a folder of their own in fetched-saves/, and each is read before
 * this says it worked. To play with them: `DATA_DIR=fetched-saves/<which> npm run play`.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseSave, readSave, saveName, savesIn, stamp } from '../../server/saveFiles.ts';
import { sanitiseProfile } from '../../shared/profile.ts';
import { CannotDoThat, asCommand, run as realRun, type Run } from './run.ts';

export const FETCHED = 'fetched-saves';

export async function fetchSaves(into: string, now: number, run: Run, say: (line: string) => void = console.log): Promise<string> {
  const folder = path.join(into, stamp(now));
  await mkdir(into, { recursive: true });
  await run.ask('fly', ['ssh', 'sftp', 'get', '-q', '--recursive', '/data', folder]);
  const names: string[] = [];
  for (const id of (await savesIn(folder)).sort()) {
    try {
      names.push(sanitiseProfile(parseSave(await readSave(path.join(folder, saveName(id)))), id).name);
    } catch (error) {
      throw new CannotDoThat(`The save for ${id} came down damaged. Try again. ${(error as Error).message}`);
    }
  }
  if (names.length === 0) throw new CannotDoThat(`No saves came down. What did is in ${folder}.`);
  say(`\n  ${names.length} ${names.length === 1 ? 'save' : 'saves'}, all in one piece, in ${folder}:\n  ${names.join(', ')}\n`);
  return folder;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await asCommand(async () => void (await fetchSaves(FETCHED, Date.now(), realRun)));
