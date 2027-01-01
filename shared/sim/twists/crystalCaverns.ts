/**
 * What's special about Crystal Caverns: mine carts that look after whoever is
 * riding, and crystal spikes that fall from the roof.
 *
 * The carts themselves are movers (movers.ts): where each one is depends on
 * the shared clock alone. Here are the buffers at both ends of a deck. While
 * a cart is out over the chasm they slow a vehicle down before it can roll
 * off, so holding Right never ends in a fall. They let go as soon as the deck
 * meets the platform, and there's nothing to stop anybody who jumps.
 *
 * Every platform's edge has a stop gate that does the same. The one where you
 * get on opens while there's a deck to drive on to; the one where you got off
 * keeps you from backing into the chasm in a fight.
 *
 * A spike glows and shakes before it falls, at its own beat, so there's time
 * to hang back from it: on the road, on a cart or in the air.
 */
import { Vec2 } from 'planck';
import { CART, heightOn, sampleRails, type LevelCartLine, type LevelSpike } from '../../level/sections/mine.ts';
import type { GroundPoint } from '../../level/features.ts';
import type { Mover } from '../movers.ts';
import { topAt } from '../pillars.ts';
import type { Vehicle } from '../vehicle.ts';
import type { MakeTwist, Twist, TwistContext } from './twist.ts';

export const BUFFER = {
  /** The middle of a vehicle gets no nearer to the end of a deck than this, metres. */
  room: 2.2,
  /** How hard they brake, m/s². */
  brakes: 26,
  /** Too near the end, it's eased back at this speed, m/s. */
  back: 1.2,
  /** Higher over the deck than this it has jumped, and they let it go, metres. */
  tall: 1.7,
} as const;

export const STOP_GATE = {
  /** Shut, the middle of a vehicle gets no nearer to the edge than this, metres. */
  room: 2.2,
  /** It begins to slow you down this far off. */
  from: 14,
  /** Open, you go through no faster than this, m/s: fast enough to get on, and slow enough to stay on. */
  through: 7,
  /** Open while a cart's middle is this far short of the edge, to this far past it, metres. */
  opens: [-3, 0.5],
} as const;

/** Whether there's a cart at this line's first platform to drive on to. */
export const gateOpen = ({ id, from }: LevelCartLine, movers: readonly Mover[]): boolean =>
  movers.some(({ def, x }) => def.id.startsWith(`${id}-`) && x - from[0] > STOP_GATE.opens[0] && x - from[0] < STOP_GATE.opens[1]);

/** The fastest you can go with this much room left to brake in. */
const fastest = (room: number, least = 0) => Math.sqrt(least * least + 2 * BUFFER.brakes * Math.max(0, room));

export const SPIKE = {
  /** It glows and shakes this long before it falls, seconds. */
  warning: 1.5,
  gravity: 16,
  /** Gone for a moment, then it grows back in this long. */
  gone: 0.6,
  grows: 1.2,
  /** Its length, and how near the middle of a vehicle has to be to be hit, metres. */
  length: 2,
  reach: 1.7,
  damage: 12,
  /** Somebody this near is told that one is about to fall, metres. */
  tellWithin: 16,
  /** Nothing from the roof hits you again for this long, seconds. */
  mercy: 2,
} as const;

export interface SpikeNow {
  /** 0 quiet, up to 1 as it comes loose. */
  shaking: number;
  /** How far it has fallen, metres, or null while there's nothing there. */
  fallen: number | null;
  /** While there's nothing there: 0 as it breaks, up to 1 as it begins to grow back. */
  broken: number;
  /** 0 to 1: how much of it has grown back. */
  grown: number;
  /** Which time round this is. */
  round: number;
}

/** What a spike is doing at `time`. */
export function spikeAt({ y, bottom, every, start }: LevelSpike, time: number): SpikeNow {
  const round = Math.floor((time + start) / every);
  const t = time + start - round * every;
  const falls = Math.sqrt((2 * (y - SPIKE.length - bottom)) / SPIKE.gravity);
  const [lets, back] = [every - SPIKE.warning - falls, SPIKE.gone + SPIKE.grows];
  if (t < SPIKE.gone) return { shaking: 0, fallen: null, broken: t / SPIKE.gone, grown: 0, round };
  if (t < back) return { shaking: 0, fallen: 0, broken: 1, grown: (t - SPIKE.gone) / SPIKE.grows, round };
  if (t < lets) return { shaking: 0, fallen: 0, broken: 1, grown: 1, round };
  const loose = t - lets - SPIKE.warning;
  return { shaking: Math.min(1, (t - lets) / SPIKE.warning), fallen: loose > 0 ? (SPIKE.gravity * loose * loose) / 2 : 0, broken: 1, grown: 1, round };
}

/** Higher over a platform than this, it's jumping. */
const onPlatform = (y: number, top: number) => y > top && y < top + BUFFER.tall;

/** Brakes, or eases back, a whole vehicle: no faster to the left than `least`, nor to the right than `most`. */
function keepBetween(car: Vehicle, least: number, most: number): void {
  const along = car.chassis.getLinearVelocity().x;
  const change = Math.max(least, Math.min(most, along)) - along;
  if (change === 0) return;
  for (const body of car.bodies()) {
    const { x, y } = body.getLinearVelocity();
    body.setLinearVelocity(new Vec2(x + change, y));
  }
}

