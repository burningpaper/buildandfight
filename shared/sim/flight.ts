/**
 * How a helicopter flies (Stage 46). A Vehicle with a helicopter body hands
 * its chassis to a Rotor, and the Rotor pushes it about each step.
 *
 * It is built to be easy for a child, not realistic:
 * - Hold Lift and it climbs at a steady speed, hold Down and it sinks gently;
 *   let go and it stays at that height. Rising ground takes it up just enough
 *   to clear it, and afterwards it goes back to where it was left.
 * - Landed, it stays landed until Lift.
 * - Left and right push it towards a top speed. With neither pressed it
 *   slows down and hovers in place.
 * - It leans a little into the way it is going, and always levels itself, so
 *   it can't spin or flip.
 * - Engines are what turn the rotor: more engines climb harder, more weight
 *   climbs slower, but every helicopter that can leave the garage can climb.
 * - On ground levels it can only fly so high above the ground (the level's
 *   flight ceiling), so robots can still reach it and it can't skip the level.
 *   Nose against a wall, holding Lift, the ceiling gives way so it can climb over.
 *
 * Under a ceiling in an upside-down zone its heights are its own ones (down.ts),
 * but Lift is still up the screen and Down is still down it.
 *
 * Every push is a force towards a target speed (force = mass × gain × the
 * speed still missing), capped, which keeps the motion smooth and stable.
 */
import { Vec2, type Body, type World } from 'planck';
import type { Tuning } from '../tuning.ts';
import type { Down } from './down.ts';
import type { FixtureTag } from './physicsWorld.ts';
import { mirrored } from './vehicleBody.ts';
import { waterPace } from './water.ts';

export interface FlightControls {
  left: boolean;
  right: boolean;
  lift: boolean;
  down: boolean;
}

/** How high above the ground a helicopter may fly when a level doesn't say. */
export const DEFAULT_FLIGHT_CEILING_M = 4;

export const FLIGHT = {
  /** Climbing speed while Lift is held, m/s. */
  climbSpeed: 4.5,
  /** Sinking speed while Down is held, or before it has first been flown anywhere, m/s. */
  sinkSpeed: 2.5,
  /** How quickly the vertical speed follows its target (per second). */
  verticalGain: 4,
  /** Left at a height, how quickly it goes back to it (m/s for each metre off). */
  holdGain: 2,
  /** It keeps this far off rising ground, metres, or as far as it was left if that's less... */
  clearanceM: 1,
  /** ...looking this far ahead, seconds, at ground up to this much higher than the skids, metres. */
  lookAheadS: 0.5,
  lookUpM: 1.5,
  /** Climbing push for one engine on a 250 kg helicopter, m/s² over hovering. */
  climbAccel: 5,
  /** Extra climbing push for each engine after the first. */
  climbAccelPerEngine: 1.5,
  /** Climbing push lost for every 100 kg over 250 kg. */
  climbAccelPer100Kg: 2,
  /** A turbo rotor climbs this many times as fast, pushes this much harder (m/s²)... */
  turboClimb: 1.4,
  turboClimbAccel: 3,
  /** ...and flies this much above any level's ceiling, metres. */
  turboCeilingM: 2,
  minClimbAccel: 2,
  maxClimbAccel: 9,
  /** Top speed along the level, m/s (a car's is about 14), plus a little per engine. */
  topSpeed: 9.5,
  topSpeedPerEngine: 0.5,
  /** How quickly the speed along the level follows its target (per second). */
  pushGain: 2.5,
  /** The most it can speed up or slow down along the level, m/s². */
  pushAccel: 7,
  /** At top speed it leans this far into the way it is going, degrees. */
  leanDegrees: 14,
  /** How firmly it levels itself (rad/s² per radian). */
  levelGain: 14,
  /** How far below the skids to look for the ground, metres. */
  groundSearchM: 60,
  /**
   * The ceiling is measured from the ground, but not from the bottom of a gap
   * or a cliff: when the ground drops away by more than this in one step...
   */
  suddenDropM: 1,
  /**
   * ...the ground it measures from eases down at this speed instead, m/s.
   * Slower than it sinks, so after a cliff it is never told to climb.
   */
  dropEase: 1,
  /** Pressed against something with Lift held (slower than this, m/s), the ceiling gives way... */
  blockedSpeed: 0.5,
  /** ...this fast, m/s, by at most this much, metres. Never against Snapjaw. */
  climbOverSpeed: 2,
  climbOverM: 4,
} as const;

const REFERENCE_MASS_KG = 250;
/** Skids this close to a moving platform are on it: it carries the helicopter along. */
const LANDED_M = 0.3;
/** How far below the ceiling the climb starts to ease off, metres. */
const CEILING_EASE_M = 1.5;

