/**
 * The Mothership (level 21), checked without a screen: everybody gets through
 * every hall with starter parts, on the floor and on the ceiling, and nobody
 * is ever hurt coming down, or left up there.
 */
import { describe, expect, it } from 'vitest';
import { mothershipWords } from '../../client/src/game/twistWords/mothership.ts';
import type { Build } from '../../shared/build.ts';
import { SHAFT } from '../../shared/level/sections/ceilings.ts';
import type { LevelData, LevelUpsideDown } from '../../shared/level/types.ts';
import { MOTHERSHIP, SHIP } from '../../shared/level/world2/mothership.ts';
import { fit } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { ceilingAbove } from '../../shared/sim/robots/ceiling.ts';
import { padCharge, padLit } from '../../shared/sim/upsideDown.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { GROUP_OF } from '../../shared/weaponStrengths.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, fly, heli, walker } from '../support/pilots.ts';
import { play } from '../support/play.ts';
import { climbs } from '../support/towerPilots.ts';
import { ALL_SORTS, toldIn } from '../support/twistRun.ts';

const LEVEL = MOTHERSHIP!;
const QUIET: LevelData = { ...LEVEL, robots: [], fights: undefined };
const HALLS = LEVEL.upsideDowns!;
const PADS = HALLS.flatMap((hall) => hall.pads.map((pad) => ({ hall, pad })));
/** The furthest anything travels along while it floats across, metres. */
const FLOATS_M = 13;

