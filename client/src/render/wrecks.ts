/**
 * The cars Big Grudge has already squashed (design: BossTruck's wreck, in
 * gold, and one in teal). The ground humps over each one, and that hump is
 * the car's own outline here, so what you see is what you drive over.
 */
import { Graphics } from 'pixi.js';
import type { GroundPoint } from '../../../shared/level/features.ts';
import type { LevelData, LevelWreck } from '../../../shared/level/types.ts';
import { CM, downwards } from './space.ts';

/** Paint from top to bottom. No player's colour, and nothing of Big Grudge's. */
const PAINTS = [['#f0cf5e', '#d9b23c', '#7d5a1c'], ['#7fd6d3', '#2f9aa0', '#17545f']] as const;
const WINDOW = '#26344f';
/** How far the car sits down into the dirt, metres. */
const SUNK_M = 0.14;

/** The top of a squashed car: the ground's own line over it, from its left end to its right. */
export function wreckOutline({ chains }: Pick<LevelData, 'chains'>, { x, width }: LevelWreck): GroundPoint[] {
  const over = ([px]: GroundPoint) => Math.abs(px - x) <= width / 2 + 0.001;
  return chains.filter((chain) => !chain.loop).flatMap((chain) => chain.points).filter(over);
}

export function drawWrecks(level: LevelData): Graphics {
  const g = new Graphics();
  g.scale.set(1 / CM);
  (level.wrecks ?? []).forEach((wreck, i) => drawWreck(g, wreck, wreckOutline(level, wreck), PAINTS[i % PAINTS.length]!));
  return g;
}

/** One car. Everything on it is placed by how far along it is, from -1 to 1, and how far up, from 0 to 1. */
function drawWreck(g: Graphics, { x, y, width, height }: LevelWreck, outline: readonly GroundPoint[], paint: readonly string[]): void {
  const at = (along: number, up: number): [number, number] => [(x + (along * width) / 2) * CM, -(y + up * height) * CM];
  const line = (points: [number, number][], color: string, thick: number, alpha = 1) => {
    points.forEach(([along, up], i) => (i ? g.lineTo(...at(along, up)) : g.moveTo(...at(along, up))));
    g.stroke({ color, width: thick, alpha, cap: 'round', join: 'round' });
  };
  const shape = (points: [number, number][], color: string) => g.poly(points.flatMap(([along, up]) => at(along, up))).fill(color);
  const top = outline.map(([px, py]): [number, number] => [px * CM, -py * CM]);
  const [left, right] = [top[0]!, top.at(-1)!];

  g.poly([...top, [right[0], right[1] + SUNK_M * CM], [left[0], left[1] + SUNK_M * CM]].flat()).fill(downwards(...paint));
  // The windows, squashed to slits, with cracks in the glass.
  shape([[-0.42, 0.62], [-0.32, 0.88], [-0.06, 0.88], [-0.06, 0.58]], WINDOW);
  shape([[0.02, 0.58], [0.02, 0.88], [0.3, 0.88], [0.4, 0.6]], WINDOW);
  line([[-0.3, 0.86], [-0.22, 0.68], [-0.14, 0.84]], '#cfe6f5', 1.4, 0.8);
  line([[0.12, 0.84], [0.2, 0.66], [0.26, 0.84]], '#cfe6f5', 1.4, 0.8);
  // Dents in the roof, creases, and a door knocked crooked.
  line([[-0.86, 0.16], [-0.44, 0.42], [0.04, 0.32], [0.5, 0.44], [0.86, 0.16]], '#3c1e00', 2.6, 0.45);
  for (const along of [-0.24, 0.13]) shape([[along - 0.07, 1], [along, 0.84], [along + 0.05, 1]], '#3c1e00');
  line([[-0.02, 0.56], [0.03, 0.3], [-0.03, 0.02]], '#3c1e00', 2.2, 0.45);
  for (const along of [-0.58, 0.58]) drawFlatTyre(g, ...at(along, 0));
  g.ellipse(...at(-0.88, 0.1), 5, 4).fill('#fff3c0');
  g.ellipse(...at(0.88, 0.1), 5, 4).fill('#e2372f');
  // A bright line along the very top: the edge to drive on.
  g.poly(top.flat(), false).stroke({ color: '#fff3d0', width: 5, alpha: 0.75, cap: 'round', join: 'round', alignment: 0 });
}

function drawFlatTyre(g: Graphics, x: number, y: number): void {
  g.ellipse(x, y, 30, 16).fill('#12141d');
  g.ellipse(x, y, 14, 7.5).fill('#8a93a9');
}
