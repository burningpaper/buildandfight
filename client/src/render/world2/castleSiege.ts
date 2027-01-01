/**
 * Castle Siege's own things on screen: the moats and their drawbridges, the
 * gatehouses, torches, and the catapults with their fireballs.
 *
 * Every bridge has a lamp on your side of it, which shows what it's doing by
 * its colour and by the picture on it: green with an arrow to go, orange with
 * a bang when it's about to go up, red with a cross to wait. A ring round it
 * runs down until it goes up, and fills again until it's back.
 *
 * With Reduce Motion on, the water lies still and the flames don't flicker.
 * Bridges, lamps and fireballs still move, because those are what you drive by.
 *
 * World layer coordinates: metres, y down. Drawn in artboard px (67 to the
 * metre), so round things stay round.
 */
import { Container, Graphics } from 'pixi.js';
import { CATAPULT_UP } from '../../../../shared/level/sections/castle.ts';
import type { LevelCastle, LevelData, LevelDrawbridge, LevelLob } from '../../../../shared/level/types.ts';
import type { ExploreEvent, ExploreRun } from '../../../../shared/sim/exploreRun.ts';
import { CATAPULT } from '../../../../shared/sim/twists/castle/catapults.ts';
import { DRAWBRIDGE, bridgeAt, lengthOf, steepness, wayOf, type BridgeNow } from '../../../../shared/sim/twists/castle/drawbridges.ts';
import { lobAt, type LobState } from '../../../../shared/sim/twists/lobs.ts';
import type { MakePlaceView, PlaceView } from '../placeViews.ts';
import { PX_PER_M as PX, downwards, inSight, type View } from '../space.ts';
import { CATAPULT_ARM, LAMP, TORCH_TALL, bridgeArt, catapultArmArt, catapultFrameArt, gatehouseArt, lampPostArt, torchArt } from './castle/castleArt.ts';
import { Puffs, closingIn, drawLandingMark } from './lobArt.ts';

const MOAT_WALL = downwards('#3a4060', '#23283f');
const WATER = downwards('#3f6a96', '#1b3358');
/** You can see wheels through the water in front. */
const NEAR_WATER = { color: '#4f7fae', alpha: 0.55 } as const;
const RIPPLE = '#c8e1ff';
/** Earth starts this far under the water, metres: no moat is deeper. */
const DEEP = 3;
const FLAME = { outer: '#ff7a1f', middle: '#ffb03a', inner: '#fff0b0' } as const;
const CHAIN = '#aeb8ca';
/** The chain runs from here on the gatehouse, metres up, to this far along the bridge. */
const CHAIN_FROM = 4.7;
const CHAIN_TO = 0.82;
/** The pivot is this high over the road, metres. */
const PIVOT_UP = CATAPULT_UP - CATAPULT_ARM.under;
/** A lamp stands this far before its moat, or before the gatehouse that's in the way, metres. */
const LAMP_BEFORE = 0.9;
/** The arm swings over in the last moment before it throws, as a share of the glow, and comes back in this share of the rest. */
const SWING = { last: 0.1, back: 0.5 } as const;

interface Span {
  bridge: LevelDrawbridge;
  art: Graphics;
  lampAt: { x: number; y: number };
}
interface Thrower {
  lob: LevelLob;
  frame: Graphics;
  arm: Graphics;
  /** 1 if it throws to the left, as most do. */
  left: boolean;
  pivot: { x: number; y: number };
}
interface Torch {
  x: number;
  y: number;
}

class CastleSiegeView implements PlaceView {
  /** Behind the earth and the cars. */
  readonly behind = new Container();
  /** In front of them. */
  readonly front = new Container();
  private readonly water = new Graphics();
  private readonly nearWater = new Graphics();
  private readonly lights = new Graphics();
  private readonly shots = new Graphics();
  private readonly spans: Span[];
  private readonly throwers: Thrower[];
  private readonly torches: Torch[];
  private readonly still: { from: number; to: number; art: Graphics }[] = [];
  private readonly puffs: Puffs;
  private clock = 0;

