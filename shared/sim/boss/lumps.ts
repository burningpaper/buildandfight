/** Scrap spit: lumps of metal thrown in an arc at where the player was. */
import type { World } from 'planck';
import { groundBelow } from '../physicsWorld.ts';
import { carBox } from '../robots/boxes.ts';
import type { Prey } from '../robots/types.ts';
import { SPIT } from './numbers.ts';

export interface Lump {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
}

/** Three lumps from `from`: one that passes through `at`, one short of it and one beyond. */
export function throwLumps(from: { x: number; y: number }, at: { x: number; y: number }): Lump[] {
  const seconds = Math.max(SPIT.leastSeconds, Math.min(SPIT.mostSeconds, Math.hypot(at.x - from.x, at.y - from.y) / SPIT.speed));
  const vy = (at.y - from.y) / seconds + (SPIT.gravity * seconds) / 2;
  return [0, -1, 1].map((side) => ({ x: from.x, y: from.y, vx: (at.x + side * SPIT.spread - from.x) / seconds, vy, age: 0 }));
}

export type LumpLanding = { type: 'lumpLanded'; x: number; y: number; hit: boolean };

/** Moves every lump a step. One that touches a car, or lands beside it, hurts it. */
export function moveLumps(lumps: Lump[], dt: number, world: World, preys: readonly Prey[]): LumpLanding[] {
  const landings: LumpLanding[] = [];
  for (let i = lumps.length - 1; i >= 0; i--) {
    const lump = lumps[i]!;
    lump.vy -= SPIT.gravity * dt;
    lump.x += lump.vx * dt;
    lump.y += lump.vy * dt;
    lump.age += dt;
    const reach = 0.3 + Math.abs(lump.vy * dt);
    const landed = groundBelow(world, lump.x, lump.y + reach, reach) !== null;
    const hit = preys.find((p) => p.alive() && distanceTo(lump, p) < (landed ? SPIT.splash : SPIT.radius));
    if (!hit && !landed && lump.age < SPIT.lifeSeconds) continue;
    // Each device decides whether its own car is hit, as with bullets.
    if (hit && !hit.remote) {
      hit.hurt({ amount: SPIT.damage, from: { x: lump.x - lump.vx, y: lump.y - lump.vy }, shieldBlocks: true });
    }
    lumps.splice(i, 1);
    landings.push({ type: 'lumpLanded', x: lump.x, y: lump.y, hit: hit !== undefined });
  }
  return landings;
}

/** How far a lump is from the car's box; 0 inside it. */
function distanceTo(lump: Lump, prey: Prey): number {
  const box = carBox(prey);
  const dx = Math.max(box.minX - lump.x, 0, lump.x - box.maxX);
  const dy = Math.max(box.minY - lump.y, 0, lump.y - box.maxY);
  return Math.hypot(dx, dy);
}
