/**
 * Which way Boost pushes. Everywhere but a tower it is always forwards, to
 * the right. Up a tower half the floors go left, so there it follows the
 * steering, and a child who never stops pressing it can still get up.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LEVEL_DATA } from '../../shared/level/registry.ts';
import { SKYSCRAPER_SITE } from '../../shared/level/skyscraperSite.ts';
import { storeyAt } from '../../shared/level/tower.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { parseClient } from '../../shared/protocol.ts';
import { ExploreRun, type RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, driver, heli, rusher, walker } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const tower = SKYSCRAPER_SITE.tower!;
const QUIET: LevelData = { ...SKYSCRAPER_SITE, robots: [], fights: undefined, wreckingBalls: undefined };
const LEFT: RunControls = { ...NO_CONTROLS, left: true };
const RIGHT: RunControls = { ...NO_CONTROLS, right: true };
const BODIES = [['car', starterFull], ['helicopter', heli], ['walking robot', walker]] as const;

/** In the middle of the first leftward floor, on a long clear stretch. */
function onFloor2(build: Build): ExploreRun {
  const run = new ExploreRun(build, QUIET, defaultTuning(), 'me');
  run.car.placeAt({ x: 62, y: 13 });
  hold(run, NO_CONTROLS, 0.8);
  return run;
}
function hold(run: ExploreRun, controls: RunControls, seconds: number): void {
  for (let t = 0; t < seconds; t += STEP) run.step(controls, STEP);
}
const boosted = (run: ExploreRun, controls: RunControls) => {
  // Off its skids, a helicopter isn't held back by the floor.
  hold(run, { ...controls, boost: true, lift: run.car.rotor !== null }, 0.3);
  return run.car.pose();
};

describe('up a tower', () => {
  it.each(BODIES)('a %s is pushed the way it steers, and says so to the other player', (_name, build) => {
    const left = boosted(onFloor2(build), LEFT);
    expect(left).toMatchObject({ boosting: true, boostingLeft: true });
    expect(left.vx).toBeLessThan(-2);
    const right = boosted(onFloor2(build), RIGHT);
    expect(right.vx).toBeGreaterThan(2);
    expect(right.boostingLeft).toBeUndefined();
  });

  it.each(BODIES)('a %s with nothing held goes the way it last steered', (_name, build) => {
    const run = onFloor2(build);
    expect(boosted(run, NO_CONTROLS).vx).toBeGreaterThan(1);
    const turned = onFloor2(build);
    hold(turned, LEFT, 0.1);
    hold(turned, NO_CONTROLS, 0.5);
    expect(boosted(turned, NO_CONTROLS).vx).toBeLessThan(-1);
  });

  it('holding the other way during a boost is a brake, so there is always a way out', () => {
    const run = onFloor2(starterFull);
    const going = boosted(run, LEFT).vx;
    hold(run, { ...RIGHT, boost: true }, 0.3);
    expect(run.car.pose().vx).toBeGreaterThan(going + 2);
    expect(run.car.pose().boostingLeft).toBeUndefined();
  });

  it('coming back at a flag, it pushes right again', () => {
    const run = onFloor2(starterFull);
    hold(run, LEFT, 0.2);
    run.backToCheckpoint();
    expect(boosted(run, NO_CONTROLS).vx).toBeGreaterThan(1);
  });

  it('turning the car back over does not turn the booster round', () => {
    const run = onFloor2(starterFull);
    hold(run, LEFT, 0.2);
    run.car.flipUpright();
    expect(boosted(run, NO_CONTROLS).vx).toBeLessThan(-1);
  });

  it('nonsense about it from another device is turned away', () => {
    const state = { ...onFloor2(starterFull).car.pose(), ...onFloor2(starterFull).asSeen(), place: 'level', level: 'skyscraper-site', firing: false, health: 100, aims: [], shots: [], sentAt: 1 };
    const said = (extra: object) => parseClient(JSON.stringify({ t: 'move', state: { ...state, ...extra } }));
    expect(said({})).not.toBeNull();
    expect(said({ boostingLeft: true })).toMatchObject({ state: { boostingLeft: true } });
    expect(said({ boostingLeft: 'yes' })).toBeNull();
  });
});

describe('in every other level', () => {
  const others = [...LEVEL_DATA.values()].filter((level) => !level.tower);

  it('there are plenty, and Skyscraper Site is the only tower', () => {
    expect(others.length).toBeGreaterThan(8);
    expect(others.length).toBe(LEVEL_DATA.size - 1);
  });

  it.each(others.map((level) => [level.id, level] as const))('%s: Boost pushes right whatever is held', (_id, level) => {
    for (const [, build] of BODIES) {
      const speedAfter = (boost: boolean): number => {
        const run = new ExploreRun(build, { ...level, robots: [], fights: undefined, boss: undefined }, defaultTuning(), 'me');
        hold(run, NO_CONTROLS, 0.8);
        hold(run, LEFT, 0.15);
        for (let t = 0; t < 0.3; t += STEP) {
          run.step({ ...LEFT, boost, lift: run.car.rotor !== null }, STEP);
          expect('boostingLeft' in run.car.pose()).toBe(false);
        }
        return run.car.pose().vx;
      };
      expect(speedAfter(true)).toBeGreaterThan(speedAfter(false) + 1);
    }
  });
});

describe('a child who never stops pressing Boost', () => {
  const mashing = (player: (run: ExploreRun) => RunControls, from: number) => {
    let t = from;
    return (run: ExploreRun): RunControls => ({ ...player(run), boost: Math.floor((t += STEP) * 4) % 2 === 0 });
  };

  it.each([['starter car', starterFull], ["Player 1's car", P1_SAW_CAR], ['walking robot', walker]] as const)('gets a %s past the girders of floor 2 and the crane of floor 4, thrown off a few times at most', (_name, build) => {
    for (const clock of [0, 1.1, 2.3, 1_798_500_000.4]) {
      for (const [floor, flag] of [[1, 'first-floor'], [3, 'third-floor']] as const) {
        const run = new ExploreRun(build, { ...SKYSCRAPER_SITE, robots: [], fights: undefined }, defaultTuning(), 'me', SKYSCRAPER_SITE.checkpoints.findIndex((c) => c.id === flag));
        run.keepTime(clock);
        const play = mashing(driver, clock % 1);
        let [t, falls] = [0, 0];
        let was: number = floor;
        for (; t < 150 && storeyAt(tower, run.car.pose().y) <= floor; t += STEP) {
          const events = run.step(play(run), STEP);
          const now = storeyAt(tower, run.car.pose().y);
          if (now < was || events.some((e) => e.type === 'dropped')) falls++;
          was = now;
        }
        expect(storeyAt(tower, run.car.pose().y), `clock ${clock}, floor ${floor + 1}`).toBe(floor + 1);
        expect(falls, `clock ${clock}, floor ${floor + 1}`).toBeLessThanOrEqual(6);
      }
    }
  }, 60_000);

  it('still never gets past a shut fence, with its robots after it', () => {
    for (const build of [starterFull, P1_SAW_CAR, walker]) {
      const run = new ExploreRun(build, SKYSCRAPER_SITE, defaultTuning(), 'me');
      const play = mashing(rusher, 0);
      for (let t = 0; t < 240 && !run.finished; t += STEP) {
        run.step(play(run), STEP);
        const { y } = run.car.pose();
        for (const fence of run.fences.fences) if (!fence.open) expect(y, fence.fight.id).toBeLessThan(fence.fight.y + SKYSCRAPER_SITE.tower!.storey + 0.5);
      }
    }
  }, 60_000);
});
