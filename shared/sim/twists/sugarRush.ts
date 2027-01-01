/**
 * Sugar Rush: wobbly jelly, sticky toffee and flying doughnuts.
 *
 * Jelly throws whoever lands on it back up, higher the further they fell:
 *
 *   landing ──▶ sink in for a moment ──▶ thrown up ──▶ carried to the next landing
 *
 * Which way you're steering as it throws you is the way you go. Each block
 * knows where its next landing is (level/sections/sweets.ts), and a thrown
 * vehicle is helped along until it gets there, so cars, walkers and monster
 * wheels all cross the same rivers. With nothing held, it just goes up and
 * down. As with bouncy wheels (bounce.ts), every piece of a vehicle is thrown
 * at once, so it never tips.
 *
 * Helicopters are bounced up too, but steer themselves.
 *
 * Toffee holds wheels and feet to a crawl. Toffee tyres don't feel it.
 */
import type { GroundPoint } from '../../level/features.ts';
import type { LevelJellyBlock, LevelMarker, LevelSweets } from '../../level/types.ts';
import type { Tread } from '../physicsWorld.ts';
import type { MakeTwist, Twist, TwistContext } from './twist.ts';

export const JELLY = {
  /** How long it's sunk in before it's thrown, seconds. */
  squashSeconds: 0.12,
  /** How much of the height fallen it gives back. */
  keeps: 0.8,
  /** The lowest throw with a button held, high enough to get somewhere, and the lowest without, metres. */
  leastM: 2.2,
  leastIdleM: 0.4,
  /** The highest throw of all. */
  mostM: 5,
  /** A throw up to somewhere higher goes at least this far over its edge, and this many times as high: a tall bank is steep. */
  overEdgeM: 1.3,
  overEdgeTimes: 1.5,
  /** No throw goes along faster than this, m/s: a further one goes higher instead. */
  mostAlong: 11,
  /** How hard it's helped along, m/s². More than a booster pushes. */
  helps: 22,
  /** Steering the other way in the air gives all that up, and pulls back this hard instead, m/s². */
  turnsBack: 8,
  /** A helicopter that isn't falling is thrown this high, and no higher than that plus half its fall. */
  helicopterM: 1.6,
  /** A throw lower than this is only a wobble, not worth a sound. */
  heardFromM: 1,
} as const;

export const TOFFEE_GROUND = {
  /** It lets you go about this fast, m/s... */
  speed: 4,
  /** ...and pulls back this hard for every m/s over that. */
  hold: 6,
  /** What rolls over it or floats above it. */
  slides: ['toffee', 'hover'] as readonly Tread[],
  /** A puddle this far ahead is worth a word, metres. */
  noticeM: 14,
} as const;

export const DOUGHNUT = {
  /** Its own size, and how near the middle of a vehicle has to come. */
  radiusM: 0.8,
  reachM: 2,
  heals: 10,
} as const;

interface Sunk {
  block: LevelJellyBlock;
  /** How far it fell to get here, metres. */
  fell: number;
  timeLeft: number;
}

/** On its way through the air to `to`, the ground at the landing. */
interface Flight {
  to: GroundPoint;
  /** How far its middle was above the jelly as it was thrown. */
  rides: number;
  /** Which way that is: 1 is right, 0 is nowhere. */
  way: -1 | 0 | 1;
}

/** How high to throw, to come down `rise` metres higher and `distance` along without going too fast. */
function heightFor(rise: number, distance: number, gravity: number): number {
  const seconds = Math.abs(distance) / JELLY.mostAlong;
  // Up and down again in that time, and then the bit more that it lands higher up.
  const far = (gravity * seconds * seconds) / 8 + rise / 2;
  return Math.max(far, rise + JELLY.overEdgeM, rise * JELLY.overEdgeTimes);
}

export class SugarRush implements Twist {
  /** Doughnuts eaten since the last flag. They're back when you are. */
  readonly eaten = new Set<string>();
  private readonly said = new Set<string>();
  private sunk: Sunk | null = null;
  private flight: Flight | null = null;
  /** The fastest it was falling since it last touched something, m/s. */
  private falling = 0;
  private inToffee = false;

  constructor(private readonly sweets: LevelSweets) {}

  before(ctx: TwistContext): void {
    if (!ctx.me.alive()) return;
    this.stick(ctx);
    if (this.sunk) this.squash(this.sunk, ctx);
    if (this.flight) this.carry(this.flight, ctx);
  }

  after(ctx: TwistContext): void {
    this.touchJelly(ctx);
    this.eat(ctx);
    this.lookAhead(ctx);
  }

  reset(): void {
    this.sunk = null;
    this.flight = null;
    this.falling = 0;
    this.inToffee = false;
    this.eaten.clear();
  }

  // ---------------------------------------------------------------- jelly

  private touchJelly(ctx: TwistContext): void {
    const { car, me, tuning } = ctx;
    const touching = car.shareOn('jelly') > 0;
    if (touching && !this.sunk && !this.flight) {
      const block = this.under(me.x);
      // Against the side of a block it's on its way down into the chocolate. Only a helicopter can be bounced up from there.
      if (block && (car.rotor || me.y > block.y)) this.sunk = { block, fell: (this.falling * this.falling) / (2 * tuning.gravity), timeLeft: JELLY.squashSeconds };
    }
    // It has landed, on whatever it was: that's for the next step to deal with. A walker's
    // feet can keep hold right through a small hop, so it's landing once it stops going up.
    if (this.flight && car.isGrounded() && car.chassis.getLinearVelocity().y <= 0) this.flight = null;
    this.falling = car.isGrounded() && !touching ? 0 : Math.max(this.sunk ? this.falling : 0, -car.chassis.getLinearVelocity().y);
  }

