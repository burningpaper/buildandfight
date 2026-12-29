/**
 * The giant toys of Giant's Playroom, from the design's LevelPlayroom
 * artboard: pencils to climb, books to drop off, alphabet blocks, and a beach
 * ball bouncing by itself.
 *
 * Wheels touch the pencils, books and blocks, so their edges are exactly the
 * level's own. They're all drawn just behind the ground, whose front edge then
 * runs across their feet and hides the end of a pencil that leans into it.
 *
 * World layer coordinates: metres, y down. Drawn in artboard px (67 to the
 * metre), each toy round its own corner, so round things stay round and a
 * tablet's chip never has to count far.
 */
import { Container, FillGradient, Graphics, Sprite, type Texture } from 'pixi.js';
import type { LevelData, LevelToy } from '../../../shared/level/types.ts';
import { PX_PER_M as PX } from './ground/textures.ts';
import { paint, type Ctx } from './living/paint.ts';

type Pencil = Extract<LevelToy, { kind: 'pencil' }>;
type Book = Extract<LevelToy, { kind: 'book' }>;
type Block = Extract<LevelToy, { kind: 'block' }>;

export interface View {
  left: number;
  width: number;
}

const RED = '#e23645';
const BLUE = '#3d8bff';
const GREEN = '#22b389';
const PURPLE = '#7a5af0';
const PINK = '#d1459a';
/** The covers, in the order the books come: a book never matches the one it lies on. */
export const BOOK_COLOURS = [BLUE, RED, GREEN, PURPLE, PINK] as const;
const BLOCK_COLOURS: Readonly<Record<string, string>> = { A: RED, B: BLUE, C: GREEN };
const OTHER_BLOCK_COLOURS = [PURPLE, RED, BLUE, PINK, GREEN] as const;

const LETTER_FONT = '"Lilita One"';
/** Blocks are painted this big, artboard px, at this many texture px to each. */
const BLOCK_PX = 100;
const BLOCK_SHARPNESS = 3;
/** C wobbles, as in the design, but too little for a wheel on it to notice. */
const WOBBLY_LETTER = 'C';
const WOBBLE = 0.022;

/** A design pencil is 34 px thick. A long one here is thicker, or it would look like a straw. */
const PENCIL = { thick: 34, rubber: 46, ferrule: 20, point: 74, lead: 26 } as const;
const PENCIL_THICKNESS_M = { least: 0.5, most: 0.75, perMetre: 0.06 } as const;

const BALL = { radius: 46, bounce: 54, bounceSeconds: 0.8, turnSeconds: 2.4 } as const;

const fall = (...stops: [number, string][]) =>
  new FillGradient({ start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, colorStops: stops.map(([offset, color]) => ({ offset, color })) });
/** The design's light from above, laid over everything solid. */
const SHADE_STOPS: [number, string][] = [[0, 'rgba(255,255,255,0.42)'], [0.35, 'rgba(255,255,255,0.05)'], [0.6, 'rgba(0,0,0,0.06)'], [1, 'rgba(0,0,0,0.48)']];
export const SHADE = fall(...SHADE_STOPS);
export const STEEL = fall([0, '#f4f7fc'], [0.4, '#aeb8ca'], [0.55, '#7d879c'], [1, '#4c556a']);

/** Has the lettering ready, or the first block painted would get a plain one. */
export async function loadBlockLetters(): Promise<void> {
  try {
    await document.fonts.load(`${BLOCK_PX}px ${LETTER_FONT}`);
  } catch (error) {
    console.warn('the lettering for the alphabet blocks did not load; they get plain letters', error);
  }
}

export const blockColour = (letter: string): string => BLOCK_COLOURS[letter] ?? OTHER_BLOCK_COLOURS[letter.charCodeAt(0) % OTHER_BLOCK_COLOURS.length]!;

interface Placed {
  root: Container;
  /** Where it starts and ends, metres. */
  from: number;
  to: number;
}

export class PlayroomToys {
  readonly root = new Container();
  /** Books, blocks and balls. */
  private readonly standing = new Container();
  /** Pencils lean on the books, so they go in front of them. */
  private readonly leaning = new Container();
  private readonly placed: Placed[] = [];
  private readonly wobbling: Container[] = [];
  private readonly balls: { ball: Container; spin: Container; shadow: Graphics; at: number }[] = [];
  private readonly blockArt = new Map<string, Texture>();
  private clock = 0;

