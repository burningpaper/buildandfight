/**
 * Lifts World 2's ten prizes off its map (`design/world2/Map2.dc.html`) into
 * `art/prizes/` and `art/parts/`, as extract-prizes does for the first map.
 * The parts are sized for the chassis here, and mounts.json takes those sizes.
 *
 *   npx tsx tools/extract-world2.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readGradients, standaloneSvg } from './svgTools.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const MOUNTS = path.join(ROOT, 'art', 'mounts.json');

/** The design's name for each, and how wide it is on a car, in chassis art units. */
const PRIZES = {
  toffee: ['toffee', 172], ghost: ['phase', 153], tracks: ['tracks', 200], hull: ['hull', 430], lamp: ['lamp2', 119],
  helper: ['helper', 120], twin: ['turbo', 160], rewind: ['rewind', 96], ram: ['ram', 190], flip: ['flip', 96],
} as const;

/** The boat sits on a strip of sea on the map. Under a car it goes on dry land too. */
const WATER = /<path [^>]*fill="#4fc3ea"[^>]*><\/path>/;

const page = readFileSync(path.join(ROOT, 'design', 'world2', 'Map2.dc.html'), 'utf8');
const gradients = readGradients(page);
const mounts = JSON.parse(readFileSync(MOUNTS, 'utf8')) as { parts: Record<string, { w: number; h: number }> };
for (const [id, [symbol, w]] of Object.entries(PRIZES)) {
  const match = page.match(new RegExp(`<symbol id="p-${symbol}" viewBox="([^"]+)"[^>]*>([\\s\\S]*?)</symbol>`));
  if (!match?.[1] || match[2] === undefined) throw new Error(`the map has no picture for ${symbol}`);
  const svg = standaloneSvg(match[1], match[2], gradients);
  const [, , boxW, boxH] = match[1].split(' ').map(Number);
  const h = Math.round((w * boxH!) / boxW!);
  writeFileSync(path.join(ROOT, 'art', 'prizes', `${id}.svg`), svg);
  writeFileSync(path.join(ROOT, 'art', 'parts', `${id}.svg`), svg.replace(WATER, '').replace(/width="\d+" height="\d+">/, `width="${w}" height="${h}">`));
  mounts.parts[id] = { w, h };
}
writeFileSync(MOUNTS, `${JSON.stringify(mounts, null, 2)}\n`);
