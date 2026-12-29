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
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LEVELS } from '../shared/level/levels.ts';
import { isPartId } from '../shared/parts.ts';
import { readGradients, standaloneSvg } from './svgTools.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const MAP = path.join(ROOT, 'design', 'Level map.html');
const OUT = path.join(ROOT, 'art', 'prizes');
const PARTS = path.join(ROOT, 'art', 'parts');

function main(): void {
  const page = readFileSync(MAP, 'utf8');
  const gradients = readGradients(page);
  mkdirSync(OUT, { recursive: true });
  for (const level of LEVELS.filter((l) => l.prize !== null)) {
    // Cloud Islands' turbo rotor isn't in the design (its helicopter became a body): it was drawn by hand.
    if (level.prizeArt === 'turbo') continue;
    const match = page.match(new RegExp(`<symbol id="p-${level.prizeArt}" viewBox="([^"]+)"[^>]*>([\\s\\S]*?)</symbol>`));
    if (!match?.[1] || match[2] === undefined) throw new Error(`the map has no picture for ${level.prizeArt} (${level.name})`);
    const svg = standaloneSvg(match[1], match[2], gradients);
    writeFileSync(path.join(OUT, `${level.prizeArt}.svg`), svg);
    console.log(`  wrote art/prizes/${level.prizeArt}.svg`);
    // A prize that's already a playable part (paddle wheels) is the part's art too,
    // unless the original design drew it (the drill), which stays as it was.
    const partFile = path.join(PARTS, `${level.prizeArt}.svg`);
    if (isPartId(level.prizeArt) && !existsSync(partFile)) {
      writeFileSync(partFile, svg);
      console.log(`  wrote art/parts/${level.prizeArt}.svg`);
    }
  }
  console.log('Done.');
}

main();
