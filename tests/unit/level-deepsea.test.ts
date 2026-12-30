/**
 * Deep Sea (level 6), checked without a screen: every body gets to the gate
 * whatever the shared clock says, nobody is ever stuck, the chest in the
 * sunken ship is for whoever stops in the bubbles, and jellyfish are fair.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { DEEP_SEA, SEA_PLACES } from '../../shared/level/deepSea.ts';
import { levelInfo } from '../../shared/level/levels.ts';
import type { LevelData, LevelJelly } from '../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { JELLY, jellyAt } from '../../shared/sim/sea.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, P2_SAW_FLYER, heli, walker, fly } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const QUIET: LevelData = { ...DEEP_SEA, robots: [], fights: undefined };
const sea = DEEP_SEA.sea!;
const shipJet = sea.jets.find((jet) => jet.stopToRide)!;
/** Alone the clock starts at 0; together it's the server's. The odd parts of a second catch jets and jellyfish at different moments. */
const CLOCKS = [0, 1.8e9 + 3.3, 1.8e9 + 5.1];
const BODIES: [string, Build][] = [['bare car', bare], ['starter car', starterFull], ['heavy car', heavyOneEngine], ['walker', walker], ['helicopter', heli], ["Player 1's car", P1_SAW_CAR], ["Player 2's flyer", P2_SAW_FLYER]];

/** Holds right. A helicopter keeps low, and climbs for what's in front of it. */
function onward(run: ExploreRun): RunControls {
  const { x, y } = run.car.pose();
  const ahead = Math.max(...[0, 2, 4].map((d) => groundBelow(run.world, x + d, y + 4, 40) ?? -99));
  return { ...NO_CONTROLS, right: true, ...fly(run.car.rotor !== null && y - ahead < 1.8) };
}

/** Lets go in the bubbles under the ship until they've carried it up. */
function forTheChest(run: ExploreRun): RunControls {
  const { x, y } = run.car.pose();
  const waiting = !run.isChestOpen('sunken-ship') && Math.abs(x - shipJet.x) < 3 && y < shipJet.top - 1.5;
  return { ...onward(run), right: !waiting };
}

interface Trip {
  run: ExploreRun;
  events: ExploreEvent[];
  seconds: number;
  /** The longest it went without getting any further. */
  halt: number;
  stuck: number;
}

function drive(run: ExploreRun, controls: (run: ExploreRun) => RunControls, seconds: number): Trip {
  const events: ExploreEvent[] = [];
  let [t, best, still, halt, stuck] = [0, run.car.pose().x, 0, 0, 0];
  for (; t < seconds && !run.finished; t += STEP) {
    if (run.stuck) {
      stuck++;
      run.backToCheckpoint();
    }
    events.push(...run.step(controls(run), STEP));
    const { x } = run.car.pose();
    still += STEP;
    if (x > best + 0.5) [best, still] = [x, 0];
    halt = Math.max(halt, still);
  }
  return { run, events, seconds: t, halt, stuck };
}

function start(build: Build, clock = 0, level = QUIET): ExploreRun {
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  run.keepTime(clock);
  return run;
}

/** The lowest it drifts. */
function lowest({ motion }: LevelJelly): { x: number; y: number } {
  if (motion.kind !== 'shuttle') throw new Error('jellyfish go up and down');
  const [x, y] = motion.stops[0]!;
  return { x, y };
}

