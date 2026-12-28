/**
 * Touching chests while driving (spec §7, chest rules 2 and 5), with real
 * Planck cars. Who gets what is the server's job (rules-chests and
 * server-profiles tests); this is about *when a car touches a chest*.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { GREEN_HILLS, HILLS, flagIndex } from '../../shared/level/greenHills.ts';
import { QUIET_HILLS } from '../support/physicsHarness.ts';
import { ExploreRun, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS, type Controls } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';

const drillAndSpring: Build = { parts: { ...starterFull.parts, nose: 'drill' }, springs: { rearAxle: true, frontAxle: true } };
const drillNoSpring: Build = { parts: { ...starterFull.parts, nose: 'drill' }, springs: {} };

/** The flag in the meadow before the cave. */
const CAVE_FLAG = flagIndex(GREEN_HILLS, 'before-the-cave');

function run(build: Build, startCheckpoint = 0, opened: string[] = []): ExploreRun {
  return new ExploreRun(build, QUIET_HILLS, defaultTuning(), 'me', startCheckpoint, opened);
}

/** Holds right, boosts on every ramp, and hops just before the cave step. */
function drive(explore: ExploreRun, seconds: number, extra: (x: number, y: number) => Partial<Controls> = () => ({})): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  const dt = explore.tuning.step;
  let hopped = false;
  for (let t = 0; t < seconds; t += dt) {
    const { x, y } = explore.car.pose();
    const boost = HILLS.gaps.some((gap) => x > gap.rampStart + 1 && x < gap.lip);
    const hop = !hopped && y < HILLS.caveCeiling && x > HILLS.x.shelf[0] - 4;
    if (hop) hopped = true;
    events.push(...explore.step({ ...NO_CONTROLS, right: true, boost, hop, ...extra(x, y) }, dt));
  }
  return events;
}

const touched = (events: ExploreEvent[]): string[] =>
  events.flatMap((event) => (event.type === 'chestTouched' ? [event.id] : []));

describe('touching chests', () => {
  it('opens the hilltop chest and the over-the-gap chest on the main road', () => {
    expect(touched(drive(run(starterFull), 50))).toEqual(['hilltop', 'over-the-gap']);
  });

  it('touches each chest once only, even driving back over it', () => {
    const explore = run(starterFull);
    const first = touched(drive(explore, 10));
    const back = touched(drive(explore, 3, () => ({ right: false, left: true })));
    const again = touched(drive(explore, 4));
    expect(first).toEqual(['hilltop']);
    expect([...back, ...again]).toEqual([]);
    expect(explore.isChestOpen('hilltop')).toBe(true);
  });

  it('leaves chests this player has already opened alone (rule 5)', () => {
    expect(touched(drive(run(starterFull, 0, ['hilltop', 'over-the-gap']), 50))).toEqual([]);
  });

  it('misses the over-the-gap chest from the lower road below it', () => {
    const noBooster: Build = { parts: { middle: 'cabin', rearDeck: 'engine', rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} };
    expect(touched(drive(run(noBooster), 60))).toEqual(['hilltop']);
  });

  it('reaches the cave chest by hopping up the step', () => {
    const explore = run(drillAndSpring, CAVE_FLAG, ['hilltop', 'over-the-gap']);
    expect(touched(drive(explore, 14))).toEqual(['cave-step']);
  });

  it('cannot get the cave chest from the floor below without a hop', () => {
    expect(touched(drive(run(drillNoSpring, CAVE_FLAG, ['over-the-gap']), 16))).toEqual([]);
  });

  it('the main road over the cave never touches the cave chest', () => {
    expect(touched(drive(run(starterFull, CAVE_FLAG, ['over-the-gap']), 20))).toEqual([]);
  });
});
