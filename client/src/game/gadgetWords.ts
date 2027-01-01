/** What the gadgets say and sound like, by gadget and by what it reports (GadgetEvent.what). */
import type { GadgetId } from '../../../shared/sim/gadgets/index.ts';
import type { TwistWords } from './twistWords/words.ts';

export const GADGET_WORDS: Record<GadgetId, TwistWords> = {
  ghost: { ghost: { sound: { sound: 'freeze', gain: 0.8, pitch: 0.8 }, tip: { car: "You're a ghost! Nothing can hurt you!", seconds: 1.8 } } },
  lamp: {},
  helper: {},
  rewind: {},
  ram: {},
  flip: {},
  hull: {},
};
