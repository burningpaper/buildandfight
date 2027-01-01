/**
 * Spooky Manor's own things on screen, and the dark over them.
 *
 * From the back: lightning in the sky, the rooms of the house and what's in
 * them, graves; then on the ground the lamps, the loose boards and the bog;
 * then the chandeliers, in front of the vehicles. Over all that goes the dark
 * (darkness.ts), and over the dark only what shines by itself: flames, robots'
 * eyes, the cracks between loose boards, and the manor's ghosts.
 *
 * Whatever can hurt you, and whatever is worth finding, has a light of its
 * own, so it can be seen from across the screen. The ghosts are only shy:
 * they fade away as you come near.
 *
 * With Reduce Motion on, nothing flickers or floats about, and lightning is a
 * soft glow.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres (see space.ts).
 */
import { Container, Graphics, Sprite, TilingSprite, type Texture } from 'pixi.js';
import { WAY_OUT_DEGREES, type LevelBoard, type LevelCreakyFloor, type LevelLamp, type LevelManor, type LevelRoom } from '../../../../shared/level/sections/manor.ts';
import type { LevelData, LevelWreckingBall } from '../../../../shared/level/types.ts';
import type { ExploreEvent, ExploreRun } from '../../../../shared/sim/exploreRun.ts';
import { motionAt } from '../../../../shared/sim/movers.ts';
import { ROBOTS, type Robot } from '../../../../shared/sim/robots/index.ts';
import { lightningAt } from '../../../../shared/sim/twists/spookyManor.ts';
import { Darkness, type Light } from '../darkness.ts';
import { LiveLayer } from '../living/live.ts';
import { hash } from '../living/noise.ts';
import { drawGhost } from '../living/scenes/world2/spookyManor.ts';
import type { MakePlaceView, PlaceView, Screen, SeenVehicle } from '../placeViews.ts';
import { CM, inSight, type View } from '../space.ts';
import {
  CHANDELIER_CANDLES, FLAMES, MOONLIT, PORTRAIT_EYES_M, WALL_PIECE_M, boardDrawing, chandelierDrawing, furniture, grave, houseEnd, lampBody, shadeTexture, wallTexture,
  type Furniture,
} from './manorArt.ts';

const FIRE = 0xffb84a;
const FLAME = 0xffe98a;
const CRACK_LIGHT = 0xffa53c;
const BOG = 0x3f9a4c;
const BOG_LIGHT = 0x9affa0;
const CARPET = 0xa03048;

/** How much of the dark lightning takes away, and how bright its bolt is. */
const FLASH = { share: 0.75, calmShare: 0.35 } as const;
/** From one shade of dark to the next, metres. */
const DARK_FADE_M = 14;
/** Walls go down this far below the lowest floor, behind the ground. */
const WALL_BELOW_M = 6;
const FURNITURE_EVERY_M = 6.4;
const FURNITURE: Record<LevelRoom['kind'], readonly Furniture[]> = {
  hall: ['window', 'portrait', 'shelf', 'window', 'portrait'],
  gallery: ['portrait', 'window'],
  attic: ['beam', 'roundWindow', 'boxes', 'beam', 'boxes'],
  cellar: ['barrels', 'arch', 'barrels'],
};
const GHOST_EVERY_M = 74;
/** A ghost is gone this close to anybody, and all there this far off. */
const SHY = { from: 6, to: 12 } as const;
const BOARD_GRAVITY = 18;
const MEND_SECONDS = 0.3;

interface Placed {
  drawing: Container;
  from: number;
  to: number;
}

interface BoardArt {
  board: LevelBoard;
  floor: LevelCreakyFloor;
  drawing: Graphics;
  state: 'sound' | 'creaking' | 'gone';
  age: number;
}

interface LampArt {
  lamp: LevelLamp;
  lit: boolean;
}

/** How dark it is along the level, going smoothly from one part's to the next's. */
export function darkAlong(parts: LevelManor['dark']): (x: number) => number {
  return (x) => {
    let share = parts[0]?.share ?? 0;
    for (const part of parts.slice(1)) {
      const into = Math.max(0, Math.min(1, (x - part.from) / DARK_FADE_M + 0.5));
      share += (part.share - share) * into;
    }
    return share;
  };
}

