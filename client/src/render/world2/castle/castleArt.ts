/**
 * Castle Siege's woodwork and stonework, from the design's LevelCastle
 * artboard: gatehouses, catapults, torches and lamp posts. Drawn once here;
 * `castleSiege.ts` moves what moves.
 *
 * Artboard px (67 to the metre), y down, each about the point it's placed by.
 */
import { Graphics } from 'pixi.js';
import { GATEHOUSE } from '../../../../../shared/sim/twists/castle/gatehouses.ts';
import { hash } from '../../living/noise.ts';
import { PX_PER_M as PX, downwards } from '../../space.ts';

const STONE = { light: '#a5abc2', wall: '#8d93ab', dark: '#565c78', night: '#1b1d33', edge: '#3a4060' } as const;
const STONE_WALL = downwards('#565c78', '#767c96', '#9aa0b8');
const WOOD = { light: '#b9783f', plank: '#8a5630', dark: '#5c3520' } as const;
const IRON = '#4c556a';
const WINDOW = '#ffc35a';

/** The battlements stick out from the tower at this height, metres, where you can see them from the road. */
const BATTLEMENTS = { at: 5.3, tall: 0.75, out: 0.28 } as const;
const MERLONS = 4;

/** A gatehouse over the road, from its left end: a dark gateway, and a tower above it. */
export function gatehouseArt(widthM: number): Graphics {
  const g = new Graphics();
  const wide = widthM * PX;
  const gate = GATEHOUSE.gate * PX;
  const top = GATEHOUSE.solid * PX;
  g.rect(0, -gate, wide, gate).fill(STONE.night);
  drawBricks(g, 0, -gate, wide, gate, 0.06);
  g.rect(0, -top, wide, top - gate).fill(STONE_WALL);
  drawBricks(g, 0, -top, wide, top - gate, 0.14);
  for (const up of [7.3, 10.2, 13.1]) drawWindow(g, wide / 2, -up * PX);
  drawGateTop(g, wide, -gate);
  drawBattlements(g, wide);
  return g;
}

/** Here and there a stone is a little lighter or darker than the rest. */
function drawBricks(g: Graphics, x: number, y: number, wide: number, tall: number, alpha: number): void {
  const [w, h] = [44, 25];
  for (let row = 0; row * h < tall; row++) {
    for (let col = 0; col * w < wide; col++) {
      const chance = hash(row * 31 + col * 7);
      if (chance > 0.45) continue;
      const left = x + col * w + (row % 2) * 16;
      g.rect(left + 2, y + row * h + 2, Math.min(w - 5, x + wide - left - 2), h - 5).fill({ color: chance < 0.22 ? 0xffffff : 0x00001e, alpha });
    }
  }
}

function drawWindow(g: Graphics, x: number, y: number): void {
  g.roundRect(x - 15, y - 34, 30, 68, 15).fill(STONE.night);
  g.roundRect(x - 8, y - 24, 16, 52, 8).fill({ color: WINDOW, alpha: 0.9 });
}

/** The edge a helicopter has to keep under: a pale beam of stone, with the points of the iron gate showing. */
function drawGateTop(g: Graphics, wide: number, y: number): void {
  for (let x = 14; x < wide; x += 29) g.poly([x - 6, y, x + 6, y, x, y + 20]).fill(IRON);
  g.roundRect(-10, y - 26, wide + 20, 28, 6).fill(STONE.light).stroke({ color: STONE.edge, width: 4 });
}

function drawBattlements(g: Graphics, wide: number): void {
  const { at, tall, out } = BATTLEMENTS;
  const [left, across, foot, height] = [-out * PX, wide + 2 * out * PX, -at * PX, tall * PX];
  g.rect(left, foot - height, across, height).fill(STONE.wall);
  drawBricks(g, left, foot - height, across, height, 0.12);
  const merlon = across / (MERLONS * 2 - 1);
  for (let i = 0; i < MERLONS; i++) g.rect(left + i * 2 * merlon, foot - height - 34, merlon, 36).fill(STONE.light);
  g.rect(left, foot - 8, across, 8).fill({ color: 0x00001e, alpha: 0.3 });
}

