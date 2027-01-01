/** Five explosions and the level starts again. */
import { describe, expect, it } from 'vitest';
import { LevelProgress } from '../../client/src/game/levelProgress.ts';
import { wreckWords } from '../../client/src/ui/driveNotices.ts';
import { ExploreRun, LIVES, WRECK_SECONDS } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { QUIET_HILLS, starterFull } from '../support/physicsHarness.ts';

const FATAL = { amount: 1000, from: { x: 0, y: 0 }, shieldBlocks: false };

function drive(lives?: number): ExploreRun {
  const run = new ExploreRun(starterFull, QUIET_HILLS, defaultTuning(), 'me', 1);
  if (lives !== undefined) run.lives = lives;
  return run;
}

/** Waits out a wreck, and says how it ended. */
function waitOut(run: ExploreRun): string[] {
  const seen: string[] = [];
  for (let t = 0; t < WRECK_SECONDS + 0.1; t += run.tuning.step) seen.push(...run.step(NO_CONTROLS, run.tuning.step).map((event) => event.type));
  return seen.filter((type) => type === 'respawned' || type === 'livesGone');
}

describe('lives', () => {
  it('come back at the flag four times; the fifth wreck asks to start again', () => {
    const run = drive(LIVES);
    const ends = Array.from({ length: LIVES }, () => {
      run.hurt(FATAL);
      return waitOut(run);
    });
    expect(ends).toEqual([['respawned'], ['respawned'], ['respawned'], ['respawned'], ['livesGone']]);
    expect(run.lives).toBe(0);
    expect(run.wrecked).toBe(true);
  });

  it('keep asking, in case nobody heard, and never bring the car back', () => {
    const run = drive(1);
    run.hurt(FATAL);
    expect([...waitOut(run), ...waitOut(run)]).toEqual(['livesGone', 'livesGone']);
    expect(run.lives).toBe(0);
  });

  it('are not lost to being hit while wrecked, or to the Stuck button', () => {
    const run = drive(LIVES);
    run.hurt(FATAL);
    run.hurt(FATAL);
    expect(run.lives).toBe(LIVES - 1);
    waitOut(run);
    run.backToCheckpoint();
    expect(run.lives).toBe(LIVES - 1);
  });

  it('have no limit unless the game sets one', () => {
    const run = drive();
    for (let i = 0; i < LIVES + 2; i++) {
      run.hurt(FATAL);
      expect(waitOut(run)).toEqual(['respawned']);
    }
  });

  it('are counted down in words', () => {
    expect([4, 1, 0, Infinity].map((lives) => wreckWords(3, lives))).toEqual([
      '4 lives left. Back in 3…',
      'Last life! Back in 3…',
      'No lives left! Back to the start in 3…',
      'Back in 3…',
    ]);
  });
});

describe('progress through a level', () => {
  it('is kept apart for each player and level, and starts afresh on its own', () => {
    const progress = new LevelProgress();
    progress.change('p1', 'green-hills', { checkpoint: 4 });
    progress.change('p1', 'green-hills', { lives: 2 });
    expect(progress.of('p1', 'green-hills')).toEqual({ checkpoint: 4, lives: 2, bossLeft: 1, health: 100 });
    expect(progress.of('p2', 'green-hills')).toEqual({ checkpoint: 0, lives: LIVES, bossLeft: 1, health: 100 });
    progress.change('p1', 'green-hills', { bossLeft: 0.4, health: 30 });
    progress.change('p1', 'moon-base', { lives: 1 });
    progress.startAfresh('p1', 'green-hills');
    expect(progress.of('p1', 'green-hills')).toEqual({ checkpoint: 0, lives: LIVES, bossLeft: 1, health: 100 });
    expect(progress.of('p1', 'moon-base').lives).toBe(1);
  });
});
