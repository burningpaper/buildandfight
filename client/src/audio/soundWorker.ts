/** Runs in a worker: makes every sound once and sends each back as it's ready. */
import { SOUND_NAMES } from './recipes.ts';
import { makeSound, type MadeSound } from './soundMaker.ts';

/** The one thing used here of a worker's own scope, which TypeScript takes for a page. */
const page = self as unknown as { postMessage(sound: MadeSound, handOver: Transferable[]): void };

for (const name of SOUND_NAMES) {
  const sound = makeSound(name);
  page.postMessage(sound, [sound.samples.buffer]);
}
