/** Mine carts (Crystal Caverns) on a small test track: nobody slides off one, sinks into one or is thrown by one, whatever they drive. */
import { describe, expect, it } from 'vitest';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { CART, cartLine, sampleRails, type Leg } from '../../shared/level/sections/mine.ts';
import type { LevelData } from '../../shared/level/types.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { motionAt } from '../../shared/sim/movers.ts';
import { crystalCavernsTwist } from '../../shared/sim/twists/crystalCaverns.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import type { Build } from '../../shared/build.ts';
import { play } from '../support/play.ts';
import { fly } from '../support/pilots.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { ALL_SORTS, runWithTwist } from '../support/twistRun.ts';

const STEEP: Leg[] = [
  { along: 6, up: -0.5, speed: 6, slope: -14 },
  { along: 14, up: -4.6, speed: 12, slope: -20 },
  { along: 9, up: -1.6, speed: 12 },
  { along: 16, up: 0, speed: CART.creep },
];
/** Up a little, off the end of the rails, and down on to them again. */
const JUMP: Leg[] = [
  { along: 12, up: 0, speed: 8.5 },
  { along: 6, up: 0.8, speed: 9, slope: 16 },
  { along: 10.4, up: 0, speed: 9, slope: -16, jump: true },
  { along: 6, up: -0.8, speed: 9 },
  { along: 12, up: 0, speed: CART.creep },
];

/** Slowly over a chasm, with somewhere for a robot to wait under the rails. */
const SLOW: Leg[] = [{ along: 8, up: 0, speed: 5 }, { along: 40, up: 0, speed: 5 }, { along: 8, up: 0, speed: CART.creep }];

function track(legs: readonly Leg[], isles: [number, number][] = []) {
  const b = new LevelBuilder('crystal-caverns', -30, 0, 'grass');
  b.road([[20, 0]]);
  b.flag('start', 0);
  const made = cartLine(b, { id: 'track', legs, isles });
  b.road([[b.x + 30, b.y]]);
  b.finish(4);
  const level: LevelData = { ...b.build(), mine: { lines: [made.line], spikes: [], glows: [], dark: [] } };
  return { level, ...made };
}
type Track = ReturnType<typeof track>;
const TRACKS: [string, Track][] = [['a steep run', track(STEEP)], ['a jump over broken rails', track(JUMP)]];

const start = (build: Build, { level }: Track) => runWithTwist(build, level, crystalCavernsTwist!(null!, level, null!));
const right = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, right: true, ...fly(run.car.rotor ? run.car.rotor.heightAboveGround() < 2 : false) });

/** Sits down in the middle of the next cart to come out, and lets it do the work. */
function aboard(build: Build, made: Track): ExploreRun {
  const run = start(build, made);
  const cart = () => run.movers.movers.find((mover) => Math.abs(mover.x - made.from) < 0.05);
  play(run, () => NO_CONTROLS, 10, () => cart() !== undefined);
  const { x, y, vx, vy } = cart()!;
  run.car.placeAt({ x, y: y + 1.2 });
  for (const body of run.car.bodies()) body.setLinearVelocity({ x: vx, y: vy });
  return run;
}

