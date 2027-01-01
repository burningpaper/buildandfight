/** What Pirate Cove says and sounds like: a tilting deck, cannons and rolling barrels. */
import type { TwistWords } from './words.ts';

export const pirateCoveWords: TwistWords = {
  aboard: {
    tip: {
      car: 'The ship tips with the waves. You roll downhill!',
      helicopter: 'The ship tips with the waves! Mind the cannonballs.',
      walker: 'The ship tips with the waves. Walk uphill!',
    },
  },
  cannonGlow: {
    sound: { sound: 'warning', gain: 0.5, pitch: 0.8 },
    tip: { car: 'Pirate cannon! Get off the red cross!', helicopter: 'Pirate cannon! Fly out of its way!' },
  },
  cannonFired: { sound: { sound: 'cannon', gain: 0.8, pitch: 0.6 } },
  cannonLanded: { sound: { sound: 'blast', gain: 0.6, pitch: 0.8 } },
  barrelBurst: { sound: { sound: 'crash' }, tip: { car: 'Shoot the barrels, or hop over them!', helicopter: 'Shoot the barrels!' } },
  barrelShot: { sound: { sound: 'crash', gain: 0.6, pitch: 1.3 } },
  splashed: { tip: { car: 'Man overboard! Back to the flag.' } },
};
