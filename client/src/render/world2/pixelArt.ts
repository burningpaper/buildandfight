/**
 * Little pictures made of square dots, for Pixel Planet: what's in the
 * power-up boxes, and the robots that march across its sky. Each is drawn here
 * the way it looks: one letter is one dot.
 */
import type { Graphics } from 'pixi.js';

export type PixelPicture = readonly string[];

export const HEART: PixelPicture = [
  '.xx.xx.',
  'xxxxxxx',
  'xxxxxxx',
  '.xxxxx.',
  '..xxx..',
  '...x...',
];

export const BOLT: PixelPicture = [
  '...xx',
  '..xx.',
  '.xx..',
  'xxxxx',
  '..xx.',
  '.xx..',
  'xx...',
];

export const STAR: PixelPicture = [
  '...x...',
  '...x...',
  'xxxxxxx',
  '.xxxxx.',
  '..xxx..',
  '.xx.xx.',
  'x.....x',
];

export const COIN: PixelPicture = [
  '.xxxx.',
  'xx..xx',
  'x.xxxx',
  'x.xxxx',
  'xx..xx',
  '.xxxx.',
];

/** The design's sparkle: a plus with a fat middle. */
export const SPARKLE: PixelPicture = [
  '..x..',
  '.xxx.',
  'xxxxx',
  '.xxx.',
  '..x..',
];

export const INVADERS: readonly [PixelPicture, PixelPicture] = [
  ['....x....', '....x....', '.xxxxxxx.', '.x..x..x.', 'xxxxxxxxx', '.x.xxx.x.', '.xxxxxxx.', '.xx...xx.'],
  ['x........', '.x.......', '.xxxxxxx.', '.x..x..x.', 'xxxxxxxxx', '.xx...xx.', '.xxxxxxx.', '..xx.xx..'],
];

/** Each run of dots in a row, as left, top, and how many: fewer shapes than a square each. */
export function runsOf(picture: PixelPicture): { x: number; y: number; long: number }[] {
  return picture.flatMap((row, y) => [...row.matchAll(/x+/g)].map(({ index, 0: dots }) => ({ x: index, y, long: dots.length })));
}

/** Adds a picture to the shape being drawn, with its middle at (x, y), and its dots `dot` wide. `squeeze` narrows it, as if it were turning. Fill it after. */
export function tracePixels(g: Graphics, picture: PixelPicture, x: number, y: number, dot: number, squeeze = 1): Graphics {
  const wide = dot * squeeze;
  const left = x - (picture[0]!.length / 2) * wide;
  const top = y - (picture.length / 2) * dot;
  for (const run of runsOf(picture)) g.rect(left + run.x * wide, top + run.y * dot, run.long * wide, dot);
  return g;
}
