/**
 * Turns the part SVGs into textures, painted in a vehicle's colours.
 *
 * Each part file paints with `currentColor`; we swap that word for the
 * colour that part is painted as the file loads, then rasterise it at 3x so it stays
 * crisp when the camera zooms (spec §5 "Artwork").
 */
import { Texture } from 'pixi.js';
import { colourOfArt, type PaintColours } from '../../../shared/paint.ts';

const PART_SVGS = import.meta.glob('../../../art/parts/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

// The design's first, flat scenery isn't loaded: render/living paints its place. Nor are the bosses: each arena loads its own (bossLooks.ts).
const WORLD_SVGS = import.meta.glob(['../../../art/world/*.svg', '!**/{arena-sky,cloud,hills-far,hills-near,sun,tree,boss,boss-shield,grudge,grudge-tyre}.svg'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const ROBOT_SVGS = import.meta.glob('../../../art/robots/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** What the silly weapons fire, and what it leaves on a robot. Loaded with the robots, as both are drawn from the start of a level. */
const SHOT_SVGS = import.meta.glob('../../../art/shots/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export const TEXTURE_SCALE = 3;
/** Robot art has 100-170 units to the metre already, so 2x is plenty sharp. */
export const ROBOT_TEXTURE_SCALE = 2;
/** The boss is drawn at about 100 units to the metre, so 2x is sharp on an iPad. */
export const BOSS_TEXTURE_SCALE = 2;

function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1, -'.svg'.length);
}

export async function rasterise(svg: string, scale: number): Promise<Texture> {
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

const isPainted = (svg: string) => svg.includes('currentColor');
const PAINTED_SVGS = Object.fromEntries(Object.entries(PART_SVGS).filter(([, svg]) => isPainted(svg)));
const PLAIN_SVGS = Object.fromEntries(Object.entries(PART_SVGS).filter(([, svg]) => !isPainted(svg)));

/**
 * How many paint jobs are kept ready. An iPad has little room for pictures,
 * and there are far more ways to paint a car than fit. One that's let go of is
 * freed once nothing on screen uses it.
 */
const KEPT_PAINT_JOBS = 3;
const paintJobs = new Map<string, Promise<TextureSet>>();

/** All part textures for a vehicle painted like this. The last few are cached, so asking twice is free. */
export function partTextures(colours: PaintColours): Promise<TextureSet> {
  const key = `${colours.body}|${colours.parts}`;
  const pending = paintJobs.get(key) ?? loadPaintJob(colours);
  // Last in the map is the newest used.
  paintJobs.delete(key);
  paintJobs.set(key, pending);
  // One that failed isn't kept, so the next try can work.
  pending.catch(() => {
    if (paintJobs.get(key) === pending) paintJobs.delete(key);
  });
  for (const oldest of paintJobs.keys()) {
    if (paintJobs.size <= KEPT_PAINT_JOBS) break;
    paintJobs.delete(oldest);
  }
  return pending;
}

async function loadPaintJob(colours: PaintColours): Promise<TextureSet> {
  const [plain, painted] = await Promise.all([
    plainTextures(),
    loadSet(PAINTED_SVGS, (svg, name) => svg.replaceAll('currentColor', colourOfArt(name, colours))),
  ]);
  // Pixi holds on to a drawn picture for good unless it's told it may let go of one nobody is using.
  for (const texture of painted.values()) texture.source.autoGarbageCollect = true;
  return new Map([...plain, ...painted]);
}

/** The parts that look the same whatever colour the vehicle is. */
function plainTextures(): Promise<TextureSet> {
  let pending = cache.get('plain-parts');
  if (!pending) {
    pending = loadSet(PLAIN_SVGS, (svg) => svg);
    cache.set('plain-parts', pending);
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

/** The robots, and the silly weapons' shots (art/shots). */
export function robotTextures(): Promise<TextureSet> {
  let pending = cache.get('robots');
  if (!pending) {
    pending = loadSet({ ...ROBOT_SVGS, ...SHOT_SVGS }, (svg) => svg, ROBOT_TEXTURE_SCALE);
    cache.set('robots', pending);
  }
  return pending;
}

/** Where a robot piece sits in its robot's art units: the x, y, width and height of its viewBox. */
export interface ArtBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const robotArtBox = (name: string): ArtBox => artBox(ROBOT_SVGS, name);
export const shotArtBox = (name: string): ArtBox => artBox(SHOT_SVGS, name);
/** For a piece of a part that moves: where it sits in the whole part's picture. */
export const partArtBox = (name: string): ArtBox => artBox(PART_SVGS, name);

function artBox(files: Record<string, string>, name: string): ArtBox {
  const entry = Object.entries(files).find(([path]) => fileName(path) === name);
  if (!entry) throw new Error(`missing art ${name}`);
  return readViewBox(entry[1], name);
}

export function readViewBox(svg: string, name: string): ArtBox {
  const numbers = svg.match(/viewBox="([^"]+)"/)?.[1]?.split(/\s+/).map(Number);
  if (!numbers || numbers.length !== 4 || numbers.some((n) => !Number.isFinite(n))) throw new Error(`art ${name} has no viewBox`);
  const [x = 0, y = 0, w = 0, h = 0] = numbers;
  return { x, y, w, h };
}

async function loadSet(files: Record<string, string>, prepare: (svg: string, name: string) => string, scale = TEXTURE_SCALE): Promise<TextureSet> {
  const entries = await Promise.all(
    Object.entries(files).map(async ([path, svg]) => {
      try {
        return [fileName(path), await rasterise(prepare(svg, fileName(path)), scale)] as const;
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
