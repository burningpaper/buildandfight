/**
 * Deep Sea's sections. The road is the sea bed: low sandy dunes, with ledges
 * and rocks too high for anyone to climb. Bubble jets are the way up, and
 * down is a gentle fall.
 *
 * Every jet stands right in front of what it lifts you onto, and reaches a
 * little way over the edge, so holding right is all it takes. Whoever falls
 * back lands beside the vent, where the bubbles pick them up again.
 */
import type { GroundPoint } from '../features.ts';
import type { LevelBuilder } from '../builder.ts';
import type { LevelCurrent, LevelData, LevelJelly, LevelJet, LevelPlant } from '../types.ts';

export type SeaThings = NonNullable<LevelData['sea']>;

/** The middle of a car standing on something is about this far above it, metres. */
const STANDING_M = 0.85;
/** Jets lift that much clear of a ledge, metres. */
const CLEAR_M = 2;
const JET_WIDTH = 6;
/** A vent stands this far from the wall: a car stopped by the wall has its middle about here. */
const VENT_FROM_WALL = 2.6;
/** Points along a dune are this far apart, metres. */
const DUNE_STEP = 2;

export interface Stretch {
  start: number;
  end: number;
  y: number;
}

/** `length` metres of sand, rolling up to `height` and back down once every `every` metres. */
export function seabed(b: LevelBuilder, length: number, { height = 0, every = length }: { height?: number; every?: number } = {}): Stretch {
  const [start, y] = b.end;
  const points: GroundPoint[] = [];
  if (height > 0) {
    for (let along = DUNE_STEP; along < length; along += DUNE_STEP) {
      const swell = Math.sin((Math.PI * along) / every) ** 2;
      points.push([start + along, y + height * swell]);
    }
  }
  b.road([...points, [start + length, y]]);
  return { start, end: start + length, y };
}

/** Up a sheer ledge, on the bubbles in front of it. */
export function ledgeUp(b: LevelBuilder, sea: SeaThings, height: number, puffs?: LevelJet['puffs']): void {
  const [x, y] = b.end;
  sea.jets.push({ id: `jet-${sea.jets.length + 1}`, x: x - VENT_FROM_WALL, y, top: y + height + STANDING_M + CLEAR_M, width: JET_WIDTH, ...(puffs ? { puffs } : {}) });
  b.road([[x, y + height]], { style: 'rock' });
}

/** Off the edge of one. */
export function ledgeDown(b: LevelBuilder, height: number): void {
  const [x, y] = b.end;
  b.road([[x, y - height]], { style: 'rock' });
}

/** A rock to float over: up one side on the bubbles, along the top, and off the other. */
export function rock(b: LevelBuilder, sea: SeaThings, { width, height, puffs }: { width: number; height: number; puffs?: LevelJet['puffs'] }): Stretch {
  ledgeUp(b, sea, height, puffs);
  const top = seabed(b, width);
  ledgeDown(b, height);
  return top;
}

/** A trench. A current over it helps you across; if you fall in, there are bubbles at the far side to come up on. */
export function trench(b: LevelBuilder, sea: SeaThings, { width, depth, push }: { width: number; depth: number; push: number }): Stretch {
  const [x, y] = b.end;
  current(sea, { from: x - 9, to: x + width, low: y, high: y + 12, push });
  ledgeDown(b, depth);
  const floor = seabed(b, width);
  ledgeUp(b, sea, depth);
  return floor;
}

export function current(sea: SeaThings, where: Omit<LevelCurrent, 'id'>): void {
  sea.currents.push({ id: `current-${sea.currents.length + 1}`, ...where });
}

/** A jellyfish going up and down between two heights above the road at `x`. */
export function jelly(b: LevelBuilder, sea: SeaThings, x: number, { low, high, colour, travel = 4, start = 0 }: { low: number; high: number; colour: LevelJelly['colour']; travel?: number; start?: number }): void {
  const y = b.heightAt(x);
  sea.jellies.push({
    id: `jelly-${sea.jellies.length + 1}`,
    motion: { kind: 'shuttle', stops: [[x, y + low], [x, y + high]], travel, wait: 1, start },
    colour,
    start,
  });
}

/** Seaweed or coral growing on the road at `x`. */
export function plant(b: LevelBuilder, sea: SeaThings, kind: LevelPlant['kind'], x: number, scale: number, colour: LevelPlant['colour']): void {
  sea.plants.push({ kind, x, y: b.heightAt(x), scale, colour });
}

/** The bubbles stop short of the ship by more than a car's nose, or they'd hold it up against the ship's underside. At the top they spill over onto its floor. */
const VENT_FROM_SHIP = 5.8;
/** How thick the ship's floor is, metres. */
const SHIP_FLOOR_M = 0.5;

/**
 * The sunken ship, resting on rocks high over the road. Its floor is somewhere
 * to drive; the road goes on underneath. The bubbles that go up to it carry
 * nobody who just drives through (sea.ts): you have to stop in them.
 */
export function ship(b: LevelBuilder, sea: SeaThings, { from, length, height }: { from: number; length: number; height: number }): { left: number; right: number; y: number } {
  const y = b.heightAt(from) + height;
  const right = from + length;
  b.solid('ship', [[from, y - SHIP_FLOOR_M], [right, y - SHIP_FLOOR_M], [right, y], [from, y]]);
  const vent = from - VENT_FROM_SHIP;
  sea.jets.push({ id: 'ship-jet', x: vent, y: b.heightAt(vent), top: y + STANDING_M + CLEAR_M, width: JET_WIDTH, spill: VENT_FROM_SHIP - JET_WIDTH / 2 + 1, stopToRide: true });
  sea.ship = { x: from + length / 2, y, length };
  return { left: from, right, y };
}
