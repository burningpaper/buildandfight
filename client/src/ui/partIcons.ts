/**
 * Part pictures for HTML (buttons, the garage tray). Same SVGs as the game,
 * painted in the player's colour, as data URLs an <img> can show.
 */
import { colourOfArt, type PaintColours } from '../../../shared/paint.ts';
import type { PrizeId } from '../../../shared/parts.ts';
import type { LegArt } from '../render/walkerLegs.ts';

const SVGS = import.meta.glob('../../../art/parts/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const cache = new Map<string, string>();

/** The pictures vehicles are drawn from that aren't parts: the car's chassis, the helicopter's body and rotor, and the pieces of the walking robot. */
export type BodyArt = 'chassis' | 'flyer' | 'propeller' | 'walker-hull' | 'walker-dome' | LegArt;

/** The same, in the colour a painted vehicle has it. */
export function paintedIconUrl(part: PrizeId | BodyArt, colours: PaintColours): string {
  return partIconUrl(part, colourOfArt(part, colours));
}

/** A part, the walking robot, or a piece of a body. */
export function partIconUrl(part: PrizeId | BodyArt, colour: string): string {
  const key = `${part}:${colour}`;
  let url = cache.get(key);
  if (!url) {
    const svg = SVGS[`../../../art/parts/${part}.svg`];
    if (!svg) throw new Error(`no art for ${part}`);
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replaceAll('currentColor', colour))}`;
    cache.set(key, url);
  }
  return url;
}
