/** The castle's catapults. How they aim, warn and hit is in lobs.ts: here is only what a fireball is like. */
import type { LobKind } from '../lobs.ts';

export const CATAPULT = {
  /** From one fireball to the next, seconds. */
  every: 6,
  warning: 1.5,
  flight: 1.7,
  /** High enough to cross where helicopters fly, on its way up and on its way down. */
  arc: 5,
  ball: 0.6,
  blast: 1.8,
  damage: 17,
  shove: 4,
  shoveUp: 3,
  earshot: 40,
  says: { glow: 'catapultLoads', thrown: 'fireballThrown', landed: 'fireballLanded' },
} as const satisfies LobKind & { every: number };
