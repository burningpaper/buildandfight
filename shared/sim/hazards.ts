/**
 * A level's own dangers, besides its robots: Frozen Peak's giant snowball
 * and its icicles (LEVELS.md: "a giant snowball chasing you down the long
 * slide, and icicles that wobble before they drop").
 *
 * Both play fair, like the robots: they always warn first.
 *
 * - The snowball waits at the top of the slide. When a car rolls past its
 *   trigger it rumbles for a moment (the warning), then rolls down after
 *   the car, faster and faster, up to a speed a car driving flat out can
 *   stay ahead of. A car that stops to fight on the slide gets caught. Being
 *   caught is a big hit and a shove, not a wreck; the snowball bursts. It
 *   also bursts at the bottom of the slide, before the flag there.
 * - An icicle wobbles for a second when a car comes close underneath, then
 *   drops. A car going at speed is long past; a slow one gets hit.
 *
 * Everything comes back after a respawn (`reset`), so the slide and the
 * overhang are as dangerous the second time.
 *
 * Metres, x right, y up.
 */
import type { World } from 'planck';
import type { LevelData, LevelIcicle, LevelSnowball } from '../level/types.ts';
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

/** How far the car's box reaches from its centre (matches the robots' idea of the car). */
const CAR_HALF_LENGTH = 1.9;
const CAR_TOP = 0.9;
const CAR_BOTTOM = 0.7;

export type HazardEvent =
  | { type: 'snowballRumble'; id: string; x: number; y: number }
  | { type: 'snowballBurst'; id: string; x: number; y: number; hit: boolean }
  | { type: 'icicleWobble'; id: string; x: number; y: number }
  | { type: 'icicleShatter'; id: string; x: number; y: number; hit: boolean };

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

export class Hazards {
  readonly snowballs: Snowball[];
  readonly icicles: Icicle[];

  constructor(
    private readonly world: World,
    private readonly data: LevelData['hazards'],
  ) {
    this.snowballs = (data?.snowballs ?? []).map((def) => this.freshSnowball(def));
    this.icicles = (data?.icicles ?? []).map(freshIcicle);
  }

  /** Everything back where it started: after a respawn. */
  reset(): void {
    (this.data?.snowballs ?? []).forEach((def, i) => (this.snowballs[i] = this.freshSnowball(def)));
    (this.data?.icicles ?? []).forEach((def, i) => (this.icicles[i] = freshIcicle(def)));
  }

  step(dt: number, prey: Prey): HazardEvent[] {
    const events: HazardEvent[] = [];
    const defs = this.data?.snowballs ?? [];
    this.snowballs.forEach((ball, i) => this.stepSnowball(ball, defs[i]!, dt, prey, events));
    for (const icicle of this.icicles) this.stepIcicle(icicle, dt, prey, events);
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
    const nearestX = Math.max(prey.x - CAR_HALF_LENGTH, Math.min(ball.x, prey.x + CAR_HALF_LENGTH));
    const nearestY = Math.max(prey.y - CAR_BOTTOM, Math.min(ball.y, prey.y + CAR_TOP));
    return Math.hypot(ball.x - nearestX, ball.y - nearestY) < SNOWBALL.radius;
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
}

function freshIcicle(def: LevelIcicle): Icicle {
  return { id: def.id, x: def.x, rootY: def.y, state: 'hanging', drop: 0, speed: 0, timer: 0 };
}
