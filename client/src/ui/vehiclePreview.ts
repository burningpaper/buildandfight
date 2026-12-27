/**
 * A crisp SVG picture of a build, drawn in the same order as the game.
 * Used by the garage, the partner strip and the win screen.
 */
import type { Build } from '../../../shared/build.ts';
import { MOUNTS } from '../../../shared/mounts.ts';
import { partPlacements } from '../../../shared/placements.ts';
import { partIconUrl } from './partIcons.ts';

/** Room around the chassis for parts that stick out (booster, drill, roof parts). */
export const PREVIEW_BOX = { x: -80, y: -60, w: 820, h: 420 };

function image(href: string, x: number, y: number, w: number, h: number, extra = ''): string {
  return `<image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" ${extra}/>`;
}

export function vehicleSvg(build: Build, colour: string, className = ''): string {
  const placements = partPlacements(build);
  const layers: string[] = [];
  for (const layer of MOUNTS.drawOrder) {
    if (layer === 'chassis') {
      layers.push(image(partIconUrl('chassis', colour), 0, 0, MOUNTS.chassis.w, MOUNTS.chassis.h));
    } else if (layer === 'springs') {
      for (const axle of ['rearAxle', 'frontAxle'] as const) {
        if (!build.springs[axle]) continue;
        const { x, y } = MOUNTS.mounts[axle];
        const { w, h } = MOUNTS.parts.spring!;
        layers.push(image(partIconUrl('spring', colour), x - w / 2, y - h, w, h));
      }
    } else {
      for (const p of placements) {
        if (p.mount !== layer) continue;
        layers.push(
          image(partIconUrl(p.part, colour), p.rect.x, p.rect.y, p.rect.w, p.rect.h, `class="part part--${p.part}" data-mount="${p.mount}"`),
        );
      }
    }
  }
  const { x, y, w, h } = PREVIEW_BOX;
  return `<svg class="${className}" viewBox="${x} ${y} ${w} ${h}" role="img" aria-hidden="true">${layers.join('')}</svg>`;
}

/** Converts a point in chassis art units to a percentage position over the preview. */
export function previewPercent(px: number, py: number): { left: string; top: string } {
  return {
    left: `${((px - PREVIEW_BOX.x) / PREVIEW_BOX.w) * 100}%`,
    top: `${((py - PREVIEW_BOX.y) / PREVIEW_BOX.h) * 100}%`,
  };
}
