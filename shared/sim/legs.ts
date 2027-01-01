/**
 * How the walking robot walks (Stage 54). A Vehicle with a walker body hands
 * its chassis to its Legs, and they hold it up and push it along each step.
 *
 * The legs aren't bodies in the physics world. They feel for the ground with
 * short looks straight down, and act like a stiff, well damped spring between
 * it and the hull. That can't trip, tangle or get a foot stuck, however fast
 * a child changes direction.
 *
 * - It stands as high as a car. Coming to something in its way it raises its
 *   hull and steps up, as long as the step is no higher than `stepUp`. It
 *   can't see over anything taller, so its hull bumps into it.
 * - It never rolls, so sand, ice and sinking pits don't slow it. In return
 *   it is slower than a car on the flat.
 * - Off the edge of something, with neither foot in reach of the ground, it
 *   falls like anything else. If it only just misses the far side of a gap
 *   it catches the edge and climbs on, as if it were a step.
 *
 * On a ceiling (upsideDown.ts) it walks just the same, so all its heights are
 * its own ones (down.ts).
 *
 * The feet it reports are for drawing: each stays put on the ground until the
 * robot has walked past it, then swings forward to its next place.
 */
import { Vec2, type Body, type World } from 'planck';
import { ORIGIN_ART_Y, UNITS_PER_METRE, WALKER_ART } from '../mounts.ts';
import type { Tuning } from '../tuning.ts';
import type { Down } from './down.ts';
import type { Surface } from './physicsWorld.ts';
import { mirrored } from './vehicleBody.ts';
import { waterPace } from './water.ts';

/** Where one sole is, in the world. */
export interface FootPose {
  x: number;
  y: number;
}

export const LEGS = {
  /** The highest step it can climb, metres. */
  stepUp: 1,
  /** Top speed, m/s (a car's is about 14), plus a little per engine... */
  topSpeed: 8.5,
  topSpeedPerEngine: 0.5,
  /** ...less this much for every 100 kg over 250 kg. */
  slowerPer100Kg: 0.5,
  /** How quickly its speed follows the buttons (per second), and the most it can speed up, m/s². */
  pushGain: 6,
  pushAccel: 14,
  /** The little it can steer in the air, m/s². */
  airAccel: 3,
  /** Going faster than its legs can (boosted or shoved), it slows this gently, m/s². */
  coastAccel: 4,
  /** How firmly the legs hold it up (1/s², 1/s), and the hardest they can push, m/s². */
  hold: 90,
  holdDamping: 17,
  maxPush: 60,
  /** How much further than standing the legs can stretch down, metres. */
  stretch: 0.45,
  /** How far each side of its middle a foot can reach for the ground, metres. */
  footReach: 0.95,
  /** The gap it keeps between its hull and what it steps over, metres. */
  clearance: 0.1,
  /** It looks ahead for steps this far past its nose, plus this many seconds of travel. */
  lookAheadM: 0.15,
  lookAheadS: 0.3,
  /** Falling, it only catches an edge this many seconds away. */
  catchAheadS: 0.08,
  /** Leans with the slope at most this far, degrees, this firmly (rad/s² per radian). */
  mostLeanDegrees: 15,
  levelGain: 40,
} as const;

const REFERENCE_MASS_KG = 250;
/** Metres between looks for the ground. */
const LOOK_EVERY_M = 0.32;
/** A step this much over the limit is still let through: walkable ground is never exact. */
const STEP_SLACK_M = 0.05;
/** The middle of the robot is this far above its soles when it stands. */
export const STANDING_M = (WALKER_ART.groundY - ORIGIN_ART_Y) / UNITS_PER_METRE;

/** The steepest ground it follows: about 30°. Anything more is a step. */
const MOST_STEEP = 0.6;

const STRIDE = {
  /** A foot swings once it's this far from its place under the hip, metres. */
  half: 0.55,
  lift: 0.32,
  fastest: 0.11,
  slowest: 0.26,
} as const;
const STANCE_M = WALKER_ART.stance / UNITS_PER_METRE;

