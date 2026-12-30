/**
 * The energy fences that hold the road until a pack of robots is beaten.
 *
 * A fence is nothing but a question: is anyone in its pack still standing?
 * Every player's device already knows that about every robot, so each works
 * its own fences out, and there's nothing more to send. Once open, a fence
 * stays open.
 *
 * It's a wall only vehicles feel: shells and rockets fly through. It's taller
 * than any helicopter can fly or any car can leap.
 */
import { Box, Vec2, type Body, type World } from 'planck';
import { sameStorey, type LevelTower } from '../level/tower.ts';
import type { LevelFight } from '../level/types.ts';
import { CATEGORY, type FixtureTag } from './physicsWorld.ts';
import type { Robot } from './robots/index.ts';
import { packFor } from './robots/packs.ts';

export const FENCE = {
  halfWidth: 0.2,
  /** From this far below the ground at its foot (so nothing slips under)... */
  below: 2,
  /** ...to this far above it. On the Moon a sprung car boosting off a crater's rim gets nearly 40 m up. */
  height: 60,
  /** In a tower it stops this far short of the floor above, so it's in nobody's way up there. */
  underNextFloor: 0.6,
  /** A car this close is held up by the fence, not stuck, metres from its middle. */
  heldUpWithin: 4,
};

export type FenceEvent =
  /** The pack has seen someone. */
  | { type: 'fightStarted'; id: string }
  | { type: 'fenceOpened'; id: string; x: number; y: number };

export interface Fence {
  readonly fight: LevelFight;
  open: boolean;
  /** Its pack has been woken at least once. */
  started: boolean;
  /** How many of the pack are left. */
  left: number;
}

export class Fences {
  readonly fences: Fence[];
  private readonly walls = new Map<string, Body>();
  private readonly packs = new Map<Fence, readonly Robot[]>();

  constructor(
    private readonly world: World,
    robots: readonly Robot[],
    fights: readonly LevelFight[] = [],
    private readonly tower?: LevelTower,
  ) {
    this.fences = fights.map((fight) => ({ fight, open: false, started: false, left: fight.robots.length }));
    for (const fence of this.fences) {
      this.walls.set(fence.fight.id, this.addWall(fence.fight));
      this.packs.set(fence, packFor(fence.fight, robots));
    }
  }

  /** Looks the packs over. Call once a step, after the robots have moved. */
  step(): FenceEvent[] {
    const events: FenceEvent[] = [];
    for (const fence of this.fences) {
      if (fence.open) continue;
      const { id, x, y } = fence.fight;
      const left = this.packs.get(fence)!.filter((robot) => robot.state !== 'destroyed');
      fence.left = left.length;
      if (!fence.started && left.some((robot) => robot.state !== 'asleep')) {
        fence.started = true;
        events.push({ type: 'fightStarted', id });
      }
      if (fence.left > 0) continue;
      fence.open = true;
      this.world.destroyBody(this.walls.get(id)!);
      this.walls.delete(id);
      events.push({ type: 'fenceOpened', id, x, y });
    }
    return events;
  }

  /** The closed fence holding up a car at (x, y), if there is one just ahead of it. */
  holdingUp(x: number, y = 0): Fence | null {
    return this.fences.find((f) => !f.open && f.fight.x > x && f.fight.x - x < FENCE.heldUpWithin && sameStorey(this.tower, y, f.fight.y)) ?? null;
  }

  private addWall({ id, x, y }: LevelFight): Body {
    const [height, below] = this.tower ? [this.tower.storey - FENCE.underNextFloor, 0] : [FENCE.height, FENCE.below];
    const middle = (height - below) / 2;
    const body = this.world.createBody({ type: 'static', position: new Vec2(x, y + middle) });
    body.createFixture(new Box(FENCE.halfWidth, (height + below) / 2), {
      friction: 0,
      filterCategoryBits: CATEGORY.boss,
      filterMaskBits: CATEGORY.car,
      userData: { kind: 'boss', id } satisfies FixtureTag,
    });
    return body;
  }
}
