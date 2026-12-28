/**
 * The three robots and their numbers (plan, Milestone 4). Bigger robots are
 * tougher and hit harder:
 *
 * - Scrapper: small, on a wheel. Rolls at you and bumps.
 * - Bolter: medium, on two legs. Stands still, glows, fires a slow bolt along
 *   the ground. Hop over it, or face it with a shield.
 * - Crusher: large and armoured. Blocks the road until destroyed. Lifts a
 *   foot, then stomps a shockwave. Back away or hop.
 *
 * Starting numbers, to tune on the iPad.
 */
export type RobotKind = 'scrapper' | 'bolter' | 'crusher';

export interface RobotStats {
  health: number;
  /** Hit circle for shells, and its height above the ground (centre). */
  radius: number;
  centreHeight: number;
  /** Notices a car this close (and within 4 m up or down). */
  wakeRange: number;
  /**
   * The furthest it can hurt a car standing still: how far it notices you for
   * robots that come at you, the stomp for the Crusher, which never moves. No
   * checkpoint may be this close (+ a margin), so nobody respawns into a fight.
   */
  dangerRange: number;
  /** Chance of dropping a health pickup when destroyed. */
  dropChance: number;
  /** Solid: blocks the road until destroyed. */
  blocks: boolean;
}

export const ROBOTS: Record<RobotKind, RobotStats> = {
  scrapper: { health: 20, radius: 0.5, centreHeight: 0.45, wakeRange: 12, dangerRange: 12, dropChance: 0.25, blocks: false },
  bolter: { health: 50, radius: 0.75, centreHeight: 0.85, wakeRange: 14, dangerRange: 14, dropChance: 0.35, blocks: false },
  crusher: { health: 120, radius: 1.5, centreHeight: 1.5, wakeRange: 12, dangerRange: 7, dropChance: 1, blocks: true },
};

/** Robots ignore cars more than this far above or below them (another layer of the level). */
export const ROBOT_SIGHT_UP_DOWN = 4;
/** Checkpoints sit at least this much further than a robot's danger range. */
export const CHECKPOINT_MARGIN = 3;

export const SCRAPPER = {
  speed: 3.5,
  /** Bumps when this close, centre to the car's nearest end. */
  reach: 0.2,
  damage: 8,
  /** The car is shoved away this fast, and up a little. */
  knockback: 3.5,
  lift: 1.5,
  cooldown: 1,
  /** Rolls back this fast for a moment after a bump. */
  recoilSpeed: 4,
  recoilSeconds: 0.35,
  /** Won't roll up a ledge taller than this, or off one deeper than this. */
  maxStepUp: 0.5,
  maxDrop: 1.5,
};

export const BOLTER = {
  warning: 0.8,
  /** Seconds between bolts, warning included. */
  interval: 3,
  damage: 12,
  boltSpeed: 7,
  boltRange: 18,
  /** Bolts skim the ground at this height; a car more than `clearance` above one is missed. */
  boltHeight: 0.35,
  clearance: 0.9,
};

export const CRUSHER = {
  /** Its body, for blocking: half width and full height, metres. */
  halfWidth: 1,
  height: 3,
  /** Starts a stomp when a car is this close (centre to centre). */
  stompTrigger: 6,
  warning: 1.5,
  /** The shockwave runs this far past the Crusher's feet, at this speed. */
  waveReach: 4,
  waveSpeed: 8,
  damage: 20,
  /** Rest between one wave ending and the next warning. */
  rest: 2.5,
  /** A car this high above the ground is clear of the wave. */
  clearance: 1,
};

/** Drill damage per second on any robot (as on the boss's leg, spec §8). */
export const DRILL_DPS_ON_ROBOTS = 40;
export const SHELL_DAMAGE_ON_ROBOTS = 10;
export const PICKUP_HEAL = 25;
export const PICKUP_REACH = 1.6;
