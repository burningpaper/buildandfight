/**
 * Which weapons are good against which robots (Milestone 31). A vehicle
 * carries two kinds at most, so what you bring matters.
 *
 * Nothing is ever immune: a pack holds a fence shut until its last robot
 * falls, so every weapon has to be able to finish every robot. The cannon,
 * which everybody starts with, is the same against them all. Bosses take
 * what they're given.
 */
import type { GunId } from './parts.ts';
import type { RobotKind } from './sim/robots/kinds.ts';

export const ROBOT_GROUPS = ['flyers', 'armoured', 'chargers', 'jumpers'] as const;
export type RobotGroup = (typeof ROBOT_GROUPS)[number];

export const GROUP_NAMES: Record<RobotGroup, string> = {
  flyers: 'Flyers',
  armoured: 'Armoured',
  chargers: 'Chargers',
  jumpers: 'Jumpers',
};

export const GROUP_OF: Record<RobotKind, RobotGroup> = {
  buzzbolt: 'flyers', stormpuff: 'flyers', saucerer: 'flyers',
  blockhead: 'armoured', snapjaw: 'armoured', rivetron: 'armoured',
  zipbug: 'chargers', rumbleball: 'chargers', chatterbox: 'chargers',
  boingo: 'jumpers', moltworm: 'jumpers',
};

export const STRONG_TIMES = 1.5;
export const WEAK_TIMES = 0.5;

/** Null: the same against everybody. */
export const STRENGTHS: Record<GunId, { strong: RobotGroup; weak: RobotGroup } | null> = {
  cannon: null,
  laser: { strong: 'flyers', weak: 'armoured' },
  launcher: { strong: 'armoured', weak: 'chargers' },
  banana: { strong: 'flyers', weak: 'armoured' },
  pie: { strong: 'armoured', weak: 'jumpers' },
  snowman: { strong: 'jumpers', weak: 'chargers' },
  plunger: { strong: 'armoured', weak: 'jumpers' },
  bubble: { strong: 'chargers', weak: 'jumpers' },
  punch: { strong: 'jumpers', weak: 'flyers' },
  slime: { strong: 'chargers', weak: 'flyers' },
  boombox: { strong: 'jumpers', weak: 'chargers' },
  quack: { strong: 'chargers', weak: 'flyers' },
  popcorn: { strong: 'flyers', weak: 'armoured' },
};

export type Match = 'strong' | 'weak' | null;

export function matchAgainst(weapon: GunId, kind: RobotKind): Match {
  const { strong, weak } = STRENGTHS[weapon] ?? {};
  const group = GROUP_OF[kind];
  return group === strong ? 'strong' : group === weak ? 'weak' : null;
}

/** How many times its usual damage a weapon does to this robot. */
export function timesAgainst(weapon: GunId, kind: RobotKind): number {
  const match = matchAgainst(weapon, kind);
  return match === 'strong' ? STRONG_TIMES : match === 'weak' ? WEAK_TIMES : 1;
}
