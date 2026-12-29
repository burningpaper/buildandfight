/**
 * A level's own dangers, besides its robots: Moon Base's meteors, and Frozen
 * Peak's giant snowball and its icicles (LEVELS.md: "a giant snowball chasing you down the long
 * slide, and icicles that wobble before they drop").
 *
 * All play fair, like the robots: they always warn first.
 *
 * - The snowball waits at the top of the slide. When a car rolls past its
 *   trigger it rumbles for a moment (the warning), then rolls down after
 *   the car, faster and faster, up to a speed a car driving flat out can
 *   stay ahead of. A car that stops to fight on the slide gets caught. Being
 *   caught is a big hit and a shove, not a wreck; the snowball bursts. It
 *   also bursts at the bottom of the slide, before the flag there.
 * - An icicle wobbles for a second when a car comes close underneath, then
 *   drops. A car going at speed is long past; a slow one gets hit.
 * - A meteor's shadow grows on the ground as a car comes near, for more than
 *   a second, and then the meteor streaks down onto it. At full speed you
 *   arrive just as it does: brake, or boost past. It keeps falling there for
 *   as long as you hang about in front of it. Dino Volcano's lava bombs keep
 *   the same rules, with a glowing mark for a shadow.
 *
 * Everything comes back after a respawn (`reset`), so the slide and the
 * overhang are as dangerous the second time.
 *
 * Metres, x right, y up.
 */
import type { World } from 'planck';
import type { LevelData, LevelIcicle, LevelMeteor, LevelSnowball } from '../level/types.ts';
import { groundBelow } from './physicsWorld.ts';
import type { Prey } from './robots/index.ts';

export const SNOWBALL = {
  radius: 1.6,
  /** The rumble before it rolls, seconds. */
  rumbleSeconds: 1.2,
  startSpeed: 4,
  /** m/s². */
  acceleration: 3,
  /** Slower than a car driving flat out down the slide, so keeping going gets away. */
  topSpeed: 13,
  damage: 35,
  /** The shove forward when it hits, m/s. */
  shove: 8,
} as const;

export const ICICLE = {
  length: 1.2,
  /** How close underneath a car has to come (horizontally, either side) to set it wobbling. */
  triggerRange: 6,
  wobbleSeconds: 1,
  gravity: 20,
  damage: 18,
} as const;

export const METEOR = {
  radius: 0.55,
  /** How near a car comes before the shadow appears, metres: about two seconds' drive. */
  triggerRange: 22,
  /** A car this far past it is left alone. */
  pastRange: 3,
  /** The shadow grows for this long before anything falls, seconds. */
  shadowSeconds: 1.2,
  fallSeconds: 0.6,
  /** Where it comes from, next to where it lands, metres. */
  fromX: 9,
  fromY: 11,
  /** It hurts a car this close to where it lands. */
  blastRadius: 1.8,
  damage: 16,
  /** The knock away from it and up, m/s. */
  shove: 4,
  shoveUp: 3,
  /** The rest before the next one falls on the same spot, seconds. */
  restSeconds: 3.5,
} as const;

/** How far the car's box reaches from its centre (matches the robots' idea of the car). */
const CAR_HALF_LENGTH = 1.9;
const CAR_TOP = 0.9;
const CAR_BOTTOM = 0.7;

export type HazardEvent =
  | { type: 'snowballRumble'; id: string; x: number; y: number }
  | { type: 'snowballBurst'; id: string; x: number; y: number; hit: boolean }
  | { type: 'icicleWobble'; id: string; x: number; y: number }
  | { type: 'icicleShatter'; id: string; x: number; y: number; hit: boolean }
  | { type: 'meteorWarning'; id: string; x: number; y: number }
  | { type: 'meteorLanded'; id: string; x: number; y: number; hit: boolean };

export interface Snowball {
  id: string;
  state: 'waiting' | 'rumbling' | 'rolling' | 'gone';
  /** Its centre. */
  x: number;
  y: number;
  speed: number;
  /** How far it has rolled, for drawing it turning. */
  rolled: number;
  timer: number;
}

export interface Icicle {
  id: string;
  x: number;
  /** Where its root hangs from. */
  rootY: number;
  state: 'hanging' | 'wobbling' | 'falling' | 'shattered';
  /** How far it has fallen from its root. */
  drop: number;
  speed: number;
  timer: number;
}

