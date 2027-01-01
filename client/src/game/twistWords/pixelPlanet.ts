/** What Pixel Planet says and sounds like: springs, and what's in the power-up boxes. */
import type { TwistWords } from './words.ts';

export const pixelPlanetWords: TwistWords = {
  boxAhead: {
    tip: {
      car: 'A power box! Drive on the spring to bump it!',
      helicopter: 'A power box! Fly up and bump it!',
      walker: 'A power box! Walk on the spring to bump it!',
    },
  },
  pitAhead: {
    tip: {
      car: 'A big gap! Springs throw you across!',
      helicopter: 'A big gap! Fly across!',
    },
  },
  spring: { sound: { sound: 'boing', gain: 0.8, pitch: 1.3 } },
  heart: { sound: { sound: 'health' }, tip: { car: 'A heart! You feel better!' } },
  bolt: { sound: { sound: 'coin', pitch: 0.75 }, tip: { car: 'Lightning! Your guns are super quick!' } },
  star: { sound: { sound: 'coin', pitch: 1.25 }, tip: { car: 'Star power! Nothing can hurt you!' } },
  coins: { sound: { sound: 'coin' }, tip: { car: 'Coins! Hooray!', seconds: 1.4 } },
};
