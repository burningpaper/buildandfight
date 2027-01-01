/**
 * The Mothership's own things on screen: the ceilings you drive on, power
 * running along them and the floors, the shafts with no floor, and the
 * gravity pads.
 *
 * A pad's bar is its clock. Lit, mint arrows stream out of it the way it will
 * send you, and on one that blinks the bar runs down. Dark, there are no
 * arrows, and the bar fills up again.
 *
 * With Reduce Motion on the arrows and the power stand still, but pads still
 * come on and go off, because they're the game.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres (see space.ts).
 */
import { Container, Graphics } from 'pixi.js';
import type { GroundPoint } from '../../../../shared/level/features.ts';
import type { LevelData, LevelDrop, LevelGravityPad } from '../../../../shared/level/types.ts';
import type { ExploreRun } from '../../../../shared/sim/exploreRun.ts';
import { HALL, SHAFT } from '../../../../shared/level/sections/ceilings.ts';
import { padCharge, padLit } from '../../../../shared/sim/upsideDown.ts';
import { LiveLayer } from '../living/live.ts';
import { wrap } from '../living/noise.ts';
import type { MakePlaceView, PlaceView, Screen } from '../placeViews.ts';
import { CM, downwards, inSight, type View } from '../space.ts';
import { floorAlong } from './spookyManor.ts';

const [EDGE, SLOT, POWER, MINT] = [0x9fb0ea, 0x000019, 0x7df3ff, 0x78ffc8];
/** A dark pad's bar, filling up. */
const WAITING = 0xffa63d;
const SLAB = { light: 0x9aa6c4, mid: 0x566079, dark: 0x2e3549 } as const;
const WARNING = { yellow: 0xffc928, black: 0x1a1d2c } as const;
/** The dark slots the power runs in: every so many metres, and how deep under the edge they are. */
const SLOTS = { every: 2.25, wide: 2, from: 0.27, to: 0.84 } as const;
const PULSE = { long: 0.68, speed: 3.1 } as const;
/** Arrows in a pad's light, and how fast they go up it, a second. */
const ARROWS = { count: 7, speed: 1.1, half: 22 } as const;
/** How far across a pad's light goes when there's no ceiling to stop it. */
const BEAM_M = 8;

/** The stripes either side of a shaft, centimetres. */
const LIP = { stripes: 6, stripe: 28 } as const;

/** One edge with power running along it. */
interface Edge {
  from: number;
  to: number;
  at: (x: number) => number | null;
  /** 1 for a floor: the metal is under it. -1 for a ceiling. */
  way: 1 | -1;
}

/** A pad, and where the light from it ends. */
interface PadArt {
  pad: LevelGravityPad;
  end: number;
}

class MothershipView implements PlaceView {
  readonly behind = new Container();
  readonly front = new Container();
  readonly dressing = { under: new Container(), over: new Container() };
  private readonly power = new LiveLayer();
  private readonly bars = new LiveLayer();
  private readonly beams = new LiveLayer();
  private readonly edges: Edge[];
  private readonly pads: PadArt[];
  private readonly halls: { from: number; to: number; middle: number }[];
  private clock = 0;

  constructor(
    level: LevelData,
    private readonly calm: boolean,
  ) {
    const ceilings = level.chains.filter(({ id }) => id.startsWith('ceiling')).map(({ points }) => underside(points));
    const shafts = level.drops ?? [];
    const floor = floorAlong(level, []);
    const overShaft = (x: number) => shafts.some(({ from, to }) => x > from - SLOTS.wide / 2 && x < to + SLOTS.wide / 2);
    this.edges = [
      { from: level.bounds.left, to: level.bounds.right, at: (x) => (overShaft(x) ? null : floor(x)), way: 1 },
      ...ceilings.map((line): Edge => ({ from: line[0]![0], to: line.at(-1)![0], at: (x) => heightAlong(line, x), way: -1 })),
    ];
    const still = new Graphics();
    for (const line of ceilings) drawCeiling(still, line);
    for (const edge of this.edges) drawSlots(still, edge);
    for (const shaft of shafts) drawLips(still, shaft);
    const holes = new Graphics();
    for (const shaft of shafts) drawHole(holes, shaft);
    this.pads = (level.upsideDowns ?? []).flatMap(({ pads }) => pads).map((pad) => ({ pad, end: across(pad, ceilings, floor) }));
    for (const { pad } of this.pads) drawSlab(still, pad);
    this.halls = (level.upsideDowns ?? []).map(({ from, to }) => {
      const highest = Math.max(...ceilings.flat().filter(([x]) => x >= from && x <= to).map(([, y]) => y));
      return { from, to, middle: (highest + (floor(from) ?? 0)) / 2 };
    });

    for (const layer of [still, holes, this.power.root, this.bars.root, this.beams.root]) layer.scale.set(1 / CM);
    this.behind.addChild(holes);
    this.dressing.over.addChild(still, this.power.root, this.bars.root);
    this.front.addChild(this.beams.root);
  }

