/** Two or three test pilots play a level together, each pressing "stuck" when wedged. */
import type { Build } from '../../shared/build.ts';
import type { LevelData } from '../../shared/level/types.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { Party } from './pair.ts';
import { FENCED } from './pilots.ts';
import { STEP } from './play.ts';

export interface Pilot {
  build: Build;
  play: (run: ExploreRun) => RunControls;
}

export function playTogether(level: LevelData, one: Pilot, two: Pilot, longestSeconds?: number) {
  return playParty(level, [one, two], longestSeconds);
}

export function playParty(level: LevelData, pilots: readonly Pilot[], longestSeconds = level.fights ? FENCED.seconds : 420) {
  const party = new Party(level, pilots.map(({ build }) => build));
  const { devices } = party;
  devices.forEach((device, i) => (device.play = pilots[i]!.play));
  let seconds = 0;
  const finished = () => devices.every((d) => d.saw('levelFinished').length > 0);
  for (let t = 0; t < longestSeconds && !finished(); t++) {
    seconds = t + 1;
    party.play(1);
    for (const { run } of devices) if (run.stuck) run.backToCheckpoint();
  }
  const sizes = [...party.sizes].sort((a, b) => a - b);
  return {
    finished: devices.map((d) => d.saw('levelFinished').length > 0),
    wrecks: devices.map((d) => d.saw('wrecked').length),
    seconds,
    usualBytes: sizes[sizes.length >> 1]!,
    mostBytes: sizes.at(-1)!,
    left: devices.map((d) => d.run.robots.robots.filter((r) => r.state !== 'destroyed').map((r) => r.id)),
  };
}

/** Falling back to a flag this often without getting any further on means the way ahead isn't working. */
const FALLS_BEFORE_WAITING = 3;
/** Each one waits longer than the last, or they'd all set off together again. */
const WAIT_SECONDS = 6;

/**
 * Pilots never look out for each other. On stones that crumble, two of them a
 * few seconds apart drop each other in the lava for ever, where children
 * would let one go first. These take turns, once they've fallen a few times.
 * They also wait a little longer each time: a pilot who never looks can fall
 * into step with the trains, and step off in front of the same one for ever.
 */
export function takingTurns(pilots: readonly Pilot[]): Pilot[] {
  return pilots.map(({ build, play }, turn) => {
    let [furthest, comebacks, falls, waiting, waits] = [-Infinity, 0, 0, 0, 0];
    return {
      build,
      play: (run) => {
        const { x } = run.car.pose();
        const { respawns } = run.asSeen();
        if (x > furthest + 1) [furthest, falls] = [x, 0];
        if (respawns > comebacks && ++falls >= FALLS_BEFORE_WAITING) [falls, waiting] = [0, turn * WAIT_SECONDS + ++waits];
        comebacks = respawns;
        waiting -= STEP;
        return waiting > 0 ? NO_CONTROLS : play(run);
      },
    };
  });
}
