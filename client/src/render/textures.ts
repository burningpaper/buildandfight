/**
 * Turns the part SVGs into textures, painted in a player's colour.
 *
 * Each part file paints with `currentColor`; we swap that word for the
 * player's colour as the file loads, then rasterise it at 3x so it stays
 * crisp when the camera zooms (spec §5 "Artwork").
 */
import { Texture } from 'pixi.js';

const PART_SVGS = import.meta.glob('../../../art/parts/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const WORLD_SVGS = import.meta.glob('../../../art/world/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export const TEXTURE_SCALE = 3;

function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1, -'.svg'.length);
}

async function rasterise(svg: string, scale: number): Promise<Texture> {
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(image.naturalWidth * scale);
    canvas.height = Math.ceil(image.naturalHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no 2d canvas context');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return Texture.from(canvas, true);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type TextureSet = Map<string, Texture>;

const cache = new Map<string, Promise<TextureSet>>();

/** All part textures in one colour. Cached, so asking twice is free. */
export function partTextures(colour: string): Promise<TextureSet> {
  let pending = cache.get(colour);
  if (!pending) {
    pending = loadSet(PART_SVGS, (svg) => svg.replaceAll('currentColor', colour));
    cache.set(colour, pending);
  }
  return pending;
}

export function worldTextures(): Promise<TextureSet> {
  let pending = cache.get('world');
  if (!pending) {
    pending = loadSet(WORLD_SVGS, (svg) => svg.replaceAll('currentColor', '#ffc928'));
    cache.set('world', pending);
  }
  return pending;
}

async function loadSet(files: Record<string, string>, prepare: (svg: string) => string): Promise<TextureSet> {
  const entries = await Promise.all(
    Object.entries(files).map(async ([path, svg]) => {
      try {
        return [fileName(path), await rasterise(prepare(svg), TEXTURE_SCALE)] as const;
      } catch (error) {
        throw new Error(`could not load art ${fileName(path)}`, { cause: error });
      }
    }),
  );
  return new Map(entries);
}

export function requireTexture(set: TextureSet, name: string): Texture {
  const texture = set.get(name);
  if (!texture) throw new Error(`missing texture ${name}`);
  return texture;
}
