/**
 * Ledges beside the road, where some of the hidden caches are. The road runs
 * past in front of one and never touches it; its foot comes down to the road
 * at the far end. So whoever drives on sees something up there, and whoever
 * turns round can drive up to it.
 *
 * A ledge is in the physics world only while this vehicle is on it, or about
 * to be. The rest of the time there's nothing there at all: nobody bumps into
 * it from below, no shell hits it, and the road drives exactly as it would
 * without one.
 *
 * It holds a vehicle that turns back to it at its foot, or comes down on it
 * from above. Not one on its way along the road: that goes straight through.
 */
import { AABB, Chain, Vec2, type Body, type World } from 'planck';
import type { LevelLedge } from '../level/types.ts';
import { topNear } from './movers.ts';
import { CATEGORY, GROUND_FRICTION, type FixtureTag } from './physicsWorld.ts';

const LEDGE = {
  /** The whole vehicle this close past the foot, and heading back for it, gets on, metres. */
  gettingOn: 2,
  /** Coming down from above, it's there this far under the lowest part. */
  landing: 1,
  /** Lower than this over the road it's only a bump at the foot, and nobody lands on it: they'd be standing on the road. */
  lowestLanding: 1,
  /** How far a corner may dip into it and still count as above. */
  dip: 0.1,
} as const;

/** The vehicle, as a ledge needs to know it. */
interface Rider {
  bodies(): Body[];
  at(): { x: number; y: number };
}

interface Box {
  minX: number;
  maxX: number;
  minY: number;
}

interface Ledge {
  def: LevelLedge;
  body: Body;
  left: number;
  right: number;
}

export class Ledges {
  private readonly ledges: Ledge[];

  constructor(world: World, defs: readonly LevelLedge[] = []) {
    this.ledges = defs.map((def) => {
      const body = world.createBody({ type: 'static', active: false });
      body.createFixture(new Chain(def.points.map(([x, y]) => new Vec2(x, y)), false), {
        friction: GROUND_FRICTION,
        filterCategoryBits: CATEGORY.ground,
        userData: { kind: 'ground', id: def.id } satisfies FixtureTag,
      });
      return { def, body, left: def.points[0]![0], right: def.points[def.points.length - 1]![0] };
    });
  }

  /** Before each physics step. `steer`: which way the player is driving. */
  step(rider: Rider, steer: -1 | 0 | 1): void {
    if (this.ledges.length === 0) return;
    const box = boxOf(rider.bodies());
    for (const ledge of this.ledges) {
      const holds = ledge.body.isActive() ? stillOn(ledge, box, rider.at()) : comesOn(ledge, box, steer);
      if (holds !== ledge.body.isActive()) ledge.body.setActive(holds);
    }
  }

  /** The vehicle has just been put somewhere else, maybe halfway through a ledge: it's on none of them. */
  reset(): void {
    for (const { body } of this.ledges) body.setActive(false);
  }
}

function comesOn({ def, left, right }: Ledge, box: Box, steer: -1 | 0 | 1): boolean {
  const past = def.foot === 'right' ? box.minX - right : left - box.maxX;
  const back = def.foot === 'right' ? -1 : 1;
  const footY = def.points[def.foot === 'right' ? def.points.length - 1 : 0]![1];
  if (past > 0 && past < LEDGE.gettingOn) return steer === back && box.minY > footY - LEDGE.landing;
  if (steer === -back || box.maxX < left || box.minX > right) return false;
  const highest = highestUnder(def, box);
  const above = box.minY - highest;
  return highest - footY > LEDGE.lowestLanding && above > -LEDGE.dip && above < LEDGE.landing;
}

/** Until it has driven off the foot, or fallen off the end. */
function stillOn({ def, left, right }: Ledge, box: Box, { x, y }: { x: number; y: number }): boolean {
  const beyond = Math.max(left - box.maxX, box.minX - right);
  return beyond < LEDGE.gettingOn && y > topNear(def.points, x);
}

/** The highest the ledge gets under a vehicle this wide. */
function highestUnder({ points }: LevelLedge, { minX, maxX }: Box): number {
  const ends = [minX, maxX].map((x) => topNear(points, x));
  return Math.max(...ends, ...points.filter(([x]) => x > minX && x < maxX).map(([, y]) => y));
}

function boxOf(bodies: readonly Body[]): Box {
  const box: Box = { minX: Infinity, maxX: -Infinity, minY: Infinity };
  const around = new AABB();
  for (const body of bodies) {
    for (let fixture = body.getFixtureList(); fixture; fixture = fixture.getNext()) {
      if (fixture.isSensor()) continue;
      fixture.getShape().computeAABB(around, body.getTransform(), 0);
      box.minX = Math.min(box.minX, around.lowerBound.x);
      box.maxX = Math.max(box.maxX, around.upperBound.x);
      box.minY = Math.min(box.minY, around.lowerBound.y);
    }
  }
  return box;
}
