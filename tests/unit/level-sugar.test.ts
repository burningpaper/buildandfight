/**
 * Sugar Rush (level 12), checked without a screen: jelly that gets every kind
 * of vehicle across the chocolate and never tips one over, toffee that holds
 * all but toffee tyres, and doughnuts that come back.
 */
import { describe, expect, it } from 'vitest';
import { twistWords } from '../../client/src/game/twistWords/index.ts';
import type { Build } from '../../shared/build.ts';
import type { PartId } from '../../shared/parts.ts';
import type { LevelData, LevelJellyBlock } from '../../shared/level/types.ts';
import { SUGAR, SUGAR_RUSH } from '../../shared/level/world2/sugarRush.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { DOUGHNUT, JELLY, TOFFEE_GROUND } from '../../shared/sim/twists/sugarRush.ts';
import { MAX_HEALTH } from '../../shared/sim/health.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, heli, walker } from '../support/pilots.ts';
import { STEP, play } from '../support/play.ts';

const QUIET: LevelData = { ...SUGAR_RUSH!, robots: [], fights: undefined };
const onAxles = (build: Build, part: PartId): Build => ({ ...build, parts: { ...build.parts, rearAxle: part, frontAxle: part } });
const monster = onAxles(starterFull, 'monster');
const tall: Build = {
  parts: { middle: 'cabin', cabinRoof: 'popcorn', rearDeck: 'engine', bonnet: 'cannon', nose: 'armour', rearAxle: 'monster', frontAxle: 'monster' },
  springs: { rearAxle: true, frontAxle: true },
};
const BUILDS: [string, Build][] = [
  ['a bare car', bare], ['a full starter car', starterFull], ['a heavy car', heavyOneEngine], ["Player 1's car", P1_SAW_CAR],
  ['a car on monster wheels', monster], ['a tall car', tall], ['a walker', walker], ['a tall walker', switchBody(tall, 'walker')], ['a helicopter', heli],
];

const still = (): RunControls => NO_CONTROLS;
const right = (): RunControls => ({ ...NO_CONTROLS, right: true });
/** Holds right, and a helicopter skims along at 2 m. */
const onwards = (run: ExploreRun): RunControls => {
  const low = run.car.rotor !== null && run.car.rotor.heightAboveGround() < 2;
  return { ...NO_CONTROLS, right: true, lift: low, down: !low };
};

