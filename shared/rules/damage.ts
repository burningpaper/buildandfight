/**
 * How much a hit hurts (spec §5, §8). Armour takes 40% off. The shield takes
 * 25% off, and stops scrap and bolts outright when they hit it from the front,
 * so facing a robot with a shield is a real tactic. Both use the nose, so a
 * car has at most one.
 */
import { countPart, type Build } from '../build.ts';

const ARMOUR_FACTOR = 0.6;
const SHIELD_FACTOR = 0.75;

export interface Blow {
  amount: number;
  /** True for things a shield can stop: scrap and bolts, not stomps or bumps. */
  shieldBlocks: boolean;
  /** True when the blow comes from in front of the car. */
  fromFront: boolean;
}

/** The share of any blow that gets through this build's parts. */
export function damageMultiplier(build: Build): number {
  return ARMOUR_FACTOR ** countPart(build, 'armour') * SHIELD_FACTOR ** countPart(build, 'shield');
}

/** How much of a blow gets through this build's parts. */
export function damageAfterParts(build: Build, blow: Blow): number {
  if (blow.shieldBlocks && blow.fromFront && countPart(build, 'shield') > 0) return 0;
  return blow.amount * damageMultiplier(build);
}
