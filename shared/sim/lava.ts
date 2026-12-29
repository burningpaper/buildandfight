/**
 * Dino Volcano's rising lava (LEVELS.md: "the lava rises slowly behind you,
 * so you can't stop for long. Rising lava must be kind: it slows down when a
 * player is close to it, and it never takes away progress").
 *
 * Each valley has its own. It lies low until you come in, then climbs: quickly
 * while it's far below you, slowly once it's close. Touch it and you're
 * straight back at the last flag, with no wreck and no wait, and it has
 * dropped back down. Leave the valley and it sinks again.
 *
 * Each device runs the lava for its own car, so your friend dawdling behind
 * never floods the valley under you.
 */
import type { LevelLava } from '../level/types.ts';

export const LAVA = {
  /** How fast it rises when it's `farGap` or more below the car, m/s... */
  fastRise: 1.6,
  farGap: 7,
  /** ...and when it's `nearGap` or less below it. */
  slowRise: 0.25,
  nearGap: 1.5,
  /** How fast it sinks once nobody is in the valley, m/s. */
  sink: 2.5,
  /** The bottom of a car is this far below its middle, metres. */
  carBottom: 0.75,
  /** A walking robot is slower than a car, so its lava rises this many times as fast. */
  walkerPace: 0.6,
} as const;

export interface LavaPool extends LevelLava {
  /** Its surface now. */
  y: number;
  rising: boolean;
}

export type LavaEvent = { type: 'lavaRising'; id: string } | { type: 'lavaTouched'; x: number; y: number };

/** How fast lava rises when its surface is `gap` metres below the car. */
export function riseSpeed(gap: number): number {
  const share = (gap - LAVA.nearGap) / (LAVA.farGap - LAVA.nearGap);
  return LAVA.slowRise + (LAVA.fastRise - LAVA.slowRise) * Math.max(0, Math.min(1, share));
}

export class Lava {
  readonly pools: LavaPool[];

  /** `pace`: how many times as fast as usual it rises. */
  constructor(
    defs: readonly LevelLava[] = [],
    private readonly pace = 1,
  ) {
    this.pools = defs.map((def) => ({ ...def, y: def.low, rising: false }));
  }

  /** All of it back down: after a respawn. */
  reset(): void {
    for (const pool of this.pools) {
      pool.y = pool.low;
      pool.rising = false;
    }
  }

  step(dt: number, car: { x: number; y: number }): LavaEvent[] {
    const events: LavaEvent[] = [];
    const bottom = car.y - LAVA.carBottom;
    for (const pool of this.pools) {
      const inside = car.x > pool.from && car.x < pool.to;
      if (!inside) {
        pool.rising = false;
        pool.y = Math.max(pool.low, pool.y - LAVA.sink * dt);
        continue;
      }
      if (!pool.rising) events.push({ type: 'lavaRising', id: pool.id });
      pool.rising = true;
      pool.y = Math.min(pool.high, pool.y + riseSpeed(bottom - pool.y) * this.pace * dt);
      if (bottom < pool.y) events.push({ type: 'lavaTouched', x: car.x, y: pool.y });
    }
    return events;
  }
}
