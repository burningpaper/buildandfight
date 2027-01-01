/**
 * The Helper bot (Robot Factory's prize): a little robot that flies beside
 * you, and zaps the nearest robot within reach every second or so. It helps a
 * fight along, but it's no gun: its zaps are small, and it only reaches what's
 * already close.
 *
 * It isn't solid, and nothing can hit it. A zap is a hit like any other, so
 * shields, bosses and whoever runs the robots all treat it as usual.
 */
import type { Target } from '../turrets.ts';
import { firstWall } from '../physicsWorld.ts';
import type { Gadget, GadgetContext, MakeGadget } from './gadget.ts';

export const HELPER = {
  /** Where it flies, from the middle of its vehicle, metres: behind and above (on a ceiling, below), clear of a tall one's top. */
  behind: 1.9,
  above: 2.7,
  /** How quickly it catches up, per second, and the furthest it ever falls behind, metres. */
  follows: 5,
  furthest: 4,
  /** How far up and down it bobs, metres, and how often, seconds. */
  bob: 0.18,
  bobSeconds: 1.9,
  /** From one zap to the next, seconds, how far it reaches, metres, and what one does. */
  every: 1.2,
  reach: 9,
  damage: 7,
  /** How long a zap is seen, seconds. */
  zapSeen: 0.22,
} as const;

interface Point {
  x: number;
  y: number;
}

class HelperBot implements Gadget {
  readonly id = 'helper';
  private at: Point | null = null;
  private car: Point = { x: 0, y: 0 };
  private time = 0;
  private rest: number = HELPER.every;
  private zap: (Point & { left: number }) | null = null;

  after(ctx: GadgetContext): void {
    const { dt } = ctx;
    this.time += dt;
    this.car = ctx.car.at();
    this.at = this.follow(ctx.car.down, dt);
    if (this.zap && (this.zap.left -= dt) <= 0) this.zap = null;
    this.rest = Math.max(0, this.rest - dt);
    if (this.rest > 0) return;
    const target = this.nearest(ctx, this.at);
    if (!target) return;
    this.rest = HELPER.every;
    this.zapAt(ctx, this.at, target);
  }

  /** Comes straight to wherever its vehicle is put. */
  reset(): void {
    this.at = null;
    this.zap = null;
    this.rest = HELPER.every;
  }

  /** Where it is, from the middle of its vehicle, metres; how much of a zap is left, 0 to 1; and where that one landed, measured the same way. */
  shows(): number[] {
    const [x, y] = this.at ? [this.at.x - this.car.x, this.at.y - this.car.y] : [-HELPER.behind, HELPER.above];
    const { zap } = this;
    return [x, y, ...(zap ? [zap.left / HELPER.zapSeen, zap.x - this.car.x, zap.y - this.car.y] : [0, 0, 0])].map((n) => Math.round(n * 100) / 100);
  }

  private follow(way: 1 | -1, dt: number): Point {
    const bob = HELPER.bob * Math.sin((2 * Math.PI * this.time) / HELPER.bobSeconds);
    const to = { x: this.car.x - HELPER.behind, y: this.car.y + way * (HELPER.above + bob) };
    if (!this.at) return to;
    const share = Math.min(1, HELPER.follows * dt);
    const [dx, dy] = [(this.at.x - to.x) * (1 - share), (this.at.y - to.y) * (1 - share)];
    const lag = Math.hypot(dx, dy);
    const kept = lag > HELPER.furthest ? HELPER.furthest / lag : 1;
    return { x: to.x + dx * kept, y: to.y + dy * kept };
  }

  /** Not rockets, which are the ones marked urgent or not: those are for the guns. And it can't see through the ground. */
  private nearest({ targets, world }: GadgetContext, from: Point): Target | null {
    const away = (target: Target) => Math.hypot(target.x - this.car.x, target.y - this.car.y) - target.radius;
    const inReach = targets().filter((target) => target.urgent === undefined && away(target) < HELPER.reach);
    return inReach.sort((a, b) => away(a) - away(b)).find((target) => firstWall(world, from, target) === Infinity) ?? null;
  }

  private zapAt({ strike, tell }: GadgetContext, from: Point, { id, x, y }: Target): void {
    const far = Math.max(0.01, Math.hypot(x - from.x, y - from.y));
    this.zap = { x, y, left: HELPER.zapSeen };
    strike(id, HELPER.damage, { x, y, vx: (x - from.x) / far, vy: (y - from.y) / far });
    tell('zap', from.x, from.y);
  }
}

export const helper: MakeGadget | null = () => new HelperBot();