  constructor(
    level: LevelData,
    private readonly calm: boolean,
  ) {
    this.root.addChild(this.standing, this.leaning);
    let books = 0;
    for (const toy of level.toys ?? []) {
      if (toy.kind === 'pencil') this.addPencil(toy);
      else if (toy.kind === 'book') this.addBook(toy, BOOK_COLOURS[books++ % BOOK_COLOURS.length]!);
      else this.addBlock(toy);
    }
    for (const { kind, x, y, scale } of level.scenery ?? []) if (kind === 'beachBall') this.addBall(x, y, scale);
  }

  update(dt: number, view: View): void {
    if (!this.calm) this.clock += dt;
    for (const { root, from, to } of this.placed) root.visible = to > view.left - 1 && from < view.left + view.width + 1;
    this.wobbling.forEach((block, i) => (block.rotation = this.calm ? 0 : Math.sin(this.clock * 1.96 + i) * WOBBLE));
    for (const { ball, spin, shadow, at } of this.balls) {
      const u = (this.clock / BALL.bounceSeconds + at) % 2;
      const up = this.calm ? 0 : 1 - (1 - (u < 1 ? u : 2 - u)) ** 2;
      ball.y = -BALL.radius - up * BALL.bounce;
      spin.rotation = (this.clock / BALL.turnSeconds) * Math.PI * 2;
      shadow.scale.set(1 - up * 0.3);
      shadow.alpha = 1 - up * 0.5;
    }
  }

  destroy(): void {
    this.root.destroy({ children: true });
    for (const texture of this.blockArt.values()) texture.destroy(true);
  }

  private place(layer: Container, root: Container, x: number, y: number, scale: number, from: number, to: number): void {
    root.position.set(x, -y);
    root.scale.set(scale / PX);
    layer.addChild(root);
    this.placed.push({ root, from, to });
  }

