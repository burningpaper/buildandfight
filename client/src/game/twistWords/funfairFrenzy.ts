/** What Funfair Frenzy says and sounds like: loops, bumper cars, hammers and the big wheel. */
import type { TwistWords } from './words.ts';

export const funfairFrenzyWords: TwistWords = {
  loopAhead: {
    tip: {
      car: 'Loop the loop! Hold right and go fast!',
      helicopter: 'Loop the loop! Fly low and fast to ride it.',
      walker: 'Loop the loop! Run at it as fast as you can!',
    },
  },
  loopIn: { sound: { sound: 'catapult', gain: 0.6, pitch: 0.8 } },
  loopRound: { sound: { sound: 'fenceDown', gain: 0.7, pitch: 1.3 } },
  loopMissed: {
    sound: { sound: 'boing', gain: 0.6, pitch: 0.6 },
    tip: { car: 'Faster! Take a run-up!', helicopter: 'Faster! Take a run-up!', walker: 'Faster! Take a run-up!' },
  },
  bumpersAhead: { tip: { car: 'Bumper cars! They bump you about.', helicopter: 'Bumper cars! Fly over, or get bumped.' } },
  bump: { sound: { sound: 'boing', gain: 0.8 }, shake: 0.06 },
  hammerAhead: {
    tip: {
      car: 'Mind the hammer! Stop on the star to ring the bell.',
      helicopter: 'Mind the hammer! Land on the star to ring the bell.',
      walker: 'Mind the hammer! Stand on the star to ring the bell.',
      seconds: 5,
    },
  },
  slam: { sound: { sound: 'stomp', gain: 0.6, pitch: 0.9 }, shake: 0.08 },
  whee: { sound: { sound: 'catapult', gain: 0.8, pitch: 1.3 } },
  ding: { sound: { sound: 'health', pitch: 1.6 }, tip: { car: 'Ding! You rang the bell!' } },
  wheelAhead: { tip: { car: 'The big wheel lifts you up. Keep going right!', helicopter: 'Fly up, or ride the big wheel!' } },
};
