/**
 * Monster wheels against whole levels (Stage 113): every one can be finished
 * on them, and none can be won by holding everything down.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import type { PartId } from '../../shared/parts.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { FENCED, P1_SAW_CAR, TWO_CANNON_CAR, brawler, rusher } from '../support/pilots.ts';
import { playLevel } from '../support/play.ts';

const onAxles = (build: Build, rearAxle: PartId, frontAxle: PartId): Build => ({ ...build, parts: { ...build.parts, rearAxle, frontAxle } });
const CARS: [string, Build][] = [
  ['the starter car', starterFull],
  ["Player 1's saw car", P1_SAW_CAR],
  ["Player 1's two cannons", TWO_CANNON_CAR],
].map(([name, build]) => [name as string, onAxles(build as Build, 'monster', 'monster')]);

/**
 * One play-through swings by a few wrecks for no reason that matters. The
 * starter car on these wheels averages 13 in Green Hills, its worst level, and
 * a single go at it lands anywhere from 7 to 17.
 */
const MOST_WRECKS = FENCED.wrecks + 3;

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('%s on monster wheels', (_id, level) => {
  it.each(CARS)("isn't won on speed by %s", (_name, build) => {
    expect(playLevel(build, level, rusher, level.id === 'deep-sea' ? 120 : 180).run.finished).toBe(false);
  }, 120_000);

  it.each(CARS)('is won by fighting in %s', (_name, build) => {
    const { run, wrecks } = playLevel(build, level, brawler, FENCED.seconds);
    expect(run.finished).toBe(true);
    expect(wrecks).toBeLessThanOrEqual(MOST_WRECKS);
  }, 120_000);

  // Tilted, with one big wheel, a test pilot that never dodges is wrecked now and then more: it only has to get there.
  // It also never changes its timing, so it can miss the same train for ever. A person wouldn't, so it gets three starts.
  it.each([['front', 'wheel', 'monster'], ['back', 'monster', 'wheel']] as const)('can be finished with one at the %s and a plain wheel', (_where, rear, front) => {
    expect([0, 0.2, 0.4].some((wait) => playLevel(onAxles(starterFull, rear, front), level, brawler, FENCED.seconds, wait).run.finished)).toBe(true);
  }, 120_000);
});
