/**
 * What the ground is made of, painted once as a level opens with the design's
 * own recipe: soil that darkens with depth, stones and specks and wavy layers
 * in it, and a thick uneven cap of grass, sand, snow or dust on top.
 *
 * Artboard px, as in the design. Everything repeats, so it runs on for ever.
 */
import type { Texture } from 'pixi.js';
import { TAU, rng, rolling } from '../living/noise.ts';
import { dot, everywhere, fade, line, oval, paint, poly, type Ctx } from '../living/paint.ts';
import type { CapLook, GroundLook } from '../themes.ts';

/** How wide (and, for the soil, tall) a piece is before it repeats. */
export const PIECE_PX = 840;
/** Room for grass above the surface. */
export const ABOVE_PX = 34;
/** The soil is at its darkest this far down. */
export const SOIL_DEPTH_PX = 414;

/** The bottom of the lowest band, at its thickest. */
export const capBelowPx = ({ depth }: CapLook): number => Math.ceil(depth * 2) + 2;

/** Just the soil's colour, from the surface down. */
export const soilShade = ({ soil }: GroundLook): Texture =>
  paint(4, SOIL_DEPTH_PX, (g) => {
    g.fillStyle = fade(g, 0, SOIL_DEPTH_PX, ...soil);
    g.fillRect(0, 0, 4, SOIL_DEPTH_PX);
  });

const LAYERS = 20;
const STONES = 118;
/** Rows of floorboards in a piece. An even number, so their staggered joints meet up when it repeats. */
const BOARD_ROWS = 16;
const GRAIN_PER_BOARD = 34;
const SPECKS = 560;
/** Blocks of stone: how many to a row, and rows of them. An even number of rows, as with the boards. */
const BLOCKS = { across: 12, rows: 20 } as const;
/** Metal plates: how many to a row, and rows of them, an even number again. */
const PLATES = { across: 5, rows: 8 } as const;
/** Blocks across a piece in the land of pixels: 40 px each, as in the design. */
const PIXELS_ACROSS = 21;
/** Marks in a row of tyre tracks, across a piece. */
const TREADS_ACROSS = 50;

/** Everything in the soil, see-through, to lie over its colour. Repeats both ways. */
export function soilDetail({ stone, detail }: GroundLook): Texture {
  const all = (g: Ctx, draw: () => void) => {
    for (const dy of [-PIECE_PX, 0, PIECE_PX]) {
      g.save();
      g.translate(0, dy);
      everywhere(g, draw, PIECE_PX);
      g.restore();
    }
  };
  return paint(PIECE_PX, PIECE_PX, (g) => {
    if (detail === 'boards') return all(g, () => drawBoards(g));
    if (detail === 'plates') return all(g, () => drawPlates(g));
    if (detail === 'pixels') return drawPixels(g);
    all(g, () => {
      const r = rng(5);
      for (let i = 0; i < LAYERS; i++) {
        const points: [number, number][] = [];
        for (let x = 0; x <= PIECE_PX; x += 14) points.push([x, i * (PIECE_PX / LAYERS) + (rolling(x, 190, i + 20, PIECE_PX) - 0.5) * 60]);
        // Butt ends, or the round ones show twice at the join.
        g.lineCap = 'butt';
        line(g, points, i % 2 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,20,.10)', 8 + r() * 18);
        g.lineCap = 'round';
      }
      if (detail) DETAIL[detail](g, r);
      for (let i = 0; i < STONES; i++) {
        const [x, y, q] = [r() * PIECE_PX, r() * PIECE_PX, 3 + r() * r() * 17];
        oval(g, x, y + q * 0.22, q * 1.25, q * 0.8, 'rgba(0,0,20,.22)');
        oval(g, x, y, q * 1.2, q * 0.74, stone);
        oval(g, x - q * 0.3, y - q * 0.25, q * 0.6, q * 0.24, 'rgba(255,255,255,.16)');
      }
      for (let i = 0; i < SPECKS; i++) dot(g, r() * PIECE_PX, r() * PIECE_PX, 0.8 + r() * 1.7, r() < 0.5 ? 'rgba(255,255,255,.13)' : 'rgba(0,0,20,.16)');
    });
  }, { repeat: true });
}

