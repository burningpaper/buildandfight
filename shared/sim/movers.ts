/**
 * Things you ride: train wagons, lifts, crane platforms and swinging girders
 * (Train Yard and Skyscraper Site), and mine carts (Crystal Caverns).
 *
 * Three rules keep them kind:
 *
 * - Where a platform is depends on the time and nothing else. Two devices
 *   that agree on the time agree on every platform, so nothing about them is
 *   ever sent. Together, that time is the game server's clock (`follow`);
 *   alone, it's simply how long you've been driving.
 * - A platform only holds you up from above. Coming at you from the side, or
 *   down on top of you, it passes through. So nobody can be squashed, pushed
 *   through the floor or wedged against a wall, however a level is laid out.
 * - Robots don't see them. They stay on solid ground, where their fight is.
 *   Only a Boingo will jump on a mine cart (robots/stowaways.ts).
 *
 * Metres, x right, y up. Seconds.
 */
import { Polygon, Vec2, type Body, type Contact, type Fixture, type World } from 'planck';
import type { GroundPoint } from '../level/features.ts';
import type { LevelMotion, LevelMover, LevelRailMark } from '../level/types.ts';
import { CATEGORY, GROUND_FRICTION, type FixtureTag } from './physicsWorld.ts';
import { topAt } from './pillars.ts';

export const MOVER = {
  /** How deep a platform's solid part is, under its top. */
  thickness: 0.4,
  /** Further off the shared clock than this, it jumps straight there, seconds. */
  jumpS: 1,
  /** Less than that, it catches up by running this much faster or slower at most. */
  mostHurry: 0.1,
  /** With no word from the shared clock for this long, it stops catching up, seconds. */
  heedS: 1,
  /** The middle of a vehicle this close above a platform is riding it. */
  rideHeight: 2,
} as const;

/** A move longer than this in one step isn't a move: it has gone round to the start again. */
const WRAP_M = 2;

export interface Mover {
  readonly def: LevelMover;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Something on a platform: which one, and how far from its middle. */
export interface Ride {
  id: string;
  x: number;
  y: number;
}

/** Where something moving this way is at `time`. */
export function motionAt(motion: LevelMotion, time: number): { x: number; y: number } {
  switch (motion.kind) {
    case 'loop': {
      const [ax, ay] = motion.from;
      const [bx, by] = motion.to;
      const length = Math.hypot(bx - ax, by - ay);
      const along = wrap((motion.start ?? 0) + motion.speed * time, length) / length;
      return { x: ax + (bx - ax) * along, y: ay + (by - ay) * along };
    }
    case 'shuttle': {
      const { stops, travel, wait } = motion;
      // Out along the stops and back again: 0, 1, 2, 1, 0...
      const legs = (stops.length - 1) * 2;
      const t = wrap((motion.start ?? 0) + time, legs * (travel + wait));
      const leg = Math.min(legs - 1, Math.floor(t / (travel + wait)));
      const stopFor = (n: number) => stops[n < stops.length ? n : legs - n]!;
      const [ax, ay] = stopFor(leg);
      const [bx, by] = stopFor(leg + 1);
      const along = ease(Math.max(0, t - leg * (travel + wait) - wait) / travel);
      return { x: ax + (bx - ax) * along, y: ay + (by - ay) * along };
    }
    case 'swing': {
      const { pivot, length, degrees, period } = motion;
      const angle = ((degrees * Math.PI) / 180) * Math.sin((2 * Math.PI * ((motion.start ?? 0) + time)) / period);
      return { x: pivot[0] + Math.sin(angle) * length, y: pivot[1] - Math.cos(angle) * length };
    }
    case 'circle': {
      const { middle, radius, stops, degrees, travel, wait } = motion;
      const t = (motion.start ?? 0) + time;
      const stop = Math.floor(t / (travel + wait));
      const along = ease(Math.max(0, t - stop * (travel + wait) - wait) / travel);
      const angle = (degrees * Math.PI) / 180 + (2 * Math.PI * (stop + along)) / stops;
      return { x: middle[0] + Math.cos(angle) * radius, y: middle[1] + Math.sin(angle) * radius };
    }
    case 'rails':
      return alongRails(motion.marks, wrap((motion.start ?? 0) + time, motion.marks.at(-1)!.t));
  }
}

/** A smooth curve through both marks that leaves one, and comes to the other, just as fast as they say: no jolt for whoever is riding. */
function alongRails(marks: readonly LevelRailMark[], t: number): { x: number; y: number } {
  const next = Math.max(1, marks.findIndex((mark) => mark.t >= t));
  const [a, b] = [marks[next - 1]!, marks[next]!];
  const long = b.t - a.t;
  const u = (t - a.t) / long;
  const [fromB, leaving, coming] = [u * u * (3 - 2 * u), u * (1 - u) * (1 - u) * long, u * u * (u - 1) * long];
  return {
    x: a.x + (b.x - a.x) * fromB + a.vx * leaving + b.vx * coming,
    y: a.y + (b.y - a.y) * fromB + a.vy * leaving + b.vy * coming,
  };
}

const wrap = (value: number, length: number): number => ((value % length) + length) % length;
/** Starts and stops gently. */
const ease = (t: number): number => t * t * (3 - 2 * t);

export class Movers {
  readonly movers: Mover[];
  private readonly bodies: Body[];
  private readonly oneWay: OneWay;
  private now = 0;
  private hurry = 0;
  /** Seconds since the shared clock last said anything. */
  private unheard = 0;

