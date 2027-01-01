/**
 * Pixel Planet: inside a video game.
 *
 * Spring blocks throw a vehicle up and along to the next platform, so nobody
 * needs a jump button:
 *
 *   drive on to one ──▶ thrown the way you're steering ──▶ the next landing
 *   stop on one     ──▶ thrown straight up, once         ──▶ back on the block
 *
 * The power-up boxes hang where those throws go. A box is bumped by touching
 * it, and it's too high to touch from the road: that takes a spring, a ramp,
 * or flying. It isn't solid, so it can't stop anybody or tip anybody over.
 *
 * Which boxes I've used is known only to my own device, so everyone in the
 * level has their own go at every box, and nobody has to race for one. What a
 * box gave me is told to the others, to draw (`says`).
 */
import { isGun } from '../../parts.ts';
import type { Build } from '../../build.ts';
import { BOX, noPixels, type LevelPixels, type PixelBox, type PixelSpring, type Power } from '../../level/sections/pixels.ts';
import { heightToGo, helpAlong, type Arc } from '../arc.ts';
import type { Vehicle } from '../vehicle.ts';
import type { MakeTwist, Twist, TwistContext } from './twist.ts';

export const SPRING = {
  /** The lowest throw that goes somewhere, and how far it goes over a higher landing's edge, metres. */
  leastM: 2,
  overEdgeM: 1.3,
  /** With no box overhead, whoever stops on it goes up this far, once. */
  idleM: 1.5,
  /** The top of the vehicle goes this far into a box it's thrown up to, metres. */
  intoBoxM: 0.3,
  /** No throw goes along faster than this, m/s: a further one goes higher instead. */
  mostAlong: 11,
  /** How hard it's helped along, m/s². */
  helps: 22,
  /** Steering the other way in the air gives all that up, and pulls back this hard instead, m/s². */
  turnsBack: 8,
  /** Wheels this close to the block are on it, metres. Hover pads never quite touch, and big wheels skip along after a landing. */
  touchM: 0.8,
  /** Whoever bounces along a platform is brought down on a spring up to this far ahead, metres. */
  guidesM: 10,
} as const;

export const POWERS = {
  /** What a heart mends. A full bar is 100. */
  heartMends: 25,
  boltSeconds: 5,
  /** How many times as fast guns recharge. */
  boltTimes: 2,
  starSeconds: 4,
} as const;

/** What's ahead is said while there's still time to look for it, metres. */
const NOTICE_M = 13;

interface Flight extends Arc {
  /** Which way that is: 1 is right, 0 is straight up. */
  way: -1 | 0 | 1;
  /** No spring threw it: it's only being brought down on one. */
  guided?: boolean;
}

/** What a box has in it for this vehicle: quick guns are no use without any. */
export function powerFor(box: PixelBox, build: Build): Power {
  const armed = Object.values(build.parts).some((part) => isGun(part));
  return box.power === 'bolt' && !armed ? 'heart' : box.power;
}

interface Hull {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The box round all of a vehicle's solid pieces. */
function hullOf(car: Vehicle): Hull {
  const hull: Hull = { left: Infinity, right: -Infinity, top: -Infinity, bottom: Infinity };
  for (const body of car.bodies()) {
    for (let fixture = body.getFixtureList(); fixture; fixture = fixture.getNext()) {
      if (fixture.isSensor()) continue;
      const { lowerBound, upperBound } = fixture.getAABB(0);
      hull.left = Math.min(hull.left, lowerBound.x);
      hull.right = Math.max(hull.right, upperBound.x);
      hull.bottom = Math.min(hull.bottom, lowerBound.y);
      hull.top = Math.max(hull.top, upperBound.y);
    }
  }
  return hull;
}

const touches = (hull: Hull, { x, y }: PixelBox): boolean =>
  hull.right > x - BOX.halfWidth && hull.left < x + BOX.halfWidth && hull.top > y - BOX.halfHeight && hull.bottom < y + BOX.halfHeight;

export class PixelPlanet implements Twist {
  /** Boxes I've bumped since the last flag. They're back when I am. */
  readonly used = new Set<string>();
  private readonly said = new Set<string>();
  private flight: Flight | null = null;
  /** The spring that has just thrown me straight up. It won't again until I've been off it. */
  private spent: PixelSpring | null = null;
  private quickLeft = 0;
  private safeLeft = 0;

  constructor(private readonly pixels: LevelPixels) {}

  /** How much is left of quick guns and of being safe: both 0 to 1. */
  get powers(): { quick: number; safe: number } {
    return { quick: this.quickLeft / POWERS.boltSeconds, safe: this.safeLeft / POWERS.starSeconds };
  }

  before(ctx: TwistContext): void {
    if (!ctx.me.alive() || ctx.car.rotor || ctx.car.down === -1) return;
    // Something else is moving it, and will put it down somewhere else.
    if (ctx.car.held) {
      this.flight = null;
      return;
    }
    if (!this.flight || this.flight.guided) this.spring(ctx);
    if (this.flight) this.fly(this.flight, ctx);
  }

  after(ctx: TwistContext): void {
    if (this.quickLeft > 0) ctx.recharge(ctx.dt * (POWERS.boltTimes - 1));
    this.quickLeft = Math.max(0, this.quickLeft - ctx.dt);
    this.safeLeft = Math.max(0, this.safeLeft - ctx.dt);
    this.bump(ctx);
    this.lookAhead(ctx);
  }