/** Floorboards, as the design's playroom has them: a dark line and a light one along each, joints, and grain. */
function drawBoards(g: Ctx): void {
  const r = rng(4);
  const tall = PIECE_PX / BOARD_ROWS;
  g.lineCap = 'butt';
  for (let row = 0; row < BOARD_ROWS; row++) {
    const y = row * tall;
    // No two boards quite the same colour.
    g.fillStyle = row % 3 ? `rgba(60,20,0,${r() * 0.12})` : `rgba(255,220,170,${r() * 0.12})`;
    g.fillRect(0, y, PIECE_PX, tall);
    line(g, [[0, y], [PIECE_PX, y]], 'rgba(60,24,8,.55)', 3);
    line(g, [[0, y + 3], [PIECE_PX, y + 3]], 'rgba(255,220,170,.28)', 2);
    const joint = (row % 2) * (PIECE_PX / 4) + 60;
    for (const x of [joint, joint + PIECE_PX / 2]) line(g, [[x, y], [x, y + tall]], 'rgba(60,24,8,.55)', 3);
    for (let i = 0; i < GRAIN_PER_BOARD; i++) {
      const [x, at] = [r() * PIECE_PX, y + 7 + r() * (tall - 12)];
      line(g, [[x, at], [x + 30 + r() * 90, at + (r() - 0.5) * 4]], r() < 0.5 ? 'rgba(70,28,8,.2)' : 'rgba(255,215,160,.15)', 1.6);
    }
  }
}

/** Metal plates, as in a spaceship: a dark line and a light one round each, and a rivet in every corner. */
function drawPlates(g: Ctx): void {
  const [wide, tall] = [PIECE_PX / PLATES.across, PIECE_PX / PLATES.rows];
  for (let row = 0; row < PLATES.rows; row++) {
    for (let i = 0; i < PLATES.across; i++) {
      const [x, y] = [(i + (row % 2) / 2) * wide, row * tall];
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(0,0,25,.35)';
      g.strokeRect(x, y, wide, tall);
      line(g, [[x + 3, y + 3], [x + wide - 3, y + 3]], 'rgba(160,190,255,.16)', 2);
      for (const dx of [14, wide - 14]) for (const dy of [14, tall - 14]) dot(g, x + dx, y + dy, 2.6, 'rgba(160,190,255,.22)');
    }
  }
}

/** Square blocks in neat rows, each lit from the top left, with a dark dot in it. */
function drawPixels(g: Ctx): void {
  const all = PIECE_PX / PIXELS_ACROSS;
  const face = all * 0.9;
  for (let x = 0; x < PIECE_PX; x += all) {
    for (let y = 0; y < PIECE_PX; y += all) {
      g.fillStyle = 'rgba(8,72,76,.75)';
      g.fillRect(x + face, y, all - face, all);
      g.fillRect(x, y + face, face, all - face);
      g.fillRect(x + all * 0.4, y + all * 0.4, all * 0.2, all * 0.2);
      g.fillStyle = 'rgba(166,255,242,.8)';
      g.fillRect(x, y, face, all * 0.1);
      g.fillRect(x, y + all * 0.1, all * 0.1, face - all * 0.1);
    }
  }
}

