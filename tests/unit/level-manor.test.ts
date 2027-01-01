/**
 * Spooky Manor (level 13), checked without a screen: creaky floors that warn,
 * give way and come back, pits nobody is ever stuck in, lamps and lightning,
 * and a way to the gate for everybody with starter parts.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import type { LevelCreakyFloor } from '../../shared/level/sections/manor.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { MANOR, SPOOKY_MANOR } from '../../shared/level/world2/spookyManor.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import type { Prey } from '../../shared/sim/robots/index.ts';
import { BOARDS, LIGHTNING, lightningAt } from '../../shared/sim/twists/spookyManor.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, fly, heli, walker } from '../support/pilots.ts';
import { STEP, play } from '../support/play.ts';

const LEVEL = SPOOKY_MANOR!;
const QUIET: LevelData = { ...LEVEL, robots: [], fights: undefined };
/** No chandeliers either: only the floors. */
const EMPTY: LevelData = { ...QUIET, wreckingBalls: [] };
const floors = LEVEL.manor!.floors;
const cellars = floors.filter((floor) => floor.bog === undefined);
const bogs = floors.filter((floor) => floor.bog !== undefined);

const monsterCar: Build = { ...starterFull, parts: { ...starterFull.parts, rearAxle: 'monster', frontAxle: 'monster' } };
const ROLLING = { 'a bare car': bare, 'the starter car': starterFull, 'a heavy car': heavyOneEngine, "Player 1's car": P1_SAW_CAR, 'a car on monster wheels': monsterCar, 'a walking robot': walker };
const EVERYONE = { ...ROLLING, 'a helicopter': heli };