  constructor(
    private readonly castle: LevelCastle,
    private readonly calm: boolean,
  ) {
    this.puffs = new Puffs(calm);
    this.spans = castle.bridges.map((bridge) => ({ bridge, art: placed(bridgeArt(lengthOf(bridge) * PX, DRAWBRIDGE.thick * PX), ...bridge.hinge), lampAt: this.lampFor(bridge) }));
    this.throwers = castle.catapults.map((lob) => makeThrower(lob));
    // On the stone, one burns inside every gate; by the road they stand on sticks.
    const inGates = castle.gatehouses.map(({ from, to, y }) => ({ x: (from + to) / 2, y: y + 2.3 }));
    this.torches = [...inGates, ...castle.torches.map(([x, y]) => ({ x, y: y + TORCH_TALL / PX }))];
    for (const { from, to, y } of castle.gatehouses) this.keep(from, to, placed(gatehouseArt(to - from), from, y));
    for (const [x, y] of castle.torches) this.keep(x, x, placed(torchArt(), x, y));
    for (const { lampAt } of this.spans) this.keep(lampAt.x, lampAt.x, placed(lampPostArt(), lampAt.x, lampAt.y));
    for (const g of [this.water, this.nearWater, this.lights, this.shots]) g.scale.set(1 / PX);
    this.behind.addChild(
      this.water, ...this.still.map(({ art }) => art), ...this.throwers.flatMap(({ frame, arm }) => [frame, arm]),
      this.lights, ...this.spans.map(({ art }) => art),
    );
    this.front.addChild(this.nearWater, this.shots);
  }

  update(run: ExploreRun, dt: number, view: View): void {
    if (!this.calm) this.clock += dt;
    const { time } = run.movers;
    for (const { from, to, art } of this.still) art.visible = inSight(view, from, to);
    for (const g of [this.water, this.nearWater, this.lights, this.shots]) g.clear();
    for (const moat of this.castle.moats) if (inSight(view, moat.from, moat.to)) this.drawMoat(moat);
    for (const torch of this.torches) if (inSight(view, torch.x)) drawFlame(this.lights, torch.x * PX, -torch.y * PX, 1, this.clock + torch.x);
    for (const span of this.spans) this.moveBridge(span, time, view);
    for (const thrower of this.throwers) this.moveCatapult(thrower, time, view);
    this.puffs.draw(this.shots, dt);
  }

  show(event: ExploreEvent): void {
    if (event.type !== 'twist' || event.what !== 'fireballLanded') return;
    this.puffs.add(event.x, event.y, FLAME.outer);
    this.puffs.add(event.x, event.y + 0.4, FLAME.middle);
  }

  destroy(): void {
    this.behind.destroy({ children: true });
    this.front.destroy({ children: true });
  }

  private keep(from: number, to: number, art: Graphics): void {
    this.still.push({ from, to, art });
  }

  /** On the bank you come to first, and never in front of a gate. */
  private lampFor({ hinge, tip }: LevelDrawbridge): { x: number; y: number } {
    const near = hinge[0] < tip[0] ? hinge : tip;
    const inTheWay = this.castle.gatehouses.find(({ from, to }) => near[0] > from && near[0] <= to);
    return { x: (inTheWay?.from ?? near[0]) - LAMP_BEFORE, y: near[1] };
  }

  // ---------------------------------------------------------------- the moats

  private drawMoat({ from, to, y }: LevelCastle['moats'][number]): void {
    const [left, wide, surface] = [from * PX, (to - from) * PX, -y * PX];
    const bank = this.castle.bridges.find(({ hinge, tip }) => Math.min(hinge[0], tip[0]) === from);
    const top = bank ? -Math.max(bank.hinge[1], bank.tip[1]) * PX : surface;
    this.water.rect(left, top + 24, wide, surface - top).fill(MOAT_WALL);
    for (let row = 0; top + 40 + row * 30 < surface; row++) {
      for (let x = (row % 2) * 34; x < wide; x += 68) this.water.rect(left + x + 3, top + 40 + row * 30, Math.min(58, wide - x - 3), 22);
    }
    this.water.fill({ color: 0xffffff, alpha: 0.05 });
    this.water.rect(left, surface - 10, wide, DEEP * PX).fill(WATER);
    this.nearWater.rect(left, surface, wide, DEEP * PX).fill(NEAR_WATER);
    this.nearWater.rect(left, surface - 2, wide, 5).fill({ color: RIPPLE, alpha: 0.75 });
    this.drawRipples(left, wide, surface);
  }

