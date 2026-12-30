/**
 * The built weapons against whole levels (Milestone 24): nobody wins one by
 * driving with Fire held, and somebody who stops to fight still does.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import type { WeaponId } from '../../shared/pieces.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { dodger, fight } from '../support/bossPilots.ts';
import { FENCED, LOW_M, P1_SAW_CAR, P2_SAW_FLYER, TWO_CANNON_CAR, fighter, flyingFighter, pilot, rusher } from '../support/pilots.ts';
import { playLevel, type Player } from '../support/play.ts';

/** The same vehicle with this weapon wherever it had a cannon. */
function fullSet(build: Build, weapon: WeaponId): Build {
  const parts = Object.fromEntries(Object.entries(build.parts).map(([mount, part]) => [mount, part === 'cannon' ? weapon : part]));
  return { ...build, parts } as Build;
}
const lowRusher: Player = (run) => ({ ...pilot(LOW_M, true)(run), boost: true });
/**
 * A helicopter with nothing but launchers is the worst fit there is: robots
 * get in under the 4 m its rockets need, and this pilot never dodges them.
 * In Deep Sea it was wrecked 15 to 19 times, where two cannons take 4.
 */
const LAUNCHERS_ONLY_FLYING = 20;
const WEAPONS = ['laser', 'launcher'] as const;

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('%s', (_id, level) => {
  it.each(WEAPONS)("isn't won by driving with two %ss held on", (weapon) => {
    const car = fullSet(P1_SAW_CAR, weapon);
    for (const [build, player] of [[car, rusher], [switchBody(car, 'walker'), rusher], [fullSet(P2_SAW_FLYER, weapon), lowRusher]] as const) {
      expect(playLevel(build, level, player, level.id === 'deep-sea' ? 120 : 180).run.finished).toBe(false);
    }
  }, 120_000);

  it.each(WEAPONS)('is won by stopping to fight with two %ss', (weapon) => {
    for (const [build, player] of [[P1_SAW_CAR, fighter], [P2_SAW_FLYER, flyingFighter]] as const) {
      const { run, wrecks } = playLevel(fullSet(build, weapon), level, player, FENCED.seconds);
      expect(run.finished).toBe(true);
      expect(wrecks).toBeLessThanOrEqual(weapon === 'launcher' && build === P2_SAW_FLYER ? LAUNCHERS_ONLY_FLYING : FENCED.wrecks);
    }
  }, 120_000);
});

it.each(WEAPONS)('Clankosaurus can be beaten with two %ss, and is still a fight', (weapon) => {
  const run = new ExploreRun(fullSet(TWO_CANNON_CAR, weapon), CLANKOSAURUS_ARENA, defaultTuning(), 'me');
  const { won, seconds } = fight(run, dodger, 600);
  expect(won).toBe(true);
  expect(seconds).toBeGreaterThan(90);
}, 100_000);