/** What its feet are on: how fast that's moving, and what it's made of. */
interface Floor {
  vx: number;
  vy: number;
  surface: Surface | null;
}
const NO_FLOOR: Floor = { vx: 0, vy: 0, surface: null };

interface Foot extends FootPose {
  /** -1 for the back foot, 1 for the front. */
  side: -1 | 1;
  swing: { fromX: number; fromY: number; progress: number } | null;
  /** On the ground, or on the way to it; otherwise it dangles. */
  down: boolean;
}

export class Legs {
  /** Holding the robot up right now. */
  standing = false;
  /** The ground its feet are on: steps are measured from here. Null in the air. */
  private groundY: number | null = null;
  /** How much the ground rises for every metre along, when it last had both feet over some. */
  private steepness = 0;
  /** How fast what it stands on is moving. Its speed is measured from that. */
  private floor: Floor = NO_FLOOR;
  private readonly footing: [Foot, Foot];

  constructor(
    private readonly chassis: Body,
    private readonly world: World,
    private readonly tuning: Tuning,
    private readonly engines: number,
    /** How far the hull and its parts stick out from its middle, metres. */
    private readonly reach: { back: number; front: number; below: number },
    private readonly down: Down,
  ) {
    this.footing = [this.dangling(-1), this.dangling(1)];
  }

  topSpeed(): number {
    const extra = Math.max(0, this.chassis.getMass() - REFERENCE_MASS_KG) / 100;
    return (LEGS.topSpeed + this.engines * LEGS.topSpeedPerEngine - extra * LEGS.slowerPer100Kg) * waterPace(this.tuning);
  }

  /** What it's standing on, where that isn't ordinary ground. */
  get surface(): Surface | null {
    return this.floor.surface;
  }

  feet(): FootPose[] {
    return this.footing.map(({ x, y }) => ({ x, y: this.down.own(y) }));
  }

  /** It has just been put somewhere new. */
  reset(): void {
    this.standing = false;
    this.groundY = null;
    this.steepness = 0;
    this.floor = NO_FLOOR;
    for (const foot of this.footing) Object.assign(foot, this.dangling(foot.side));
  }

  /** `walk` is -1, 0 or 1. Call once per physics step, before world.step(). */
  update(walk: number, boosting: boolean, dt: number): void {
    const slope = this.standUp(walk);
    this.pushAlong(walk, boosting);
    this.level(slope);
    for (const foot of this.footing) this.moveFoot(foot, dt);
  }

  /** The ground at `x`, no higher than it can step, or null if it's out of reach. */
  private look(x: number, from: number): number | null {
    const top = from + LEGS.stepUp + STEP_SLACK_M;
    return this.down.footing(this.world, x, top, top - from + STANDING_M + LEGS.stretch)?.y ?? null;
  }

  /** How fast the platform under its feet is moving: whichever foot finds one, if its middle is over a gap. */
  private floorAt(x: number, groundY: number): Floor {
    for (const offset of [0, -LEGS.footReach, LEGS.footReach]) {
      const footing = this.down.footing(this.world, x + offset, groundY + STEP_SLACK_M, STANDING_M + LEGS.stretch);
      if (footing) return footing;
    }
    return NO_FLOOR;
  }

