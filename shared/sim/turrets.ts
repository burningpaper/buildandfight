/**
 * Turrets: what every gun has in common. Each one aims by itself, because
 * aiming precisely with a thumb on a touch screen is no fun. It turns to the
 * nearest target within 35° of straight ahead, and if there's none, to the
 * nearest one anywhere in range, behind the car too: robots chase you
 * (Milestone 9), so the turret swings round to fight them. With nothing to
 * shoot it turns back to face forward.
 *
 * A helicopter aims differently ("free aim"): its targets are mostly below
 * it, and it moves in every direction. Its turret turns all the way round and
 * picks the nearest robot wherever it is.
 *
 * What comes out of the barrel is up to the gun: cannon.ts, laser.ts,
 * launcher.ts.
 */
import { Vec2, type Body } from 'planck';
import type { Build } from '../build.ts';
import type { GunId } from '../parts.ts';
import { partPlacements } from '../placements.ts';
import { wrapAngle } from './angles.ts';
import type { Down } from './down.ts';
import { artToLocal, mirrored } from './vehicleBody.ts';

export const AIM_CONE_DEGREES = 35;
/** Targets further than this are out of reach of the auto-aim. */
export const AIM_RANGE_M = 25;
/**
 * A rocket this close comes before everything else. Further off it's just
 * another target, so a Blockhead's salvo doesn't soak up every shell while
 * its shield is down.
 */
export const URGENT_RANGE_M = 10;

/** Where the turret turns in cannon.svg (196 × 82), and in every other gun's picture: the middle of the dome, on the barrel's line. */
export const PIVOT_IN_ART = { x: 56 / 196, y: 34 / 82 };
/** Where the barrel ends in cannon.svg: the right edge, 34 down. */
const MUZZLE_IN_ART = { x: 196 / 196, y: 34 / 82 };
/** A point in a picture `w` by `h`, as shares of it. */
const inArt = (w: number, h: number, x: number, y: number) => ({ x: x / w, y: y / h });
/**
 * The silly weapons (Milestone 31) are all shapes: where each one turns, and
 * where its shots come out, as shares of its picture. Both are at the same
 * height, so a shot leaves from the end of what's drawn at any angle. The ones
 * on top turn over the middle of their base (`anchorX` in mounts.json), so
 * facing backwards they still stand on their mount.
 */
const SILLY_ART: Partial<Record<GunId, { pivot: { x: number; y: number }; muzzle: { x: number; y: number } }>> = {
  // The middle of its elastic.
  banana: { pivot: inArt(119, 112, 60, 35), muzzle: inArt(119, 112, 99, 35) },
  // Its arm's hinge, and as far out as the pie sits on the arm.
  pie: { pivot: inArt(126, 112, 79, 81), muzzle: inArt(126, 112, 142, 81) },
  // The middle of the tank, and the fan.
  snowman: { pivot: inArt(153, 112, 57, 43), muzzle: inArt(153, 112, 153, 43) },
  // Above the wheel, and the rubber cup.
  plunger: { pivot: inArt(182, 100, 56, 37), muzzle: inArt(182, 100, 176, 37) },
  // The middle of the tank, and the horn's mouth.
  bubble: { pivot: inArt(170, 110, 53, 43), muzzle: inArt(170, 110, 166, 43) },
  // Where the spring comes out of its box, and the glove.
  punch: { pivot: inArt(170, 80, 77, 35), muzzle: inArt(170, 80, 123, 35) },
  // The middle of the flask, and the nozzle.
  slime: { pivot: inArt(166, 101, 58, 49), muzzle: inArt(166, 101, 166, 49) },
  // Between the speakers.
  boombox: { pivot: inArt(134, 112, 67, 64), muzzle: inArt(134, 112, 134, 64) },
  // The foot of its ramp. The two are nearly the same place, so a duck comes out there whichever way it aims.
  quack: { pivot: inArt(136, 80, 22, 58), muzzle: inArt(136, 80, 16, 58) },
  // The middle of the pot, and the chute.
  popcorn: { pivot: inArt(124, 112, 50, 50), muzzle: inArt(124, 112, 122, 50) },
};

