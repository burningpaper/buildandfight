/**
 * Goes for a purple chest the way somebody who has seen it would: on past it,
 * round, and back. A blue one it only drives past, as everybody does.
 */
import type { Build } from '../../shared/build.ts';
import { alongTheWay, sameStorey } from '../../shared/level/tower.ts';
import type { LevelCache, LevelData } from '../../shared/level/types.ts';
import { ExploreRun, type RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { driver, fly } from './pilots.ts';
import { play } from './play.ts';
import { climbs, onwards } from './towerPilots.ts';

export const ledgeOf = (level: LevelData, cache: LevelCache) => level.ledges?.find((ledge) => ledge.id === `${cache.id}-ledge`);

/** A little past the foot of its ledge; or past the cache itself, if it's down a hole. */
export function turningPlace(level: LevelData, cache: LevelCache): number {
  const ledge = ledgeOf(level, cache);
  return ledge ? ledge.points.at(-1)![0] + 4 : cache.x + 6.5;
}

/** The furthest flag that comes before the place to turn round. */
function flagBefore(level: LevelData, turnAt: number, y: number): number {
  return level.checkpoints.reduce((best, flag, i) => (flag.x < turnAt && Math.abs(flag.y - y) < 8 ? i : best), 0);
}

/** The level as it is by then: the fences before the cache are open, and whoever held them is beaten. */
function fencesBehind(level: LevelData, turnAt: number, y: number): LevelData {
  const over = (level.fights ?? []).filter((fight) => fight.x < turnAt && sameStorey(level.tower, y, fight.y));
  const beaten = new Set(over.flatMap((fight) => fight.robots));
  return { ...level, fights: level.fights?.filter((fight) => !over.includes(fight)), robots: level.robots.filter((robot) => !beaten.has(robot.id)) };
}

/** Drives on past the cache, easing off, turns round, and goes back for it. */
function turnBack(cache: LevelCache, turnAt: number) {
  let turned = false;
  return (run: ExploreRun): RunControls => {
    const { x, vx } = run.car.pose();
    if (x > turnAt) turned = true;
    if (x < cache.x - 6) turned = false;
    const easy = Math.abs(x - turnAt) < 22 && vx > 6;
    const way = !turned && easy ? {} : turned ? { left: x > cache.x, right: x < cache.x } : onwards(run);
    return { ...NO_CONTROLS, ...way, fire: true, ...fly(run.car.rotor !== null && climbs(run, 1)) };
  };
}

export function goFor(level: LevelData, cache: LevelCache, build: Build, seconds = 60) {
  const turnAt = turningPlace(level, cache);
  const run = new ExploreRun(build, fencesBehind(level, turnAt, cache.y), defaultTuning(), 'me', flagBefore(level, turnAt, cache.y));
  return { run, ...play(run, turnBack(cache, turnAt), seconds, (events) => events.some((e) => e.type === 'cacheTouched' && e.id === cache.id)) };
}

/** The last flag on the way to a blue one. */
function flagOnTheWayTo({ checkpoints, tower }: LevelData, cache: LevelCache): number {
  return checkpoints.reduce((last, flag, i) => (alongTheWay(tower, flag) < alongTheWay(tower, cache) ? i : last), 0);
}

/** How far a run has gone past a place. */
const past = (run: ExploreRun, place: { x: number; y: number }) => alongTheWay(run.data.tower, run.car.pose()) - alongTheWay(run.data.tower, place);

/** Drives by from the flag before it, never turning back: until it opens, or is well behind. A helicopter flies at `height`. */
export function driveBy(level: LevelData, cache: LevelCache, build: Build, height: number, seconds = 40) {
  const run = new ExploreRun(build, fencesBehind(level, cache.x, cache.y), defaultTuning(), 'me', flagOnTheWayTo(level, cache));
  const pilot = (r: ExploreRun): RunControls => ({ ...driver(r), ...(r.car.rotor ? fly(climbs(r, height)) : {}) });
  return { run, ...play(run, pilot, seconds, (events) => past(run, cache) > 8 || events.some((e) => e.type === 'cacheTouched' && e.id === cache.id)) };
}
