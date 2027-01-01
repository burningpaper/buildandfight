/**
 * The pirate ships' cannons (Pirate Cove). Each fires at one spot, over and
 * over, and plays fair: it glows and smokes, and a cross shows on that spot,
 * before the ball leaves; and the ball comes over in an arc slow enough to
 * see and drive away from. Helicopters can meet it on the way.
 *
 * What a cannon is doing depends on the shared clock alone, so the ball is
 * in the same place on every screen. Each device decides whether its own car
 * was hit. It hurts as a meteor does, and never more than once a shot.
 */
import type { LevelShipCannon } from '../../../level/sections/ships.ts';
import type { Prey } from '../../robots/index.ts';
import type { TwistContext } from '../twist.ts';

export const CANNON = {
  /** From one shot to the next, seconds. */
  every: 6,
  /** The glow before it fires, and the ball's flight, seconds. */
  warning: 1.4,
  flight: 1.5,
  /** How far the ball rises over a straight line from the barrel to the spot, metres. */
  arc: 6,
  ball: 0.45,
  /** It hurts anyone this close to where it lands. */
  blast: 1.7,
  damage: 15,
  shove: 4,
  shoveUp: 3,
  /** Nobody is told about one further off than this, metres. */
  earshot: 40,
} as const;

/** How far a car's box reaches from its middle. */
const CAR = { half: 1.7, top: 0.9, bottom: 0.7 } as const;

export type CannonState =
  /** `done` goes from 0 to 1. */
  | { doing: 'resting' | 'glowing'; done: number; shot: number }
  | { doing: 'flying'; done: number; shot: number; x: number; y: number };

/** How high the spot it fires at is, when a ball lands there. */
export type HeightAt = (deck: string, x: number, time: number) => number;

export function cannonAt(cannon: LevelShipCannon, time: number, heightAt: HeightAt): CannonState {
  const sinceStart = time + cannon.start;
  const shot = Math.floor(sinceStart / cannon.every);
  const t = sinceStart - shot * cannon.every;
  if (t < CANNON.warning) return { doing: 'glowing', done: t / CANNON.warning, shot };
  const done = (t - CANNON.warning) / CANNON.flight;
  if (done >= 1) return { doing: 'resting', done: (t - CANNON.warning - CANNON.flight) / (cannon.every - CANNON.warning - CANNON.flight), shot };
  const { from, to } = cannon;
  const landsAt = time + CANNON.warning + CANNON.flight - t;
  const landsY = to.deck ? heightAt(to.deck, to.x, landsAt) : to.y;
  return { doing: 'flying', done, shot, x: from.x + (to.x - from.x) * done, y: from.y + (landsY - from.y) * done + 4 * CANNON.arc * done * (1 - done) };
}

/** How far a point is from a car's box; 0 inside it. */
export function distanceToCar(x: number, y: number, { x: carX, y: carY }: { x: number; y: number }): number {
  const nearX = Math.max(carX - CAR.half, Math.min(x, carX + CAR.half));
  const nearY = Math.max(carY - CAR.bottom, Math.min(y, carY + CAR.top));
  return Math.hypot(x - nearX, y - nearY);
}

export class ShipCannons {
  private readonly was = new Map<string, CannonState>();
  /** The last shot of each that hit me. */
  private readonly hitBy = new Map<string, number>();

  constructor(private readonly cannons: readonly LevelShipCannon[], private readonly heightAt: HeightAt) {}

  after({ time, me, tell }: TwistContext): void {
    for (const cannon of this.cannons) {
      const now = cannonAt(cannon, time, this.heightAt);
      const before = this.was.get(cannon.id);
      this.was.set(cannon.id, now);
      if (!before || Math.abs(cannon.to.x - me.x) > CANNON.earshot) continue;
      const landed = before.doing === 'flying' && now.doing !== 'flying';
      if (now.doing === 'glowing' && before.doing !== 'glowing') tell('cannonGlow', cannon.from.x, cannon.from.y, cannon.id);
      if (now.doing === 'flying' && before.doing !== 'flying') tell('cannonFired', cannon.from.x, cannon.from.y, cannon.id);
      if (now.doing === 'flying') this.meet(cannon, now.shot, now.x, now.y, CANNON.ball, me);
      if (!landed) continue;
      const y = cannon.to.deck ? this.heightAt(cannon.to.deck, cannon.to.x, time) : cannon.to.y;
      tell('cannonLanded', cannon.to.x, y, cannon.id);
      this.meet(cannon, before.shot, cannon.to.x, y, CANNON.blast, me);
    }
  }

  private meet({ id }: LevelShipCannon, shot: number, x: number, y: number, reach: number, me: Prey): void {
    if (!me.alive() || this.hitBy.get(id) === shot || distanceToCar(x, y, me) > reach) return;
    this.hitBy.set(id, shot);
    me.hurt({ amount: CANNON.damage, from: { x, y }, shieldBlocks: false });
    me.shove(me.x < x ? -CANNON.shove : CANNON.shove, CANNON.shoveUp);
  }
}
