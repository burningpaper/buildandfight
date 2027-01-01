/** What Spooky Manor says and sounds like. */
import type { TwistWords } from './words.ts';

export const spookyManorWords: TwistWords = {
  floorAhead: { tip: { car: "Creaky floor! Don't stop!", helicopter: 'Creaky floor! Fly over it!', seconds: 2.4 } },
  creak: { sound: { sound: 'thud', gain: 0.45, pitch: 1.7 } },
  gaveWay: { sound: { sound: 'crash', gain: 0.35, pitch: 0.8 } },
  fellIn: { tip: { car: 'Whee! Drive on and out!', helicopter: 'Fly up and out!', walker: 'Whee! Walk on and out!' } },
  lampLit: { sound: { sound: 'ting', gain: 0.35, pitch: 1.3 }, tip: { car: 'Lamps light up as you pass!', seconds: 2 } },
  thunder: { sound: { sound: 'explosion', gain: 0.16, pitch: 0.5 } },
};
