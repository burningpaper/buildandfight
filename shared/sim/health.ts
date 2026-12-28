/**
 * A player's health (spec §8): 100 to start, a slow top-up after 5 seconds
 * without a hit, and parts that soften blows. Armour takes 40% off. The
 * shield takes 25% off, and stops scrap and bolts outright when they hit it
 * from the front, so facing a robot with a shield is a real tactic.
 */
import { countPart, type Build } from '../build.ts';

export const MAX_HEALTH = 100;
export const REGEN_DELAY_SECONDS = 5;
/** "Recovers slowly": empty to full in 20 seconds. */
export const REGEN_PER_SECOND = 5;
export const ARMOUR_FACTOR = 0.6;
export const SHIELD_FACTOR = 0.75;

export interface Blow {
  amount: number;
  /** True for things a shield can stop: scrap and bolts, not stomps or bumps. */
  shieldBlocks: boolean;
  /** True when the blow comes from in front of the car. */
  fromFront: boolean;
}

/** How much of a blow gets through this build's parts. */
export function damageAfterParts(build: Build, blow: Blow): number {
  const shields = countPart(build, 'shield');
  if (shields > 0 && blow.shieldBlocks && blow.fromFront) return 0;
  const factor = ARMOUR_FACTOR ** countPart(build, 'armour') * SHIELD_FACTOR ** shields;
  return blow.amount * factor;
}

export class Health {
  value = MAX_HEALTH;
  private sinceHit = Infinity;

  /** Takes damage; true if that emptied the bar. */
  hurt(amount: number): boolean {
    if (amount <= 0 || this.value <= 0) return false;
    this.value = Math.max(0, this.value - amount);
    this.sinceHit = 0;
    return this.value === 0;
  }

  heal(amount: number): void {
    if (this.value > 0) this.value = Math.min(MAX_HEALTH, this.value + amount);
  }

  update(dt: number): void {
    this.sinceHit += dt;
    if (this.value > 0 && this.sinceHit >= REGEN_DELAY_SECONDS) this.heal(REGEN_PER_SECOND * dt);
  }

  reset(): void {
    this.value = MAX_HEALTH;
    this.sinceHit = Infinity;
  }
}
