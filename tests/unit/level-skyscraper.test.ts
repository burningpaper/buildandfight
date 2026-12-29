/**
 * Skyscraper Site (level 8), checked without a screen: floors that hold a car
 * or let it go but never catch it halfway, lifts that are never long in
 * coming, falls that never leave anyone stuck, and fences, robots and cannons
 * that know which floor they're on.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { SKYSCRAPER_SITE, TOWER } from '../../shared/level/skyscraperSite.ts';
import { SITE, SWING, gapUnder } from '../../shared/level/sections/site.ts';
import { alongTheWay, sameStorey, storeyAt } from '../../shared/level/tower.ts';
import type { LevelData, LevelMover } from '../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { motionAt } from '../../shared/sim/movers.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { ballReach } from '../../shared/sim/wreckingBalls.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, P2_SAW_FLYER, brawler, driver, heli, walker } from '../support/pilots.ts';
import { climbs } from '../support/towerPilots.ts';

const STEP = 1 / 60;
const LEVEL = SKYSCRAPER_SITE;
const tower = LEVEL.tower!;
/** Nobody home. */
const QUIET: LevelData = { ...LEVEL, robots: [], fights: undefined };
/** What the shared clock says when two people play (a day in 2026), and when one does. */
const CLOCKS = [0, 1.7, 1_798_500_000.4, 1_798_500_003.9] as const;
const RIGHT: RunControls = { ...NO_CONTROLS, right: true };
const LEFT: RunControls = { ...NO_CONTROLS, left: true };

type Player = (run: ExploreRun) => RunControls;
const flying: Player = (run) => ({ ...driver(run), lift: climbs(run, 2) });

function start(build: Build, level: LevelData = QUIET, flag = 0, clock = 0): ExploreRun {
  const run = new ExploreRun(build, level, defaultTuning(), 'me', flag);
  run.keepTime(clock);
  return run;
}

function play(run: ExploreRun, player: Player, seconds: number, until: (events: ExploreEvent[]) => boolean = () => false) {
  const events: ExploreEvent[] = [];
  let t = 0;
  for (; t < seconds && !run.finished && !until(events); t += STEP) events.push(...run.step(player(run), STEP));
  return { events, seconds: t };
}