  update(run: ExploreRun, dt: number, view: Screen): void {
    if (!this.calm) this.clock += dt;
    this.power.begin();
    for (const edge of this.edges) this.runPower(edge, view);
    this.bars.begin();
    this.beams.begin();
    for (const { pad, end } of this.pads) {
      if (!inSight(view, pad.x)) continue;
      const lit = padLit(pad, run.movers.time);
      this.drawBar(pad, lit, padCharge(pad, run.movers.time));
      if (lit) this.drawBeam(pad, end);
    }
  }

  /** In a hall, the floor and the ceiling are both in view, and turning over doesn't move the picture. */
  middleOfView(run: ExploreRun): number | undefined {
    const { x } = run.car.at();
    return this.halls.find(({ from, to }) => x > from && x < to)?.middle;
  }

  destroy(): void {
    for (const root of [this.behind, this.front, this.dressing.under, this.dressing.over]) root.destroy({ children: true });
  }

  /** Power goes right along the floors, and left along the ceilings. */
  private runPower({ from, to, at, way }: Edge, view: View): void {
    const [left, right] = [Math.max(from, view.left - 1), Math.min(to, view.left + view.width + 1)];
    const shift = wrap(this.clock * PULSE.speed * way, 0, SLOTS.every);
    for (let x = Math.floor(left / SLOTS.every) * SLOTS.every + shift; x < right; x += SLOTS.every) {
      const [a, b] = [at(x), at(x + PULSE.long)];
      if (x < left || x + PULSE.long > to || a === null || b === null) continue;
      const deep = (way * (SLOTS.from + SLOTS.to)) / 2;
      const [x0, y0, x1, y1] = [x * CM, (deep - a) * CM, (x + PULSE.long) * CM, (deep - b) * CM];
      this.power.glow((x0 + x1) / 2, (y0 + y1) / 2, 50, 0x6ef0ff, 0.6);
      this.power.line([[x0, y0], [x1, y1]], POWER, 9);
    }
  }

  private drawBar({ x, y, width, on }: LevelGravityPad, lit: boolean, charge: number): void {
    const way = on === 'floor' ? -1 : 1;
    const half = (width / 2) * CM - 14;
    const at = -y * CM + way * 17;
    const full: [number, number][] = [[x * CM - half, at], [x * CM + half, at]];
    const shown: [number, number][] = [[x * CM - half * charge, at], [x * CM + half * charge, at]];
    this.bars.line(full, 0x141a2c, 13);
    if (lit) this.bars.glow(x * CM, at, 150, MINT, 0.55);
    this.bars.line(shown, lit ? MINT : WAITING, lit ? 13 : 9);
  }

  private drawBeam({ x, y, width }: LevelGravityPad, end: number): void {
    const [cx, from, length] = [x * CM, -y * CM, (y - end) * CM];
    const half = (width / 2) * CM - 14;
    this.beams.g.rect(cx - half, Math.min(from, from + length), half * 2, Math.abs(length)).fill({ color: MINT, alpha: 0.09 });
    const way = Math.sign(length);
    for (let i = 0; i < ARROWS.count; i++) {
      const along = (this.clock * ARROWS.speed * 0.5 + i / ARROWS.count) % 1;
      const at = from + along * length;
      const back = at - way * ARROWS.half;
      this.beams.line([[cx - ARROWS.half * 1.3, back], [cx, at], [cx + ARROWS.half * 1.3, back]], 0xbeffe1, 9, 0.9 * Math.sin(along * Math.PI));
    }
  }
}

