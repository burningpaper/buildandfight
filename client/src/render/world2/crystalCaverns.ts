/**
 * Crystal Caverns' own things on screen, and the dark over them.
 *
 * From the back: the roof and the crystals in it, the rails on their
 * trestles, and the carts; on the ground, crystals and the stop gates; in
 * front of the vehicles, the spikes. Over all that goes the dark
 * (darkness.ts), and over the dark whatever shines: crystals, lanterns on
 * every cart, robots' eyes, and a spike that's about to fall.
 *
 * A cart's deck stays level while its wheels follow the rails, each on a
 * springy leg, so it always looks as it drives.
 *
 * With Reduce Motion on nothing shakes, twinkles or spins. The carts and
 * the spikes still move, because they're the game.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres (see space.ts).
 */
import { Container, Graphics } from 'pixi.js';
import { CART, ROOF_M, heightOn, sampleRails, type LevelCartLine, type LevelMine, type LevelSpike } from '../../../../shared/level/sections/mine.ts';
import type { GroundPoint } from '../../../../shared/level/features.ts';
import type { LevelData } from '../../../../shared/level/types.ts';
import type { ExploreRun } from '../../../../shared/sim/exploreRun.ts';
import type { Mover } from '../../../../shared/sim/movers.ts';
import { SPIKE, gateOpen, spikeAt } from '../../../../shared/sim/twists/crystalCaverns.ts';
import { Darkness, type Light } from '../darkness.ts';
import { gemColour } from '../gems.ts';
import { LiveLayer } from '../living/live.ts';
import { hash } from '../living/noise.ts';
import type { MakePlaceView, PlaceView, Screen, SeenVehicle } from '../placeViews.ts';
import { CM, inSight, type View } from '../space.ts';
import { fencesLight, findsLight, robotsLight } from './darkLights.ts';
import { GATE_LAMP_CM, LANTERN, WHEELS, WHEEL_R, boss, bunch, cartBody, cartWheel, gateBar, gatePost, rails, roofPiece, spikeDrawing } from './mineArt.ts';
import { darkAlong, floorAlong } from './spookyManor.ts';

/** Rails, and the roof, come in pieces this long, so only those on screen are drawn. */
const PIECE_M = 24;
const ROOF_STEP_M = 2;
/** The roof follows the road, but only roughly: the highest it is within this far. */
const ROOF_ROUGH_M = 12;
const LAMP = { shut: 0xff4438, open: 0x5dff8a } as const;
const LANTERN_LIGHT = 0xffd27a;
const SPIKE_LIGHT = 0xff6a3c;
const LEG = 0x2b3148;
/** How far the bar of a stop gate is from the edge, and how fast it goes up and down, a second. */
const BAR = { in: 0.35, speed: 5 } as const;
const SHARDS = 7;

interface Placed {
  drawing: Container;
  from: number;
  to: number;
}

interface CartArt {
  root: Container;
  legs: Graphics;
  wheels: Graphics[];
  railAt: (x: number) => number;
  /** Out in the open from here to here: under the platforms nobody sees its lanterns. */
  open: readonly [number, number];
}

interface LineArt {
  line: LevelCartLine;
  bar: Graphics;
  /** 1 up, 0 down in the road. */
  up: number;
}

class CavernsView implements PlaceView {
  readonly behind = new Container();
  readonly front = new Container();
  readonly dressing = { under: new Container(), over: new Container() };
  private readonly mine: LevelMine;
  private readonly cartLayer = new Container();
  private readonly marks = new LiveLayer();
  private readonly shining = new LiveLayer();
  private readonly darkness = new Darkness();
  private readonly placed: Placed[] = [];
  private readonly carts = new Map<string, CartArt>();
  private readonly body = cartBody();
  private readonly wheel = cartWheel();
  private readonly lines: LineArt[];
  private readonly spikes: { spike: LevelSpike; drawing: Graphics }[];
  /** Lights that never change. */
  private readonly steady: Light[];
  private readonly darkAt: (x: number) => number;
  private clock = 0;

  constructor(
    level: LevelData,
    private readonly calm: boolean,
  ) {
    if (!level.mine) throw new Error(`${level.id} has no mine in it to draw`);
    this.mine = level.mine;
    this.darkAt = darkAlong(this.mine.dark);
    this.steady = findsLight(level);
    const ways = this.mine.lines.map((line) => ({ line, decks: sampleRails(line.marks) }));
    const floorAt = floorAlong(level, []);

    this.buildRoof(level, ways, floorAt);
    for (const { line, decks } of ways) this.layRails(line, decks, floorAt);
    this.behind.addChild(this.cartLayer);
    this.mine.glows.forEach(({ x, y, scale, colour, hangs }) => {
      this.place(hangs ? this.behind : this.dressing.under, bunch(x, colour, hangs ?? false), x, hangs ? y : y - 0.1, 3, scale);
      this.steady.push({ x, y: y + (hangs ? -0.5 : 0.5) * scale, reach: 5.2 * scale, strength: 0.85 });
    });
    this.lines = this.mine.lines.map((line) => this.addGate(line));
    this.marks.root.scale.set(1 / CM);
    this.shining.root.scale.set(1 / CM);
    this.front.addChild(this.marks.root);
    this.spikes = this.mine.spikes.map((spike) => this.hang(spike));
    this.front.addChild(this.darkness.root, this.shining.root);
  }