  constructor(world: World, defs: readonly LevelMover[] = []) {
    this.movers = defs.map((def) => ({ def, ...motionAt(def.motion, 0), vx: 0, vy: 0 }));
    this.bodies = this.movers.map((mover) => addMover(world, mover));
    this.oneWay = new OneWay(world);
  }

  /** The time everything here moves by. A level's other dangers keep to it too. */
  get time(): number {
    return this.now;
  }

  /**
   * The shared clock says it's `time`. A little out, it drifts there without
   * anyone noticing. A long way out (just arrived, or the device was asleep)
   * it jumps. True if it jumped: whoever was riding isn't any more.
   */
  follow(time: number): boolean {
    const out = time - this.now;
    this.hurry = 0;
    this.unheard = 0;
    if (Math.abs(out) <= MOVER.jumpS) {
      this.hurry = Math.max(-MOVER.mostHurry, Math.min(MOVER.mostHurry, out));
      return false;
    }
    this.now = time;
    this.movers.forEach((mover, i) => {
      Object.assign(mover, motionAt(mover.def.motion, time), { vx: 0, vy: 0 });
      this.bodies[i]!.setTransform(new Vec2(mover.x, mover.y), 0);
      this.bodies[i]!.setLinearVelocity(new Vec2(0, 0));
    });
    return true;
  }

  /** Call just before the world steps: it sets each platform moving to where it will be. */
  step(dt: number): void {
    this.unheard += dt;
    if (this.unheard > MOVER.heedS) this.hurry = 0;
    this.now += dt * (1 + this.hurry);
    this.oneWay.step();
    this.movers.forEach((mover, i) => {
      const body = this.bodies[i]!;
      const next = motionAt(mover.def.motion, this.now);
      const from = body.getPosition();
      const [dx, dy] = [next.x - from.x, next.y - from.y];
      const wrapped = Math.hypot(dx, dy) > WRAP_M;
      if (wrapped) body.setTransform(new Vec2(next.x, next.y), 0);
      mover.x = next.x;
      mover.y = next.y;
      mover.vx = wrapped ? 0 : dx / dt;
      mover.vy = wrapped ? 0 : dy / dt;
      body.setLinearVelocity(new Vec2(mover.vx, mover.vy));
    });
  }

  /** How far (x, y) is above this platform's top, metres. */
  heightOver(mover: Mover, x: number, y: number): number {
    const top = topAt(mover.def.top, x - mover.x);
    return top === null ? Infinity : y - mover.y - top;
  }

  /** The platform something with its middle at (x, y) is riding, if any. */
  under(x: number, y: number): Mover | null {
    return (
      this.movers.find((mover) => {
        const top = topAt(mover.def.top, x - mover.x);
        return top !== null && y > mover.y + top && y < mover.y + top + MOVER.rideHeight;
      }) ?? null
    );
  }

  /** What something with its middle at (x, y) is riding, if anything. */
  rideAt(x: number, y: number): Ride | null {
    const mover = this.under(x, y);
    return mover && { id: mover.def.id, x: x - mover.x, y: y - mover.y };
  }

