/**
 * Giant's Playroom (level 7), checked without a screen: toys that are exactly
 * where the wheels are, no corner to get stuck in, marbles that leave the
 * flags alone, fair fights, and a chest anyone can reach.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { GIANTS_PLAYROOM, PLAYROOM } from '../../shared/level/giantsPlayroom.ts';
import { lengthOf } from '../../shared/level/sections/playroom.ts';
import { levelInfo } from '../../shared/level/levels.ts';
import { isBuilt } from '../../shared/level/registry.ts';
import type { LevelData, LevelToy } from '../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { MARBLE } from '../../shared/sim/marbles.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { FENCED, P1_SAW_CAR, P2_SAW_FLYER, brawler, flyingBrawler, heli, LOW_M, rusher, walker } from '../support/pilots.ts';

const STEP = 1 / 60;
const LEVEL = GIANTS_PLAYROOM;
/** Just the road and the marbles. */
const QUIET: LevelData = { ...LEVEL, robots: [], fights: undefined };
/** Just the road. */
const EMPTY: LevelData = { ...QUIET, marbleRuns: undefined };
const RIGHT: RunControls = { ...NO_CONTROLS, right: true };

type Player = (run: ExploreRun) => RunControls;
const hold = (controls: RunControls): Player => () => controls;
/** Flies right close to the ground, over whatever is in front. */
const skim: Player = (run) => {
  const { x, y } = run.car.pose();
  const ahead = Math.max(...[0, 2, 4].map((dx) => groundBelow(run.world, x + dx, y + 4, 30) ?? 0));
  return { ...RIGHT, lift: y - ahead < 1.8 };
};

