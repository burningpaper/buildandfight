/**
 * The Battering ram, worn on the nose. Whoever it meets at speed comes off
 * worse: they take a big knock, no shield stops it, and what they do back
 * hardly hurts.
 *
 * It wants a run-up. Until it has been going nearly flat out for a moment
 * it's only a lump of iron, and a robot that's still standing after a knock
 * has stopped the charge: back off and run at it again. One that breaks
 * doesn't, so a row of little ones goes down like skittles. Nobody can be
 * knocked again until they've had a short rest.
 *
 * Bosses are far too big to mind: to them it's worth a single shell.
 */
import { CORE_ID, SHIELD_ID } from '../boss/index.ts';
import type { FixtureTag } from '../physicsWorld.ts';
import type { Attack } from '../robots/index.ts';
import type { Box } from '../robots/types.ts';
import type { Target } from '../turrets.ts';
import type { Gadget, GadgetContext, MakeGadget } from './gadget.ts';

export const BATTERING_RAM = {
  /** This share of its own top speed is fast enough, kept up for this long, seconds. */
  fast: 0.7,
  runUp: 0.35,
  /** A knock does as much as this many cannon shells; to a boss, one. */
  shells: 6,
  /** Nobody is knocked twice within this, seconds. */
  rest: 3,
  /** It reaches this far past its own front, metres. */
  reach: 0.35,
  /** What's left of a blow from in front while charging, and for a moment after a knock, seconds. */
  takes: 0.3,
  shoved: 0.35,
  braced: 0.5,
} as const;

/** A blow from further ahead than this is a shot, not a bump, metres. */
const BUMP_WITHIN_M = 4;

class BatteringRam implements Gadget {
  readonly id = 'ram';
  private time = 0;
  /** How long it has been fast, seconds. */
  private running = 0;
  private bracedUntil = -Infinity;
  private at = { x: 0, y: 0, ahead: 1 };
  private readonly knockedAt = new Map<string, number>();

  /** Measured before the robots take their turn: a bump of theirs slows it down. */
  before({ car, dt }: GadgetContext): void {
    this.time += dt;
    const { x: vx, y: vy } = car.chassis.getLinearVelocity();
    const { x, y, angle } = car.pose();
    const forwards = vx * Math.cos(angle) + vy * Math.sin(angle);
    this.running = forwards >= car.topSpeed() * BATTERING_RAM.fast ? this.running + dt : 0;
    this.at = { x, y, ahead: Math.sign(Math.cos(angle)) };
  }

  after(ctx: GadgetContext): void {
    if (!this.charging()) return;
    const nose = noseOf(ctx.car);
    if (!nose) return;
    const met = ctx.targets().filter((target) => target.shellDamage > 0 && !this.resting(target.id) && touches(nose, target));
    for (const target of met) this.knock(ctx, target);
  }

  soften({ from }: Attack, amount: number): number {
    const ahead = (from.x - this.at.x) * this.at.ahead;
    return this.steady() && ahead > 0 && ahead < BUMP_WITHIN_M ? amount * BATTERING_RAM.takes : amount;
  }

  shoveShare(): number {
    return this.steady() ? BATTERING_RAM.shoved : 1;
  }

  reset(): void {
    this.running = 0;
    this.bracedUntil = -Infinity;
    this.knockedAt.clear();
  }

  /** How ready the charge is, 0 to 1, and how fresh the last knock is, 1 to 0. */
  shows(): number[] {
    return [Math.min(1, this.running / BATTERING_RAM.runUp), Math.max(0, this.bracedUntil - this.time) / BATTERING_RAM.braced];
  }

  private charging(): boolean {
    return this.running >= BATTERING_RAM.runUp;
  }

  private steady(): boolean {
    return this.charging() || this.time < this.bracedUntil;
  }

  private resting(id: string): boolean {
    return this.time - (this.knockedAt.get(id) ?? -Infinity) < BATTERING_RAM.rest;
  }

  private knock({ strike, targets, tell }: GadgetContext, { id, x, y, shellDamage }: Target): void {
    const shells = id === SHIELD_ID || id === CORE_ID ? 1 : BATTERING_RAM.shells;
    this.knockedAt.set(id, this.time);
    this.bracedUntil = this.time + BATTERING_RAM.braced;
    // Coming from nowhere in particular, no shield is turned towards it.
    strike(id, shellDamage * shells, { x, y, vx: 0, vy: 0 });
    tell('rammed', x, y);
    if (targets().some((target) => target.id === id)) this.running = 0;
  }
}

/** The space just in front of the ram, in the world. */
function noseOf({ chassis }: GadgetContext['car']): Box | null {
  for (let fixture = chassis.getFixtureList(); fixture; fixture = fixture.getNext()) {
    if ((fixture.getUserData() as FixtureTag | undefined)?.id !== 'ram@nose') continue;
    const { lowerBound, upperBound } = fixture.getAABB(0);
    const { reach } = BATTERING_RAM;
    return { minX: lowerBound.x - reach, maxX: upperBound.x + reach, minY: lowerBound.y - reach, maxY: upperBound.y + reach };
  }
  return null;
}

const touches = ({ minX, maxX, minY, maxY }: Box, { x, y, radius }: Target): boolean =>
  Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minY - y, 0, y - maxY)) < radius;

export const ram: MakeGadget | null = () => new BatteringRam();
