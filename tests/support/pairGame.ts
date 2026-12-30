/** Two or three test pilots play a level together, each pressing "stuck" when wedged. */
import type { Build } from '../../shared/build.ts';
import type { LevelData } from '../../shared/level/types.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { Party } from './pair.ts';
import { FENCED } from './pilots.ts';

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
