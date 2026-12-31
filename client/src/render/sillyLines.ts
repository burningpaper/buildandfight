/** The lines and circles of the silly weapons that aren't pictures: ropes, springs, rings. In metres, y down. */
import type { Graphics } from 'pixi.js';

export interface Point {
  x: number;
  y: number;
}

/** A big circle that stays round: Pixi draws one a few metres across with corners (see space.ts). */
export function circle(g: Graphics, x: number, y: number, radius: number): Graphics {
  const sides = radius > 0.8 ? 72 : 28;
  const points: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    points.push(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
  }
  return g.poly(points);
}

/** Points along a rope between two places that hangs down `sag` metres in the middle. */
export function hanging(from: Point, to: Point, sag: number): number[] {
  const steps = 10;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return [from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t + 4 * sag * t * (1 - t)];
  }).flat();
}

/** The corners of a spring stretched between two places, `half` metres to each side. The same number of coils however long it is. */
export function zigzag(from: Point, to: Point, half: number, coils = 5): number[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const across = { x: -(to.y - from.y) / length, y: (to.x - from.x) / length };
  const corners = coils * 2;
  const points = [from.x, from.y];
  for (let i = 0; i < corners; i++) {
    const t = (i + 0.5) / corners;
    const side = i % 2 ? half : -half;
    points.push(from.x + (to.x - from.x) * t + across.x * side, from.y + (to.y - from.y) * t + across.y * side);
  }
  points.push(to.x, to.y);
  return points;
}

export function drawRope(g: Graphics, from: Point, to: Point, sag: number, alpha = 1): void {
  const points = hanging(from, to, sag);
  g.poly(points, false).stroke({ color: 0x7a5a2c, width: 0.12, alpha, join: 'round', cap: 'round' });
  g.poly(points, false).stroke({ color: 0xe8cf9f, width: 0.065, alpha, join: 'round', cap: 'round' });
}

export function drawSpring(g: Graphics, from: Point, to: Point): void {
  const points = zigzag(from, to, 0.17);
  g.poly(points, false).stroke({ color: 0x4c556a, width: 0.11, join: 'round', cap: 'round' });
  g.poly(points, false).stroke({ color: 0xd3dae8, width: 0.055, join: 'round', cap: 'round' });
}
