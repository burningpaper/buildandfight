/**
 * Lifts the prize pictures off the design's level map (`design/Level map.html`)
 * into `art/prizes/`, one per level: the drill for Green Hills, paddle wheels
 * for Dusty Dunes, and so on. The map shows them all, including prizes for
 * levels that aren't built yet, so they live apart from the playable parts
 * in `art/parts/`. Where a picture paints with `currentColor`, the map fills
 * in the player orange.
 *
 *   npm run extract-prizes
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LEVELS } from '../shared/level/levels.ts';
import { readGradients, standaloneSvg } from './svgTools.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const MAP = path.join(ROOT, 'design', 'Level map.html');
const OUT = path.join(ROOT, 'art', 'prizes');

function main(): void {
  const page = readFileSync(MAP, 'utf8');
  const gradients = readGradients(page);
  mkdirSync(OUT, { recursive: true });
  for (const level of LEVELS) {
    const match = page.match(new RegExp(`<symbol id="p-${level.prizeArt}" viewBox="([^"]+)"[^>]*>([\\s\\S]*?)</symbol>`));
    if (!match?.[1] || match[2] === undefined) throw new Error(`the map has no picture for ${level.prizeArt} (${level.name})`);
    writeFileSync(path.join(OUT, `${level.prizeArt}.svg`), standaloneSvg(match[1], match[2], gradients));
    console.log(`  wrote art/prizes/${level.prizeArt}.svg`);
  }
  console.log('Done.');
}

main();
