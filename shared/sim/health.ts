/**
 * A player's health (spec §8): 100 to start. What parts take off a blow
 * first is in rules/damage.ts.
 *
 * Health doesn't come back by itself any more (Milestone 9): a slow top-up
 * made every fight forgiving. It comes back from health pickups, and in
 * full at each new flag.
 */
export const MAX_HEALTH = 100;

export class Health {
  value = MAX_HEALTH;

  /** Takes damage; true if that emptied the bar. */
  hurt(amount: number): boolean {
    if (amount <= 0 || this.value <= 0) return false;
    this.value = Math.max(0, this.value - amount);
    return this.value === 0;
  }

  /** A pickup, or a new flag: never brings a wrecked car back. */
  heal(amount: number): void {
    if (this.value > 0) this.value = Math.min(MAX_HEALTH, this.value + amount);
  }

  /** Back to full, after a wreck. */
  reset(): void {
    this.value = MAX_HEALTH;
  }
}
