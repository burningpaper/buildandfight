/**
 * The stone pillars across Dino Volcano's lava valleys (LEVELS.md: "Stone
 * pillars crumble after you land on them").
 *
 * They play fair: a pillar cracks the moment somebody lands on it, and only
 * falls a second and a half later, which is long enough to drive over it but
 * not to stop on it. A few seconds after that it grows back, so nobody is
 * ever left with no way across.
 *
 * It cracks for either player. Each device works that out for itself, from
 * where it sees both of them.
 */
import { Chain, Vec2, type Body, type World } from 'planck';
import type { GroundPoint } from '../level/features.ts';
import type { LevelPillar } from '../level/types.ts';
import { CATEGORY, GROUND_FRICTION, type FixtureTag } from './physicsWorld.ts';

export const PILLAR = {
  /** From the first crack to the fall, seconds. */
  crackSeconds: 1.5,
  /** How long it's gone before it starts to grow back... */
  goneSeconds: 3,
  /** ...and how long that takes. It holds a car again at the end. */
  growSeconds: 0.8,
  /** The middle of a car this close above the stone is standing on it, metres. */
  touchHeight: 1.6,
  /** How far below its cap a pillar reaches. */
  height: 30,
} as const;

/** Half a car: a pillar won't grow back into one this close to its sides. */
const CAR_HALF_LENGTH = 2.2;

export interface Pillar {
  id: string;
  top: GroundPoint[];
  crumbles: boolean;
  state: 'standing' | 'cracking' | 'gone' | 'growing';
  /** Seconds since this state began. */
  timer: number;
}

export type PillarEvent =
  | { type: 'pillarCracked'; id: string; x: number; y: number }
  | { type: 'pillarFell'; id: string; x: number; y: number };

interface Spot {
  x: number;
  y: number;
}

export class Pillars {
  readonly pillars: Pillar[];
  private readonly bodies: Body[];

  constructor(world: World, defs: readonly LevelPillar[] = []) {
    this.pillars = defs.map((def) => ({ ...def, state: 'standing', timer: 0 }));
    this.bodies = defs.map((def) => addPillar(world, def));
  }

  /** Everything standing again: after a respawn. */
  reset(): void {
    this.pillars.forEach((_, i) => this.enter(i, 'standing'));
  }

  /** `cars` are the middles of everyone in the level who isn't wrecked. */
  step(dt: number, cars: readonly Spot[]): PillarEvent[] {
    const events: PillarEvent[] = [];
    this.pillars.forEach((pillar, i) => {
      if (!pillar.crumbles) return;
      pillar.timer += dt;
      const [x, y] = middleOf(pillar.top);
      if (pillar.state === 'standing' && cars.some((car) => standsOn(car, pillar.top))) {
        this.enter(i, 'cracking');
        events.push({ type: 'pillarCracked', id: pillar.id, x, y });
      } else if (pillar.state === 'cracking' && pillar.timer >= PILLAR.crackSeconds) {
        this.enter(i, 'gone');
        events.push({ type: 'pillarFell', id: pillar.id, x, y });
      } else if (pillar.state === 'gone' && pillar.timer >= PILLAR.goneSeconds) {
        this.enter(i, 'growing');
      } else if (pillar.state === 'growing' && pillar.timer >= PILLAR.growSeconds && !cars.some((car) => inTheWay(car, pillar.top))) {
        this.enter(i, 'standing');
      }
    });
    return events;
  }

  private enter(i: number, state: Pillar['state']): void {
    const pillar = this.pillars[i]!;
    pillar.state = state;
    pillar.timer = 0;
    this.bodies[i]!.setActive(state === 'standing' || state === 'cracking');
  }
}

function addPillar(world: World, { id, top }: LevelPillar): Body {
  const [left] = top[0]!;
  const [right, y] = top[top.length - 1]!;
  const bottom = y - PILLAR.height;
  const ring: GroundPoint[] = [[left, bottom], ...top, [right, bottom]];
  const body = world.createBody({ type: 'static' });
  body.createFixture(new Chain(ring.map(([px, py]) => new Vec2(px, py)), true), {
    friction: GROUND_FRICTION,
    filterCategoryBits: CATEGORY.ground,
    userData: { kind: 'ground', id } satisfies FixtureTag,
  });
  return body;
}

/** The height of a cap at `x`, or null past either end. */
export function topAt(top: readonly GroundPoint[], x: number): number | null {
  for (let i = 1; i < top.length; i++) {
    const [ax, ay] = top[i - 1]!;
    const [bx, by] = top[i]!;
    if (x >= ax && x <= bx) return ay + ((x - ax) / (bx - ax)) * (by - ay);
  }
  return null;
}

function middleOf(top: readonly GroundPoint[]): GroundPoint {
  const x = (top[0]![0] + top[top.length - 1]![0]) / 2;
  return [x, topAt(top, x)!];
}

function standsOn(car: Spot, top: readonly GroundPoint[]): boolean {
  const y = topAt(top, car.x);
  return y !== null && car.y > y && car.y < y + PILLAR.touchHeight;
}

function inTheWay(car: Spot, top: readonly GroundPoint[]): boolean {
  const left = top[0]![0] - CAR_HALF_LENGTH;
  const right = top[top.length - 1]![0] + CAR_HALF_LENGTH;
  return car.x > left && car.x < right && car.y < Math.max(...top.map(([, y]) => y)) + 1;
}
