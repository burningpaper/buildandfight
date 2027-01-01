/**
 * The ground for a loop the loop (sim/loop.ts): a flat run-up, the loop, and
 * flat road after it. The loop itself isn't solid, so the road goes straight
 * on underneath: that's the way past for anybody who would rather not. Keep
 * anything else that's solid out of the circle, and a metre clear of it.
 */
import { LOOP } from '../../sim/loop.ts';
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';
import type { LevelLoop } from '../types.ts';

export const LOOP_ROAD = {
  /** From standing still, every vehicle with an engine is fast enough after this much flat road, metres. */
  runUp: 16,
  /** Room to slow down or steer after it, and the run-up for coming back, metres. */
  after: 16,
} as const;

export interface LoopOptions {
  id: string;
  radius?: number;
  /** The share of a vehicle's top speed it takes. Over 1 it takes a booster, and a longer run-up. */
  need?: number;
  runUp?: number;
  after?: number;
}

/** Lays the road from where it has got to, and says where the loop is. */
export function loopTheLoop(b: LevelBuilder, { id, radius = LOOP.radius, need, runUp = LOOP_ROAD.runUp, after = LOOP_ROAD.after }: LoopOptions): LevelLoop {
  const [x, y] = b.end;
  const loop: LevelLoop = { id, x: x + runUp, y, radius, ...(need === undefined ? {} : { need }) };
  b.road([[x + runUp + after, y]]).loop(loop);
  return loop;
}

/** The track, for drawing: once round the circle, from the bottom. */
export function loopTrack({ x, y, radius }: LevelLoop, points = 48): GroundPoint[] {
  return Array.from({ length: points + 1 }, (_, i) => {
    const round = (i / points) * 2 * Math.PI;
    return [x + radius * Math.sin(round), y + radius - radius * Math.cos(round)];
  });
}
