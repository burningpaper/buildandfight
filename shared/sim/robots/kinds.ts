/**
 * The robots from the design canvas's Robot guide, and their starting
 * numbers (plan, Stage 13a). Sizes come from the guide's 2 m lines.
 *
 * Every robot shows what it's about to do, and its weak spot glows red while
 * it's open: "aim for anything that glows red".
 *
 * Starting numbers, to tune on the iPad.
 */
export type RobotKind = 'zipbug' | 'buzzbolt' | 'boingo' | 'rumbleball' | 'blockhead' | 'snapjaw';

export interface RobotStats {
  health: number;
  /** Hit circle for shells, and how high its centre is above the ground. */
  radius: number;
  centreHeight: number;
  /** Notices a car this close (and within 4 m up or down). */
  wakeRange: number;
  /**
   * The furthest it can hurt a car that has just appeared and is standing
   * still. No checkpoint may be this close (plus a margin), so nobody
   * respawns into a fight.
   */
  dangerRange: number;
  /** Chance of dropping a health pickup when destroyed. */
  dropChance: number;
  /** Solid: blocks the road until destroyed. */
  blocks: boolean;
  /** Gives up once the car has driven past it, as the cannon only points forward. */
  givesUp: boolean;
}

export const ROBOTS: Record<RobotKind, RobotStats> = {
  zipbug: { health: 10, radius: 0.45, centreHeight: 0.35, wakeRange: 11, dangerRange: 11, dropChance: 0.15, blocks: false, givesUp: true },
  buzzbolt: { health: 20, radius: 0.6, centreHeight: 2.5, wakeRange: 10, dangerRange: 10, dropChance: 0.3, blocks: false, givesUp: true },
  boingo: { health: 40, radius: 0.65, centreHeight: 0.9, wakeRange: 9, dangerRange: 9, dropChance: 0.4, blocks: false, givesUp: true },
  rumbleball: { health: 60, radius: 0.7, centreHeight: 0.7, wakeRange: 14, dangerRange: 12, dropChance: 0.5, blocks: false, givesUp: true },
  blockhead: { health: 100, radius: 1.0, centreHeight: 1.1, wakeRange: 14, dangerRange: 14, dropChance: 0.6, blocks: false, givesUp: true },
  snapjaw: { health: 200, radius: 1.3, centreHeight: 1.6, wakeRange: 12, dangerRange: 8, dropChance: 1, blocks: true, givesUp: false },
};

/** Robots don't notice cars more than this far above or below them. */
export const ROBOT_SIGHT_UP_DOWN = 4;
/** Extra room, beyond its danger range, between a robot and any checkpoint. */
export const CHECKPOINT_MARGIN = 3;

/** Small: swarms at the car. Drive over it, or one shell. */
export const ZIPBUG = {
  speed: 6,
  bite: 5,
  /** Moving faster than this towards a Zipbug squashes it. */
  squashSpeed: 2,
  cooldown: 1,
  recoilSpeed: 4,
  recoilSeconds: 0.4,
  maxStepUp: 0.5,
  maxDrop: 1.5,
};

/** Small: hovers ahead and drops bolts. Shoot it, or hop into it. */
export const BUZZBOLT = {
  /**
   * Where it likes to hover: just ahead of the car, nearly overhead, where a
   * hop reaches it. On its way in, it's in front of the cannon.
   */
  ahead: 0.8,
  /** ...but never further than this from home. */
  leash: 6,
  speed: 3,
  interval: 2.5,
  warning: 0.8,
  damage: 10,
  boltGravity: 10,
};

/** Medium: leaps and squashes. Drive under it, then hit it when it lands. */
export const BOINGO = {
  trigger: 7,
  warning: 0.8,
  airSeconds: 1.1,
  height: 3,
  damage: 15,
  dizzySeconds: 1.5,
  cooldown: 1,
};

/**
 * Medium: rams. Hop it so it crashes into a wall. Its hit circle is the solid
 * ball, 1.4 m across; the spikes (1.8 m across, as in the guide) are for show,
 * so a good hop clears it.
 */
export const RUMBLEBALL = {
  /** Far enough that it's rolling before a car driving at it arrives. */
  trigger: 12,
  warning: 0.8,
  speed: 10,
  range: 14,
  damage: 15,
  /** Gentle enough that a ram on the exit ramp doesn't wedge the car in the pit. */
  shove: 3,
  /** Driving into its spikes while it sits or spins: a small hit and a push back. */
  spikes: 5,
  spikeShove: 5,
  spikeCooldown: 1,
  /** Crashing into a wall costs it half its health... */
  wallDamage: 30,
  /** ...and leaves it stunned, taking double damage. */
  stunSeconds: 2.5,
  rest: 1.5,
  maxStepUp: 0.5,
  maxDrop: 2,
};

/** Medium: hides behind a shield. Shoot down from above, when it peeks, or drill. */
export const BLOCKHEAD = {
  speed: 0.6,
  /** Stops coming once the car is this close. */
  keepAway: 8,
  interval: 2.5,
  warning: 0.8,
  damage: 12,
  /** After firing, its shield is down this long. */
  peekSeconds: 1,
  /** Shells coming down steeper than this get over the shield. */
  overShieldDegrees: 25,
  boltSpeed: 7,
  boltRange: 18,
  boltHeight: 0.35,
  /** A car centre this far above a bolt is clear of it. */
  clearance: 0.9,
  maxStepUp: 0.5,
  maxDrop: 1,
};

/** Mini boss: guards the gate. Grabs and shakes; wiggle free. */
export const SNAPJAW = {
  halfWidth: 2,
  height: 2.2,
  /** Its claws reach this far beyond its front. */
  reach: 1.8,
  warning: 1,
  damagePerSecond: 6,
  /** Swap left and right this many times to wiggle free... */
  wiggles: 6,
  /** ...or hurt it this much while held... */
  releaseDamage: 30,
  /** ...or wait: it never holds on longer than this. */
  maxHoldSeconds: 4,
  cooldown: 3,
  /** How high it lifts the car while shaking it. */
  lift: 0.5,
};

/**
 * Seconds after waking before a robot that attacks on a timer starts its
 * first warning, so a car driving past still meets its attack.
 */
export const FIRST_WARNING_AFTER: Partial<Record<RobotKind, number>> = { buzzbolt: 0.5, blockhead: 0.3 };

/** Where a robot's timer starts when it wakes, given its kind. */
export function timerOnWaking(kind: RobotKind): number {
  if (kind === 'buzzbolt') return BUZZBOLT.interval - BUZZBOLT.warning - FIRST_WARNING_AFTER.buzzbolt!;
  if (kind === 'blockhead') return BLOCKHEAD.interval - BLOCKHEAD.warning - FIRST_WARNING_AFTER.blockhead!;
  return 0;
}

/** The drill hurts robots this much a second while it overlaps them... */
export const DRILL_DPS_ON_ROBOTS = 40;
/**
 * ...and a robot that doesn't block the road takes this much at the first
 * touch, as a car drives straight through it. Re-armed after a second.
 */
export const DRILL_HIT_ON_ROBOTS = 100;
export const DRILL_HIT_REARM_SECONDS = 1;
export const SHELL_DAMAGE_ON_ROBOTS = 10;
export const PICKUP_HEAL = 25;
export const PICKUP_REACH = 1.6;
