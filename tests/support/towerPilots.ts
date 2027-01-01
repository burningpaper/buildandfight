/**
 * How a test player finds the way in a level that goes up (Skyscraper Site).
 * Everywhere else, holding right gets you there. Here a player has to drive
 * each floor its own way, wait for lifts and girders, and go when the
 * wrecking ball has just gone by. It does no more than a child would: it
 * looks at what is just ahead, and stops if there's nothing to drive on.
 */
import type { LevelWreckingBall } from '../../shared/level/types.ts';
import { sameStorey, storeyAt } from '../../shared/level/tower.ts';
import type { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { MOVER, type Mover } from '../../shared/sim/movers.ts';
import { footingBelow, groundBelow } from '../../shared/sim/physicsWorld.ts';
import { ballReach, ballTouches } from '../../shared/sim/wreckingBalls.ts';

/** From the middle of a car to where its front wheels need something under them. */
const FRONT_M = 2.1;
/** A step up or down this small is no step at all. */
const STEP_M = 0.55;
const HOPS_M = 1;
/** Jumping down this far is fine, as long as it's still this floor it lands on. */
const JUMPS_DOWN_M = 4.5;
/** How fast it can count on slowing down, m/s². */
const BRAKES = 4;
/** ...and how long that takes to begin, seconds. */
const REACTS_S = 0.45;
/** How fast it reckons on getting going, m/s², and going, m/s. */
const PICKS_UP = 5;
const CRUISES = 10;
/** Near a gap it goes no faster than this, m/s, so as not to roll straight over a girder and off the other side. */
const EASY_DOES_IT = 3.5;
const NEAR_A_GAP_M = 9;
const GAP_IF_BELOW_M = 3.6;
/** Waits for a ball this far from where it could be hit. */
const BALL_ROOM_M = 3.5;
/** ...and on a girder, this far from the middle. */
const WAITS_AT_M = 1.4;
/** It gets on a platform that's pulling away only while this much of it, or more, is still behind the edge. A swinging one only just gets there, so any of it will do. */
const GETS_ON_WITHIN_M = 3;
/** A helicopter keeps this far off the floor. */
const HOVERS_M = 1.2;
/** Nothing on a floor is higher than this above it. */
const DECK_AT_MOST_M = 4;

export type Way = { left?: boolean; right?: boolean };

const towards = (way: number): Way => (way > 0 ? { right: true } : way < 0 ? { left: true } : {});

/** Which way to drive from here: right, in any level but a tower. */
export function onwards(run: ExploreRun): Way {
  const { tower } = run.data;
  if (!tower) return { right: true };
  const { x, y } = run.car.pose();
  const { x: vx } = run.car.chassis.getLinearVelocity();
  const ridden = rideOf(run);
  const floor = storeyAt(tower, y);
  const way = tower.ways[floor]!;
  const last = floor === tower.ways.length - 1;
  const lift = way === 1 ? tower.span : 0;
  if (ridden?.def.look === 'lift') return ridingLift(run, way, lift);
  if (!last && (lift - x) * way < 9) return stopAt(lift, x, vx);
  const speed = vx - (ridden?.vx ?? 0);
  const look = FRONT_M + Math.max(0, speed * way) * REACTS_S + (speed * way) ** 2 / (2 * BRAKES);
  // On a girder, it waits by the end it means to get off at.
  if (!run.car.rotor && (!roadAhead(run, way, look) || leavingWithoutUs(run, way))) return ridden ? stopAt(ridden.x + way * WAITS_AT_M, x, speed) : brake(speed);
  if (!run.car.rotor && !ridden && speed * way > EASY_DOES_IT && gapAhead(run, way)) return brake(speed);
  return ballInTheWay(run, way, vx) ? brake(speed) : towards(way);
}

/** Whether a helicopter should climb. Up a tower it goes by the floor, not by whatever is under it: a girder isn't always there. */
export function climbs(run: ExploreRun, height: number): boolean {
  const { tower } = run.data;
  // Upside down, height is measured from the ceiling, but up is still up.
  if (run.car.down === -1) return run.car.rotor!.heightAboveGround() > height;
  if (!tower || rideOf(run)?.def.look === 'lift') return run.car.rotor!.heightAboveGround() < (tower ? 0.5 : height);
  const { x, y } = run.car.pose();
  const floorY = storeyAt(tower, y) * tower.storey;
  // Up over a deck it's about to come to, and down onto the floor again after it.
  const way = tower.ways[storeyAt(tower, y)]!;
  const deck = Math.max(...[0, 3, 6, 9].map((ahead) => groundBelow(run.world, x + way * ahead, floorY + DECK_AT_MOST_M, DECK_AT_MOST_M + 1) ?? floorY));
  return y < deck + HOVERS_M + 0.6;
}

/** What it's riding. A helicopter rides a lift by hovering just over it. */
function rideOf(run: ExploreRun): Mover | null {
  const { x, y } = run.car.pose();
  if (!run.car.rotor) {
    // Over solid floor, a girder slipping by underneath isn't a ride.
    const floor = groundBelow(run.world, x, y, MOVER.rideHeight);
    const mover = run.movers.under(x, y);
    return mover && (floor === null || floor < mover.y - 0.2) ? mover : null;
  }
  return run.movers.movers.find((m) => m.def.look === 'lift' && Math.abs(m.x - x) < 4 && y > m.y && y < m.y + HOVERS_M + 1.5) ?? null;
}

/** Up it goes. Off, once it's level with the floor and that floor goes the other way. */
function ridingLift(run: ExploreRun, way: number, lift: number): Way {
  const { x, y } = run.car.pose();
  const { x: vx } = run.car.chassis.getLinearVelocity();
  const { tower } = run.data;
  const ridden = rideOf(run)!;
  const floorY = storeyAt(tower!, y) * tower!.storey;
  const arrived = Math.abs(ridden.y - floorY) < 0.15 && Math.abs(lift - x) > tower!.span / 2;
  return arrived ? towards(way) : stopAt(ridden.x, x, vx);
}

/** Drives to `target` and stays there, fast only while it's a long way off. */
function stopAt(target: number, x: number, speed: number): Way {
  const to = target - x;
  const wanted = Math.abs(to) < 0.6 ? 0 : Math.sign(to) * Math.min(CRUISES, Math.sqrt(BRAKES * Math.abs(to)));
  return Math.abs(wanted - speed) < 0.6 ? {} : towards(wanted - speed);
}

const brake = (speed: number): Way => (Math.abs(speed) > 0.8 ? towards(-speed) : {});

/** Whether there's something to drive on, all the way from here to `look` metres ahead. */
function roadAhead(run: ExploreRun, way: number, look: number): boolean {
  const { x, y } = run.car.pose();
  let height = footingBelow(run.world, x, y + 0.3, 3)?.y ?? y - 1;
  // With some speed on, a gap smaller than a wheel's reach is nothing to stop for.
  let overHole = false;
  let hop = run.car.chassis.getLinearVelocity().x * way > 3 ? HOPS_M : 0;
  for (let ahead = 0.5; ahead <= look; ahead += 0.5) {
    const footing = footingBelow(run.world, x + way * ahead, height + MOVER.thickness + 1, 3);
    if (footing && Math.abs(footing.y - height) <= STEP_M) {
      height = footing.y;
      overHole = false;
      continue;
    }
    if (hop > 0) {
      hop -= 0.5;
      overHole = true;
      continue;
    }
    const floor = groundBelow(run.world, x + way * ahead, height, JUMPS_DOWN_M);
    // Down off a girder's end is into the gap: only off solid ground.
    return floor !== null && run.movers.under(x, y) === null && sameStorey(run.data.tower, floor, height);
  }
  return !overHole;
}

/** Whether the platform it's about to roll onto is already on its way out from under it: the next one will do. */
function leavingWithoutUs(run: ExploreRun, way: number): boolean {
  if (rideOf(run)) return false;
  const front = run.car.pose().x + way * (FRONT_M + 0.5);
  const { y } = run.car.pose();
  const next = run.movers.under(front, y);
  if (!next || next.vx * way < 1 || groundBelow(run.world, front, y, 2) !== null) return false;
  const half = next.def.top.at(-1)![0];
  return (front - next.x) * way + half < (next.def.motion.kind === 'loop' ? GETS_ON_WITHIN_M : 0.8);
}

/** Whether the deck itself stops, somewhere just ahead. A floor further down than this is no reason to hurry. */
function gapAhead(run: ExploreRun, way: number): boolean {
  const { x, y } = run.car.pose();
  for (let ahead = 1; ahead <= NEAR_A_GAP_M; ahead += 1) if (groundBelow(run.world, x + way * ahead, y, GAP_IF_BELOW_M) === null) return true;
  return false;
}

/** How far to either side of a ball's cable this vehicle could be hit, metres. High up at the ends of its swing, a ball goes over. */
function hitsWithin(ball: LevelWreckingBall, y: number): number {
  const { period, pivot } = ball.motion;
  const beats = Array.from({ length: 24 }, (_, i) => (period * i) / 24);
  let reach = ballReach(ball) + FRONT_M;
  while (reach > 0 && !beats.some((time) => ballTouches(ball, time, { x: pivot[0] + reach, y }))) reach -= 0.25;
  return reach;
}

/** Whether it would meet a wrecking ball by driving on now. */
function ballInTheWay(run: ExploreRun, way: number, vx: number): boolean {
  const { x, y } = run.car.pose();
  const stopping = (vx * vx) / (2 * BRAKES);
  for (const ball of run.wreckingBalls.balls) {
    const { pivot, length } = ball.motion;
    const ahead = (pivot[0] - x) * way;
    if (!sameStorey(run.data.tower, y, pivot[1] - length) || ahead < 0 || ahead > ballReach(ball) + BALL_ROOM_M + stopping) continue;
    const reach = hitsWithin(ball, y);
    // Already under it: too late to stop.
    if (ahead < reach || ahead > reach + BALL_ROOM_M + stopping) continue;
    let [gone, speed] = [0, Math.max(0, vx * way)];
    for (let t = 0; gone < ahead + reach; t += 0.05) {
      if (ballTouches(ball, run.movers.time + t, { x: x + way * gone, y })) return true;
      speed = Math.min(CRUISES, speed + PICKS_UP * 0.05);
      gone += speed * 0.05;
    }
  }
  return false;
}
