/**
 * Train Yard (level 5), checked without a screen: there's always a train to
 * catch, riding one is safe, the arms and low bridges warn and can be dodged,
 * and everyone can reach the chest and the gate, whatever time the clock says.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { levelInfo } from '../../shared/level/levels.ts';
import { isBuilt } from '../../shared/level/registry.ts';
import { TRAIN_YARD, YARD } from '../../shared/level/trainYard.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { motionAt } from '../../shared/sim/movers.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { LOW_BRIDGE, SIGNAL, armAt } from '../../shared/sim/signals.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { FENCED, P1_SAW_CAR, P2_SAW_FLYER, brawler, flyingBrawler, heli, LOW_M, walker, fly } from '../support/pilots.ts';
import { chestSeeker, patient } from '../support/trainPilot.ts';
import { STEP } from '../support/play.ts';

const LEVEL = TRAIN_YARD;
/** Just the road, the trains and what hangs over them. */
const QUIET: LevelData = { ...LEVEL, robots: [], fights: undefined };
/** Alone the clock starts at nought; together it's the server's, which is a very large number. */
const CLOCKS = [0, 3.7, 11.1, 1_800_000_005.3];

type Player = (run: ExploreRun) => RunControls;
const WHEELS_AND_LEGS: [string, Build][] = [['bare car', bare], ['car', starterFull], ['heaviest car', heavyOneEngine], ['walker', walker], ["Player 1's car", P1_SAW_CAR]];
const FLYERS: [string, Build][] = [['helicopter', heli], ["Player 2's helicopter", P2_SAW_FLYER]];

function start(build: Build, level: LevelData, clock = 0, flag = 'start'): ExploreRun {
  const run = new ExploreRun(build, level, defaultTuning(), 'me', level.checkpoints.findIndex((c) => c.id === flag));
  run.keepTime(clock);
  return run;
}

