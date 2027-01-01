/**
 * What the silly weapons do to a robot besides hurting it (Milestone 31).
 *
 * One trick at a time. It wears off, and then the robot shrugs tricks off for
 * a while, so nobody can hold one still for ever. Bosses only take the damage.
 * The device that runs the robots runs these too, and `Robot.trick` goes
 * across with the rest of a robot, so every player sees the same snowman.
 */
import type { World } from 'planck';
import type { GunId } from '../../parts.ts';
import { firstWall, groundBelow } from '../physicsWorld.ts';
import { rollAlong } from './ground.ts';
import { FLYING_KINDS, ROBOTS, timerOnWaking } from './kinds.ts';
import type { Prey, Robot } from './types.ts';

export const TRICK_IDS = ['creamed', 'frozen', 'dragged', 'bubbled', 'bubbly', 'flung', 'slimed', 'dancing', 'dazzled'] as const;
export type TrickId = (typeof TRICK_IDS)[number];

/** How long each lasts, seconds. */
export const TRICK_SECONDS: Record<TrickId, number> = {
  creamed: 4, frozen: 3, dragged: 1.2, bubbled: 2.6, bubbly: 3, flung: 1.6, slimed: 4, dancing: 1.8, dazzled: 2.5,
};

export const TRICKS = {
  /** After a trick, none works on it for this long, seconds. */
  rest: 4,
  /** After a dazzle, which is a small thing, only this long. */
  dazzleRest: 2,
  /** A quick shot needs at least this much of a full one's strength to play one. */
  leastPower: 0.5,
  /** Snapjaw is too big for most of this: tricks last this share of the time on it. */
  bigShare: 0.5,
  /** Slowed robots live this much slower: they move, warn and reload like it. */
  slowTimes: 0.4,
  dragSpeed: 9,
  /** Dragged as near as this to whoever is pulling, middle to middle. */
  dragToM: 3.4,
  /** A dragged flyer comes down to about this high. */
  dragHeight: 1.1,
  /** How far up a bubble floats a robot, and how fast. It pops, and it drops, in the last moments. */
  floatM: 2,
  floatSpeed: 1.4,
  popSeconds: 0.35,
  fallSpeed: 9,
  /** A punch: this fast, for this long, this high. The rest of the trick it lies there seeing stars. */
  flingSpeed: 10,
  flingSeconds: 0.8,
  flingHeight: 1.8,
  /** Cream in its eyes, it aims this far beyond you and above. */
  creamOffX: 6,
  creamOffY: 3.5,
} as const;

/** Small enough to go inside a bubble. */
const BUBBLE_FITS_RADIUS = 0.7;
const HELPLESS: ReadonlySet<TrickId> = new Set(['frozen', 'dragged', 'bubbled', 'flung', 'dancing']);
/** These move it about, so nothing can be left half done. */
const MOVING: ReadonlySet<TrickId> = new Set(['dragged', 'bubbled', 'flung']);

/** The Crystal lamp plays one too, though it's no gun. */
export type TrickMaker = GunId | 'lamp';

const TRICK_OF: Partial<Record<TrickMaker, TrickId>> = {
  pie: 'creamed', snowman: 'frozen', plunger: 'dragged', bubble: 'bubbled', punch: 'flung', slime: 'slimed', boombox: 'dancing', lamp: 'dazzled',
};

/** It can't do anything: no moving, no attacking, no holding up a shield. */
export const isHelpless = (robot: Robot): boolean => robot.trick !== null && HELPLESS.has(robot.trick);

const flies = (robot: Robot) => FLYING_KINDS.includes(robot.kind);

/** What this weapon would do to this robot now, or null if it shrugs it off. */
function trickFor(robot: Robot, weapon: TrickMaker): TrickId | null {
  const trick = TRICK_OF[weapon];
  // A dazzled robot can still be frozen, dragged or danced: the lamp never gets in a weapon's way.
  const busy = robot.trick !== null && (robot.trick !== 'dazzled' || trick === 'dazzled');
  if (!trick || busy || robot.trickRest > 0 || robot.gripped > 0) return null;
  // Halfway through a leap there's no stopping it. A worm has to be lying there.
  if (!flies(robot) && robot.lift > 0.05) return null;
  if (robot.kind === 'moltworm' && robot.state !== 'stunned') return null;
  if (trick === 'bubbled' && ROBOTS[robot.kind].radius > BUBBLE_FITS_RADIUS) return 'bubbly';
  return MOVING.has(trick) && ROBOTS[robot.kind].blocks ? null : trick;
}

/** Whether a flash would do anything to it now. */
export const canDazzle = (robot: Robot): boolean => trickFor(robot, 'lamp') !== null;

/** Plays a weapon's trick on a robot it has just hit. `vx`: which way the hit was going. True if it took. */
export function playTrick(robot: Robot, weapon: TrickMaker, vx: number): boolean {
  const trick = trickFor(robot, weapon);
  if (!trick) return false;
  if (HELPLESS.has(trick)) interrupt(robot);
  robot.trick = trick;
  robot.trickTime = TRICK_SECONDS[trick] * (ROBOTS[robot.kind].blocks ? TRICKS.bigShare : 1);
  // Punched the way the glove was going; dragged back the other way.
  const way = vx >= 0 ? 1 : -1;
  robot.trickWay = trick === 'dragged' ? (way === 1 ? -1 : 1) : way;
  return true;
}

