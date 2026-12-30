/**
 * Recordings that take the place of the made sounds. Anything in `sounds/`
 * named after a sound (`explosion.m4a`) is packed into the game when it's
 * built, so `npm run play` is all it takes.
 */
import { SOUND_NAMES, type SoundName } from './recipes.ts';

const AUDIO_FILE = /\.(mp3|m4a|wav|aac)$/i;

const files = import.meta.glob<string>(['../../../sounds/*', '!**/*.md'], { query: '?url', import: 'default', eager: true });

export interface Recordings {
  urls: Partial<Record<SoundName, { file: string; url: string }>>;
  /** Files that don't match any sound, so a spelling mistake can be pointed out. */
  strays: string[];
}

export function matchRecordings(found: Record<string, string>): Recordings {
  const urls: Recordings['urls'] = {};
  const strays: string[] = [];
  for (const [path, url] of Object.entries(found)) {
    const file = path.split('/').at(-1)!;
    const stem = file.replace(/\.[^.]*$/, '').toLowerCase();
    const name = AUDIO_FILE.test(file) ? SOUND_NAMES.find((sound) => sound.toLowerCase() === stem) : undefined;
    if (name && !urls[name]) urls[name] = { file, url };
    else strays.push(file);
  }
  return { urls, strays };
}

export const RECORDINGS = matchRecordings(files);