const flagAt = (id: string) => LEVEL.checkpoints.findIndex((flag) => flag.id === id);
const floorOf = (run: ExploreRun) => storeyAt(tower, run.car.pose().y);
const lifts = LEVEL.movers!.filter((mover) => mover.look === 'lift');
const count = (events: ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;

describe('the way up', () => {
  it('goes right, then left, floor after floor, and further along at every flag', () => {
    expect(tower.ways).toEqual([1, -1, 1, -1, 1, -1, 1, -1, 1]);
    expect(LEVEL.checkpoints.map((flag) => storeyAt(tower, flag.y))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 7, 7, 7, 8, 8, 8]);
    for (let i = 1; i < LEVEL.checkpoints.length; i++) {
      const apart = alongTheWay(tower, LEVEL.checkpoints[i]!) - alongTheWay(tower, LEVEL.checkpoints[i - 1]!);
      expect(apart, LEVEL.checkpoints[i]!.id).toBeGreaterThan(0);
      expect(apart, LEVEL.checkpoints[i]!.id).toBeLessThanOrEqual(120);
    }
  });

  it.each([['car', starterFull, driver], ['car with no engine', bare, driver], ['helicopter', heli, flying], ['walking robot', walker, driver], ["Player 1's car", P1_SAW_CAR, driver], ["Player 2's helicopter", P2_SAW_FLYER, flying]] as const)(
    'a %s gets to the top past everything that moves, whatever the clock says, and misses no flag',
    (_name, build, player) => {
      for (const clock of CLOCKS) {
        const run = start(build, QUIET, 0, clock);
        const { events } = play(run, player, 600);
        expect(run.finished, `clock ${clock}`).toBe(true);
        expect(run.stuck).toBe(false);
        const passed = events.flatMap((e) => (e.type === 'checkpoint' ? [e.index] : []));
        expect(passed).toEqual(LEVEL.checkpoints.map((_, i) => i).slice(1));
      }
    },
    120_000,
  );

  it('a lift is never more than about 6 seconds in coming, and all of them take a car up through the floor', () => {
    for (const { motion } of lifts) {
      if (motion.kind !== 'shuttle') throw new Error('a lift goes up and down');
      const bottom = motion.stops[0]![1];
      let away = 0;
      let longest = 0;
      for (let t = 0; t < 20; t += STEP) {
        away = motionAt(motion, t).y - bottom < 0.05 ? 0 : away + STEP;
        longest = Math.max(longest, away);
      }
      expect(longest).toBeLessThan(6.2);
    }
    for (const build of [bare, starterFull, heavyOneEngine, walker]) {
      for (const { motion } of lifts) {
        const [x, y] = (motion as Extract<LevelMover['motion'], { kind: 'shuttle' }>).stops[0]!;
        const run = start(build);
        run.car.placeAt({ x, y: y + 1 });
        const from = storeyAt(tower, y);
        play(run, () => NO_CONTROLS, 20, () => floorOf(run) > from && Math.abs(run.car.pose().y - y - SITE.storey) < 1.5);
        expect(floorOf(run), `lift at ${x}, ${y}`).toBe(from + 1);
        expect(Math.abs(run.car.pose().angle)).toBeLessThan(0.3);
      }
    }
  }, 60_000);

  it('a lift going down never pushes anyone under it through the floor', () => {
    for (const build of [bare, heavyOneEngine, walker]) {
      const run = start(build);
      const { motion } = lifts[0]!;
      const [x, y] = (motion as Extract<LevelMover['motion'], { kind: 'shuttle' }>).stops[0]!;
      for (const dx of [-6.5, -5.5, -3, 0, 2]) {
        run.car.placeAt({ x: x + dx, y: y + 1 });
        play(run, () => NO_CONTROLS, 9);
        expect(run.car.pose().y, `at ${dx}`).toBeGreaterThan(y);
        expect(Math.abs(run.car.pose().angle), `at ${dx}`).toBeLessThan(1);
      }
    }
  });
});

