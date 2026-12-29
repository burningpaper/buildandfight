/**
 * Train Yard's own things on screen: the trains (trainParts.ts), what they
 * run on (trainTracks.ts), the sheds they come out of, the goods lift, signal
 * arms and low bridges.
 *
 * An arm says it's coming down before it does: two lamps on its post flash in
 * turn, and the place it will hang glows red. A low bridge has the same
 * lamps, and they flash at you only when you're too tall for it.
 *
 * With Reduce Motion on, lamps are simply lit, wheels don't turn and smoke
 * stands still. The trains still move, because they're the game.
 *
 * World layer coordinates: metres, y down. Drawn in artboard px.
 */
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { TRAIN } from '../../../shared/level/sections/trains.ts';
import type { LevelData, LevelRailway, LevelSignal, LevelTunnel } from '../../../shared/level/types.ts';
import type { ExploreEvent, ExploreRun } from '../../../shared/sim/exploreRun.ts';
import type { Mover } from '../../../shared/sim/movers.ts';
import { LOW_BRIDGE, SIGNAL } from '../../../shared/sim/signals.ts';
import { PX_PER_M as PX } from './ground/textures.ts';
import { LiveLayer } from './living/live.ts';
import { CHIMNEY, ENGINE_WHEEL, RAIL_PX, ROD, SHED, WAGON_WHEEL, destroyTrains, paintTrains, type Art, type TrainArt } from './trainParts.ts';
import { layTracks, steelDecks, stillPieces, type Fixture } from './trainTracks.ts';

interface View {
  left: number;
  width: number;
}

const LAMP = { off: 0x5a2a30, red: 0xff4438, amber: 0xffc928, r: 13, perSecond: 3 } as const;
const STRIPES = { red: 0xe23645, white: 0xfff7ea, yellow: 0xffc928, ink: 0x20263a } as const;
/** How far round the arm lifts, out of the way: along the line, and up a little. */
const ARM_LIFTS = 1.75;
const ARM = { width: 17, long: (SIGNAL.hinge - SIGNAL.foot) * PX, disc: 25 } as const;
const SMOKE = { puffs: 5, dx: -150, dy: -118, colour: 0xfff4e8, alpha: 0.62, small: 13, big: 40 } as const;
const BURST_LIFE = 0.55;
/** How far past its middle anything on the rails can stick out, metres. */
const LONGEST_M = 7;

interface Ride {
  mover: Mover;
  root: Container;
  wheels: Sprite[];
  wheelRadius: number;
  rod: Graphics | null;
}

interface SignalArt {
  def: LevelSignal;
  post: Container;
  front: Container;
  arm: Graphics;
  lamps: Graphics;
  danger: Graphics;
}

interface BridgeArt {
  def: LevelTunnel;
  pillars: Graphics;
  front: Container;
  lamps: Graphics;
}

interface Burst {
  x: number;
  y: number;
  age: number;
}

export class TrainView {
  /** Behind the ground, which hides whatever is under a platform. */
  readonly behind = new Container();
  /** In front of the cars. */
  readonly front = new Container();
  private readonly art: TrainArt = paintTrains();
  private readonly fixtures: Fixture[];
  private rides: Ride[] | null = null;
  private readonly trains = new Container();
  private readonly smoke = new LiveLayer();
  private readonly signals: SignalArt[];
  private readonly bridges: BridgeArt[];
  private readonly bits = new Graphics();
  private readonly bursts: Burst[] = [];
  private clock = 0;

  constructor(
    readonly level: LevelData,
    readonly calm: boolean,
  ) {
    const [tracks, decks] = [layTracks(level), steelDecks(level)];
    const sheds = (level.railways ?? []).filter((line) => line.sheds).flatMap((line) => this.shedsOf(line));
    this.signals = (level.signals ?? []).map(drawSignal);
    this.bridges = (level.tunnels ?? []).map(drawLowBridge);
    this.fixtures = [...tracks, ...decks, ...sheds];
    this.behind.scale.set(1 / PX);
    this.front.scale.set(1 / PX);
    this.behind.addChild(
      ...tracks.map((t) => t.root), ...this.bridges.map((b) => b.pillars), ...this.signals.map((s) => s.post),
      this.trains, this.smoke.root, ...decks.map((d) => d.root), ...sheds.map((s) => s.root),
    );
    this.front.addChild(...this.bridges.map((b) => b.front), ...this.signals.map((s) => s.front), this.bits);
  }

