/** Straight-line paths for round and dashed things on the artboards, since the backdrop only reads straight lines. */

type Point = readonly [number, number];

const path = (points: readonly Point[]): string => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

export function circlePath(cx: number, cy: number, r: number, sides = 40): string {
  return path(Array.from({ length: sides }, (_, i): Point => {
    const a = (i / sides) * Math.PI * 2;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }));
}

/** Dashes along a curve that starts at `from`, bends towards `via` and ends at `to`. */
export function dashedCurve(from: Point, via: Point, to: Point, options: { width: number; dash: number; gap: number }): string {
  const at = (t: number): Point => {
    const u = 1 - t;
    return [u * u * from[0] + 2 * u * t * via[0] + t * t * to[0], u * u * from[1] + 2 * u * t * via[1] + t * t * to[1]];
  };
  const steps = 200;
  const points = Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
  const every = options.dash + options.gap;
  const dashes: Point[][] = [];
  let along = 0;
  points.forEach((point, i) => {
    const before = points[i - 1];
    if (before) along += Math.hypot(point[0] - before[0], point[1] - before[1]);
    if (along % every > options.dash) return;
    (dashes[Math.floor(along / every)] ??= []).push(point);
  });
  return dashes.filter((dash) => dash.length > 1).map((dash) => path(outline(dash, options.width / 2))).join('');
}

/** A line's two sides, as one closed shape. */
function outline(line: readonly Point[], half: number): Point[] {
  const side = (sign: number) =>
    line.map(([x, y], i): Point => {
      const [ax, ay] = line[Math.max(0, i - 1)]!;
      const [bx, by] = line[Math.min(line.length - 1, i + 1)]!;
      const length = Math.hypot(bx - ax, by - ay) || 1;
      return [x - (sign * half * (by - ay)) / length, y + (sign * half * (bx - ax)) / length];
    });
  return [...side(1), ...side(-1).reverse()];
}