describe('falling', () => {
  /** Put down in the middle of a gap at a moment nothing is there. */
  function fallInto(build: Build, x: number, floor: number, flag: string): { run: ExploreRun; events: ExploreEvent[] } {
    const y = floor * SITE.storey;
    const run = start(build, { ...QUIET, movers: LEVEL.movers!.filter((mover) => mover.look === 'lift') }, flagAt(flag));
    run.car.placeAt({ x, y: y + 1 });
    return { run, ...play(run, () => NO_CONTROLS, 5) };
  }

  it('off the first girder lands on the street past the first fence, near the lift, and hurts nobody', () => {
    for (const build of [bare, starterFull, heavyOneEngine, walker]) {
      const { run, events } = fallInto(build, TOWER.swings[0]!, 1, 'first-floor');
      expect(events).toEqual([]);
      expect(floorOf(run)).toBe(0);
      expect(run.car.pose().x).toBeGreaterThan(LEVEL.fights!.find((fight) => fight.id === 'first-fence')!.x);
      play(run, driver, 30, () => floorOf(run) === 1);
      expect(floorOf(run)).toBe(1);
    }
  });

  it.each([
    ['the girder on rails', 26, 1, 'past-the-ball'],
    ["the crane's hooks", 29, 3, 'crane-ride'],
    ['the third girder', 92, 7, 'seventh-floor'],
    ['the fourth girder', 60, 7, 'between-the-girders'],
  ] as const)('off %s comes back at the flag before it, long before the floor below', (_name, x, floor, flag) => {
    for (const build of [bare, heavyOneEngine, walker]) {
      const { run, events } = fallInto(build, x, floor, flag);
      expect(events.map((e) => e.type)).toEqual(['dropped', 'respawned']);
      expect(run.car.pose().x).toBeCloseTo(LEVEL.checkpoints[flagAt(flag)]!.x, 0);
      expect(floorOf(run)).toBe(floor);
    }
  });

  it('under every other gap there is a floor you have finished with', () => {
    const gone = (x: number, y: number) => LEVEL.drops!.some((drop) => x > drop.from && x < drop.to && y > drop.y && y - SITE.storey < drop.y);
    for (const { motion } of LEVEL.movers!.filter((mover) => mover.look === 'girder')) {
      if (motion.kind !== 'swing') continue;
      const [x, pivotY] = motion.pivot;
      const floor = storeyAt(tower, pivotY - SITE.hangFrom);
      if (gone(x, floor * SITE.storey) || x === TOWER.chestSwing) continue;
      const below = LEVEL.fights!.filter((fight) => storeyAt(tower, fight.y) === floor - 1);
      const past = gapUnder(x, SWING)[1];
      for (const fight of below) if (fight.x > past) expect.fail(`${fight.id} would be in front of anyone falling at ${x}`);
    }
  });

  it('nobody can be put down anywhere on any floor and not drive on from there', () => {
    for (const build of [bare, heavyOneEngine, walker]) {
      for (let floor = 0; floor < tower.ways.length; floor++) {
        const flag = LEVEL.checkpoints.findIndex((c) => storeyAt(tower, c.y) === floor);
        for (let x = -2; x <= 126; x += 12.8) {
          const run = start(build, { ...QUIET, wreckingBalls: undefined }, flag);
          run.car.placeAt({ x, y: (groundBelow(run.world, x, floor * SITE.storey + 5, 7) ?? floor * SITE.storey) + 1.2 });
          const from = alongTheWay(tower, { x, y: floor * SITE.storey });
          let best = -Infinity;
          play(run, (r) => ((best = Math.max(best, alongTheWay(tower, r.car.pose()))), driver(r)), 120, () => run.finished || best - from > 9);
          expect(run.finished || best - from > 9, `floor ${floor}, x ${x.toFixed(1)}: ${best} from ${from}`).toBe(true);
          expect(Math.abs(run.car.pose().angle)).toBeLessThan(1.2);
        }
      }
    }
  }, 120_000);

  it('holding one button for ever, either way, never wedges a car or tips it over', () => {
    for (const controls of [RIGHT, LEFT, { ...RIGHT, boost: true }, { ...LEFT, boost: true }]) {
      for (const flag of ['first-floor', 'third-floor', 'fifth-floor', 'high-deck', 'seventh-floor', 'one-more-ride']) {
        const run = start(starterFull, QUIET, flagAt(flag));
        play(run, () => controls, 14);
        const { x, y, angle } = run.car.pose();
        expect(Math.abs(angle), `${flag} at ${x}, ${y}`).toBeLessThan(1.2);
        // From wherever that leaves it, the way on is open.
        const flags = run.lastCheckpoint;
        const { events } = play(run, driver, 150, (seen) => seen.some((e) => e.type === 'checkpoint' || e.type === 'levelFinished'));
        expect(count(events, 'checkpoint') + (run.finished ? 1 : 0), `${flag}, from flag ${flags}`).toBeGreaterThan(0);
      }
    }
  }, 120_000);
});

