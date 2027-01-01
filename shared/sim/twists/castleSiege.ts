/**
 * What's special about driving in Castle Siege: drawbridges over the moats
 * (castle/drawbridges.ts), gatehouses for helicopters to duck under
 * (castle/gatehouses.ts), and catapults that throw fireballs
 * (castle/catapults.ts).
 *
 * Falling in a moat is the river's rule in exploreRun.ts.
 */
import type { World } from 'planck';
import type { LevelData } from '../../level/types.ts';
import { CATAPULT } from './castle/catapults.ts';
import { Drawbridges } from './castle/drawbridges.ts';
import { Gatehouses } from './castle/gatehouses.ts';
import { Lobs } from './lobs.ts';
import type { MakeTwist, Twist, TwistContext } from './twist.ts';

/** The first bridge is talked about from this far off, metres. */
const BRIDGE_AHEAD_M = 18;

export class CastleSiege implements Twist {
  private readonly bridges: Drawbridges;
  private readonly gatehouses: Gatehouses;
  private readonly catapults: Lobs;
  private readonly firstBridge: number;
  private toldOfBridges = false;

  constructor(world: World, { castle }: LevelData) {
    const { bridges = [], gatehouses = [], catapults = [] } = castle ?? {};
    this.bridges = new Drawbridges(world, bridges);
    this.gatehouses = new Gatehouses(world, gatehouses);
    this.catapults = new Lobs(catapults, CATAPULT);
    this.firstBridge = Math.min(...bridges.flatMap(({ hinge, tip }) => [hinge[0], tip[0]]));
  }

  before(ctx: TwistContext): void {
    this.gatehouses.before(ctx);
    this.bridges.before(ctx);
  }

  after(ctx: TwistContext): void {
    this.bridges.after(ctx);
    this.gatehouses.after(ctx);
    this.catapults.after(ctx);
    if (this.toldOfBridges || ctx.me.x < this.firstBridge - BRIDGE_AHEAD_M) return;
    this.toldOfBridges = true;
    ctx.tell('bridgeAhead', ctx.me.x, ctx.me.y);
  }

  reset(): void {
    this.bridges.forget();
  }
}

export const castleSiegeTwist: MakeTwist | null = (world, level) => new CastleSiege(world, level);
