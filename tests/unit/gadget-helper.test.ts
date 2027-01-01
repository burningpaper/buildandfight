/** The Helper bot (sim/gadgets/helper.ts): flies beside you, and zaps what comes close. */
import { describe, expect, it } from 'vitest';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { levelData } from '../../shared/level/registry.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { fit } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { HELPER } from '../../shared/sim/gadgets/helper.ts';
import { isGadgetsShown } from '../../shared/sim/gadgets/index.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { rusher } from '../support/pilots.ts';
import { play, playLevel } from '../support/play.ts';

const helped = fit(bare, 'helper', 'rearDeck');
const level = (...robots: [kind: 'zipbug' | 'blockhead', x: number][]): LevelData => {
  const b = new LevelBuilder('green-hills', -20, 0, 'grass').road([[120, 0]]).flag('start', 0);
  for (const [kind, x] of robots) b.robot(kind, x);
  return b.endWall(12).build();
};
const start = (data: LevelData, build = helped) => new ExploreRun(build, data, defaultTuning(), 'me');
const still = () => NO_CONTROLS;
const zaps = (events: ExploreEvent[]) => events.filter((e) => e.type === 'gadget' && e.what === 'zap').length;
const shown = (run: ExploreRun) => run.gadgetsShown().helper!;

describe('the helper bot', () => {
  it('flies beside its vehicle, bobbing, and never falls far behind', () => {
    const run = start(level());
    play(run, still, 2);
    const heights: number[] = [];
    play(run, still, 4, () => {
      heights.push(shown(run)[1]!);
      return false;
    });
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(HELPER.bob);
    play(run, () => ({ ...NO_CONTROLS, right: true }), 4, () => {
      const [x, y] = shown(run);
      expect(Math.hypot(x! + HELPER.behind, y! - HELPER.above)).toBeLessThan(HELPER.furthest + 0.5);
      return false;
    });
    run.backToCheckpoint();
    play(run, still, 1 / 30);
    expect(shown(run)[0]).toBeCloseTo(-HELPER.behind, 0);
  });

  it('zaps the nearest robot in reach, a little at a time, and leaves the far ones asleep', () => {
    const run = start(level(['blockhead', 8], ['blockhead', 60]));
    const { events } = play(run, still, HELPER.every * 3 + 0.1);
    const [near, far] = run.robots.robots;
    expect(zaps(events)).toBe(3);
    expect(near!.health).toBeLessThan(near!.maxHealth);
    expect(near!.health).toBeGreaterThanOrEqual(near!.maxHealth - 2 * 3 * HELPER.damage);
    expect(far!.state).toBe('asleep');
    expect(far!.health).toBe(far!.maxHealth);
  });

  it('shows each zap for a moment, in numbers fit to send to friends', () => {
    const run = start(level(['blockhead', 8]));
    play(run, still, 3, () => shown(run)[2]! > 0);
    expect(shown(run)[3]).toBeGreaterThan(3);
    expect(isGadgetsShown(run.gadgetsShown())).toBe(true);
    play(run, still, HELPER.zapSeen + 0.05);
    expect(shown(run)[2]).toBe(0);
  });

  it('tells the device that runs the robots, when that is not this one', () => {
    const run = start(level(['blockhead', 8]));
    run.robots.follow([]);
    play(run, still, HELPER.every + 0.1);
    expect(run.robots.claims).toMatchObject([{ id: 'blockhead-1', damage: HELPER.damage }]);
  });

  it('does a good deal less than a cannon', () => {
    const left = (build: typeof bare) => {
      const run = start(level(['blockhead', 9]), build);
      play(run, () => ({ ...NO_CONTROLS, fire: true }), 8);
      const [robot] = run.robots.robots;
      return robot!.maxHealth - robot!.health;
    };
    expect(left(helped)).toBeGreaterThan(0);
    expect(left(helped)).toBeLessThan(left(starterFull));
  });
});

it.each(['green-hills', 'robot-factory'] as const)("helps, but nobody rushes through %s with it", (id) => {
  const build = fit(starterFull, 'helper', 'bonnet');
  expect(playLevel(build, levelData(id), rusher, 180).run.finished).toBe(false);
}, 120_000);
