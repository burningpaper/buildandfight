/**
 * Loop the loop (Funfair Frenzy). Drive at the bottom of one fast enough and
 * you go right round it, upside down at the top, and out the other side.
 *
 * Seen from the side, the way in and the way out of a loop cross, and a solid
 * one would trip, trap or throw somebody. So nothing in it is solid. It works
 * like a roller coaster: crossing the bottom at speed, the vehicle is taken
 * hold of and carried round the circle until it's back at the bottom. Its
 * speed is the real thing: lost on the way up, got back on the way down, and
 * a booster adds to it. So there are only three ways it can go:
 *
 * - fast: all the way round, and out at the speed it went in;
 * - not quite fast enough: part of the way up, then back down and out the way
 *   it came, upright. Every miss makes the next try easier, so nobody can
 *   hold a button and miss for ever;
 * - slow: straight past on the road, as if the loop weren't there.
 *
 * "Fast" is a share of the vehicle's own top speed, so tank tracks and a
 * walking robot can do it as well as a racing car. Everything works the same
 * going left.
 */
import type { LevelLoop } from '../level/types.ts';
import { wrapAngle } from './angles.ts';
import type { TwistContext } from './twists/twist.ts';
import type { Vehicle } from './vehicle.ts';

export const LOOP = {
  /** How big a loop is when the level doesn't say, metres: room for the tallest vehicle in its bottom half. */
  radius: 5,
  /** The speed that just gets round, as a share of the vehicle's own top speed... */
  need: 0.75,
  /** ...and how much of that is left after each miss. */
  easier: 0.7,
  /** Slower than this share of its top speed, it drives on past. */
  least: 0.4,
  /** Once it's this close to the top, it goes over, at least this fast, m/s: nobody hangs there. */
  overTheTopDegrees: 25,
  overTheTopSpeed: 2.5,
  /** Higher off the road than this, a car has hopped past it, metres. */
  highestIn: 2.5,
  /** A helicopter is carried round at the height it came in at, but never closer to the middle than this, metres. */
  tightest: 2,
  /** A bounce or a lean it came in with is gone after this much of the loop, metres. */
  settles: 4,
  /** Half the distance between the wheels: on a curve, the middle of a car is a little closer in. */
  halfWheelbase: 1.2,
  /** Where it should be and where it is this far apart: something else has moved it, metres. */
  lost: 1.5,
} as const;

/** How high the middle of a vehicle rides, until it has been seen standing near the loop, metres. */
const USUAL_STANDING_M = 0.7;
/** Near enough to a loop to see how high it rides there, metres. */
const NEAR_M = 6;

export type LoopEvent = 'loopIn' | 'loopRound' | 'loopMissed';

/** A vehicle on its way round. */
interface Ride {
  loop: LevelLoop;
  /** How far round, radians: 0 at the bottom, and growing anticlockwise, which is the way round when driving right. */
  round: number;
  /** Along the circle, m/s; negative is clockwise. */
  speed: number;
  /** 1 came in from the left, -1 from the right. */
  way: 1 | -1;
  /** What gravity amounts to here, m/s², so that `need` just gets it to the top. */
  gravity: number;
  /** How high its middle rides over the track, metres. */
  standing: number;
  /** What it came in with over that, and how far it leant. */
  lift: number;
  lean: number;
  travelled: number;
}

export class Loops {
  private ride: Ride | null = null;
  private lastX: number | null = null;
  private standing = USUAL_STANDING_M;
  private readonly misses = new Map<string, number>();

  constructor(private readonly loops: readonly LevelLoop[] = []) {}

  /** The loop it's in, and how far round, radians. For the camera and for drawing. */
  get riding(): { loop: LevelLoop; round: number } | null {
    return this.ride && { loop: this.ride.loop, round: this.ride.round };
  }

  /** The speed that gets this vehicle round, m/s. */
  speedFor(loop: LevelLoop, car: Vehicle): number {
    return car.topSpeed() * (loop.need ?? LOOP.need) * LOOP.easier ** (this.misses.get(loop.id) ?? 0);
  }

  /** Call once per step, after world.step(). */
  after({ car, dt, tell }: TwistContext): void {
    if (this.ride) this.carryOn(this.ride, car, dt, tell);
    else this.watch(car, tell);
  }

  /** The vehicle has been put somewhere else. */
  reset(): void {
    this.ride = null;
    this.lastX = null;
    this.misses.clear();
  }

