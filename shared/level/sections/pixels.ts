/**
 * Pixel Planet's own sections: blocky platforms floating over a drop, the
 * spring blocks that throw you from one to the next, and power-up boxes to
 * bump on the way.
 *
 * Nobody has to jump. A spring block knows where it throws you, and it throws
 * everything there: light cars, heavy ones and walkers
 * (sim/twists/pixelPlanet.ts). A box hangs at the top of a throw, or straight
 * over the block for whoever stops on it, or over a ramp for whoever is quick.
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';

/** What's in a box: mends you, hurries your guns, keeps you safe for a bit, or is just for fun. */
export type Power = 'heart' | 'bolt' | 'star' | 'coins';

export interface PixelBox {
  id: string;
  power: Power;
  /** Its middle. */
  x: number;
  y: number;
}

export interface PixelSpring {
  id: string;
  from: number;
  to: number;
  y: number;
  /** Where it throws you, going left and going right. */
  left: GroundPoint;
  right: GroundPoint;
  /** The box that throwing you right takes you up to, and the one right overhead. */
  ahead?: string;
  above?: string;
}

export interface PixelPlatform {
  from: number;
  to: number;
  /** Its top. It's one block thick. */
  y: number;
}

export interface LevelPixels {
  boxes: PixelBox[];
  springs: PixelSpring[];
  platforms: PixelPlatform[];
  /** The drops between the banks, rim to rim. */
  pits: { from: number; to: number }[];
}

/** The side of one block, and what every platform is thick, metres. */
export const BLOCK_M = 0.6;
/** Half a box's width and height. */
export const BOX = { halfWidth: 0.55, halfHeight: 0.42 } as const;
/** A box hangs this far over the ground, to its middle: the tallest vehicle goes by under it. */
const BOX_UP = 4.7;
const SPRING_M = 2;
/** This much block between a spring and the edge, so nobody hangs off it. */
const SPRING_IN = 0.8;
/** A throw comes down this far in from a platform's edge, and this far in from a bank's. */
const ONTO_A_PLATFORM = 3.5;
const ONTO_A_BANK = 5;
/** A spring in the road throws you this far past it. */
const PAST_A_SPRING = 9;
const PIT_DEPTH = 26;
/** Falling this far below the lowest platform is falling in. */
const FALLEN_M = 3;

export const noPixels = (): LevelPixels => ({ boxes: [], springs: [], platforms: [], pits: [] });

export function box(pixels: LevelPixels, power: Power, x: number, y: number): string {
  const id = `box-${pixels.boxes.length + 1}`;
  pixels.boxes.push({ id, power, x, y });
  return id;
}

/** A box on the way from a spring to its landing: at the top of the throw. */
function boxOnTheWay(pixels: LevelPixels, power: Power, from: GroundPoint, to: GroundPoint): string {
  const y = Math.max(from[1], to[1]) + BOX_UP;
  // It takes longer to go up to the top than to come down again when the landing is higher.
  const up = Math.sqrt(y - from[1]);
  const down = Math.sqrt(y - to[1]);
  return box(pixels, power, from[0] + ((to[0] - from[0]) * up) / (up + down), y);
}

/** A box for a throw that goes along, one for a throw straight up, both, or neither. */
export interface Boxes {
  ahead?: Power;
  above?: Power;
}

function addSpring(pixels: LevelPixels, spring: Omit<PixelSpring, 'to' | 'ahead' | 'above'>, { ahead, above }: Boxes): void {
  const middle = spring.from + SPRING_M / 2;
  pixels.springs.push({
    ...spring,
    to: spring.from + SPRING_M,
    ...(ahead ? { ahead: boxOnTheWay(pixels, ahead, [middle, spring.y], spring.right) } : {}),
    ...(above ? { above: box(pixels, above, middle, spring.y + BOX_UP) } : {}),
  });
}

export interface Hop extends Boxes {
  /** Metres of nothing before it. */
  gap: number;
  width: number;
  /** Its top's height over the last one's, or the bank's. */
  step: number;
}

export interface HopsOptions {
  id: string;
  hops: readonly Hop[];
  /** The far bank. A hop's boxes, and the last one's, are on the way to it. */
  last: { gap: number; step: number } & Boxes;
}

/**
 * Floating platforms over a deep drop, with a spring block at the end of the
 * bank and of each platform. Ends on the far bank's edge.
 */
export function hops(b: LevelBuilder, pixels: LevelPixels, { id, hops: wanted, last }: HopsOptions) {
  const [bank, bankY] = b.end;
  let [x, y] = b.end;
  const platforms = wanted.map(({ gap, width, step }): PixelPlatform => {
    const from = x + gap;
    x = from + width;
    y += step;
    return { from, to: x, y };
  });
  const farBank = x + last.gap;
  const farY = y + last.step;
  const landings: GroundPoint[] = [[bank - ONTO_A_BANK, bankY], ...platforms.map((p): GroundPoint => [p.from + ONTO_A_PLATFORM, p.y]), [farBank + ONTO_A_BANK, farY]];
  const standing = [{ to: bank, y: bankY }, ...platforms];
  standing.forEach((place, i) => {
    const from = place.to - SPRING_IN - SPRING_M;
    addSpring(pixels, { id: `${id}-${i + 1}`, from, y: place.y, left: landings[Math.max(0, i - 1)]!, right: landings[i + 1]! }, wanted[i] ?? last);
  });
  platforms.forEach((p, i) => b.solid(`block-${id}-${i + 1}`, [[p.from, p.y - BLOCK_M], [p.from, p.y], [p.to, p.y], [p.to, p.y - BLOCK_M]]));
  pixels.platforms.push(...platforms);
  pixels.pits.push({ from: bank, to: farBank });
  b.valley(farBank - bank, farY - bankY, PIT_DEPTH);
  b.drop({ id, from: bank, to: farBank, y: Math.min(bankY, farY, ...platforms.map((p) => p.y)) - FALLEN_M });
  return { id, bank, bankY, farBank, farY, platforms };
}

/** A spring block set into flat road, with its boxes. */
export function springInTheRoad(b: LevelBuilder, pixels: LevelPixels, id: string, boxes: Boxes = {}) {
  const [from, y] = b.end;
  const to = from + SPRING_M;
  b.road([[to, y]]);
  addSpring(pixels, { id, from, y, left: [from - PAST_A_SPRING, y], right: [to + PAST_A_SPRING, y] }, boxes);
  return { from, to, y };
}
