/**
 * Part pictures for HTML (buttons, the garage tray). Same SVGs as the game,
 * painted in the player's colour, as data URLs an <img> can show.
 */
import type { PartId } from '../../../shared/parts.ts';

const SVGS = import.meta.glob('../../../art/parts/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const cache = new Map<string, string>();

/** A part, or one of the body pictures: the car's chassis, the helicopter's flyer body and its propeller rotor. */
export function partIconUrl(part: PartId | 'chassis' | 'flyer' | 'propeller', colour: string): string {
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
