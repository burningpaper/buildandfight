/** What Castle Siege says and sounds like: drawbridges, gatehouses and fireballs. */
import type { TwistWords } from './words.ts';

export const castleSiegeWords: TwistWords = {
  bridgeAhead: { tip: { car: 'Drawbridge ahead! Green lamp: go! Red lamp: wait!' } },
  bridgeBell: { sound: { sound: 'warning', gain: 0.45, pitch: 1.5 } },
  bridgeFalling: { sound: { sound: 'clang', gain: 0.35, pitch: 0.6 } },
  bridgeDown: { sound: { sound: 'thud', gain: 0.8, pitch: 0.7 } },
  tooHigh: { tip: { car: 'Fly lower, through the gate!' } },
  catapultLoads: {
    sound: { sound: 'warning', gain: 0.5, pitch: 0.8 },
    tip: { car: 'Fireball! Get off the red cross!', helicopter: 'Fireball! Fly out of its way!' },
  },
  fireballThrown: { sound: { sound: 'catapult', gain: 0.8, pitch: 0.7 } },
  fireballLanded: { sound: { sound: 'blast', gain: 0.6, pitch: 0.9 } },
  splashed: { tip: { car: 'In the moat! Back to the flag.' } },
};
