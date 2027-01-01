/**
 * Spooky Manor's furniture: wallpaper, windows, portraits, shelves, barrels,
 * graves, lamps and the front of the house. Each is drawn once, in
 * centimetres, x right and y down, standing at (0, 0) or hanging from there.
 */
import { Graphics, type Texture } from 'pixi.js';
import type { LevelLamp, LevelRoom } from '../../../../shared/level/sections/manor.ts';
import { fade, line, paint, poly } from '../living/paint.ts';

const WOOD = 0x6b4534;
const WOOD_DARK = 0x3d2630;
const WOOD_LIGHT = 0x9a6a4a;
const IRON = 0x2a2440;
const GOLD = 0xd9a441;
const STONE = 0x7d78a0;
const STONE_DARK = 0x57527a;
const INK = 0x120d24;

/** Wallpaper, planks or bricks: one square piece of each, this wide, metres. It joins up with itself. */
export const WALL_PIECE_M = 4;
const PIECE_PX = 256;

export function wallTexture(kind: LevelRoom['kind']): Texture {
  return paint(PIECE_PX, PIECE_PX, (g) => {
    if (kind === 'cellar') paintBricks(g);
    else if (kind === 'attic') paintPlanks(g);
    else paintWallpaper(g);
  }, { repeat: true, scale: 1 });
}

function paintWallpaper(g: CanvasRenderingContext2D): void {
  g.fillStyle = '#4c3a6e';
  g.fillRect(0, 0, PIECE_PX, PIECE_PX);
  for (let x = 0; x < PIECE_PX; x += 64) {
    g.fillStyle = '#57437c';
    g.fillRect(x, 0, 32, PIECE_PX);
    for (let y = 16; y < PIECE_PX; y += 64) {
      const [cx, cy] = [x + 16, y + (x / 64) % 2 * 32];
      poly(g, [[cx, cy - 13], [cx + 8, cy], [cx, cy + 13], [cx - 8, cy]], '#7a62a4');
      poly(g, [[cx, cy - 6], [cx + 4, cy], [cx, cy + 6], [cx - 4, cy]], '#4c3a6e');
    }
  }
}

function paintPlanks(g: CanvasRenderingContext2D): void {
  for (let x = 0; x < PIECE_PX; x += 32) {
    g.fillStyle = (x / 32) % 2 ? '#553a48' : '#4d3443';
    g.fillRect(x, 0, 32, PIECE_PX);
    line(g, [[x, 0], [x, PIECE_PX]], '#33222f', 3);
    const knot = (x * 5) % 190 + 30;
    line(g, [[x + 12, knot], [x + 14, knot + 26]], '#3f2938', 3);
  }
}

function paintBricks(g: CanvasRenderingContext2D): void {
  g.fillStyle = '#2b2742';
  g.fillRect(0, 0, PIECE_PX, PIECE_PX);
  for (let row = 0; row < 8; row++) {
    for (let i = -1; i < 4; i++) {
      const x = i * 64 + (row % 2) * 32;
      g.fillStyle = ['#464068', '#4d4672', '#3f395f'][(row * 3 + i + 3) % 3]!;
      g.fillRect(x + 2, row * 32 + 2, 60, 28);
      // The piece has to join up with itself: what hangs off one side comes in at the other.
      if (x < 0) g.fillRect(x + PIECE_PX + 2, row * 32 + 2, 60, 28);
    }
  }
}

/** Shadow under a ceiling, or up the foot of a wall. */
export function shadeTexture(): Texture {
  return paint(2, 64, (g) => {
    g.fillStyle = fade(g, 0, 64, 'rgba(12,8,36,1)', 'rgba(12,8,36,0)');
    g.fillRect(0, 0, 2, 64);
  }, { scale: 1 });
}

/** What hangs on a wall or stands against it. `lit` is where its moonlight comes in, metres above the floor. */
export type Furniture = 'window' | 'portrait' | 'shelf' | 'roundWindow' | 'beam' | 'boxes' | 'barrels' | 'arch';
export const MOONLIT: Partial<Record<Furniture, number>> = { window: 3.6, roundWindow: 3.7 };
/** The eyes in a portrait, metres above the floor. */
export const PORTRAIT_EYES_M = 3.45;