/** The floor at `x`, with the boards in, or null where there's none. */
export function floorAlong(level: Pick<LevelData, 'chains'>, floors: readonly LevelCreakyFloor[]): (x: number) => number | null {
  const roads = level.chains.filter((chain) => !chain.loop).map((chain) => chain.points);
  return (x) => {
    const loose = floors.find((floor) => x >= floor.from && x <= floor.to);
    if (loose) return loose.y;
    for (const points of roads) {
      const next = points.findIndex(([px], i) => i > 0 && px >= x && points[i - 1]![0] <= x);
      if (next < 0) continue;
      const [[ax, ay], [bx, by]] = [points[next - 1]!, points[next]!];
      return bx === ax ? by : ay + ((x - ax) / (bx - ax)) * (by - ay);
    }
    return null;
  };
}

class ManorView implements PlaceView {
  readonly behind = new Container();
  readonly front = new Container();
  readonly dressing = { under: new Container(), over: new Container() };
  private readonly manor: LevelManor;
  private readonly sky = new LiveLayer();
  /** What's in front of the vehicles but under the dark. */
  private readonly ropes = new Graphics();
  private readonly bogs = new Graphics();
  private readonly shining = new LiveLayer();
  private readonly darkness = new Darkness();
  private readonly placed: Placed[] = [];
  private readonly boards = new Map<string, BoardArt>();
  private readonly lamps = new Map<string, LampArt>();
  private readonly chandeliers: { ball: LevelWreckingBall; drawing: Graphics }[];
  private readonly portraits: { x: number; y: number }[] = [];
  /** Lights that never change, left to right. */
  private readonly steady: Light[] = [];
  private readonly textures: Texture[] = [];
  private readonly darkAt: (x: number) => number;
  private readonly floorAt: (x: number) => number | null;
  private clock = 0;

  constructor(
    private readonly level: LevelData,
    private readonly calm: boolean,
  ) {
    if (!level.manor) throw new Error(`${level.id} has no manor in it to draw`);
    this.manor = level.manor;
    this.darkAt = darkAlong(this.manor.dark);
    this.floorAt = floorAlong(level, this.manor.floors);
    for (const layer of [this.sky.root, this.ropes, this.bogs, this.shining.root]) layer.scale.set(1 / CM);

    this.behind.addChild(this.sky.root);
    this.buildRooms();
    this.manor.graves.forEach(({ x, y, scale }, i) => this.place(this.dressing.under, grave(i), x, y, 1, scale));
    this.dressing.over.addChild(this.bogs);
    for (const lamp of this.manor.lamps) {
      this.place(this.dressing.over, lampBody(lamp.kind), lamp.x, lamp.y, 1);
      this.lamps.set(lamp.id, { lamp, lit: lamp.kind === 'pumpkin' });
    }
    for (const floor of this.manor.floors) for (const board of floor.boards) this.addBoard(floor, board);

    this.front.addChild(this.ropes);
    this.chandeliers = (level.wreckingBalls ?? []).map((ball) => {
      const drawing = chandelierDrawing(ball.radius * CM);
      drawing.scale.set(1 / CM);
      this.front.addChild(drawing);
      return { ball, drawing };
    });
    this.front.addChild(this.darkness.root, this.shining.root);
    this.addSteadyLights();
  }

  update(run: ExploreRun, dt: number, view: Screen, vehicles: readonly SeenVehicle[]): void {
    if (!this.calm) this.clock += dt;
    const { time } = run.movers;
    const flash = lightningAt(time);
    for (const { drawing, from, to } of this.placed) drawing.visible = inSight(view, from, to);
    this.shining.begin();
    const lights = this.steady.filter((light) => inSight(view, light.x - light.reach, light.x + light.reach, 0));
    this.drawLightning(view, flash);
    this.drawBoards(dt, view);
    this.drawBogs(view);
    this.shineLamps(view, lights);
    this.swingChandeliers(time, view, lights);
    this.shineRobots(run, view, lights);
    this.shineFences(run, view, lights);
    this.drawPortraitEyes(view, vehicles);
    this.drawGhosts(view, vehicles);
    const bright = 1 - flash * (this.calm ? FLASH.calmShare : FLASH.share);
    this.darkness.update(view, (x) => this.darkAt(x) * bright, vehicles, lights);
  }