const DETAIL: Record<Exclude<NonNullable<GroundLook['detail']>, 'boards' | 'plates' | 'pixels'>, (g: Ctx, r: () => number) => void> = {
  /** Pale facets and forked cracks, deep in the ice. */
  ice(g, r) {
    for (let i = 0; i < 50; i++) {
      const [x, y, l] = [r() * PIECE_PX, r() * PIECE_PX, 40 + r() * 90];
      poly(g, [[x, y], [x + l, y - l * 0.3], [x + l * 0.7, y + l * 0.2]], 'rgba(255,255,255,.10)');
      line(g, [[x, y], [x + l * 0.5, y + l * 0.3], [x + l * 0.4, y + l * 0.7]], 'rgba(225,248,255,.4)', 2);
    }
  },
  /** Short curved marks where the wind has been. */
  ripples(g, r) {
    for (let i = 0; i < 60; i++) {
      const [x, y] = [r() * PIECE_PX, r() * PIECE_PX];
      line(g, [[x, y], [x + 40, y - 5], [x + 90, y + 2]], 'rgba(255,225,160,.24)', 3);
    }
  },
  /** Three rows of tracks from big tyres, just under the floor. */
  treads(g) {
    const every = PIECE_PX / TREADS_ACROSS;
    g.fillStyle = 'rgba(40,18,8,.22)';
    for (let row = 0; row < 3; row++) {
      for (let x = 0; x < PIECE_PX; x += every) {
        g.save();
        g.translate(x, 38 + row * 46 + Math.sin((x / PIECE_PX) * TAU + row) * 5);
        g.transform(1, 0, -0.5, 1, 0, 0);
        g.fillRect(0, 0, 9, 11);
        g.fillRect(4, 14, 9, 9);
        g.restore();
      }
    }
  },
  /** Big blocks laid like bricks, with a golden sign on one here and there. */
  blocks(g) {
    const [wide, tall] = [PIECE_PX / BLOCKS.across, PIECE_PX / BLOCKS.rows];
    for (let row = 0; row < BLOCKS.rows; row++) {
      for (let i = 0; i < BLOCKS.across; i++) {
        g.strokeStyle = 'rgba(20,20,10,.35)';
        g.lineWidth = 3;
        g.strokeRect((i + (row % 2) / 2) * wide, row * tall, wide, tall);
        if ((i * 5 + row * 3) % 23 === 0) goldenSign(g, (i + (row % 2) / 2 + 0.5) * wide, (row + 0.5) * tall, (i + row) % 3);
      }
    }
  },
};

/** A ring, a mountain, or an eye. */
function goldenSign(g: Ctx, x: number, y: number, which: number): void {
  const gold = 'rgba(255,214,110,.45)';
  if (which === 1) return line(g, [[x - 13, y + 10], [x, y - 12], [x + 13, y + 10]], gold, 4);
  g.strokeStyle = gold;
  g.lineWidth = 4;
  g.beginPath();
  if (which === 0) g.arc(x, y, 12, 0, 5);
  else g.rect(x - 11, y - 11, 22, 22);
  g.stroke();
  if (which === 2) line(g, [[x - 4, y], [x + 4, y]], gold, 4);
}

/** The thick edge along the top: three uneven bands, then grass and flowers. The surface is ABOVE_PX down. */
export function capTexture(look: CapLook): Texture {
  const { depth, edge, grass, flowers } = look;
  return paint(PIECE_PX, ABOVE_PX + capBelowPx(look), (g) => {
    g.translate(0, ABOVE_PX);
    // Lowest band first: [how deep, its own noise].
    ([[1.35, 41], [0.95, 42], [0.34, 43]] as const).forEach(([share, seed], i) => {
      const bottom: [number, number][] = [];
      for (let x = PIECE_PX; x >= 0; x -= 3) bottom.push([x, depth * share + (rolling(x, 21, seed, PIECE_PX) - 0.4) * depth * 0.9]);
      poly(g, [[0, 0], [PIECE_PX, 0], ...bottom], edge[2 - i]!);
    });
    if (grass) everywhere(g, () => drawGrass(g, grass, flowers ?? []), PIECE_PX);
  }, { repeat: true });
}

function drawGrass(g: Ctx, blades: readonly string[], flowers: readonly string[]): void {
  const r = rng(5);
  for (let x = 0; x < PIECE_PX; x += 1.5) {
    const height = 6 + r() * 13;
    const lean = (r() - 0.5) * 9;
    g.strokeStyle = blades[Math.floor(r() * blades.length)]!;
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(x, 5);
    g.quadraticCurveTo(x, -height * 0.5, x + lean, -height);
    g.stroke();
    if (!flowers.length || r() > 0.022) continue;
    const stem = 12 + r() * 10;
    line(g, [[x, 3], [x + 2, -stem]], '#2f8f4a', 2.4);
    const petal = flowers[Math.floor(r() * flowers.length)]!;
    for (let i = 0; i < 5; i++) dot(g, x + 2 + Math.cos((i / 5) * TAU) * 3.8, -stem + Math.sin((i / 5) * TAU) * 3.8, 3, petal);
    dot(g, x + 2, -stem, 2.3, '#ffd84d');
  }
}
