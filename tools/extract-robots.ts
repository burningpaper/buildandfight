/**
 * Cuts the Robot guide's robots into the pieces the game moves.
 *
 * The guide (`design/Robot guide.html`) draws each robot as one SVG symbol.
 * A robot that rolls, spins or snaps needs those moving bits on their own, so
 * each symbol is split by its top-level elements, in the guide's own order:
 * a body, plus a wheel, a rotor, a spring or a claw. Each piece keeps the
 * symbol's coordinates (its "art units"), so the game can put them back
 * together exactly where the guide drew them.
 *
 *   npm run extract-robots
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readGradients, standaloneSvg, topLevelElements } from './svgTools.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const GUIDE = path.join(ROOT, 'design', 'Robot guide.html');
const OUT = path.join(ROOT, 'art', 'robots');

/** Room around a full-size piece, for spikes, rotor tips and claws that poke past the symbol's box. */
const PAD = 14;

interface Piece {
  /** The file name, without `.svg`. */
  name: string;
  /** Which of the symbol's top-level elements it holds, by index. */
  elements: number[];
  /** Its own box (x y w h) for small pieces such as one wheel; otherwise the padded symbol box. */
  box?: string;
  /** Markup added on top. The guide's wheels are plain rings, so we add spoke marks to see them turn. */
  extra?: string;
}

/** Three faint spoke marks between a wheel's hub and its rim. */
function spokes(cx: number, cy: number, inner: number, outer: number): string {
  const marks = [0, 120, 240].map((degrees) => {
    const a = (degrees * Math.PI) / 180;
    const [x1, y1, x2, y2] = [cx + Math.cos(a) * inner, cy + Math.sin(a) * inner, cx + Math.cos(a) * outer, cy + Math.sin(a) * outer];
    return `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
  });
  return `<path d="${marks.join('')}" stroke="#aeb8ca" stroke-width="${(outer / 6).toFixed(1)}" stroke-linecap="round" stroke-opacity=".55" fill="none"></path>`;
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** Element indexes come from the guide's symbols; see the comment on each robot for what moves. */
const PIECES: Record<string, Piece[]> = {
  // Antennae, stinger, shell, eye. Three wheels roll under it.
  zipbug: [
    { name: 'zipbug', elements: [...range(0, 8), ...range(18, 22)] },
    { name: 'zipbug-wheel', elements: range(9, 11), box: '29 79 38 38', extra: spokes(48, 98, 11, 16) },
  ],
  // The rotor blades turn above the mast.
  buzzbolt: [
    { name: 'buzzbolt-rotor', elements: [0] },
    { name: 'buzzbolt', elements: range(1, 18) },
  ],
  // A head on a spring on a foot: the spring squashes and stretches.
  boingo: [
    { name: 'boingo-spring', elements: [23] },
    { name: 'boingo-foot', elements: [25, 26] },
    { name: 'boingo', elements: [...range(0, 22), 24] },
  ],
  // The spikes roll round the ball; the face stays upright.
  rumbleball: [
    { name: 'rumbleball-spikes', elements: range(0, 11) },
    { name: 'rumbleball', elements: range(12, 31) },
  ],
  // Four tread wheels roll; the shield in front drops while it peeks.
  blockhead: [
    { name: 'blockhead', elements: [...range(0, 18), 31] },
    { name: 'blockhead-wheel', elements: range(19, 21), box: '103 199 50 50', extra: spokes(128, 224, 14, 21) },
    { name: 'blockhead-shield', elements: range(32, 34) },
  ],
  // Legs and arms behind, then the big front claw and the small back one, then the body.
  snapjaw: [
    { name: 'snapjaw-back', elements: range(0, 2) },
    { name: 'snapjaw-claw', elements: [3] },
    { name: 'snapjaw-tail', elements: [4] },
    { name: 'snapjaw', elements: range(5, 35) },
  ],
};

function readSymbol(guide: string, kind: string): { viewBox: string; elements: string[] } {
  const match = guide.match(new RegExp(`<symbol id="e-${kind}" viewBox="([^"]+)"[^>]*>([\\s\\S]*?)</symbol>`));
  if (!match?.[1] || match[2] === undefined) throw new Error(`the guide has no robot ${kind}`);
  return { viewBox: match[1], elements: topLevelElements(match[2]) };
}

function padded(viewBox: string): string {
  const [x = 0, y = 0, w = 0, h = 0] = viewBox.split(/\s+/).map(Number);
  return `${x - PAD} ${y - PAD} ${w + PAD * 2} ${h + PAD * 2}`;
}

function main(): void {
  const guide = readFileSync(GUIDE, 'utf8');
  const gradients = readGradients(guide);
  mkdirSync(OUT, { recursive: true });
  for (const [kind, pieces] of Object.entries(PIECES)) {
    const symbol = readSymbol(guide, kind);
    const used = new Set<number>();
    for (const piece of pieces) {
      const body = piece.elements.map((i) => {
        const element = symbol.elements[i];
        if (element === undefined) throw new Error(`${kind} has no element ${i}`);
        used.add(i);
        return element;
      });
      if (piece.extra) body.push(piece.extra);
      const file = path.join(OUT, `${piece.name}.svg`);
      writeFileSync(file, standaloneSvg(piece.box ?? padded(symbol.viewBox), body.join('\n'), gradients));
      console.log(`  wrote art/robots/${piece.name}.svg`);
    }
    // Copies of a wheel stand in for the others, so those can go unused; nothing else may.
    const missing = range(0, symbol.elements.length - 1).filter((i) => !used.has(i) && !isSpareWheel(kind, i));
    if (missing.length) throw new Error(`${kind}: elements ${missing.join(', ')} are in no piece`);
  }
  console.log('Done.');
}

/** The wheels drawn once per axle in the guide; the game draws one wheel piece at each. */
function isSpareWheel(kind: string, index: number): boolean {
  if (kind === 'zipbug') return index >= 12 && index <= 17;
  if (kind === 'blockhead') return index >= 22 && index <= 30;
  return false;
}

main();