  update(run: ExploreRun, dt: number, view: Screen, vehicles: readonly SeenVehicle[]): void {
    if (!this.calm) this.clock += dt;
    for (const { drawing, from, to } of this.placed) drawing.visible = inSight(view, from, to);
    this.shining.begin();
    this.marks.begin();
    const lights = this.steady.filter((light) => inSight(view, light.x - light.reach, light.x + light.reach, 0));
    this.shineCrystals(view);
    for (const mover of run.movers.movers) this.drawCart(mover, view, lights);
    for (const line of this.lines) this.drawGate(line, run.movers.movers, dt, view, lights);
    for (const { spike, drawing } of this.spikes) this.drawSpike(spike, drawing, run.movers.time, view, lights);
    robotsLight(run, view, lights, this.shining, this.clock);
    fencesLight(run, view, lights);
    this.darkness.update(view, this.darkAt, vehicles, lights);
  }

  destroy(): void {
    this.darkness.destroy();
    for (const root of [this.behind, this.front, this.dressing.under, this.dressing.over]) root.destroy({ children: true });
    this.body.destroy();
    this.wheel.destroy();
  }

  // ---------------------------------------------------------------- what stands still

  /** Stands a drawing in centimetres at (x, y), and keeps it out of the way while it's off the screen. */
  private place(where: Container, drawing: Container, x: number, y: number, half: number, scale = 1): void {
    drawing.scale.set(scale / CM);
    drawing.position.set(x, -y);
    where.addChild(drawing);
    this.placed.push({ drawing, from: x - half, to: x + half });
  }

  /** Its drawing already knows where in the level it is. */
  private placePiece(drawing: Graphics, from: number, to: number): void {
    drawing.scale.set(1 / CM);
    this.behind.addChild(drawing);
    this.placed.push({ drawing, from, to });
  }

  private buildRoof({ bounds }: LevelData, ways: { line: LevelCartLine; decks: GroundPoint[] }[], floorAt: (x: number) => number | null): void {
    const under = (x: number): number => {
      const way = ways.find(({ line }) => x >= line.from[0] && x <= line.to[0]);
      return way ? heightOn(way.decks, x) : (floorAt(x) ?? -Infinity);
    };
    const roofAt = (x: number): number => {
      let highest = -Infinity;
      for (let dx = -ROOF_ROUGH_M; dx <= ROOF_ROUGH_M; dx += ROOF_STEP_M) highest = Math.max(highest, under(x + dx));
      return highest + ROOF_M + 0.8 + hash(x) * 1.3;
    };
    for (let from = Math.floor(bounds.left / PIECE_M) * PIECE_M; from < bounds.right; from += PIECE_M) {
      const line: [number, number][] = [];
      for (let x = from; x <= from + PIECE_M; x += ROOF_STEP_M) {
        const y = roofAt(x);
        if (Number.isFinite(y)) line.push([x, y]);
      }
      if (line.length > 1) this.placePiece(roofPiece(line), from, from + PIECE_M);
    }
  }

  private layRails({ from, to, broken }: LevelCartLine, decks: GroundPoint[], floorAt: (x: number) => number | null): void {
    const gone = (x: number) => broken.some(([a, z]) => x > a && x < z);
    const [start, end] = [from[0] - 1, to[0] + 1];
    for (let x = start; x < end; x += PIECE_M) {
      const next = Math.min(end, x + PIECE_M);
      this.placePiece(rails(x, next, (at) => heightOn(decks, at) - CART.deck, floorAt, gone), x, next);
    }
  }

  private addGate(line: LevelCartLine): LineArt {
    const [x, y] = line.from;
    this.place(this.dressing.under, gatePost(), x - 1, y, 1);
    const bar = gateBar();
    this.place(this.dressing.over, bar, x - BAR.in, y, 1);
    return { line, bar, up: 1 };
  }

  private hang(spike: LevelSpike): { spike: LevelSpike; drawing: Graphics } {
    this.place(this.behind, boss(new Graphics(), 62), spike.x, spike.y, 2);
    const drawing = spikeDrawing();
    drawing.scale.set(1 / CM);
    this.front.addChild(drawing);
    return { spike, drawing };
  }

  // ---------------------------------------------------------------- what moves

  private shineCrystals(view: View): void {
    this.mine.glows.forEach(({ x, y, scale, colour, hangs }, i) => {
      if (!inSight(view, x)) return;
      const up = (hangs ? 50 : -50) * scale;
      this.shining.glow(x * CM, -y * CM + up, 170 * scale, gemColour(colour).glow, 0.42 + 0.1 * Math.sin(this.clock * 1.3 + i * 1.7));
    });
  }