export interface Meteor {
  id: string;
  /** Where it lands. */
  x: number;
  groundY: number;
  lavaBomb: boolean;
  state: 'waiting' | 'shadow' | 'falling' | 'resting';
  /** Seconds since this state began. */
  timer: number;
}

/** Where a falling meteor's middle is now. */
export function meteorAt(meteor: Meteor): { x: number; y: number } {
  const left = Math.max(0, 1 - meteor.timer / METEOR.fallSeconds);
  // A lava bomb comes over the top of an arc and drops; a meteor streaks straight in.
  const height = meteor.lavaBomb ? 1 - (1 - left) ** 2 : left;
  return { x: meteor.x + METEOR.fromX * left, y: meteor.groundY + METEOR.fromY * height };
}

export class Hazards {
  readonly snowballs: Snowball[];
  readonly icicles: Icicle[];
  readonly meteors: Meteor[];

  constructor(
    private readonly world: World,
    private readonly data: LevelData['hazards'],
  ) {
    this.snowballs = (data?.snowballs ?? []).map((def) => this.freshSnowball(def));
    this.icicles = (data?.icicles ?? []).map(freshIcicle);
    this.meteors = (data?.meteors ?? []).map((def) => this.freshMeteor(def));
  }

  /** Everything back where it started: after a respawn. */
  reset(): void {
    (this.data?.snowballs ?? []).forEach((def, i) => (this.snowballs[i] = this.freshSnowball(def)));
    (this.data?.icicles ?? []).forEach((def, i) => (this.icicles[i] = freshIcicle(def)));
    for (const meteor of this.meteors) enter(meteor, 'waiting');
  }

  step(dt: number, prey: Prey): HazardEvent[] {
    const events: HazardEvent[] = [];
    const defs = this.data?.snowballs ?? [];
    this.snowballs.forEach((ball, i) => this.stepSnowball(ball, defs[i]!, dt, prey, events));
    for (const icicle of this.icicles) this.stepIcicle(icicle, dt, prey, events);
    for (const meteor of this.meteors) this.stepMeteor(meteor, dt, prey, events);
    return events;
  }

  private freshSnowball(def: LevelSnowball): Snowball {
    return { id: def.id, state: 'waiting', x: def.from, y: this.centreAt(def.from, Infinity), speed: 0, rolled: 0, timer: 0 };
  }

  /** The height of the snowball's centre over the ground at `x`. */
  private centreAt(x: number, near: number): number {
    const from = Number.isFinite(near) ? near + 6 : 200;
    const ground = groundBelow(this.world, x, from, Number.isFinite(near) ? 20 : 400);
    return (ground ?? near) + SNOWBALL.radius;
  }

  private stepSnowball(ball: Snowball, def: LevelSnowball, dt: number, prey: Prey, events: HazardEvent[]): void {
    if (ball.state === 'waiting') {
      if (prey.alive() && prey.x > def.trigger && prey.x < def.to) {
        ball.state = 'rumbling';
        ball.timer = SNOWBALL.rumbleSeconds;
        events.push({ type: 'snowballRumble', id: ball.id, x: ball.x, y: ball.y });
      }
      return;
    }
    if (ball.state === 'rumbling') {
      ball.timer -= dt;
      if (ball.timer <= 0) {
        ball.state = 'rolling';
        ball.speed = SNOWBALL.startSpeed;
      }
      return;
    }
    if (ball.state !== 'rolling') return;
    ball.speed = Math.min(SNOWBALL.topSpeed, ball.speed + SNOWBALL.acceleration * dt);
    const step = ball.speed * dt;
    ball.x += step;
    ball.rolled += step;
    ball.y = this.centreAt(ball.x, ball.y - SNOWBALL.radius);
    if (prey.alive() && this.touches(ball, prey)) {
      prey.hurt({ amount: SNOWBALL.damage, from: { x: ball.x, y: ball.y }, shieldBlocks: false });
      prey.shove(SNOWBALL.shove, 4);
      this.burst(ball, true, events);
    } else if (ball.x >= def.to) {
      this.burst(ball, false, events);
    }
  }

  private touches(ball: Snowball, prey: Prey): boolean {
    return distanceToCar(ball.x, ball.y, prey) < SNOWBALL.radius;
  }

  private burst(ball: Snowball, hit: boolean, events: HazardEvent[]): void {
    ball.state = 'gone';
    events.push({ type: 'snowballBurst', id: ball.id, x: ball.x, y: ball.y, hit });
  }

