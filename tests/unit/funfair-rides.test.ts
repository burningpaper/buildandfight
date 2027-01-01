/** Funfair Frenzy's rides, on a test track: bumper cars, strong-man hammers and the big wheel. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { bigWheel, bumperCars, hammer, noFunfair, type LevelFunfair } from '../../shared/level/sections/funfair.ts';
import type { LevelData, LevelMotion } from '../../shared/level/types.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { motionAt } from '../../shared/sim/movers.ts';
import { FunfairFrenzy } from '../../shared/sim/twists/funfairFrenzy.ts';
import { HAMMER, HAMMER_BEAT, hammerAt } from '../../shared/sim/twists/funfair/hammers.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { heli } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';
import { ALL_SORTS, runWithTwist, toldIn } from '../support/twistRun.ts';

const SORTS = Object.entries(ALL_SORTS);

function track(lay: (b: LevelBuilder, fair: LevelFunfair) => void): LevelData & { funfair: LevelFunfair } {
  const b = new LevelBuilder('funfair-frenzy', -20, 0, 'grass').road([[14, 0]]);
  const fair = noFunfair();
  lay(b, fair);
  b.road([[b.x + 40, b.y]]);
  return { ...b.flag('start', 0).endWall(14).build(), funfair: fair };
}

/** Plays until `done`, or for `seconds`. Returns what was told and how long it took. */
function play(run: ExploreRun, seconds: number, controls: (t: number) => Partial<RunControls>, done: () => boolean = () => false) {
  const told: string[] = [];
  let t = 0;
  for (; t < seconds && !done(); t += STEP) told.push(...toldIn(run.step({ ...NO_CONTROLS, ...controls(t) }, STEP)));
  return { told, seconds: t };
}

const start = (build: Build, level: LevelData) => runWithTwist(build, level, new FunfairFrenzy(level));
const wait = (run: ExploreRun, seconds: number) => play(run, seconds, () => ({}));
/** Right, and up when a helicopter is low. */
const onwards = (run: ExploreRun) => () => ({ right: true, lift: run.car.rotor !== null && run.car.at().y < 1.8 });

describe('the big wheel', () => {
  const level = track((b, fair) => bigWheel(b, fair, 'wheel'));
  const wheel = level.funfair.wheels[0]!;

  const cabinsAt = (time: number) => level.movers!.map(({ motion, top }) => ({ ...motionAt(motion, time), half: top[1]![0] }));

  it('always stops with one cabin level with the road and one level with the bank, close to the wall', () => {
    for (let stop = 0; stop < 8; stop++) {
      const { travel, wait: waits } = level.movers![0]!.motion as Extract<LevelMotion, { kind: 'circle' }>;
      const cabins = cabinsAt(stop * (travel + waits) + 0.5);
      for (const y of [wheel.road, wheel.bank]) {
        const cabin = cabins.find((one) => one.x > wheel.x && Math.abs(one.y - y) < 0.01)!;
        expect(wheel.wall - cabin.x - cabin.half).toBeCloseTo(0.05);
      }
    }
  });

  it.each(SORTS)('takes %s up the wall by driving at it, whenever it comes', (_, build) => {
    for (const late of [0, 0.6, 1.2, 1.8, 2.4]) {
      const run = start(build, level);
      wait(run, late);
      let leant = 0;
      const { seconds } = play(run, 25, () => {
        leant = Math.max(leant, Math.abs(run.car.lean()));
        return onwards(run)();
      }, () => run.car.at().x > wheel.wall + 4);
      expect(run.car.at().x, `setting off after ${late} s`).toBeGreaterThan(wheel.wall + 4);
      expect(seconds).toBeLessThan(18);
      expect(run.car.at().y).toBeGreaterThan(wheel.bank);
      expect(leant).toBeLessThan(0.9);
      expect(run.stuck).toBe(false);
      expect(run.health.value).toBe(100);
    }
  });

  it.each(SORTS)('sets %s back down on the road, unhurt, if it stays on all the way round', (_, build) => {
    const run = start(build, level);
    wait(run, 1);
    run.car.placeAt({ x: wheel.wall - 2.3, y: wheel.road + 1.1 });
    let top = 0;
    play(run, 20, () => { top = Math.max(top, run.car.at().y); return {}; });
    if (!run.car.rotor) expect(top).toBeGreaterThan(wheel.y + wheel.radius - 0.5);
    expect(run.health.value).toBe(100);
    expect(Math.abs(run.car.lean())).toBeLessThan(0.6);
    play(run, 20, onwards(run), () => run.car.at().x > wheel.wall + 4);
    expect(run.car.at().x).toBeGreaterThan(wheel.wall + 4);
  });
});

