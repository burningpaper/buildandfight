/**
 * What's special about driving in Funfair Frenzy: loops to loop (loop.ts),
 * bumper cars (funfair/bumpers.ts) and strong-man hammers
 * (funfair/hammers.ts). The big wheels' cabins are ordinary platforms that
 * move (movers.ts), with a little help to stay upright (funfair/wheels.ts).
 */
import type { World } from 'planck';
import { noFunfair } from '../../level/sections/funfair.ts';
import type { LevelData } from '../../level/types.ts';
import { Loops } from '../loop.ts';
import { BumperCars } from './funfair/bumpers.ts';
import { Hammers } from './funfair/hammers.ts';
import { WheelLifts } from './funfair/wheels.ts';
import type { Twist, TwistContext } from './twist.ts';

/** Your first sight of something worth a word, metres before it. */
const NOTICE_M = 15;

export class FunfairFrenzy implements Twist {
  readonly loops: Loops;
  readonly bumpers: BumperCars;
  readonly hammers: Hammers;
  private readonly lifts: WheelLifts;
  /** What to say, and where. Each is said once. */
  private toSay: { what: string; x: number; y: number }[];

  constructor(level: LevelData) {
    const { bumperCars, hammers, wheels, rinks } = level.funfair ?? noFunfair();
    this.loops = new Loops(level.loops);
    this.bumpers = new BumperCars(bumperCars);
    this.hammers = new Hammers(hammers);
    this.lifts = new WheelLifts(wheels);
    this.toSay = [
      ...(level.loops ?? []).slice(0, 1).map(({ x, y }) => ({ what: 'loopAhead', x, y })),
      ...rinks.slice(0, 1).map(({ from, y }) => ({ what: 'bumpersAhead', x: from, y })),
      ...hammers.slice(0, 1).map(({ x, y }) => ({ what: 'hammerAhead', x, y })),
      ...wheels.slice(0, 1).map(({ x, road }) => ({ what: 'wheelAhead', x, y: road })),
    ];
  }

  before(ctx: TwistContext): void {
    this.lifts.before(ctx);
  }

  after(ctx: TwistContext): void {
    this.loops.after(ctx);
    // Up in a loop, nothing on the road is near.
    if (this.loops.riding) return;
    this.bumpers.after(ctx);
    this.hammers.after(ctx);
    this.notice(ctx);
  }

  reset(): void {
    this.loops.reset();
    this.hammers.reset();
  }

  private notice({ me, tell }: TwistContext): void {
    const near = this.toSay.find(({ x }) => x - me.x < NOTICE_M && x > me.x);
    if (!near) return;
    this.toSay = this.toSay.filter((one) => one !== near);
    tell(near.what, near.x, near.y);
  }
}

export const funfairFrenzyTwist = (_world: World, level: LevelData): Twist => new FunfairFrenzy(level);
