/**
 * Giant's Playroom's marbles, each as big as a car, and the run they come down.
 *
 * While a car is near, a marble comes down the track every few seconds. You
 * see and hear it coming all the way along (the warning), then it drops off
 * the end and rolls along the road, towards the car. Hop it, get out of its
 * way, or shoot it: a shell sends it back the way it came. Whatever it rolls
 * into gets flattened, and it isn't fussy: robots count.
 *
 * Some runs have a switch by the end of the track. Shoot it or bump it, and the marbles
 * after that roll the other way, towards the robots. Nobody needs it to
 * finish.
 *
 * Each player has marbles of their own, as with logs and snowballs. The
 * robots are shared, though, so a marble only says which robot it met, and
 * the run passes that on the way it passes on a shell's hit.
 *
 * Metres, x right, y up.
 */
import type { World } from 'planck';
import type { GroundPoint } from '../level/features.ts';
import type { LevelMarbleRun } from '../level/types.ts';
import type { Target } from './turrets.ts';
import { groundBelow } from './physicsWorld.ts';
import { carBox, overlaps } from './robots/boxes.ts';
import { CAR_HALF_LENGTH, CAR_RIDE_HEIGHT, ROBOTS, isUnderground, type Prey, type Robot, type RobotKind } from './robots/index.ts';

export const MARBLE = {
  /** About as tall as a car. */
  radius: 0.8,
  /** Down the track at this speed, m/s. Tracks are long enough to make it a fair warning. */
  trackSpeed: 8,
  gravity: 14,
  /** On the road: from this speed, faster and faster (m/s²), up to this one. */
  startSpeed: 3,
  acceleration: 3,
  topSpeed: 6.5,
  /** Sent back by a shell, it goes this fast at once. */
  sentBackSpeed: 11,
  /**
   * Wheels this far off the ground pass over it. It's 1.6 m tall and a hop
   * reaches 1.7 m, so an honest test would need perfect timing. This leaves a
   * standing car about a quarter of a second to get it right.
   */
  hopHeight: 0.7,
  /** It has to come this far past a bumper to count, as a round thing has nothing at its corners. */
  bumperReach: 0.5,
  /** A step up taller than this stops it dead. */
  maxStepUp: 0.5,
  /** Five of these wreck a car, never one. */
  damage: 20,
  /** The shove the way it was rolling, and up, m/s. */
  shove: 6,
  shoveUp: 2.5,
} as const;

/**
 * What a marble does to a robot. Small ones are gone, even with two players'
 * health (three players' takes one more hit); bigger ones are dented;
 * Snapjaw hardly notices. No more than 100, the most the server lets one hit do.
 */
export const MARBLE_DAMAGE: Record<RobotKind, number> = { zipbug: 100, buzzbolt: 100, boingo: 90, rumbleball: 90, blockhead: 90, snapjaw: 15, chatterbox: 90, rivetron: 90, stormpuff: 60, saucerer: 60, moltworm: 60 };

export const SWITCH = {
  radius: 0.5,
  /** Hit or bumped, it takes no notice for this long, seconds. */
  restSeconds: 1.5,
  /** With a robot or a rocket this close, the cannon has better things to aim at: a little over its range, metres. */
  quietWithin: 27,
} as const;

/** How many colours marbles come in. */
const COLOURS = 6;
/** How far down to look for the road under one. */
const LOOK_DOWN_M = 60;

export interface Marble {
  id: string;
  /** Which colour it is: 0 to 5, in the design's order. */
  colour: number;
  /** Coming down the track (nothing can touch it), dropping off the end, on the road, or finished with. */
  state: 'coming' | 'falling' | 'rolling' | 'gone';
  /** Its centre. */
  x: number;
  y: number;
  /** 1 rolling right, -1 rolling left. */
  way: 1 | -1;
  speed: number;
  /** How far it has rolled, for drawing it turning. */
  rolled: number;
}

export interface MarbleRun {
  readonly def: LevelMarbleRun;
  readonly marbles: Marble[];
  /** Which way the next marble will roll: -1 towards the cars, until the switch is hit. */
  way: 1 | -1;
}

