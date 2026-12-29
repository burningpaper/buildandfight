/**
 * Frozen Peak (LEVELS.md, level 4), checked without a screen: the snow and
 * ice, the long slide, the spiked-wheel chest behind the pines, and the
 * whole road being drivable on plain tyres, if slowly.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { FROZEN_PEAK, PEAK } from '../../shared/level/frozenPeak.ts';
import { levelInfo } from '../../shared/level/levels.ts';
import { isBuilt } from '../../shared/level/registry.ts';
import { ICE_CLIMB_LIMIT } from '../../shared/level/sections/snow.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, type RunControls } from '../../shared/sim/exploreRun.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { FENCED, brawler } from '../support/pilots.ts';

const STEP = 1 / 60;
const QUIET: LevelData = { ...FROZEN_PEAK, robots: [], fights: undefined };
const withSpikes = (build: Build): Build => ({ parts: { ...build.parts, rearAxle: 'spikes', frontAxle: 'spikes' }, springs: {} });
const boosting = (run: ExploreRun) => PEAK.gaps.some((gap) => run.car.pose().x > gap.rampStart + 1 && run.car.pose().x < gap.lip);
const holdRight = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, right: true, fire: true, boost: boosting(run) });

/** Seconds to the gate holding right, or Infinity if it never gets there. */
function secondsToGate(level: LevelData, build: Build, limit = 300): number {
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  for (let t = 0; t < limit; t += STEP) {
    if (run.stuck) run.backToCheckpoint();
    run.step(holdRight(run), STEP);
    if (run.finished) return t;
  }
  return Infinity;
}

const degrees = (ax: number, ay: number, bx: number, by: number) => (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;

describe('the shape of Frozen Peak', () => {
  it('is on the map as level 4, and built', () => {
    expect(levelInfo('frozen-peak').number).toBe(4);
    expect(isBuilt('frozen-peak')).toBe(true);
  });

  it('is snow and ice: snow everywhere the road climbs steeply, ice on the flats', () => {
    const surfaces = FROZEN_PEAK.chains.filter((c) => !c.loop).map((c) => c.surface);
    expect(surfaces).toContain('snow');
    expect(surfaces.filter((s) => s === 'ice').length).toBeGreaterThanOrEqual(8);
  });

  it(`never makes a car climb ice steeper than ${ICE_CLIMB_LIMIT}°`, () => {
    for (const chain of FROZEN_PEAK.chains.filter((c) => c.surface === 'ice')) {
      for (let i = 1; i < chain.points.length; i++) {
        const [ax, ay] = chain.points[i - 1]!;
        const [bx, by] = chain.points[i]!;
        expect(degrees(ax, ay, bx, by), `${chain.id} at ${ax.toFixed(1)}`).toBeLessThanOrEqual(ICE_CLIMB_LIMIT + 0.01);
      }
    }
  });

  it('has a long icy slide down from the peak', () => {
    expect(PEAK.slide.end - PEAK.slide.start).toBeGreaterThanOrEqual(200);
    expect(PEAK.peak).toBeGreaterThanOrEqual(20);
    expect(PEAK.slide.steepest).toBeLessThanOrEqual(15);
  });

  it('hides spiked wheels in the chest behind the pines at the bottom of the slide', () => {
    expect(FROZEN_PEAK.chests).toEqual([expect.objectContaining({ id: 'behind-the-pines', part: 'spikes' })]);
    const chest = FROZEN_PEAK.chests[0]!;
    expect(chest.x).toBeGreaterThan(PEAK.slide.end);
    expect(chest.x - PEAK.slide.end).toBeLessThan(60);
    const pinesBefore = (FROZEN_PEAK.scenery ?? []).filter((s) => s.kind === 'pine' && s.x > PEAK.slide.end && s.x < chest.x);
    expect(pinesBefore.length).toBeGreaterThanOrEqual(3);
  });
});

describe('driving Frozen Peak', () => {
  it('a bare car with no engine drives the whole road on plain tyres', () => {
    expect(secondsToGate(QUIET, bare)).toBeLessThan(300);
  });

  // At full speed ice doesn't slow a car down; it bites when you set off,
  // which on a real run means in and after every fight. How long a whole run
  // takes is now mostly about the fights, so this looks at setting off itself.
  it('on every icy fight ground, spiked wheels set off quicker', () => {
    const secondsToSetOff = (build: Build, from: number) => {
      const run = new ExploreRun(build, QUIET, defaultTuning(), 'me');
      run.car.placeAt({ x: from, y: groundBelow(run.world, from, 60, 100)! + 1.2 });
      for (let i = 0; i < 60; i++) run.step(NO_CONTROLS, STEP);
      let t = 0;
      for (; t < 20 && run.car.pose().x < from + 15; t += STEP) run.step(holdRight(run), STEP);
      return t;
    };
    const onIce = FROZEN_PEAK.fights!.filter(({ id }) => id !== 'shoulder-fence');
    expect(onIce).toHaveLength(7);
    for (const { id, x } of onIce) {
      expect(secondsToSetOff(withSpikes(starterFull), x - 20), id).toBeLessThan(secondsToSetOff(starterFull, x - 20) * 0.95);
    }
  });

  // One fight can go either way, so this is the sum of several runs.
  it('at the fences, spiked wheels mean fewer wrecks', () => {
    const wrecksIn = (build: Build, waitSteps: number) => {
      const run = new ExploreRun(build, FROZEN_PEAK, defaultTuning(), 'me');
      let wrecks = 0;
      for (let i = 0; i < waitSteps; i++) run.step(NO_CONTROLS, STEP);
      for (let t = 0; t < FENCED.seconds && !run.finished; t += STEP) {
        if (run.stuck) run.backToCheckpoint();
        for (const e of run.step(brawler(run), STEP)) if (e.type === 'wrecked') wrecks++;
      }
      expect(run.finished).toBe(true);
      return wrecks;
    };
    const allWrecks = (build: Build) => [0, 11, 22, 33, 44, 55, 66, 77].reduce((sum, wait) => sum + wrecksIn(build, wait), 0);
    expect(allWrecks(withSpikes(starterFull))).toBeLessThan(allWrecks(starterFull));
  }, 240_000);

  it('the starter build on plain tyres drives the whole road', () => {
    expect(secondsToGate(QUIET, starterFull)).toBeLessThan(300);
  });

  it('opens the spiked-wheel chest on the way past', () => {
    const run = new ExploreRun(starterFull, QUIET, defaultTuning(), 'me');
    for (let t = 0; t < 300 && !run.finished; t += STEP) run.step(holdRight(run), STEP);
    expect(run.isChestOpen('behind-the-pines')).toBe(true);
  });
});