export class Rotor {
  /** How high above the ground the level lets helicopters fly, metres. */
  ceilingM = DEFAULT_FLIGHT_CEILING_M;
  /** Over a chasm with something running across it (a mine cart's rails), how high that is at x: heights are measured from there, not from the bottom. */
  overChasm: (x: number) => number | null = () => null;
  private lifting = false;
  /** The height the skids were left at, and how far off the ground that was. Null while a button moves it, or landed. */
  private left: { y: number; clearance: number } | null = null;
  /** Lift or Down was held in the last step. */
  private moved = false;
  /** How far the ceiling has given way so it can climb over what's in front of it. */
  private climbOver = 0;
  /** The real ground under the skids, as last measured. */
  private groundUnderY: number | null = null;
  /** The ground the ceiling is measured from: the real ground, eased over gaps and cliffs. */
  private ceilingGroundY: number | null = null;
  /** The speed of the platform it has landed on; none in the air, or on the ground. */
  private carriedAt = { vx: 0, vy: 0 };

  constructor(
    private readonly chassis: Body,
    private readonly world: World,
    private readonly tuning: Tuning,
    private readonly engines: number,
    /** The skids' lowest point below the chassis origin, metres (negative). */
    private readonly skidsLocalY: number,
    private readonly down: Down,
    private readonly turbo = false,
  ) {}

  /** How high this one may fly: the level's ceiling, and a bit more with a turbo rotor. */
  highestM(): number {
    return this.ceilingM + (this.turbo ? FLIGHT.turboCeilingM : 0);
  }

  /** True while it is climbing under Lift: the renderer blows a downdraught. */
  isLifting(): boolean {
    return this.lifting;
  }

  /** How hard it can climb: more engines help, more weight hurts. */
  climbAccel(): number {
    const mass = this.chassis.getMass();
    const accel =
      FLIGHT.climbAccel +
      (this.turbo ? FLIGHT.turboClimbAccel : 0) +
      (this.engines - 1) * FLIGHT.climbAccelPerEngine -
      ((mass - REFERENCE_MASS_KG) / 100) * FLIGHT.climbAccelPer100Kg;
    return Math.max(FLIGHT.minClimbAccel, Math.min(FLIGHT.maxClimbAccel, accel));
  }

  /** The real ground under it, as last measured (null before the first step or over a bottomless gap). */
  groundY(): number | null {
    return this.groundUnderY;
  }

  topSpeed(): number {
    return (FLIGHT.topSpeed + this.engines * FLIGHT.topSpeedPerEngine) * waterPace(this.tuning);
  }

  /** Metres from the skids to the real ground right under them, or null if none is in reach. */
  groundClearance(): number | null {
    return this.groundUnderY === null ? null : this.skidsY() - this.groundUnderY;
  }

  /** Where the skids are on the chassis. */
  private skids(): Vec2 {
    return mirrored({ x: 0, y: this.skidsLocalY }, this.down.side);
  }

  /** How high the skids are, in its own heights. */
  private skidsY(): number {
    return this.down.own(this.chassis.getWorldPoint(this.skids()).y);
  }

  /** Metres from the skids down to the ground the ceiling is measured from. */
  heightAboveGround(): number {
    if (this.ceilingGroundY === null) this.sense(0);
    return this.skidsY() - (this.ceilingGroundY ?? this.skidsY());
  }

  /**
   * Looks at the ground below. Over a gap or off a cliff the ground falls
   * away suddenly; the ceiling's ground eases down after it instead, so the
   * helicopter isn't told it is far too high and dropped into the gap.
   */
  private sense(dt: number): void {
    const { x } = this.chassis.getWorldPoint(this.skids());
    const skids = this.skidsY();
    const footing = this.down.footing(this.world, x, skids + 0.05, FLIGHT.groundSearchM);
    const ground = footing?.y ?? null;
    const landed = footing !== null && skids - footing.y < LANDED_M;
    this.carriedAt = landed ? { vx: footing.vx, vy: footing.vy } : { vx: 0, vy: 0 };
    this.groundUnderY = ground;
    const previous = this.ceilingGroundY;
    const across = this.overChasm(x);
    if (across !== null) this.ceilingGroundY = Math.max(across, ground ?? across);
    else if (previous === null) this.ceilingGroundY = ground;
    else if (ground === null) return;
    else if (ground >= previous - FLIGHT.suddenDropM * Math.max(1, dt * 60)) this.ceilingGroundY = ground;
    else this.ceilingGroundY = Math.max(ground, previous - FLIGHT.dropEase * dt);
  }

  /** Forget the ground it was flying over: it has just been put somewhere new. */
  reset(): void {
    this.groundUnderY = null;
    this.ceilingGroundY = null;
    this.climbOver = 0;
    this.lifting = false;
    this.left = null;
    this.moved = false;
  }

  /** Left here in the air: here is where it stays, until a button moves it. */
  stayHere(): void {
    this.sense(0);
    this.left = { y: this.skidsY(), clearance: Math.min(this.groundClearance() ?? Infinity, FLIGHT.clearanceM) };
  }

  /** Wind or bubbles are taking it up: where they leave it is where it stays. */
  carriedUp(): void {
    if (this.left) this.left.y = Math.max(this.left.y, this.skidsY());
  }

