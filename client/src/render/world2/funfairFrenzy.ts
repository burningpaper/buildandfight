/**
 * Funfair Frenzy's own things on screen: the coaster's loops
 * (funfair/loopArt.ts), the big wheels (funfair/wheelArt.ts), and the bumper
 * cars, hammers and stalls (funfair/rideArt.ts).
 *
 * While you're in a loop the camera holds still on it. Following the car
 * round would swing the whole world about, and you'd miss the best bit.
 *
 * With Reduce Motion on, lights stay as they are and there's no confetti. The
 * rides still move: they have to be seen.
 */
import { Container } from 'pixi.js';
import { noFunfair } from '../../../../shared/level/sections/funfair.ts';
import type { LevelData } from '../../../../shared/level/types.ts';
import type { ExploreEvent, ExploreRun } from '../../../../shared/sim/exploreRun.ts';
import { FunfairFrenzy } from '../../../../shared/sim/twists/funfairFrenzy.ts';
import type { Held } from '../camera.ts';
import type { MakePlaceView, PlaceView } from '../placeViews.ts';
import { inSight, type View } from '../space.ts';
import { Confetti } from './funfair/confetti.ts';
import { LoopArt, centimetres } from './funfair/loopArt.ts';
import { BumperCarArt, HammerArt, drawRink, drawStall } from './funfair/rideArt.ts';
import { WheelArt } from './funfair/wheelArt.ts';

/** Room shown over and under a loop while you're in it, metres. */
const ROUND_LOOP_M = 1.6;
/** Two loops this close share the sign before the first. */
const SHARES_SIGN_M = 24;

class FunfairFrenzyView implements PlaceView {
  readonly behind = new Container();
  readonly front = new Container();
  readonly dressing = { under: new Container(), over: new Container() };
  private readonly loops: LoopArt[];
  private readonly bumperCars: BumperCarArt[];
  private readonly hammers: HammerArt[];
  /** Made once the run is there to say where the cabins are. */
  private wheels: WheelArt[] | null = null;
  private readonly confetti = new Confetti();
  private readonly confettiArt = centimetres();
  private clock = 0;

  constructor(private readonly level: LevelData, private readonly calm: boolean) {
    const { bumperCars, hammers, rinks, stalls } = level.funfair ?? noFunfair();
    const loops = level.loops ?? [];
    this.loops = loops.map((loop) => new LoopArt(loop, !loops.some(({ x }) => x < loop.x && loop.x - x < SHARES_SIGN_M)));
    this.bumperCars = bumperCars.map((car) => new BumperCarArt(car));
    this.hammers = hammers.map((hammer) => new HammerArt(hammer, calm));
    this.dressing.under.addChild(...stalls.map(drawStall), ...this.loops.map(({ under }) => under));
    this.dressing.over.addChild(...rinks.map(drawRink), ...this.loops.map(({ over }) => over), ...this.hammers.map(({ over }) => over), ...this.bumperCars.map(({ root }) => root));
    this.front.addChild(...this.loops.map(({ near }) => near), ...this.hammers.map(({ near }) => near), this.confettiArt);
  }

  update(run: ExploreRun, dt: number, view: View): void {
    if (!this.calm) this.clock += dt;
    const { time } = run.movers;
    this.updateLoops(run, view);
    for (const art of this.hammers) {
      const seen = inSight(view, ...art.span);
      art.show(seen);
      if (seen) art.update(time, dt);
    }
    for (const art of this.bumperCars) art.update(time, this.clock, dt);
    for (const art of this.wheelsOf(run)) {
      const seen = inSight(view, ...art.span);
      art.show(seen);
      if (seen) art.update(this.clock);
    }
    this.confetti.draw(this.confettiArt.clear(), dt);
  }

  holdInView(run: ExploreRun): Held | null {
    const loop = twistOf(run)?.loops.riding?.loop;
    return loop ? { x: loop.x, y: loop.y + loop.radius, height: 2 * (loop.radius + ROUND_LOOP_M) } : null;
  }

  show(event: ExploreEvent): void {
    if (event.type !== 'twist') return;
    const { what, x, y, id } = event;
    if (what === 'bump') this.bumperCars.find(({ car }) => car.id === id)?.bumped();
    if (what === 'ding') this.hammers.find(({ hammer }) => hammer.id === id)?.ring();
    if (this.calm) return;
    if (what === 'loopRound') this.confetti.burst(x, y + 2.5, 36, 11);
    else if (what === 'ding') this.confetti.burst(x, y, 24, 8);
    else if (what === 'bump') this.confetti.burst(x, y, 6, 5);
  }

  private updateLoops(run: ExploreRun, view: View): void {
    const { vx } = run.car.pose();
    const loops = twistOf(run)?.loops;
    for (const art of this.loops) {
      const seen = inSight(view, ...art.span);
      art.show(seen);
      if (seen) art.update(this.clock, loops !== undefined && vx >= loops.speedFor(art.loop, run.car));
    }
  }

  private wheelsOf(run: ExploreRun): WheelArt[] {
    if (this.wheels) return this.wheels;
    this.wheels = (this.level.funfair?.wheels ?? []).map((wheel) => new WheelArt(wheel, run.movers.movers));
    this.behind.addChild(...this.wheels.map(({ behind }) => behind));
    this.dressing.over.addChildAt(new Container({ children: this.wheels.map(({ arrows }) => arrows) }), 0);
    return this.wheels;
  }
}

const twistOf = (run: ExploreRun): FunfairFrenzy | null => (run.twist instanceof FunfairFrenzy ? run.twist : null);

export const funfairFrenzyView: MakePlaceView | null = (level, calm) => new FunfairFrenzyView(level, calm);
