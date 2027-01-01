/**
 * The Boat hull (Pirate Cove's prize), slung under a car. Deep water that
 * would put any other car back at the flag holds this one up: it bobs, drives
 * slowly across, and comes out at the far side.
 *
 * A beach it simply drives up. At a bank or a quay it can't, so after pushing
 * at it for a moment it's lifted up and over. If that doesn't work either, it
 * lets itself sink, and the run puts it back at the flag like anyone else:
 * nobody is left floating about.
 *
 * It's for the surface of water. Deep Sea has none to float on, and there the
 * hull does nothing. An energy fence stands in the way over water as it does
 * on land.
 */
import { Vec2 } from 'planck';
import type { LevelWater } from '../../level/types.ts';
import { levelOut } from '../angles.ts';
import type { Gadget, GadgetContext } from './gadget.ts';

export const HULL = {
  /** Its middle floats this far above the water, and bobs this much up and down, metres, this often, seconds. */
  rides: 0.35,
  bob: 0.1,
  bobSeconds: 2.4,
  /** How firmly the water holds it up (1/s², 1/s), and the hardest it pushes, m/s². */
  hold: 14,
  holdDamping: 6,
  maxLift: 45,
  /** As fast as it goes on water, m/s, and how quickly it gets there, 1/s. A boost still pushes. */
  speed: 5,
  gain: 1.6,
  levelGain: 50,
  /** Slower than this, m/s, for this long, seconds, it's up against something. */
  blockedSpeed: 0.5,
  blockedS: 0.4,
  /** Then it goes up this fast, and on at this speed, m/s, to at most this far above the water, metres. */
  climbSpeed: 3.5,
  overSpeed: 3,
  climbM: 7,
  /** Going up and not getting any higher for this long, seconds, there's a bridge or a roof on top of it, and it sinks. */
  pinnedS: 1.5,
  /** This long without getting anywhere, seconds, and it sinks. */
  sinksAfterS: 9,
} as const;

/** Further below the surface than this, it's under something, not in the water, metres. */
const DEEPEST_M = 12;
/** Having moved this far on the water, it isn't stuck. */
const SOMEWHERE_M = 1.5;
/** ...nor is a climb that has got this much higher. */
const HIGHER_M = 0.2;

class BoatHull implements Gadget {
  readonly id = 'hull';
  private afloat = false;
  private time = 0;
  /** Seconds it has been up against something. */
  private blocked = 0;
  private climbing = false;
  /** How high this climb has got, and when it last got higher. */
  private climb = { y: -Infinity, time: 0 };
  /** Where it last got anywhere, and how long ago. */
  private since = { x: 0, time: 0 };
  private sunk = false;

  before(ctx: GadgetContext): void {
    const { car, dt } = ctx;
    this.time += dt;
    const { x, y } = car.at();
    const pool = ctx.level.water?.find(({ from, to }) => x > from && x < to);
    const near = pool !== undefined && !this.sunk && y > pool.y - DEEPEST_M && (this.climbing || y < pool.y + HULL.rides + HULL.bob);
    if (!near) return this.leave();
    if (!this.afloat) this.arrive(ctx, pool);
    const way = Number(ctx.controls.right) - Number(ctx.controls.left);
    this.feelFor(way, car, pool.y, dt);
    this.push(ctx, way, pool.y);
  }

  floats(): boolean {
    return !this.sunk;
  }

  reset(): void {
    this.sunk = false;
    this.leave();
  }

  /** 1 on the water. */
  shows(): number[] {
    return [this.afloat ? 1 : 0];
  }

  private arrive({ car, tell }: GadgetContext, pool: LevelWater): void {
    const { x } = car.at();
    this.afloat = true;
    this.since = { x, time: this.time };
    tell('afloat', x, pool.y);
  }

  private leave(): void {
    this.afloat = false;
    this.climbing = false;
    this.blocked = 0;
    this.climb = { y: -Infinity, time: this.time };
  }

  /** Notices a bank in the way, and gives up on one it can't get over. */
  private feelFor(way: number, car: GadgetContext['car'], surface: number, dt: number): void {
    const { x, y } = car.at();
    if (Math.abs(x - this.since.x) > SOMEWHERE_M || way === 0) this.since = { x, time: this.time };
    if (!this.climbing) this.climb = { y: -Infinity, time: this.time };
    else if (y > this.climb.y + HIGHER_M) this.climb = { y, time: this.time };
    const pinned = this.time - this.climb.time > HULL.pinnedS && this.time - this.since.time > HULL.pinnedS;
    this.sunk = pinned || this.time - this.since.time > HULL.sinksAfterS;
    const still = Math.abs(car.chassis.getLinearVelocity().x) < HULL.blockedSpeed;
    this.blocked = way !== 0 && still ? this.blocked + dt : 0;
    if (this.blocked > HULL.blockedS) this.climbing = true;
    if (way === 0 || y > surface + HULL.climbM) this.climbing = false;
  }

  /** All of it alike, so it can't tip. */
  private push({ car, gravity }: GadgetContext, way: number, surface: number): void {
    const { y } = car.at();
    const { x: vx, y: vy } = car.chassis.getLinearVelocity();
    const floatsAt = surface + HULL.rides + HULL.bob * Math.sin((2 * Math.PI * this.time) / HULL.bobSeconds);
    const rise = this.climbing ? HULL.holdDamping * (HULL.climbSpeed - vy) : HULL.hold * (floatsAt - y) - HULL.holdDamping * vy;
    const up = Math.max(0, Math.min(HULL.maxLift, gravity + rise));
    const speed = way * (this.climbing ? HULL.overSpeed : HULL.speed);
    const along = car.isBoosting() ? 0 : HULL.gain * (speed - vx);
    for (const body of car.bodies()) body.applyForceToCenter(new Vec2(along * body.getMass(), up * body.getMass()), true);
    levelOut(car.chassis, 0, HULL.levelGain);
  }
}

export const hull = (): Gadget => new BoatHull();