  show(event: ExploreEvent): void {
    if (event.type !== 'twist' || !event.id) return;
    const lamp = this.lamps.get(event.id);
    if (event.what === 'lampLit' && lamp) lamp.lit = true;
    const board = this.boards.get(event.id);
    if (!board) return;
    if (event.what === 'creak') this.turn(board, 'creaking');
    else if (event.what === 'gaveWay') this.turn(board, 'gone');
    else if (event.what === 'mended') this.turn(board, 'sound');
  }

  destroy(): void {
    this.darkness.destroy();
    for (const root of [this.behind, this.front, this.dressing.under, this.dressing.over]) root.destroy({ children: true });
    for (const texture of this.textures) texture.destroy(true);
  }

  // ---------------------------------------------------------------- what stands still

  /** Stands a drawing in centimetres at (x, y), and keeps it out of the way while it's off the screen. */
  private place(where: Container, drawing: Container, x: number, y: number, half: number, scale = 1): void {
    drawing.scale.set(scale / CM);
    drawing.position.set(x, -y);
    where.addChild(drawing);
    this.placed.push({ drawing, from: x - half, to: x + half });
  }

  private buildRooms(): void {
    const shade = shadeTexture();
    this.textures.push(shade);
    for (const room of this.manor.rooms) {
      const wall = wallTexture(room.kind);
      this.textures.push(wall);
      const tall = room.ceiling - room.floor + WALL_BELOW_M;
      const wide = room.to - room.from;
      const paper = new TilingSprite({ texture: wall, width: wide, height: tall });
      paper.tileScale.set(WALL_PIECE_M / wall.width);
      const shadow = new Sprite(shade);
      shadow.width = wide;
      shadow.height = 4;
      const root = new Container();
      root.position.set(room.from, -room.ceiling);
      root.addChild(paper, shadow, this.panelling(room));
      this.behind.addChild(root);
      this.placed.push({ drawing: root, from: room.from, to: room.to });
      this.furnish(room);
    }
    const [first, last] = [this.manor.rooms[0], this.manor.rooms.at(-1)];
    if (first) this.addHouseEnd(first, first.from, -1);
    if (last) this.addHouseEnd(last, last.to, 1);
  }

  /** Wooden panels along the foot of the wall, going up and down with the floor, and a carpet on it in the hall. */
  private panelling(room: LevelRoom): Graphics {
    const g = new Graphics();
    const along: [number, number][] = [];
    for (let x = room.from; x <= room.to; x += 0.5) {
      const floor = this.floorAt(x);
      if (floor !== null) along.push([x - room.from, room.ceiling - floor]);
    }
    const last = along.at(-1);
    if (!last) return g;
    const strip = (from: number, to: number, colour: number) => {
      g.poly([...along.flatMap(([x, y]) => [x, y - from]), ...[...along].reverse().flatMap(([x, y]) => [x, y - to])]).fill(colour);
    };
    strip(1.35, -1, room.kind === 'cellar' ? 0x332d50 : 0x3d2638);
    strip(1.5, 1.35, room.kind === 'hall' ? 0x8c6038 : 0x5b4054);
    if (room.kind === 'hall') this.addCarpet(room);
    return g;
  }

  private addCarpet(room: LevelRoom): void {
    const g = new Graphics();
    const inPit = (x: number) => this.manor.floors.some((floor) => x > floor.from - 1 && x < floor.to + 2);
    let open = false;
    for (let x = room.from + 1; x < room.to; x += 0.5) {
      const floor = inPit(x) ? null : this.floorAt(x);
      if (floor === null) open = false;
      else if (open) g.lineTo(x, -floor + 0.05);
      else {
        g.moveTo(x, -floor + 0.05);
        open = true;
      }
    }
    g.stroke({ color: CARPET, width: 0.16, cap: 'round', join: 'round' });
    this.dressing.over.addChild(g);
    this.placed.push({ drawing: g, from: room.from, to: room.to });
  }