  /** Where something on that ride is now. */
  placeOf(ride: Ride): { x: number; y: number } | null {
    const mover = this.movers.find(({ def }) => def.id === ride.id);
    return mover ? { x: mover.x + ride.x, y: mover.y + ride.y } : null;
  }
}

function addMover(world: World, { def, x, y }: Mover): Body {
  const body = world.createBody({ type: 'kinematic', position: new Vec2(x, y) });
  for (let i = 1; i < def.top.length; i++) {
    const [ax, ay] = def.top[i - 1]!;
    const [bx, by] = def.top[i]!;
    const slab = [[ax, ay], [bx, by], [bx, by - MOVER.thickness], [ax, ay - MOVER.thickness]] as const;
    body.createFixture(new Polygon(slab.map(([px, py]) => new Vec2(px, py))), {
      friction: GROUND_FRICTION,
      filterCategoryBits: CATEGORY.mover,
      filterMaskBits: CATEGORY.car,
      userData: { kind: 'ground', id: def.id, deck: def.top, train: def.motion.kind === 'loop' || def.motion.kind === 'rails', ...(def.look === 'mineCart' ? { cart: true } : {}), ...(def.storey ? { storey: true } : {}) } satisfies FixtureTag,
    });
  }
  return body;
}

/** Something that was passing through a platform is clear of it once it's no further in than this, metres. */
const CLEAR_M = 0.06;

/** A wheel passing through with its middle no higher than this over the top won't get back up on it, metres. */
const HANGING_M = 0.2;

/** Touching at a steeper angle than this isn't standing on it: the upward part of the push. */
const STANDING = 0.5;

/**
 * Only a wheel or a hull whose middle is above the platform feels it. One
 * that was passing through goes on doing so until it's clear: a wagon's ramp
 * going by under a parked car would otherwise get hold of it halfway up the
 * wheel, and throw it.
 *
 * A hull goes through whatever its wheels are going through. If it didn't, a
 * car driving off a lift a moment too soon would land on its belly, with its
 * wheels hanging inside the platform, and have no way of driving off. Not on
 * a train, where it would sink in front of the station it's arriving at.
 */
class OneWay {
  /** Who is passing through what, and whether it was still in there last step. */
  private readonly passing = new Map<Body, Map<Body, boolean>>();

  constructor(world: World) {
    world.on('pre-solve', (contact) => this.look(contact));
  }

  /** Before each world step: whoever wasn't in there last time has come out. */
  step(): void {
    for (const riders of this.passing.values()) {
      for (const [rider, inside] of riders) {
        if (inside) riders.set(rider, false);
        else riders.delete(rider);
      }
    }
  }

  private look(contact: Contact): void {
    const [a, b] = [contact.getFixtureA(), contact.getFixtureB()];
    const deck = deckOf(a) ? a : deckOf(b) ? b : null;
    // A tower has its own rule (oneWayFloors.ts).
    if (!deck || isStorey(deck)) return;
    const platform = deck.getBody();
    const rider = (deck === a ? b : a).getBody();
    const [at, from] = [rider.getPosition(), platform.getPosition()];
    const riders = this.passing.get(platform) ?? new Map<Body, boolean>();
    const isBelow = (point: Vec2, above = 0) => point.y <= from.y + topNear(deckOf(deck)!, point.x - from.x) + above;
    const hanging = !isTrain(deck) && wheelsOf(rider).some((wheel) => riders.has(wheel) && isBelow(wheel.getPosition(), HANGING_M));
    const stillInside = riders.has(rider) && depthOf(contact) > CLEAR_M;
    if (isBelow(at) || hanging || stillInside || fromTheSide(contact)) riders.set(rider, true);
    if (!riders.has(rider)) return;
    this.passing.set(platform, riders);
    contact.setEnabled(false);
  }
}

/** The wheels on a hull: the round things joined to it. */
function wheelsOf(hull: Body): Body[] {
  const wheels: Body[] = [];
  for (let edge = hull.getJointList(); edge; edge = edge.next ?? null) {
    if (edge.other?.getFixtureList()?.getType() === 'circle') wheels.push(edge.other);
  }
  return wheels;
}

/** How far into each other two touching things are, metres. */
const depthOf = (contact: Contact): number => -Math.min(0, ...(contact.getWorldManifold(null)?.separations ?? []));

/** A platform holds things up; its ends are nothing to run into. */
const fromTheSide = (contact: Contact): boolean => Math.abs(contact.getWorldManifold(null)?.normal.y ?? 1) < STANDING;

const isTrain = (deck: Fixture): boolean => (deck.getUserData() as FixtureTag).train === true;

const deckOf = (fixture: Fixture) => (fixture.getUserData() as FixtureTag | null)?.deck ?? null;

const isStorey = (fixture: Fixture) => (fixture.getUserData() as FixtureTag).storey === true;

/** The height of the deck at `x`, or at its nearest end. */
export function topNear(top: readonly GroundPoint[], x: number): number {
  return topAt(top, Math.max(top[0]![0], Math.min(top[top.length - 1]![0], x))) ?? top[0]![1];
}
