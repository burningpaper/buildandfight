/**
 * The Crystal lamp. It lights further into the dark (client/src/render/darkness.ts),
 * and every few seconds it gives a soft flash: robots in front of it, near
 * enough and in sight, are dazzled and can't aim for a moment. It saves its
 * flash until there's somebody to dazzle.
 *
 * Not Snapjaw, nor a boss: it makes a fight easier, and never wins one.
 */
import { firstWall } from '../physicsWorld.ts';
import type { Gadget, GadgetContext, MakeGadget } from './gadget.ts';

export const LAMP = {
  /** From one flash to the next, seconds. */
  charge: 5,
  /** How long the light takes to swell and fade, seconds. */
  flash: 0.9,
  /** How far ahead it reaches, metres... */
  reach: 14,
  /** ...and how far up and down: this, and this much more for every metre along. */
  aside: 1.5,
  spread: 0.6,
} as const;

class CrystalLamp implements Gadget {
  readonly id = 'lamp';
  private flashing = 0;
  private charging = 0;

  after(ctx: GadgetContext): void {
    this.flashing = Math.max(0, this.flashing - ctx.dt);
    this.charging = Math.max(0, this.charging - ctx.dt);
    if (this.charging > 0) return;
    const lit = ctx.targets().filter((target) => shinesOn(ctx, target));
    if (lit.filter(({ id }) => ctx.dazzle(id)).length === 0) return;
    this.flashing = LAMP.flash;
    this.charging = LAMP.charge;
    const { x, y } = ctx.car.at();
    ctx.tell('flash', x, y);
  }

  reset(): void {
    this.flashing = this.charging = 0;
  }

  /** How much of the flash is left, and how charged it is: both 0 to 1. */
  shows(): number[] {
    return [this.flashing / LAMP.flash, 1 - this.charging / LAMP.charge];
  }
}

/** In front of the vehicle, in its beam, and with no rock between. */
function shinesOn({ car, world }: GadgetContext, target: { x: number; y: number }): boolean {
  const { x, y, angle } = car.pose();
  const [dx, dy] = [target.x - x, target.y - y];
  const along = dx * Math.cos(angle) + dy * Math.sin(angle);
  const aside = Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle));
  if (along < 0 || along > LAMP.reach || aside > LAMP.aside + along * LAMP.spread) return false;
  return firstWall(world, { x, y: y + 0.6 }, target) === Infinity;
}

export const lamp: MakeGadget | null = () => new CrystalLamp();
