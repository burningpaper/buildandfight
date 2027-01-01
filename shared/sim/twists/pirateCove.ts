/**
 * What's special about driving in Pirate Cove: ships whose decks tilt with
 * the waves (pirate/decks.ts), barrels that roll about on them
 * (pirate/barrels.ts), and cannons that fire at you (pirate/cannons.ts).
 *
 * Falling in the sea is the river's rule in exploreRun.ts: back to the last
 * flag, unless a boat hull keeps you afloat.
 */
import type { World } from 'planck';
import type { LevelData } from '../../level/types.ts';
import { Barrels } from './pirate/barrels.ts';
import { Lobs } from './lobs.ts';
import { CANNON } from './pirate/cannons.ts';
import { Decks } from './pirate/decks.ts';
import type { Twist, TwistContext } from './twist.ts';

export class PirateCove implements Twist {
  readonly decks: Decks;
  readonly barrels: Barrels;
  private readonly cannons: Lobs;
  /** The first deck I stood on has been talked about. */
  private beenAboard = false;

  constructor(world: World, level: LevelData) {
    const { decks = [], cannons = [], barrels = [] } = level.pirates ?? {};
    this.decks = new Decks(world, decks);
    this.barrels = new Barrels(barrels, decks);
    this.cannons = new Lobs(cannons, CANNON, (deck, x, time) => this.decks.heightAt(deck, x, time));
  }

  before({ time, dt, car, controls, tuning, robots, me, others }: TwistContext): void {
    this.decks.move(time, dt, car);
    this.decks.carry(robots, [me, ...others]);
    this.decks.roll(car, controls.left !== controls.right, tuning.gravity);
  }

  after(ctx: TwistContext): void {
    this.decks.watch(ctx.car, ctx.dt);
    // The robots have just had their turn.
    this.decks.carry(ctx.robots, [ctx.me, ...ctx.others]);
    this.barrels.after(ctx);
    this.cannons.after(ctx);
    if (this.beenAboard || !this.decks.under(ctx.car.at())) return;
    this.beenAboard = true;
    ctx.tell('aboard', ctx.me.x, ctx.me.y);
  }

  targets() {
    return this.barrels.targets();
  }

  hit(id: string) {
    return this.barrels.hit(id);
  }

  reset(): void {
    this.decks.forget();
  }
}

export const pirateCoveTwist = (world: World, level: LevelData): Twist => new PirateCove(world, level);