  update(run: ExploreRun, dt: number, view: View): void {
    this.clock += dt;
    const inView = (from: number, to: number) => to > view.left - 1 && from < view.left + view.width + 1;
    this.rides ??= this.coupleUp(run.movers.movers);
    for (const { root, from, to } of this.fixtures) root.visible = inView(from, to);
    this.smoke.begin();
    for (const ride of this.rides) this.drawRide(ride, inView);
    for (const signal of this.signals) this.drawArm(signal, run, inView);
    const car = run.car.pose();
    for (const bridge of this.bridges) this.drawBridge(bridge, !run.wrecked && run.signals.tooTallFor(bridge.def, car), inView);
    this.drawBursts(dt);
  }

  /** Bursts, as things happen. */
  show(event: ExploreEvent): void {
    if (event.type === 'signalHit' || event.type === 'signalKnocked' || event.type === 'lowBridgeHit') this.bursts.push({ x: event.x * PX, y: -event.y * PX, age: 0 });
  }

  destroy(): void {
    this.behind.destroy({ children: true });
    this.front.destroy({ children: true });
    destroyTrains(this.art);
  }

  // ---------------------------------------------------------------- trains

  /** A picture for everything that moves, or stands on the high bridge looking as if it could. */
  private coupleUp(movers: readonly Mover[]): Ride[] {
    const still = new Set(stillPieces(this.level).map((m) => m.id));
    const rides = movers.map((mover) => this.dress(mover, still.has(mover.def.id))).filter((ride) => ride !== null);
    this.trains.addChild(...rides.map((ride) => ride.root));
    return rides;
  }

  private dress(mover: Mover, still: boolean): Ride | null {
    const { look, top } = mover.def;
    const root = new Container();
    const ride: Ride = { mover, root, wheels: [], wheelRadius: WAGON_WHEEL.r, rod: null };
    // Pictures hang from the middle of a wagon; a still piece is placed by its left end.
    const picture = new Container();
    const [first, last] = [top[0]!, top.at(-1)!];
    picture.position.set(((first[0] + last[0]) / 2) * PX, 0);
    root.addChild(picture);
    if (look === 'wagon' || look === 'engine' || look === 'greenEngine') {
      picture.y = (-(first[1] + last[1]) / 2) * PX;
      picture.rotation = -Math.atan2(last[1] - first[1], last[0] - first[0]);
    }
    switch (look) {
      case 'engine':
      case 'greenEngine':
        picture.addChild(stamp(look === 'engine' ? this.art.red : this.art.green));
        this.addWheels(ride, picture, this.art.engineWheel, ENGINE_WHEEL);
        ride.rod = picture.addChild(new Graphics().roundRect(ROD.left, RAIL_PX - ENGINE_WHEEL.r - 4, ROD.width, 8, 4).fill(0xaeb8ca));
        return ride;
      case 'wagon':
        picture.addChild(stamp(this.art.wagon));
        this.addWheels(ride, picture, this.art.wheel, WAGON_WHEEL);
        return ride;
      case 'goodsWagon':
        picture.y = (TRAIN.containers - first[1]) * PX;
        // Moving ones have a wagon of their own under them; the one on the high bridge doesn't.
        if (still) {
          picture.addChild(stamp(this.art.wagon));
          this.addWheels(ride, picture, this.art.wheel, WAGON_WHEEL);
        }
        picture.addChild(stamp(this.art.containers));
        return ride;
      case 'rampUp':
      case 'rampDown':
        picture.y = (TRAIN.containers - Math.max(first[1], last[1])) * PX;
        picture.addChild(rampPicture(look === 'rampUp'));
        if (still) picture.addChildAt(shortWagon(), 0);
        return ride;
      case 'goodsLift':
        picture.addChild(liftPicture((last[0] - first[0]) * PX));
        return ride;
      default:
        return null;
    }
  }

