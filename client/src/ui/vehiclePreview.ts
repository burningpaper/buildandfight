/**
 * A crisp SVG picture of a build, drawn in the same order as the game.
 * Used by the garage, the partner strip and the win screen.
 */
import { isHelicopter, isWalker, type Build } from '../../../shared/build.ts';
import { HELICOPTER_ART, MOUNTS, WALKER_ART } from '../../../shared/mounts.ts';
import { paintColours, type PaintColours } from '../../../shared/paint.ts';
import { partPlacements } from '../../../shared/placements.ts';
import { LEG_BOXES, STANDING_FEET, legPieces } from '../render/walkerLegs.ts';
import { paintedIconUrl } from './partIcons.ts';

/** Room around the chassis for parts that stick out (booster, drill, roof parts). */
export const PREVIEW_BOX = { x: -80, y: -60, w: 820, h: 420 };
/**
 * The walking robot is taller, so it is drawn a little smaller. Same shape of
 * box, with the ground at the same share of the way down it.
 */
const WALKER_BOX = { x: -176, y: -104, w: 976, h: 500 };

function boxFor(build: Build): typeof PREVIEW_BOX {
  return isWalker(build) ? WALKER_BOX : PREVIEW_BOX;
}

function image(href: string, x: number, y: number, w: number, h: number, extra = ''): string {
  return `<image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" ${extra}/>`;
}

/** The rotor and its mast, behind every part, so roof parts sit in front of the mast. */
function rotorLayers(build: Build, colours: PaintColours): string[] {
  const { mast, rotor } = HELICOPTER_ART;
  const turbo = build.parts.rotor === 'turbo';
  return [
    `<rect class="vehicle__mast" x="${mast.x}" y="${mast.y}" width="${mast.w}" height="${mast.h}" rx="5" fill="#8a94a9"/>`,
    image(
      paintedIconUrl(turbo ? 'turbo' : 'propeller', colours),
      rotor.x,
      rotor.y,
      rotor.w,
      rotor.h,
      turbo ? 'class="vehicle__rotor part--turbo" data-mount="rotor"' : 'class="vehicle__rotor"',
    ),
  ];
}

/** Legs, then the glass dome, then the hull. A part on the middle mount goes where the dome was. */
function walkerLayers(build: Build, colours: PaintColours): string[] {
  const { hull, dome } = WALKER_ART;
  const legs = legPieces(STANDING_FEET).map(({ art, x, y, rotation, scaleX, scaleY }) => {
    const box = LEG_BOXES[art];
    const turn = `translate(${x} ${y}) rotate(${(rotation * 180) / Math.PI}) scale(${scaleX} ${scaleY})`;
    return image(paintedIconUrl(art, colours), box.x, box.y, box.w, box.h, `class="vehicle__leg" transform="${turn}"`);
  });
  const glass = build.parts.middle ? [] : [image(paintedIconUrl('walker-dome', colours), dome.x, dome.y, dome.w, dome.h, 'preserveAspectRatio="none"')];
  return [...legs, ...glass, image(paintedIconUrl('walker-hull', colours), hull.x, hull.y, hull.w, hull.h, 'class="vehicle__body"')];
}

/** `colour` is the player's own, for whatever they haven't painted. */
export function vehicleSvg(build: Build, colour: string, className = ''): string {
  const colours = paintColours(build, colour);
  const placements = partPlacements(build);
  const helicopter = isHelicopter(build);
  const layers: string[] = helicopter ? rotorLayers(build, colours) : [];
  for (const layer of MOUNTS.drawOrder) {
    if (layer === 'chassis' && helicopter) {
      const { x, y, w, h } = HELICOPTER_ART.body;
      layers.push(image(paintedIconUrl('flyer', colours), x, y, w, h, 'class="vehicle__body"'));
    } else if (layer === 'chassis' && isWalker(build)) {
      layers.push(...walkerLayers(build, colours));
    } else if (layer === 'chassis') {
      layers.push(image(paintedIconUrl('chassis', colours), 0, 0, MOUNTS.chassis.w, MOUNTS.chassis.h));
    } else if (layer === 'springs') {
      for (const axle of ['rearAxle', 'frontAxle'] as const) {
        if (!build.springs[axle]) continue;
        const { x, y } = MOUNTS.mounts[axle];
        const { w, h } = MOUNTS.parts.spring!;
        layers.push(image(paintedIconUrl('spring', colours), x - w / 2, y - h, w, h));
      }
    } else {
      for (const p of placements) {
        if (p.mount !== layer) continue;
        layers.push(
          image(paintedIconUrl(p.part, colours), p.rect.x, p.rect.y, p.rect.w, p.rect.h, `class="part part--${p.part}" data-mount="${p.mount}"`),
        );
      }
    }
  }
  const { x, y, w, h } = boxFor(build);
  const body = build.body && build.body !== 'car' ? ` vehicle--${build.body}` : '';
  return `<svg class="${className}${body}" viewBox="${x} ${y} ${w} ${h}" role="img" aria-hidden="true">${layers.join('')}</svg>`;
}

/** Converts a point in chassis art units to a percentage position over the preview. */
export function previewPercent(build: Build, px: number, py: number): { left: string; top: string } {
  const { x, y, w, h } = boxFor(build);
  return {
    left: `${((px - x) / w) * 100}%`,
    top: `${((py - y) / h) * 100}%`,
  };
}
