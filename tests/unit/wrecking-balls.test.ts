/** Skyscraper Site's wrecking balls: a steady beat, a fair knock, the same on both screens, and never a trap. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import type { LevelData, LevelWreckingBall } from '../../shared/level/types.ts';
import { SKYSCRAPER_SITE } from '../../shared/level/skyscraperSite.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { WRECKING_BALL, WreckingBalls, ballGoing, ballReach, ballTouches } from '../../shared/sim/wreckingBalls.ts';
import { motionAt } from '../../shared/sim/movers.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { heli, walker } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const AT = 40;
const PERIOD = 6.4;
/** One of the level's own, hung over x = 40 of a flat road. */
const ball: LevelWreckingBall = { id: 'ball', radius: 1.2, motion: { kind: 'swing', pivot: [AT, 11], length: 9.55, degrees: 52, period: PERIOD, start: 0 } };
const RIGHT: RunControls = { ...NO_CONTROLS, right: true };

const road = (balls?: LevelWreckingBall[]): LevelData => ({
  id: 'skyscraper-site',
  chains: [{ id: 'ground', points: [[-60, 0], [200, 0]] }],
  strokes: [], earth: [], caves: [], rocks: [], chests: [], caches: [], trees: [], walls: [], robots: [],
  checkpoints: [{ id: 'start', x: 0, y: 0 }],
  wreckingBalls: balls,
  gate: null,
  bounds: { left: -60, right: 200, bottom: -40 },
});

function start(x: number, build: Build = bare, balls = [ball]): ExploreRun {
  const run = new ExploreRun(build, road(balls), defaultTuning(), 'me');
  run.car.placeAt({ x, y: 1 });
  return run;
}
function play(run: ExploreRun, controls: RunControls, seconds: number, each: () => void = () => undefined): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...run.step(controls, STEP));
    each();
  }
  return events;
}
const hits = (events: ExploreEvent[]) => events.filter((e) => e.type === 'wreckingBallHit').length;

describe('a wrecking ball', () => {
  it('keeps the same beat for ever, whatever the shared clock says', () => {
    for (const clock of [0, 3.3, 1_798_500_000.25]) {
      const [now, later] = [motionAt(ball.motion, clock), motionAt(ball.motion, clock + PERIOD * 5)];
      expect(later.x).toBeCloseTo(now.x, 3);
      expect(later.y).toBeCloseTo(now.y, 3);
    }
  });

  it('is low enough to hit at the bottom, and high enough to drive under at either end', () => {
    expect(ballTouches(ball, 0, { x: AT, y: 0.6 })).toBe(true);
    for (const time of [PERIOD / 4, (3 * PERIOD) / 4]) {
      const { x } = motionAt(ball.motion, time);
      expect(ballTouches(ball, time, { x, y: 0.6 })).toBe(false);
      expect(ballTouches(ball, time, { x: AT, y: 0.6 })).toBe(false);
    }
  });

  it('never touches anyone waiting outside its stripes', () => {
    for (const side of [-1, 1]) {
      const run = start(AT + side * (ballReach(ball) + 2.6));
      expect(play(run, NO_CONTROLS, PERIOD * 2)).toEqual([]);
    }
  });

  it.each([['bare car', bare], ['full car', starterFull], ['helicopter', heli], ['walking robot', walker]] as const)('knocks a %s the way it is going, for a little health, and tips nobody over', (_name, build) => {
    const run = start(AT, build);
    let tilt = 0;
    const from = run.car.pose().x;
    const events = play(run, NO_CONTROLS, 1.2, () => (tilt = Math.max(tilt, Math.abs(run.car.pose().angle))));
    expect(hits(events)).toBe(1);
    expect(Math.sign(run.car.pose().x - from)).toBe(ballGoing(ball, 0));
    const [hurt] = events.filter((e) => e.type === 'hurt');
    expect(hurt).toBeDefined();
    expect(100 - run.health.value).toBeGreaterThan(5);
    expect(100 - run.health.value).toBeLessThanOrEqual(WRECKING_BALL.damage);
    expect(tilt).toBeLessThan(1);
  });

  it('leaves you alone for a moment afterwards, so it takes many swings to wreck anyone', () => {
    const run = start(AT);
    let last = -Infinity;
    let [t, closest] = [0, Infinity];
    for (; t < 20 && !run.wrecked; t += STEP) {
      run.car.placeAt({ x: AT, y: 1 });
      if (hits(run.step(NO_CONTROLS, STEP)) === 0) continue;
      closest = Math.min(closest, t - last);
      last = t;
    }
    expect(closest).toBeGreaterThanOrEqual(WRECKING_BALL.rest - 0.02);
    expect(t).toBeGreaterThan(5);
  });

  it('can be passed from a standstill just outside its stripes by going when it has just gone by', () => {
    for (const build of [bare, starterFull, walker]) {
      const from = AT - ballReach(ball) - 2.6;
      let passed = false;
      for (let wait = 0; wait < PERIOD && !passed; wait += 0.2) {
        const run = start(from, build);
        play(run, NO_CONTROLS, wait);
        const events = play(run, RIGHT, 5);
        passed = hits(events) === 0 && run.car.pose().x > AT + ballReach(ball) + 2;
      }
      expect(passed).toBe(true);
    }
  });

  it('hits nobody who is already wrecked', () => {
    const prey = { alive: () => false, x: AT, y: 0.6 } as unknown as Parameters<WreckingBalls['step']>[2];
    expect(new WreckingBalls([ball]).step(STEP, 0, prey)).toEqual([]);
  });

  it('is in the same place on both screens, and nowhere in a level without one', () => {
    const [one, two] = [start(0), start(0)];
    for (const run of [one, two]) run.keepTime(1_798_500_000);
    play(two, RIGHT, 3);
    play(one, NO_CONTROLS, 3);
    expect(motionAt(ball.motion, one.movers.time)).toEqual(motionAt(ball.motion, two.movers.time));
    expect(play(start(AT, bare, []), NO_CONTROLS, 5)).toEqual([]);
    expect(new ExploreRun(bare, road(undefined), defaultTuning(), 'me').wreckingBalls.balls).toEqual([]);
  });
});

it('every ball in Skyscraper Site is this size or slower, and none hits the floor or the one above', () => {
  for (const { motion, radius } of SKYSCRAPER_SITE.wreckingBalls!) {
    expect(motion.period).toBeGreaterThanOrEqual(5.8);
    const lowest = motion.pivot[1] - motion.length - radius;
    expect(lowest - Math.floor(lowest / 12) * 12).toBeGreaterThan(0.1);
  }
});