const DRAWINGS: Record<Furniture, (g: Graphics) => void> = {
  window(g) {
    const trace = (out: number) => g.moveTo(-90 - out, -210 + out).lineTo(-90 - out, -430).arc(0, -430, 90 + out, Math.PI, 0).lineTo(90 + out, -210 + out).closePath();
    trace(16).fill(WOOD_DARK);
    trace(0).fill(0x2a2f6a);
    g.circle(34, -440, 30).fill(0xf2ffd8);
    for (const [x, y] of [[-50, -470], [-30, -400], [55, -360], [-62, -330]] as const) g.circle(x, y, 3).fill(0xffffff);
    g.moveTo(0, -520).lineTo(0, -210).moveTo(-90, -320).lineTo(90, -320).moveTo(-90, -430).lineTo(90, -430).stroke({ color: WOOD_DARK, width: 9 });
    g.rect(-122, -206, 244, 14).fill(WOOD);
    for (const s of [-1, 1]) g.moveTo(s * 150, -560).quadraticCurveTo(s * 100, -420, s * 138, -190).lineTo(s * 168, -190).lineTo(s * 168, -560).closePath().fill(0x7c2f52);
    g.roundRect(-180, -570, 360, 18, 9).fill(GOLD);
  },
  portrait(g) {
    g.roundRect(-82, -460, 164, 210, 10).fill(GOLD).roundRect(-66, -444, 132, 178, 6).fill(0x2c3b46);
    g.moveTo(-56, -266).quadraticCurveTo(-50, -318, 0, -318).quadraticCurveTo(50, -318, 56, -266).closePath().fill(0x6a4a9c);
    g.circle(0, -350, 36).fill(0xb7c9a0);
    g.moveTo(-40, -366).quadraticCurveTo(0, -430, 40, -366).quadraticCurveTo(0, -388, -40, -366).fill(INK);
    g.circle(-13, -345, 9).circle(13, -345, 9).fill(0xffffff);
    g.moveTo(-14, -326).quadraticCurveTo(0, -316, 14, -326).stroke({ color: INK, width: 4, cap: 'round' });

  },
  shelf(g) {
    g.rect(-120, -400, 240, 400).fill(WOOD_DARK).rect(-108, -388, 216, 388).fill(0x24172a);
    const colours = [0x8c3a4a, 0x3f6b6a, 0xa07a36, 0x54488c, 0x6a7a3a];
    for (let row = 0; row < 4; row++) {
      const foot = -10 - row * 96;
      g.rect(-112, foot, 224, 10).fill(WOOD);
      for (let i = 0, x = -102; x < 90; i++) {
        const wide = 14 + ((i * 7 + row * 5) % 4) * 4;
        const tall = 50 + ((i * 5 + row * 3) % 4) * 8;
        if ((i + row) % 6 !== 5) g.rect(x, foot - tall, wide - 2, tall).fill(colours[(i + row * 2) % colours.length]!);
        x += wide;
      }
    }
  },
  roundWindow(g) {
    g.circle(0, -370, 98).fill(WOOD_DARK).circle(0, -370, 82).fill(0x2a2f6a).circle(-26, -392, 28).fill(0xf2ffd8);
    g.moveTo(-82, -370).lineTo(82, -370).moveTo(0, -452).lineTo(0, -288).stroke({ color: WOOD_DARK, width: 9 });
  },
  beam(g) {
    g.rect(-20, -900, 40, 900).fill(WOOD_DARK).rect(-14, -900, 8, 900).fill(WOOD);
    for (const s of [-1, 1]) g.moveTo(s * 14, -560).lineTo(s * 190, -760).stroke({ color: WOOD_DARK, width: 28 });
    // A cobweb in the corner.
    for (const r of [60, 100, 140]) g.moveTo(20 + r, -742 + r * 0.2).quadraticCurveTo(20 + r * 0.5, -742 + r * 0.55, 22, -742 + r);
    g.moveTo(20, -742).lineTo(165, -712).moveTo(20, -742).lineTo(120, -630).moveTo(20, -742).lineTo(22, -596);
    g.stroke({ color: 0xd8d4f0, width: 3, alpha: 0.5 });
  },
  boxes(g) {
    crate(g, -130, 0, 120);
    crate(g, 0, 0, 100);
    crate(g, -80, -120, 84);
    g.ellipse(62, -124, 34, 26).fill(0x8c6f9e).rect(56, -104, 12, 8).fill(GOLD);
  },
  barrels(g) {
    barrel(g, -100, 0);
    barrel(g, 6, 0);
    barrel(g, -46, -128);
  },
  arch(g) {
    g.moveTo(-130, 0).lineTo(-130, -250).arc(0, -250, 130, Math.PI, 0).lineTo(130, 0).fill(0x6a6390);
    g.moveTo(-100, 0).lineTo(-100, -250).arc(0, -250, 100, Math.PI, 0).lineTo(100, 0).fill(INK);
    for (const x of [-60, -20, 20, 60]) g.moveTo(x, 0).lineTo(x, -250 - Math.sqrt(100 * 100 - x * x)).stroke({ color: 0x4a4470, width: 9 });
  },
};