  private drawRipples(left: number, wide: number, surface: number): void {
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 6; i++) {
        const x = (((i * 92 + row * 31 + this.clock * 18) % wide) + wide) % wide;
        this.nearWater.moveTo(left + x, surface + 22 + row * 30).lineTo(left + Math.min(wide, x + 30), surface + 22 + row * 30);
      }
    }
    this.nearWater.stroke({ color: RIPPLE, width: 3, alpha: 0.35, cap: 'round' });
  }

  // ---------------------------------------------------------------- the bridges

  private moveBridge({ bridge, art, lampAt }: Span, time: number, view: View): void {
    const { hinge, tip } = bridge;
    art.visible = inSight(view, Math.min(hinge[0], tip[0]), Math.max(hinge[0], tip[0]), 3);
    if (!art.visible) return;
    const steep = steepness(bridge, time);
    const way = wayOf(bridge);
    art.scale.x = way / PX;
    art.rotation = -steep * way;
    const along = lengthOf(bridge) * CHAIN_TO;
    this.drawChain(hinge[0], hinge[1] + CHAIN_FROM, hinge[0] + way * Math.cos(steep) * along, hinge[1] + Math.sin(steep) * along);
    this.drawLamp(lampAt.x * PX, -lampAt.y * PX - LAMP.up, bridgeAt(bridge, time), bridge);
  }

  private drawChain(x0: number, y0: number, x1: number, y1: number): void {
    const links = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.42));
    for (let i = 0; i < links; i++) {
      const at = (share: number): [number, number] => [(x0 + ((x1 - x0) * (i + share)) / links) * PX, -(y0 + ((y1 - y0) * (i + share)) / links) * PX];
      this.lights.moveTo(...at(0.1)).lineTo(...at(0.72));
    }
    this.lights.stroke({ color: CHAIN, width: 9, cap: 'round' });
  }

  private drawLamp(x: number, y: number, now: BridgeNow, { down }: LevelDrawbridge): void {
    const g = this.lights;
    const { r } = LAMP;
    const open = now.doing === 'down';
    const colour = open ? '#3fe07a' : now.doing === 'bell' ? '#ffb020' : '#ff4b4b';
    g.circle(x, y, r * 2.1).fill({ color: colour, alpha: 0.16 });
    g.circle(x, y, r).fill(colour);
    const ring = open ? now.left / (down - DRAWBRIDGE.bell) : now.doing === 'bell' ? 0 : 1 - untilDown(now) / (DRAWBRIDGE.rising + DRAWBRIDGE.up + DRAWBRIDGE.falling);
    if (ring > 0) {
      g.moveTo(x, y - r - 8).arc(x, y, r + 8, -Math.PI / 2, -Math.PI / 2 + ring * 2 * Math.PI);
      g.stroke({ color: '#ffffff', width: 7, cap: 'round' });
    }
    if (open) g.moveTo(x - 16, y).lineTo(x + 15, y).moveTo(x + 3, y - 13).lineTo(x + 16, y).lineTo(x + 3, y + 13);
    else if (now.doing === 'bell') g.moveTo(x, y - 18).lineTo(x, y + 4).moveTo(x, y + 17).lineTo(x, y + 18);
    else g.moveTo(x - 12, y - 12).lineTo(x + 12, y + 12).moveTo(x + 12, y - 12).lineTo(x - 12, y + 12);
    g.stroke({ color: '#141a33', width: 9, cap: 'round', join: 'round' });
  }

  // ---------------------------------------------------------------- the catapults

  private moveCatapult({ lob, frame, arm, left, pivot }: Thrower, time: number, view: View): void {
    const { from, to } = lob;
    frame.visible = arm.visible = inSight(view, pivot.x, pivot.x, 3);
    const now = lobAt(lob, CATAPULT, time);
    const swung = swungOver(now);
    // Cocked back it points away from where it throws, a little down.
    const thrown = Math.atan2(CATAPULT_ARM.under, CATAPULT_ARM.back);
    const turn = Math.PI - thrown;
    const cocked = -0.35;
    const angle = cocked + (turn - cocked) * swung;
    arm.scale.x = (left ? 1 : -1) / PX;
    arm.rotation = left ? -angle : angle;
    if (!inSight(view, Math.min(from.x, to.x), Math.max(from.x, to.x)) || now.doing === 'resting') return;
    drawLandingMark(this.shots, to.x, to.y, CATAPULT.blast, closingIn(now, CATAPULT));
    if (now.doing === 'flying') return this.drawFireball(lob, now.done, time);
    const reach = Math.hypot(CATAPULT_ARM.back, CATAPULT_ARM.under);
    const way = left ? 1 : -1;
    this.drawBall((pivot.x + way * Math.cos(angle) * reach) * PX, -(pivot.y + Math.sin(angle) * reach) * PX - 10, 0.35 + 0.65 * now.done);
  }

  /** The ball, and sparks where it has just been. */
  private drawFireball(lob: LevelLob, done: number, time: number): void {
    for (let i = 8; i > 0; i--) {
      const before = lobAt(lob, CATAPULT, time - i * 0.045);
      if (before.doing === 'flying') this.shots.circle(before.x * PX, -before.y * PX, CATAPULT.ball * PX * (1 - i * 0.1)).fill({ color: i > 4 ? FLAME.outer : FLAME.middle, alpha: 0.62 - i * 0.065 });
    }
    const now = lobAt(lob, CATAPULT, time);
    if (now.doing === 'flying') this.drawBall(now.x * PX, -now.y * PX, 1 + 0.06 * Math.sin(done * 40));
  }

  private drawBall(x: number, y: number, size: number): void {
    const r = CATAPULT.ball * PX * size;
    for (const [grow, alpha] of [[2.3, 0.16], [1.65, 0.3]] as const) this.shots.circle(x, y, r * grow).fill({ color: FLAME.outer, alpha });
    this.shots.circle(x, y, r).fill('#5a2f1e').stroke({ color: FLAME.middle, width: 7 });
    this.shots.circle(x - r * 0.18, y - r * 0.18, r * 0.62).fill(FLAME.middle);
    this.shots.circle(x - r * 0.26, y - r * 0.28, r * 0.3).fill(FLAME.inner);
  }
}

