/** Whether the spiked wheels are worth having in Frozen Peak's fights: sixteen whole levels, so it has a file to itself. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { FROZEN_PEAK } from '../../shared/level/frozenPeak.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { FENCED, brawler } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const withSpikes = (build: Build): Build => ({ parts: { ...build.parts, rearAxle: 'spikes', frontAxle: 'spikes' }, springs: {} });

describe('driving Frozen Peak', () => {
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
});