function crate(g: Graphics, x: number, foot: number, size: number): void {
  g.rect(x, foot - size, size, size).fill(WOOD).rect(x + 8, foot - size + 8, size - 16, size - 16).stroke({ color: WOOD_LIGHT, width: 6 });
  g.moveTo(x + 10, foot - 10).lineTo(x + size - 10, foot - size + 10).stroke({ color: WOOD_LIGHT, width: 7 });
}

function barrel(g: Graphics, x: number, foot: number): void {
  g.ellipse(x + 50, foot - 62, 54, 62).fill(WOOD).rect(x + 6, foot - 124, 88, 8).fill(WOOD_LIGHT);
  for (const y of [-96, -62, -28]) g.moveTo(x + 2, foot + y).lineTo(x + 98, foot + y).stroke({ color: IRON, width: 9 });
  g.circle(x + 50, foot - 46, 7).fill(WOOD_DARK);
}

export function furniture(kind: Furniture): Graphics {
  const g = new Graphics();
  DRAWINGS[kind](g);
  return g;
}

/** A headstone, leaning a little. Some are crosses. */
export function grave(i: number): Graphics {
  const g = new Graphics();
  if (i % 3 === 2) g.rect(-12, -130, 24, 136).fill(STONE).rect(-42, -104, 84, 24).fill(STONE).rect(4, -130, 8, 136).fill({ color: STONE_DARK, alpha: 0.7 });
  else {
    const stone = (x: number, w: number) => g.moveTo(x, 6).lineTo(x, -70).arc(x + w / 2, -70, w / 2, Math.PI, 0).lineTo(x + w, 6).closePath();
    stone(-42, 84).fill(STONE_DARK);
    stone(-42, 72).fill(STONE);
    g.moveTo(-22, -66).lineTo(10, -66).moveTo(-6, -84).lineTo(-6, -44).stroke({ color: STONE_DARK, width: 6, cap: 'round' });
  }
  g.ellipse(0, 4, 56, 9).fill(0x3c6446);
  g.rotation = ((i * 5) % 7 - 3) * 0.02;
  return g;
}

/** Where each kind of lamp's flames are, centimetres up from its foot, and along. */
export const FLAMES: Record<LevelLamp['kind'], readonly (readonly [number, number])[]> = {
  pumpkin: [[0, -34]],
  lantern: [[34, -206]],
  candles: [[-30, -176], [0, -198], [30, -176]],
};

