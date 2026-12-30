/**
 * Big Grudge's drawing (art/world/grudge.svg, from the design), cut into the
 * pieces his puppet moves. grudge-tyre.svg holds what the design doesn't show:
 * his front tyre with no air in it, the tears in it, and what's behind his jaw.
 */
import type { Texture } from 'pixi.js';
import grudgeSvg from '../../../art/world/grudge.svg?raw';
import tyreSvg from '../../../art/world/grudge-tyre.svg?raw';
import { cutOut, pieceLoader, type PieceCut } from './bossPieces.ts';

/** The design draws him in units of its own. Where a point of those is in the svg. */
const ORIGIN = { x: 622, y: 191 } as const;
const SCALE = 0.94;
const spot = (x: number, y: number) => [ORIGIN.x + x * SCALE, ORIGIN.y + y * SCALE] as const;

/** A group, the part of the design it covers (left, top, right, bottom), and the joint it turns round. */
function cut(group: string, [left, top, right, bottom]: readonly [number, number, number, number], joint: readonly [number, number]): PieceCut {
  const [x, y] = spot(left, top);
  return { groups: [group], box: [x, y, (right - left) * SCALE, (bottom - top) * SCALE], joint: spot(...joint) };
}

const FRONT_AXLE = [142, 370] as const;
const BACK_AXLE = [480, 370] as const;
const ROUND = [24, 252, 260, 488] as const;
const JAW = [-34, 205, 110, 281] as const;
const HINGE = [100, 237] as const;

export const GRUDGE_PIECES = {
  chassis: cut('chassis', [48, 228, 616, 380], [330, 260]),
  pipes: cut('pipes', [392, 16, 448, 136], [420, 130]),
  flameBack: cut('flameBack', [380, -44, 432, 26], [406, 22]),
  flameFront: cut('flameFront', [408, -30, 460, 40], [434, 36]),
  body: cut('body', [10, 14, 626, 246], [330, 180]),
  eyes: cut('eyes', [224, 76, 326, 120], [276, 100]),
  horns: cut('horns', [200, -20, 434, 66], [320, 48]),
  spikes: cut('spikes', [448, 88, 602, 128], [525, 122]),
  flag: cut('flag', [596, 8, 682, 80], [600, 46]),
  engine: cut('engine', [82, 26, 212, 142], [147, 122]),
  core: cut('core', [100, 43, 194, 137], [147, 90]),
  ram: cut('ram', [-10, 217, 98, 255], [92, 236]),
  head: cut('head', [-6, 120, 138, 232], [60, 180]),
  gullet: cut('gullet', [20, 186, 102, 288], HINGE),
  jawLower: cut('jawLower', JAW, HINGE),
  jawUpper: cut('jawUpper', JAW, HINGE),
  wheel: cut('wheelFront', ROUND, FRONT_AXLE),
  shine: cut('shineFront', ROUND, FRONT_AXLE),
  flat: cut('flat', [-8, 260, 292, 440], FRONT_AXLE),
  rim: cut('rim', [60, 288, 224, 452], FRONT_AXLE),
  wear1: cut('wear1', ROUND, FRONT_AXLE),
  wear2: cut('wear2', ROUND, FRONT_AXLE),
  wear3: cut('wear3', ROUND, FRONT_AXLE),
} as const;

export type GrudgePiece = keyof typeof GRUDGE_PIECES;
export type GrudgeTextures = Record<GrudgePiece, Texture>;
export const GRUDGE_PIECE_NAMES = Object.keys(GRUDGE_PIECES) as GrudgePiece[];

/** Which pieces are in the second drawing. */
const DRAWN_FOR_THE_GAME: readonly GrudgePiece[] = ['ram', 'gullet', 'flat', 'rim', 'wear1', 'wear2', 'wear3'];

/** His pieces as textures. Only his stadium asks for them. */
export const grudgeTextures = pieceLoader(GRUDGE_PIECE_NAMES, (name) => cutOut(DRAWN_FOR_THE_GAME.includes(name) ? tyreSvg : grudgeSvg, GRUDGE_PIECES[name]));

/** Places on the drawing that the puppet needs, in the svg's units. */
export const GRUDGE_SPOTS = {
  frontAxle: spot(...FRONT_AXLE),
  backAxle: spot(...BACK_AXLE),
  /** The tip of the longest spike on his jaw. */
  jawTip: spot(-30, 238),
  pipeTips: [spot(406, 22), spot(434, 36)],
  windowEye: spot(284, 102),
  headEye: spot(40, 186),
} as const;
