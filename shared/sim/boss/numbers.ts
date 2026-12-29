/**
 * Clankosaurus in numbers: its size, its health and its attacks (spec §8,
 * made harder: decided 2026-12-29). Metres, seconds, and health points out
 * of a player's 100.
 */

/** Metres per unit of boss.svg (600 × 490): the drawing is 4.8 m tall. */
const M = 4.8 / 490;
/** The drawing's x that stands on the boss's own x. The drawing faces left. */
const MIDDLE = 290;
/** A point of the drawing as metres ahead of the boss's middle, and up from the ground. */
const at = (x: number, y: number) => ({ ahead: (MIDDLE - x) * M, up: (490 - y) * M });

export const BOSS_ART = { metresPerUnit: M, middle: MIDDLE, height: 490 } as const;

export const BOSS = {
  height: 4.8,
  /** The core in its chest, and the shield over it. */
  core: { ...at(330, 272), radius: 0.75 },
  mouth: at(20, 100),
  /** The solid part, which cars can't drive through while it stands. */
  body: { ahead: 1.4, behind: 1.4, height: 4 },
  /** Where a drill bites: the front leg. */
  leg: { ahead: 1.5, behind: 0, height: 1.7 },

  health: 900,
  /** Times the health against two: more than the robots get, or the fight is over in under two minutes. */
  togetherHealth: 2.6,
  shieldHealth: 100,
  coreOpenSeconds: 8,
  shellOnShield: 4,
  shellOnCore: 10,
  drillPerSecond: 40,

  /** Rest between one attack ending and the next warning. */
  rest: 3.4,
  /** The same, once it is below half health. Never under 2.5 (spec §8). */
  angryRest: 2.6,
  /** Before its first attack, so there's time to look at it. */
  firstRest: 3,
  /** Closer than this, it stomps or swings; further off, it spits or charges. */
  nearM: 9,
} as const;

export type BossAttack = 'stomp' | 'spit' | 'sweep' | 'charge' | 'roar';

/** How long each attack warns before it can hurt. */
export const WARNING: Record<BossAttack, number> = { stomp: 1.5, spit: 1, sweep: 1.2, charge: 1.5, roar: 1.5 };

/** The shockwave runs along the ground from its front foot. */
export const STOMP = { speed: 9, length: 7, width: 0.8, height: 0.6, damage: 25, shove: 5, shoveUp: 4 } as const;

/** Three lumps of scrap at where you were when its jaw opened. */
export const SPIT = {
  radius: 0.35,
  gravity: 9,
  /** How much further apart the outer lumps come down, metres. */
  spread: 1.6,
  speed: 11,
  leastSeconds: 0.7,
  mostSeconds: 1.5,
  /** Landing beside a car hurts it too, this close. */
  splash: 0.7,
  damage: 16,
  lifeSeconds: 5,
} as const;

/** The tail, swung low behind it while its back is turned. */
export const SWEEP = { seconds: 0.5, reach: 6.5, height: 1.8, damage: 28, shove: 9, shoveUp: 4 } as const;

export const CHARGE = {
  acceleration: 14,
  speed: 13,
  damage: 35,
  shove: 6,
  shoveUp: 7,
  stunSeconds: 4,
  /** Then it plods back to its own end. */
  walkSpeed: 4.5,
} as const;