/** Where a gun turns in its picture, and where its barrel ends. */
export const gunArt = (gun: GunId) => SILLY_ART[gun] ?? { pivot: PIVOT_IN_ART, muzzle: MUZZLE_IN_ART };

/** How fast the turret swings round, radians a second. */
export const TURN_SPEED = 9;
/** How far the barrel tips up and down from level (either way round). */
export const MAX_ELEVATION = (75 * Math.PI) / 180;
export const MIN_ELEVATION = (-35 * Math.PI) / 180;

/** Something a gun can hit: a robot, the boss's shield, a practice target. */
export interface Target {
  id: string;
  x: number;
  y: number;
  /** Hit radius, metres. */
  radius: number;
  /** Damage one shell does to it. */
  shellDamage: number;
  /** Shoot this first once it's within URGENT_RANGE_M: a rocket coming at the car. */
  urgent?: boolean;
}

/** A gun on the car: where its turret turns, and how long its barrel is, in chassis-local metres. */
export interface Mount {
  pivot: Vec2;
  barrel: number;
  /** Which way up its vehicle is. Left out, always the usual way. */
  down?: Down;
}

/** One mount for each of these guns fitted. */
export function gunMounts(build: Build, gun: GunId, down?: Down): Mount[] {
  return partPlacements(build)
    .filter((p) => p.part === gun)
    .map(({ rect }) => {
      const art = gunArt(gun);
      const pivot = artToLocal(rect.x + rect.w * art.pivot.x, rect.y + rect.h * art.pivot.y);
      const muzzle = artToLocal(rect.x + rect.w * art.muzzle.x, rect.y + rect.h * art.muzzle.y);
      return { pivot, barrel: Vec2.distance(pivot, muzzle), ...(down && { down }) };
    });
}

/**
 * The target to shoot at from `from`, facing `facing` radians: the nearest
 * urgent one (a rocket) that's getting close; else the nearest within the cone
 * ahead; else the nearest anywhere in range; else null. Pure, for the tests.
 */
export function pickTarget(from: { x: number; y: number }, facing: number, targets: readonly Target[]): Target | null {
  const cone = (AIM_CONE_DEGREES * Math.PI) / 180;
  let ahead: Target | null = null;
  let anywhere: Target | null = null;
  let urgent: Target | null = null;
  let aheadDistance = Infinity;
  let anywhereDistance = Infinity;
  let urgentDistance = Infinity;
  for (const target of targets) {
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance > AIM_RANGE_M) continue;
    if (target.urgent && distance <= URGENT_RANGE_M && distance < urgentDistance) {
      urgent = target;
      urgentDistance = distance;
    }
    if (distance < anywhereDistance) {
      anywhere = target;
      anywhereDistance = distance;
    }
    const off = Math.abs(angleBetween(Math.atan2(dy, dx), facing));
    if (off <= cone && distance < aheadDistance) {
      ahead = target;
      aheadDistance = distance;
    }
  }
  return urgent ?? ahead ?? anywhere;
}

/** What a helicopter shoots at: a rocket getting close, else simply the nearest robot in range, any way round. */
export function pickNearest(from: { x: number; y: number }, targets: readonly Target[]): Target | null {
  const away = (t: Target) => Math.hypot(t.x - from.x, t.y - from.y);
  const nearest = (list: readonly Target[], range: number) =>
    list.filter((t) => away(t) <= range).reduce<Target | null>((best, t) => (best && away(best) <= away(t) ? best : t), null);
  const urgent = targets.filter((t) => t.urgent);
  return nearest(urgent, URGENT_RANGE_M) ?? nearest(targets, AIM_RANGE_M);
}

/** The signed difference a − b, in −π..π. */
export function angleBetween(a: number, b: number): number {
  return wrapAngle(a - b);
}