/** Seconds until a bridge that isn't down will be. */
function untilDown({ doing, left }: BridgeNow): number {
  const { up, falling } = DRAWBRIDGE;
  return left + (doing === 'rising' ? up + falling : doing === 'up' ? falling : 0);
}

/** How far over the arm is: 0 cocked back, 1 as it lets go. */
function swungOver({ doing, done }: LobState): number {
  if (doing === 'flying') return 1;
  if (doing === 'glowing') return Math.max(0, (done - 1 + SWING.last) / SWING.last) ** 2;
  return Math.max(0, 1 - done / SWING.back);
}

function makeThrower(lob: LevelLob): Thrower {
  const left = lob.to.x < lob.from.x;
  const pivot = { x: lob.from.x + (left ? 1 : -1) * CATAPULT_ARM.back, y: lob.from.y - CATAPULT_ARM.under };
  return { lob, left, pivot, frame: placed(catapultFrameArt(PIVOT_UP * PX), pivot.x, pivot.y), arm: placed(catapultArmArt(), pivot.x, pivot.y) };
}

/** A flame with its foot at (x, y), px. */
function drawFlame(g: Graphics, x: number, y: number, size: number, clock: number): void {
  const lean = Math.sin(clock * 7) * 5 * size;
  const tall = (62 + Math.sin(clock * 11) * 6) * size;
  g.circle(x, y - 22 * size, 74 * size).fill({ color: FLAME.middle, alpha: 0.13 });
  g.circle(x, y - 22 * size, 46 * size).fill({ color: FLAME.middle, alpha: 0.16 });
  for (const [share, colour] of [[1, FLAME.outer], [0.72, FLAME.middle], [0.42, FLAME.inner]] as const) {
    const [w, h] = [19 * size * share, tall * share];
    g.moveTo(x - w, y - h * 0.22).quadraticCurveTo(x - w * 0.9, y - h * 0.6, x + lean * share, y - h)
      .quadraticCurveTo(x + w * 1.1, y - h * 0.5, x + w, y - h * 0.2).quadraticCurveTo(x + w * 0.6, y + 6, x, y + 6).quadraticCurveTo(x - w * 0.7, y + 6, x - w, y - h * 0.22).fill(colour);
  }
}

/** Artboard px at a spot in the level. */
function placed(art: Graphics, x: number, y: number): Graphics {
  art.scale.set(1 / PX);
  art.position.set(x, -y);
  return art;
}

export const castleSiegeView: MakePlaceView | null = (level: LevelData, calm) => {
  if (!level.castle) throw new Error(`${level.id} has no castle to draw`);
  return new CastleSiegeView(level.castle, calm);
};
