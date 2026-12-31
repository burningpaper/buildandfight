/**
 * What a robot does about a player it can't get at: over a gap, or up on a
 * ledge. Standing there to be shot would make every cliff
 * a safe place to win a fight from, so it backs off out of range and waits.
 * The moment the player is within reach it's after them again.
 *
 * The ones that fly never need to hide. A Blockhead's rockets fly
 * further than any gun, so it goes on firing from its hiding place.
 *
 * What it remembers (how long it has been cut off, whether it's hiding) stays
 * on the device that runs the robots. If another takes over, it works the
 * same out again within a couple of seconds.
 */
import type { World } from 'planck';
import { groundBelow } from '../physicsWorld.ts';
import { FIGHTING } from './fighting.ts';
import { rollAlong } from './ground.ts';
import { BLOCKHEAD, BOINGO, RUMBLEBALL, ZIPBUG, type RobotKind } from './kinds.ts';
import { CHATTERBOX } from './chatterbox.ts';
import { MOLTWORM } from './moltworm.ts';
import { RIVETRON } from './rivetron.ts';
import type { Road } from './road.ts';
import type { BrainContext, Prey, Robot } from './types.ts';

/** A player higher over the road than this, and not flying, is standing on something robots can't climb, metres. */
const OUT_OF_REACH_M = 4;
/** Back within reach means this far onto the road, so a robot doesn't dither when someone stands at its edge, metres. */
const WELL_ONTO_ROAD_M = 2;

/** The kinds that hide, and how fast they roll away, m/s. A Boingo hops instead. */
const HIDERS: Partial<Record<RobotKind, number>> = {
  zipbug: FIGHTING.zipbugSpeed,
  rumbleball: FIGHTING.rumbleballFollowSpeed,
  blockhead: FIGHTING.blockheadHideSpeed,
  boingo: 0,
  chatterbox: FIGHTING.rumbleballFollowSpeed,
  rivetron: FIGHTING.rumbleballFollowSpeed,
  moltworm: FIGHTING.rumbleballFollowSpeed,
};

interface Mind {
  /** Seconds the player has been out of reach. */
  cutOff: number;
  hiding: boolean;
}

export class Hiding {
  private readonly minds = new Map<Robot, Mind>();

  /** Everyone has gone home: nobody is cut off from anybody. */
  forget(robot: Robot): void {
    this.minds.delete(robot);
  }

  /** Whether this robot could get to where the player is. Kinds that never hide always can. */
  canReach(robot: Robot, prey: Prey, road: Road): boolean {
    if (HIDERS[robot.kind] === undefined) return true;
    const left = Math.min(robot.homeX, robot.kind === 'boingo' ? road.hopLeft : road.left);
    if (prey.x < left + (this.minds.get(robot)?.hiding ? WELL_ONTO_ROAD_M : 0)) return false;
    const ground = road.heightAt(prey.x);
    return prey.flying === true || ground === null || prey.y - ground < OUT_OF_REACH_M;
  }

  /**
   * Hides the robot if it's cut off from the player it's after. True if it's
   * hiding, and so doesn't come any closer. An attack is always finished first.
   */
  hide(robot: Robot, road: Road, { prey, preys, dt, world, fences }: BrainContext): boolean {
    const speed = HIDERS[robot.kind];
    if (speed === undefined || robot.state === 'asleep') return false;
    const mind = this.mindOf(robot);
    const cutOff = !this.canReach(robot, prey, road);
    mind.cutOff = cutOff ? mind.cutOff + dt : 0;
    if (!cutOff) mind.hiding = false;
    if (mind.cutOff < FIGHTING.hideAfterSeconds || !free(robot) || !prey.alive()) return false;
    mind.hiding = true;
    robot.cooldown = Math.max(0, robot.cooldown - dt);
    robot.recoil = Math.max(0, robot.recoil - dt);
    const nearest = Math.min(...preys.filter((p) => p.alive()).map((p) => Math.abs(p.x - robot.x)));
    if (nearest >= FIGHTING.hideM) return true;
    backAway(world, robot, robot.x >= prey.x ? 1 : -1, speed * dt, FIGHTING.hideM - nearest, fences);
    return true;
  }

  private mindOf(robot: Robot): Mind {
    let mind = this.minds.get(robot);
    if (!mind) this.minds.set(robot, (mind = { cutOff: 0, hiding: false }));
    return mind;
  }
}

/** Not in the middle of an attack. A Blockhead can walk while it fires. */
const free = (robot: Robot) => robot.state === 'awake' || robot.kind === 'blockhead';

/** How each rolling kind copes with bumps. */
const LEGS: Partial<Record<RobotKind, { maxStepUp: number; maxDrop: number }>> = {
  zipbug: ZIPBUG, rumbleball: RUMBLEBALL, blockhead: BLOCKHEAD, chatterbox: CHATTERBOX, rivetron: RIVETRON, moltworm: MOLTWORM,
};

/** One step further from the player: a Boingo hops, the others roll. `needed` is how far it still has to go. */
function backAway(world: World, robot: Robot, way: 1 | -1, distance: number, needed: number, fences: { left: number; right: number }): void {
  robot.facing = way;
  const legs = LEGS[robot.kind];
  if (legs) {
    rollAlong(world, robot, way * distance, legs.maxStepUp, legs.maxDrop);
    return;
  }
  if (robot.cooldown > 0) return;
  const room = way > 0 ? fences.right - robot.x : robot.x - fences.left;
  const hop = Math.min(FIGHTING.boingoHop, needed + 1, room - 1);
  if (hop < 1) return;
  const toX = robot.x + way * hop;
  if (groundBelow(world, toX, robot.y + BOINGO.hopHeight, BOINGO.hopHeight + FIGHTING.boingoHopDown) === null) return;
  Object.assign(robot, { state: 'busy', hopping: true, timer: 0, fromX: robot.x, toX });
}