  update(pressed: FlightControls, dt: number): void {
    const controls = this.down.way === 1 ? pressed : { ...pressed, lift: pressed.down, down: pressed.lift };
    this.sense(dt);
    if (this.engines < 1) return;
    const mass = this.chassis.getMass();
    const { x: vx, y } = this.chassis.getLinearVelocity();
    const vy = this.down.own(y);
    this.easeCeiling(controls, vx, dt);
    this.noteHeight(controls, vy);
    this.pushUpAndDown(this.climbWanted(controls, vx), mass, vy - this.carriedAt.vy);
    this.pushAlong(controls, mass, vx - this.carriedAt.vx);
    this.level(vx - this.carriedAt.vx);
  }

  /** Holding Lift and pushing against a wall at the ceiling: let it rise until it clears the top. */
  private easeCeiling(controls: FlightControls, vx: number, dt: number): void {
    const pushing = controls.left !== controls.right && Math.abs(vx) < FLIGHT.blockedSpeed;
    const atCeiling = this.highestM() + this.climbOver - this.heightAboveGround() < CEILING_EASE_M;
    const rise = controls.lift && pushing && atCeiling && !this.touchingBoss() ? FLIGHT.climbOverSpeed : -FLIGHT.dropEase;
    this.climbOver = Math.max(0, Math.min(FLIGHT.climbOverM, this.climbOver + rise * dt));
  }

  /** Pressed against Snapjaw, or the snapping wall above it. */
  private touchingBoss(): boolean {
    for (let edge = this.chassis.getContactList(); edge; edge = edge.next ?? null) {
      if (!edge.contact.isTouching()) continue;
      const fixtures = [edge.contact.getFixtureA(), edge.contact.getFixtureB()];
      if (fixtures.some((f) => (f.getUserData() as FixtureTag | null)?.kind === 'boss')) return true;
    }
    return false;
  }

  /** When Lift or Down is let go, that's the height to stay at, allowing for the way it still has on. */
  private noteHeight(controls: FlightControls, vy: number): void {
    const moving = controls.lift || controls.down;
    if (this.moved && !moving) {
      const clearance = this.groundClearance() ?? Infinity;
      const landed = clearance < LANDED_M;
      this.left = landed ? null : { y: this.skidsY() + vy / FLIGHT.verticalGain, clearance: Math.min(clearance, FLIGHT.clearanceM) };
    } else if (moving) {
      this.left = null;
    }
    this.moved = moving;
  }

  /** The vertical speed to aim for, m/s. */
  private climbWanted(controls: FlightControls, vx: number): number {
    const roomAbove = this.highestM() + this.climbOver - this.heightAboveGround();
    const climbSpeed = FLIGHT.climbSpeed * (this.turbo ? FLIGHT.turboClimb : 1);
    this.lifting = controls.lift && roomAbove > 0;
    // The climb fades out over the last metre and a half, so it glides up to
    // the ceiling instead of overshooting; above it (after a cliff, or going
    // downhill), it sinks.
    if (this.lifting) return climbSpeed * Math.min(1, roomAbove / CEILING_EASE_M);
    if (!this.left) return -FLIGHT.sinkSpeed;
    const above = Math.max(this.left.y - this.skidsY(), this.left.clearance - this.clearanceAhead(vx));
    return Math.max(-FLIGHT.sinkSpeed, Math.min(climbSpeed, FLIGHT.holdGain * Math.min(above, roomAbove)));
  }

  /** Metres from the skids to the ground under them, or to the ground it's about to be over if that's higher. */
  private clearanceAhead(vx: number): number {
    const x = this.chassis.getPosition().x + vx * FLIGHT.lookAheadS;
    const y = this.skidsY();
    const ahead = this.down.footing(this.world, x, y + FLIGHT.lookUpM, FLIGHT.groundSearchM);
    return Math.min(this.groundClearance() ?? Infinity, ahead ? y - ahead.y : Infinity);
  }

  private pushUpAndDown(target: number, mass: number, vy: number): void {
    const accel = Math.min(this.climbAccel(), FLIGHT.verticalGain * (target - vy));
    // Never pull it down harder than gravity: Down means sinking, not diving.
    const force = Math.max(0, mass * (this.tuning.gravity + accel));
    this.chassis.applyForceToCenter(new Vec2(0, this.down.own(force)), true);
  }

  private pushAlong(controls: FlightControls, mass: number, vx: number): void {
    const throttle = Number(controls.right) - Number(controls.left);
    const target = throttle * this.topSpeed();
    const most = FLIGHT.pushAccel * waterPace(this.tuning);
    const accel = Math.max(-most, Math.min(most, FLIGHT.pushGain * (target - vx)));
    this.chassis.applyForceToCenter(new Vec2(mass * accel, 0), true);
  }

  /** Leans into the way it is going (nose down going right), and levels itself. */
  private level(vx: number): void {
    const lean = Math.max(-1, Math.min(1, vx / this.topSpeed()));
    this.down.levelOut(this.chassis, (-lean * FLIGHT.leanDegrees * Math.PI) / 180, FLIGHT.levelGain);
  }
}