  private addWheels(ride: Ride, picture: Container, texture: Texture, { r, at }: { r: number; at: readonly number[] }): void {
    ride.wheelRadius = r;
    for (const x of at) {
      const wheel = new Sprite(texture);
      wheel.anchor.set(0.5);
      wheel.setSize(r * 2 + 4);
      wheel.position.set(x, RAIL_PX - r);
      ride.wheels.push(wheel);
      picture.addChild(wheel);
    }
  }

  private drawRide({ mover, root, wheels, wheelRadius, rod }: Ride, inView: (from: number, to: number) => boolean): void {
    root.visible = inView(mover.x - LONGEST_M, mover.x + LONGEST_M * 1.5);
    if (!root.visible) return;
    root.position.set(mover.x * PX, -mover.y * PX);
    const { look, motion } = mover.def;
    const moving = motion.kind === 'loop' && !this.calm;
    const turn = moving ? (mover.x * PX) / wheelRadius : 0;
    for (const wheel of wheels) wheel.rotation = turn;
    if (!rod) return;
    rod.position.set(Math.cos(turn) * ROD.turn, Math.sin(turn) * ROD.turn);
    this.puff(mover, look === 'greenEngine' && motion.kind !== 'loop');
  }

  private puff(mover: Mover, standing: boolean): void {
    // A standing engine's smoke goes nearly straight up. It's placed by its left end.
    const middle = standing ? (TRAIN.length.engine * PX) / 2 : 0;
    const time = this.calm ? 0.4 : this.clock + (mover.def.id.length % 7);
    this.smoke.smoke(time, mover.x * PX + middle + CHIMNEY.x, -mover.y * PX + CHIMNEY.y, SMOKE.puffs, standing ? -24 : SMOKE.dx, SMOKE.dy, SMOKE.colour, SMOKE.alpha, SMOKE.small, SMOKE.big);
  }

  /** One where the trains come from, one where they go. Brick, so nobody takes it for a train. */
  private shedsOf({ from, to, bed }: LevelRailway): Fixture[] {
    const wide = SHED.width / PX;
    const grade = (to[1] - from[1]) / (to[0] - from[0]);
    return ([[from, -1], [to, 1]] as const).map(([[x, y], way]) => {
      const middle = x + (way * wide) / 2;
      const root = stamp(this.art.shed);
      // On a slope, its foot is where the lower end is.
      const foot = y + (middle - x) * grade - (Math.abs(grade) * wide) / 2;
      root.position.set(root.x + middle * PX, root.y - foot * PX);
      const clipped = new Container();
      clipped.addChild(root);
      // On the high bridge there's no ground to hide its foundations.
      if (bed === 'highBridge') {
        const mask = new Graphics().rect((middle - wide) * PX, (-y - 6) * PX, wide * 2 * PX, 6 * PX).fill(0xffffff);
        clipped.addChild(mask);
        root.mask = mask;
      }
      return { root: clipped, from: middle - wide / 2 - 1, to: middle + wide / 2 + 1 };
    });
  }

  // ---------------------------------------------------------------- what to duck

  private flashing(which: 0 | 1): boolean {
    return this.calm || Math.floor(this.clock * LAMP.perSecond * 2) % 2 === which;
  }

  private drawLamps(g: Graphics, on: boolean, ends: readonly (readonly [number, number])[]): void {
    g.clear();
    ends.forEach(([x, y], i) => {
      const lit = on && this.flashing((i % 2) as 0 | 1);
      if (lit) g.circle(x, y, LAMP.r * 2.5).fill({ color: LAMP.red, alpha: 0.28 });
      g.circle(x, y, LAMP.r + 5).fill(STRIPES.ink);
      g.circle(x, y, LAMP.r).fill(lit ? LAMP.red : LAMP.off);
      if (lit) g.circle(x - 3, y - 4, LAMP.r * 0.4).fill({ color: 0xffffff, alpha: 0.85 });
    });
  }

  private drawArm(art: SignalArt, run: ExploreRun, inView: (from: number, to: number) => boolean): void {
    const { def } = art;
    art.post.visible = art.front.visible = inView(def.x - 6, def.x + 6);
    if (!art.front.visible) return;
    const { flashing, down } = run.signals.arm(def);
    art.arm.rotation = -(1 - down) * ARM_LIFTS;
    this.drawLamps(art.lamps, flashing, [[-24, -34], [24, -34]]);
    art.danger.visible = flashing && down < 1;
    art.danger.alpha = this.calm ? 0.7 : 0.55 + 0.45 * Math.sin(this.clock * LAMP.perSecond * Math.PI * 2);
  }

