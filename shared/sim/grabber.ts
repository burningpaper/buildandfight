/**
 * The grabber (LEVELS.md, Skyscraper Site's prize): a claw on the nose.
 *
 * One button does it all. Press it with a Zipbug or a Buzzbolt in reach, and
 * the claw crumples it and holds the scrap. With neither about, it scoops a
 * rock off the ground. Press again, and it throws what it holds at the nearest
 * robot, in an arc that comes down over a Blockhead's shield. Then the claw
 * needs a short rest.
 *
 * The robots may be running on the other player's device, so the claw never
 * touches one itself: it says what it hit, and the run passes that on the way
 * a shell's hit goes. What it holds is its own from then on.
 */
import type { RobotKind } from './robots/kinds.ts';
import type { Shell } from './cannon.ts';
import type { Target } from './turrets.ts';

export const GRAB = {
  /** From the middle of the claw, metres: far enough for a Buzzbolt hovering over the bonnet. */
  reach: 3,
  /** Small robots only, and there's nothing left of them. */
  small: ['zipbug', 'buzzbolt'] as readonly RobotKind[],
  crumple: 100,
  /** With the ground further below the claw than this, there's no rock to pick up. */
  rockWithin: 3,
  /** The claw needs this long to close before it can throw, seconds. */
  closing: 0.3,
  /** ...and to rest after a throw, or after closing on nothing. */
  rest: 2,
  missRest: 0.5,
  /**
   * A thrown thing does as much as this many shells. Measured in the fights:
   * with 2, a claw alone is a little slower than a cannon alone, and next to a
   * cannon it's as good as a saw or a drill. With 4 nobody needed a cannon.
   */
  shells: 2,
  /** It throws at robots no further off than this... */
  range: 22,
  /** ...and with none about, this far ahead. */
  ahead: 12,
  /** It lobs: up and down again this much more steeply than along, so it drops in over a Blockhead's shield. */
  steepness: 1.3,
  /** ...and is in the air at least this long, seconds. */
  airSeconds: 0.3,
  /** How fast what it throws falls, m/s². */
  gravity: 20,
} as const;

export type GrabEvent =
  | { type: 'grabbed'; what: 'robot' | 'rock' | 'nothing'; x: number; y: number }
  | { type: 'thrown'; x: number; y: number };

interface Point {
  x: number;
  y: number;
}

/** What the claw needs to know this step. */
export interface GrabContext {
  /** The middle of the claw. */
  claw: Point;
  /** Robots small enough to pick up. */
  small: readonly { id: string; x: number; y: number }[];
  /** Everything worth throwing at. */
  targets: readonly Target[];
  /** Metres from the claw down to the ground, or null if it's out of sight. */
  groundBelow: number | null;
  /** Gravity here, as a share of the usual. */
  gravityShare: number;
}

export interface GrabResult {
  events: GrabEvent[];
  /** The robot it has just crumpled. */
  crumpled: string | null;
  thrown: Shell | null;
}

const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function nearest<T extends Point>(from: Point, things: readonly T[], within: number): T | null {
  return things.reduce<T | null>((best, thing) => (away(from, thing) <= within && (!best || away(from, thing) < away(from, best)) ? thing : best), null);
}

/** The speed to throw at, to come down on `to` when it has moved on at `drift`. */
export function throwAt(from: Point, to: Point, drift: { vx: number; vy: number }, gravity: number): { vx: number; vy: number } {
  const seconds = Math.max(GRAB.airSeconds, Math.sqrt((2 * GRAB.steepness * Math.abs(to.x - from.x)) / gravity));
  return {
    vx: (to.x - from.x) / seconds + drift.vx,
    vy: (to.y - from.y) / seconds + drift.vy + (gravity * seconds) / 2,
  };
}

/** A robot that seems to move faster than this has jumped back to its start, m/s. */
const FASTEST = 30;

export class Grabber {
  private held: 'robot' | 'rock' | null = null;
  private wait = 0;
  private wasDown = false;
  private lastSeen = new Map<string, Point>();

  get holding(): 'robot' | 'rock' | null {
    return this.held;
  }

  /** 0 just after a throw, 1 when it's ready again. */
  get charge(): number {
    return this.held ? 1 : 1 - Math.min(1, Math.max(0, this.wait) / GRAB.rest);
  }

  reset(): void {
    this.held = null;
    this.wait = 0;
    this.lastSeen.clear();
  }

  step(dt: number, down: boolean, context: GrabContext): GrabResult {
    const pressed = down && !this.wasDown;
    this.wasDown = down;
    this.wait -= dt;
    const nothing: GrabResult = { events: [], crumpled: null, thrown: null };
    const result = !pressed || this.wait > 0 ? nothing : this.held ? this.throwIt(dt, context) : this.grab(context);
    this.lastSeen = new Map(context.targets.map(({ id, x, y }) => [id, { x, y }]));
    return result;
  }

  private grab({ claw, small, groundBelow }: GrabContext): GrabResult {
    const robot = nearest(claw, small, GRAB.reach);
    const rock = groundBelow !== null && groundBelow <= GRAB.rockWithin;
    this.held = robot ? 'robot' : rock ? 'rock' : null;
    this.wait = this.held ? GRAB.closing : GRAB.missRest;
    return { events: [{ type: 'grabbed', what: this.held ?? 'nothing', x: robot?.x ?? claw.x, y: robot?.y ?? claw.y }], crumpled: robot?.id ?? null, thrown: null };
  }

  private throwIt(dt: number, { claw, targets, gravityShare }: GrabContext): GrabResult {
    this.held = null;
    this.wait = GRAB.rest;
    // Rockets are for the cannon: this is too slow for them.
    const target = nearest(claw, targets.filter((t) => t.urgent === undefined), GRAB.range);
    const to = target ?? { x: claw.x + GRAB.ahead, y: claw.y - 1 };
    const { vx, vy } = throwAt(claw, to, target ? this.driftOf(target, dt) : { vx: 0, vy: 0 }, GRAB.gravity * gravityShare);
    return { events: [{ type: 'thrown', ...claw }], crumpled: null, thrown: { ...claw, vx, vy, age: 0, rock: true } };
  }

  private driftOf(target: Target, dt: number): { vx: number; vy: number } {
    const last = this.lastSeen.get(target.id);
    if (!last || dt <= 0) return { vx: 0, vy: 0 };
    const drift = { vx: (target.x - last.x) / dt, vy: (target.y - last.y) / dt };
    return Math.hypot(drift.vx, drift.vy) > FASTEST ? { vx: 0, vy: 0 } : drift;
  }
}
