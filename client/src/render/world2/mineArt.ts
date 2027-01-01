/**
 * What's in the mine: carts, rails, the stop gates, crystals and spikes.
 * Each is drawn once, in centimetres, x right and y down.
 */
import { Graphics, GraphicsContext } from 'pixi.js';
import { CART } from '../../../../shared/level/sections/mine.ts';
import { SPIKE } from '../../../../shared/sim/twists/crystalCaverns.ts';
import { LEANS, drawGem, gemColour, gemHeight } from '../gems.ts';
import { CM } from '../space.ts';

const WOOD = { light: 0xb07a4c, mid: 0x8a5a36, dark: 0x5c3a26 } as const;
const IRON = { light: 0x8f9bb5, mid: 0x4a5470, dark: 0x2b3148 } as const;
const RAIL = 0xb4c2da;
const ROCK = 0x1c1a48;
const ROCK_LIGHT = 0x3d3c86;
const HALF = (CART.length / 2) * CM;
/** Where a cart's two lanterns hang, either side of its middle. */
export const LANTERN = { x: HALF - 24, y: 46 } as const;
export const WHEEL_R = 32;
/** Where its wheels are, either side of its middle. */
export const WHEELS = [-365, -275, 275, 365] as const;
/** No other crystal is this colour: it's the one to keep away from. */
const DANGER = { light: '#ffe0b8', dark: '#ff5a36' } as const;

/** A big flat truck: an iron deck to drive on, and a wooden tub under it. The middle of its deck is at (0, 0). */
export function cartBody(): GraphicsContext {
  const g = new GraphicsContext();
  g.poly([-HALF + 26, 18, HALF - 26, 18, HALF - 78, 92, -HALF + 78, 92]).fill(WOOD.mid);
  g.poly([-HALF + 26, 18, HALF - 26, 18, HALF - 40, 38, -HALF + 40, 38]).fill(WOOD.dark);
  g.poly([-HALF + 52, 54, HALF - 52, 54, HALF - 58, 64, -HALF + 58, 64]).fill(WOOD.light);
  for (let x = -360; x <= 360; x += 120) g.moveTo(x, 20).lineTo(x * 0.96, 90).stroke({ color: IRON.dark, width: 11 });
  for (const x of [-300, -60, 180]) for (const [i, dx] of [-22, 4, 28].entries()) gemOnto(g, x + dx, 88, 44 - Math.abs(i - 1) * 14, x + i);
  g.roundRect(-HALF, 0, HALF * 2, 26, 10).fill(IRON.mid);
  g.roundRect(-HALF, 0, HALF * 2, 9, 5).fill(IRON.light);
  for (const side of [-1, 1]) {
    g.moveTo(side * LANTERN.x, 24).lineTo(side * LANTERN.x, 36).stroke({ color: IRON.dark, width: 5 });
    g.roundRect(side * LANTERN.x - 11, 35, 22, 26, 6).fill(0xffd866).stroke({ color: IRON.dark, width: 4 });
  }
  return g;
}

function gemOnto(g: GraphicsContext, x: number, y: number, h: number, colour: number): void {
  const { light, dark } = gemColour(Math.abs(colour));
  const w = h * 0.24;
  g.poly([x - w, y, x - w, y - h * 0.7, x, y - h, x + w, y - h * 0.7, x + w, y]).fill(dark);
  g.poly([x - w, y, x - w, y - h * 0.7, x, y - h, x, y]).fill(light);
}

export function cartWheel(): GraphicsContext {
  const g = new GraphicsContext().circle(0, 0, WHEEL_R).fill(IRON.dark).circle(0, 0, WHEEL_R - 7).fill(IRON.light);
  for (let i = 0; i < 3; i++) {
    const [x, y] = [Math.cos((i * Math.PI) / 3) * (WHEEL_R - 5), Math.sin((i * Math.PI) / 3) * (WHEEL_R - 5)];
    g.moveTo(-x, -y).lineTo(x, y).stroke({ color: IRON.dark, width: 6 });
  }
  return g.circle(0, 0, 9).fill(IRON.dark);
}

const SLEEPER_EVERY_M = 0.9;
const POST_EVERY_M = 6;

/**
 * Rails from one x to another, on a wooden trestle. `railAt` and `floorAt` are
 * heights in metres; where `broken` says so there's nothing but bent ends.
 */
