/**
 * Big Grudge in numbers: a monster truck (design: "Second boss"). Pop a tyre
 * and he slumps, and the red engine on his bonnet can be hurt until he has
 * pumped it up again. He's met sooner than Clankosaurus, so he's a little
 * easier. Metres, seconds, and health points out of a player's 100.
 */
import type { BossSpec } from './spec.ts';
import { BOSS, CHARGE, PACE, POUNCE, SPIT, STOMP, SWEEP } from './numbers.ts';

/** Metres per unit of the drawing (1194 wide; the ground at y 645), and the x that stands on his own. It faces left. */
export const GRUDGE_ART = { metresPerUnit: 0.0098, middle: 914, ground: 645 } as const;
const at = (x: number, y: number) => ({ ahead: (GRUDGE_ART.middle - x) * GRUDGE_ART.metresPerUnit, up: (GRUDGE_ART.ground - y) * GRUDGE_ART.metresPerUnit });

export const GRUDGE_WHEEL = { front: at(755, 539), back: at(1073, 539), radius: 1.04 } as const;

export const BIG_GRUDGE: BossSpec = {
  ...BOSS,
  kind: 'big-grudge',
  height: 4.2,
  core: { ...at(760, 275), radius: 0.7 },
  shieldAt: { ahead: GRUDGE_WHEEL.front.ahead, up: GRUDGE_WHEEL.front.up, radius: 0.95 },
  slump: 0.45,
  limp: 0.45,
  // The dirt comes off his back wheels.
  mouth: { ahead: -2.4, up: 1 },
  body: { ahead: 2.7, behind: 2.7, height: 3.3 },
  // A drill or a saw bites either tyre.
  leg: { ahead: 2.7, behind: 2.7, height: 2 },
  health: 720,
  // More than Clankosaurus has: friends can all bite the same tyre at once.
  togetherHealth: [1, 3.7, 6.6],
  shieldHealth: 130,
  nearM: 7.5,
  roars: false,
  throwsBackwards: true,
  warning: { charge: 1.5, pounce: 1.2, spit: 1.1, snap: 1.2, flame: 1.6 },
  near: ['snap', 'spit', 'snap', 'pounce'],
  far: ['charge', 'spit', 'pounce'],
  above: ['flame', 'spit'],
  // On a flat tyre he can't get up any speed.
  nearWhenOpen: ['snap', 'spit'],
  farWhenOpen: ['spit'],
  stomp: STOMP,
  spit: { ...SPIT, damage: 12, moreLumps: 5 },
  sweep: SWEEP,
  charge: { ...CHARGE, damage: 42 },
  pace: { ...PACE, speed: 5 },
  pounce: { ...POUNCE, height: 3.2, damage: 38 },
  snap: { seconds: 0.4, reach: 2.2, height: 2.2, damage: 28, shove: 8, shoveUp: 4 },
  flame: { seconds: 0.9, reach: 1.8, from: 3.4, damage: 30, shove: 5, shoveUp: 2 },
};
