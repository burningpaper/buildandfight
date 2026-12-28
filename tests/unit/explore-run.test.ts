/**
 * The rules of one drive through Green Hills: checkpoints, the drill on the
 * cracked rocks, wrecking and coming back, and the "stuck" safety net.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { GREEN_HILLS, HILLS } from '../../shared/level/greenHills.ts';
import { QUIET_HILLS } from '../support/physicsHarness.ts';
import { ExploreRun, STUCK_SECONDS, WRECK_SECONDS, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS, type Controls } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';

const drillNoSpring: Build = { parts: { ...starterFull.parts, nose: 'drill' }, springs: {} };
const noBooster: Build = {
  parts: { middle: 'cabin', rearDeck: 'engine', rearAxle: 'wheel', frontAxle: 'wheel' },
  springs: {},
};

function run(build: Build, startCheckpoint = 0): ExploreRun {
  return new ExploreRun(build, QUIET_HILLS, defaultTuning(), 'me', startCheckpoint);
}

/** Holds right (boosting on the ramp) for `seconds`; returns every event. */
function driveRight(explore: ExploreRun, seconds: number, steer?: (x: number) => Partial<Controls>): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  const dt = explore.tuning.step;
  for (let t = 0; t < seconds; t += dt) {
    const { x } = explore.car.pose();
    const boost = x > HILLS.x.rampStart + 1 && x < HILLS.x.lip;
    events.push(...explore.step({ ...NO_CONTROLS, right: true, boost, ...steer?.(x) }, dt));
  }
  return events;
}

function wait(explore: ExploreRun, seconds: number, controls: Controls = NO_CONTROLS): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds; t += explore.tuning.step) events.push(...explore.step(controls, explore.tuning.step));
  return events;
}

const checkpointsIn = (events: ExploreEvent[]): number[] =>
  events.flatMap((event) => (event.type === 'checkpoint' ? [event.index] : []));

describe('checkpoints', () => {
  it('are passed in order on the main road', () => {
    const explore = run(starterFull);
    expect(checkpointsIn(driveRight(explore, 40))).toEqual([1, 2, 3]);
    expect(explore.lastCheckpoint).toBe(3);
  });

  it('skips the over-the-gap checkpoint for a car on the lower road', () => {
    const explore = run(noBooster);
    expect(checkpointsIn(driveRight(explore, 60))).toEqual([1, 3]);
  });

  it('starts at the checkpoint asked for', () => {
    const explore = run(starterFull, 2);
    expect(explore.car.pose().x).toBeCloseTo(GREEN_HILLS.checkpoints[2]!.x, 0);
  });
});

describe('the drill and the cracked rocks', () => {
  it('smashes the rocks on contact and drops into the cave', () => {
    const explore = run(drillNoSpring, 2);
    const events = driveRight(explore, 9);
    expect(events).toContainEqual({ type: 'rockSmashed', id: 'cave-rocks' });
    expect(explore.level.hasRock('cave-rocks')).toBe(false);
    expect(explore.car.pose().y).toBeLessThan(HILLS.caveCeiling);
  });

  it('leaves the rocks alone without a drill', () => {
    const explore = run(starterFull, 2);
    const events = driveRight(explore, 8);
    expect(events.some((event) => event.type === 'rockSmashed')).toBe(false);
    expect(explore.level.hasRock('cave-rocks')).toBe(true);
  });

  it('removes a rock the other player smashed', () => {
    const explore = run(starterFull, 2);
    expect(explore.removeRock('cave-rocks')).toBe(true);
    expect(explore.removeRock('cave-rocks')).toBe(false);
    expect(explore.level.hasRock('cave-rocks')).toBe(false);
  });
});

describe('wrecking', () => {
  it('comes back at the last checkpoint after 3 seconds', () => {
    const explore = run(starterFull);
    driveRight(explore, 12);
    expect(explore.lastCheckpoint).toBe(1);
    explore.wreck();
    expect(explore.wrecked).toBe(true);
    const during = wait(explore, WRECK_SECONDS - 0.2, { ...NO_CONTROLS, right: true });
    expect(during).not.toContainEqual({ type: 'respawned' });
    expect(wait(explore, 0.4)).toContainEqual({ type: 'respawned' });
    expect(explore.wrecked).toBe(false);
    expect(explore.car.pose().x).toBeCloseTo(GREEN_HILLS.checkpoints[1]!.x, 0);
  });
});

describe('being stuck', () => {
  it('notices a driller with no spring pushing against the cave step', () => {
    const explore = run(drillNoSpring, 2);
    driveRight(explore, 9 + STUCK_SECONDS);
    expect(explore.car.pose().x).toBeLessThan(HILLS.x.shelf[0]);
    expect(explore.stuck).toBe(true);
  });

  it('takes a stuck car back to the last checkpoint', () => {
    const explore = run(drillNoSpring, 2);
    driveRight(explore, 9 + STUCK_SECONDS);
    expect(explore.backToCheckpoint()).toEqual({ type: 'respawned' });
    expect(explore.stuck).toBe(false);
    expect(explore.car.pose().x).toBeCloseTo(GREEN_HILLS.checkpoints[explore.lastCheckpoint]!.x, 0);
  });

  it('is not stuck just for sitting still', () => {
    const explore = run(starterFull);
    wait(explore, STUCK_SECONDS + 1);
    expect(explore.stuck).toBe(false);
  });

  it('is not stuck while driving along', () => {
    const explore = run(starterFull);
    driveRight(explore, STUCK_SECONDS + 1);
    expect(explore.stuck).toBe(false);
  });
});