  /** The jelly under this x, allowing for a wheel hanging over its edge. */
  private under(x: number): LevelJellyBlock | null {
    const off = ({ from, to }: LevelJellyBlock) => Math.max(from - x, x - to);
    return this.sweets.jellies.reduce<LevelJellyBlock | null>((best, block) => (off(block) < 2 && (!best || off(block) < off(best)) ? block : best), null);
  }

  private squash(sunk: Sunk, ctx: TwistContext): void {
    sunk.timeLeft -= ctx.dt;
    if (sunk.timeLeft > 0) return;
    this.sunk = null;
    this.falling = 0;
    const { block, fell } = sunk;
    const { car, me, tuning: { gravity } } = ctx;
    const high = car.rotor ? Math.min(JELLY.mostM, JELLY.helicopterM + fell / 2) : this.aim(block, fell, ctx);
    car.throwUp(Math.sqrt(2 * gravity * high));
    if (high >= JELLY.heardFromM) ctx.tell(high > JELLY.mostM * 0.8 ? 'bigBounce' : 'bounce', me.x, block.y, block.id);
  }

  /** Picks where a car or a walker is going from here. Returns how high to throw it. */
  private aim(block: LevelJellyBlock, fell: number, { me, tuning }: TwistContext): number {
    const bounce = Math.min(JELLY.mostM, JELLY.keeps * fell);
    // Nothing held: straight up, and a little in from the edge.
    const resting: GroundPoint = [Math.max(block.from + 2, Math.min(block.to - 2, me.x)), block.y];
    const to = me.steer === 0 ? resting : me.steer > 0 ? block.right : block.left;
    this.flight = { to, rides: me.y - block.y, way: me.steer };
    if (me.steer === 0) return Math.max(JELLY.leastIdleM, bounce);
    return Math.max(JELLY.leastM, bounce, heightFor(to[1] - block.y, to[0] - me.x, tuning.gravity));
  }

  /** Brings its speed along to what gets it to the landing as it comes down. Change your mind in the air, and you're on your own. */
  private carry(flight: Flight, { car, me, tuning: { gravity }, dt }: TwistContext): void {
    if (me.steer === -flight.way && me.steer !== 0) return car.pushEverything(me.steer * JELLY.turnsBack, 0);
    const { x: vx, y: vy } = car.chassis.getLinearVelocity();
    const drop = me.y - (flight.to[1] + flight.rides);
    const left = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * gravity * drop))) / gravity;
    if (left < 2 * dt) return;
    const missing = (flight.to[0] - me.x) / left - vx;
    car.pushEverything(Math.max(-JELLY.helps, Math.min(JELLY.helps, missing / dt)), 0);
  }

  // ---------------------------------------------------------------- toffee

  private stick(ctx: TwistContext): void {
    const { car, me } = ctx;
    const stuck = car.shareOn('toffee', TOFFEE_GROUND.slides);
    const inToffee = car.shareOn('toffee') > 0;
    if (inToffee && !this.inToffee) ctx.tell(stuck > 0 ? 'toffee' : 'rollsOver', me.x, me.y);
    this.inToffee = inToffee;
    const { x: vx } = car.chassis.getLinearVelocity();
    const over = Math.abs(vx) - TOFFEE_GROUND.speed;
    if (stuck > 0 && over > 0) car.pushEverything(-Math.sign(vx) * TOFFEE_GROUND.hold * over * stuck, 0);
  }

  // ---------------------------------------------------------------- doughnuts, and what to say

  private eat(ctx: TwistContext): void {
    const { me } = ctx;
    for (const { id, x, y } of this.uneaten()) {
      if (Math.hypot(x - me.x, y - me.y) > DOUGHNUT.reachM) continue;
      this.eaten.add(id);
      me.heal(DOUGHNUT.heals);
      ctx.tell('doughnut', x, y, id);
    }
  }

  private uneaten(): LevelMarker[] {
    return this.sweets.doughnuts.filter(({ id }) => !this.eaten.has(id));
  }

  /** What's coming is said while there's still time to do something about it, once each. */
  private lookAhead(ctx: TwistContext): void {
    const near = (from: number) => from > ctx.me.x && from - ctx.me.x < TOFFEE_GROUND.noticeM;
    if (this.sweets.toffee.some((puddle) => near(puddle[0]![0]))) this.sayOnce(ctx, 'toffeeAhead');
    for (const { from, standing } of this.sweets.jellies) if (near(from)) this.sayOnce(ctx, standing ? 'riverAhead' : 'jellyAhead');
  }

  private sayOnce(ctx: TwistContext, what: string): void {
    if (this.said.has(what)) return;
    this.said.add(what);
    ctx.tell(what, ctx.me.x, ctx.me.y);
  }
}

export const sugarRushTwist: MakeTwist = (_world, level) => new SugarRush(level.sweets ?? { jellies: [], toffee: [], doughnuts: [] });
