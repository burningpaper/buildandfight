/** The words and the sound for something a twist or a gadget reported. */
import type { LevelId } from '../../../../shared/level/levels.ts';
import type { GadgetEvent } from '../../../../shared/sim/gadgets/index.ts';
import type { TwistEvent } from '../../../../shared/sim/twists/index.ts';
import { GADGET_WORDS } from '../gadgetWords.ts';
import { twistWords } from './index.ts';
import type { TwistWord } from './words.ts';

export const wordFor = (event: TwistEvent | GadgetEvent, level: LevelId): TwistWord | undefined => (event.type === 'gadget' ? GADGET_WORDS[event.gadget] : twistWords(level))[event.what];
