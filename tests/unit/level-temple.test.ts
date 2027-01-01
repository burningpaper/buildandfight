/**
 * Lost Temple (level 14), checked without a screen: boulders that always warn
 * and can always be outrun, one hit when they catch you, pits that only ever
 * put you back, and the same boulder in the same place on everybody's device.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { LOST_TEMPLE, TEMPLE } from '../../shared/level/world2/lostTemple.ts';
import { parseClient } from '../../shared/protocol.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { topNear } from '../../shared/sim/movers.ts';
import { BOULDER, boulderAt, endsAt, gateDown, launchFor, stopsAt } from '../../shared/sim/twists/boulder.ts';
import { TempleTwist } from '../../shared/sim/twists/lostTemple.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { Party } from '../support/pair.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, P2_SAW_FLYER, fly, heli, walker } from '../support/pilots.ts';
import { STEP, play } from '../support/play.ts';
import { climbs } from '../support/towerPilots.ts';

const { chases, pits } = LOST_TEMPLE.temple!;
const QUIET: LevelData = { ...LOST_TEMPLE, robots: [], fights: undefined };
const TALL: Build = { parts: { middle: 'cabin', cabinRoof: 'engine', rearDeck: 'engine', bonnet: 'cannon', nose: 'armour', rearAxle: 'wheel', frontAxle: 'wheel' }, springs: { rearAxle: true, frontAxle: true } };
const on = (axles: 'monster' | 'tracks', build: Build = starterFull): Build => ({ ...build, parts: { ...build.parts, rearAxle: axles, frontAxle: axles } });

/** Holds right the whole way, and a helicopter keeps a couple of metres up. */
const onwards = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, right: true, ...fly(run.car.rotor !== null && climbs(run, 2)) });
const still = (): RunControls => NO_CONTROLS;
const told = (events: readonly ExploreEvent[], what: string) => events.filter((event) => event.type === 'twist' && event.what === what).length;
const count = (events: readonly ExploreEvent[], type: ExploreEvent['type']) => events.filter((event) => event.type === type).length;
const bouldersOf = (run: ExploreRun) => (run.twist as TempleTwist).boulders;
const flagBefore = (x: number) => QUIET.checkpoints.filter((flag) => flag.x < x).length - 1;

function runAt(x: number, build: Build = bare, level = QUIET): ExploreRun {
  const run = new ExploreRun(build, level, defaultTuning(), 'me', flagBefore(x));
  const chain = level.chains.find(({ points }) => points.length > 4 && points[0]![0] < x && points.at(-1)![0] > x)!;
  run.car.placeAt({ x, y: topNear(chain.points, x) + 1 });
  return run;
}

/** Drives in under a boulder and stops a little way on, so that it catches you. */
function getCaught(build: Build): { run: ExploreRun; events: ExploreEvent[] } {
  const { trigger } = chases[0]!;
  const run = runAt(trigger - 8, build);
  const controls = () => ({ ...NO_CONTROLS, right: run.car.pose().x < trigger + 10 });
  const { events } = play(run, controls, 20, (seen) => told(seen, 'caught') > 0);
  return { run, events };
}

const EVERYBODY: [string, Build][] = [
  ['a bare car', bare], ['the starter car', starterFull], ['a heavy car', heavyOneEngine], ["Player 1's car", P1_SAW_CAR], ['a tall car', TALL],
  ['a walker', walker], ['a tall walker', switchBody(TALL, 'walker')], ['a helicopter', heli], ["Player 2's flyer", P2_SAW_FLYER],
  ['monster wheels', on('monster')], ['tank tracks', on('tracks')],
];

describe('outrunning the boulders', () => {
  it.each(EVERYBODY)('%s that keeps going gets to the gate, and is never caught', (_name, build) => {
    const run = new ExploreRun(build, QUIET, defaultTuning(), 'me');
    const { events } = play(run, onwards, 200);
    expect(run.finished).toBe(true);
    expect(told(events, 'rumble')).toBe(3);
    expect(told(events, 'caught')).toBe(0);
    expect(told(events, 'spikes')).toBe(0);
    // A helicopter skimming along at a couple of metres gets the prize too.
    expect(count(events, 'chestTouched')).toBe(1);
  });

  it.each([['the starter car', starterFull], ["Player 1's car", P1_SAW_CAR], ['a walker', walker], ['a helicopter', heli], ['tank tracks', on('tracks')]])('%s, from a standstill at any flag, gets to the next', (_name, build) => {
    for (let flag = 0; flag < QUIET.checkpoints.length - 1; flag++) {
      const { id } = QUIET.checkpoints[flag]!;
      const { events } = play(new ExploreRun(build, QUIET, defaultTuning(), 'me', flag), onwards, 40, (seen) => count(seen, 'checkpoint') > 0);
      expect(count(events, 'checkpoint'), id).toBeGreaterThan(0);
      expect(told(events, 'spikes') + told(events, 'caught'), id).toBe(0);
    }
  });

  it('the chest is by the idol, two thirds along, and holds the tank tracks', () => {
    const [chest] = LOST_TEMPLE.chests;
    expect(chest!.part).toBe('tracks');
    expect(chest!.x - TEMPLE.idol.start).toBeLessThan(30);
    expect(chest!.x / LOST_TEMPLE.gate!.x).toBeCloseTo(2 / 3, 1);
  });
});

