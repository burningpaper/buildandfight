/** One thing a twist or a gadget can report: what it sounds like, and what it tells the player the first time. */
import type { Cue } from '../../audio/cues.ts';

export interface TwistWord {
  sound?: Omit<Cue, 'at'>;
  /** Said every time, as it puts you back at the flag. */
  putBack?: string;
  /** How hard it shakes the screen, metres. */
  shake?: number;
  /** Said once in a drive. Advice that doesn't suit a flyer or a walker has its own words. */
  tip?: { car: string; helicopter?: string; walker?: string; seconds?: number };
}

export type TwistWords = Record<string, TwistWord | undefined>;
