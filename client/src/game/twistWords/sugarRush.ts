/** What Sugar Rush says and sounds like. */
import type { TwistWords } from './words.ts';

export const sugarRushWords: TwistWords = {
  jellyAhead: { tip: { car: 'Jelly! Drive on and bounce!', helicopter: 'Jelly! Touch it to bounce up!', walker: 'Jelly! Walk on and bounce!' } },
  riverAhead: { tip: { car: 'Chocolate river! Bounce across!', helicopter: 'Chocolate river! Fly over, eat doughnuts!' } },
  toffeeAhead: { tip: { car: 'Sticky toffee! Jump over it!', helicopter: 'Sticky toffee! Don’t land on it!' } },
  bounce: { sound: { sound: 'boing', gain: 0.8 } },
  bigBounce: { sound: { sound: 'boing', gain: 1.1, pitch: 0.8 }, tip: { car: 'Big bounce!', seconds: 1.4 } },
  toffee: { sound: { sound: 'squirt', gain: 0.7, pitch: 0.7 }, tip: { car: 'Stuck in toffee! Keep going!', helicopter: 'Stuck in toffee! Fly up!' } },
  rollsOver: { tip: { car: 'Toffee can’t stop you!' } },
  doughnut: { sound: { sound: 'pop', pitch: 1.3 }, tip: { car: 'Yum! Doughnuts make you better!' } },
  splashed: { tip: { car: 'Splosh! Back to the flag.' } },
};