describe('a boulder', () => {
  const [first, second, third] = chases as [(typeof chases)[0], (typeof chases)[0], (typeof chases)[0]];

  it.each(chases.map((chase) => [chase.id, chase] as const))('rumbles on its ledge for more than a second before it lands (%s)', (_id, chase) => {
    for (const speed of [3, 9, 14]) {
      const launch = launchFor(chase, 100, chase.trigger, speed);
      expect(launch.rumble).toBeGreaterThanOrEqual(1.3);
      expect(boulderAt(chase, launch, 100.1).phase).toBe('rumbling');
      expect(boulderAt(chase, launch, 100 + launch.rumble + 0.1).phase).toBe('rolling');
    }
  });

  it('comes to an end at a doorway, or down a pit, and then another is ready', () => {
    for (const chase of chases) {
      const launch = launchFor(chase, 0, chase.trigger, 12);
      const end = endsAt(chase, launch);
      const gone = boulderAt(chase, launch, end + 0.1);
      expect(gone.phase).toBe('gone');
      expect(gone.x).toBeCloseTo(stopsAt(chase), 1);
      expect(boulderAt(chase, launch, end + BOULDER.restSeconds + 0.1).phase).toBe('resting');
    }
    expect(boulderAt(second, launchFor(second, 0, second.trigger, 12), endsAt(second, launchFor(second, 0, second.trigger, 12)) - 0.3).phase).toBe('sinking');
  });

  it('drops each gate just ahead of it, and smashes it', () => {
    const launch = launchFor(third, 0, third.trigger, 12);
    for (const gate of third.gates) {
      let shut = 0;
      for (let t = 0; t < endsAt(third, launch); t += STEP) {
        const down = gateDown(third, launch, gate, t);
        if (down !== null) shut = Math.max(shut, down);
        if (boulderAt(third, launch, t).x > gate) expect(down).toBeNull();
      }
      expect(shut).toBe(1);
    }
  });

  it('catches somebody who stops: one hit and a shove, no wreck, and then it is in pieces', () => {
    const { run, events } = getCaught(starterFull);
    expect(told(events, 'caught')).toBe(1);
    expect(run.wrecked).toBe(false);
    const left = run.health.value;
    expect(left).toBeGreaterThanOrEqual(75);
    expect(left).toBeLessThan(100);
    expect(run.car.pose().vx).toBeGreaterThan(3);
    const after = play(run, still, 20).events;
    expect(told(after, 'caught')).toBe(0);
    expect(run.health.value).toBeGreaterThanOrEqual(left);
  });

  it.each([['a car', starterFull], ['a walker', walker], ['a helicopter', heli]])('rolls by over %s hiding in a dip', (_name, build) => {
    const [dip] = second.dips;
    const middle = (dip!.from + dip!.to) / 2;
    const run = runAt(second.trigger - 8, build);
    const hide = () => {
      const { x } = run.car.pose();
      return { ...NO_CONTROLS, right: x < middle - 2, ...fly(run.car.rotor !== null && x < dip!.from && climbs(run, 2)) };
    };
    const { events } = play(run, hide, 40, () => bouldersOf(run)[1]!.now.phase === 'gone');
    expect(bouldersOf(run)[1]!.now.x).toBeCloseTo(stopsAt(second), 1);
    expect(told(events, 'caught')).toBe(0);
  });

  it('only nudges somebody who runs into the back of it', () => {
    const run = runAt(first.trigger - 8);
    const { events } = play(run, () => ({ ...NO_CONTROLS, right: run.car.pose().x < first.trigger + 1 || bouldersOf(run)[0]!.now.phase === 'rolling' }), 20, (seen) => told(seen, 'smashed') > 0);
    expect(told(events, 'smashed')).toBe(1);
    expect(run.health.value).toBe(100);
  });

  it('never has a fight, a robot or a fence in its passage, nor the next flag just behind it', () => {
    for (const { id, trigger, path } of chases) {
      const end = path.at(-1)![0];
      for (const robot of LOST_TEMPLE.robots) expect(robot.x < trigger - 15 || robot.x > end + 15, `${robot.id} and ${id}`).toBe(true);
      for (const fight of LOST_TEMPLE.fights!) expect(fight.x < trigger || fight.back > end, `${fight.id} and ${id}`).toBe(true);
      for (const flag of LOST_TEMPLE.checkpoints) expect(Math.abs(flag.x - trigger), `${flag.id} and ${id}`).toBeGreaterThan(15);
    }
  });
});

