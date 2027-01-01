/**
 * What makes a hover pad (Moon Base's prize) more than a wheel with no
 * tread: it carries the car over small gaps.
 *
 * On the ground a pad is a wheel that nothing can make slip (see
 * physicsWorld.ts). When the ground stops, it holds the height it left at
 * and keeps pushing the way the player is steering, for `hoverGlideM`
 * metres. After that it's out of puff and the car falls like any other.
 *
 * Going downhill a pad often lifts off for a moment, and gliding there would
 * send the car sailing off every slope. So it only glides over a real gap:
 * nothing within GAP_DEPTH_M below it.
 */
import { Vec2, type Body, type World } from 'planck';
import type { Tuning } from '../tuning.ts';
import type { Down } from './down.ts';

/** The ground has to be further down than this for it to count as a gap, metres. */
const GAP_DEPTH_M = 1.6;
/** How firmly it holds its height (1/s², 1/s): a stiff, well damped spring. */
const HOLD = 60;
const HOLD_DAMPING = 14;
/** How hard it pushes the car along while there's no ground to push on, m/s². */
const PUSH = 4;
/** ...up to this speed, m/s: enough to get across, not a rocket. */
const PUSH_TOP_SPEED = 5;

export class HoverPad {
  /** Where it last touched the ground, in its own heights (down.ts). Null until it has. */
  private edge: { x: number; y: number } | null = null;

  constructor(
    private readonly body: Body,
    private readonly world: World,
    private readonly tuning: Tuning,
    private readonly down: Down,
  ) {}

  /** `mass` is this pad's share of the car; `push` is -1, 0 or 1. True while it carries it over a gap. */
  carry(touching: boolean, mass: number, push: number): boolean {
    const { x, y: worldY } = this.body.getPosition();
    const y = this.down.own(worldY);
    if (touching) {
      this.edge = { x, y };
      return false;
    }
    if (!this.edge || Math.abs(x - this.edge.x) > this.tuning.hoverGlideM || y > this.edge.y) return false;
    if (this.down.footing(this.world, x, y, GAP_DEPTH_M) !== null) return false;
    const v = this.body.getLinearVelocity();
    const lift = Math.max(0, this.tuning.gravity + HOLD * (this.edge.y - y) - HOLD_DAMPING * this.down.own(v.y));
    const along = Math.abs(v.x) < PUSH_TOP_SPEED || Math.sign(v.x) !== push ? push * PUSH : 0;
    this.body.applyForceToCenter(new Vec2(along * mass, this.down.own(lift * mass)), true);
    return true;
  }

  /** Forgets the edge: the car was put somewhere else. */
  reset(): void {
    this.edge = null;
  }
}
