/**
 * How water moves whatever is in it (Deep Sea). The slowness and the gentle
 * falls come from the level's own numbers (LevelPhysics); this is the rest:
 * being lifted by bubbles, carried by a current, and steering while you float.
 *
 * Every push here is the same for each kilogram of a vehicle, wheels and all,
 * so nothing in the water tips one over, however it's built.
 */
import type { Tuning } from '../tuning.ts';

export const WATER = {
  /** Helicopters and walkers push themselves along, whatever the drag. Under water they go at this share of their usual speed. */
  pace: 0.75,
  /** How quickly bubbles bring you to their speed (per second), and the hardest they push up, m/s². */
  liftGain: 5,
  maxLift: 16,
  /** Off the bottom, left and right swim you along at up to this, m/s, this firmly (per second), pushing at most this hard, m/s². */
  swimSpeed: 4,
  swimGain: 3,
  maxSwim: 6,
  /** In bubbles with no button held you come to rest, so you ride up instead of drifting out: this firmly (per second), and at most this hard, m/s². */
  settle: 3.5,
  maxSettle: 12,
  /** Bubbles carrying you all the way up draw you to their middle: this fast for each metre away, and at most this fast, m/s. */
  drawIn: 1.2,
  maxDrawIn: 2,
  /** A current pushes a car this hard for each m/s of its own, m/s². The wheels fight it. */
  currentOnWheels: 0.5,
  /** Helicopters and walkers steer themselves: a current takes this share of its speed off theirs, or adds it. */
  currentOnSteered: 0.6,
  /** Bubbles hold a car level, however its nose catches on a ledge (rad/s² per radian). */
  levelGain: 12,
} as const;

/** What the water is doing where a vehicle is. */
export interface WaterPush {
  /** The speed bubbles are lifting at, m/s, or null outside any. */
  up: number | null;
  /** The current's speed, m/s: 0 in still water, negative to the left. */
  along: number;
  /** How far away the middle of the bubbles is, metres, when they're drawing you to it. */
  toMiddle?: number;
}

export const underWater = (tuning: Tuning): boolean => tuning.drag > 0;

/** What a helicopter or a walker multiplies its speed along by. */
export const waterPace = (tuning: Tuning): number => (underWater(tuning) ? WATER.pace : 1);

/** Swimming along, m/s². It never slows anyone who is already going faster. */
export function swimAlong(throttle: number, vx: number): number {
  if (throttle === 0) return clamp(-WATER.settle * vx, WATER.maxSettle);
  if (vx * throttle >= WATER.swimSpeed) return 0;
  return clamp(WATER.swimGain * (throttle * WATER.swimSpeed - vx), WATER.maxSwim);
}

/** Drifting to the middle of the bubbles, `away` metres off, m/s². */
export function drawnIn(away: number, vx: number): number {
  return clamp(WATER.settle * (clamp(WATER.drawIn * away, WATER.maxDrawIn) - vx), WATER.maxSettle);
}

const clamp = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