class CrystalCavernsTwist implements Twist {
  /** The round in which each spike was last told of. */
  private readonly told = new Map<string, number>();
  private readonly broken = new Map<string, number>();
  private riding: string | null = null;
  private mercy = 0;
  /** The way the decks go over each chasm. */
  private readonly ways: { from: number; to: number; decks: GroundPoint[] }[];

  constructor(
    private readonly lines: readonly LevelCartLine[],
    private readonly spikes: readonly LevelSpike[],
  ) {
    this.ways = lines.map(({ from, to, marks }) => ({ from: from[0], to: to[0], decks: sampleRails(marks) }));
  }

  before(ctx: TwistContext): void {
    const { rotor } = ctx.car;
    // A chasm is very deep. A helicopter flies over the rails, as high as it may over any road.
    if (rotor) rotor.overChasm = this.deckHeight;
    if (rotor) return;
    const cart = this.cartUnder(ctx);
    if (cart) this.holdOn(cart, ctx);
    else this.stopAtGates(ctx);
  }

  after(ctx: TwistContext): void {
    this.mercy = Math.max(0, this.mercy - ctx.dt);
    this.announce(ctx);
    for (const spike of this.spikes) this.drop(spike, ctx);
  }

  reset(): void {
    this.riding = null;
    this.mercy = 0;
  }

  private readonly deckHeight = (x: number): number | null => {
    const way = this.ways.find(({ from, to }) => x > from && x < to);
    return way ? heightOn(way.decks, x) : null;
  };

  private cartUnder({ movers, car }: TwistContext): Mover | null {
    const { x, y } = car.pose();
    return movers.find((cart) => {
      const top = topAt(cart.def.top, x - cart.x);
      return top !== null && y > cart.y + top && y < cart.y + top + BUFFER.tall;
    }) ?? null;
  }

  private lineOf = (x: number) => this.lines.find(({ from, to }) => x > from[0] - CART.hidden && x < to[0] + CART.hidden) ?? null;

  /** The nearer to the end of the deck, the slower a vehicle may go towards it. */
  private holdOn(cart: Mover, { car }: TwistContext): void {
    const line = this.lineOf(cart.x);
    if (!line) return;
    const half = CART.length / 2;
    const at = car.pose().x - cart.x;
    const towards = (room: number) => (room > 0 ? fastest(room) : -BUFFER.back);
    // At a platform there's no buffer on the side the platform is.
    const front = cart.x + half > line.to[0] - 0.2 ? Infinity : towards(half - BUFFER.room - at);
    const rear = cart.x - half < line.from[0] + 0.2 ? Infinity : towards(half - BUFFER.room + at);
    keepBetween(car, cart.vx - rear, cart.vx + front);
  }

  private stopAtGates({ car, movers }: TwistContext): void {
    const { x, y } = car.pose();
    for (const line of this.lines) {
      const toEdge = line.from[0] - x;
      if (toEdge > 0 && toEdge < STOP_GATE.from && onPlatform(y, line.from[1])) {
        keepBetween(car, -Infinity, gateOpen(line, movers) ? fastest(toEdge, STOP_GATE.through) : fastest(toEdge - STOP_GATE.room));
      }
      const pastEdge = x - line.to[0];
      if (pastEdge > 0 && pastEdge < STOP_GATE.from && onPlatform(y, line.to[1])) keepBetween(car, -fastest(pastEdge - STOP_GATE.room), Infinity);
    }
  }

  /** All aboard, once for each ride. */
  private announce(ctx: TwistContext): void {
    const cart = this.cartUnder(ctx);
    const line = cart && this.lineOf(cart.x);
    const { x, y } = ctx.car.at();
    if (!line) {
      const next = this.lines.find(({ from }) => x < from[0] && x > from[0] - 14);
      if (next && this.riding !== `to ${next.id}`) {
        this.riding = `to ${next.id}`;
        ctx.tell('cartsAhead', next.from[0], next.from[1], next.id);
      }
      return;
    }
    if (this.riding === line.id || cart.x - CART.length / 2 < line.from[0]) return;
    this.riding = line.id;
    ctx.tell('allAboard', x, y, line.id);
  }

  private drop(spike: LevelSpike, ctx: TwistContext): void {
    const { id, x, y, bottom } = spike;
    const { shaking, fallen, round } = spikeAt(spike, ctx.time);
    const me = ctx.me;
    const near = Math.abs(me.x - x) < SPIKE.tellWithin;
    if (shaking > 0 && near && this.told.get(id) !== round) {
      this.told.set(id, round);
      ctx.tell('spikeLoose', x, y - SPIKE.length, id);
    }
    if (near && this.told.get(id) === round - 1 && this.broken.get(id) !== round) {
      this.broken.set(id, round);
      ctx.tell('spikeBroke', x, bottom, id);
    }
    if (!fallen || this.mercy > 0 || !me.alive()) return;
    const tip = y - SPIKE.length - fallen;
    if (Math.abs(me.x - x) > SPIKE.reach || me.y < tip - 0.9 || me.y > tip + SPIKE.length + 0.6) return;
    this.mercy = SPIKE.mercy;
    me.hurt({ amount: SPIKE.damage, from: { x, y: tip }, shieldBlocks: false });
    ctx.tell('spikeHit', me.x, me.y + 0.8, id);
  }
}

export const crystalCavernsTwist: MakeTwist | null = (_world, { mine }) => new CrystalCavernsTwist(mine?.lines ?? [], mine?.spikes ?? []);