/**
 * Where a turret should point for a target at `relative` radians (relative
 * to the car, 0 = straight ahead), as an angle on the turret's arc.
 *
 * The arc runs over the top of the car: from 35° down at the front (−35°),
 * up through straight up (90°), to 35° down at the back (215°). A turret only
 * ever turns along it, so it never swings down through the car, even when a
 * robot passes right underneath. Near straight up it stops at 75° from level
 * either way: a barrel pointing at the sky looks silly and hits nothing.
 */
export function turretAngleFor(relative: number): number {
  const onArc = relative < -Math.PI / 2 ? relative + 2 * Math.PI : relative;
  const clamped = Math.max(MIN_ELEVATION, Math.min(Math.PI - MIN_ELEVATION, onArc));
  const tooSteep = clamped > MAX_ELEVATION && clamped < Math.PI - MAX_ELEVATION;
  if (!tooSteep) return clamped;
  return clamped < Math.PI / 2 ? MAX_ELEVATION : Math.PI - MAX_ELEVATION;
}

/** A target that seems to move faster than this has jumped (come back at its start), not flown, m/s. */
const FASTEST_TARGET = 30;

interface Point {
  x: number;
  y: number;
}

export interface TurretOptions {
  /** Seconds between shots with Fire held. */
  reload: number;
  /** How many times the damage tapping does, compared with holding. */
  quick: number;
  /** A helicopter's turret (see the top of this file). */
  freeAim: boolean;
  /**
   * The angle to fire at from a turret to hit a target. `drift`, for a free
   * turret only, is the target's velocity minus the shooter's.
   */
  angleTo: (from: Point, target: Point, drift: Point | null) => number;
}

/** The end of a barrel that has just fired, and which way it points. */
export interface Muzzle extends Point {
  angle: number;
  /** 1 for a full shot, less for a quick one: see `powerAfter`. */
  power: number;
}

/** However fast the taps come, a shot is worth at least this much of a full one. */
export const LEAST_POWER = 0.1;

/**
 * Every tap of Fire fires at once, ready or not (Stage 108), but a shot is
 * only as strong as the gun has recharged, times `quick`. So tapping does
 * `quick` times the damage of holding, however fast the thumb is.
 */
export function powerAfter(charge: number, quick: number): number {
  const power = Math.max(LEAST_POWER, Math.min(1, charge * quick));
  return Math.round(power * 100) / 100;
}

/** To put on a shot that isn't a full one. Full ones go without, as most are. */
export const ifQuick = (power: number | undefined): { power?: number } => (power !== undefined && power < 1 ? { power } : {});

/** Guns of one kind: where each turret points, their reloads, firing while the button is held or as it's tapped. */
export class Turrets {
  private readonly cooldowns: number[];
  /**
   * Each turret's angle relative to the car, on its arc (see
   * `turretAngleFor`): 0 straight ahead, π/2 straight up, π straight back.
   * Hanging from a ceiling, straight up is down the screen.
   */
  readonly aims: number[];
  /** How many full shots went off in the last step: a quick one is less than one. */
  spent = 0;

  /** Where every target was last step, so a free-aiming turret knows how fast each one moves. */
  private lastSeen = new Map<string, Point>();

  constructor(
    readonly mounts: readonly Mount[],
    private readonly options: TurretOptions,
  ) {
    // Two guns take turns, so they fire twice as often rather than in pairs.
    this.cooldowns = mounts.map((_, i) => (i * options.reload) / Math.max(1, mounts.length));
    this.aims = mounts.map(() => 0);
  }

