/**
 * Pirate Cove's ships, from the design's LevelPirate artboard: planked decks,
 * brown hulls with gun ports, and cream sails with red stripes and a skull.
 * And the pirates' own black-sailed ships, whose cannons fire at you.
 *
 * Artboard px (67 to the metre), y down, each about the point it's placed by.
 */
import { Graphics } from 'pixi.js';
import type { LevelDeck } from '../../../../../shared/level/sections/ships.ts';
import { PX_PER_M as PX, downwards } from '../../space.ts';

const DECK = { plank: '#b9783f', light: '#e8b07a', line: '#7d4a2a', thick: 24, every: 62 } as const;
const HULL = downwards('#a5714f', '#8a5230', '#5a3420', '#3a2114');
const HULL_LINE = '#4a2615';
const MAST = { dark: '#7d4a2a', light: '#b9783f' } as const;
const SAIL = downwards('#fffaf0', '#fbf1da', '#d9cdb0');
const STRIPE = '#e2453a';
const INK = '#20243a';
const BLACK_SAIL = downwards('#3a3350', '#211d31');
const BLACK_HULL = downwards('#5b3826', '#3d2419', '#23130d');
/** A hull goes this far down, and its ends slope in this far. Its bottom is always under water, however far it tips. */
const HULL_DEEP = 500;
const HULL_IN = 150;

/** How each kind is rigged: a mast every so many metres, how tall it is, and its sail's size. Metres above the deck. */
const RIG = {
  galleon: { every: 24, tall: 10.4, sail: { wide: 4.6, top: 9.4, deep: 3.3 }, skull: true },
  sloop: { every: 40, tall: 8.6, sail: { wide: 4, top: 7.8, deep: 2.9 }, skull: false },
  barge: { every: 40, tall: 6.6, sail: { wide: 3, top: 6, deep: 2 }, skull: false },
} as const;

/** A ship, about the middle of its deck. */
export function shipArt({ look, top }: LevelDeck): Graphics {
  const g = new Graphics();
  const [left, right] = [top[0]![0] * PX, top.at(-1)![0] * PX];
  const { every, tall, sail, skull } = RIG[look];
  const masts = Math.max(1, Math.round((right - left) / PX / every));
  for (let i = 0; i < masts; i++) {
    const x = left + ((right - left) * (i + 0.5)) / masts;
    drawMast(g, x, tall * PX);
    drawSail(g, x, -sail.top * PX, sail.wide * PX, sail.deep * PX, skull);
  }
  const deck = top.map(([x, y]): [number, number] => [x * PX, -y * PX]);
  drawHull(g, deck);
  if (look === 'galleon') drawGunPorts(g, left, right);
  drawDeck(g, deck);
  return g;
}

function drawMast(g: Graphics, x: number, tall: number): void {
  g.rect(x - 12, -tall, 24, tall).fill(MAST.dark);
  g.rect(x - 12, -tall, 8, tall).fill(MAST.light);
}

function drawSail(g: Graphics, x: number, y: number, wide: number, deep: number, skull: boolean): void {
  const [left, right] = [x - wide / 2, x + wide / 2];
  g.roundRect(left - 14, y - 12, wide + 28, 14, 7).fill('#8a5630');
  g.moveTo(left, y).lineTo(right, y).quadraticCurveTo(right + 22, y + deep * 0.5, right - 10, y + deep)
    .quadraticCurveTo(x, y + deep - 22, left + 6, y + deep).quadraticCurveTo(left - 18, y + deep * 0.5, left, y).fill(SAIL);
  for (const share of [0.06, 0.44, 0.82]) {
    const at = left + wide * share;
    g.poly([at, y, at + wide * 0.1, y, at + wide * 0.1 - 2, y + deep - 16, at - 2, y + deep - 14]).fill({ color: STRIPE, alpha: 0.88 });
  }
  if (skull) drawSkull(g, x, y + deep * 0.44, 32, INK);
}

function drawSkull(g: Graphics, x: number, y: number, r: number, eyes: string): void {
  g.circle(x, y, r).fill('#ffffff');
  g.roundRect(x - r * 0.62, y + r * 0.55, r * 1.24, r * 0.75, 5).fill('#ffffff');
  g.circle(x - r * 0.38, y, r * 0.25).circle(x + r * 0.38, y, r * 0.25).fill(eyes);
  for (const tooth of [-0.3, 0, 0.3]) g.moveTo(x + r * tooth, y + r * 0.8).lineTo(x + r * tooth, y + r * 1.25);
  g.stroke({ color: INK, width: 3 });
}

/** From just under the deck, wherever that slopes, down into the water. */
function drawHull(g: Graphics, deck: readonly (readonly [number, number])[]): void {
  const [[left, leftY], [right, rightY]] = [deck[0]!, deck.at(-1)!];
  g.moveTo(left + 14, leftY + 10);
  for (const [x, y] of deck.slice(1, -1)) g.lineTo(x, y + 10);
  g.lineTo(right - 14, rightY + 10).quadraticCurveTo(right - 40, HULL_DEEP * 0.6, right - HULL_IN, HULL_DEEP)
    .lineTo(left + HULL_IN, HULL_DEEP).quadraticCurveTo(left + 40, HULL_DEEP * 0.6, left + 14, leftY + 10).fill(HULL);
  for (let row = 1; row < 9; row++) {
    const y = row * 52;
    const inset = 24 + HULL_IN * (y / HULL_DEEP) ** 1.7;
    g.moveTo(left + inset, y).lineTo(right - inset, y);
  }
  g.stroke({ color: HULL_LINE, width: 4, cap: 'round' });
}

