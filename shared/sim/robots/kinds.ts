/**
 * The robots from the design canvas's Robot guide, and their numbers. Sizes
 * come from the guide's 2 m lines.
 *
 * Every robot shows what it's about to do, and its weak spot glows red while
 * it's open: "aim for anything that glows red".
 *
 * Milestone 9 made them dangerous. Driving past used to be safe: they gave up
 * once you were by, they hit softly, and your health crept back. Now they
 * chase you until you're well clear. Stage 33b went further, after
 * playtesting found a built-up car still breezed through: they're three
 * times as tough as the first robots were again (no robot dies to one
 * shell), a big hit is about 20 (a car without armour lasts five or six),
 * and they attack more often.
 */
import type { ForPlayers } from '../howMany.ts';
import { STRENGTH } from '../strength.ts';

export type RobotKind = 'zipbug' | 'buzzbolt' | 'boingo' | 'rumbleball' | 'blockhead' | 'snapjaw' | 'chatterbox' | 'rivetron' | 'stormpuff' | 'saucerer' | 'moltworm';

export interface RobotStats {
  health: number;
  /** Hit circle for shells, and how high its centre is above the ground. */
  radius: number;
  centreHeight: number;
  /** Notices a car this close (and within 4 m up or down; a helicopter from much further below). */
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
}

export const ROBOTS: Record<RobotKind, RobotStats> = {
  zipbug: { health: 20, radius: 0.45, centreHeight: 0.35, wakeRange: 11, dangerRange: 11, dropChance: 0.25, blocks: false },
  buzzbolt: { health: 60, radius: 0.6, centreHeight: 2.5, wakeRange: 10, dangerRange: 10, dropChance: 0.45, blocks: false },
  boingo: { health: 120, radius: 0.65, centreHeight: 0.9, wakeRange: 9, dangerRange: 9, dropChance: 0.6, blocks: false },
  rumbleball: { health: 180, radius: 0.7, centreHeight: 0.7, wakeRange: 14, dangerRange: 12, dropChance: 0.7, blocks: false },
  blockhead: { health: 300, radius: 1.0, centreHeight: 1.1, wakeRange: 14, dangerRange: 14, dropChance: 0.8, blocks: false },
  snapjaw: { health: 450, radius: 1.3, centreHeight: 1.6, wakeRange: 12, dangerRange: 8, dropChance: 1, blocks: true },
  // The five from the later levels. How each one fights is in its own file.
  chatterbox: { health: 150, radius: 0.65, centreHeight: 0.65, wakeRange: 12, dangerRange: 12, dropChance: 0.7, blocks: false },
  rivetron: { health: 170, radius: 0.8, centreHeight: 1.1, wakeRange: 17, dangerRange: 17, dropChance: 0.7, blocks: false },
  stormpuff: { health: 100, radius: 0.95, centreHeight: 3.5, wakeRange: 12, dangerRange: 12, dropChance: 0.7, blocks: false },
  saucerer: { health: 240, radius: 0.95, centreHeight: 4.2, wakeRange: 12, dangerRange: 12, dropChance: 0.8, blocks: false },
  moltworm: { health: 260, radius: 0.85, centreHeight: 0.85, wakeRange: 13, dangerRange: 13, dropChance: 0.9, blocks: false },
};

/** Robots don't notice cars more than this far above or below them. */
export const ROBOT_SIGHT_UP_DOWN = 4;
/**
 * Anti-air (Stage 49): how robots deal with a helicopter. Flying high used to
 * be a free ride over every fight. Cars never meet any of this.
 */
export const ANTI_AIR = {
  /** Robots notice a helicopter up to this far above them: higher than any can fly. */
  sightUp: 14,
  /** A Buzzbolt climbs until it hovers this far above the helicopter's middle... */
  buzzboltAbove: 2.4,
  /** ...this fast, m/s, and keeps up with this speed along the level. */
  buzzboltClimb: 7,
  buzzboltSpeed: 8,
  /** A helicopter this far off the ground is out of most robots' reach, so... */
  highM: 3,
  /** ...Buzzbolts fire at it more often: seconds from one burst's glow to the next. */
  buzzboltHighInterval: 1.2,
  /** A Boingo leaps at most this high at a helicopter: higher than any can fly. */
  boingoHeight: 16,
  /** Rockets turn this much faster after a helicopter, radians a second: it can't hop out of the way. */
  rocketTurnRate: 4,
};
/**
 * How a Zipbug or a Rumbleball leaps at whatever is overhead (Stage 119).
 * Moving off during the warning dodges it; hanging still doesn't.
 */
export const LEAP = {
  /** This close, side to side, it crouches. */
  trigger: 3.5,
  warning: 0.8,
  /** From this far above its feet you're over its head: too high to bite or ram. */
  fromM: 1.4,
  /** Higher than anything can fly. */
  reachM: 16,
  /** It never leaps lower than this. */
  lowestM: 1.5,
  /** Up and down again, seconds. */
  zipbugSeconds: 0.9,
  rumbleballSeconds: 1.1,
  /** A Zipbug gets its breath back for this long after one. */
  zipbugRest: 1.2,
  /** A car (not a helicopter) counts as in the air with this much room under its wheels, metres. */
  carClearM: 2.5,
  /** It lands on ground no further up or down than this, or goes back where it came from. */
  landUpDown: 1.5,
  /** A Rumbleball that missed is dizzy this long, taking double damage. */
  dizzySeconds: 2.5,
};
/**
 * Once awake, a robot chases until the car is this far away, ahead or
 * behind: you can outrun the slow ones, but not by just driving past.
 */
