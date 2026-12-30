/**
 * Makes the sounds away from the page, in a worker. The biggest takes long
 * enough that making it on the page would swallow a tap, and it all happens
 * right after the first tap, when there's a menu to use.
 */
import { level } from './loudness.ts';
import { RECIPES, SOUND_NAMES, type SoundName } from './recipes.ts';
import { SAMPLE_RATE } from './sketch.ts';

export interface MadeSound {
  name: SoundName;
  samples: Float32Array<ArrayBuffer>;
}

export function makeSound(name: SoundName): MadeSound {
  return { name, samples: level(RECIPES[name].make().samples, SAMPLE_RATE) };
}

/** Gives `onMade` each sound as it's ready, and settles after the last. */
export async function makeSounds(onMade: (sound: MadeSound) => void): Promise<void> {
  try {
    await makeInWorker(onMade);
  } catch (error) {
    console.warn('[sound] making the sounds on the page instead:', error);
    for (const name of SOUND_NAMES) {
      onMade(makeSound(name));
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
}

function makeInWorker(onMade: (sound: MadeSound) => void): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL('./soundWorker.ts', import.meta.url), { type: 'module' });
    let left = SOUND_NAMES.length;
    worker.onmessage = ({ data }: MessageEvent<MadeSound>) => {
      onMade(data);
      left -= 1;
      if (left > 0) return;
      worker.terminate();
      resolve();
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || 'the sound worker could not start'));
    };
  });
}