function drawGunPorts(g: Graphics, left: number, right: number): void {
  const count = Math.floor((right - left - 320) / 420) + 1;
  for (let i = 0; i < count; i++) {
    const x = (left + right) / 2 + (i - (count - 1) / 2) * 420;
    g.roundRect(x - 26, 72, 52, 42, 5).fill('#20130c');
    g.roundRect(x - 16, 82, 56, 22, 8).fill('#4a5066');
    g.roundRect(x - 16, 82, 56, 8, 4).fill('#7b839c');
  }
}

/** Planks along the top, wherever it slopes. */
function drawDeck(g: Graphics, points: [number, number][]): void {
  const under = [...points].reverse().map(([x, y]): [number, number] => [x, y + DECK.thick]);
  g.poly([...points, ...under].flat()).fill(DECK.plank);
  trace(g, points.map(([x, y]) => [x, y + 3]));
  g.stroke({ color: DECK.light, width: 6, join: 'round' });
  const [left, right] = [points[0]![0], points.at(-1)![0]];
  for (let x = left + DECK.every; x < right - 10; x += DECK.every) {
    const y = heightOn(points, x);
    g.moveTo(x, y + 4).lineTo(x, y + DECK.thick);
  }
  g.stroke({ color: DECK.line, width: 3 });
}

function trace(g: Graphics, points: readonly (readonly [number, number])[]): void {
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
}

function heightOn(points: readonly (readonly [number, number])[], x: number): number {
  const i = Math.max(1, points.findIndex(([px]) => px >= x));
  const [[ax, ay], [bx, by]] = [points[i - 1]!, points[i]!];
  return ay + ((x - ax) / (bx - ax)) * (by - ay);
}

/** The pirates' ship, about the mouth of its cannon, which points left. */
export function pirateArt(): Graphics {
  const g = new Graphics();
  for (const [x, tall, wide] of [[190, 430, 190], [430, 520, 240], [650, 400, 180]] as const) {
    g.rect(x - 9, -tall, 18, tall).fill('#4a2c1c');
    for (const row of [0, 1]) drawBlackSail(g, x, -tall + 20 + row * 158, wide * (0.85 + row * 0.2));
  }
  drawSkull(g, 430, -270, 30, '#ff3b4b');
  g.poly([-20, -60, 60, -30, 720, -30, 800, -90, 770, 120, 690, 860, 130, 860, 30, 110]).fill(BLACK_HULL);
  for (let row = 0; row < 13; row++) g.moveTo(44 + row * 8, 52 + row * 60).lineTo(765 - row * 7, 52 + row * 60);
  g.stroke({ color: '#160b06', width: 4, alpha: 0.7 });
  g.moveTo(-20, -60).lineTo(60, -30).lineTo(720, -30).lineTo(800, -90).stroke({ color: '#d9a24a', width: 8, join: 'round' });
  g.roundRect(74, -18, 52, 42, 5).fill('#120a06');
  g.roundRect(0, -14, 110, 32, 10).fill('#3a4058');
  g.roundRect(0, -14, 110, 11, 5).fill('#727b96');
  g.roundRect(-4, -18, 18, 40, 6).fill('#20243a');
  return g;
}

function drawBlackSail(g: Graphics, x: number, y: number, wide: number): void {
  const [left, right] = [x - wide / 2, x + wide / 2];
  g.moveTo(left, y).lineTo(right, y).quadraticCurveTo(right + 24, y + 70, right, y + 140)
    .lineTo(left, y + 140).quadraticCurveTo(left + 24, y + 70, left, y).fill(BLACK_SAIL);
}

/** A palm tree, about its foot. */
export function palmArt(): Graphics {
  const g = new Graphics();
  for (let i = 0; i < 12; i++) {
    const u = i / 12;
    g.ellipse(44 * u * u, -205 * u, 15 - u * 4, 11).fill(i % 2 ? '#9a6b3f' : '#b98550');
  }
  const [x, y] = [44, -205];
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI + (i * Math.PI) / 7;
    const green = i % 2 ? '#2f9a4c' : '#4fbf5a';
    const [bendX, bendY, tipX, tipY] = [Math.cos(a) * 75, Math.sin(a) * 88 - 28, Math.cos(a) * 126, Math.sin(a) * 44 + 42];
    for (let j = 1; j < 11; j++) {
      const u = j / 10;
      const px = x + 2 * u * (1 - u) * bendX + u * u * tipX;
      const py = y + 2 * u * (1 - u) * bendY + u * u * tipY;
      g.moveTo(px, py).lineTo(px + Math.cos(a) * 9, py + 30 - u * 8);
    }
    g.stroke({ color: green, width: 9, cap: 'round' });
  }
  g.circle(x - 8, y + 11, 11).fill('#6b4528');
  g.circle(x + 11, y + 13, 11).fill('#7d5230');
  return g;
}

/** A barrel lying on its side, seen from the end that rolls. */
export function barrelArt(radius: number): Graphics {
  const r = radius * PX;
  const g = new Graphics();
  g.circle(0, 0, r).fill('#8a5630').stroke({ color: '#aab2c8', width: 6, alignment: 1 });
  g.circle(0, 0, r - 8).fill('#a86a3c');
  for (const at of [-0.5, 0, 0.5]) g.moveTo(at * r, -r * 0.75).lineTo(at * r, r * 0.75);
  g.stroke({ color: '#5e3820', width: 3 });
  g.circle(r * 0.25, -r * 0.3, 5).fill('#3a2114');
  return g;
}
