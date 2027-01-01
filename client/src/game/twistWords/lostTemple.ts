/** What Lost Temple says and sounds like. */
import type { TwistWords } from './words.ts';

export const lostTempleWords: TwistWords = {
  pitAhead: { tip: { car: 'Spikes! Go fast and jump!', helicopter: 'Spikes! Stay up high!', walker: 'Spikes! Jump over!', seconds: 2.6 } },
  rumble: {
    sound: { sound: 'robotBoom', pitch: 0.45, gain: 0.9 },
    shake: 0.07,
    tip: { car: 'A giant boulder! Drive, drive, drive!', helicopter: 'A giant boulder! Fly, fly, fly!', walker: 'A giant boulder! Run, run, run!', seconds: 3 },
  },
  landed: { sound: { sound: 'stomp', pitch: 0.55, gain: 1.3 }, shake: 0.14 },
  rolling: { sound: { sound: 'thud', pitch: 0.5, gain: 0.8 }, shake: 0.03 },
  dip: { tip: { car: 'Too slow? Hide in the dip!', helicopter: 'Too slow? Fly down in the dip!', seconds: 2.6 } },
  gate: { sound: { sound: 'crash', pitch: 0.75 }, shake: 0.08 },
  caught: { sound: { sound: 'crash', pitch: 0.6, gain: 1.2 }, shake: 0.12 },
  pit: { sound: { sound: 'thud', pitch: 0.45, gain: 1.2 }, shake: 0.08 },
  smashed: { sound: { sound: 'explosion', pitch: 0.8, gain: 0.8 }, shake: 0.14 },
  spikes: { sound: { sound: 'boing', pitch: 0.8 }, putBack: 'Spikes! Back to the flag.' },
};
