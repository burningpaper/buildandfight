/**
 * The turbo booster (Funfair Frenzy's prize) is the strongest push in the
 * game, and every level was laid out before it. So: held down all the way, it
 * still can't get anybody over a shut fence, or out of a level.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { alongTheWay } from '../../shared/level/tower.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { rusher } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const TWIN: Build = { ...starterFull, parts: { ...starterFull.parts, back: 'twin' } };
/** All the spring there is, to jump with as well. */
const BOUNCY: Build = { ...TWIN, parts: { ...TWIN.parts, rearAxle: 'ball', frontAxle: 'ball' }, springs: { rearAxle: true, frontAxle: true } };
/** From the flag to the fence and a good long push at it. */
const SECONDS = 15;

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('the turbo booster on %s', (_id, level) => {
  it.each([['a car', TWIN], ['a bouncy car', BOUNCY], ['a helicopter', switchBody(TWIN, 'helicopter')]])('takes %s past no fence, and not out of the level', (_name, build) => {
    for (const fight of level.fights ?? []) {
      // From the flag before each fence in turn, with the earlier ones open. In a tower, the way on isn't always to the right.
      const along = (at: { x: number; y: number }) => alongTheWay(level.tower, at);
      const flag = level.checkpoints.filter((each) => along(each) < along(fight)).length - 1;
      const run = new ExploreRun(build, { ...level, fights: [fight] }, defaultTuning(), 'me', flag);
      for (let t = 0; t < SECONDS; t += STEP) {
        run.step({ ...rusher(run), hop: Math.floor(t * 2) % 2 === 0 }, STEP);
        const { x, y } = run.car.pose();
        if (run.fences.fences.some((fence) => !fence.open)) expect(along({ x, y }), fight.id).toBeLessThan(along(fight) + 0.5);
        expect(x).toBeLessThan(level.bounds.right);
        expect(x).toBeGreaterThan(level.bounds.left);
      }
    }
  });
});
