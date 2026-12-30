/**
 * Helicopters in the real levels (Stage 46): a pilot who flies low and keeps
 * firing gets to the gate; Snapjaw can't be flown over; and a wrecked
 * helicopter comes back at the flag, standing on its skids.
 */
import { FENCED, flyingFighter, fly } from '../support/pilots.ts';
import { describe, expect, it } from 'vitest';
import { GREEN_HILLS } from '../../shared/level/greenHills.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type RunControls } from '../../shared/sim/exploreRun.ts';
import { DEFAULT_FLIGHT_CEILING_M } from '../../shared/sim/flight.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';

const heli = switchBody(starterFull, 'helicopter');

/** The skids' height over the highest ground in the next few metres, as a pilot looking ahead sees it. */
function clearanceAhead(run: ExploreRun): number {
  const { x, y } = run.car.pose();
  const skids = y - 0.83;
  let highest = -Infinity;
  for (let dx = 0; dx <= 5; dx++) highest = Math.max(highest, groundBelow(run.world, x + dx, y + 1, 30) ?? -Infinity);
  return skids - highest;
}

/** Flies right, about a metre over the ground ahead, so it fits through caves and lifts over walls. */
const lowPilot = (fire: boolean) => (run: ExploreRun): RunControls => ({
  ...NO_CONTROLS,
  right: true,
  ...fly(clearanceAhead(run) < 1.2),
  fire,
});
/** Holds Lift all the way: flies along at the ceiling. */
const highPilot = (fire: boolean) => (): RunControls => ({ ...NO_CONTROLS, right: true, lift: true, fire });

function flight(player: (run: ExploreRun) => RunControls, seconds = 400) {
  const run = new ExploreRun(heli, GREEN_HILLS, defaultTuning(), 'me');
  let wrecks = 0;
  /**
   * Steps where it was pushed upwards while already over the ceiling. (It
   * may coast up a little when the ground drops away under a climb, slowing
   * all the while; that isn't counted.)
   */
  let climbedOverCeiling = 0;
  let lastVy = 0;
  for (let t = 0; t < seconds && !run.finished; t += STEP) {
    if (run.stuck) run.backToCheckpoint();
    for (const event of run.step(player(run), STEP)) if (event.type === 'wrecked') wrecks++;
    const over = run.car.rotor!.heightAboveGround() > DEFAULT_FLIGHT_CEILING_M + 0.3;
    const { vy } = run.car.pose();
    if (!run.wrecked && over && vy > 0.2 && vy > lastVy + 0.01) climbedOverCeiling++;
    lastVy = vy;
  }
  return { run, wrecks, climbedOverCeiling };
}

describe('a helicopter in Green Hills', () => {
  it('stopping to fight, gets to the gate', () => {
    const { run, wrecks } = flight(flyingFighter, FENCED.seconds);
    expect(run.finished).toBe(true);
    expect(wrecks).toBeLessThanOrEqual(FENCED.wrecks);
  }, 120_000);

  it('can’t fly over Snapjaw: without firing it never gets to the gate', () => {
    const { run, climbedOverCeiling } = flight(highPilot(false), 300);
    expect(run.finished).toBe(false);
    expect(climbedOverCeiling).toBe(0);
  }, 120_000);

  it('a wreck brings it back at the flag, standing on its skids', () => {
    const run = new ExploreRun(heli, { ...GREEN_HILLS, robots: [] }, defaultTuning(), 'me');
    for (let t = 0; t < 4; t += STEP) run.step(lowPilot(false)(run), STEP);
    expect(run.car.rotor!.heightAboveGround()).toBeGreaterThan(0.3);
    run.wreck();
    const events = [];
    for (let t = 0; t < 6; t += STEP) events.push(...run.step(NO_CONTROLS, STEP));
    expect(events.some((e) => e.type === 'respawned')).toBe(true);
    const pose = run.car.pose();
    expect(pose.grounded).toBe(true);
    expect(Math.abs(pose.angle)).toBeLessThan(0.1);
    expect(Math.abs(pose.x - GREEN_HILLS.checkpoints[0]!.x)).toBeLessThan(3);
  });
});