const still = (): RunControls => NO_CONTROLS;
const right = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, right: true, ...(run.car.rotor ? fly(run.car.rotor.heightAboveGround() < 1.5) : {}) });
const said = (events: ExploreEvent[], what: string) => events.filter((e) => e.type === 'twist' && e.what === what);
const count = (events: ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;

function runAt(x: number, y: number, build: Build = starterFull): ExploreRun {
  const run = new ExploreRun(build, EMPTY, defaultTuning(), 'me');
  run.car.placeAt({ x, y });
  return run;
}
const onBoard = (floor: LevelCreakyFloor, n = 1, build?: Build) => runAt((floor.boards[n]!.from + floor.boards[n]!.to) / 2, floor.y + 1, build);

describe('getting through', () => {
  it.each(Object.entries(EVERYONE))('%s that keeps going reaches the gate, chandeliers and all', (_name, build) => {
    const run = new ExploreRun(build, QUIET, defaultTuning(), 'me');
    play(run, right, 200);
    expect(run.finished).toBe(true);
  });

  it.each(Object.entries(EVERYONE))('%s, from a standstill at any flag, gets to the next, and keeps out of the bog', (_name, build) => {
    for (let flag = 0; flag < EMPTY.checkpoints.length - 1; flag++) {
      const run = new ExploreRun(build, EMPTY, defaultTuning(), 'me', flag);
      const { events } = play(run, right, 40, (seen) => count(seen, 'checkpoint') > 0);
      expect(count(events, 'checkpoint'), EMPTY.checkpoints[flag]!.id).toBeGreaterThan(0);
      expect(count(events, 'splashed'), EMPTY.checkpoints[flag]!.id).toBe(0);
    }
  });

  it.each([['the starter car', starterFull], ["Player 1's car", P1_SAW_CAR], ['a bare car', bare]])('%s that keeps going never falls through a floor', (_name, build) => {
    for (let flag = 0; flag < EMPTY.checkpoints.length - 1; flag++) {
      const run = new ExploreRun(build, EMPTY, defaultTuning(), 'me', flag);
      const { events } = play(run, right, 40, (seen) => count(seen, 'checkpoint') > 0);
      expect(said(events, 'fellIn'), EMPTY.checkpoints[flag]!.id).toEqual([]);
    }
  });

  it('holds the prize chest about two thirds along, on solid floor', () => {
    const [chest] = LEVEL.chests;
    expect(chest!.part).toBe('ghost');
    expect(chest!.x / LEVEL.gate!.x).toBeGreaterThan(0.58);
    expect(chest!.x / LEVEL.gate!.x).toBeLessThan(0.72);
    for (const floor of floors) expect(chest!.x > floor.from && chest!.x < floor.to, floor.id).toBe(false);
  });
});

describe('a creaky floor', () => {
  it('says so before its edge, creaks at a touch, and gives way only after the time it promises', () => {
    const { crypt } = MANOR;
    const run = runAt(crypt.from - BOARDS.noticeM - 1, crypt.y + 1);
    expect(said(play(run, right, 5, (seen) => said(seen, 'floorAhead').length > 0).events, 'floorAhead')).toHaveLength(1);
    const standing = onBoard(crypt);
    const creak = play(standing, still, 2, (seen) => said(seen, 'creak').length > 0);
    expect(creak.seconds).toBeLessThan(1);
    const { seconds } = play(standing, still, 5, (seen) => said(seen, 'gaveWay').length > 0);
    expect(seconds).toBeGreaterThan(crypt.holds - 0.1);
    expect(seconds).toBeLessThan(crypt.holds + 0.1);
  });

  it('gets quicker as the level goes on, but never quicker than a second', () => {
    expect(floors[0]!.holds).toBe(Math.max(...floors.map((floor) => floor.holds)));
    expect(floors.at(-1)!.holds).toBe(Math.min(...floors.map((floor) => floor.holds)));
    for (const floor of floors) expect(floor.holds, floor.id).toBeGreaterThanOrEqual(1);
  });

  it.each(cellars.flatMap((floor) => Object.entries(ROLLING).map(([name, build]) => [floor.id, name, floor, build] as const)))('over the %s drops %s without a scratch, and it drives out of the far end', (_id, _name, floor, build) => {
    for (let board = 0; board < floor.boards.length; board++) {
      const run = onBoard(floor, board, build);
      const fall = play(run, still, 6);
      // Under the last board is the top of the way out, and a walking robot just stands on that.
      if (board < floor.boards.length - 1) expect(said(fall.events, 'fellIn'), `board ${board}`).toHaveLength(1);
      expect(count(fall.events, 'hurt')).toBe(0);
      const { events } = play(run, right, 15, () => run.car.pose().x > floor.to + 3);
      expect(run.car.pose().x, `board ${board}`).toBeGreaterThan(floor.to + 3);
      expect(run.car.pose().y, `board ${board}`).toBeGreaterThan(floor.y);
      expect(count(events, 'respawned')).toBe(0);
    }
  });

  it.each(Object.entries(ROLLING))('over a bog puts %s back at the flag, unharmed', (_name, build) => {
    for (const floor of bogs) {
      const run = onBoard(floor, 1, build);
      const { events } = play(run, still, 6, (seen) => count(seen, 'splashed') > 0);
      expect(count(events, 'splashed'), floor.id).toBe(1);
      expect(count(events, 'hurt') + count(events, 'wrecked')).toBe(0);
      expect(run.car.pose().x).toBeCloseTo(run.spawnPoint().x, 1);
    }
  });

  it('comes back once my car is out of the pit, and not before', () => {
    const { hallFloor } = MANOR;
    const run = onBoard(hallFloor);
    play(run, still, 6);
    expect(said(play(run, still, 6).events, 'mended')).toHaveLength(0);
    const out = play(run, right, 15, () => run.car.pose().x > hallFloor.to + 3);
    const after = play(run, still, 3);
    expect(said([...out.events, ...after.events], 'mended')).toHaveLength(hallFloor.boards.length);
  });

  it('is whole again after a trip back to the flag', () => {
    const { hallFloor } = MANOR;
    const run = onBoard(hallFloor);
    play(run, still, 6);
    run.backToCheckpoint();
    run.car.placeAt({ x: hallFloor.from + 3, y: hallFloor.y + 1 });
    play(run, still, 0.8);
    expect(run.car.pose().y).toBeGreaterThan(hallFloor.y);
  });

  it('creaks under a friend too', () => {
    const { crypt } = MANOR;
    const run = new ExploreRun(bare, EMPTY, defaultTuning(), 'me');
    const friend = (alive: boolean) => [{ id: 'p2', x: crypt.from + 9, y: crypt.y + 0.8, alive: () => alive } as unknown as Prey];
    run.partners = friend(false);
    expect(said(play(run, still, 3).events, 'gaveWay')).toHaveLength(0);
    run.partners = friend(true);
    expect(said(play(run, still, 3).events, 'gaveWay').length).toBeGreaterThan(0);
  });
});

describe('lights', () => {
  it('has a lamp to light every few seconds of the way, and each lights once', () => {
    const run = new ExploreRun(starterFull, EMPTY, defaultTuning(), 'me');
    const lit = said(play(run, right, 200).events, 'lampLit');
    expect(lit.length).toBeGreaterThan(30);
    expect(new Set(lit.map((e) => e.type === 'twist' && e.id)).size).toBe(lit.length);
  });

  it('flashes lightning by the shared clock alone: now and then, and never in a flicker', () => {
    let flashes = 0;
    let before = 0;
    for (let t = 0; t < LIGHTNING.every * 5; t += STEP) {
      const now = lightningAt(t);
      expect(now).toBeGreaterThanOrEqual(0);
      expect(now).toBeLessThanOrEqual(1);
      if (now > 0 && before === 0) flashes++;
      before = now;
    }
    expect(flashes).toBe(5);
  });
});
