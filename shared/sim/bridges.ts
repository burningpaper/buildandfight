/**
 * Whispering Woods' rope bridges (LEVELS.md: "log bridges sag and sway under
 * weight. Heavy cars make them dip more").
 *
 * A bridge is a row of planks on a rope. The rope is a line of points, each
 * pulled towards its two neighbours, so a car's weight makes a dip that
 * travels along with it and rolls on after it has gone, as a real one does.
 * The planks then follow the rope exactly. They push the car about and
 * nothing pushes them, so a bridge can sway but never tangle, tip or break.
 *
 * Each device moves its own bridges, from where it sees both players.
 *
 * Metres, x right, y up.
 */
import { Box, Vec2, type Body, type World } from 'planck';
import type { LevelBridge } from '../level/types.ts';
import { CATEGORY, GROUND_FRICTION, type FixtureTag } from './physicsWorld.ts';

export const BRIDGE = {
  /** Roughly how long a plank is. */
  plank: 1,
  thickness: 0.3,
  /** How far the middle hangs down with nobody on it. */
  sag: 0.45,
  /** How much further the middle dips for each kg standing there. */
  dipPerKg: 0.0024,
  /** The furthest it ever dips below where it hangs. */
  maxDip: 1.1,
  /** One slow bounce of the whole bridge, seconds. */
  swaySeconds: 1,
  /** How quickly the swaying dies away, 1/s. */
  settle: 1.6,
  /** The breeze's own gentle rocking. */
  breeze: 0.035,
  /** The middle of a vehicle this close above the planks is standing on them. */
  touchHeight: 1.8,
  /** Its weight rests this far in front of and behind its middle. */
  halfWheelbase: 1,
} as const;

/** The furthest any part of a bridge can be below a straight line from end to end. */
export const LOWEST_DECK = BRIDGE.sag + BRIDGE.maxDip + BRIDGE.breeze;

/** Someone on the level who might be on a bridge. */
export interface Load {
  x: number;
  y: number;
  massKg: number;
}

export interface Bridge {
  id: string;
  /** The tops of the planks' joints, left to right. The first and last are the banks. */
  deck: { x: number; y: number }[];
}

interface Rope {
  def: LevelBridge;
  bridge: Bridge;
  planks: Body[];
  /** How far each joint is below (or above) where it hangs, and how fast that's changing. */
  offset: number[];
  speed: number[];
}

export class Bridges {
  private readonly ropes: Rope[];
  private clock = 0;

  constructor(world: World, defs: readonly LevelBridge[] = []) {
    this.ropes = defs.map((def) => hang(world, def));
  }

  get bridges(): Bridge[] {
    return this.ropes.map(({ bridge }) => bridge);
  }

  /** Hanging still again: after a respawn. */
  reset(): void {
    for (const rope of this.ropes) {
      rope.offset.fill(0);
      rope.speed.fill(0);
    }
  }

  /** Call just before the world steps: it sets the planks moving to where the rope will be. */
  step(dt: number, loads: readonly Load[]): void {
    this.clock += dt;
    for (const rope of this.ropes) {
      // A longer rope is a stiffer sum: worked out in one go, it would shake itself to bits.
      const parts = Math.ceil((4 * rope.planks.length * dt) / BRIDGE.swaySeconds);
      for (let i = 0; i < parts; i++) swing(rope, dt / parts, loads);
      this.layDeck(rope);
      rope.planks.forEach((plank, i) => {
        const { x, y, angle } = plankAt(rope.bridge.deck, i);
        const now = plank.getPosition();
        plank.setLinearVelocity(new Vec2((x - now.x) / dt, (y - now.y) / dt));
        plank.setAngularVelocity((angle - plank.getAngle()) / dt);
      });
    }
  }

  private layDeck({ def, bridge, offset }: Rope): void {
    const last = bridge.deck.length - 1;
    bridge.deck.forEach((joint, i) => {
      const along = i / last;
      const rocking = BRIDGE.breeze * Math.sin(this.clock * 1.4 + def.from[0]) * Math.sin(Math.PI * along);
      joint.y = hangingAt(def, along) + offset[i]! + rocking;
    });
  }
}

