/**
 * The walking robot on every long level and against Clankosaurus (Stages 54
 * and 55). It should be about as hard going as the car: it shrugs off sand and
 * steps, but being slow means being shot at for longer.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { dodger, fight, stander } from '../support/bossPilots.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { TWO_CANNON_FLYER, FENCED, brawler, driver, walker } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

function play(build: Build, level: LevelData, player: (run: ExploreRun) => RunControls, seconds = 400) {
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  const events: ExploreEvent[] = [];
  let stuck = 0;
  for (let t = 0; t < seconds && !run.finished; t += STEP) {
    if (run.stuck) {
      stuck++;
      run.backToCheckpoint();
    }
    events.push(...run.step(player(run), STEP));
  }
  const count = (type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;
  const hurt = events.reduce((sum, e) => sum + (e.type === 'hurt' ? e.amount : 0), 0);
  return { finished: run.finished, wrecks: count('wrecked'), touchedLava: count('lavaTouched'), hurt, stuck };
}

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('the walker on %s', (_id, level) => {
  it('can get everywhere it needs to go: with no robots about it never gets stuck', () => {
    const { finished, stuck, touchedLava } = play(walker, { ...level, robots: [], fights: undefined }, driver);
    expect(finished).toBe(true);
    expect(stuck).toBe(0);
    expect(touchedLava).toBe(0);
  }, 120_000);

  it('gets to the gate by fighting, and is hurt about as much as the car or more', () => {
    const longest = level.fights ? FENCED.seconds : 400;
    const legs = play(walker, level, brawler, longest);
    const car = play(starterFull, level, brawler, longest);
    expect(legs.finished).toBe(true);
    expect(legs.wrecks).toBeLessThanOrEqual(level.fights ? FENCED.wrecks : 10);
    // Sand is where it shines; everywhere else it has it about as hard. Where fences make everyone
    // stop and fight, being slow matters less: over six runs each it took 0.64 (Dino Volcano) to 1.08 of the car's hurt.
    // Since robots chase past flags (Stage 120) both are hurt more in Deep Sea, the car most of all: 0.64 there.
    const atLeast = level.id === 'dusty-dunes' ? 0.5 : level.fights ? 0.6 : 0.9;
    expect(legs.hurt).toBeGreaterThan(car.hurt * atLeast);
  }, 120_000);

  it('never gets to the gate by just walking', () => {
    expect(play(walker, level, driver, 180).finished).toBe(false);
  }, 120_000);
});

describe('the walker against Clankosaurus', () => {
  const arena = (build: Build) => new ExploreRun(build, CLANKOSAURUS_ARENA, defaultTuning(), 'me');

  it.each([['starter', walker, 240], ["two-cannon", switchBody(TWO_CANNON_FLYER, 'walker'), 100]])('a %s walker that ignores the warnings pays for it, but wins', (_name, build, seconds) => {
    const careless = fight(arena(build), stander);
    expect(careless.won).toBe(true);
    expect(careless.wrecks).toBeGreaterThanOrEqual(4);
    expect(careless.wrecks).toBeLessThanOrEqual(24);
    expect(careless.seconds).toBeGreaterThan(seconds);
  });

  it('does better by dodging', () => {
    const careful = fight(arena(walker), dodger);
    expect(careful.won).toBe(true);
    expect(careful.hurt).toBeLessThan(fight(arena(walker), stander).hurt * 0.7);
  });
});