function play(run: ExploreRun, player: Player, seconds: number, until: () => boolean = () => run.finished) {
  const events: ExploreEvent[] = [];
  let [t, stuck] = [0, 0];
  for (; t < seconds && !until(); t += STEP) {
    if (run.stuck) {
      stuck++;
      run.backToCheckpoint();
    }
    events.push(...run.step(player(run), STEP));
  }
  const count = (type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;
  return { events, count, stuck, seconds: t };
}

const lines = Object.values(YARD.lines);
const tracks = lines.flatMap((line) => ('parts' in line ? line.parts : [line]));

describe('the trains', () => {
  it('nobody waits more than six seconds at an edge for one', () => {
    for (const { id, from, y } of tracks) {
      const wagons = LEVEL.movers!.filter((m) => m.id.startsWith(`${id}-`) && m.motion.kind === 'loop');
      const isIn = (time: number) => wagons.some(({ top, motion }) => {
        const at = motionAt(motion, time);
        return at.x + top[0]![0] < from - 1 && at.x + top.at(-1)![0] > from + 3 && Math.abs(at.y + top[0]![1] - y) < 0.6;
      });
      let longest = 0;
      let since = 0;
      for (let t = 0; t < 60; t += 0.1) {
        if (isIn(t)) since = t;
        longest = Math.max(longest, t - since);
      }
      expect(longest, id).toBeLessThan(6);
    }
  });

  it('come out of sight and go out of sight: every end is under a platform', () => {
    const world = start(bare, QUIET).world;
    for (const { id, motion } of LEVEL.movers!) {
      if (motion.kind !== 'loop' || id.includes('express-') && id.startsWith('high-bridge')) continue;
      for (const [x, y] of [motion.from, motion.to]) expect(groundBelow(world, x, y + 3, 6), `${id} at ${x}`).toBeGreaterThan(y - 0.01);
    }
  });

  it('are always over somewhere that catches a fall, or a platform', () => {
    for (const { id, from, to } of tracks) {
      const drops = LEVEL.drops!.filter((d) => d.id.startsWith(`${id}-drop`)).sort((a, b) => a.from - b.from);
      expect(drops[0]!.from).toBeCloseTo(from);
      expect(drops.at(-1)!.to).toBeCloseTo(to);
      drops.slice(1).forEach((drop, i) => expect(drop.from).toBeCloseTo(drops[i]!.to));
    }
  });
});

// Rides that once ended with a wheel hanging where it couldn't drive: off the back of a train, or inside the lift.
it.each<[string, Build, number, Player]>([
  ['the bare car at the first station', bare, 1.57, patient],
  ['the heaviest car at the top of the hill', heavyOneEngine, 11.16, patient],
  ['a car off the lift too soon', starterFull, 1_800_000_005.3, () => ({ ...NO_CONTROLS, right: true })],
  ['the heaviest car on the edge of the lift', heavyOneEngine, 1.57, () => ({ ...NO_CONTROLS, right: true })],
])('%s never gets stuck with a wheel hanging', (_name, build, clock, player) => {
  const run = start(build, QUIET, clock);
  expect(play(run, player, 400).stuck).toBe(0);
  expect(run.finished).toBe(true);
}, 120_000);

describe.each(CLOCKS)('with the clock at %s', (clock) => {
  it.each(WHEELS_AND_LEGS)('a %s that waits for its trains hardly ever falls, and never gets stuck', (_name, build) => {
    const ride = play(start(build, QUIET, clock), patient, 300);
    expect(ride.seconds).toBeLessThan(299);
    expect(ride.stuck).toBe(0);
    expect(ride.count('dropped')).toBeLessThanOrEqual(3);
    expect(ride.count('wrecked')).toBe(0);
  });

  it.each([...WHEELS_AND_LEGS, ...FLYERS])('a %s that only ever holds right gets there too', (_name, build) => {
    const run = start(build, QUIET, clock);
    const ride = play(run, () => ({ ...NO_CONTROLS, right: true, ...fly(run.car.rotor ? run.car.rotor.heightAboveGround() < LOW_M : false) }), 400);
    expect(run.finished).toBe(true);
    expect(ride.stuck).toBe(0);
  });

  it.each([...WHEELS_AND_LEGS, ...FLYERS])('a %s can ride the lift to the chest, and the express down to the next station', (_name, build) => {
    const run = start(build, QUIET, clock, 'mesa-out');
    const { to } = YARD.lines.bridge;
    const ride = play(run, chestSeeker, 90, () => run.car.pose().x > to + 30);
    expect(ride.count('chestTouched')).toBe(1);
    expect(ride.count('dropped')).toBe(0);
    expect(ride.stuck).toBe(0);
    expect(run.car.pose().y).toBeLessThan(YARD.lines.bridge.y + 4.5);
  });
}, 120_000);

describe('signal arms', () => {
  const signal = LEVEL.signals![0]!;
  const round = signal.up + signal.down;
  const level: LevelData = { ...QUIET, signals: [signal] };
  /** Just before the arm starts to flash. */
  const beforeFlash = round * 5 - (signal.start ?? 0) + signal.up - SIGNAL.flashFor - 0.1;

  /** Standing in the air by the arm, so that only the arm matters. */
  function standBy(build: Build, dx: number, clock: number) {
    const run = start(build, level, clock);
    const events: ExploreEvent[] = [];
    for (let t = 0; t < round; t += STEP) {
      run.car.placeAt({ x: signal.x + dx, y: signal.y + 0.8 });
      events.push(...run.step(NO_CONTROLS, STEP));
    }
    return events;
  }

  it('flash for two seconds before they drop, every time round', () => {
    for (const s of LEVEL.signals!) {
      for (let t = 0; t < 40; t += 0.05) {
        if (armAt(s, t).down <= 0) continue;
        expect(armAt(s, t).flashing).toBe(true);
        const quiet = Array.from({ length: 400 }, (_, i) => t - i * 0.02).find((back) => !armAt(s, back).flashing)!;
        expect(t - quiet).toBeGreaterThan(2);
      }
    }
  });

  it('say so, then hit whoever stands under them once, for a little', () => {
    const events = standBy(starterFull, 0, beforeFlash);
    const hits = events.filter((e) => e.type === 'signalHit');
    expect(hits).toHaveLength(1);
    const hurt = events.filter((e) => e.type === 'hurt').reduce((sum, e) => sum + (e.type === 'hurt' ? e.amount : 0), 0);
    expect(hurt).toBeGreaterThan(0);
    expect(hurt).toBeLessThanOrEqual(SIGNAL.damage);
    expect(standBy(starterFull, -5, beforeFlash).some((e) => e.type === 'signalFlashing')).toBe(true);
  });

  it('miss whoever holds back', () => {
    expect(standBy(starterFull, -5, beforeFlash).some((e) => e.type === 'signalHit')).toBe(false);
  });

  it('go up out of the way when a shell hits them, for that one round', () => {
    const run = start(starterFull, level, beforeFlash + 0.5);
    run.step(NO_CONTROLS, STEP);
    expect(run.targets().map((target) => target.id)).toContain(signal.id);
    expect(run.takeHit(signal.id, 10).map((e) => e.type)).toEqual(['signalKnocked']);
    run.step(NO_CONTROLS, STEP);
    expect(run.targets().map((target) => target.id)).not.toContain(signal.id);
    expect(run.signals.arm(signal)).toMatchObject({ flashing: false, down: 0 });
    for (let t = 0; t < round; t += STEP) run.step(NO_CONTROLS, STEP);
    expect(run.signals.arm(signal).flashing).toBe(true);
  });

  it("go up when the other player's shell hits them, too", () => {
    const run = start(starterFull, level, beforeFlash + 0.5);
    run.step(NO_CONTROLS, STEP);
    run.addPartnerShells([{ x: signal.x - 4, y: signal.y + SIGNAL.targetUp, vx: 30, vy: 0 }]);
    const events = play(run, () => NO_CONTROLS, 0.5).events;
    expect(events.map((e) => e.type)).toContain('signalKnocked');
    expect(run.signals.arm(signal).down).toBe(0);
  });

  it('never drop where a platform is: you can always wait for one on solid ground or on the train', () => {
    for (const s of LEVEL.signals!) {
      const line = tracks.find(({ from, to }) => s.x > from && s.x < to)!;
      expect(s.x - line.from).toBeGreaterThan(15);
      expect(line.to - s.x).toBeGreaterThan(10);
    }
  });
});

describe('low bridges', () => {
  const bridge = LEVEL.tunnels![0]!;
  function passAt(height: number) {
    const run = start(starterFull, { ...QUIET, movers: [], drops: [] });
    const events: { type: ExploreEvent['type']; x: number }[] = [];
    for (let x = bridge.from - 30; x < bridge.to + 2; x += 0.15) {
      run.car.placeAt({ x, y: bridge.y + height });
      events.push(...run.step(NO_CONTROLS, STEP).map(({ type }) => ({ type, x })));
    }
    return events;
  }

  it('let a car on a flat wagon through without a word', () => {
    const types = passAt(0.75).map((e) => e.type);
    expect(types).not.toContain('lowBridgeAhead');
    expect(types).not.toContain('lowBridgeHit');
  });

  it('warn someone on the containers, or flying, long before they bump them', () => {
    const events = passAt(LOW_BRIDGE.roomFor + 0.5);
    const types = events.map((e) => e.type);
    const where = (type: ExploreEvent['type']) => events.find((e) => e.type === type)!.x;
    expect(types.filter((t) => t === 'lowBridgeAhead')).toHaveLength(1);
    expect(types.filter((t) => t === 'lowBridgeHit')).toHaveLength(1);
    expect(where('lowBridgeHit') - where('lowBridgeAhead')).toBeGreaterThan(20);
  });
});

describe('the level', () => {
  it('is open, with one prize: the magnet', () => {
    expect(isBuilt('train-yard')).toBe(true);
    expect(levelInfo('train-yard')?.number).toBe(5);
    expect(LEVEL.chests).toMatchObject([{ id: 'goods-wagon', part: 'magnet' }]);
  });

  it('has six to eight fences, and none of its robots anywhere near a train', () => {
    expect(LEVEL.fights!.length).toBeGreaterThanOrEqual(6);
    expect(LEVEL.fights!.length).toBeLessThanOrEqual(8);
    for (const robot of LEVEL.robots) for (const { from, to } of tracks) expect(robot.x < from - 5 || robot.x > to + 5, robot.id).toBe(true);
  });

  it.each([
    ['car', starterFull, brawler], ['helicopter', heli, flyingBrawler(LOW_M)], ['walker', walker, brawler],
    ["Player 1's car", P1_SAW_CAR, brawler], ["Player 2's helicopter", P2_SAW_FLYER, flyingBrawler(LOW_M)],
  ] as const)('a %s fights its way to the gate', (_name, build, player) => {
    const run = start(build, LEVEL, 1_800_000_005.3);
    const ride = play(run, player, FENCED.seconds);
    expect(run.finished).toBe(true);
    expect(ride.count('wrecked')).toBeLessThanOrEqual(FENCED.wrecks);
  }, 120_000);
});