  private addPencil({ from, to }: Pencil): void {
    const [a, b] = from[0] <= to[0] ? [from, to] : [to, from];
    const metres = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const thick = Math.min(PENCIL_THICKNESS_M.most, Math.max(PENCIL_THICKNESS_M.least, metres * PENCIL_THICKNESS_M.perMetre));
    // Going up from the floor it stands on its point. From a stack of books it lies there square-ended, as in the design.
    const root = drawPencil(metres * PX, (thick * PX) / PENCIL.thick, b[1] > a[1]);
    this.place(this.leaning, root, a[0], a[1], 1, a[0], b[0]);
    root.rotation = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  private addBook({ left, right, bottom, top }: Book, colour: string): void {
    this.place(this.standing, drawBook((right - left) * PX, (top - bottom) * PX, colour), left, top, 1, left, right);
  }

  private addBlock({ left, bottom, size, letter }: Block): void {
    let texture = this.blockArt.get(letter);
    if (!texture) {
      texture = paint(BLOCK_PX, BLOCK_PX, (g) => paintBlock(g, letter), { scale: BLOCK_SHARPNESS });
      this.blockArt.set(letter, texture);
    }
    const block = new Sprite(texture);
    // By the middle of its foot, which is what it rocks on.
    block.anchor.set(0.5, 1);
    const root = new Container();
    root.addChild(block);
    this.place(this.standing, root, left + size / 2, bottom, 1, left, left + size);
    block.setSize(size * PX);
    if (letter === WOBBLY_LETTER) this.wobbling.push(root);
  }

  private addBall(x: number, y: number, scale: number): void {
    const root = new Container();
    const shadow = new Graphics().ellipse(0, 0, 40, 6).fill({ color: 0x0a1030, alpha: 0.28 });
    const ball = new Container();
    const spin = drawBall();
    ball.addChild(spin, new Graphics().circle(0, 0, BALL.radius).fill(SHADE));
    root.addChild(shadow, ball);
    this.balls.push({ ball, spin, shadow, at: x % 2 });
    const reach = (BALL.radius / PX) * scale;
    this.place(this.standing, root, x, y, scale, x - reach, x + reach);
  }
}

/** Lying along the x axis with its top edge on it, starting from (0, 0). `k` is how much thicker it is than the design's. */
function drawPencil(long: number, k: number, pointed: boolean): Container {
  const root = new Container();
  const g = new Graphics();
  const [thick, rubber, ferrule] = [PENCIL.thick * k, PENCIL.rubber * k, PENCIL.ferrule * k];
  const start = pointed ? PENCIL.point * k : 0;
  const end = long - rubber;
  g.rect(start, 0, end - start, thick).fill('#ffc928');
  g.rect(start, 0, end - start, 9 * k).fill('#ffe27a');
  g.rect(start, 18 * k, end - start, 12 * k).fill('#d99a00');
  if (pointed) {
    // Sharpened: its top edge stays on the line, and the rest slants up to meet it.
    const at = (x: number) => (x / start) * thick;
    const lead = PENCIL.lead * k;
    g.poly([0, 0, start, 0, start, thick]).fill('#f6d3a0');
    g.poly([start * 0.5, at(start * 0.5), start, thick, start, 18 * k]).fill({ color: '#c98448', alpha: 0.35 });
    for (const [top, bottom] of [[0, 9], [9, 18], [18, 30], [30, 34]] as const) {
      g.moveTo(start + 1, top * k).quadraticCurveTo(start - 13 * k, ((top + bottom) / 2) * k, start + 1, bottom * k).fill(top === 0 ? '#ffe27a' : top === 18 ? '#d99a00' : '#ffc928');
    }
    g.poly([0, 0, lead, 0, lead, at(lead)]).fill('#3a4052');
  }
  g.roundRect(end - 6 * k, 0, rubber + 6 * k, thick, 6 * k).fill('#ff9bb5');
  g.roundRect(end + 4 * k, 3 * k, rubber - 10 * k, 6 * k, 3 * k).fill({ color: '#ffffff', alpha: 0.4 });
  g.rect(end - ferrule, 0, ferrule, thick).fill(STEEL);
  for (const at of [0.28, 0.6]) g.moveTo(end - ferrule * at, 4 * k).lineTo(end - ferrule * at, thick - 4 * k);
  g.stroke({ color: '#6b7690', width: 2 * k, cap: 'round' });
  root.addChild(g);
  return root;
}

/** Lying flat, its top left corner at (0, 0): cover, pages at the right, title and ribbon. */
function drawBook(long: number, tall: number, colour: string): Graphics {
  const g = new Graphics();
  // A thick book has thicker everything.
  const k = Math.max(0.7, Math.min(2.2, tall / 60));
  g.roundRect(0, 0, long, tall, 6 * k).fill(colour);
  g.roundRect(0, 0, long, tall, 6 * k).fill(SHADE);
  const pages = 12 * k;
  g.rect(long - pages, 5 * k, pages, tall - 10 * k).fill('#fff7e2');
  const lines = Math.max(2, Math.round((tall - 20 * k) / (6 * k)));
  for (let i = 0; i <= lines; i++) {
    const y = 10 * k + (i * (tall - 20 * k)) / lines;
    g.moveTo(long - pages + 1.5, y).lineTo(long - 1.5, y);
  }
  g.stroke({ color: '#cdbb95', width: 1.5 * k, cap: 'round' });
  g.roundRect(14 * k, tall * 0.3, long / 2, 6 * k, 3 * k).fill({ color: '#ffffff', alpha: 0.7 });
  g.rect(30 * k, 0, 9 * k, tall).fill({ color: '#ffd84d', alpha: 0.85 });
  return g;
}

function paintBlock(g: Ctx, letter: string): void {
  const colour = blockColour(letter);
  const square = (inset: number, radius: number, fill: string | CanvasGradient) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(inset, inset, BLOCK_PX - inset * 2, BLOCK_PX - inset * 2, radius);
    g.fill();
  };
  const light = g.createLinearGradient(0, 0, 0, BLOCK_PX);
  for (const [at, shade] of SHADE_STOPS) light.addColorStop(at, shade);
  square(0, 10, colour);
  square(0, 10, light);
  square(9, 6, '#fff2d6');
  g.fillStyle = colour;
  g.font = `62px ${LETTER_FONT}, sans-serif`;
  g.textAlign = 'center';
  g.fillText(letter, BLOCK_PX / 2, 72);
}

function drawBall(): Graphics {
  const r = BALL.radius;
  const g = new Graphics().circle(0, 0, r).fill(RED);
  g.moveTo(0, -r).quadraticCurveTo(-34, 0, 0, r).quadraticCurveTo(34, 0, 0, -r).fill('#ffffff');
  g.moveTo(-r, 0).quadraticCurveTo(0, -30, r, 0).quadraticCurveTo(0, 30, -r, 0).fill({ color: '#ffc928', alpha: 0.9 });
  return g;
}
