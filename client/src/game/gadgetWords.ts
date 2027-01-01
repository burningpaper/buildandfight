/** What the gadgets say and sound like, by gadget and by what it reports (GadgetEvent.what). */
import type { GadgetId } from '../../../shared/sim/gadgets/index.ts';
import type { TwistWords } from './twistWords/words.ts';

export const GADGET_WORDS: Record<GadgetId, TwistWords> = {
  ghost: { ghost: { sound: { sound: 'freeze', gain: 0.8, pitch: 0.8 }, tip: { car: "You're a ghost! Nothing can hurt you!", seconds: 1.8 } } },
  lamp: { flash: { sound: { sound: 'ting', gain: 0.6, pitch: 1.5 }, tip: { car: "Flash! The robots can't see!", seconds: 1.8 } } },
  helper: { zap: { sound: { sound: 'laser', gain: 0.35, pitch: 1.7 }, tip: { car: 'Your helper bot zaps robots that come close!' } } },
  rewind: {},
  ram: {},
  flip: {},
  hull: { afloat: { sound: { sound: 'bubbles' }, tip: { car: 'Your boat floats! Drive across the water.' } } },
};