  /** Holds the hull up over the ground. Returns how steep it is, as an angle. */
  private standUp(walk: number): number {
    const { x, y } = this.at();
    const v = this.velocity();
    const from = this.groundY ?? y - STANDING_M;
    let back: number | null = null;
    let front: number | null = null;
    let highest = -Infinity;
    for (let offset = -LEGS.footReach; offset <= LEGS.footReach + 0.01; offset += LEGS.footReach / 3) {
      const ground = this.look(x + offset, from);
      if (ground === null) continue;
      highest = Math.max(highest, ground);
      if (offset < 0.01) back = Math.max(back ?? -Infinity, ground);
      if (offset > -0.01) front = Math.max(front ?? -Infinity, ground);
    }
    // Past an edge there's only ground on one side: the slope carries on the way it was, as a ramp's does past its lip.
    if (back !== null && front !== null) this.steepness = Math.max(-MOST_STEEP, Math.min(MOST_STEEP, (front - back) / LEGS.footReach));
    const half = (this.steepness * LEGS.footReach) / 2;
    const under = back !== null ? (back + (front ?? back + half * 2)) / 2 : front !== null ? front - half : null;
    if (under === null || y > under + STANDING_M + LEGS.stretch) {
      this.standing = false;
      this.groundY = null;
      this.steepness = 0;
      this.floor = NO_FLOOR;
      if (walk !== 0) this.catchLedge(x, y, v, walk);
      return 0;
    }
    this.standing = true;
    this.groundY = highest;
    this.floor = this.floorAt(x, highest);
    const overAll = Math.max(highest, this.highestAhead(x, from, walk, v.x)) + this.reach.below + LEGS.clearance;
    const target = Math.max(under + STANDING_M, overAll);
    // On a slope it should be rising as fast as the ground is, so it leaves a ramp like a car does.
    const rising = (v.x - this.floor.vx) * this.steepness + this.floor.vy;
    const accel = Math.min(LEGS.maxPush, LEGS.hold * (target - y) - LEGS.holdDamping * (v.y - rising));
    // Legs push; they never pull it down.
    const force = Math.max(0, this.chassis.getMass() * (this.tuning.gravity + accel));
    this.chassis.applyForceToCenter(new Vec2(0, this.down.own(force)), true);
    return Math.atan(this.steepness);
  }

  /** Falling just short of the far side of a gap: if the edge is no higher than a step, it climbs on. */
  private catchLedge(x: number, y: number, v: FootPose, walk: number): void {
    const ledge = this.highestAhead(x, y - STANDING_M, walk, v.x, LEGS.catchAheadS);
    const target = ledge + this.reach.below + LEGS.clearance;
    if (y >= target) return;
    const accel = Math.min(LEGS.maxPush, LEGS.hold * (target - y) - LEGS.holdDamping * v.y);
    this.chassis.applyForceToCenter(new Vec2(0, this.down.own(Math.max(0, this.chassis.getMass() * (this.tuning.gravity + accel)))), true);
  }

  /** The highest thing it could step over in the way it's going, so its hull is up in time. */
  private highestAhead(x: number, from: number, walk: number, vx: number, aheadS: number = LEGS.lookAheadS): number {
    const way = walk || Math.sign(Math.abs(vx) > 0.5 ? vx : 0);
    if (way === 0) return -Infinity;
    const end = (way > 0 ? this.reach.front : this.reach.back) + LEGS.lookAheadM + Math.max(0, vx * way) * aheadS;
    let highest = -Infinity;
    for (let offset = LEGS.footReach + LOOK_EVERY_M; offset < end + LOOK_EVERY_M; offset += LOOK_EVERY_M) {
      highest = Math.max(highest, this.look(x + Math.min(offset, end) * way, from) ?? -Infinity);
    }
    return highest;
  }

  private pushAlong(walk: number, boosting: boolean): void {
    const vx = this.chassis.getLinearVelocity().x - this.floor.vx;
    // Without an engine to work them, the legs only hold it up.
    const target = this.engines > 0 ? walk * this.topSpeed() : 0;
    const tooFast = walk !== 0 && vx * walk > Math.abs(target);
    if (tooFast && boosting) return;
    if (!this.standing && walk === 0) return;
    const most = tooFast ? LEGS.coastAccel : this.standing ? LEGS.pushAccel : LEGS.airAccel;
    const accel = Math.max(-most, Math.min(most, LEGS.pushGain * (target - vx)));
    this.chassis.applyForceToCenter(new Vec2(this.chassis.getMass() * accel, 0), true);
  }

  /** Keeps the hull level, leaning a little with the slope. */
  private level(slope: number): void {
    const most = (LEGS.mostLeanDegrees * Math.PI) / 180;
    this.down.levelOut(this.chassis, Math.max(-most, Math.min(most, slope)), LEGS.levelGain);
  }