export type MarbleEvent =
  /** One has started down the track. */
  | { type: 'marbleComing'; id: string; x: number; y: number }
  /** It dropped off the end, onto the road. */
  | { type: 'marbleLanded'; id: string; x: number; y: number }
  /** A shell sent it back. */
  | { type: 'marbleTurned'; id: string; x: number; y: number }
  /** It broke: on a car, on a robot, or at the end of its road. */
  | { type: 'marbleBroken'; id: string; x: number; y: number; colour: number; hit: 'car' | 'robot' | null }
  | { type: 'marbleSwitched'; id: string; x: number; y: number; way: 1 | -1 };

/** A marble met a robot. The run hurts the robot, as it does when a shell hits. */
export interface MarbleHit {
  robotId: string;
  damage: number;
  x: number;
  y: number;
}

/** What only the simulation needs to know about a marble. */
interface MovingMarble extends Marble {
  /** How far along the track it is. */
  along: number;
  dropSpeed: number;
  /** A shell sent it back: it can't hurt whoever fired it. */
  sentBack: boolean;
}

interface MovingRun extends MarbleRun {
  marbles: MovingMarble[];
  /** Seconds until the next marble may set off. */
  wait: number;
  switchRest: number;
  /** The car was touching the switch last step, so leaning on it counts once. */
  switchTouched: boolean;
}

export class Marbles {
  readonly runs: MarbleRun[];
  private readonly moving: MovingRun[];
  /** Marbles so far, over all the runs: it names them and picks their colours. */
  private made = 0;

  constructor(
    protected readonly world: World,
    data: readonly LevelMarbleRun[] = [],
  ) {
    this.moving = data.map((def) => ({ def, marbles: [], way: -1, wait: 0, switchRest: 0, switchTouched: false }));
    this.runs = this.moving;
  }

  /** No marbles about, and every switch as it was: after a respawn. */
  reset(): void {
    for (const run of this.moving) {
      run.marbles.length = 0;
      Object.assign(run, { way: -1, wait: 0, switchRest: 0, switchTouched: false });
    }
  }

  /** One step. `fences` holds the x of every fence still shut. */
  step(dt: number, prey: Prey, robots: readonly Robot[], fences: readonly number[]): { events: MarbleEvent[]; hits: MarbleHit[] } {
    const events: MarbleEvent[] = [];
    const hits: MarbleHit[] = [];
    for (const run of this.moving) {
      // Broken ones stay for one step, so that whoever draws them sees them go.
      if (run.marbles.some(isGone)) run.marbles.splice(0, run.marbles.length, ...run.marbles.filter((m) => !isGone(m)));
      this.sendNext(run, dt, prey, events);
      this.bumpSwitch(run, dt, prey, events);
      for (const marble of run.marbles) {
        this.move(marble, run, dt, events);
        if (marble.state === 'falling' || marble.state === 'rolling') this.meet(marble, run.def, prey, robots, fences, events, hits);
      }
    }
    return { events, hits };
  }

  /**
   * What a cannon can aim at: the marbles coming at the car, and a switch
   * still set against it, as long as there's no robot or rocket to shoot
   * instead (`others`). Marbles rolling away, or already sent back, are left
   * alone, so they never draw fire from a fight.
   */
  targets(car: { x: number; y: number }, others: readonly Target[]): Target[] {
    const targets: Target[] = [];
    const busy = others.some((t) => Math.hypot(t.x - car.x, t.y - car.y) < SWITCH.quietWithin);
    for (const run of this.moving) {
      for (const marble of run.marbles) {
        if (marble.state === 'rolling' && marble.way === -1 && marble.x > car.x) {
          targets.push({ id: marble.id, x: marble.x, y: marble.y, radius: MARBLE.radius, shellDamage: 0, urgent: true });
        }
      }
      const at = run.def.switch;
      if (at && !busy && run.way === -1 && run.switchRest <= 0) targets.push({ id: switchId(run), ...at, radius: SWITCH.radius, shellDamage: 0 });
    }
    return targets;
  }

