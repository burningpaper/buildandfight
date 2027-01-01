/** What the gadgets say and sound like, by gadget and by what it reports (GadgetEvent.what). */
import type { GadgetId } from '../../../shared/sim/gadgets/index.ts';
import type { TwistWords } from './twistWords/words.ts';

export const GADGET_WORDS: Record<GadgetId, TwistWords> = {
  ghost: { ghost: { sound: { sound: 'freeze', gain: 0.8, pitch: 0.8 }, tip: { car: "You're a ghost! Nothing can hurt you!", seconds: 1.8 } } },
  lamp: { flash: { sound: { sound: 'ting', gain: 0.6, pitch: 1.5 }, tip: { car: "Flash! The robots can't see!", seconds: 1.8 } } },
  helper: { zap: { sound: { sound: 'laser', gain: 0.35, pitch: 1.7 }, tip: { car: 'Your helper bot zaps robots that come close!' } } },
  rewind: { rewound: { sound: { sound: 'rewind' }, tip: { car: 'Rewind! Back three seconds!', seconds: 1.8 } } },
  ram: { rammed: { sound: { sound: 'crash', pitch: 0.7 }, shake: 0.08, tip: { car: 'Bash! Back up, and run at them again!', helicopter: 'Bash! Fly back, and charge again!' } } },
  flip: { light: { sound: { sound: 'boing', gain: 0.8, pitch: 0.55 }, tip: { car: 'Light as a feather! Try it on a ramp.', helicopter: 'Light as a feather! Up you zoom.', seconds: 2 } } },
  hull: { afloat: { sound: { sound: 'bubbles' }, tip: { car: 'Your boat floats! Drive across the water.' } } },
};
