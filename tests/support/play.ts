/** Plays a level step by step and says what happened. Used by the level and balance tests. */
import type { Build } from '../../shared/build.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';

/** One step of the simulation, seconds. */
export const STEP = 1 / 60;

export type Player = (run: ExploreRun) => RunControls;

/** Until the time is up, the gate is reached, or `until` says so. */
export function play(run: ExploreRun, player: Player, seconds: number, until: (events: ExploreEvent[]) => boolean = () => false) {
  const events: ExploreEvent[] = [];
  let t = 0;
  for (; t < seconds && !run.finished && !until(events); t += STEP) events.push(...run.step(player(run), STEP));
  return { events, seconds: t };
}

/** A whole level from the start, by someone who presses "stuck" when they're wedged, after `wait` seconds of doing nothing. */
export function playLevel(build: Build, level: LevelData, player: Player, seconds: number, wait = 0) {
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  play(run, () => NO_CONTROLS, wait);
  let wrecks = 0;
  for (let t = 0; t < seconds && !run.finished; t += STEP) {
    if (run.stuck) run.backToCheckpoint();
    for (const event of run.step(player(run), STEP)) if (event.type === 'wrecked') wrecks++;
  }
  return { run, wrecks };
}
