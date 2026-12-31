import type { Target } from '../turrets.ts';

/** The nearest target to a point, measured to its edge, or null if none is within `reach`. */
export function nearest(from: { x: number; y: number }, targets: readonly Target[], reach: number): Target | null {
  const away = (t: Target) => Math.hypot(t.x - from.x, t.y - from.y) - t.radius;
  return targets.filter((t) => away(t) <= reach).reduce<Target | null>((best, t) => (best && away(best) <= away(t) ? best : t), null);
}
