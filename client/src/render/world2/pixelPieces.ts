/**
 * The pieces of Pixel Planet that are drawn once: the floating platforms, the
 * spring blocks, and the power-up boxes, each box as it is before you've
 * bumped it and after. Centimetres, y down (see space.ts), with the middle of
 * a box, or the middle of a spring's top, at its own origin.
 */
import { Container, Graphics } from 'pixi.js';
import { BLOCK_M, BOX, type PixelPlatform, type PixelSpring, type Power } from '../../../../shared/level/sections/pixels.ts';
import { CM } from '../space.ts';
import { BOLT, COIN, HEART, STAR, tracePixels, type PixelPicture } from './pixelArt.ts';

const PINK = { face: '#e04fd0', light: '#ffb0f5', dark: '#8a2290' } as const;
const YELLOW = { face: '#ffc928', light: '#fff3a8', dark: '#a85a10' } as const;
const BOX_BLUE = { edge: '#1f2f8f', face: '#5f7bff', light: '#c3ceff' } as const;
/** An empty box: dull, and sunk in. Nothing else here is grey. */
const EMPTY = { edge: '#2a2740', face: '#4d4968', light: '#656083', hole: '#37334f' } as const;

/** What each power looks like, in its box and round whoever has it. */
export const POWER_LOOKS: Record<Power, { picture: PixelPicture; colour: number; dot: number }> = {
  heart: { picture: HEART, colour: 0xff5f8a, dot: 7 },
  bolt: { picture: BOLT, colour: 0xffe45c, dot: 7.5 },
  star: { picture: STAR, colour: 0xffffff, dot: 7.5 },
  coins: { picture: COIN, colour: 0xffc928, dot: 8 },
};

/** Across a block, a tenth is its edge. */
function block(g: Graphics, x: number, y: number, wide: number, tall: number, { face, light, dark }: typeof PINK | typeof YELLOW): void {
  const edge = tall / 10;
  g.rect(x, y, wide, tall).fill(dark);
  g.rect(x, y, wide - edge, tall - edge).fill(face);
  g.rect(x, y, wide - edge, edge).rect(x, y, edge, tall - edge).fill(light);
}

export function drawPlatform({ from, to, y }: PixelPlatform): Graphics {
  const g = new Graphics();
  g.scale.set(1 / CM);
  const tall = BLOCK_M * CM;
  const count = Math.round((to - from) / BLOCK_M);
  const wide = ((to - from) * CM) / count;
  for (let i = 0; i < count; i++) {
    const x = from * CM + i * wide;
    block(g, x, -y * CM, wide, tall, PINK);
    g.rect(x + wide * 0.4, -y * CM + tall * 0.4, wide * 0.2, tall * 0.2).fill(PINK.dark);
  }
  return g;
}

/** How deep a spring is set into its block, cm. */
const SPRING_DEEP = 44;
const PLATE_TALL = 16;
const COILS = 4;

/** A dark hole in the blocks, a coil, and a yellow plate that flies up when it throws somebody. */
export class SpringArt {
  readonly root = new Container();
  private readonly coil = new Graphics();
  private readonly plate = new Graphics();
  private readonly half: number;
  /** How far out the plate is, cm. */
  private out = -1;
  private beat = -1;

  constructor(readonly spring: PixelSpring) {
    this.half = ((spring.to - spring.from) * CM) / 2;
    const hole = new Graphics().rect(-this.half, 0, this.half * 2, SPRING_DEEP).fill('#2a0f4a');
    block(this.plate, -this.half, 0, this.half * 2, PLATE_TALL, YELLOW);
    this.root.addChild(hole, this.coil, this.plate);
    this.root.scale.set(1 / CM);
    this.root.position.set((spring.from + spring.to) / 2, -spring.y);
  }

  /** `out`: how far the plate has been thrown up, cm. `beat`: which of its three arrows is lit. */
  show(out: number, beat: number): void {
    if (out === this.out && beat === this.beat) return;
    this.out = out;
    this.beat = beat;
    this.plate.y = -out;
    const g = this.coil.clear();
    const top = PLATE_TALL - out;
    for (const side of [-0.55, 0.55]) {
      for (let i = 0; i <= COILS; i++) {
        const x = side * this.half + (i % 2 ? 16 : -16);
        const y = top + ((SPRING_DEEP - top) * i) / COILS;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke({ color: '#c3ceff', width: 7, join: 'miter' });
    }
    // Three arrows over it, lighting up one after another.
    for (let i = 0; i < 3; i++) {
      const y = -out - 42 - i * 34;
      const arrow = (color: string, width: number, alpha: number) => g.moveTo(-28, y + 14).lineTo(0, y - 10).lineTo(28, y + 14).stroke({ color, width, alpha, join: 'miter', cap: 'square' });
      arrow('#2a0f4a', 20, 0.8);
      arrow(i === beat ? '#ffe45c' : '#a8822e', 11, 1);
    }
  }
}

export interface BoxArt {
  root: Container;
  full: Container;
  empty: Container;
}

export function drawBox(power: Power): BoxArt {
  const root = new Container();
  const [full, empty] = [boxShell(BOX_BLUE), boxShell(EMPTY)];
  const { picture, colour, dot } = POWER_LOOKS[power];
  // A dark shadow under the picture, so it stands out from the blue.
  tracePixels(full, picture, 4, 7, dot).fill(BOX_BLUE.edge);
  tracePixels(full, picture, 0, 3, dot).fill(colour);
  const [halfWidth, halfHeight] = [BOX.halfWidth * CM, BOX.halfHeight * CM];
  empty.rect(-halfWidth * 0.5, -halfHeight * 0.4, halfWidth, halfHeight * 0.9).fill(EMPTY.hole);
  root.addChild(full, empty);
  root.scale.set(1 / CM);
  return { root, full, empty };
}

function boxShell({ edge, face, light }: { edge: string; face: string; light: string }): Graphics {
  const [halfWidth, halfHeight] = [BOX.halfWidth * CM, BOX.halfHeight * CM];
  const border = 8;
  const g = new Graphics();
  g.rect(-halfWidth, -halfHeight, halfWidth * 2, halfHeight * 2).fill(edge);
  g.rect(-halfWidth + border, -halfHeight + border, (halfWidth - border) * 2, (halfHeight - border) * 2).fill(face);
  g.rect(-halfWidth + border, -halfHeight + border, (halfWidth - border) * 2, 9).fill(light);
  return g;
}
