/** Two test pilots play a level together, each pressing "stuck" when wedged. */
import type { Build } from '../../shared/build.ts';
import type { LevelData } from '../../shared/level/types.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { Pair } from './pair.ts';
import { FENCED } from './pilots.ts';

export interface Pilot {
  build: Build;
  play: (run: ExploreRun) => RunControls;
}

export function playTogether(level: LevelData, one: Pilot, two: Pilot, longestSeconds = level.fights ? FENCED.seconds : 420) {
  const pair = new Pair(level, [0, 0], [one.build, two.build]);
  const devices = [pair.one, pair.two];
  pair.one.play = one.play;
  pair.two.play = two.play;
  let seconds = 0;
  const finished = () => devices.every((d) => d.saw('levelFinished').length > 0);
  for (let t = 0; t < longestSeconds && !finished(); t++) {
    seconds = t + 1;
    pair.play(1);
    for (const { run } of devices) if (run.stuck) run.backToCheckpoint();
  }
  const sizes = [...pair.sizes].sort((a, b) => a - b);
  return {
    finished: devices.map((d) => d.saw('levelFinished').length > 0),
    wrecks: devices.map((d) => d.saw('wrecked').length),
    seconds,
    usualBytes: sizes[sizes.length >> 1]!,
    mostBytes: sizes.at(-1)!,
    left: devices.map((d) => d.run.robots.robots.filter((r) => r.state !== 'destroyed').map((r) => r.id)),
  };
}