  /** Something on the wall every few metres, but nothing on a slope or over a pit. */
  private furnish(room: LevelRoom): void {
    const kinds = FURNITURE[room.kind];
    let i = 0;
    for (let x = room.from + 5; x < room.to - 3; x += FURNITURE_EVERY_M) {
      const heights = [x - 1.3, x, x + 1.3].map(this.floorAt);
      const [y] = heights;
      const level = y != null && heights.every((other) => other !== null && Math.abs(other - y) < 0.05);
      if (!level || this.manor.floors.some((floor) => x > floor.from - 1.5 && x < floor.to + 1.5)) continue;
      const kind = kinds[i++ % kinds.length]!;
      this.place(this.behind, furniture(kind), x, y, 2.5);
      const moonlit = MOONLIT[kind];
      if (moonlit) this.steady.push({ x, y: y + moonlit, reach: 3.6, strength: 0.6 });
      if (kind === 'portrait') this.portraits.push({ x, y: y + PORTRAIT_EYES_M });
    }
  }

  private addHouseEnd({ ceiling }: LevelRoom, x: number, side: 1 | -1): void {
    const floor = this.floorAt(x);
    if (floor === null) throw new Error(`${this.level.id}: no floor at the end of the house, x = ${x}`);
    this.place(this.behind, houseEnd((ceiling - floor) * CM, side), x, floor, 3);
  }

  private addBoard(floor: LevelCreakyFloor, board: LevelBoard): void {
    const drawing = boardDrawing((board.to - board.from) * CM);
    drawing.scale.set(1 / CM);
    this.dressing.over.addChild(drawing);
    this.boards.set(board.id, { board, floor, drawing, state: 'sound', age: MEND_SECONDS });
  }

  /** What's worth finding in the dark. */
  private addSteadyLights(): void {
    const { checkpoints, chests, caches, gate } = this.level;
    for (const { x, y } of checkpoints) this.steady.push({ x, y: y + 1.5, reach: 3, strength: 0.8 });
    for (const { x, y } of chests) this.steady.push({ x, y: y + 0.7, reach: 3.4, strength: 1 });
    for (const { x, y } of caches) this.steady.push({ x, y: y + 0.6, reach: 2.8, strength: 0.95 });
    if (gate) this.steady.push({ x: gate.x, y: gate.y + 3.2, reach: 6.5, strength: 0.95 });
  }

  // ---------------------------------------------------------------- what moves

  /** One forked bolt, and the whole sky lit by it. Out of doors only: indoors the walls are in the way. */
  private drawLightning(view: Screen, flash: number): void {
    const sky = this.sky.begin();
    if (flash <= 0) return;
    const at = (across: number, down: number): [number, number] => [(view.left + view.width * across) * CM, -(view.bottom + view.height * (1 - down)) * CM];
    const [x, y] = at(0.8, 0.14);
    sky.glow(x, y, view.width * 45, 0xd2c8ff, (this.calm ? 0.35 : 0.8) * flash);
    if (this.calm) return;
    sky.line([at(0.8, 0), at(0.785, 0.07), at(0.81, 0.1), at(0.78, 0.19), at(0.797, 0.21), at(0.765, 0.31)], 0xf5f0ff, 9, flash);
    sky.line([at(0.78, 0.19), at(0.755, 0.24)], 0xf5f0ff, 5, flash);
  }

  private turn(board: BoardArt, state: BoardArt['state']): void {
    board.state = state;
    board.age = 0;
  }

  /** A loose board sags and shakes as it creaks, drops away, and comes back up. Light from below shows through the cracks. */
  private drawBoards(dt: number, view: View): void {
    for (const art of this.boards.values()) {
      art.age += dt;
      const { board: { from, to }, floor, drawing, state, age } = art;
      const fallen = state === 'gone' ? 0.5 * BOARD_GRAVITY * age * age : 0;
      const sinks = floor.y - (floor.bog ?? floor.bottom);
      drawing.visible = inSight(view, from, to) && fallen < sinks;
      if (!inSight(view, from, to)) continue;
      const creaking = state === 'creaking' ? Math.min(1, age / floor.holds) : 0;
      const shake = creaking && !this.calm ? Math.sin(age * 45) * 0.025 * (0.4 + creaking) : 0;
      const mending = state === 'sound' ? Math.min(1, age / MEND_SECONDS) : 1;
      drawing.position.set(from, -floor.y + fallen + creaking * 0.12 + shake + (1 - mending) * 0.6);
      drawing.alpha = mending;
      drawing.rotation = state === 'gone' ? Math.min(0.5, age) * 0.35 : 0;
      if (state === 'gone') continue;
      for (const x of [from, to]) {
        this.shining.glow(x * CM, (-floor.y + 0.15) * CM, 60 + 50 * creaking, CRACK_LIGHT, (0.5 + 0.5 * creaking) * mending);
        this.shining.line([[x * CM, -floor.y * CM + 1], [x * CM, -floor.y * CM + 24]], FLAME, 5, 0.85 * mending);
      }
    }
  }