// ---------------------------------------------------------------- where things are

/** A ceiling goes round from its underside, left to right, to its two top corners. */
const underside = (points: readonly GroundPoint[]): GroundPoint[] => points.slice(0, -2);

function heightAlong(line: readonly GroundPoint[], x: number): number | null {
  const next = line.findIndex(([px], i) => i > 0 && px >= x && line[i - 1]![0] <= x);
  if (next < 0) return null;
  const [[ax, ay], [bx, by]] = [line[next - 1]!, line[next]!];
  return ay + ((x - ax) / (bx - ax)) * (by - ay);
}

/** The other side of the hall from a pad. */
function across({ x, y, on }: LevelGravityPad, ceilings: readonly GroundPoint[][], floor: (x: number) => number | null): number {
  if (on === 'ceiling') return floor(x) ?? y - BEAM_M;
  for (const line of ceilings) {
    const height = heightAlong(line, x);
    if (height !== null) return height;
  }
  return y + BEAM_M;
}

// ---------------------------------------------------------------- what stands still

/** The metal of a ceiling, lighter at its edge, and bright down both its ends. */
function drawCeiling(g: Graphics, line: readonly GroundPoint[]): void {
  const low = line.map(([x, y]) => [x * CM, -y * CM] as const);
  const [first, last] = [low[0]!, low.at(-1)!];
  const top = Math.min(...low.map(([, y]) => y)) - HALL.thick * CM;
  g.poly([...low.flat(), last[0], top, first[0], top]).fill(downwards('#0b0f26', '#0b0f26', '#1d2650', '#39457c'));
  for (const [x, y] of [first, last]) g.moveTo(x, y).lineTo(x, top).stroke({ color: EDGE, width: 14 });
  g.poly(low.flat(), false).stroke({ color: EDGE, width: 14, join: 'round', cap: 'round' });
}

function drawSlots(g: Graphics, { from, to, at, way }: Edge): void {
  for (let x = Math.ceil(from / SLOTS.every) * SLOTS.every; x + SLOTS.wide < to; x += SLOTS.every) {
    const [a, b] = [at(x), at(x + SLOTS.wide)];
    if (a === null || b === null) continue;
    const corner = (cx: number, y: number, deep: number): [number, number] => [cx * CM, (way * deep - y) * CM];
    const end = x + SLOTS.wide;
    g.poly([corner(x, a, SLOTS.from), corner(end, b, SLOTS.from), corner(end, b, SLOTS.to), corner(x, a, SLOTS.to)].flat()).fill({ color: SLOT, alpha: 0.35 });
  }
}

/** Yellow and black stripes either side of a shaft. */
function drawLips(g: Graphics, { from, to, y }: LevelDrop): void {
  const top = -(y + SHAFT.fallenM) * CM;
  for (const [x, way] of [[from, -1], [to, 1]] as const) {
    for (let i = 0; i < LIP.stripes; i++) {
      const at = x * CM + way * (i + 0.5) * LIP.stripe;
      g.rect(at - LIP.stripe / 2, top - 4, LIP.stripe, 22).fill(i % 2 ? WARNING.black : WARNING.yellow);
    }
  }
}

/** The dark in a shaft, with a red glow coming up it. */
function drawHole(g: Graphics, { from, to, y }: LevelDrop): void {
  g.rect(from * CM, -(y + SHAFT.fallenM) * CM, (to - from) * CM, 12 * CM).fill(downwards('#3a1030', '#16061c', '#04020c'));
}

function drawSlab(g: Graphics, { x, y, width, on }: LevelGravityPad): void {
  const way = on === 'floor' ? -1 : 1;
  const [left, wide, at] = [(x - width / 2) * CM, width * CM, -y * CM];
  const box = (top: number, tall: number, inset: number, colour: number) => g.roundRect(left + inset, way < 0 ? at - top : at + top - tall, wide - inset * 2, tall, 6).fill(colour);
  box(18, 30, 0, SLAB.dark);
  box(18, 20, 4, SLAB.mid);
  box(18, 5, 6, SLAB.light);
}

export const mothershipView: MakePlaceView | null = (level, calm) => new MothershipView(level, calm);