  /** A shell hit something. Null if it was neither a marble nor a switch. */
  hit(id: string): MarbleEvent[] | null {
    const events: MarbleEvent[] = [];
    for (const run of this.moving) {
      if (run.def.switch && id === switchId(run)) {
        if (run.switchRest <= 0) flip(run, events);
        return events;
      }
      const marble = run.marbles.find((m) => m.id === id);
      if (!marble) continue;
      if (marble.state === 'rolling' && marble.way === -1) sendBack(marble, events);
      return events;
    }
    return null;
  }

  // ---------------------------------------------------------------- the run

  private sendNext(run: MovingRun, dt: number, prey: Prey, events: MarbleEvent[]): void {
    const { def } = run;
    run.wait = Math.max(0, run.wait - dt);
    if (run.wait > 0 || !prey.alive() || prey.x < def.trigger || prey.x > def.until) return;
    run.wait = def.every;
    const { x, y } = onTrack(def.track, 0)!;
    const number = this.made++;
    const id = `${def.id}-marble-${number}`;
    // Which way it will roll is settled at the end of the track, so a switch hit in time still counts.
    run.marbles.push({ id, colour: number % COLOURS, state: 'coming', x, y, way: run.way, speed: MARBLE.trackSpeed, rolled: 0, along: 0, dropSpeed: 0, sentBack: false });
    events.push({ type: 'marbleComing', id, x, y });
  }

  private bumpSwitch(run: MovingRun, dt: number, prey: Prey, events: MarbleEvent[]): void {
    const at = run.def.switch;
    if (!at) return;
    run.switchRest = Math.max(0, run.switchRest - dt);
    const { radius } = SWITCH;
    const touching = prey.alive() && overlaps(carBox(prey), { minX: at.x - radius, maxX: at.x + radius, minY: at.y - radius, maxY: at.y + radius });
    if (touching && !run.switchTouched && run.switchRest <= 0) flip(run, events);
    run.switchTouched = touching;
  }

  // ---------------------------------------------------------------- one marble

  private move(marble: MovingMarble, run: MovingRun, dt: number, events: MarbleEvent[]): void {
    if (marble.state === 'coming') this.comeDown(marble, run, dt);
    else if (marble.state === 'falling') this.fall(marble, dt, events);
    else if (marble.state === 'rolling') this.roll(marble, dt, events);
  }

  private comeDown(marble: MovingMarble, run: MovingRun, dt: number): void {
    const step = marble.speed * dt;
    marble.along += step;
    const next = onTrack(run.def.track, marble.along);
    if (!next) {
      marble.state = 'falling';
      marble.way = run.way;
      marble.speed = 0;
      return;
    }
    marble.rolled += Math.sign(next.x - marble.x) * step;
    marble.x = next.x;
    marble.y = next.y;
  }

  private fall(marble: MovingMarble, dt: number, events: MarbleEvent[]): void {
    const ground = this.dropTowards(marble, dt);
    if (ground === null) return breakUp(marble, null, events);
    if (marble.y > ground + MARBLE.radius) return;
    marble.state = 'rolling';
    marble.speed = MARBLE.startSpeed;
    events.push({ type: 'marbleLanded', id: marble.id, x: marble.x, y: marble.y });
  }

  private roll(marble: MovingMarble, dt: number, events: MarbleEvent[]): void {
    if (!marble.sentBack) marble.speed = Math.min(MARBLE.topSpeed, marble.speed + MARBLE.acceleration * dt);
    const step = marble.way * marble.speed * dt;
    marble.x += step;
    marble.rolled += step;
    // Off the edge of a book it drops; at the foot of one it stops.
    if (this.dropTowards(marble, dt) === null) breakUp(marble, null, events);
  }

  /** Lets it fall, but no further than the road under it. Returns the road's height, or null if a wall is in the way. */
  private dropTowards(marble: MovingMarble, dt: number): number | null {
    const foot = marble.y - MARBLE.radius;
    const ground = groundBelow(this.world, marble.x, foot + MARBLE.maxStepUp, LOOK_DOWN_M);
    if (ground === null) return null;
    marble.dropSpeed += MARBLE.gravity * dt;
    const fallen = marble.y - marble.dropSpeed * dt;
    if (fallen <= ground + MARBLE.radius) marble.dropSpeed = 0;
    marble.y = Math.max(ground + MARBLE.radius, fallen);
    return ground;
  }