const count = (events: ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;

describe('the shape of Deep Sea', () => {
  it('has one chest, in the sunken ship, with the prize it promises', () => {
    expect(levelInfo('deep-sea').prize).toBe('Propeller');
    expect(DEEP_SEA.chests.map((c) => c.part)).toEqual(['propeller']);
    expect(Math.abs(DEEP_SEA.chests[0]!.x - sea.ship.x)).toBeLessThan(sea.ship.length / 2);
    expect(DEEP_SEA.chests[0]!.y).toBe(sea.ship.y);
  });

  it('has a flag at least every 100 m', () => {
    const xs = [...DEEP_SEA.checkpoints.map((c) => c.x), DEEP_SEA.gate!.x];
    xs.slice(1).forEach((x, i) => expect(x - xs[i]!).toBeLessThanOrEqual(100));
  });

  it('keeps jets, currents and jellyfish out of every fight', () => {
    for (const { back, x } of DEEP_SEA.fights!) {
      const inside = (at: number) => at > back && at < x;
      for (const jet of sea.jets) expect(inside(jet.x - jet.width / 2) || inside(jet.x + jet.width / 2), jet.id).toBe(false);
      for (const { from, to, id } of sea.currents) expect(inside(from) || inside(to) || (from < back && to > x), id).toBe(false);
      for (const jelly of sea.jellies) expect(inside(lowest(jelly).x), jelly.id).toBe(false);
    }
  });

  it("lets nobody be zapped at a flag, or by a jellyfish that's in the road all the time", () => {
    for (const jelly of sea.jellies) {
      const { x, y } = lowest(jelly);
      for (const flag of DEEP_SEA.checkpoints) {
        expect(Math.abs(flag.x - x), `${jelly.id} by ${flag.id}`).toBeGreaterThan(JELLY.reach + 1.5);
      }
      const road = groundBelow(start(bare).world, x, y, 30)!;
      const clear = [...Array(1200).keys()].filter((i) => jellyAt(jelly, i / 60).y - road - 0.85 > JELLY.reach);
      expect(clear.length, jelly.id).toBeGreaterThan(300);
    }
  });
});

describe('getting to the gate', () => {
  const trips = BODIES.flatMap(([name, build]) => CLOCKS.map((clock) => [name, clock, build] as const));

  it.each(trips)('%s, clock at %f: never stuck, never waiting long', (_name, clock, build) => {
    const { run, stuck, halt, events, seconds } = drive(start(build, clock), onward, 240);
    expect(run.finished).toBe(true);
    expect(stuck).toBe(0);
    expect(halt).toBeLessThan(6);
    expect(count(events, 'wrecked')).toBe(0);
    expect(seconds).toBeGreaterThan(70);
  });

  it.each(trips)('%s, clock at %f: gets the chest by stopping in the bubbles', (_name, clock, build) => {
    const { run, stuck } = drive(start(build, clock), forTheChest, 260);
    expect(run.isChestOpen('sunken-ship')).toBe(true);
    expect(run.finished).toBe(true);
    expect(stuck).toBe(0);
  });

  it('driving straight past misses the chest, but not for good: you can turn round for it', () => {
    const run = start(starterFull);
    const past = shipJet.x + 25;
    const there = drive(run, (r) => ({ ...onward(r), right: r.car.pose().x < past }), 60);
    expect(there.run.isChestOpen('sunken-ship')).toBe(false);
    drive(run, (r) => {
      const { x, y } = r.car.pose();
      return y > sea.ship.y - 0.5 ? { ...NO_CONTROLS, right: true } : { ...NO_CONTROLS, left: x > shipJet.x + 1 };
    }, 40);
    expect(run.isChestOpen('sunken-ship')).toBe(true);
  });

  it('put down anywhere on the road, everyone can still drive on', () => {
    for (const build of [bare, walker]) {
      for (let x = 6; x < DEEP_SEA.gate!.x - 12; x += 13) {
        // Not with its nose inside a ledge.
        if (DEEP_SEA.walls.some(([a]) => a[0] > x - 3 && a[0] < x + 3)) continue;
        const run = start(build);
        run.car.placeAt({ x, y: groundBelow(run.world, x, 30, 60)! + 1 });
        const { stuck } = drive(run, onward, 12);
        expect(stuck, `from ${x}`).toBe(0);
        expect(run.car.pose().x, `from ${x}`).toBeGreaterThan(x + 15);
      }
    }
  });
});

describe('how it feels', () => {
  function topSpeed(build: Build): number {
    const run = start(build);
    // Along the bottom of the fourth fight: long, flat and still.
    const { x, y } = DEEP_SEA.checkpoints.find((c) => c.id === 'over-the-trench')!;
    run.car.placeAt({ x, y: y + 1 });
    drive(run, onward, 5);
    return run.car.pose().vx;
  }

  it('is slow, and much the same for a car, a walker and a helicopter', () => {
    const car = topSpeed(starterFull);
    expect(car).toBeGreaterThan(5);
    expect(car).toBeLessThan(10);
    for (const build of [walker, heli]) {
      expect(topSpeed(build)).toBeGreaterThan(car * 0.5);
      expect(topSpeed(build)).toBeLessThan(car * 1.5);
    }
  });

  it('falls gently: off the highest cliff nobody is hurt or turned over', () => {
    for (const [name, build] of BODIES) {
      const run = start(build);
      const cliff = SEA_PLACES.river.start;
      run.car.placeAt({ x: cliff - 8, y: groundBelow(run.world, cliff - 8, 30, 60)! + 1 });
      let most = 0;
      drive(run, (r) => {
        most = Math.max(most, Math.abs(r.car.pose().angle));
        return { ...NO_CONTROLS, right: true };
      }, 7);
      expect(run.car.pose().x, name).toBeGreaterThan(cliff + 5);
      expect(most, name).toBeLessThan(1.1);
    }
  });
});

describe('jellyfish on the road', () => {
  it('never catch a driver who waits for them to finish', () => {
    for (const build of [bare, walker]) {
      for (const clock of CLOCKS) {
        const run = start(build, clock);
        const { events } = drive(run, (r) => {
          const { x, y } = r.car.pose();
          const { time } = r.movers;
          const danger = sea.jellies.some((jelly) => {
            const at = jellyAt(jelly, time);
            const ahead = at.x - x;
            return ahead > 0 && ahead < 7 && Math.abs(at.y - y) < 7 && at.phase !== 'calm';
          });
          return danger ? { ...NO_CONTROLS, left: r.car.pose().vx > 1 } : onward(r);
        }, 300);
        expect(run.finished).toBe(true);
        expect(events.filter((e) => e.type === 'jellyZapped' && e.hit).length).toBeLessThanOrEqual(1);
      }
    }
  });
});