  /** Green and glowing, with bubbles coming up in it. */
  private drawBogs(view: View): void {
    const g = this.bogs.clear();
    for (const { from, to, y, bog, bottom } of this.manor.floors) {
      if (bog === undefined || !inSight(view, from, to)) continue;
      const top = (x: number) => (-bog - Math.sin(x * 1.9 + this.clock * 1.4) * 0.05) * CM;
      const surface: number[] = [];
      // As far as the slope out of it.
      const slopeAt = (height: number) => to - (y - height) / Math.tan((WAY_OUT_DEGREES * Math.PI) / 180);
      const end = slopeAt(bog);
      for (let x = from; x <= end; x += 0.4) surface.push(x * CM, top(x));
      g.poly([...surface, end * CM, -bog * CM, slopeAt(bottom) * CM, -bottom * CM, from * CM, -bottom * CM]).fill({ color: BOG, alpha: 0.9 });
      g.poly(surface, false).stroke({ color: BOG_LIGHT, width: 9, alpha: 0.9 });
      this.shining.glow(((from + to) / 2) * CM, -bog * CM, (to - from) * 42, BOG_LIGHT, 0.3);
      for (let i = 0; i < 5; i++) {
        const x = from + 1 + hash(i + from) * (end - from - 2);
        const u = (this.clock * 0.4 + hash(i * 3 + from)) % 1;
        this.shining.oval(x * CM, top(x) - 3, 14 * u, 10 * u, BOG_LIGHT, 0.6 * (1 - u * 0.7));
      }
    }
  }

  private shineLamps(view: View, lights: Light[]): void {
    for (const { lamp: { kind, x, y }, lit } of this.lamps.values()) {
      if (!inSight(view, x, x, 6)) continue;
      // Not lit yet, a lamp still glimmers, so the road ahead can be made out.
      const [reach, strength] = kind === 'pumpkin' ? [4.2, 0.85] : lit ? [5.6, 0.9] : [1.8, 0.45];
      const up = -FLAMES[kind][0]![1] / CM;
      lights.push({ x, y: y + up, reach, strength });
      const flicker = this.calm ? 1 : 0.9 + 0.1 * Math.sin(this.clock * 9 + x);
      for (const [dx, dy] of FLAMES[kind]) this.flame(x * CM + dx, -y * CM + dy, kind === 'pumpkin' ? 90 : lit ? 105 : 26, (lit ? 0.75 : 0.35) * flicker, lit && kind !== 'pumpkin');
    }
  }

  private flame(x: number, y: number, reach: number, alpha: number, burning: boolean): void {
    this.shining.glow(x, y, reach, FIRE, alpha);
    if (!burning) return;
    const lean = Math.sin(this.clock * 7 + x) * 2;
    this.shining.g.poly([x - 6, y + 4, x + lean, y - 17, x + 6, y + 4]).fill(FLAME).circle(x, y + 2, 6).fill(FLAME);
  }

  /** Each on its rope, all its candles burning: nobody can say they didn't see it coming. */
  private swingChandeliers(time: number, view: View, lights: Light[]): void {
    const g = this.ropes.clear();
    for (const { ball: { motion, radius }, drawing } of this.chandeliers) {
      const [px, py] = motion.pivot;
      drawing.visible = inSight(view, px - motion.length, px + motion.length);
      if (!drawing.visible) continue;
      const at = motionAt(motion, time);
      const turn = -Math.atan2(at.x - px, py - at.y);
      drawing.position.set(at.x, -at.y);
      drawing.rotation = turn;
      g.circle(px * CM, -py * CM, 14).fill(0x2a2440);
      g.moveTo(px * CM, -py * CM).lineTo(at.x * CM, -at.y * CM).stroke({ color: 0x8a6a4a, width: 8 });
      lights.push({ x: at.x, y: at.y, reach: 5.2, strength: 1 });
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      for (const across of CHANDELIER_CANDLES) {
        const [dx, dy] = [across * radius * CM, -radius * 0.3 * CM];
        this.flame(at.x * CM + dx * cos - dy * sin, -at.y * CM + dx * sin + dy * cos, 55, 0.6, true);
      }
    }
  }

