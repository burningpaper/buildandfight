/** Robot Factory (level 17), checked without a screen: a way to the gate and the chest with starter parts, and fair belts and presses. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { levelData } from '../../shared/level/registry.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { FACTORY_PLACES } from '../../shared/level/world2/robotFactory.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { endsOf } from '../../shared/sim/twists/factory/belts.ts';
import { PRESS } from '../../shared/sim/twists/factory/presses.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, heli, walker } from '../support/pilots.ts';
import { play } from '../support/play.ts';

const LEVEL = levelData('robot-factory');
const QUIET: LevelData = { ...LEVEL, robots: [], fights: undefined };
const { belts, presses } = LEVEL.factory!;
const onMonsterWheels: Build = { ...starterFull, parts: { ...starterFull.parts, rearAxle: 'monster', frontAxle: 'monster' } };
const right = (run: ExploreRun) => ({ ...NO_CONTROLS, right: true, lift: run.car.rotor !== null && run.car.rotor.heightAboveGround() < 1.5 });
const start = (build: Build, flag?: number) => new ExploreRun(build, QUIET, defaultTuning(), 'me', flag);
/** Goes on from wherever it's put back, and presses "stuck" when it's wedged. */
const keepGoing = (run: ExploreRun) => play(run, (r) => {
  if (r.stuck) r.backToCheckpoint();
  return right(r);
}, 300);

describe('getting through', () => {
  it.each([['a bare car', bare], ['a full starter car', starterFull], ['monster wheels', onMonsterWheels], ['a walker', walker], ['a helicopter', heli]])('%s that just keeps going reaches the gate, by way of the helper bot, and no press wrecks it', (_name, build) => {
    const run = start(build);
    const { events } = keepGoing(run);
    expect(run.finished).toBe(true);
    expect(events.filter((e) => e.type === 'wrecked')).toEqual([]);
    // A helicopter flies over the chest: it has to come down for it.
    expect(build.body === 'helicopter' || events.some((e) => e.type === 'chestTouched')).toBe(true);
  });

  it.each([['the starter car', starterFull], ["Player 1's car", P1_SAW_CAR], ['a walker', walker]])('%s, starting from a standstill at any flag, can get to the next', (_name, build) => {
    for (let flag = 0; flag < QUIET.checkpoints.length - 1; flag++) {
      const run = start(build, flag);
      const { events } = play(run, right, 90, (seen) => seen.some((e) => e.type === 'checkpoint'));
      expect(events.some((e) => e.type === 'checkpoint'), QUIET.checkpoints[flag]!.id).toBe(true);
    }
  });
});

describe('the belts', () => {
  it('begin with a slow one going your way, with nobody and no press on it', () => {
    const { first } = FACTORY_PLACES;
    const [left, far] = endsOf(first);
    expect(belts[0]).toBe(first);
    expect(first.speed).toBe(Math.min(...belts.map(({ speed }) => Math.abs(speed))));
    expect(first.speed).toBeGreaterThan(0);
    const things = [...LEVEL.robots.map(({ x }) => x), ...presses.map(({ x }) => x)];
    expect(things.filter((x) => x > left && x < far)).toEqual([]);
  });

  it('run both ways, and only switch once you know how they work', () => {
    expect(belts.some(({ speed }) => speed < 0)).toBe(true);
    const firstSwitch = belts.findIndex(({ switches }) => switches);
    expect(firstSwitch).toBeGreaterThan(belts.length / 2);
  });

  it('lie flat on straight road, going uphill too', () => {
    for (const { id, top, thick } of belts.filter((belt) => !belt.thick)) {
      expect(thick, id).toBeUndefined();
      const ground = LEVEL.chains.filter((c) => c.id.startsWith('ground-')).flatMap((c) => c.points).filter(([x]) => x > top[1]![0] && x < top[2]![0]);
      const [[x0, y0], [x1, y1]] = [top[1]!, top[2]!];
      for (const [x, y] of ground) expect(Math.abs(y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) - y), `${id} at ${x}`).toBeLessThan(0.15);
    }
  });

  it('never carry anybody off a flag', () => {
    for (const belt of belts) for (const flag of LEVEL.checkpoints) expect(flag.x < endsOf(belt)[0] || flag.x > endsOf(belt)[1], `${flag.id} on ${belt.id}`).toBe(true);
  });
});

describe('the presses', () => {
  it('begin with one that is all by itself', () => {
    expect(LEVEL.robots.filter(({ x }) => Math.abs(x - presses[0]!.x) < 20)).toEqual([]);
    expect(belts.filter((belt) => endsOf(belt)[0] < presses[0]!.x && endsOf(belt)[1] > presses[0]!.x)).toEqual([]);
  });

  it('are nowhere near a flag, and never over a pit', () => {
    for (const { id, x } of presses) {
      for (const flag of LEVEL.checkpoints) expect(Math.abs(flag.x - x), `${id} near ${flag.id}`).toBeGreaterThan(PRESS.letsByWithin + 4);
      for (const pit of LEVEL.factory!.pits) expect(x < pit.from || x > pit.to, id).toBe(true);
    }
  });
});
