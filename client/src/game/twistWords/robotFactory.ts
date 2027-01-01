/** What Robot Factory says and sounds like: conveyor belts, and big presses. */
import type { TwistWords } from './words.ts';

export const robotFactoryWords: TwistWords = {
  onBelt: {
    tip: {
      car: 'A moving belt! The arrows show which way it goes.',
      helicopter: 'Moving belts! Land on one for a ride.',
      walker: 'A moving belt! The arrows show which way it goes.',
    },
  },
  beltTurning: { sound: { sound: 'warning', gain: 0.35, pitch: 1.5 }, tip: { car: 'Blinking lamps! The belt is about to turn round.' } },
  crateSmashed: { sound: { sound: 'crash', gain: 0.6, pitch: 1.3 } },
  pressWarning: {
    sound: { sound: 'warning', gain: 0.5, pitch: 0.7 },
    tip: { car: 'A big press! Wait for it to thump, then go.', helicopter: 'A big press! Fly through when it goes up.' },
  },
  pressLanded: { sound: { sound: 'stomp', gain: 0.8, pitch: 0.7 }, shake: 0.12 },
  squashed: { sound: { sound: 'boing', gain: 0.9 }, tip: { car: 'Flat as a pancake! Presses squash robots too.' } },
};
