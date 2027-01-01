/**
 * The Ghost engine: after a hit, its vehicle is see-through for a moment and
 * nothing hurts it. Then it has to charge up again, and until it has, hits
 * hurt as usual: it gets you out of a tight spot, but not through a fight.
 */
import type { Gadget, MakeGadget } from './gadget.ts';

export const GHOST = {
  /** How long nothing hurts, seconds. */
  seconds: 1.5,
  /** From then until it can happen again. */
  charge: 9,
} as const;

class GhostEngine implements Gadget {
  readonly id = 'ghost';
  private left = 0;
  private charging = 0;
  /** It began in the middle of a step, where there's nobody to tell. */
  private untold = false;

  soften(_attack: unknown, amount: number): number {
    if (this.left > 0) return 0;
    if (amount > 0 && this.charging <= 0) {
      this.left = GHOST.seconds;
      this.charging = GHOST.charge;
      this.untold = true;
    }
    return amount;
  }

  after({ dt, car, tell }: Parameters<NonNullable<Gadget['after']>>[0]): void {
    if (this.untold) {
      const { x, y } = car.at();
      tell('ghost', x, y);
      this.untold = false;
    }
    if (this.left > 0) this.left = Math.max(0, this.left - dt);
    else this.charging = Math.max(0, this.charging - dt);
  }

  reset(): void {
    this.left = this.charging = 0;
    this.untold = false;
  }

  /** How much of the haunting is left, and how charged it is: both 0 to 1. */
  shows(): number[] {
    return [this.left / GHOST.seconds, 1 - this.charging / GHOST.charge];
  }
}

export const ghost: MakeGadget | null = () => new GhostEngine();