  /** Its middle, in its own heights. */
  private at(): FootPose {
    const { x, y } = this.chassis.getPosition();
    return { x, y: this.down.own(y) };
  }

  private velocity(): FootPose {
    const { x, y } = this.chassis.getLinearVelocity();
    return { x, y: this.down.own(y) };
  }

  // ---------------------------------------------------------------- the feet, for drawing

  /** Something is carrying it round (loop.ts) and it has run this far: the feet go with the hull, one after the other. */
  runAlong(distance: number): void {
    for (const foot of this.footing) {
      const turn = (distance / STRIDE.half) * (Math.PI / 2) + (foot.side * Math.PI) / 2;
      const sole = new Vec2(foot.side * STANCE_M - Math.cos(turn) * STRIDE.half, Math.max(0, Math.sin(turn)) * STRIDE.lift - STANDING_M);
      const { x, y } = this.chassis.getWorldPoint(mirrored(sole, this.down.side));
      Object.assign(foot, { x, y: this.down.own(y), swing: null, down: false });
    }
  }

  /** Floating: the feet dangle straight down from the hull, whichever way up that is. */
  dangle(): void {
    for (const foot of this.footing) {
      const { x, y } = this.chassis.getWorldPoint(mirrored(new Vec2(foot.side * STANCE_M, -STANDING_M - LEGS.stretch / 2), this.down.side));
      Object.assign(foot, { x, y: this.down.own(y), swing: null, down: false });
    }
  }

  private dangling(side: -1 | 1): Foot {
    const { x, y } = this.at();
    return { side, x: x + side * STANCE_M, y: y - STANDING_M - LEGS.stretch / 2, swing: null, down: false };
  }

  private moveFoot(foot: Foot, dt: number): void {
    const { x, y } = this.at();
    const vx = this.chassis.getLinearVelocity().x - this.floor.vx;
    if (foot.down) {
      foot.x += this.floor.vx * dt;
      foot.y += this.floor.vy * dt;
      if (foot.swing) {
        foot.swing.fromX += this.floor.vx * dt;
        foot.swing.fromY += this.floor.vy * dt;
      }
    }
    const home = x + foot.side * STANCE_M;
    const next = this.standing ? this.foothold(home + STRIDE.half * Math.max(-1, Math.min(1, vx / 3)), home) : null;
    if (!next) {
      const ease = Math.min(1, dt * 14);
      const hang = this.dangling(foot.side);
      // It hangs from the robot, so it keeps up with it.
      foot.x += vx * dt + (hang.x - foot.x) * ease;
      foot.y += this.velocity().y * dt + (Math.min(y, hang.y) - foot.y) * ease;
      foot.swing = null;
      foot.down = false;
      return;
    }
    const other = this.footing[foot.side === -1 ? 1 : 0];
    const behind = Math.abs(foot.x - home);
    if (!foot.swing && (!foot.down || behind > STRIDE.half * 2 || (behind > STRIDE.half && !other.swing))) {
      foot.swing = { fromX: foot.x, fromY: foot.y, progress: 0 };
      foot.down = true;
    }
    if (!foot.swing) return;
    const seconds = Math.max(STRIDE.fastest, Math.min(STRIDE.slowest, (STRIDE.half * 2) / Math.max(1, Math.abs(vx))));
    const swing = foot.swing;
    swing.progress = Math.min(1, swing.progress + dt / seconds);
    foot.x = swing.fromX + (next.x - swing.fromX) * swing.progress;
    foot.y = swing.fromY + (next.y - swing.fromY) * swing.progress + Math.sin(Math.PI * swing.progress) * STRIDE.lift;
    if (swing.progress === 1) Object.assign(foot, next, { swing: null });
  }

  /** Somewhere to put a foot: at `x`, or the nearest place back towards the robot. */
  private foothold(x: number, home: number): FootPose | null {
    const middle = this.chassis.getPosition().x;
    for (const at of [x, home, (home + middle) / 2, middle]) {
      const y = this.look(at, this.groundY!);
      if (y !== null) return { x: at, y };
    }
    return null;
  }
}