  private watch(car: Vehicle, tell: TwistContext['tell']): void {
    const { x, y } = car.at();
    const from = this.lastX;
    this.lastX = x;
    const loop = this.loops.find((one) => Math.abs(one.x - x) < NEAR_M);
    if (!loop) return;
    if (car.isGrounded()) this.standing = y - loop.y;
    if (from === null || Math.abs(x - from) > LOOP.lost || from < loop.x === x < loop.x) return;
    if (!this.goesIn(loop, car, x > from ? 1 : -1)) return;
    this.ride = this.start(loop, car);
    car.takeHold();
    tell('loopIn' satisfies LoopEvent, loop.x, loop.y, loop.id);
  }

  private goesIn(loop: LevelLoop, car: Vehicle, way: 1 | -1): boolean {
    const height = car.at().y - loop.y;
    const highest = car.rotor ? loop.radius - LOOP.tightest : LOOP.highestIn;
    const fastEnough = car.chassis.getLinearVelocity().x * way >= car.topSpeed() * LOOP.least;
    return fastEnough && height > 0 && height < highest && car.down === 1 && !car.floating && Math.abs(car.lean()) < Math.PI / 4;
  }

  private start(loop: LevelLoop, car: Vehicle): Ride {
    const { x, y } = car.at();
    const speed = car.chassis.getLinearVelocity().x;
    const standing = car.rotor ? y - loop.y : this.standing;
    const radius = loop.radius - standing;
    return {
      loop, standing, speed, way: speed > 0 ? 1 : -1, lift: y - loop.y - standing, lean: car.lean(), travelled: 0,
      round: Math.asin((x - loop.x) / radius),
      gravity: this.speedFor(loop, car) ** 2 / (4 * radius),
    };
  }

  private carryOn(ride: Ride, car: Vehicle, dt: number, tell: TwistContext['tell']): void {
    const expected = placeOn(ride);
    const { x, y } = car.at();
    if (Math.hypot(x - expected.x, y - expected.y) > LOOP.lost) return this.release(car);
    roll(ride, car.boostPush(), dt);
    const { loop, round, way } = ride;
    const allRound = round * way >= 2 * Math.PI;
    const backDown = round * way < 0;
    if (!allRound && !backDown) return car.carry(placeOn(ride), ride.travelled);
    // Back on the flat, it stops turning.
    car.carry({ ...placeOn(ride), spin: 0 }, ride.travelled);
    this.release(car);
    if (allRound) this.misses.delete(loop.id);
    else this.misses.set(loop.id, (this.misses.get(loop.id) ?? 0) + 1);
    tell((allRound ? 'loopRound' : 'loopMissed') satisfies LoopEvent, loop.x, loop.y, loop.id);
  }

  private release(car: Vehicle): void {
    car.letGo();
    this.ride = null;
    this.lastX = car.at().x;
  }
}

/** One step round the circle. */
function roll(ride: Ride, boost: number, dt: number): void {
  ride.speed += (boost - ride.gravity * Math.sin(ride.round)) * dt;
  const fromTop = Math.PI - Math.abs(wrapAngle(ride.round));
  if (fromTop < (LOOP.overTheTopDegrees * Math.PI) / 180 && Math.abs(ride.speed) < LOOP.overTheTopSpeed) ride.speed = ride.way * LOOP.overTheTopSpeed;
  ride.round += (ride.speed / (ride.loop.radius - ride.standing)) * dt;
  ride.travelled += ride.speed * dt;
}

/** Where the vehicle is at this point of the circle, and how it's moving. */
function placeOn({ loop, round, way, speed, standing, lift, lean }: Ride) {
  const radius = loop.radius - standing;
  const sinceIn = Math.abs(round) * radius;
  const fromBottom = Math.abs(wrapAngle(round)) * radius;
  const left = round * way > Math.PI ? 0 : Math.max(0, 1 - sinceIn / LOOP.settles);
  const curve = loop.radius - Math.sqrt(loop.radius ** 2 - LOOP.halfWheelbase ** 2);
  const out = radius - curve * Math.min(1, fromBottom / LOOP.halfWheelbase) - lift * left;
  return {
    x: loop.x + out * Math.sin(round),
    y: loop.y + loop.radius - out * Math.cos(round),
    angle: wrapAngle(round + lean * left),
    vx: speed * Math.cos(round),
    vy: speed * Math.sin(round),
    spin: speed / radius,
  };
}