export function lampBody(kind: LevelLamp['kind']): Graphics {
  const g = new Graphics();
  if (kind === 'pumpkin') {
    g.ellipse(-24, -32, 26, 32).ellipse(24, -32, 26, 32).fill(0xc95f1e).ellipse(0, -33, 28, 35).fill(0xf08a32);
    g.roundRect(-5, -80, 11, 18, 4).fill(0x5d8a52);
    // Its face is cut right through, so the light shows.
    g.poly([-26, -38, -8, -38, -17, -53]).poly([8, -38, 26, -38, 17, -53]).fill(0xffe98a);
    g.moveTo(-28, -26).quadraticCurveTo(0, 4, 28, -26).quadraticCurveTo(0, -12, -28, -26).fill(0xffe98a);
  } else if (kind === 'lantern') {
    g.rect(-5, -260, 10, 262).fill(IRON).moveTo(0, -252).quadraticCurveTo(34, -270, 34, -240).stroke({ color: IRON, width: 7 });
    g.poly([14, -232, 54, -232, 48, -184, 20, -184]).fill({ color: 0x8fa0c8, alpha: 0.5 }).stroke({ color: IRON, width: 5 });
    g.poly([8, -232, 34, -250, 60, -232]).fill(IRON);
    g.ellipse(0, 0, 18, 6).fill(IRON);
  } else {
    g.rect(-4, -160, 8, 160).fill(GOLD).ellipse(0, -2, 24, 7).fill(GOLD);
    g.moveTo(-30, -150).quadraticCurveTo(0, -110, 30, -150).stroke({ color: GOLD, width: 7 });
    for (const [x, y] of FLAMES.candles) g.roundRect(x - 5, y + 4, 10, 30, 3).fill(0xf4ead0);
  }
  return g;
}

/** One loose board: paler than the floor round it, with nails, and uneven ends. */
export function boardDrawing(widthCm: number): Graphics {
  const g = new Graphics();
  g.roundRect(3, 0, widthCm - 6, 25, 4).fill(0xa8744a).rect(6, 2, widthCm - 12, 6).fill(0xe0ae74);
  for (let x = 40; x < widthCm - 20; x += 70) g.moveTo(x, 14).lineTo(x + 34, 15).stroke({ color: 0x7a4f3a, width: 3 });
  for (const x of [14, widthCm - 14]) g.circle(x, 13, 3.5).fill(0x3d2630);
  return g;
}

/** An end wall of the house, `tallCm` high, with its eaves `side` of it: -1 to the left. */
export function houseEnd(tallCm: number, side: 1 | -1): Graphics {
  const g = new Graphics();
  const x = side < 0 ? 0 : -70;
  g.rect(x, -tallCm, 70, tallCm - 330).fill(STONE_DARK);
  for (let y = -tallCm + 30, i = 0; y < -350; y += 46, i++) g.rect(x + (i % 2 ? 6 : 24), y, 40, 34).fill({ color: STONE, alpha: 0.55 });
  // The door's arch, with nothing under it: that's the way through.
  g.roundRect(x - 14, -352, 98, 30, 8).fill(GOLD);
  g.poly([side * 150, -tallCm + 30, side * -40, -tallCm - 130, side * -240, -tallCm - 130, side * -240, -tallCm + 30]).fill(0x40346f);
  return g;
}

/** A chandelier: a wheel of candles, hanging from (0, 0). Its middle is `radiusCm` down. */
export function chandelierDrawing(radiusCm: number): Graphics {
  const g = new Graphics();
  const r = radiusCm;
  g.moveTo(0, -r).lineTo(-r * 0.95, r * 0.15).moveTo(0, -r).lineTo(r * 0.95, r * 0.15).moveTo(0, -r).lineTo(0, r * 0.3).stroke({ color: 0xa8792c, width: 7 });
  g.ellipse(0, r * 0.3, r, r * 0.3).fill(0x8a6020).ellipse(0, r * 0.2, r, r * 0.28).fill(GOLD).ellipse(0, r * 0.18, r * 0.72, r * 0.16).fill(0x6f4a18);
  g.circle(0, r * 0.66, r * 0.2).fill(GOLD);
  for (const x of CHANDELIER_CANDLES) g.roundRect(x * r - 6, -r * 0.24, 12, r * 0.42, 3).fill(0xf4ead0);
  return g;
}
/** Where its candles are, from its middle, in radiuses. */
export const CHANDELIER_CANDLES = [-0.82, -0.42, 0, 0.42, 0.82] as const;