const still = (): RunControls => NO_CONTROLS;
const right = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, right: true, ...(run.car.rotor ? fly(climbs(run, 2)) : {}) });
const count = (events: ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;
const start = (build: Build, flag = 0, level = QUIET) => new ExploreRun(build, level, defaultTuning(), 'me', flag);

describe('getting through', () => {
  it.each(Object.entries({ ...ALL_SORTS, "Player 1's car": P1_SAW_CAR }))('%s that only holds Right reaches the gate unhurt, whenever it sets off', (_name, build) => {
    for (const wait of [0, 1.7, 3.4]) {
      const run = start(build);
      play(run, still, wait);
      const { events } = play(run, right, 300);
      expect(run.finished, `after ${wait} s`).toBe(true);
      expect(count(events, 'wrecked') + count(events, 'hurt')).toBe(0);
      expect(count(events, 'dropped')).toBeLessThanOrEqual(1);
      expect(run.car.down).toBe(1);
      expect(toldIn(events)).toContain('gravityUp');
    }
  });

  it.each(Object.entries({ 'a bare car': bare, 'the starter car': starterFull, 'a heavy car': heavyOneEngine, 'a walking robot': walker, 'a helicopter': heli }))('%s, from a standstill at any flag and at any moment, gets to the next', (_name, build) => {
    for (let flag = 0; flag < QUIET.checkpoints.length - 1; flag++) {
      for (const wait of [0, 1.3, 2.7, 4]) {
        const run = start(build, flag);
        play(run, still, wait);
        const { events } = play(run, right, 45, (seen) => count(seen, 'checkpoint') > 0);
        expect(count(events, 'checkpoint'), `${QUIET.checkpoints[flag]!.id} after ${wait} s`).toBeGreaterThan(0);
      }
    }
  });

  it('holds the prize chest about two thirds along', () => {
    const [chest] = LEVEL.chests;
    expect(chest!.part).toBe('flip');
    expect(chest!.x / LEVEL.gate!.x).toBeGreaterThan(0.58);
    expect(chest!.x / LEVEL.gate!.x).toBeLessThan(0.72);
  });
});

describe('the pads', () => {
  const surface = (x: number, on: 'floor' | 'ceiling', { pads: [pad] }: LevelUpsideDown) => {
    const { world } = start(bare);
    const middle = HALLS.find((hall) => x > hall.from && x < hall.to)!.pads.find((p) => p.on === 'floor')!.y + 4;
    expect(pad).toBeDefined();
    return on === 'floor' ? groundBelow(world, x, middle, 6) : ceilingAbove(world, x, middle, 6);
  };

  it('have a ceiling over every one that takes you up, and a floor under every one that brings you down, as far on as you float', () => {
    for (const { hall, pad } of PADS) {
      const other = pad.on === 'floor' ? 'ceiling' : 'floor';
      for (let along = 0; along <= FLOATS_M; along++) {
        // A gap in a ceiling is no more than a jump: you float on over it.
        const there = [0, 2, 4].some((further) => surface(pad.x + along + further, other, hall) !== null);
        expect(there, `${pad.id}, ${along} m on`).toBe(true);
      }
    }
  });

  it('always bring you down before the end of a hall, and before a shut fence', () => {
    for (const hall of HALLS) {
      const last = Math.max(...hall.pads.filter((pad) => pad.on === 'ceiling' && !pad.beat).map(({ x }) => x));
      expect(hall.to - last).toBeGreaterThan(FLOATS_M);
      for (const fight of LEVEL.fights!.filter(({ x }) => x > hall.from && x < hall.to)) {
        const before = hall.pads.filter((pad) => pad.on === 'ceiling' && !pad.beat && pad.x < fight.x && pad.x > fight.x - 20);
        expect(before.length, fight.id).toBe(1);
      }
    }
  });

  it('let whoever has come down go up again before every shaft', () => {
    for (const { from } of LEVEL.drops!) {
      expect(PADS.some(({ pad }) => pad.on === 'floor' && !pad.beat && pad.x < from - FLOATS_M && pad.x > from - 30)).toBe(true);
    }
  });

  it('that blink are lit half the time, and say how long there is to go', () => {
    const { pad } = PADS.find((one) => one.pad.beat)!;
    const seen: boolean[] = [];
    for (let t = 0; t < 10; t += 0.01) {
      seen.push(padLit(pad, t));
      expect(padCharge(pad, t)).toBeGreaterThanOrEqual(0);
      expect(padCharge(pad, t)).toBeLessThanOrEqual(1);
    }
    expect(seen.filter(Boolean).length / seen.length).toBeCloseTo(0.5, 1);
  });

  it('that blink let you choose: over when lit, straight on when dark', () => {
    const { crossroads } = SHIP;
    const pad = crossroads.pads[0]!;
    const ways = new Set<number>();
    for (let wait = 0; wait < 5; wait += 0.5) {
      const run = start(starterFull);
      run.car.placeAt({ x: pad.x - 10, y: pad.y + 1 });
      play(run, still, wait);
      play(run, right, 10, () => run.car.pose().x > pad.x + 6);
      ways.add(run.car.down);
    }
    expect([...ways].sort()).toEqual([-1, 1]);
  });
});

describe('the shafts', () => {
  it('put whoever falls in back at the flag, unharmed', () => {
    for (const { from, to, y } of LEVEL.drops!) {
      const run = start(starterFull);
      run.car.placeAt({ x: (from + to) / 2, y: y + SHAFT.fallenM + 1 });
      const { events } = play(run, still, 6, (seen) => count(seen, 'dropped') > 0);
      expect(count(events, 'dropped')).toBe(1);
      expect(count(events, 'hurt') + count(events, 'wrecked')).toBe(0);
      expect(run.car.down).toBe(1);
    }
  });
});

describe('who lives there', () => {
  it('is a bit of everybody, flyers most, and Saucerers the most of those', () => {
    const groups = new Map<string, number>();
    const kinds = new Map<string, number>();
    for (const { kind } of LEVEL.robots) {
      groups.set(GROUP_OF[kind], (groups.get(GROUP_OF[kind]) ?? 0) + 1);
      kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    }
    expect(groups.size).toBe(4);
    expect(Math.max(...groups.values())).toBe(groups.get(GROUP_OF.saucerer));
    expect(Math.max(...kinds.values())).toBe(kinds.get('saucerer'));
  });

  it('has robots on the ceiling in every hall with a fight', () => {
    for (const hall of HALLS.filter(({ from, to }) => LEVEL.fights!.some(({ x }) => x > from && x < to))) {
      expect(LEVEL.robots.some((robot) => robot.ceiling && robot.x > hall.from && robot.x < hall.to), hall.id).toBe(true);
    }
  });
});

describe('nowhere to hide', () => {
  it('on the ceiling of a fight, the pack gets whoever stays there, guns or no guns', () => {
    for (const fight of LEVEL.fights!) {
      const hall = HALLS.find(({ from, to }) => fight.x > from && fight.x < to);
      if (!hall) continue;
      const alone = { ...LEVEL, robots: LEVEL.robots.filter((r) => fight.robots.includes(r.id)), fights: [fight] };
      for (const x of [fight.back + 15, fight.x - 30, fight.x - 8]) {
        const run = start(bare, 0, alone);
        run.car.placeAt({ x, y: fight.y + 5 });
        run.car.turnOver(-1);
        run.robots.hit(fight.robots[0]!, 1);
        const { events } = play(run, still, 25, (seen) => count(seen, 'hurt') > 0);
        expect(count(events, 'hurt'), `${fight.id} at ${Math.round(x - hall.from)}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('the other prizes, on a ceiling', () => {
  const upOn = (build: Build, level: LevelData) => {
    const run = start(build, 0, level);
    run.car.placeAt({ x: SHIP.dormitory.at(8), y: 1.3 });
    play(run, right, 1.2);
    play(run, still, 2);
    expect(run.car.down).toBe(-1);
    return run;
  };

  it('the helper bot flies under its vehicle, not inside the roof, and still zaps', () => {
    const run = upOn(fit(starterFull, 'helper', 'cabinRoof'), { ...LEVEL, fights: undefined, robots: LEVEL.robots.filter(({ ceiling, x }) => ceiling && x > SHIP.dormitory.from && x < SHIP.dormitory.to) });
    expect(run.gadgetsShown().helper![1]).toBeLessThan(-2);
    const { events } = play(run, right, 5);
    expect(events.some((e) => e.type === 'gadget' && e.what === 'zap')).toBe(true);
  });

  it('the rewind button winds a wreck on the ceiling back to somewhere on the floor, the right way up', () => {
    for (const [body, seconds] of [[starterFull, 0], [starterFull, 9], [walker, 0], [heli, 0]] as const) {
      const run = upOn(fit(body, 'rewind', 'cabinRoof'), QUIET);
      play(run, still, seconds);
      const events = [...run.hurt({ amount: 999, from: run.car.at(), shieldBlocks: false }), ...play(run, still, 3).events];
      expect(events.some((e) => e.type === 'gadget' && e.what === 'rewound')).toBe(true);
      expect(run.wrecked).toBe(false);
      expect(run.car.down).toBe(1);
      expect(run.car.at().y).toBeLessThan(4);
      expect(Math.abs(run.car.lean())).toBeLessThan(0.3);
    }
  });

  it('the battering ram knocks whoever it meets', () => {
    const run = upOn(fit(starterFull, 'ram', 'nose'), { ...LEVEL, fights: undefined, robots: LEVEL.robots.filter(({ id, x }) => id.startsWith('zipbug') && x > SHIP.dormitory.from && x < SHIP.dormitory.to) });
    const { events } = play(run, (r) => ({ ...right(r), boost: true }), 6);
    expect(events.some((e) => e.type === 'gadget' && e.what === 'rammed')).toBe(true);
  });
});

describe('what it says', () => {
  it('has words for everything the ship can tell, before the first of each', () => {
    const run = start(starterFull);
    const { events } = play(run, right, 300);
    const told = toldIn(events);
    expect(told).toEqual(expect.arrayContaining(['padAhead', 'gravityUp', 'gravityDown', 'blinkingAhead', 'shaftAhead']));
    expect(told.indexOf('padAhead')).toBeLessThan(told.indexOf('gravityUp'));
    for (const what of new Set([...told, 'gravityLost'])) expect(mothershipWords[what], what).toBeDefined();
  });
});
