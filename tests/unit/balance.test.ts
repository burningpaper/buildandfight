/**
 * Are the robots dangerous? Two simple players on each level, as a check on
 * the numbers (Milestone 9): one who only holds right, and one who fights.
 * Driving past robots used to be safe. It must not be any more, while a
 * player who fights back still gets to the gate.
 */
import { describe, expect, it } from 'vitest';
import type { LevelData } from '../../shared/level/types.ts';
import { DUSTY_DUNES } from '../../shared/level/dustyDunes.ts';
import { GREEN_HILLS, HILLS } from '../../shared/level/greenHills.ts';
import { ExploreRun, type RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';

const STEP = 1 / 60;
/** Close enough that a fighter stops to deal with a robot. */
const STOP_FOR_ROBOT_M = 9;

/** Boosts over every gap, and through sinking sand. */
function boosting(run: ExploreRun): boolean {
  const { x } = run.car.pose();
  return run.car.inSinkingSand() || (run.data.id === 'green-hills' && HILLS.gaps.some((gap) => x > gap.rampStart + 1 && x < gap.lip));
}

function robotClose(run: ExploreRun): boolean {
  const { x, y } = run.car.pose();
  return run.robots.robots.some(
    (r) => r.state !== 'asleep' && r.state !== 'destroyed' && Math.abs(r.x - x) < STOP_FOR_ROBOT_M && Math.abs(r.y - y) < 5,
  );
}

const driver = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, right: true, boost: boosting(run) });

/** Holds Fire, and stops while a robot is close (unless one is holding the car). */
const fighter = (run: ExploreRun): RunControls => ({
  ...NO_CONTROLS,
  right: !robotClose(run) || run.robots.holding(),
  fire: true,
  boost: boosting(run),
});

function play(level: LevelData, player: (run: ExploreRun) => RunControls, seconds: number, untilWrecks = Infinity) {
  const run = new ExploreRun(starterFull, level, defaultTuning(), 'me');
  let wrecks = 0;
  for (let t = 0; t < seconds && !run.finished && wrecks < untilWrecks; t += STEP) {
    for (const event of run.step(player(run), STEP)) if (event.type === 'wrecked') wrecks++;
  }
  return { run, wrecks };
}

describe.each([GREEN_HILLS, DUSTY_DUNES])('$id', (level) => {
  it('a player who just drives past the robots is wrecked again and again', () => {
    const { wrecks } = play(level, driver, 300, 2);
    expect(wrecks).toBe(2);
  }, 120_000);

  it('a player who fights back gets to the gate', () => {
    const { run } = play(level, fighter, 300);
    expect(run.finished).toBe(true);
  }, 120_000);
});