  private shineRobots({ robots }: ExploreRun, view: View, lights: Light[]): void {
    for (const robot of robots.robots) {
      if (robot.state === 'destroyed' || robot.state === 'away' || !inSight(view, robot.x)) continue;
      const { radius } = ROBOTS[robot.kind];
      const y = robot.y + robot.lift + ROBOTS[robot.kind].centreHeight;
      lights.push({ x: robot.x, y, reach: radius + 1.9, strength: 0.85 });
      this.drawStare(robot, y, radius);
    }
    for (const { x, y } of robots.bullets) lights.push({ x, y, reach: 1.6, strength: 0.9 });
    for (const { x, y } of robots.rockets) lights.push({ x, y, reach: 2.4, strength: 0.95 });
    for (const { x, y } of robots.pickups) lights.push({ x, y: y + 0.4, reach: 2, strength: 0.9 });
  }

  /** A glow round a robot like the shine of its eyes: yellow asleep, red once it has seen you. */
  private drawStare(robot: Robot, y: number, radius: number): void {
    const awake = robot.state !== 'asleep';
    const pulse = this.calm ? 1 : 0.85 + 0.15 * Math.sin(this.clock * 3 + robot.homeX);
    this.shining.glow(robot.x * CM, -y * CM, (radius + 0.8) * CM, awake ? 0xff5a3c : 0xffd23c, (awake ? 0.34 : 0.26) * pulse);
  }

  private shineFences({ fences }: ExploreRun, view: View, lights: Light[]): void {
    for (const { open, fight: { x, y } } of fences.fences) {
      if (open || !inSight(view, x)) continue;
      for (const up of [1, 4, 7]) lights.push({ x, y: y + up, reach: 3.4, strength: 0.8 });
    }
  }

  /** The people in the portraits watch whoever is nearest. */
  private drawPortraitEyes(view: View, vehicles: readonly SeenVehicle[]): void {
    const who = vehicles[0]?.pose;
    for (const { x, y } of this.portraits) {
      if (!inSight(view, x)) continue;
      const [dx, dy] = who ? [who.x - x, y - who.y] : [0, 1];
      const away = Math.hypot(dx, dy) || 1;
      for (const side of [-13, 13]) {
        this.shining.dot(x * CM + side, -y * CM, 8, 0xfff6c8, 0.75);
        this.shining.dot(x * CM + side + (dx / away) * 4, -y * CM + (dy / away) * 4, 4, 0x120d24);
      }
    }
  }

  /** Here and there a ghost floats about, and fades away when anybody comes near. */
  private drawGhosts(view: View, vehicles: readonly SeenVehicle[]): void {
    const first = Math.max(1, Math.floor((view.left - 6) / GHOST_EVERY_M));
    for (let i = first; i * GHOST_EVERY_M < view.left + view.width + 6; i++) {
      const home = (i + 0.3 * hash(i)) * GHOST_EVERY_M;
      const floor = this.floorAt(home);
      if (floor === null) continue;
      const x = home + Math.sin(this.clock * 0.5 + i) * 1.6;
      const y = floor + 4.6 + Math.sin(this.clock * 1.2 + i * 2) * 0.35;
      const nearest = Math.min(Infinity, ...vehicles.map(({ pose }) => Math.hypot(pose.x - x, pose.y - y)));
      const alpha = Math.max(0, Math.min(1, (nearest - SHY.from) / (SHY.to - SHY.from)));
      drawGhost(this.shining, x * CM, -y * CM, 1.1, this.clock + i, 0.6 * alpha);
    }
  }
}

export const spookyManorView: MakePlaceView | null = (level, calm) => new ManorView(level, calm);
