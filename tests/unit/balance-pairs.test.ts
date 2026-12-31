/**
 * What you bring matters (Stage 139). Most levels mix all four groups of
 * robot, so most pairs get by there. These two are half armoured, and there
 * the right pair has to be clearly better. The wrong one still gets through.
 */
import { describe, expect, it } from 'vitest';
import type { LevelId } from '../../shared/level/levels.ts';
import { levelData } from '../../shared/level/registry.ts';
import type { GunId } from '../../shared/parts.ts';
import { FENCED, P1_SAW_CAR, fighter } from '../support/pilots.ts';
import { STEP, playLevel } from '../support/play.ts';

/**
 * One play-through swings about, so each pair sets off four times, this many
 * seconds in. Setting off 0.9 seconds in, the test driver falls into step with
 * a platform on Skyscraper Site and misses it for ever, so that isn't one.
 */
const STARTS = [0, 1.7, 2.6, 3.5];

function average(roof: GunId, deck: GunId, levelId: LevelId) {
  const build = { ...P1_SAW_CAR, parts: { ...P1_SAW_CAR.parts, cabinRoof: roof, rearDeck: deck } };
  let steps = 0;
  let wrecks = 0;
  for (const wait of STARTS) {
    const game = playLevel(build, levelData(levelId), (run) => (steps++, fighter(run)), FENCED.seconds, wait);
    expect(game.run.finished).toBe(true);
    wrecks += game.wrecks;
  }
  return { seconds: (steps * STEP) / STARTS.length, wrecks: wrecks / STARTS.length };
}

describe.each(['deep-sea', 'skyscraper-site'] as const)('%s, which is full of armoured robots', (levelId) => {
  it('goes better with pies and plungers than with lasers and bananas', () => {
    const right = average('pie', 'plunger', levelId);
    const wrong = average('laser', 'banana', levelId);
    expect(right.seconds).toBeLessThan(wrong.seconds * 0.9);
    expect(right.wrecks).toBeLessThan(wrong.wrecks);
  }, 240_000);
});