const startAt = (build: Build, flag = 0) => new ExploreRun(build, QUIET, defaultTuning(), 'me', flag);
function runAt(x: number, y: number, build: Build = starterFull): ExploreRun {
  const run = startAt(build);
  run.car.placeAt({ x, y });
  return run;
}
const count = (events: ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;
const told = (events: ExploreEvent[], what: string) => events.filter((e) => e.type === 'twist' && e.what === what).length;
const block = (id: string): LevelJellyBlock => QUIET.sweets!.jellies.find((jelly) => jelly.id === id)!;
const middle = ({ from, to }: LevelJellyBlock) => (from + to) / 2;
const tilt = (run: ExploreRun) => (Math.abs(run.car.chassis.getAngle()) * 180) / Math.PI;

describe('getting across', () => {
  it.each(BUILDS)('%s that keeps going reaches the gate and the chest, never tips, and never touches the chocolate', (_name, build) => {
    const run = startAt(build);
    let steepest = 0;
    const { events } = play(run, (r) => {
      steepest = Math.max(steepest, tilt(r));
      return onwards(r);
    }, 200);
    expect(run.finished).toBe(true);
    expect(count(events, 'splashed')).toBe(0);
    expect(count(events, 'chestTouched')).toBe(1);
    expect(steepest).toBeLessThan(45);
  });

  it.each(BUILDS)('%s, from a standstill at any flag, gets to the next', (_name, build) => {
    for (let flag = 0; flag < QUIET.checkpoints.length - 1; flag++) {
      const { events } = play(startAt(build, flag), onwards, 40, (seen) => count(seen, 'checkpoint') > 0);
      expect(count(events, 'checkpoint'), QUIET.checkpoints[flag]!.id).toBe(1);
      expect(count(events, 'splashed'), QUIET.checkpoints[flag]!.id).toBe(0);
    }
  });

  it('puts the chest about two thirds along, on top of the cake', () => {
    const share = SUGAR.chest.x / QUIET.gate!.x;
    expect(share).toBeGreaterThan(0.55);
    expect(share).toBeLessThan(0.75);
    expect(QUIET.chests[0]!.part).toBe('toffee');
  });
});

/** How high it's thrown by falling on to the middle of some jelly from `drop` metres up, with nothing held. */
function bounceFrom(drop: number, build = starterFull): { up: number; run: ExploreRun } {
  const jelly = block('last-4');
  const run = runAt(middle(jelly), jelly.y + drop, build);
  let low = Infinity;
  let up = 0;
  play(run, (r) => {
    const { y, vy } = r.car.pose();
    if (vy <= 0 && up === 0) low = Math.min(low, y);
    else if (low < jelly.y + 2) up = Math.max(up, y - low);
    return still();
  }, 3);
  return { up, run };
}

describe('jelly', () => {
  it('throws you higher the further you fall, but never out of the level', () => {
    const [low, middling, high, huge] = [2, 4, 6, 20].map((drop) => bounceFrom(drop).up);
    expect(middling).toBeGreaterThan(low! + 0.5);
    expect(high).toBeGreaterThan(middling! + 0.5);
    expect(huge).toBeLessThan(JELLY.mostM + 1);
  });

  it.each(BUILDS)('leaves %s the right way up, and still on the jelly with nothing held', (_name, build) => {
    const jelly = block('last-4');
    const { run } = bounceFrom(6, build);
    const { events } = play(run, still, 6);
    expect(tilt(run)).toBeLessThan(20);
    expect(run.car.pose().x).toBeGreaterThan(jelly.from);
    expect(run.car.pose().x).toBeLessThan(jelly.to);
    expect(count(events, 'splashed')).toBe(0);
  });

  it.each([['a car', starterFull], ['a car on monster wheels', monster], ['a walker', walker]])('lets %s rest on it and then go on', (_name, build) => {
    const jelly = block('low-4');
    const run = runAt(middle(jelly), jelly.y + 2, build);
    play(run, still, 8);
    play(run, right, 4);
    expect(run.car.pose().x).toBeGreaterThan(jelly.right[0] - 1);
  });

  it('bounces a helicopter up too', () => {
    const jelly = block('great-2');
    const run = runAt(middle(jelly), jelly.y + 1.5, heli);
    const { events } = play(run, () => ({ ...NO_CONTROLS, down: true }), 3);
    expect(told(events, 'bounce') + told(events, 'bigBounce')).toBeGreaterThan(0);
  });
});

describe('the chocolate', () => {
  it('puts you back at the last flag, unharmed', () => {
    const river = QUIET.water![1]!;
    const gap = (block('stairs-1').to + block('stairs-2').from) / 2;
    const run = startAt(starterFull, QUIET.checkpoints.findIndex(({ id }) => id === 'jelly-stairs'));
    const flag = run.spawnPoint();
    run.car.placeAt({ x: gap, y: river.y + 1 });
    const { events } = play(run, still, 6, (seen) => count(seen, 'respawned') > 0);
    expect(count(events, 'splashed')).toBe(1);
    expect(count(events, 'wrecked')).toBe(0);
    expect(run.car.pose().x).toBeCloseTo(flag.x, 0);
    expect(run.health.value).toBe(MAX_HEALTH);
  });
});

/** The slowest it goes, driven over the first toffee. */
function slowestInToffee(build: Build): { slowest: number; events: ExploreEvent[] } {
  const { from, to, y } = SUGAR.firstToffee;
  const run = runAt(from - 12, y + 1.3, build);
  let slowest = Infinity;
  const { events } = play(run, (r) => {
    const { x, vx } = r.car.pose();
    if (x > from + 1.5 && x < to) slowest = Math.min(slowest, vx);
    return right();
  }, 12);
  return { slowest, events };
}

describe('toffee', () => {
  it.each([['wheels', starterFull], ['feet', walker], ['monster wheels', monster], ['spikes', onAxles(starterFull, 'spikes')]] as const)('slows %s, and lets them go again', (_name, build) => {
    const { slowest, events } = slowestInToffee(build);
    const without = slowestInToffee(onAxles(starterFull, 'toffee')).slowest;
    expect(slowest).toBeLessThan(without);
    expect(slowest).toBeGreaterThan(TOFFEE_GROUND.speed / 2);
    expect(told(events, 'toffee')).toBeGreaterThan(0);
  });

  it.each(['toffee', 'hover'] as const)('can’t hold %s', (part) => {
    const { events } = slowestInToffee(onAxles(starterFull, part));
    expect(told(events, 'toffee')).toBe(0);
    expect(told(events, 'rollsOver')).toBeGreaterThan(0);
  });
});

describe('doughnuts', () => {
  it('are good for you once, and back when you are', () => {
    const spot = QUIET.sweets!.doughnuts[0]!;
    const run = runAt(spot.x, spot.y);
    run.health.hurt(50);
    const hurt = run.health.value;
    const bite = () => run.step(NO_CONTROLS, STEP);
    expect(told(bite(), 'doughnut')).toBe(1);
    expect(run.health.value).toBeCloseTo(hurt + DOUGHNUT.heals);
    run.car.placeAt(spot);
    expect(told(bite(), 'doughnut')).toBe(0);
    run.backToCheckpoint();
    play(run, still, 1);
    run.car.placeAt(spot);
    expect(told(bite(), 'doughnut')).toBe(1);
  });
});

it('has something to show or say for everything it tells', () => {
  const run = startAt(starterFull);
  const { events } = play(run, right, 200);
  const whats = new Set(events.flatMap((e) => (e.type === 'twist' ? [e.what] : [])));
  expect([...whats]).toEqual(expect.arrayContaining(['jellyAhead', 'riverAhead', 'toffeeAhead', 'bounce', 'bigBounce', 'toffee', 'doughnut']));
  const words = twistWords('sugar-rush');
  for (const what of [...whats, 'rollsOver', 'splashed']) expect(words[what], what).toBeDefined();
});