/** The catapult's pivot is this far behind and below the cup when that lets go, metres. Its arm is as long as that makes it. */
export const CATAPULT_ARM = { back: 1.3, under: 0.65 } as const;
const ARM_PX = Math.hypot(CATAPULT_ARM.back, CATAPULT_ARM.under) * PX;

/** What the arm turns on, about its pivot, which is `up` px over the road. */
export function catapultFrameArt(up: number): Graphics {
  const g = new Graphics();
  g.moveTo(-58, up - 6).lineTo(0, 0).lineTo(58, up - 6).stroke({ color: WOOD.dark, width: 15, cap: 'round', join: 'round' });
  g.moveTo(-34, up * 0.55).lineTo(34, up * 0.55).stroke({ color: WOOD.plank, width: 10, cap: 'round' });
  g.roundRect(-84, up - 14, 168, 16, 6).fill(WOOD.plank);
  g.roundRect(-84, up - 14, 168, 6, 3).fill(WOOD.light);
  return g;
}

/** The arm, pointing right from its pivot, with the cup at its end. */
export function catapultArmArt(): Graphics {
  const g = new Graphics();
  g.roundRect(-46, -9, ARM_PX + 40, 18, 8).fill(WOOD.plank);
  g.roundRect(-46, -9, ARM_PX + 40, 7, 4).fill(WOOD.light);
  g.roundRect(-62, -20, 32, 40, 6).fill(IRON);
  g.circle(0, 0, 15).fill('#aeb8ca').stroke({ color: IRON, width: 4 });
  g.moveTo(ARM_PX + 30, 0).arc(ARM_PX, 0, 30, 0, Math.PI).fill(WOOD.dark);
  return g;
}

/** A torch's stick, standing on the road. Its flame burns at the top of it. */
export const TORCH_TALL = 92;
export function torchArt(): Graphics {
  const g = new Graphics();
  g.roundRect(-6, -TORCH_TALL, 12, TORCH_TALL, 4).fill(WOOD.plank);
  g.roundRect(-11, -TORCH_TALL - 6, 22, 14, 4).fill(IRON);
  return g;
}

/** A bridge's lamp post. The lamp itself is this high, and this big, px. */
export const LAMP = { up: 232, r: 34 } as const;
export function lampPostArt(): Graphics {
  const g = new Graphics();
  g.roundRect(-8, -LAMP.up, 16, LAMP.up, 4).fill(WOOD.dark);
  g.roundRect(-8, -LAMP.up, 6, LAMP.up, 3).fill(WOOD.plank);
  g.roundRect(-26, -14, 52, 16, 5).fill(STONE.dark);
  g.circle(0, -LAMP.up, LAMP.r + 14).fill('#141a33').stroke({ color: '#d5d9e6', width: 4 });
  return g;
}

const DECK = { every: 62, plank: '#8a5630', light: '#c08a55', line: '#5c3520' } as const;

/** A drawbridge lying to the right of its hinge, its top along y = 0. */
export function bridgeArt(long: number, thick: number): Graphics {
  const g = new Graphics();
  g.roundRect(0, 0, long, thick, 4).fill(DECK.plank);
  g.rect(0, 0, long, 7).fill(DECK.light);
  for (let x = DECK.every / 2; x < long; x += DECK.every) g.rect(x - 1.5, 7, 3, thick - 7).fill(DECK.line);
  for (let x = DECK.every; x < long - 10; x += DECK.every * 1.5) g.roundRect(x - 6, -2, 12, thick + 4, 3).fill(IRON);
  g.circle(4, thick / 2, 12).fill(IRON);
  return g;
}