  private stepIcicle(icicle: Icicle, dt: number, prey: Prey, events: HazardEvent[]): void {
    if (icicle.state === 'hanging') {
      const under = prey.y < icicle.rootY && Math.abs(prey.x - icicle.x) < ICICLE.triggerRange;
      if (prey.alive() && under) {
        icicle.state = 'wobbling';
        icicle.timer = ICICLE.wobbleSeconds;
        events.push({ type: 'icicleWobble', id: icicle.id, x: icicle.x, y: icicle.rootY });
      }
      return;
    }
    if (icicle.state === 'wobbling') {
      icicle.timer -= dt;
      if (icicle.timer <= 0) icicle.state = 'falling';
      return;
    }
    if (icicle.state !== 'falling') return;
    icicle.speed += ICICLE.gravity * dt;
    icicle.drop += icicle.speed * dt;
    const tipX = icicle.x;
    const tipY = icicle.rootY - icicle.drop - ICICLE.length;
    const onCar = prey.alive() && Math.abs(tipX - prey.x) < CAR_HALF_LENGTH && tipY < prey.y + CAR_TOP && tipY > prey.y - CAR_BOTTOM;
    if (onCar) {
      prey.hurt({ amount: ICICLE.damage, from: { x: tipX, y: tipY + 1 }, shieldBlocks: false });
      this.shatter(icicle, tipY, true, events);
      return;
    }
    const ground = groundBelow(this.world, tipX, tipY + 0.5, 1);
    if (ground !== null && tipY <= ground) this.shatter(icicle, ground, false, events);
  }

  private shatter(icicle: Icicle, y: number, hit: boolean, events: HazardEvent[]): void {
    icicle.state = 'shattered';
    events.push({ type: 'icicleShatter', id: icicle.id, x: icicle.x, y, hit });
  }

  private freshMeteor(def: LevelMeteor): Meteor {
    const groundY = groundBelow(this.world, def.x, 200, 400);
    if (groundY === null) throw new Error(`${def.id} has no ground to land on`);
    return { id: def.id, x: def.x, groundY, lavaBomb: def.lavaBomb ?? false, state: 'waiting', timer: 0 };
  }

  private stepMeteor(meteor: Meteor, dt: number, prey: Prey, events: HazardEvent[]): void {
    meteor.timer += dt;
    const { x, groundY: y } = meteor;
    if (meteor.state === 'waiting') {
      if (!prey.alive() || prey.x < x - METEOR.triggerRange || prey.x > x + METEOR.pastRange) return;
      enter(meteor, 'shadow');
      events.push({ type: 'meteorWarning', id: meteor.id, x, y });
    } else if (meteor.state === 'shadow') {
      if (meteor.timer >= METEOR.shadowSeconds) enter(meteor, 'falling');
    } else if (meteor.state === 'falling') {
      const at = meteorAt(meteor);
      const landed = meteor.timer >= METEOR.fallSeconds;
      const reach = landed ? METEOR.blastRadius : METEOR.radius;
      const hit = prey.alive() && distanceToCar(at.x, at.y, prey) < reach;
      if (!hit && !landed) return;
      if (hit) {
        prey.hurt({ amount: METEOR.damage, from: at, shieldBlocks: false });
        prey.shove(prey.x < x ? -METEOR.shove : METEOR.shove, METEOR.shoveUp);
      }
      enter(meteor, 'resting');
      events.push({ type: 'meteorLanded', id: meteor.id, x: at.x, y: at.y, hit });
    } else if (meteor.timer >= METEOR.restSeconds) {
      enter(meteor, 'waiting');
    }
  }
}

function enter(meteor: Meteor, state: Meteor['state']): void {
  meteor.state = state;
  meteor.timer = 0;
}

/** How far a point is from the car's box; 0 inside it. */
function distanceToCar(x: number, y: number, prey: Prey): number {
  const nearestX = Math.max(prey.x - CAR_HALF_LENGTH, Math.min(x, prey.x + CAR_HALF_LENGTH));
  const nearestY = Math.max(prey.y - CAR_BOTTOM, Math.min(y, prey.y + CAR_TOP));
  return Math.hypot(x - nearestX, y - nearestY);
}

function freshIcicle(def: LevelIcicle): Icicle {
  return { id: def.id, x: def.x, rootY: def.y, state: 'hanging', drop: 0, speed: 0, timer: 0 };
}
