/** Scrap spit: lumps of metal thrown in an arc. */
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

/** How far apart that many lumps come down, metres. */
export const spreadOf = (count: number): number => (count > SPIT.lumps ? SPIT.wideSpread : SPIT.spread);

/** How long scrap takes to get from one place to another. */
export function flightSeconds(from: { x: number; y: number }, at: { x: number; y: number }): number {
  return Math.max(SPIT.leastSeconds, Math.min(SPIT.mostSeconds, Math.hypot(at.x - from.x, at.y - from.y) / SPIT.speed));
}

/** `count` lumps (an odd number) from `from`: one that passes through `at`, and the rest either side of it. */
export function throwLumps(from: { x: number; y: number }, at: { x: number; y: number }, count: number): Lump[] {
  const seconds = flightSeconds(from, at);
  const vy = (at.y - from.y) / seconds + (SPIT.gravity * seconds) / 2;
  const furthest = (count - 1) / 2;
  return Array.from({ length: count }, (_, i) => i - furthest).map((side) => ({ x: from.x, y: from.y, vx: (at.x + side * spreadOf(count) - from.x) / seconds, vy, age: 0 }));
}

export type LumpLanding = { type: 'lumpLanded'; x: number; y: number; hit: boolean };

/** Moves every lump a step. One that touches a car, or lands beside it, hurts it. */
export function moveLumps(lumps: Lump[], dt: number, world: World, preys: readonly Prey[], damage: number = SPIT.damage): LumpLanding[] {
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
      hit.hurt({ amount: damage, from: { x: lump.x - lump.vx, y: lump.y - lump.vy }, shieldBlocks: false });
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