/** Whatever it was in the middle of is off. Being dizzy isn't. */
function interrupt(robot: Robot): void {
  if (robot.state !== 'warning' && robot.state !== 'busy') return;
  Object.assign(robot, { state: 'awake', timer: timerOnWaking(robot.kind), open: 0, shots: 0, leaping: false, hopping: false, leapHit: false });
}

export function endTrick(robot: Robot): void {
  robot.trick = null;
  robot.trickTime = 0;
}

export interface TrickContext {
  world: World;
  dt: number;
  preys: readonly Prey[];
}

/** One robot's step. A helpless one does nothing else in it. */
export function stepTrick(robot: Robot, ctx: TrickContext): void {
  robot.trickRest = Math.max(0, robot.trickRest - ctx.dt);
  if (robot.trick === null) return;
  robot.trickTime -= ctx.dt;
  if (isHelpless(robot)) {
    // So it hurts nobody who touches it, until it's itself again.
    robot.touchRearm = Math.max(robot.touchRearm, 0.3);
    move(robot, ctx);
  }
  if (robot.trickTime > 0) return;
  if (!flies(robot)) robot.lift = 0;
  robot.trickRest = robot.trick === 'dazzled' ? TRICKS.dazzleRest : TRICKS.rest;
  endTrick(robot);
}

function move(robot: Robot, ctx: TrickContext): void {
  const { centreHeight, radius } = ROBOTS[robot.kind];
  switch (robot.trick) {
    case 'frozen':
      // A flyer drops out of the sky, and stands there.
      if (flies(robot)) sinkTo(robot, radius - centreHeight, ctx.dt);
      break;
    case 'dragged':
      drag(robot, ctx);
      if (flies(robot)) sinkTo(robot, TRICKS.dragHeight - centreHeight, ctx.dt);
      break;
    case 'bubbled':
      if (robot.trickTime > TRICKS.popSeconds) robot.lift = Math.min(TRICKS.floatM, robot.lift + TRICKS.floatSpeed * ctx.dt);
      else sinkTo(robot, 0, ctx.dt);
      break;
    case 'flung':
      fling(robot, ctx);
      break;
  }
}

function sinkTo(robot: Robot, lift: number, dt: number): void {
  robot.lift = Math.max(Math.min(robot.lift, lift), robot.lift - TRICKS.fallSpeed * dt);
}

function drag(robot: Robot, { world, dt, preys }: TrickContext): void {
  const way = robot.trickWay;
  const gaps = preys.filter((p) => p.alive()).map((p) => (p.x - robot.x) * way).filter((gap) => gap > 0);
  const room = gaps.length > 0 ? Math.min(...gaps) - TRICKS.dragToM : 0;
  if (room <= 0) return;
  const step = way * Math.min(room, TRICKS.dragSpeed * dt);
  if (flies(robot)) slide(robot, step, world);
  else rollAlong(world, robot, step, 1, 2.5);
}

function fling(robot: Robot, { world, dt }: TrickContext): void {
  const gone = TRICK_SECONDS.flung - robot.trickTime;
  if (gone > TRICKS.flingSeconds) {
    if (!flies(robot)) robot.lift = 0;
    return;
  }
  slide(robot, robot.trickWay * TRICKS.flingSpeed * dt, world);
  const t = gone / TRICKS.flingSeconds;
  if (!flies(robot)) robot.lift = 4 * TRICKS.flingHeight * t * (1 - t);
}

/** Through the air over the ground, if there's ground there to come down on and no wall in the way. */
function slide(robot: Robot, dx: number, world: World): void {
  const { centreHeight, radius } = ROBOTS[robot.kind];
  const centre = { x: robot.x, y: robot.y + robot.lift + centreHeight };
  const x = robot.x + dx;
  if (firstWall(world, centre, { x: x + Math.sign(dx) * radius, y: centre.y }) !== Infinity) return;
  const ground = groundBelow(world, x, robot.y + 1.5, 4);
  if (ground === null) return;
  robot.x = x;
  robot.y = ground;
}

/** How a robot with cream in its eyes sees its prey: not where it is. Whatever it does there lands on nobody. */
export function blinded(robot: Robot, prey: Prey): Prey {
  const beyond = prey.x >= robot.x ? 1 : -1;
  const nothing = () => {};
  return { ...prey, x: prey.x + beyond * TRICKS.creamOffX, y: prey.y + TRICKS.creamOffY, hurt: nothing, shove: nothing, hold: nothing };
}

/** Dazzled, it finishes what it had begun just as badly, and begins nothing new: as far as it can tell there's nobody there. */
export const dazzled = (robot: Robot, prey: Prey): Prey => ({ ...blinded(robot, prey), alive: () => false });