export function rails(from: number, to: number, railAt: (x: number) => number, floorAt: (x: number) => number | null, broken: (x: number) => boolean): Graphics {
  const g = new Graphics();
  for (let x = Math.ceil(from / POST_EVERY_M) * POST_EVERY_M; x < to; x += POST_EVERY_M) {
    const floor = floorAt(x);
    if (floor === null || broken(x)) continue;
    const [top, foot] = [-railAt(x) * CM + 14, -floor * CM];
    for (const way of [-1, 1]) g.moveTo(x * CM + way * 26, top).lineTo(x * CM + way * 62, foot).stroke({ color: WOOD.dark, width: 15 });
    for (let y = top + 90; y < foot - 60; y += 170) g.moveTo(x * CM - 50, y).lineTo(x * CM + 50, y + 50).stroke({ color: WOOD.dark, width: 9 });
  }
  for (let x = Math.ceil(from / SLEEPER_EVERY_M) * SLEEPER_EVERY_M; x < to; x += SLEEPER_EVERY_M) {
    if (!broken(x)) g.roundRect(x * CM - 15, -railAt(x) * CM + 2, 30, 18, 4).fill(WOOD.mid);
  }
  let open = false;
  const step = 0.5;
  for (let x = from; x <= to + 0.01; x += step) {
    const gone = broken(x);
    if (!gone && !open) g.moveTo(x * CM, -railAt(x) * CM);
    else if (!gone) g.lineTo(x * CM, -railAt(x) * CM);
    else if (open) g.lineTo((x - step * 0.4) * CM, -railAt(x - step) * CM + 34);
    open = !gone;
  }
  g.stroke({ color: RAIL, width: 12, cap: 'round', join: 'round' });
  return g;
}

/** The post a stop gate's lamp is on, with its foot at (0, 0). */
export const GATE_LAMP_CM = 250;
export function gatePost(): Graphics {
  const g = new Graphics().roundRect(-7, -GATE_LAMP_CM, 14, GATE_LAMP_CM, 4).fill(IRON.mid);
  return g.roundRect(-26, -GATE_LAMP_CM - 30, 52, 60, 12).fill(IRON.dark);
}

/** The striped bar that comes up out of the road, with its foot at (0, 0). */
export function gateBar(): Graphics {
  const g = new Graphics().roundRect(-13, -96, 26, 100, 8).fill(0xfff7ea);
  for (const y of [-84, -44, -4]) g.rect(-13, y - 12, 26, 20).fill(0xff5a36);
  return g;
}

/** A bunch of crystals, up from the ground or down from a boss of rock. */
export function bunch(seed: number, colour: number, hangs: boolean): Graphics {
  const g = new Graphics();
  const way = hangs ? -1 : 1;
  if (hangs) boss(g, 90);
  LEANS.forEach((lean, i) => drawGem(g, lean * 34, 0, gemHeight(seed, i), (hangs ? Math.PI : 0) + lean * way, gemColour(colour + (i === 3 ? 1 : 0))));
  return g;
}

/** Rock coming down out of the roof, as far as (0, 0). Over a steep run the roof is a long way up. */
export function boss(g: Graphics, half: number): Graphics {
  return g.poly([-half * 2.6, -1500, -half * 1.5, -260, -half, -20, -half * 0.3, 8, half * 0.4, 4, half, -24, half * 1.5, -260, half * 2.4, -1500]).fill(ROCK)
    .poly([-half * 1.2, -60, -half, -20, -half * 0.3, 8, -half * 0.3, -20]).fill(ROCK_LIGHT);
}

/** A spike with its root at (0, 0), pointing down. */
export function spikeDrawing(): Graphics {
  const g = new Graphics();
  const long = SPIKE.length * CM;
  drawGem(g, -26, -4, long * 0.55, Math.PI + 0.16, DANGER);
  drawGem(g, 28, -4, long * 0.62, Math.PI - 0.14, DANGER);
  drawGem(g, 0, 0, long, Math.PI, DANGER);
  return g;
}

/** A stretch of the cave's roof: `line` is its underside, metres. */
export function roofPiece(line: readonly (readonly [number, number])[]): Graphics {
  const g = new Graphics();
  const points = line.map(([x, y]) => [x * CM, -y * CM] as const);
  const [first, last] = [points[0]!, points.at(-1)!];
  g.poly([first[0], first[1] - 2500, ...points.flat(), last[0], last[1] - 2500]).fill(ROCK);
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke({ color: ROCK_LIGHT, width: 14, join: 'round' });
  return g;
}