  soften(amount: number): number {
    return this.safeLeft > 0 ? 0 : amount;
  }

  reset(): void {
    this.flight = null;
    this.spent = null;
    this.quickLeft = 0;
    this.safeLeft = 0;
    this.used.clear();
  }

  says(): number[] {
    const { quick, safe } = this.powers;
    return quick > 0 || safe > 0 ? [quick, safe] : [];
  }

  // ---------------------------------------------------------------- springs

  private spring(ctx: TwistContext): void {
    const { car, me, tuning: { gravity } } = ctx;
    const under = this.under(ctx);
    if (this.spent && !isOver(this.spent, me.x)) this.spent = null;
    if (!under) return this.guide(ctx);
    if (under === this.spent && me.steer === 0) return;
    this.flight = { to: landingFrom(under, me.steer), rides: me.y - under.y, way: me.steer };
    this.spent = me.steer === 0 ? under : null;
    car.throwUp(Math.sqrt(2 * gravity * this.heightFrom(under, ctx)));
    ctx.tell('spring', me.x, under.y, under.id);
  }

  /** The spring it's standing on or rolling over. */
  private under({ car, me }: TwistContext): PixelSpring | null {
    const spring = this.pixels.springs.find((one) => isOver(one, me.x) && me.y > one.y && me.y < one.y + 3);
    return spring && (car.isGrounded() || hullOf(car).bottom < spring.y + SPRING.touchM) ? spring : null;
  }

  /** Bouncy wheels, or a hop, would carry it clean over the next spring and off the platform. So it's brought down on that spring. */
  private guide({ car, me }: TwistContext): void {
    const overAPit = this.pixels.pits.some(({ from, to }) => me.x > from && me.x < to);
    if (this.flight || !overAPit || me.steer !== 1 || car.isGrounded() || car.chassis.getLinearVelocity().y < 1) return;
    const feet = hullOf(car).bottom;
    const next = this.pixels.springs.find(({ from, y }) => from > me.x && from - me.x < SPRING.guidesM && Math.abs(feet - y) < 2);
    if (next) this.flight = { to: [(next.from + next.to) / 2, next.y], rides: me.y - feet, way: me.steer, guided: true };
  }

  private heightFrom(spring: PixelSpring, { car, me, tuning: { gravity } }: TwistContext): number {
    const wanted = this.pixels.boxes.find(({ id }) => id === (me.steer > 0 ? spring.ahead : me.steer === 0 ? spring.above : undefined));
    const toBox = wanted ? wanted.y - BOX.halfHeight + SPRING.intoBoxM - hullOf(car).top : 0;
    if (me.steer === 0) return Math.max(SPRING.idleM, toBox);
    const [x, y] = landingFrom(spring, me.steer);
    const rise = y - spring.y;
    return Math.max(SPRING.leastM, toBox, rise + SPRING.overEdgeM, heightToGo(x - me.x, rise, gravity, SPRING.mostAlong));
  }

  /** Helped along until it lands. Change your mind in the air, and you're on your own. */
  private fly(flight: Flight, { car, me, tuning, dt }: TwistContext): void {
    const falling = car.chassis.getLinearVelocity().y <= 0;
    const arrived = car.isGrounded() || me.y < flight.to[1] + flight.rides + 0.05;
    if (falling && arrived) this.flight = null;
    else if (me.steer !== 0 && me.steer === -flight.way) car.pushEverything(me.steer * SPRING.turnsBack, 0);
    else helpAlong(car, flight, tuning.gravity, SPRING.helps, dt);
  }

  // ---------------------------------------------------------------- boxes

  private bump(ctx: TwistContext): void {
    const near = this.pixels.boxes.filter(({ id, x }) => !this.used.has(id) && Math.abs(x - ctx.me.x) < 4);
    if (near.length === 0) return;
    const hull = hullOf(ctx.car);
    for (const box of near) if (touches(hull, box)) this.open(box, ctx);
  }

  private open(box: PixelBox, { car, me, tell }: TwistContext): void {
    this.used.add(box.id);
    const power = powerFor(box, car.build);
    if (power === 'heart') me.heal(POWERS.heartMends);
    if (power === 'bolt') this.quickLeft = POWERS.boltSeconds;
    if (power === 'star') this.safeLeft = POWERS.starSeconds;
    tell(power, box.x, box.y, box.id);
  }

  // ---------------------------------------------------------------- what to say

  private lookAhead(ctx: TwistContext): void {
    const near = (x: number) => x > ctx.me.x && x - ctx.me.x < NOTICE_M;
    if (this.pixels.boxes.some(({ x }) => near(x))) this.sayOnce(ctx, 'boxAhead');
    if (this.pixels.pits.some(({ from }) => near(from))) this.sayOnce(ctx, 'pitAhead');
  }

  private sayOnce(ctx: TwistContext, what: string): void {
    if (this.said.has(what)) return;
    this.said.add(what);
    ctx.tell(what, ctx.me.x, ctx.me.y);
  }
}

const isOver = ({ from, to }: PixelSpring, x: number): boolean => x > from && x < to;

/** Where it throws whoever steers this way. Nobody steering: straight up, and back on it. */
function landingFrom(spring: PixelSpring, steer: -1 | 0 | 1): Arc['to'] {
  if (steer === 0) return [(spring.from + spring.to) / 2, spring.y];
  return steer > 0 ? spring.right : spring.left;
}

export const pixelPlanetTwist: MakeTwist | null = (_world, level) => new PixelPlanet(level.pixels ?? noPixels());
