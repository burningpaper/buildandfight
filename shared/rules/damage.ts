/**
 * How much a hit hurts (spec §5, §8). Armour takes 40% off, the shield 25% and
 * blocks scrap that comes at the front. Both use the nose, so a car has at most one.
 */
import type { Build } from '../build.ts';

export const ARMOUR_REDUCTION = 0.4;
export const SHIELD_REDUCTION = 0.25;

export function damageMultiplier(build: Build): number {
  if (build.parts.nose === 'armour') return 1 - ARMOUR_REDUCTION;
  if (build.parts.nose === 'shield') return 1 - SHIELD_REDUCTION;
  return 1;
}

export interface HitInfo {
  kind: 'stomp' | 'scrap';
  /** True when the hit comes at the car's nose. */
  fromFront: boolean;
}

export function damageTaken(build: Build, amount: number, hit: HitInfo): number {
  if (hit.kind === 'scrap' && hit.fromFront && build.parts.nose === 'shield') return 0;
  return Math.round(amount * damageMultiplier(build));
}
