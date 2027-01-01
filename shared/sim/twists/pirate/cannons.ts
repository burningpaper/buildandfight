/** The pirate ships' cannons (Pirate Cove). How they aim, warn and hit is in lobs.ts. */
import type { LevelLob } from '../../../level/types.ts';
import { lobAt, type HeightAt, type LobKind, type LobState } from '../lobs.ts';

export const CANNON = {
  /** From one shot to the next, seconds. */
  every: 6,
  warning: 1.4,
  flight: 1.5,
  arc: 6,
  ball: 0.45,
  blast: 1.7,
  damage: 15,
  shove: 4,
  shoveUp: 3,
  earshot: 40,
  says: { glow: 'cannonGlow', thrown: 'cannonFired', landed: 'cannonLanded' },
} as const satisfies LobKind & { every: number };

export const cannonAt = (cannon: LevelLob, time: number, heightAt: HeightAt): LobState => lobAt(cannon, CANNON, time, heightAt);
