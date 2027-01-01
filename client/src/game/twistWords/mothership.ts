/** What The Mothership says and sounds like: gravity pads, and what's ahead. */
import type { TwistWords } from './words.ts';

export const mothershipWords: TwistWords = {
  padAhead: { tip: { car: 'A gravity pad! Drive over it.', helicopter: 'A gravity pad! Fly into its light.', walker: 'A gravity pad! Walk over it.', seconds: 2.6 } },
  gravityUp: {
    sound: { sound: 'boing', gain: 0.9, pitch: 0.7 },
    tip: { car: "You're on the ceiling! The next pad brings you down.", seconds: 3 },
  },
  gravityDown: { sound: { sound: 'boing', gain: 0.9, pitch: 0.5 } },
  gravityLost: { sound: { sound: 'boing', gain: 0.9, pitch: 0.5 } },
  shaftAhead: { tip: { car: 'No floor! Take the ceiling.', helicopter: 'No floor! Stay up high.', seconds: 2.6 } },
  blinkingAhead: { tip: { car: 'Blinking pad! Lit: go up. Dark: stay down.', seconds: 3 } },
};
