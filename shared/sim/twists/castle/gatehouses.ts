/**
 * The castle's gatehouses. Anyone on the road drives through without a
 * thought, however tall. A helicopter flying high meets the stone over the
 * gate, and has to come down to get through.
 */
import { Polygon, Vec2, type Body, type Contact, type World } from 'planck';
import type { LevelGatehouse } from '../../../level/types.ts';
import { CATEGORY, type FixtureTag } from '../../physicsWorld.ts';
import type { Vehicle } from '../../vehicle.ts';
import type { TwistContext } from '../twist.ts';

export const GATEHOUSE = {
  /** The top of the gate is this far over the road: a tall helicopter on its skids fits, metres. */
  gate: 4,
  /** The stone goes on up past where any helicopter can fly. */
  solid: 18,
} as const;

/** Bumping along under it, it's only told every so often, seconds. */
const QUIET_S = 3;

export class Gatehouses {
  private readonly stone: ReadonlySet<Body>;
  private flying = false;
  /** Seconds until it says so again. */
  private quiet = 0;

  constructor(world: World, defs: readonly LevelGatehouse[]) {
    this.stone = new Set(defs.map((def) => addStone(world, def)));
    world.on('pre-solve', (contact) => this.letBy(contact));
  }

  before({ car }: TwistContext): void {
    this.flying = car.rotor !== null;
  }

  /** Tells a helicopter that's up against the stone. */
  after({ car, me, dt, tell }: TwistContext): void {
    this.quiet = Math.max(0, this.quiet - dt);
    if (!this.flying || this.quiet > 0 || !this.touches(car)) return;
    this.quiet = QUIET_S;
    tell('tooHigh', me.x, me.y);
  }

  private touches(car: Vehicle): boolean {
    for (let edge = car.chassis.getContactList(); edge; edge = edge.next ?? null) {
      if (edge.contact.isTouching() && edge.other && this.stone.has(edge.other)) return true;
    }
    return false;
  }

  private letBy(contact: Contact): void {
    if (this.flying) return;
    if (this.stone.has(contact.getFixtureA().getBody()) || this.stone.has(contact.getFixtureB().getBody())) contact.setEnabled(false);
  }
}

function addStone(world: World, { id, from, to, y }: LevelGatehouse): Body {
  const body = world.createBody({ type: 'static' });
  const [low, high] = [y + GATEHOUSE.gate, y + GATEHOUSE.solid];
  body.createFixture(new Polygon([new Vec2(from, low), new Vec2(to, low), new Vec2(to, high), new Vec2(from, high)]), {
    friction: 0,
    filterCategoryBits: CATEGORY.mover,
    filterMaskBits: CATEGORY.car,
    userData: { kind: 'ground', id } satisfies FixtureTag,
  });
  return body;
}
