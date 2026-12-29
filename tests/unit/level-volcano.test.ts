/**
 * Dino Volcano (level 11), checked without a screen: lava that chases but is
 * always kind, pillars that warn before they fall and always grow back, and
 * a way to the gate and the chest with starter parts.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { DINO_VOLCANO, VOLCANO } from '../../shared/level/dinoVolcano.ts';
import type { LevelData, LevelLava } from '../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { METEOR, meteorAt } from '../../shared/sim/hazards.ts';
import { LAVA, Lava, riseSpeed } from '../../shared/sim/lava.ts';
import { PILLAR, topAt } from '../../shared/sim/pillars.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import type { Prey } from '../../shared/sim/robots/index.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, heli } from '../support/pilots.ts';

const STEP = 1 / 60;
const QUIET: LevelData = { ...DINO_VOLCANO, robots: [], fights: undefined };
const right = (): RunControls => ({ ...NO_CONTROLS, right: true });
const still = (): RunControls => NO_CONTROLS;
const crumbler = VOLCANO.crossings[1]!.stones[0]!;
const steady = VOLCANO.crossings[0]!.stones[1]!;
const pillarAt = (run: ExploreRun, x: number) => run.pillars.pillars.find((p) => topAt(p.top, x) !== null)!;
const count = (events: ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;

function runAt(x: number, y: number, build: Build = bare): ExploreRun {
  const run = new ExploreRun(build, QUIET, defaultTuning(), 'me');
  run.car.placeAt({ x, y });
  return run;
}

function play(run: ExploreRun, controls: () => RunControls, seconds: number, until: (events: ExploreEvent[]) => boolean = () => false) {
  const events: ExploreEvent[] = [];
  let t = 0;
  for (; t < seconds && !run.finished && !until(events); t += STEP) events.push(...run.step(controls(), STEP));
  return { events, seconds: t };
}

describe('getting across', () => {
  it.each([['bare', bare], ['full', starterFull]])('a %s starter car that keeps going reaches the gate and the chest without touching the lava', (_name, build) => {
    const run = new ExploreRun(build, QUIET, defaultTuning(), 'me');
    const { events } = play(run, right, 200);
    expect(run.finished).toBe(true);
    expect(count(events, 'chestTouched')).toBe(1);
    expect(count(events, 'lavaTouched')).toBe(0);
  });

  // The flags past the fences are close to the stones, so the run-up matters, most of all to Player 1's heavier car.
  it.each([['the starter car', starterFull], ["Player 1's car", P1_SAW_CAR]])('%s, starting from a standstill at any flag, can still get to the next', (_name, build) => {
    for (let flag = 0; flag < QUIET.checkpoints.length - 1; flag++) {
      const run = new ExploreRun(build, QUIET, defaultTuning(), 'me', flag);
      const { events } = play(run, right, 40, (seen) => count(seen, 'checkpoint') > 0);
      expect(count(events, 'checkpoint'), QUIET.checkpoints[flag]!.id).toBeGreaterThan(0);
      expect(count(events, 'lavaTouched'), QUIET.checkpoints[flag]!.id).toBe(0);
    }
  });

  it('stands the chest on the tallest pillar, which never crumbles', () => {
    const chest = DINO_VOLCANO.chests[0]!;
    const { tallest, crossings } = VOLCANO;
    expect(chest.x).toBeGreaterThan(tallest.left);
    expect(chest.x).toBeLessThan(tallest.right);
    expect(tallest.crumbles).toBe(false);
    for (const { stones, rimY } of crossings) for (const stone of stones) if (stone !== tallest) expect(stone.top - rimY).toBeLessThan(tallest.top - crossings[2]!.rimY);
  });

  it('has no cap steeper than 25°', () => {
    for (const { id, top } of DINO_VOLCANO.pillars!) {
      for (let i = 1; i < top.length; i++) {
        const [a, b] = [top[i - 1]!, top[i]!];
        expect((Math.atan2(Math.abs(b[1] - a[1]), b[0] - a[0]) * 180) / Math.PI, id).toBeLessThanOrEqual(25);
      }
    }
  });
});

describe('the lava', () => {
  const pool: LevelLava = { id: 'pool', from: 0, to: 50, low: -9, high: -1 };

  it('never reaches a flag, however long you wait', () => {
    for (const { id, from, to, high } of DINO_VOLCANO.lava!) {
      for (const flag of DINO_VOLCANO.checkpoints) if (flag.x >= from && flag.x <= to) expect(flag.y, `${flag.id} in ${id}`).toBeGreaterThan(high + 0.5);
    }
  });

  it('is slow when it is close, and quick when it is far below', () => {
    expect(riseSpeed(0)).toBe(LAVA.slowRise);
    expect(riseSpeed(LAVA.nearGap)).toBe(LAVA.slowRise);
    expect(riseSpeed(20)).toBe(LAVA.fastRise);
    expect(riseSpeed(4)).toBeGreaterThan(LAVA.slowRise);
  });

  it('waits until you come in, says so once, stops below the rim, and sinks when you leave', () => {
    const lava = new Lava([pool]);
    const flow = (seconds: number, car: { x: number; y: number }) => {
      const events = [];
      for (let t = 0; t < seconds; t += STEP) events.push(...lava.step(STEP, car));
      return events;
    };
    expect(flow(5, { x: -5, y: 1 })).toEqual([]);
    expect(lava.pools[0]!.y).toBe(-9);
    expect(flow(60, { x: 10, y: 3 })).toEqual([{ type: 'lavaRising', id: 'pool' }]);
    expect(lava.pools[0]!.y).toBe(-1);
    flow(10, { x: 60, y: 1 });
    expect(lava.pools[0]!.y).toBe(-9);
  });

  it('gives a car that stops in a hollow time to think, then takes it back to the flag, unharmed', () => {
    const hollow = VOLCANO.hollows[0]!;
    const run = runAt((hollow.floorStart + hollow.floorEnd) / 2, hollow.bottom + 1);
    const { events, seconds } = play(run, still, 60, (seen) => count(seen, 'lavaTouched') > 0);
    expect(seconds).toBeGreaterThan(6);
    expect(seconds).toBeLessThan(20);
    expect(events.map((e) => e.type).filter((type) => type !== 'chestTouched')).toEqual(['lavaRising', 'lavaTouched', 'respawned']);
    expect(run.wrecked).toBe(false);
    expect(run.car.pose().x).toBeCloseTo(run.spawnPoint().x, 1);
    for (const lava of run.lava.pools) expect(lava.y).toBe(lava.low);
  });

  it('catches a helicopter that lands in a hollow too', () => {
    const hollow = VOLCANO.hollows[0]!;
    const run = runAt(hollow.floorStart + 10, hollow.bottom + 4, heli);
    expect(count(play(run, still, 20).events, 'lavaTouched')).toBeGreaterThan(0);
  });
});

describe('the pillars', () => {
  it('crack when you land, fall well over a second later, and drop you', () => {
    const run = runAt(crumbler.middle, crumbler.top + 1);
    const landed = play(run, still, 5, (seen) => count(seen, 'pillarCracked') > 0);
    expect(landed.seconds).toBeLessThan(1);
    const { seconds } = play(run, still, 5, (seen) => count(seen, 'pillarFell') > 0);
    expect(seconds).toBeCloseTo(PILLAR.crackSeconds, 1);
    expect(count(play(run, still, 6).events, 'lavaTouched')).toBe(1);
  });

  it('grow back, and hold again', () => {
    const run = runAt(crumbler.middle, crumbler.top + 1);
    const fell = play(run, still, 5, (seen) => count(seen, 'pillarFell') > 0);
    expect(count(fell.events, 'pillarFell')).toBe(1);
    run.car.placeAt({ x: VOLCANO.crossings[1]!.rim - 6, y: VOLCANO.crossings[1]!.rimY + 1 });
    play(run, still, PILLAR.goneSeconds + PILLAR.growSeconds + 0.2);
    expect(pillarAt(run, crumbler.middle).state).toBe('standing');
    run.car.placeAt({ x: crumbler.middle, y: crumbler.top + 1 });
    play(run, still, 1);
    expect(run.car.pose().y).toBeGreaterThan(crumbler.top);
  });

  it('never crack if they are the steady kind', () => {
    const run = runAt(steady.middle, steady.top + 1);
    expect(count(play(run, still, 4).events, 'pillarCracked')).toBe(0);
  });

  it('crack under the other player too', () => {
    const run = new ExploreRun(bare, QUIET, defaultTuning(), 'me');
    const friend = { id: 'p2', x: crumbler.middle, y: crumbler.top + 0.9, alive: () => true } as unknown as Prey;
    run.partners = [friend];
    expect(count(play(run, still, 3).events, 'pillarFell')).toBe(1);
  });
});

describe('the lava bombs', () => {
  const bombs = DINO_VOLCANO.hazards!.meteors!;

  it('never land where a car waits at a flag, or in a valley', () => {
    expect(bombs.length).toBeGreaterThanOrEqual(10);
    for (const bomb of bombs) {
      expect(bomb.lavaBomb, bomb.id).toBe(true);
      for (const flag of DINO_VOLCANO.checkpoints) expect(Math.abs(bomb.x - flag.x), `${bomb.id} near ${flag.id}`).toBeGreaterThan(METEOR.blastRadius + 6);
      for (const { from, to } of DINO_VOLCANO.lava!) expect(bomb.x > from && bomb.x < to, bomb.id).toBe(false);
    }
  });

  it('mark the ground for over a second before they fall, and come over the top of an arc', () => {
    const bomb = bombs[0]!;
    const run = runAt(bomb.x - 10, groundBelow(new ExploreRun(bare, QUIET, defaultTuning(), 'me').world, bomb.x - 10, 20, 60)! + 1);
    play(run, still, 5, (seen) => count(seen, 'meteorWarning') > 0);
    const { seconds, events } = play(run, still, 5, (seen) => count(seen, 'meteorLanded') > 0);
    expect(seconds).toBeCloseTo(METEOR.shadowSeconds + METEOR.fallSeconds, 1);
    expect(METEOR.shadowSeconds).toBeGreaterThan(1);
    expect(events.find((e) => e.type === 'meteorLanded')).toMatchObject({ hit: false });
    const half = meteorAt({ id: 'b', x: 0, groundY: 0, lavaBomb: true, state: 'falling', timer: METEOR.fallSeconds / 2 });
    expect(half.y).toBeGreaterThan(METEOR.fromY * 0.7);
  });
});
