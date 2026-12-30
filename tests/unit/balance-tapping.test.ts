/**
 * Tapping Fire flat out while driving flat out (Stage 108). A level or two can
 * be rushed that way in three minutes, as Deep Sea already could by holding
 * Fire. More than that and nobody would stop to fight.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import type { GunId } from '../../shared/parts.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { dodger, fight } from '../support/bossPilots.ts';
import { P1_SAW_CAR, TWO_CANNON_CAR, rusher } from '../support/pilots.ts';
import { playLevel, type Player } from '../support/play.ts';

/** Seven taps a second. */
function tapping(player: Player): Player {
  let step = 0;
  return (run) => ({ ...player(run), fire: step % 9 < 4, fireTapped: step++ % 9 === 0 });
}
const armedWith = (build: Build, gun: GunId): Build => ({
  ...build,
  parts: Object.fromEntries(Object.entries(build.parts).map(([mount, part]) => [mount, part === 'cannon' ? gun : part])),
});

describe.each(['cannon', 'laser', 'launcher'] as const)('two %ss, tapped', (gun) => {
  it('rush no more than two levels', () => {
    const rushed = LONG_LEVELS.filter((level) => playLevel(armedWith(P1_SAW_CAR, gun), level, tapping(rusher), 180).run.finished);
    expect(rushed.length, rushed.map((level) => level.id).join()).toBeLessThanOrEqual(2);
  }, 240_000);

  it('beat Clankosaurus, after a fight', () => {
    const { won, seconds } = fight(new ExploreRun(armedWith(TWO_CANNON_CAR, gun), CLANKOSAURUS_ARENA, defaultTuning(), 'me'), tapping(dodger), 600);
    expect(won).toBe(true);
    expect(seconds).toBeGreaterThan(90);
  }, 100_000);
});
