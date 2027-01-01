/** What Crystal Caverns says and sounds like. */
import type { TwistWords } from './words.ts';

export const crystalCavernsWords: TwistWords = {
  cartsAhead: { tip: { car: 'Mine carts! Drive on!', helicopter: 'Fly over the chasm!', walker: 'Mine carts! Walk on!', seconds: 2.4 } },
  allAboard: { sound: { sound: 'clang', gain: 0.35, pitch: 0.8 }, tip: { car: 'Hold on tight!', seconds: 1.8 } },
  spikeLoose: { sound: { sound: 'ting', gain: 0.5, pitch: 0.7 }, tip: { car: 'Spikes fall! Keep clear!', seconds: 2 } },
  spikeBroke: { sound: { sound: 'crash', gain: 0.3, pitch: 1.5 } },
  spikeHit: { sound: { sound: 'clang', gain: 0.6, pitch: 1.3 } },
};