describe('floors', () => {
  it('no helicopter can climb past one, not even off a deck with a turbo rotor', () => {
    const turbo: Build = { ...heli, parts: { ...heli.parts, rotor: 'turbo' } };
    for (const build of [heli, turbo, P2_SAW_FLYER]) {
      for (const flag of ['start', 'past-the-ball', 'tool-box', 'high-deck', 'between-the-girders']) {
        const run = start(build, QUIET, flagAt(flag));
        const { y } = LEVEL.checkpoints[flagAt(flag)]!;
        let highest = -Infinity;
        play(run, (r) => ((highest = Math.max(highest, r.car.pose().y)), { ...NO_CONTROLS, lift: true }), 8);
        expect(highest, flag).toBeLessThan((storeyAt(tower, y) + 1) * SITE.storey - 1.2);
      }
    }
  });

  it('a wall stands at both ends of every floor', () => {
    for (let floor = 0; floor < tower.ways.length; floor++) {
      const run = start(starterFull, { ...QUIET, movers: [], wreckingBalls: undefined });
      for (const [x, controls] of [[2, LEFT], [122, RIGHT]] as const) {
        run.car.placeAt({ x, y: floor * SITE.storey + 1 });
        play(run, () => ({ ...controls, boost: true }), 4);
        expect(run.car.pose().x).toBeGreaterThan(LEVEL.bounds.left);
        expect(run.car.pose().x).toBeLessThan(LEVEL.bounds.right);
      }
    }
  });

  it('flags on other floors are not passed by going by under them', () => {
    const run = start(starterFull, QUIET);
    // Along the whole street, under or over every flag there is.
    const { events } = play(run, () => RIGHT, 12, () => run.car.pose().x > 100);
    expect(events.flatMap((e) => (e.type === 'checkpoint' ? [e.index] : []))).toEqual([flagAt('hard-hats')]);
  });

  it('a cannon only aims at robots on its own floor', () => {
    const upstairs = LEVEL.robots.find((robot) => storeyAt(tower, robot.y) === 2)!;
    const alone = { ...QUIET, robots: [upstairs], fights: undefined };
    const under = start(starterFull, alone);
    under.car.placeAt({ x: upstairs.x - 6, y: SITE.storey + 1 });
    expect(count(play(under, () => ({ ...NO_CONTROLS, fire: true }), 4).events, 'shellHit')).toBe(0);
    expect(under.robots.robots[0]!.state).toBe('asleep');
    const beside = start(starterFull, alone);
    beside.car.placeAt({ x: upstairs.x - 6, y: upstairs.y + 1 });
    expect(count(play(beside, () => ({ ...NO_CONTROLS, fire: true }), 6).events, 'shellHit')).toBeGreaterThan(0);
  });

  it('a fence holds up its own floor, and nobody above or below it', () => {
    const fence = LEVEL.fights!.find((fight) => fight.id === 'third-fence')!;
    const run = start(starterFull, LEVEL);
    expect(run.fences.holdingUp(fence.x - 2, fence.y + 1)?.fight.id).toBe(fence.id);
    // One floor up, the same x has no fence. Two floors down it is the street, past the first fence.
    expect(run.fences.holdingUp(fence.x - 2, fence.y + SITE.storey + 1)).toBeNull();
    expect(run.fences.holdingUp(fence.x - 2, 1)).toBeNull();
    const over = start(starterFull, { ...LEVEL, robots: LEVEL.robots, wreckingBalls: undefined }, flagAt('third-floor'));
    over.car.placeAt({ x: fence.x + 8, y: fence.y + SITE.storey + 1 });
    play(over, () => LEFT, 4, () => over.car.pose().x < fence.x - 6);
    expect(over.car.pose().x).toBeLessThan(fence.x - 6);
  });

  it('a pack wakes for someone on its floor, never for someone on another', () => {
    const fence = LEVEL.fights!.find((fight) => fight.id === 'second-fence')!;
    const awake = (run: ExploreRun) => run.robots.robots.filter((robot) => fence.robots.includes(robot.id) && robot.state !== 'asleep').length;
    const run = start(starterFull, LEVEL);
    run.car.placeAt({ x: 40, y: SITE.storey + 1 });
    play(run, () => NO_CONTROLS, 3);
    expect(awake(run)).toBe(0);
    run.car.placeAt({ x: 30, y: fence.y + 1 });
    play(run, () => NO_CONTROLS, 3);
    expect(awake(run)).toBe(fence.robots.length);
  });
});

describe('danger', () => {
  it('no flag stands where a wrecking ball can reach it, or over a gap', () => {
    for (const flag of LEVEL.checkpoints) {
      for (const ball of LEVEL.wreckingBalls!) {
        if (!sameStorey(tower, ball.motion.pivot[1] - ball.motion.length, flag.y)) continue;
        expect(Math.abs(ball.motion.pivot[0] - flag.x), `${ball.id} and ${flag.id}`).toBeGreaterThan(ballReach(ball) + 2.5);
      }
      expect(groundBelow(start(bare).world, flag.x, flag.y + 0.5, 1), flag.id).not.toBeNull();
    }
  });

  it('no robot stands on a floor with a wrecking ball or a gap in front of it', () => {
    const busy = new Set(LEVEL.robots.map((robot) => storeyAt(tower, robot.y)));
    expect([...busy].filter((floor) => tower.ways[floor] === -1)).toEqual([]);
  });
});

