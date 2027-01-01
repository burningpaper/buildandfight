/**
 * Lost Temple's stonework, from the design's LevelTemple artboard: the giant
 * boulder with its carved face, the walls of the passages, the gates, the
 * doorways, the braziers and the golden idol. Everything here is drawn once;
 * `lostTemple.ts` moves it about.
 *
 * Centimetres, y down, each round its own origin.
 */
import { Container, Graphics } from 'pixi.js';
import { BOULDER } from '../../../../shared/sim/twists/boulder.ts';
import { hash } from '../living/noise.ts';
import { CM, downwards } from '../space.ts';

const ROCK = '#aea783';
const ROCK_CRACK = '#5f5b45';
const ROCK_SPOT = '#c9c39c';
const ROCK_RIM = '#2b2a1f';
const CARVED = '#3b3a2b';
const WALL = '#484c3c';
/** Here and there a stone is a little lighter or darker. */
const WALL_STONES = ['rgba(255,255,220,.07)', 'rgba(0,10,0,.16)'] as const;
const PILLAR = '#3a3e31';
const SIGN = 'rgba(255,214,110,.5)';
const WALL_LINE = 'rgba(20,24,14,.4)';
const WALL_LIGHT = 'rgba(255,255,220,.07)';
const STONE = downwards('#b7b28a', '#7d785a');
const STONE_EDGE = '#3f3d2e';
const MOSS = '#6fa544';
const GOLD = '#ffc928';
const GOLD_FACE = '#5f4a10';
const TEETH = '#d8d3ab';

/** The artboard's boulder is 92 px across its radius. */
const K = (BOULDER.radius * CM) / 92;
const BRICK = { wide: 1.3 * CM, tall: 0.7 * CM } as const;

/** The boulder, and the part of it that turns. The light and the shade on it stay where they are. */
export function boulderArt(): { root: Container; turning: Container } {
  const root = new Container();
  const turning = new Container();
  turning.addChild(rock(), carvedFace());
  const shade = new Graphics()
    .ellipse(0, 40 * K, 76 * K, 46 * K).fill({ color: 0x141408, alpha: 0.2 })
    .ellipse(-26 * K, -46 * K, 42 * K, 22 * K).fill({ color: 0xffffe0, alpha: 0.2 });
  root.addChild(turning, shade);
  return { root, turning };
}

function rock(): Graphics {
  const g = new Graphics();
  const lumps = Array.from({ length: 9 }, (_, i) => ({ turn: (i / 9) * Math.PI * 2, r: [14, 18, 22][i % 3]! }));
  const shape = (grow: number, colour: string) => {
    for (const { turn, r } of lumps) g.circle(Math.cos(turn) * 84 * K, Math.sin(turn) * 84 * K, (r + grow) * K).fill(colour);
    g.circle(0, 0, (92 + grow) * K).fill(colour);
  };
  // A dark rim all round, so it stands out from the wall behind it.
  shape(4, ROCK_RIM);
  shape(0, ROCK);
  for (const [x, y, r] of [[-48, 38, 13], [38, 12, 16], [-2, -70, 12], [22, 68, 9], [62, -34, 10]] as const) g.circle(x * K, y * K, r * K).fill(ROCK_SPOT);
  for (const crack of [[-62, -32, -26, -52, 8, -48, 16, -22], [60, -22, 20, -14, -12, 8, -48, 6], [-10, 30, -2, 46, 36, 46]]) {
    g.moveTo(crack[0]! * K, crack[1]! * K);
    for (let i = 2; i < crack.length; i += 2) g.lineTo(crack[i]! * K, crack[i + 1]! * K);
    g.stroke({ color: ROCK_CRACK, width: 5 * K, cap: 'round', join: 'round' });
  }
  return g;
}