  private drawBridge({ def, pillars, front, lamps }: BridgeArt, tooTall: boolean, inView: (from: number, to: number) => boolean): void {
    pillars.visible = front.visible = inView(def.from - 2, def.to + 2);
    if (!front.visible) return;
    this.drawLamps(lamps, tooTall, [[-20, -LOW_BRIDGE.underside * PX - 20], [-20, -LOW_BRIDGE.underside * PX - 62]]);
  }

  /** A ring and a few sparks where something was hit. */
  private drawBursts(dt: number): void {
    this.bits.clear();
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i]!;
      burst.age += dt;
      const u = burst.age / BURST_LIFE;
      if (u >= 1) {
        this.bursts.splice(i, 1);
        continue;
      }
      const reach = this.calm ? 40 : 20 + 70 * u;
      this.bits.circle(burst.x, burst.y, reach).stroke({ color: 0xfff2b0, width: 9 * (1 - u), alpha: 1 - u });
      for (let s = 0; s < 8; s++) {
        const turn = (s * Math.PI) / 4 + 0.3;
        this.bits.moveTo(burst.x + Math.cos(turn) * reach * 0.6, burst.y + Math.sin(turn) * reach * 0.6).lineTo(burst.x + Math.cos(turn) * reach * 1.15, burst.y + Math.sin(turn) * reach * 1.15);
      }
      this.bits.stroke({ color: 0xffc928, width: 6, alpha: 1 - u, cap: 'round' });
    }
  }
}

/** A painted picture, placed by its own middle. */
function stamp({ texture, width, height, originX, originY }: Art): Sprite {
  const sprite = new Sprite(texture);
  sprite.setSize(width, height);
  sprite.position.set(-originX, -originY);
  return sprite;
}

/** Up onto the containers, or down off them: steel, with arrows pointing the way it goes. */
function rampPicture(up: boolean): Graphics {
  const half = (TRAIN.length.rampUp * PX) / 2;
  const tall = TRAIN.containers * PX;
  const [left, right] = up ? [0, -tall] : [-tall, 0];
  const g = new Graphics().poly([-half, 0, -half, left, half, right, half, 0]).fill(0x6b7695);
  g.poly([-half, left, half, right, half, right + 14, -half, left + 14]).fill(0xdfe5ef);
  g.poly([-half, left, half, right, half, right + 5, -half, left + 5]).fill(STRIPES.yellow);
  const topAt = (x: number) => left + ((x + half) / (half * 2)) * (right - left);
  for (let x = -half + 40; x < half; x += 52) if (topAt(x) < -26) g.moveTo(x, topAt(x) + 14).lineTo(x, 0);
  return g.stroke({ color: 0x3f4967, width: 6 });
}

/** What a still ramp stands on. */
function shortWagon(): Graphics {
  const long = TRAIN.length.rampDown * PX;
  const g = new Graphics().rect(-long / 2, 0, long, 24).fill(0x8a4a2c).rect(-long / 2, 0, long, 7).fill(0xd58a58);
  for (const x of [-long / 2 + 40, long / 2 - 40]) g.circle(x, RAIL_PX - WAGON_WHEEL.r, WAGON_WHEEL.r).fill(0x3a4259).circle(x, RAIL_PX - WAGON_WHEEL.r, 11).fill(0xaeb8ca);
  return g;
}

/** The goods lift: yellow-edged steel, and arrows on a board that say it goes up. */
function liftPicture(width: number): Container {
  const g = new Graphics();
  g.rect(-width / 2, 0, width, 30).fill(0x55607e).rect(-width / 2, 0, width, 9).fill(STRIPES.yellow);
  for (let x = -width / 2 + 10; x < width / 2 - 24; x += 48) g.poly([x, 9, x + 24, 9, x + 12, 30, x - 12, 30]);
  g.fill({ color: STRIPES.ink, alpha: 0.55 });
  const board = new Graphics().roundRect(-62, -238, 124, 96, 14).fill(STRIPES.ink).roundRect(-56, -232, 112, 84, 10).fill(0x2f7de1);
  for (const y of [-196, -166]) board.poly([-30, y, 0, y - 26, 30, y, 30, y + 11, 0, y - 13, -30, y + 11]);
  board.fill(0xffffff);
  board.rect(-5, -142, 10, 142).fill(0x55607e);
  const root = new Container();
  root.addChild(board, g);
  return root;
}