  /**
   * Swings each turret towards its target (or back to the front), counts
   * down, and fires every ready gun if `firing`. Gun number `tapped` fires
   * whether it's ready or not. Returns the barrels that fired.
   */
  update(dt: number, firing: boolean, chassis: Body, targets: readonly Target[], tapped: number | null = null): Muzzle[] {
    const fired: Muzzle[] = [];
    this.spent = 0;
    for (let i = 0; i < this.mounts.length; i++) {
      const pivot = this.pivotOf(i, chassis);
      const turn = this.options.freeAim ? this.freeTurn(i, pivot, chassis, targets, dt) : this.turnOnArc(i, pivot, chassis, targets);
      this.aims[i]! += Math.max(-TURN_SPEED * dt, Math.min(TURN_SPEED * dt, turn));
      this.cooldowns[i] = Math.max(0, this.cooldowns[i]! - dt);
      if (i !== tapped && (!firing || this.cooldowns[i]! > 0)) continue;
      const power = powerAfter(this.charge(i), this.options.quick);
      this.cooldowns[i] = this.options.reload;
      this.spent += power;
      fired.push({ ...this.muzzle(i, chassis), power });
    }
    if (this.options.freeAim) this.lastSeen = new Map(targets.map(({ id, x, y }) => [id, { x, y }]));
    return fired;
  }

  /** How far gun `i` has recharged, 0 to 1. */
  charge(i: number): number {
    return 1 - this.cooldowns[i]! / this.options.reload;
  }

  /** Every gun is ready this much sooner, seconds. */
  recharge(seconds: number): void {
    this.cooldowns.forEach((left, i) => (this.cooldowns[i] = Math.max(0, left - seconds)));
  }

  /** How far a car's turret has to turn, along its arc over the roof. */
  private turnOnArc(i: number, pivot: Vec2, chassis: Body, targets: readonly Target[]): number {
    const target = pickTarget(pivot, chassis.getAngle(), targets);
    const want = target ? turretAngleFor(this.sideOf(i) * angleBetween(this.options.angleTo(pivot, target, null), chassis.getAngle())) : 0;
    return want - this.aims[i]!;
  }

  /** How far a helicopter's turret has to turn: any way round, the shortest way. */
  private freeTurn(i: number, pivot: Vec2, chassis: Body, targets: readonly Target[], dt: number): number {
    const target = pickNearest(pivot, targets);
    if (!target) return angleBetween(0, this.aims[i]!);
    const own = chassis.getLinearVelocity();
    const moving = this.velocityOf(target, dt);
    const angle = this.options.angleTo(pivot, target, { x: moving.x - own.x, y: moving.y - own.y });
    return angleBetween(this.sideOf(i) * (angle - chassis.getAngle()), this.aims[i]!);
  }

  private pivotOf(i: number, chassis: Body): Vec2 {
    return chassis.getWorldPoint(mirrored(this.mounts[i]!.pivot, this.sideOf(i)));
  }

  /** -1 on a vehicle that hangs from a ceiling, where its arc goes round underneath. */
  private sideOf(i: number): 1 | -1 {
    return this.mounts[i]!.down?.side ?? 1;
  }

  private velocityOf(target: Target, dt: number): Point {
    const last = this.lastSeen.get(target.id);
    if (!last || dt <= 0) return { x: 0, y: 0 };
    const velocity = { x: (target.x - last.x) / dt, y: (target.y - last.y) / dt };
    return Math.hypot(velocity.x, velocity.y) > FASTEST_TARGET ? { x: 0, y: 0 } : velocity;
  }

  /** Back to ready, staggered and facing forward, as when the car is new (after a respawn). */
  reset(): void {
    this.cooldowns.forEach((_, i) => (this.cooldowns[i] = (i * this.options.reload) / this.cooldowns.length));
    this.aims.fill(0);
    this.lastSeen.clear();
  }

  /** The end of a barrel, wherever its turret points. */
  private muzzle(i: number, chassis: Body): Omit<Muzzle, 'power'> {
    const { barrel } = this.mounts[i]!;
    const pivot = this.pivotOf(i, chassis);
    const angle = chassis.getAngle() + this.sideOf(i) * this.aims[i]!;
    return { x: pivot.x + Math.cos(angle) * barrel, y: pivot.y + Math.sin(angle) * barrel, angle };
  }
}

/** The angle straight at a target, for a gun whose shot needs no help to get there. */
export const straightAt = (from: Point, target: Point): number => Math.atan2(target.y - from.y, target.x - from.x);