/** A cross face in a ring: you can see it turn over and over. */
function carvedFace(): Graphics {
  const line = { color: CARVED, width: 7 * K, cap: 'round' } as const;
  return new Graphics()
    .circle(0, 0, 40 * K).fill({ color: CARVED, alpha: 0.18 }).stroke(line)
    .circle(-14 * K, -6 * K, 6 * K).circle(14 * K, -6 * K, 6 * K).fill(CARVED)
    .moveTo(-24 * K, -20 * K).lineTo(-8 * K, -15 * K).moveTo(24 * K, -20 * K).lineTo(8 * K, -15 * K)
    .moveTo(-15 * K, 18 * K).quadraticCurveTo(0, 8 * K, 15 * K, 18 * K).stroke(line);
}

/** One stretch of a passage's wall, its foot at the bottom and its top broken. */
export function wallArt(wide: number, tall: number, which: number): Graphics {
  const g = new Graphics();
  const rows = Math.round(tall / BRICK.tall);
  const columns = Math.round(wide / BRICK.wide);
  const brick = wide / columns;
  const top = (i: number) => -(rows - Math.floor(hash(which * 31 + i) * 3)) * BRICK.tall;
  for (let i = 0; i < columns; i++) g.rect(i * brick, top(i), brick + 1, -top(i)).fill(WALL).rect(i * brick, top(i), brick, 6).fill(MOSS);
  for (let row = 1; row < rows - 2; row++) {
    const y = -row * BRICK.tall;
    g.rect(0, y - 2, wide, 4).fill(WALL_LINE).rect(0, y + 2, wide, 4).fill(WALL_LIGHT);
    for (let i = row % 2 ? 0.5 : 1; i < columns; i++) {
      const luck = hash(which * 7 + row * 13 + i);
      if (luck < 0.3) g.rect(i * brick, y - BRICK.tall, brick * (i + 1 > columns ? 0.5 : 1), BRICK.tall).fill(WALL_STONES[luck < 0.15 ? 0 : 1]);
      g.rect(i * brick - 2, y - BRICK.tall, 4, BRICK.tall).fill(WALL_LINE);
    }
  }
  g.rect(0, -tall + BRICK.tall * 3, 54, tall - BRICK.tall * 3).fill(PILLAR);
  sign(g, wide / 2 + 27, -tall + 400, which % 3);
  return g;
}

/** The temple's golden signs, as in its ground: a sun, a mountain, an eye. */
function sign(g: Graphics, x: number, y: number, which: number): void {
  const line = { color: SIGN, width: 9, cap: 'round', join: 'round' } as const;
  if (which === 0) {
    for (let i = 0; i < 8; i++) {
      const turn = (i / 8) * Math.PI * 2;
      g.moveTo(x + Math.cos(turn) * 52, y + Math.sin(turn) * 52).lineTo(x + Math.cos(turn) * 74, y + Math.sin(turn) * 74);
    }
    g.stroke(line).circle(x, y, 34).stroke(line);
  } else if (which === 1) g.poly([x - 66, y + 46, x, y - 54, x + 66, y + 46]).moveTo(x - 24, y + 46).lineTo(x, y + 8).lineTo(x + 24, y + 46).stroke(line);
  else g.moveTo(x - 70, y).quadraticCurveTo(x, y - 66, x + 70, y).quadraticCurveTo(x, y + 66, x - 70, y).stroke(line).circle(x, y, 15).fill(SIGN);
}

/** A square column with a cap, standing on the origin. */
export function column(g: Graphics, x: number, foot: number, tall: number, wide = 46): void {
  g.rect(x - wide / 2, foot - tall, wide, tall).fill(STONE).stroke({ color: STONE_EDGE, width: 4 });
  for (const y of [foot - tall, foot - 20]) g.roundRect(x - wide / 2 - 12, y - 4, wide + 24, 24, 5).fill(STONE).stroke({ color: STONE_EDGE, width: 4 });
}

/** The ledge a boulder waits on: two stone brackets out of the wall. */
export function ledgeArt(): Graphics {
  const g = new Graphics();
  for (const side of [-1, 1]) g.poly([side * 210, 0, side * 70, 0, side * 110, 50, side * 210, 105]).fill(STONE).stroke({ color: STONE_EDGE, width: 4 });
  return g;
}