  /** Whatever it rolls into, it breaks on: the car, a robot, a shut fence, or the end of its road. */
  private meet(marble: MovingMarble, def: LevelMarbleRun, prey: Prey, robots: readonly Robot[], fences: readonly number[], events: MarbleEvent[], hits: MarbleHit[]): void {
    const { x, y, way } = marble;
    if (!marble.sentBack && prey.alive() && reaches(marble, prey)) {
      prey.hurt({ amount: MARBLE.damage, from: { x, y }, shieldBlocks: false });
      prey.shove(way * MARBLE.shove, MARBLE.shoveUp);
      return breakUp(marble, 'car', events);
    }
    const robot = robots.find((r) => inTheWay(marble, r));
    if (robot) {
      hits.push({ robotId: robot.id, damage: MARBLE_DAMAGE[robot.kind], x, y });
      return breakUp(marble, 'robot', events);
    }
    const atFence = fences.some((fence) => (fence - x) * way > 0 && (fence - x) * way <= MARBLE.radius);
    const atEnd = way === -1 ? x <= def.leftEnd : x >= def.rightEnd;
    if (atFence || atEnd) breakUp(marble, null, events);
  }
}

const isGone = (marble: Marble) => marble.state === 'gone';

const switchId = (run: MarbleRun) => `${run.def.id}-switch`;

function flip(run: MovingRun, events: MarbleEvent[]): void {
  run.way = run.way === 1 ? -1 : 1;
  run.switchRest = SWITCH.restSeconds;
  events.push({ type: 'marbleSwitched', id: run.def.id, ...run.def.switch!, way: run.way });
}

function sendBack(marble: MovingMarble, events: MarbleEvent[]): void {
  marble.way = 1;
  marble.speed = MARBLE.sentBackSpeed;
  marble.sentBack = true;
  events.push({ type: 'marbleTurned', id: marble.id, x: marble.x, y: marble.y });
}

function breakUp(marble: MovingMarble, hit: 'car' | 'robot' | null, events: MarbleEvent[]): void {
  marble.state = 'gone';
  const { id, x, y, colour } = marble;
  events.push({ type: 'marbleBroken', id, x, y, colour, hit });
}

/** Where the middle of a marble is, resting on the track `along` metres from its start; null past the open end. */
function onTrack(track: readonly GroundPoint[], along: number): { x: number; y: number } | null {
  let left = along;
  for (let i = 1; i < track.length; i++) {
    const [ax, ay] = track[i - 1]!;
    const [bx, by] = track[i]!;
    const length = Math.hypot(bx - ax, by - ay);
    if (left <= length) return { x: ax + ((bx - ax) * left) / length, y: ay + ((by - ay) * left) / length + MARBLE.radius };
    left -= length;
  }
  return null;
}

/** Whether it touches the car: rolling, it passes under a good enough hop; falling, it has to land on it. */
function reaches(marble: Marble, prey: Prey): boolean {
  const { minX, maxX, minY, maxY } = carBox(prey);
  if (marble.state === 'rolling') {
    const foot = marble.y - MARBLE.radius;
    const beside = Math.abs(marble.x - prey.x) < CAR_HALF_LENGTH + MARBLE.bumperReach;
    return beside && prey.y - CAR_RIDE_HEIGHT - foot < MARBLE.hopHeight && maxY > foot;
  }
  const nearX = Math.max(minX, Math.min(marble.x, maxX));
  const nearY = Math.max(minY, Math.min(marble.y, maxY));
  return Math.hypot(marble.x - nearX, marble.y - nearY) < MARBLE.radius;
}

/** Whether it touches a robot. A Buzzbolt hovers over it, and it rolls under a leaping Boingo, which nothing can hurt. */
function inTheWay(marble: Marble, robot: Robot): boolean {
  if (robot.state === 'destroyed' || robot.state === 'away' || isUnderground(robot)) return false;
  if (robot.kind === 'boingo' && robot.lift > 0.05) return false;
  const { radius, centreHeight } = ROBOTS[robot.kind];
  return Math.hypot(marble.x - robot.x, marble.y - robot.y - robot.lift - centreHeight) < MARBLE.radius + radius;
}
