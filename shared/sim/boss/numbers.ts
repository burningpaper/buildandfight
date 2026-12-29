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
  /** And the shield: two players' shells land on it at once. */
  togetherShield: 2,
  shieldHealth: 160,
  coreOpenSeconds: 8,
  /**
   * The shield also slams shut once the core has lost this share of its full
   * health. Without it, two cannons won in a minute: every extra shell counted
   * twice, on the shield and on the core.
   */
  mostPerOpening: 1 / 8,
  shellOnShield: 4,
  shellOnCore: 10,
  drillPerSecond: 40,

  /** Rest between one attack ending and the next warning. */
  rest: 2.8,
  /** The same, once it is below half health. Never under 2.5 (spec §8). */
  angryRest: 2.5,
  /** Before its first attack, so there's time to look at it. */
  firstRest: 3,
  /** Closer than this, it stomps or swings; further off, it spits or charges. */
  nearM: 9,
} as const;

export type BossAttack = 'stomp' | 'spit' | 'sweep' | 'charge' | 'roar';

/** How long each attack warns before it can hurt. */
export const WARNING: Record<BossAttack, number> = { stomp: 1.5, spit: 1, sweep: 1.2, charge: 1.5, roar: 1.5 };

/** The shockwave runs along the ground from its front foot. */
export const STOMP = { speed: 9, length: 7, width: 0.8, height: 0.6, damage: 34, shove: 5, shoveUp: 4 } as const;

/**
 * Lumps of scrap at where you were when its jaw opened: three, or
 * five once it's angry. Too heavy for a shield on the nose to
 * stop outright, or hovering behind one was a fight without a scratch.
 */
export const SPIT = {
  radius: 0.35,
  gravity: 9,
  /** How much further apart the outer lumps come down, metres. */
  spread: 1.6,
  /** Five come down wider apart, so they can't all land on one car. */
  wideSpread: 2.4,
  speed: 11,
  leastSeconds: 0.7,
  mostSeconds: 1.5,
  /** Landing beside a car hurts it too, this close. */
  splash: 0.7,
  damage: 18,
  lumps: 3,
  moreLumps: 5,
  lifeSeconds: 5,
} as const;

/** The tail, swung low behind it while its back is turned. */
export const SWEEP = { seconds: 0.5, reach: 6.5, height: 1.8, damage: 38, shove: 9, shoveUp: 4 } as const;

export const CHARGE = {
  acceleration: 14,
  speed: 13,
  damage: 50,
  shove: 6,
  shoveUp: 7,
  stunSeconds: 4,
  /** Then it plods back to its own end. */
  walkSpeed: 4.5,
} as const;
