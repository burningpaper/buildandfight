/**
 * Skyscraper Site's wrecking balls, swinging at a steady beat (LEVELS.md).
 * They never speed up, slow down or aim: the trick is to go when they've
 * just gone by. They keep to the shared clock (movers.ts), so both players
 * see the same ball in the same place.
 *
 * At either end of its swing a ball is high enough to drive under. A hit
 * hurts a little and shoves you the way the ball was going, and then that ball
 * leaves you alone for a moment, so nobody is ever batted to and fro.
 */
import type { LevelWreckingBall } from '../level/types.ts';
import { motionAt } from './movers.ts';
import { carBox } from './robots/boxes.ts';
import type { Prey } from './robots/index.ts';

export const WRECKING_BALL = {
  damage: 15,
  /** The knock, m/s: along, and up. */
  shove: 6,
  shoveUp: 2.5,
  /** Seconds before the same ball can hit the same car again. */
  rest: 1.6,
} as const;

export type WreckingBallEvent = { type: 'wreckingBallHit'; id: string; x: number; y: number };

/** Whether a ball at `time` touches a car with its middle at (x, y). */
export function ballTouches(ball: LevelWreckingBall, time: number, car: { x: number; y: number }): boolean {
  const at = motionAt(ball.motion, time);
  const box = carBox(car);
  const dx = at.x - Math.max(box.minX, Math.min(box.maxX, at.x));
  const dy = at.y - Math.max(box.minY, Math.min(box.maxY, at.y));
  return dx * dx + dy * dy < ball.radius * ball.radius;
}

/** Which way it is swinging: 1 is right. */
export function ballGoing(ball: LevelWreckingBall, time: number): 1 | -1 {
  return motionAt(ball.motion, time + 0.02).x >= motionAt(ball.motion, time).x ? 1 : -1;
}

/** How far a ball reaches to either side of its pivot, metres. */
export function ballReach({ motion, radius }: LevelWreckingBall): number {
  return Math.sin((motion.degrees * Math.PI) / 180) * motion.length + radius;
}

export class WreckingBalls {
  private readonly resting = new Map<string, number>();

  constructor(readonly balls: readonly LevelWreckingBall[] = []) {}

  /** `time` is the shared clock's. */
  step(dt: number, time: number, prey: Prey): WreckingBallEvent[] {
    const events: WreckingBallEvent[] = [];
    for (const ball of this.balls) {
      const rest = (this.resting.get(ball.id) ?? 0) - dt;
      this.resting.set(ball.id, rest);
      if (rest > 0 || !prey.alive() || !ballTouches(ball, time, prey)) continue;
      this.resting.set(ball.id, WRECKING_BALL.rest);
      const { x, y } = motionAt(ball.motion, time);
      events.push({ type: 'wreckingBallHit', id: ball.id, x, y });
      prey.shove(ballGoing(ball, time) * WRECKING_BALL.shove, WRECKING_BALL.shoveUp);
      prey.hurt({ amount: WRECKING_BALL.damage, from: { x, y }, shieldBlocks: false });
    }
    return events;
  }
}
