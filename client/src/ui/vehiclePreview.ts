/**
 * A crisp SVG picture of a build, drawn in the same order as the game.
 * Used by the garage, the partner strip and the win screen.
 */
import { isHelicopter, type Build } from '../../../shared/build.ts';
import { HELICOPTER_ART, MOUNTS } from '../../../shared/mounts.ts';
import { partPlacements } from '../../../shared/placements.ts';
import { partIconUrl } from './partIcons.ts';

/** Room around the chassis for parts that stick out (booster, drill, roof parts). */
export const PREVIEW_BOX = { x: -80, y: -60, w: 820, h: 420 };

function image(href: string, x: number, y: number, w: number, h: number, extra = ''): string {
  return `<image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" ${extra}/>`;
}

/** The rotor and its mast, behind every part, so roof parts sit in front of the mast. */
function rotorLayers(build: Build, colour: string): string[] {
  const { mast, rotor } = HELICOPTER_ART;
  const turbo = build.parts.rotor === 'turbo';
  return [
    `<rect class="vehicle__mast" x="${mast.x}" y="${mast.y}" width="${mast.w}" height="${mast.h}" rx="5" fill="#8a94a9"/>`,
    image(
      partIconUrl(turbo ? 'turbo' : 'propeller', colour),
      rotor.x,
      rotor.y,
      rotor.w,
      rotor.h,
      turbo ? 'class="vehicle__rotor part--turbo" data-mount="rotor"' : 'class="vehicle__rotor"',
    ),
  ];
}

export function vehicleSvg(build: Build, colour: string, className = ''): string {
  const placements = partPlacements(build);
  const helicopter = isHelicopter(build);
  const layers: string[] = helicopter ? rotorLayers(build, colour) : [];
  for (const layer of MOUNTS.drawOrder) {
    if (layer === 'chassis' && helicopter) {
      const { x, y, w, h } = HELICOPTER_ART.body;
      layers.push(image(partIconUrl('flyer', colour), x, y, w, h, 'class="vehicle__body"'));
    } else if (layer === 'chassis') {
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
  const body = helicopter ? ' vehicle--helicopter' : '';
  return `<svg class="${className}${body}" viewBox="${x} ${y} ${w} ${h}" role="img" aria-hidden="true">${layers.join('')}</svg>`;
}

/** Converts a point in chassis art units to a percentage position over the preview. */
export function previewPercent(px: number, py: number): { left: string; top: string } {
  return {
    left: `${((px - PREVIEW_BOX.x) / PREVIEW_BOX.w) * 100}%`,
    top: `${((py - PREVIEW_BOX.y) / PREVIEW_BOX.h) * 100}%`,
  };
}
