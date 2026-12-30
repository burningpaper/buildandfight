/**
 * Clankosaurus in numbers: its size, its health and its attacks (spec §8,
 * made harder: decided 2026-12-29). Metres, seconds, and health points out
 * of a player's 100.
 */
import type { ForPlayers } from '../howMany.ts';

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
  /** Times the health against one, two and three: more than the robots get, or the fight is over in under two minutes. */
  togetherHealth: [1, 2.6, 4.2] as ForPlayers,
  /** And the shield: everyone's shells land on it at once. */
  togetherShield: [1, 2, 3] as ForPlayers,
  shieldHealth: 160,
  coreOpenSeconds: 8,
  /**
   * The shield also slams shut once the core has lost this share of its full
   * health. Without it, two cannons won in a minute: every extra shell counted
   * twice, on the shield and on the core.
   */
  mostPerOpening: 1 / 8,
  /**
   * With its shield up again it mends: this much of what the last opening
   * cost it, no more, so a slow player still gets there. It starts after a
   * moment, at this share of its full health a second.
   */
  mendShare: 0.25,
  mendAfter: 1.5,
  mendPerSecond: 0.005,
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

/** Everything any boss does. Which of them a boss does, and when, is on its data sheet (spec.ts). */
export type BossAttack = 'stomp' | 'spit' | 'sweep' | 'charge' | 'roar' | 'pounce' | 'snap' | 'flame';

/** How long each attack warns before it can hurt. */
export const WARNING = { stomp: 1.5, spit: 1, sweep: 1.2, charge: 1.5, roar: 1.5, pounce: 1.2 } as const;

/** The shockwave runs along the ground from its front foot. */
export const STOMP = { speed: 9, length: 7, width: 0.8, height: 0.6, damage: 34, shove: 5, shoveUp: 4 } as const;

/**
 * Lumps of scrap at where you'll be if you carry on as you are: three, or
 * five once it's angry. It follows you until the last moment, so what saves
 * you is changing your mind late: stop, or turn back. Too heavy for a shield on the nose to
 * stop outright, or hovering behind one was a fight without a scratch.
 */
export const SPIT = {
  radius: 0.35,
  gravity: 9,
  /** How much further apart the outer lumps come down, metres. */
  spread: 1.6,
  /** Five come down wider apart, so they can't all land on one car. */
  wideSpread: 2.4,
  speed: 14,
  leastSeconds: 0.65,
  mostSeconds: 1.3,
  /** Landing beside a car hurts it too, this close. */
  splash: 0.7,
  damage: 15,
  lumps: 3,
  moreLumps: 5,
  lifeSeconds: 5,
  /** It stops following you this long before it spits. */
  lockSeconds: 0.7,
  /** Spits in one go; the second only warns this long. */
  volleys: 2,
  againSeconds: 0.75,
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
} as const;

/** Between attacks it paces about, never standing where you last aimed. */
export const PACE = { speed: 4.5, /** Where on its stretch of flat ground it goes next, 0 to 1, in turn. */ spots: [0.15, 0.85, 0.45, 1, 0] } as const;

/**
 * A leap at whoever is keeping their distance. It comes down on flat ground
 * only, so the dip is safe from its feet and from the shockwave they make.
 */
export const POUNCE = { seconds: 0.9, height: 3.6, lockSeconds: 0.45, damage: 45, shove: 7, shoveUp: 6 } as const;
