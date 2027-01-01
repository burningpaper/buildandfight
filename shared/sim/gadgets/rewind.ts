/**
 * The Rewind button: once after every flag, a wreck is wound back instead.
 *
 *   health gone ──▶ carried back along the way you came ──▶ put down where you
 *   were three seconds ago, mended, and nothing hurts for a moment
 *
 * It remembers the last few seconds of driving. Where you were then may be no
 * place to be now: a stone has crumbled, a train has gone, a boss stands
 * there, or you were in mid-air. So it looks for the nearest moment that left
 * you somewhere safe, older ones first, and if there's none you're mended
 * where you are.
 *
 * Only this player's device decides any of it. The others just see the
 * vehicle go back, and what it says it shows.
 */
import { AABB, Vec2, type World } from 'planck';
import type { LevelData } from '../../level/types.ts';
import { wrapAngle } from '../angles.ts';
import { CATEGORY, footingBelow } from '../physicsWorld.ts';
import type { Gadget, GadgetContext, MakeGadget } from './gadget.ts';

export const REWIND = {
  /** How far back it goes, seconds... */
  back: 3,
  /** ...or as much as this, or as little, if that was no place to be. */
  furthest: 8,
  nearest: 0.5,
  /** How long winding back takes, and how long nothing hurts after it. Nothing hurts during it either. */
  seconds: 0.8,
  safeSeconds: 2,
  /** How often it remembers where it is. */
  every: 0.05,
} as const;

/**
 * Room a vehicle needs, metres: ground this far to either side of its middle,
 * no further below it than this, and its middle this far over that ground. A
 * helicopter can wait in the air, but it sinks if the ground is too far down.
 */
const STAND = { halfLength: 1.2, below: 2.6, belowFlying: 6, over: 1.1 } as const;
/** Ground moving faster than this is a train, a lift or a ship, and won't be where it was, m/s. */
const STILL = 0.05;
/** Room round a boss, or Snapjaw, metres. */
const CLEAR = { side: 2, up: 1.5 } as const;

interface Moment {
  x: number;
  y: number;
  angle: number;
  /** When it was, on this gadget's own clock. */
  at: number;
}

class RewindButton implements Gadget {
  readonly id = 'rewind';
  private ready = true;
  private clock = 0;
  /** Where it has been, oldest first. */
  private trail: Moment[] = [];
  /** The health bar has just emptied, maybe in the middle of the robots' turn: it winds back once they're done. */
  private asked = false;
  /** The way back, newest first. Empty if it's staying where it is. */
  private way: Moment[] = [];
  private windLeft = 0;
  private safeLeft = 0;

  saves(): boolean {
    if (!this.ready) return false;
    this.ready = false;
    this.asked = true;
    this.windLeft = REWIND.seconds;
    this.safeLeft = REWIND.safeSeconds;
    return true;
  }

  soften(_attack: unknown, amount: number): number {
    return this.safeLeft > 0 ? 0 : amount;
  }

  after(ctx: GadgetContext): void {
    this.clock += ctx.dt;
    if (this.asked) this.begin(ctx);
    if (this.windLeft > 0) return this.wind(ctx);
    this.safeLeft = Math.max(0, this.safeLeft - ctx.dt);
    this.remember(ctx);
  }

  flag(): void {
    this.ready = true;
  }

  /** Back at the flag: what it remembers is a long way off. It isn't ready again until there's a new flag. */
  reset(): void {
    this.trail = [];
    this.way = [];
    this.asked = false;
    this.windLeft = 0;
    this.safeLeft = 0;
  }

  /** How much of the winding is left, whether it's ready, and how much of being safe is left: all 0 to 1. */
  shows(): number[] {
    return [this.windLeft / REWIND.seconds, this.ready ? 1 : 0, this.safeLeft / REWIND.safeSeconds];
  }

  private remember({ car }: GadgetContext): void {
    // Round a loop or up on a ceiling is nowhere to be put down.
    if (car.held || car.floating || car.down === -1) return;
    const last = this.trail.at(-1);
    if (last && this.clock - last.at < REWIND.every) return;
    this.trail.push({ ...car.at(), angle: car.chassis.getAngle(), at: this.clock });
    while (this.clock - this.trail[0]!.at > REWIND.furthest) this.trail.shift();
  }