describe('the spike pits', () => {
  // Most cars are long enough to hang across a small one, going nowhere. That counts as falling in.
  it.each([['a bare car', bare], ['the starter car', starterFull], ['a walker', walker], ['a helicopter', heli]])('put %s that stops over one back at the last flag, unharmed', (_name, build) => {
    for (const { id, from, to } of pits) {
      const run = runAt(from - 4, build);
      run.car.placeAt({ x: (from + to) / 2, y: pits.find((pit) => pit.id === id)!.y + 0.6 });
      const { events } = play(run, still, 8, (seen) => told(seen, 'spikes') > 0);
      expect(told(events, 'spikes'), id).toBe(1);
      expect(count(events, 'respawned'), id).toBe(1);
      expect(run.health.value, id).toBe(100);
      expect(run.wrecked, id).toBe(false);
      expect(run.car.pose().x, id).toBeCloseTo(run.spawnPoint().x, 1);
    }
  });

  it('catch a helicopter that comes down in one', () => {
    const pit = pits[0]!;
    const run = runAt(pit.from - 3, heli);
    run.car.placeAt({ x: (pit.from + pit.to) / 2, y: pit.y + 3 });
    expect(told(play(run, still, 10).events, 'spikes')).toBe(1);
  });
});

describe('playing together', () => {
  const { trigger } = chases[2]!;
  const flag = flagBefore(trigger);

  function party(builds: readonly Build[]): Party {
    const all = new Party(QUIET, builds, builds.map(() => flag));
    for (const device of all.devices) device.play = onwards;
    return all;
  }

  it('has the boulder in the same place for all three, and a car, a walker and a helicopter all get away', () => {
    const all = party([starterFull, walker, heli]);
    let compared = 0;
    for (let t = 0; t < 25; t += STEP) {
      all.play(STEP);
      const [one, ...others] = all.devices.map(({ run }) => bouldersOf(run)[2]!.now);
      if (one!.phase !== 'rolling' || one!.rolled < 3) continue;
      for (const other of others) {
        expect(Math.abs(other.x - one!.x)).toBeLessThan(0.5);
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(300);
    for (const { seen } of all.devices) expect(told(seen, 'caught')).toBe(0);
  });

  it('goes by the earlier of two who set it off at once', () => {
    const all = party([starterFull, starterFull]);
    all.play(8);
    const [one, two] = all.devices.map(({ run }) => bouldersOf(run)[2]!.launch!);
    expect(one).toEqual(two);
  });

  it('is in pieces for everybody once it has caught somebody', () => {
    const all = party([starterFull, starterFull]);
    all.devices[1]!.play = (run) => ({ ...NO_CONTROLS, right: run.car.pose().x < trigger + 10 });
    all.play(20, () => told(all.devices[1]!.seen, 'caught') > 0);
    expect(told(all.devices[1]!.seen, 'caught')).toBe(1);
    all.play(0.1);
    for (const { run } of all.devices) expect(bouldersOf(run)[2]!.now.phase).toBe('gone');
    expect(all.devices[0]!.run.health.value).toBe(100);
  });

  it('turns away anything but a short list of numbers', () => {
    const run = new ExploreRun(bare, QUIET, defaultTuning(), 'me');
    const move = { ...run.car.pose(), place: 'level', level: 'lost-temple', health: 100, ...run.asSeen(), sentAt: 0, aims: [], shots: [], firing: false, wheels: [] };
    const heard = (state: object) => parseClient(JSON.stringify({ t: 'move', state })) !== null;
    expect(heard(move)).toBe(true);
    expect(heard({ ...move, twist: [0, 12.5, 1.3, 12, 0] })).toBe(true);
    for (const twist of ['rumble', [NaN], ['1'], Array.from({ length: 17 }, () => 1)]) expect(heard({ ...move, twist })).toBe(false);
  });
});

describe('tank tracks, the prize', () => {
  it('hardly move when a boulder hits them', () => {
    const shoved = (build: Build) => getCaught(build).run.car.pose().vx;
    expect(shoved(on('tracks'))).toBeLessThan(shoved(starterFull) * 0.6);
  });

  it('hardly move when a Rumbleball rams them', () => {
    const level: LevelData = { ...QUIET, robots: [{ ...LOST_TEMPLE.robots.find(({ kind }) => kind === 'rumbleball')!, x: 20 }] };
    const furthest = (build: Build) => {
      const run = runAt(8, build, level);
      play(run, still, 1);
      const from = run.car.pose().x;
      let most = 0;
      play(run, () => {
        most = Math.max(most, Math.abs(run.car.pose().x - from));
        return NO_CONTROLS;
      }, 6);
      expect(run.health.value).toBeLessThan(100);
      return most;
    };
    expect(furthest(on('tracks'))).toBeLessThan(furthest(starterFull) * 0.6);
  });
});