describe.each(TRACKS)('%s', (_name, made) => {
  const cart = made.level.movers![0]!;

  it('never makes two carts touch, and never pulls harder than a wheel can hold', () => {
    const { marks } = made.line;
    const times = made.level.movers!.map(({ motion }) => (motion.kind === 'rails' ? motion.start! : 0)).sort((a, z) => a - z);
    const apart = times[1]! - times[0]!;
    const [late, soon] = [1 / 20, CART.creep * 0.98];
    for (let t = 0; t < marks.at(-1)!.t - apart; t += late) {
      const [back, front] = [motionAt({ kind: 'rails', marks }, t), motionAt({ kind: 'rails', marks }, t + apart)];
      expect(Math.hypot(front.x - back.x, front.y - back.y)).toBeGreaterThan(CART.length);
    }
    const way = sampleRails(marks);
    for (let i = 2; i < way.length; i++) {
      const pull = (k: 0 | 1) => (way[i]![k] - 2 * way[i - 1]![k] + way[i - 2]![k]) * 400;
      expect(way[i]![0] - way[i - 1]![0]).toBeGreaterThan(soon / 21);
      expect(Math.abs(pull(0)), `at ${way[i]![0]}`).toBeLessThan(6);
      expect(pull(1), `at ${way[i]![0]}`).toBeGreaterThan(-8);
    }
  });

  it.each(Object.entries(ALL_SORTS))('carries %s, hands off, to the far platform', (_build, build) => {
    const run = aboard(build, made);
    const ride = { low: Infinity, high: -Infinity, slid: 0 };
    play(run, () => NO_CONTROLS, 1);
    const mine = run.movers.movers.find((mover) => Math.abs(mover.x - run.car.pose().x) < 4)!;
    const from = run.car.pose().x - mine.x;
    let least = Infinity;
    const { events } = play(run, () => NO_CONTROLS, 40, () => {
      if (mine.x > made.to - CART.length / 2) return true;
      const { x, y } = run.car.pose();
      const over = y - mine.y;
      least = Math.min(least, Math.cos(run.car.pose().angle));
      Object.assign(ride, { low: Math.min(ride.low, over), high: Math.max(ride.high, over), slid: Math.max(ride.slid, Math.abs(x - mine.x - from)) });
      return false;
    });
    expect(events.filter((e) => e.type !== 'twist')).toEqual([]);
    expect(mine.x).toBeGreaterThan(made.to - CART.length / 2);
    expect(ride.low).toBeGreaterThan(0);
    expect(ride.high - ride.low).toBeLessThan(0.9);
    expect(ride.slid).toBeLessThan(CART.length / 2);
    expect(least).toBeGreaterThan(0.9);
  });

  it.each(Object.entries(ALL_SORTS))('lets %s that only ever holds Right get across', (_build, build) => {
    for (const wait of [0, 1.3, 2.9]) {
      const run = start(build, made);
      play(run, () => NO_CONTROLS, wait);
      const { events } = play(run, right, 90);
      const count = (type: string) => events.filter((e) => e.type === type).length;
        expect(run.finished).toBe(true);
      expect(count('hurt') + count('wrecked')).toBe(0);
      expect(count('dropped')).toBeLessThanOrEqual(2);
      expect(run.stuck).toBe(false);
    }
  });

  it('goes round for ever', () => expect(motionAt(cart.motion, 0).x).toBeCloseTo(motionAt(cart.motion, made.line.marks.at(-1)!.t * 7).x));
});

describe('a Boingo under the rails', () => {
  const made = track(SLOW, [[22, 30]]);
  const withBoingo: Track = { ...made, level: { ...made.level, robots: [{ id: 'jumper', kind: 'boingo', x: made.from + 26, y: made.isleY(26) + 0.1 }] } };
  const boingoOf = (run: ExploreRun) => run.robots.robots[0]!;
  const deckUnder = (run: ExploreRun) => {
    const robot = boingoOf(run);
    return run.movers.movers.find((cart) => Math.abs(cart.x - robot.x) < CART.length / 2 && Math.abs(cart.y - robot.y) < 0.1);
  };

  it('jumps on to the cart you ride, and comes along', () => {
    const run = aboard(starterFull, withBoingo);
    const seen = { rode: 0, sunk: 0 };
    play(run, () => NO_CONTROLS, 20, () => {
      const robot = boingoOf(run);
      if (robot.lift === 0 && deckUnder(run)) seen.rode += 1 / 60;
      if (robot.lift === 0 && robot.state !== 'asleep' && robot.y < made.isleY(26) - 1) seen.sunk++;
      return false;
    });
    expect(seen.rode).toBeGreaterThan(3);
    expect(seen.sunk).toBe(0);
  });

  it('leaves the cart alone if there is nobody on it', () => {
    const run = start(starterFull, withBoingo);
    play(run, () => NO_CONTROLS, 20);
    expect(boingoOf(run)).toMatchObject({ state: 'asleep', x: made.from + 26 });
  });

  it('climbs back to where it waited if it ends up at the bottom', () => {
    const run = start(starterFull, withBoingo);
    const robot = boingoOf(run);
    Object.assign(robot, { state: 'awake', x: made.from + 12, y: made.isleY(26) - 8 });
    play(run, () => NO_CONTROLS, 2);
    expect(robot).toMatchObject({ x: robot.homeX, y: robot.homeY });
  });
});