describe('the chest', () => {
  it('is on the high girder at the top, holds the grabber, and is only reached by the swinging girder', () => {
    const chest = LEVEL.chests[0]!;
    expect(LEVEL.chests).toHaveLength(1);
    expect(chest).toMatchObject({ id: 'top-girder', part: 'grab', y: 8 * SITE.storey + TOWER.high });
    // Along the floor right under it, the chest stays shut.
    const under = start(starterFull, QUIET, flagAt('before-the-boss'));
    under.car.placeAt({ x: chest.x - 6, y: 8 * SITE.storey + 1 });
    expect(count(play(under, () => RIGHT, 6).events, 'chestTouched')).toBe(0);
  });

  /** Up the ramp, stops at the edge till the girder comes, and rides it across. Missed it? Back round for another try. */
  function wantsTheChest(): { player: Player; tries: () => number } {
    let [tries, goingBack] = [1, false];
    const easeTo = (run: ExploreRun, x: number): RunControls => {
      const speed = run.car.chassis.getLinearVelocity().x;
      const wanted = Math.max(-4, Math.min(6, (x - run.car.pose().x) * 1.2));
      return Math.abs(wanted - speed) < 0.5 ? NO_CONTROLS : wanted > speed ? RIGHT : LEFT;
    };
    const player: Player = (run) => {
      const { x, y } = run.car.pose();
      const swing = run.movers.movers.find(({ def }) => def.motion.kind === 'swing' && def.motion.pivot[0] === TOWER.chestSwing)!;
      const missed = y < 8 * SITE.storey + 2 && x > TOWER.ledge + 1;
      if (missed && !goingBack) [tries, goingBack] = [tries + 1, true];
      if (x < 62) goingBack = false;
      if (goingBack) return LEFT;
      if (x > TOWER.girder) return RIGHT;
      if (x > TOWER.ledge) return swing.x + 4.5 > TOWER.girder - 0.6 ? RIGHT : easeTo(run, swing.x);
      const here = swing.x - 4.5 < TOWER.ledge + 0.5;
      return x > TOWER.ledge - 9 && !here ? easeTo(run, TOWER.ledge - 3.5) : x > TOWER.ledge - 12 ? easeTo(run, TOWER.ledge + 4) : driver(run);
    };
    return { player, tries: () => tries };
  }

  it.each([['bare', bare], ['starter', starterFull], ['walking', walker], ["Player 1's", P1_SAW_CAR]] as const)('a %s build gets it in a few tries, whatever the clock says', (_name, build) => {
    for (const clock of CLOCKS) {
      const run = start(build, QUIET, flagAt('one-more-ride'), clock);
      const { player, tries } = wantsTheChest();
      const { events } = play(run, player, 180, (seen) => seen.some((e) => e.type === 'chestTouched'));
      expect(count(events, 'chestTouched'), `clock ${clock}`).toBe(1);
      expect(tries(), `clock ${clock}`).toBeLessThanOrEqual(5);
      expect(count(events, 'dropped')).toBe(0);
    }
  }, 60_000);

  it('missing the girder leaves you on the top floor, where the gate still is', () => {
    const run = start(starterFull, { ...QUIET, movers: [] }, flagAt('one-more-ride'));
    const { events } = play(run, () => RIGHT, 40);
    expect(run.finished).toBe(true);
    expect(count(events, 'dropped')).toBe(0);
  });
});

describe('the fights', () => {
  it('rushing on with every button down does not get past the first fences', () => {
    const run = start(starterFull, LEVEL);
    const fence = LEVEL.fights![0]!;
    play(run, () => ({ ...RIGHT, boost: true }), 25, () => run.car.pose().x > fence.x);
    expect(run.car.pose().x).toBeLessThan(fence.x);
  });

  it('the first fence can be won by a starter car without being wrecked more than twice', () => {
    const run = start(starterFull, LEVEL);
    const { events } = play(run, brawler, 120, (seen) => seen.some((e) => e.type === 'fenceOpened'));
    expect(count(events, 'fenceOpened')).toBe(1);
    expect(count(events, 'wrecked')).toBeLessThanOrEqual(2);
  });
});