/** The two posts and the lintel a gate hangs in. */
export function gateFrame(high: number): Graphics {
  const g = new Graphics();
  for (const side of [-1, 1]) column(g, side * 62, 0, high, 34);
  g.roundRect(-100, -high - 66, 200, 66, 8).fill(STONE).stroke({ color: STONE_EDGE, width: 4 });
  g.poly([-24, -high - 16, 0, -high - 52, 24, -high - 16]).stroke({ color: GOLD, width: 7, join: 'round' });
  return g;
}

/** The slab itself, its teeth on the origin. */
export function gateSlab(high: number): Graphics {
  const g = new Graphics().rect(-44, -high, 88, high - 30).fill('#77725a').stroke({ color: ROCK_RIM, width: 5 });
  for (let y = -high + 50; y < -60; y += 90) g.rect(-30, y, 60, 50).stroke({ color: CARVED, width: 6 });
  for (const x of [-44, -14.7, 14.7]) g.poly([x, -32, x + 29.3, -32, x + 14.7, 0]).fill(TEETH).stroke({ color: ROCK_RIM, width: 4 });
  return g;
}

/** The doorway at the end of a passage: too low for a boulder, with a stone face over it. `open`: how high the way through is. */
export function doorwayArt(open: number): Graphics {
  const g = new Graphics();
  for (const x of [20, 330]) column(g, x, 0, open, 52);
  g.roundRect(-30, -open - 330, 410, 330, 14).fill(STONE).stroke({ color: STONE_EDGE, width: 6 });
  g.poly([-60, -open - 326, 175, -open - 440, 410, -open - 326]).fill(STONE).stroke({ color: STONE_EDGE, width: 6, join: 'round' });
  for (const x of [70, 215]) g.roundRect(x, -open - 240, 70, 44, 8).fill(CARVED);
  g.poly([175, -open - 205, 150, -open - 120, 205, -open - 120]).fill(CARVED);
  g.roundRect(80, -open - 90, 195, 56, 10).fill(CARVED);
  for (let i = 0; i < 6; i++) g.rect(88 + i * 31, -open - 88, 22, 26).fill(TEETH);
  return g;
}
/** The middles of the doorway's two eyes, up from its foot. */
export const doorwayEyes = (open: number): [number, number][] => [[105, -open - 218], [250, -open - 218]];

/** The golden idol on its stand. */
export function idolArt(): Graphics {
  const g = new Graphics();
  g.moveTo(-54, 0).lineTo(-54, -120).lineTo(54, -120).lineTo(54, 0).stroke({ color: STONE_EDGE, width: 30, join: 'round', cap: 'round' });
  g.moveTo(-54, 0).lineTo(-54, -120).lineTo(54, -120).lineTo(54, 0).stroke({ color: '#8d8765', width: 20, join: 'round', cap: 'round' });
  g.circle(0, -176, 52).fill(GOLD).stroke({ color: GOLD_FACE, width: 5 });
  g.circle(-18, -184, 7).circle(18, -184, 7).fill(GOLD_FACE);
  g.moveTo(-16, -154).lineTo(16, -154).stroke({ color: GOLD_FACE, width: 7, cap: 'round' });
  g.ellipse(-16, -204, 20, 10).fill({ color: 0xffffff, alpha: 0.5 });
  return g;
}

/** A spike pit: dark inside, with a row of steel points. The origin is its left rim. */
export function pitArt(wide: number, leftRim: number, rightRim: number, floor: number, tips: number): Graphics {
  const g = new Graphics().poly([0, leftRim, wide, rightRim, wide, floor, 0, floor]).fill('#1b2417');
  const spikes = Math.round(wide / 42);
  const each = wide / spikes;
  for (let i = 0; i < spikes; i++) {
    const [x, tip] = [i * each, tips + (i % 2) * 24];
    g.poly([x, floor, x + each / 2, tip, x + each, floor]).fill('#d5dce8').stroke({ color: '#3b4557', width: 3, join: 'round' });
    g.poly([x + each / 2, tip, x + each, floor, x + each / 2, floor]).fill('#8f9bb0');
  }
  return g;
}