describe('bumper cars', () => {
  const level = track((b, fair) => bumperCars(b, fair, 'rink', ['red', 'blue', 'yellow']));
  const { to } = level.funfair.rinks[0]!;

  it.each(SORTS)('bump %s about, but never hurt it or hold it up for long', (_, build) => {
    for (const late of [0, 0.8, 1.6, 2.4]) {
      const run = start(build, level);
      wait(run, late);
      play(run, 20, onwards(run), () => run.car.at().x > to + 2);
      expect(run.car.at().x, `setting off after ${late} s`).toBeGreaterThan(to + 2);
      expect(run.health.value).toBe(100);
      expect(Math.abs(run.car.lean())).toBeLessThan(1);
    }
  });

  it('bump you back from the front, and on from behind', () => {
    const [first] = level.funfair.bumperCars;
    const [[left]] = first!.motion.stops as [[number, number]];
    for (const [at, way] of [[left + 5, 1], [left - 2, -1]] as const) {
      const run = start(starterFull, level);
      run.car.placeAt({ x: at, y: 0.75 });
      const { told } = play(run, 4, () => ({}), () => Math.abs(run.car.pose().vx) > 3);
      expect(told).toContain('bump');
      expect(Math.sign(run.car.pose().vx)).toBe(way);
    }
  });
});

describe('a strong-man hammer', () => {
  const level = track((b, fair) => { b.road([[50, 0]]); hammer(b, fair, 'hammer', 30); });
  const [machine] = level.funfair.hammers;

  it('warns for most of a second before it comes down, every time', () => {
    let shaking = 0;
    for (let t = 0; t < HAMMER_BEAT; t += STEP) if (hammerAt(machine!, t).phase === 'shaking') shaking += STEP;
    expect(shaking).toBeGreaterThan(0.8);
    expect(hammerAt(machine!, 1).up).toBe(HAMMER.lift);
    expect(hammerAt(machine!, HAMMER.raised + HAMMER.shaking + HAMMER.falling + 0.1).up).toBe(0);
  });

  /** Plays one beat, and returns what each hit took off. */
  function hitsIn(run: ExploreRun, controls: () => Partial<RunControls>): number[] {
    const hits: number[] = [];
    let was = run.health.value;
    play(run, HAMMER_BEAT - 0.2, () => {
      if (run.health.value < was) hits.push(was - run.health.value);
      was = run.health.value;
      return controls();
    });
    return hits;
  }

  it.each(SORTS)('hits %s once, and shoves it out from under', (name, build) => {
    const run = start(build, level);
    run.car.placeAt({ x: machine!.x + 0.3, y: 1 });
    const hits = hitsIn(run, () => ({}));
    expect(hits).toHaveLength(1);
    // Armour takes some of it.
    expect(hits[0]).toBe(name.includes('light') ? HAMMER.damage : 12);
    // Tank tracks hold on, whatever shoves them.
    if (!name.includes('tracks')) expect(Math.abs(run.car.at().x - machine!.x)).toBeGreaterThan(1);
    expect(Math.abs(run.car.lean())).toBeLessThan(1);
  });

  it.each(SORTS)('throws %s up to the bell from the other end, and heals it', (_, build) => {
    const run = start(build, level);
    run.car.placeAt({ x: machine!.pad, y: 1 });
    run.health.value = 50;
    const { told } = wait(run, HAMMER_BEAT + 1);
    expect(told).toEqual(expect.arrayContaining(['slam', 'whee', 'ding']));
    expect(run.health.value).toBeGreaterThanOrEqual(50 + HAMMER.heals);
    expect(Math.abs(run.car.lean())).toBeLessThan(0.6);
  });

  it('reaches a helicopter hovering under it too', () => {
    const run = start(heli, level);
    run.car.placeAt({ x: machine!.x, y: 2.5 });
    expect(hitsIn(run, () => ({ lift: run.car.at().y < 2.5 }))).toHaveLength(1);
  });
});
