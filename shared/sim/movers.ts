/**
 * Things you ride: train wagons, lifts, crane platforms and swinging girders
 * (Train Yard and Skyscraper Site).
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
 *
 * Metres, x right, y up. Seconds.
 */
import { Polygon, Vec2, type Body, type Contact, type Fixture, type World } from 'planck';
import type { GroundPoint } from '../level/features.ts';
import type { LevelMotion, LevelMover } from '../level/types.ts';
import { CATEGORY, GROUND_FRICTION, type FixtureTag } from './physicsWorld.ts';
import { topAt } from './pillars.ts';

export const MOVER = {
  /** How deep a platform's solid part is, under its top. */
  thickness: 0.4,
  /** Further off the shared clock than this, it jumps straight there, seconds. */
  jumpS: 1,
  /** Less than that, it catches up by running this much faster or slower at most. */
  mostHurry: 0.1,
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
  }
}

const wrap = (value: number, length: number): number => ((value % length) + length) % length;
/** Starts and stops gently. */
const ease = (t: number): number => t * t * (3 - 2 * t);

export class Movers {
  readonly movers: Mover[];
  private readonly bodies: Body[];
  private now = 0;
  private hurry = 0;

  constructor(world: World, defs: readonly LevelMover[] = []) {
    this.movers = defs.map((def) => ({ def, ...motionAt(def.motion, 0), vx: 0, vy: 0 }));
    this.bodies = this.movers.map((mover) => addMover(world, mover));
    if (defs.length > 0) world.on('pre-solve', letThroughFromBelow);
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
    this.now += dt * (1 + this.hurry);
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

  /** The platform something with its middle at (x, y) is riding, if any. */
  under(x: number, y: number): Mover | null {
    return (
      this.movers.find((mover) => {
        const top = topAt(mover.def.top, x - mover.x);
        return top !== null && y > mover.y + top && y < mover.y + top + MOVER.rideHeight;
      }) ?? null
    );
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
      userData: { kind: 'ground', id: def.id, deck: def.top } satisfies FixtureTag,
    });
  }
  return body;
}

/** Only a wheel or a hull whose middle is above the platform feels it. */
function letThroughFromBelow(contact: Contact): void {
  const [a, b] = [contact.getFixtureA(), contact.getFixtureB()];
  const deck = deckOf(a) ? a : deckOf(b) ? b : null;
  if (!deck) return;
  const rider = (deck === a ? b : a).getBody().getPosition();
  const at = deck.getBody().getPosition();
  if (rider.y <= at.y + topNear(deckOf(deck)!, rider.x - at.x)) contact.setEnabled(false);
}

const deckOf = (fixture: Fixture) => (fixture.getUserData() as FixtureTag | null)?.deck ?? null;

/** The height of the deck at `x`, or at its nearest end. */
function topNear(top: readonly GroundPoint[], x: number): number {
  return topAt(top, Math.max(top[0]![0], Math.min(top[top.length - 1]![0], x))) ?? top[0]![1];
}
