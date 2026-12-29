/**
 * What makes a fair fence (Stage 71), checked on every long level: enough
 * fights and not too many, on ground where nobody can fall or drown while the
 * road is shut, with a flag before and after. And that you can't get to the
 * gate without fighting, but can by fighting.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { alongTheWay, sameStorey } from '../../shared/level/tower.ts';
import type { LevelData, LevelFight } from '../../shared/level/types.ts';
import { ExploreRun, type RunControls } from '../../shared/sim/exploreRun.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { ballReach } from '../../shared/sim/wreckingBalls.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { FENCED, P1_SAW_CAR, P2_SAW_FLYER, driver, fighter, flyingFighter, rusher } from '../support/pilots.ts';

const STEP = 1 / 60;
/** How far a flag may be from a fence, before it and after it, metres. The furthest is Green Hills' last gauntlet, past the bumps. */
const FLAG_WITHIN_M = 100;
/** A dip or a rise a fight may be held across, metres. More, and robots lose their car. */
const MOST_UP_AND_DOWN_M = 8;

const start = (build: Build, level: LevelData) => new ExploreRun(build, level, defaultTuning(), 'me');

function play(build: Build, level: LevelData, player: (run: ExploreRun) => RunControls, seconds: number) {
  const run = start(build, level);
  let wrecks = 0;
  for (let t = 0; t < seconds && !run.finished; t += STEP) {
    if (run.stuck) run.backToCheckpoint();
    for (const e of run.step(player(run), STEP)) if (e.type === 'wrecked') wrecks++;
  }
  return { run, wrecks };
}

/** The flag you come back to in this fight: the last one before its robots, on its own floor. */
function flagBefore(level: LevelData, fight: LevelFight): number {
  const first = Math.min(...level.robots.filter((robot) => fight.robots.includes(robot.id)).map((robot) => robot.x));
  return level.checkpoints.filter((flag) => flag.x < first && sameStorey(level.tower, flag.y, fight.y)).at(-1)!.x;
}

/** How long nobody may take to rush a level. Deep Sea is half as long as the others, but the fights take as long. */
const rushSeconds = (level: LevelData) => (level.id === 'deep-sea' ? 120 : 180);

/** Places where no fight may be held: a car waiting there would drown, fall, or be blown about. */
function dangers(level: LevelData, fight: LevelFight): { what: string; from: number; to: number }[] {
  return [
    ...(level.lava ?? []).map(({ id, from, to }) => ({ what: `the lava ${id}`, from, to })),
    ...(level.water ?? []).map(({ id, from, to }) => ({ what: `the water ${id}`, from, to })),
    ...(level.bridges ?? []).map(({ id, from, to }) => ({ what: `the bridge ${id}`, from: from[0], to: to[0] })),
    ...(level.sea?.jets ?? []).map(({ id, x, width }) => ({ what: `the bubbles of ${id}`, from: x - width / 2, to: x + width / 2 })),
    ...(level.sea?.currents ?? []).map(({ id, from, to }) => ({ what: `the current ${id}`, from, to })),
    ...(level.drops ?? []).filter(({ y }) => sameStorey(level.tower, y + 5, fight.y)).map(({ id, from, to }) => ({ what: `the gap ${id}`, from, to })),
    ...(level.wreckingBalls ?? []).filter(({ motion }) => sameStorey(level.tower, motion.pivot[1] - motion.length, fight.y)).map((ball) => ({ what: `under ${ball.id}`, from: ball.motion.pivot[0] - ballReach(ball), to: ball.motion.pivot[0] + ballReach(ball) })),
    ...(level.gusts ?? []).map(({ id, path }) => ({ what: `the gust ${id}`, from: path[0]![0], to: path.at(-1)![0] })),
  ];
}

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('the fences of %s', (_id, level) => {
  const fights: readonly LevelFight[] = level.fights ?? [];

  it('are 6 to 8, each with 3 to 7 robots of its own', () => {
    expect(fights.length).toBeGreaterThanOrEqual(6);
    expect(fights.length).toBeLessThanOrEqual(8);
    const everyone = fights.flatMap((fight) => fight.robots);
    expect(new Set(everyone).size).toBe(everyone.length);
    expect(everyone).not.toContain('snapjaw-gate');
    for (const fight of fights) {
      expect(fight.robots.length, fight.id).toBeGreaterThanOrEqual(3);
      expect(fight.robots.length, fight.id).toBeLessThanOrEqual(7);
    }
  });

  it('have a flag close before them, and one soon after, so a fight won stays won', () => {
    for (const fight of fights) {
      expect(fight.x - flagBefore(level, fight), fight.id).toBeLessThan(FLAG_WITHIN_M);
      const past = (thing: { x: number; y: number }) => alongTheWay(level.tower, thing) - alongTheWay(level.tower, fight);
      expect(past(level.checkpoints.find((flag) => past(flag) > 0)!), fight.id).toBeLessThan(FLAG_WITHIN_M);
    }
  });

  it('are on solid ground all the way from the flag to the fence', () => {
    const { world } = start(starterFull, { ...level, robots: [], fights: undefined });
    for (const fight of fights) {
      const back = flagBefore(level, fight);
      for (const { what, from, to } of dangers(level, fight)) expect(from < fight.x && to > back, `${fight.id} is on ${what}`).toBe(false);
      const heights: number[] = [];
      // A little off the whole metres, where one stretch of road joins the next.
      for (let x = back + 0.01; x <= fight.x; x += 0.5) {
        // Up a tower, 60 m up is another floor.
        const ground = level.tower ? groundBelow(world, x, fight.y + 2, 6) : groundBelow(world, x, 60, 100);
        expect(ground, `${fight.id} has no road at ${x}`).not.toBeNull();
        heights.push(ground!);
      }
      expect(Math.max(...heights) - Math.min(...heights), fight.id).toBeLessThanOrEqual(MOST_UP_AND_DOWN_M);
      // The fence stands on the road.
      expect(Math.abs(heights.at(-1)! - fight.y), fight.id).toBeLessThan(1);
    }
  });

  it.each([['the starter car', starterFull, rusher], ["Player 1's car", P1_SAW_CAR, rusher], ['a car that never fires', starterFull, driver]])('%s cannot get through on speed', (_name, build, player) => {
    const { run } = play(build, level, player, rushSeconds(level));
    expect(run.finished).toBe(false);
    // Whoever is past a fence has beaten everyone who held it.
    const got = alongTheWay(level.tower, run.car.pose());
    const states = new Map(run.robots.robots.map((robot) => [robot.id, robot.state]));
    for (const fight of fights.filter((f) => alongTheWay(level.tower, f) < got)) for (const id of fight.robots) expect(states.get(id), id).toBe('destroyed');
  }, 120_000);

  it.each([["Player 1's car", P1_SAW_CAR, fighter], ["Player 2's helicopter", P2_SAW_FLYER, flyingFighter]])('%s gets through by stopping to fight', (_name, build, player) => {
    const { run, wrecks } = play(build, level, player, FENCED.seconds);
    expect(run.finished).toBe(true);
    // The test players never dodge: a real one should do better.
    expect(wrecks).toBeLessThanOrEqual(10);
  }, 120_000);
});