function drawSignal(def: LevelSignal): SignalArt {
  const at = { x: def.x * PX, y: -(def.y + SIGNAL.hinge) * PX };
  const post = new Container({ position: at });
  const foot = SIGNAL.hinge * PX + RAIL_PX + 14;
  post.addChild(
    new Graphics().rect(30, -70, 16, foot + 70).fill(0x3a4259).rect(30, -70, 5, foot + 70).fill(0x7a859c)
      .rect(-10, -8, 52, 14).fill(0x3a4259).roundRect(20, foot - 14, 36, 18, 4).fill(0x20263a),
  );
  const front = new Container({ position: at });
  const danger = new Graphics().roundRect(-SIGNAL.reach * PX * 0.55, 20, SIGNAL.reach * PX * 1.1, ARM.long - 10, 18).fill({ color: LAMP.red, alpha: 0.3 });
  const arm = new Graphics().roundRect(-ARM.width / 2 - 2, -14, ARM.width + 4, ARM.long + 4, 8).fill(STRIPES.ink);
  for (let i = 0; i * 34 < ARM.long - ARM.disc; i++) arm.rect(-ARM.width / 2, i * 34 - 10, ARM.width, 34).fill(i % 2 ? STRIPES.white : STRIPES.red);
  arm.circle(0, ARM.long - ARM.disc, ARM.disc + 3).fill(STRIPES.ink).circle(0, ARM.long - ARM.disc, ARM.disc).fill(STRIPES.red);
  arm.roundRect(-ARM.disc * 0.66, ARM.long - ARM.disc - 6, ARM.disc * 1.32, 12, 3).fill(STRIPES.white);
  arm.circle(0, 0, 13).fill(0xaeb8ca);
  const box = new Graphics().roundRect(-48, -58, 96, 48, 14).fill(STRIPES.ink);
  const lamps = new Graphics();
  front.addChild(danger, arm, box, lamps);
  return { def, post, front, arm, lamps, danger };
}

/** Stone and stripes, with its feet behind the trains and its deck in front of the cars. */
function drawLowBridge(def: LevelTunnel): BridgeArt {
  const at = { x: def.from * PX, y: -def.y * PX };
  const width = (def.to - def.from) * PX;
  const under = -LOW_BRIDGE.underside * PX;
  const pillars = new Graphics({ position: at });
  for (const x of [8, width - 62]) {
    pillars.rect(x, under, 54, RAIL_PX + 14 - under).fill(0x8f7a78).rect(x, under, 9, RAIL_PX + 14 - under).fill(0xc2aaa0);
    for (let y = under + 34; y < RAIL_PX; y += 34) pillars.moveTo(x, y).lineTo(x + 54, y);
  }
  pillars.stroke({ color: 0x5f4c50, width: 3, alpha: 0.6 });
  const deck = new Graphics().rect(0, under - 84, width, 84).fill(0xa38c86).rect(-10, under - 98, width + 20, 18).fill(0xd6c0b2);
  for (let y = under - 58; y < under - 24; y += 24) deck.moveTo(0, y).lineTo(width, y);
  deck.stroke({ color: 0x5f4c50, width: 3, alpha: 0.5 });
  deck.rect(0, under - 24, width, 24).fill(STRIPES.yellow);
  for (let x = 0; x < width - 20; x += 50) deck.poly([x + 14, under - 24, x + 38, under - 24, x + 24, under, x, under]);
  deck.fill(STRIPES.ink);
  const lamps = new Graphics();
  const box = new Graphics().roundRect(-40, under - 86, 40, 90, 12).fill(STRIPES.ink);
  const front = new Container({ position: at });
  front.addChild(deck, box, lamps);
  return { def, pillars, front, lamps };
}