/** The height of a bridge's planks at `x`, or null past either bank. */
export function deckAt({ deck }: Bridge, x: number): number | null {
  for (let i = 1; i < deck.length; i++) {
    const [a, b] = [deck[i - 1]!, deck[i]!];
    if (x >= a.x && x <= b.x) return a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
  }
  return null;
}

/** Where the bridge hangs with nobody on it, `along` from 0 to 1. */
function hangingAt({ from, to }: LevelBridge, along: number): number {
  return from[1] + (to[1] - from[1]) * along - BRIDGE.sag * 4 * along * (1 - along);
}

function hang(world: World, def: LevelBridge): Rope {
  const width = def.to[0] - def.from[0];
  const count = Math.max(4, Math.round(width / BRIDGE.plank));
  const deck = Array.from({ length: count + 1 }, (_, i) => ({ x: def.from[0] + (width * i) / count, y: hangingAt(def, i / count) }));
  const planks = deck.slice(1).map((_, i) => {
    const { x, y, angle } = plankAt(deck, i);
    const body = world.createBody({ type: 'kinematic', position: new Vec2(x, y), angle });
    // Each overlaps the next a little, so there's never a crack for a wheel.
    body.createFixture(new Box((width / count / 2) * 1.08, BRIDGE.thickness / 2), {
      friction: GROUND_FRICTION,
      filterCategoryBits: CATEGORY.ground,
      userData: { kind: 'ground', id: def.id } satisfies FixtureTag,
    });
    return body;
  });
  const still = () => deck.map(() => 0);
  return { def, bridge: { id: def.id, deck }, planks, offset: still(), speed: still() };
}

/** Where a plank's middle belongs, so that its top lies along the rope. */
function plankAt(deck: Bridge['deck'], i: number): { x: number; y: number; angle: number } {
  const [a, b] = [deck[i]!, deck[i + 1]!];
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const half = BRIDGE.thickness / 2;
  return { x: (a.x + b.x) / 2 + Math.sin(angle) * half, y: (a.y + b.y) / 2 - Math.cos(angle) * half, angle };
}

/** One step of the rope: every joint is pulled by its neighbours, and pressed down by whoever stands near it. */
function swing({ bridge, offset, speed }: Rope, dt: number, loads: readonly Load[]): void {
  const { deck } = bridge;
  const last = deck.length - 1;
  const pull = ((2 * last) / BRIDGE.swaySeconds) ** 2;
  const press = (4 * pull * BRIDGE.dipPerKg) / last;
  const weight = deck.map(() => 0);
  const spacing = deck[1]!.x - deck[0]!.x;
  for (const { x, y, massKg } of loads) {
    const top = deckAt(bridge, x);
    if (top === null || y < top || y > top + BRIDGE.touchHeight) continue;
    for (const axle of [x - BRIDGE.halfWheelbase, x + BRIDGE.halfWheelbase]) {
      const at = Math.max(0, Math.min(last - 1e-6, (axle - deck[0]!.x) / spacing));
      const joint = Math.floor(at);
      weight[joint]! += (massKg / 2) * (1 - (at - joint));
      weight[joint + 1]! += (massKg / 2) * (at - joint);
    }
  }
  for (let i = 1; i < last; i++) {
    const tug = pull * (offset[i - 1]! + offset[i + 1]! - 2 * offset[i]!);
    speed[i]! += (tug - 2 * BRIDGE.settle * speed[i]! - press * weight[i]!) * dt;
  }
  for (let i = 1; i < last; i++) {
    offset[i]! += speed[i]! * dt;
    if (offset[i]! >= -BRIDGE.maxDip) continue;
    offset[i] = -BRIDGE.maxDip;
    speed[i] = Math.max(0, speed[i]!);
  }
}