  private cartArt(mover: Mover): CartArt {
    const known = this.carts.get(mover.def.id);
    if (known) return known;
    const { motion } = mover.def;
    if (motion.kind !== 'rails') throw new Error(`${mover.def.id} is a mine cart with no rails`);
    const { marks } = motion;
    const decks = sampleRails(marks);
    const root = new Container();
    root.scale.set(1 / CM);
    const legs = new Graphics();
    const wheels = WHEELS.map(() => new Graphics(this.wheel));
    root.addChild(legs, ...wheels, new Graphics(this.body));
    this.cartLayer.addChild(root);
    const art = { root, legs, wheels, railAt: (x: number) => heightOn(decks, x) - CART.deck, open: [marks[0]!.x + CART.hidden, marks.at(-1)!.x - CART.hidden] as const };
    this.carts.set(mover.def.id, art);
    return art;
  }

  private drawCart(mover: Mover, view: View, lights: Light[]): void {
    if (mover.def.look !== 'mineCart') return;
    const { root, legs, wheels, railAt, open } = this.cartArt(mover);
    root.visible = inSight(view, mover.x - CART.length / 2, mover.x + CART.length / 2);
    if (!root.visible) return;
    root.position.set(mover.x, -mover.y);
    legs.clear();
    WHEELS.forEach((x, i) => {
      const y = (mover.y - railAt(mover.x + x / CM)) * CM - WHEEL_R - 4;
      wheels[i]!.position.set(x, y);
      wheels[i]!.rotation = this.calm ? 0 : (mover.x * CM) / WHEEL_R;
      // From the middle of each pair, where the leg goes up into the tub.
      legs.moveTo(Math.sign(x) * 320, 84).lineTo(x, y).stroke({ color: LEG, width: 17, cap: 'round' });
    });
    for (const side of [-1, 1]) {
      const [x, y] = [mover.x + (side * LANTERN.x) / CM, mover.y - LANTERN.y / CM];
      if (x < open[0] || x > open[1]) continue;
      lights.push({ x, y, reach: 3.6, strength: 0.8 });
      this.shining.glow(x * CM, -y * CM, 60, LANTERN_LIGHT, 0.55);
    }
  }

  /** Red, with its bar up, till there's a cart to drive on to. */
  private drawGate(art: LineArt, movers: readonly Mover[], dt: number, view: View, lights: Light[]): void {
    const [x, y] = art.line.from;
    const open = gateOpen(art.line, movers);
    art.up = Math.max(0, Math.min(1, art.up + (open ? -1 : 1) * BAR.speed * dt));
    if (!inSight(view, x)) return;
    art.bar.scale.set(1 / CM, Math.max(0.02, art.up) / CM);
    const [lampX, lampY] = [x - 1, y + GATE_LAMP_CM / CM];
    const colour = open ? LAMP.open : LAMP.shut;
    lights.push({ x: lampX, y: lampY, reach: 3, strength: 0.85 });
    this.shining.dot(lampX * CM, -lampY * CM, 17, colour);
    this.shining.glow(lampX * CM, -lampY * CM, 95, colour, 0.7);
  }

  private drawSpike(spike: LevelSpike, drawing: Graphics, time: number, view: View, lights: Light[]): void {
    const { x, y, bottom } = spike;
    const { shaking, fallen, broken, grown } = spikeAt(spike, time);
    drawing.visible = inSight(view, x) && fallen !== null;
    if (!inSight(view, x)) return;
    if (fallen === null) return this.drawShards(x, bottom, broken);
    const shake = this.calm || fallen > 0 ? 0 : Math.sin(time * 50) * 0.05 * shaking;
    drawing.position.set(x + shake, -y + fallen);
    drawing.scale.set((0.5 + 0.5 * grown) / CM, grown / CM);
    const middle = y - fallen - SPIKE.length / 2;
    lights.push({ x, y: middle, reach: 2.6 + 1.6 * shaking, strength: 0.6 + 0.35 * shaking });
    this.shining.glow(x * CM, -middle * CM, 130 + 90 * shaking, SPIKE_LIGHT, 0.25 + 0.55 * shaking);
    if (shaking === 0) return;
    // Where it's going to land.
    this.shining.oval(x * CM, -bottom * CM - 4, SPIKE.reach * CM * (0.5 + 0.5 * shaking), 15, SPIKE_LIGHT, 0.25 + 0.5 * shaking);
    lights.push({ x, y: bottom, reach: 2.6, strength: 0.7 * shaking });
  }

  private drawShards(x: number, y: number, broken: number): void {
    for (let i = 0; i < SHARDS; i++) {
      const way = (i / (SHARDS - 1)) * 2 - 1;
      const [dx, up] = [way * 170 * broken, 4 * (40 + 70 * hash(i + x)) * broken * (1 - broken)];
      const size = 15 * (1 - broken * 0.7);
      this.marks.g.poly([x * CM + dx - size * 0.5, -y * CM - up, x * CM + dx, -y * CM - up - size * 1.6, x * CM + dx + size * 0.5, -y * CM - up]).fill({ color: i % 2 ? 0xffe0b8 : 0xff8a5a, alpha: 1 - broken });
    }
  }
}

export const crystalCavernsView: MakePlaceView | null = (level, calm) => new CavernsView(level, calm);
