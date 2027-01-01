/**
 * Barrels that roll to and fro on the decks (Pirate Cove), always to the low
 * side, a little after the deck has tipped that way. Where one is depends on
 * the shared clock alone.
 *
 * They're low enough to hop over, and a shell or a bump bursts one. That
 * happens only on the screen of whoever did it, like the Playroom's marbles,
 * and a wave later there's another.
 */
import type { LevelBarrel, LevelDeck } from '../../../level/sections/ships.ts';
import type { Target } from '../../turrets.ts';
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, rollsOver, type Prey } from '../../robots/types.ts';
import type { TwistContext, TwistEvent } from '../twist.ts';
import { deckHeight, tiltAt } from './decks.ts';

export const BARREL = {
  radius: 0.45,
  /** How far it rolls to either side, metres. */
  roll: 4,
  /** How far behind the deck's tilt it is, as a share of a wave. */
  lag: 1 / 6,
  /** Wheels this far off the deck pass over it: a little less than its height, to be kind. */
  hopHeight: 0.55,
  damage: 6,
  shove: 3,
  shoveUp: 1,
  /** More than enough to burst it. */
  shellDamage: 34,
  /** Seconds until there's another. */
  gone: 8,
  /** It doesn't come back this close to a car, and guns leave one alone that's further off than this, metres. */
  clear: 7,
  aimedAt: 12,
} as const;

/** Where a barrel's middle is, and how far it has turned. */
export function barrelAt(barrel: LevelBarrel, deck: LevelDeck, time: number): { x: number; y: number; turned: number; way: number } {
  const swing = (2 * Math.PI * (deck.start + time)) / deck.period - 2 * Math.PI * BARREL.lag;
  const along = -barrel.roll * Math.sin(swing);
  const x = deck.x + barrel.at + along;
  return { x, y: (deckHeight(deck, x, time) ?? deck.y) + BARREL.radius, turned: tiltAt(deck, time) - along / BARREL.radius, way: -Math.sign(Math.cos(swing)) };
}

export class Barrels {
  /** When each burst barrel may come back. */
  private readonly burst = new Map<string, number>();
  private readonly deckOf: Map<string, LevelDeck>;
  private now = 0;
  private me = { x: Infinity };

  constructor(private readonly barrels: readonly LevelBarrel[], decks: readonly LevelDeck[]) {
    this.deckOf = new Map(barrels.map((barrel) => [barrel.id, decks.find(({ id }) => id === barrel.deck)!]));
  }

  after({ time, me, tell }: TwistContext): void {
    this.now = time;
    this.me = me;
    for (const barrel of this.barrels) {
      const at = this.at(barrel);
      if (this.isGone(barrel.id)) {
        if (time >= this.burst.get(barrel.id)! && Math.abs(at.x - me.x) > BARREL.clear) this.burst.delete(barrel.id);
        continue;
      }
      if (!me.alive() || !touches(at, me)) continue;
      if (!rollsOver(me, at.x)) {
        me.hurt({ amount: BARREL.damage, from: at, shieldBlocks: true });
        me.shove((me.x < at.x ? -1 : 1) * BARREL.shove, BARREL.shoveUp);
      }
      this.break(barrel.id);
      tell('barrelBurst', at.x, at.y, barrel.id);
    }
  }

  isGone(id: string): boolean {
    return this.burst.has(id);
  }

  targets(): Target[] {
    return this.barrels.flatMap((barrel) => {
      const { x, y } = this.at(barrel);
      if (this.isGone(barrel.id) || Math.abs(x - this.me.x) > BARREL.aimedAt) return [];
      return [{ id: barrel.id, x, y, radius: BARREL.radius, shellDamage: BARREL.shellDamage }];
    });
  }

  /** A shell burst it. Null if this isn't a barrel. */
  hit(id: string): TwistEvent[] | null {
    const barrel = this.barrels.find((one) => one.id === id);
    if (!barrel) return null;
    if (this.isGone(id)) return [];
    this.break(id);
    const { x, y } = this.at(barrel);
    return [{ type: 'twist', what: 'barrelShot', x, y, id }];
  }

  private at(barrel: LevelBarrel) {
    return barrelAt(barrel, this.deckOf.get(barrel.id)!, this.now);
  }

  private break(id: string): void {
    this.burst.set(id, this.now + BARREL.gone);
  }
}

function touches(at: { x: number; y: number }, me: Prey): boolean {
  const under = me.y - CAR_RIDE_HEIGHT - (at.y - BARREL.radius);
  return Math.abs(at.x - me.x) < CAR_HALF_LENGTH + BARREL.radius && under < BARREL.hopHeight && under > -1;
}