export const GIVE_UP_DISTANCE = 40;
/** A helicopter's skids higher than this count as flying: a hop off the ground doesn't. */
export const FLYING_ABOVE_M = 0.5;
/** Robots have this many times the health on Hard, for one, two and three players in the level: more guns, a harder fight still. */
export const TOGETHER_HEALTH: ForPlayers = [STRENGTH.hard[0].health, STRENGTH.hard[1].health, STRENGTH.hard[2].health];
/** A robot turns to another player only when they're this much closer, so it doesn't dither, metres. */
export const SWITCH_TARGET_M = 4;
/** Extra room, beyond its danger range, between a robot and any checkpoint. */
export const CHECKPOINT_MARGIN = 3;

/** Small: swarms at the car. Drive over it, or one shell. */
export const ZIPBUG = {
  speed: 6,
  bite: 15,
  /** Moving faster than this towards a Zipbug squashes it. */
  squashSpeed: 2,
  /** A monster wheel only has to be rolling, and gets no bite. */
  monsterSquashSpeed: 0.3,
  cooldown: 0.7,
  recoilSpeed: 4,
  recoilSeconds: 0.4,
  maxStepUp: 0.5,
  maxDrop: 1.5,
};

/**
 * Small: hovers over the car, glows, then fires a burst of quick shots down
 * at it. Shoot it, hop into it, or face it with a shield.
 */
export const BUZZBOLT = {
  /**
   * Where it likes to hover: just ahead of the car, nearly overhead, where a
   * hop reaches it. It follows wherever the car goes.
   */
  ahead: 0.8,
  /** A little slower than a car at full speed, so it can be outrun. */
  speed: 6,
  /** From one burst's glow starting to the next one's. */
  interval: 2,
  warning: 0.8,
  shots: 4,
  /** Seconds between the shots of a burst. */
  shotGap: 0.12,
  shotSpeed: 14,
  /** Each shot: a whole burst that hits is about one big robot hit. */
  shotDamage: 8,
  /** The shots land spread across this much of the car, front to back. */
  spread: 0.9,
  /** After a hop bumps it, the next bump counts only after this long. */
  bumpRearm: 0.6,
};

/** Medium: leaps and squashes. Drive under it, then hit it when it lands. */
export const BOINGO = {
  trigger: 7,
  warning: 0.8,
  airSeconds: 1.1,
  height: 3,
  damage: 26,
  dizzySeconds: 1.5,
  cooldown: 0.6,
  /** Further away than `trigger`, it hops after the car, this far at a time... */
  hop: 5,
  hopSeconds: 0.6,
  hopHeight: 1.2,
  /** ...with this long on the ground between hops. Hopping, it can't be hurt either. */
  hopRest: 0.25,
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
  damage: 26,
  /** With its car up or down a slope from it, it rolls on until it's this close, metres. */
  comesWithin: 3,
  /** Further away than `trigger`, it rolls after the car this fast. */
  followSpeed: 4,
  /** Gentle enough that a ram on the exit ramp doesn't wedge the car in the pit. */
  shove: 3,
  /** Driving into its spikes while it sits or spins: a ram-sized hit and a push back. */
  spikes: 13,
  spikeShove: 5,
  spikeCooldown: 1,
  /** Crashing into a wall costs it half its health... */
  wallDamage: 90,
  /** ...and leaves it stunned, taking double damage. */
  stunSeconds: 2.5,
  rest: 1.5,
  maxStepUp: 0.5,
  maxDrop: 2,
};

/**
 * Medium: hides behind a shield and fires homing rockets. Shoot the
 * rockets down, outrun them, or hop them. Shoot it from above, when it
 * peeks, or drill it.
 */
export const BLOCKHEAD = {
  speed: 1.5,
  /** Stops coming once the car is this close. */
  keepAway: 8,
  /** From one salvo's glow starting to the next one's. */
  interval: 4,
  warning: 0.8,
  rockets: 2,
  /** Seconds between the rockets of a salvo. */
  rocketGap: 0.3,
  /** Launch angles above level, towards the car: one low, one higher. */
  launchDegrees: [35, 55],
  /** Where the launcher sits: on its roof. */
  launcherHeight: 2.05,
  /** Its shield is down while it aims (the warning) and this long after the salvo. */
  peekSeconds: 1.5,
  /** Shells coming down steeper than this get over the shield. */
  overShieldDegrees: 25,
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
  damagePerSecond: 14,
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

/**
 * The drill grinds robots this much a second while it overlaps them. It
 * used to smash any robot on first touch, which made a drill car plough
 * through a level without a fight (Stage 33b); now it's a trade, as
 * touching a robot hurts you too (RAM).
 */
export const DRILL_DPS_ON_ROBOTS = 80;
/** The saw blade does more (agreed 2026-12-29). Only the drill breaks rocks. */
export const SAW_DPS_ON_ROBOTS = 120;
/**
 * Touching a robot's body hurts the car and shoves it back, at most once
 * every `rearm` seconds per robot, so you can't just plough past. Only for
 * robots without a touch attack of their own (Zipbugs bite, Rumbleball's
 * spikes, Snapjaw grabs; a Buzzbolt flies too high to touch except by a
 * hop, which is your attack).
 */
export const RAM = { damage: 13, shove: 5, rearm: 0.5 };
export const RAMMING_KINDS: readonly RobotKind[] = ['boingo', 'blockhead', 'rivetron'];
/** They fly: no cliff stops them, and they never need to hide. */
export const FLYING_KINDS: readonly RobotKind[] = ['buzzbolt', 'stormpuff', 'saucerer'];
export const SHELL_DAMAGE_ON_ROBOTS = 10;
export const PICKUP_HEAL = 25;
export const PICKUP_REACH = 1.6;