function play(run: ExploreRun, player: Player, seconds: number, until: (events: ExploreEvent[]) => boolean = () => false) {
  const events: ExploreEvent[] = [];
  let t = 0;
  for (; t < seconds && !run.finished && !until(events); t += STEP) events.push(...run.step(player(run), STEP));
  return { events, seconds: t };
}
const count = (events: ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;
const start = (build: Build, level: LevelData, flag = 0) => new ExploreRun(build, level, defaultTuning(), 'me', flag);

const BODIES = [['bare', bare, hold(RIGHT)], ['full', starterFull, hold(RIGHT)], ['heaviest', heavyOneEngine, hold(RIGHT)], ['walking', walker, hold(RIGHT)], ['flying', heli, skim]] as const;

describe('the toys', () => {
  const world = start(bare, EMPTY).world;
  const roadAt = (x: number) => groundBelow(world, x, 60, 100)!;
  const topOf = (toy: LevelToy, x: number): number => {
    if (toy.kind === 'pencil') return toy.from[1] + ((x - toy.from[0]) / (toy.to[0] - toy.from[0])) * (toy.to[1] - toy.from[1]);
    return toy.kind === 'book' ? toy.top : toy.bottom + toy.size;
  };
  const spanOf = (toy: LevelToy): [number, number] => {
    if (toy.kind === 'pencil') return [toy.from[0], toy.to[0]];
    return toy.kind === 'book' ? [toy.left, toy.right] : [toy.left, toy.left + toy.size];
  };
  const toys = LEVEL.toys!;

  it('never poke through the road, and the road never floats over them', () => {
    for (let x = LEVEL.bounds.left + 0.5; x < LEVEL.bounds.right; x += 0.5) {
      const here = toys.filter((toy) => x > spanOf(toy)[0] + 0.01 && x < spanOf(toy)[1] - 0.01);
      const highest = Math.max(0, ...here.map((toy) => topOf(toy, x)));
      // Right at the edge between two toys neither counts as being here.
      if (toys.some((toy) => spanOf(toy).some((edge) => Math.abs(edge - x) <= 0.01))) continue;
      expect(roadAt(x), `at ${x}`).toBeCloseTo(highest, 3);
    }
  });

  it('come in all three kinds, with books of different sizes', () => {
    expect(new Set(toys.map((toy) => toy.kind))).toEqual(new Set(['pencil', 'book', 'block']));
    const books = toys.filter((toy) => toy.kind === 'book');
    expect(new Set(books.map((book) => (book.top - book.bottom).toFixed(2))).size).toBeGreaterThan(5);
    for (const book of books) expect(book.top - book.bottom).toBeGreaterThan(0.4);
  });

  it('stand on a floor that stays flat', () => {
    const floor = LEVEL.earth[0]!.filter(([x, y]) => y > LEVEL.bounds.bottom && x > LEVEL.bounds.left && x < LEVEL.bounds.right);
    for (const [, y] of floor) expect(y).toBe(0);
  });
});

describe('getting about', () => {
  it.each(BODIES)('a %s starter build gets to the gate past every marble, finding the chest, and is never stuck or wrecked', (_name, build, player) => {
    const run = start(build, QUIET);
    let stuck = false;
    const { events } = play(run, (r) => ((stuck ||= r.stuck), player(r)), 260);
    expect(run.finished).toBe(true);
    expect(stuck).toBe(false);
    expect(events.filter((e) => e.type === 'chestTouched')).toEqual([{ type: 'chestTouched', id: 'alphabet-blocks' }]);
    expect(count(events, 'wrecked')).toBe(0);
  }, 60_000);

  it.each([['bare', bare], ['heaviest', heavyOneEngine], ['walking', walker]] as const)('a %s build put down anywhere can drive on from there, even after backing up first', (_name, build) => {
    for (const first of [NO_CONTROLS, { ...NO_CONTROLS, left: true }]) {
      const run = start(build, EMPTY);
      for (let x = -8; x < LEVEL.gate!.x - 40; x += 4.3) {
        run.car.placeAt({ x, y: groundBelow(run.world, x, 60, 100)! + 1.2 });
        play(run, hold(first), 1.5);
        const from = run.car.pose().x;
        play(run, hold(RIGHT), 12, () => run.car.pose().x - from > 8);
        expect(run.car.pose().x - from, `from ${x.toFixed(1)}`).toBeGreaterThan(8);
      }
    }
  }, 60_000);

  it('every drop is safe to land from at full speed', () => {
    for (const build of [bare, starterFull]) {
      const run = start(build, EMPTY);
      const { events } = play(run, (r) => {
        expect(Math.abs(r.car.pose().angle)).toBeLessThan(1.2);
        return { ...RIGHT, boost: true };
      }, 200);
      expect(run.finished).toBe(true);
      expect(count(events, 'hurt') + count(events, 'wrecked')).toBe(0);
    }
  }, 60_000);
});

describe('the chest', () => {
  const chest = LEVEL.chests[0]!;

  it('holds bouncy wheels, beside the blocks A, B and C, about a third of the way in', () => {
    expect(LEVEL.chests).toEqual([expect.objectContaining({ id: 'alphabet-blocks', part: 'ball' })]);
    expect(LEVEL.toys!.flatMap((toy) => (toy.kind === 'block' ? [toy.letter] : [])).slice(0, 3)).toEqual(['A', 'B', 'C']);
    expect(chest.x - PLAYROOM.blocks.end).toBeGreaterThan(0);
    expect(chest.x - PLAYROOM.blocks.end).toBeLessThan(10);
    expect(chest.x / LEVEL.gate!.x).toBeGreaterThan(0.22);
    expect(chest.x / LEVEL.gate!.x).toBeLessThan(0.42);
  });

  it('can still be opened by coming back for it', () => {
    const run = start(bare, EMPTY);
    run.car.placeAt({ x: chest.x + 14, y: 1.2 });
    expect(count(play(run, hold({ ...NO_CONTROLS, left: true }), 5).events, 'chestTouched')).toBe(1);
  });
});

describe('the marble runs', () => {
  const runs = LEVEL.marbleRuns!;

  it('are 4 to 6, two or three with a switch, and the first is away from any fight', () => {
    expect(runs.length).toBeGreaterThanOrEqual(4);
    expect(runs.length).toBeLessThanOrEqual(6);
    expect(runs.filter((run) => run.switch).length).toBeGreaterThanOrEqual(2);
    expect(runs.filter((run) => run.switch).length).toBeLessThanOrEqual(3);
    const first = runs[0]!;
    for (const robot of LEVEL.robots) expect(robot.x > first.leftEnd - 5 && robot.x < first.rightEnd + 5, robot.id).toBe(false);
  });

  it('warn for over a second, and hang clear of the road', () => {
    for (const { id, track, every } of runs) {
      expect(lengthOf(track) / MARBLE.trackSpeed, id).toBeGreaterThan(1.2);
      expect(every, id).toBeGreaterThanOrEqual(4);
      const world = start(bare, EMPTY).world;
      for (const [x, y] of track) expect(y - groundBelow(world, x, y, 60)!, id).toBeGreaterThan(3.5);
    }
  });

  it('come in different shapes, all as long as each other, that never send a marble uphill', () => {
    for (const { id, track } of runs) {
      expect(lengthOf(track), id).toBeCloseTo(17.5, 1);
      track.slice(1).forEach(([, y], i) => expect(y, id).toBeLessThanOrEqual(track[i]![1] + 1e-9));
    }
    const turns = runs.map(({ track }) => track.slice(2).filter(([x], i) => (x - track[i + 1]![0]) * (track[i + 1]![0] - track[i]![0]) < 0).length);
    expect(turns).toEqual([2, 2, 0, 1, 2, 1]);
  });

  it('never roll a marble past a flag', () => {
    for (const { id, leftEnd, rightEnd, track } of runs) {
      expect(leftEnd).toBeLessThan(track.at(-1)![0]);
      expect(rightEnd).toBeGreaterThan(track.at(-1)![0]);
      for (const flag of LEVEL.checkpoints) expect(flag.x > leftEnd - 3 && flag.x < rightEnd + 3, `${id} at ${flag.id}`).toBe(false);
    }
  });

  it('standing at a flag is safe', () => {
    for (const build of [starterFull, walker, heli]) {
      LEVEL.checkpoints.forEach((flag, i) => {
        const { events } = play(start(build, QUIET, i), hold(NO_CONTROLS), 10);
        expect(count(events, 'hurt'), flag.id).toBe(0);
      });
    }
  }, 60_000);

  it('leave no marble lying about', () => {
    for (const def of runs) {
      const run = start(heli, QUIET);
      const ages = new Map<string, number>();
      const events: ExploreEvent[] = [];
      for (let t = 0; t < 40; t += STEP) {
        // Held in the air over the switch, where the marbles keep coming.
        run.car.placeAt({ x: (def.trigger + def.until) / 2, y: 16 });
        events.push(...run.step(NO_CONTROLS, STEP));
        for (const marble of run.marbles.runs.flatMap((r) => r.marbles)) ages.set(marble.id, (ages.get(marble.id) ?? 0) + STEP);
      }
      expect(count(events, 'marbleBroken'), def.id).toBeGreaterThan(2);
      expect(Math.max(...ages.values()), def.id).toBeLessThan(15);
    }
  }, 60_000);
});

describe('the fights', () => {
  const fights = LEVEL.fights!;

  it('are 6 to 8, each with 3 to 6 robots of its own, a flag close behind and one soon after', () => {
    expect(fights.length).toBeGreaterThanOrEqual(6);
    expect(fights.length).toBeLessThanOrEqual(8);
    const everyone = fights.flatMap((fight) => fight.robots);
    expect(new Set(everyone).size).toBe(everyone.length);
    expect(everyone).not.toContain('snapjaw-gate');
    for (const fight of fights) {
      expect(fight.robots.length, fight.id).toBeGreaterThanOrEqual(3);
      expect(fight.robots.length, fight.id).toBeLessThanOrEqual(6);
      expect(fight.x - fight.back, fight.id).toBeLessThan(70);
      expect(LEVEL.checkpoints.find((flag) => flag.x > fight.x)!.x - fight.x, fight.id).toBeLessThan(70);
    }
  });

  it('are on one level from the flag to the fence, so no robot can be left out of reach', () => {
    const { world } = start(bare, EMPTY);
    for (const fight of fights) {
      for (let x = fight.back; x <= fight.x; x += 0.5) expect(groundBelow(world, x, 60, 100), `${fight.id} at ${x}`).toBeCloseTo(fight.y, 3);
    }
  });

  it.each([['the starter car', starterFull], ["Player 1's car", P1_SAW_CAR]])('%s cannot get through on speed', (_name, build) => {
    const run = start(build, LEVEL);
    const { events } = play(run, rusher, 180);
    expect(run.finished).toBe(false);
    expect(count(events, 'wrecked')).toBeGreaterThanOrEqual(3);
  }, 120_000);

  it.each([["Player 1's car", P1_SAW_CAR, brawler], ["Player 2's helicopter", P2_SAW_FLYER, flyingBrawler(LOW_M)]])('%s gets through by stopping to fight', (_name, build, player) => {
    const run = start(build, LEVEL);
    const { events } = play(run, (r) => {
      if (r.stuck) r.backToCheckpoint();
      return player(r);
    }, FENCED.seconds);
    expect(run.finished).toBe(true);
    expect(count(events, 'wrecked')).toBeLessThanOrEqual(10);
  }, 120_000);
});

it('is on the map as level 7, and built', () => {
  expect(levelInfo('giants-playroom').number).toBe(7);
  expect(isBuilt('giants-playroom')).toBe(true);
});