  private begin(ctx: GadgetContext): void {
    this.asked = false;
    ctx.breakFree();
    const { x, y } = ctx.car.at();
    ctx.tell('rewound', x, y);
    const to = ctx.car.held ? null : this.whereTo(ctx);
    this.way = to ? this.trail.filter(({ at }) => at >= to.at).reverse() : [];
    if (to) ctx.car.takeHold();
  }

  /** The moment nearest to three seconds ago that was somewhere safe: older ones first, then newer ones. */
  private whereTo(ctx: GadgetContext): Moment | null {
    const then = this.clock - REWIND.back;
    const older = this.trail.filter(({ at }) => at <= then).reverse();
    const newer = this.trail.filter(({ at }) => at > then && at <= this.clock - REWIND.nearest);
    return [...older, ...newer].find((moment) => isSafe(moment, ctx)) ?? null;
  }

  private wind(ctx: GadgetContext): void {
    const { car, dt } = ctx;
    this.windLeft = Math.max(0, this.windLeft - dt);
    const to = this.way.at(-1);
    if (!to) return;
    if (this.windLeft > 0) return car.carry({ ...this.along(1 - this.windLeft / REWIND.seconds), vx: 0, vy: 0, spin: 0 }, 0);
    this.putDown(to, ctx);
  }

  /** Where it is on the way back, `share` of the way, slow to start and to stop. */
  private along(share: number): { x: number; y: number; angle: number } {
    const at = ((1 - Math.cos(Math.PI * share)) / 2) * (this.way.length - 1);
    const from = this.way[Math.floor(at)]!;
    const to = this.way[Math.ceil(at)]!;
    const part = at - Math.floor(at);
    return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part, angle: from.angle + wrapAngle(to.angle - from.angle) * part };
  }

  private putDown(to: Moment, { car, world }: GadgetContext): void {
    car.placeAt({ x: to.x, y: Math.max(to.y, groundUnder(world, to, STAND.belowFlying)! + STAND.over) });
    car.rotor?.stayHere();
    this.way = [];
    this.trail = [];
  }
}

/** Somewhere a vehicle can be put down now, and stay. */
function isSafe(moment: Moment, { car, world, level }: GadgetContext): boolean {
  const ground = groundUnder(world, moment, car.rotor ? STAND.belowFlying : STAND.below);
  return ground !== null && !bossNear(world, moment) && !overDanger(moment, level) && !givesWay(moment, level);
}

/** The height of the ground there, if all of a vehicle would stand on it, and it's the kind that stays put. */
function groundUnder(world: World, { x, y }: Moment, depth: number): number | null {
  const under = [-STAND.halfLength, 0, STAND.halfLength].map((off) => footingBelow(world, x + off, y, depth));
  if (!under.every((ground) => ground !== null)) return null;
  const firm = under.every(({ vx, vy, surface }) => Math.hypot(vx, vy) < STILL && surface !== 'sinking');
  return firm ? Math.max(...under.map((ground) => ground.y)) : null;
}

/** In a river or a pit, or where the lava comes up to. */
function overDanger({ x, y }: Moment, level: LevelData): boolean {
  const deep = [
    ...(level.water ?? []),
    ...(level.drops ?? []).filter(({ low }) => low === undefined || y > low),
    ...(level.temple?.pits ?? []),
    ...(level.lava ?? []).map(({ from, to, high }) => ({ from, to, y: high })),
  ];
  return deep.some((place) => x > place.from && x < place.to && y < place.y) || y < (level.cloudSeaY ?? -Infinity);
}

/** On a stone or a floorboard that won't hold anybody who waits on it, or a belt that carries them off into a pit. */
function givesWay({ x }: Moment, level: LevelData): boolean {
  const stones = (level.pillars ?? []).filter(({ crumbles }) => crumbles).map(({ top }) => ({ from: top[0]![0], to: top.at(-1)![0] }));
  return [...stones, ...(level.manor?.floors ?? []), ...(level.factory?.pits ?? [])].some(({ from, to }) => x > from - STAND.halfLength && x < to + STAND.halfLength);
}

function bossNear(world: World, { x, y }: Moment): boolean {
  let near = false;
  const room = new AABB(new Vec2(x - CLEAR.side, y - CLEAR.up), new Vec2(x + CLEAR.side, y + CLEAR.up));
  world.queryAABB(room, (fixture) => {
    near = (fixture.getFilterCategoryBits() & CATEGORY.boss) !== 0;
    return !near;
  });
  return near;
}

export const rewind: MakeGadget | null = () => new RewindButton();
