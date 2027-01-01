/**
 * What's special about driving in Robot Factory: conveyor belts that carry
 * you, robots and crates along (factory/belts.ts), and presses that squash
 * whoever is under them (factory/presses.ts).
 */
import type { World } from 'planck';
import type { LevelData } from '../../level/types.ts';
import { Belts } from './factory/belts.ts';
import { Presses } from './factory/presses.ts';
import type { MakeTwist, Twist, TwistContext } from './twist.ts';

export class RobotFactory implements Twist {
  readonly belts: Belts;
  private readonly presses: Presses;
  private me = '';
  /** The first belt I rode has been talked about. */
  private beenOnOne = false;

  constructor(world: World, level: LevelData) {
    const { belts = [], presses = [] } = level.factory ?? {};
    this.belts = new Belts(world, belts);
    this.presses = new Presses(world, presses);
  }

  before(ctx: TwistContext): void {
    this.me = ctx.me.id;
    this.belts.before(ctx);
  }

  after(ctx: TwistContext): void {
    this.belts.after(ctx);
    this.presses.after(ctx);
    if (this.beenOnOne || !this.belts.under(ctx.car.at())) return;
    this.beenOnOne = true;
    ctx.tell('onBelt', ctx.me.x, ctx.me.y);
  }

  flatness(player: string): number {
    return this.presses.flatness(player);
  }

  reset(): void {
    this.presses.forget(this.me);
  }
}

export const robotFactoryTwist: MakeTwist | null = (world, level) => new RobotFactory(world, level);
