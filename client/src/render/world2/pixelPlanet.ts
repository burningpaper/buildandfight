/**
 * Pixel Planet's own things on screen: pink platforms, spring blocks with
 * arrows over them, power-up boxes, and what came out of the boxes.
 *
 * A box you can use is bright blue, glows, bobs up and down and shows what's
 * in it. One you've used is grey, still and empty. They're my own: a friend
 * may have used a box that's still blue here, and I can have my go too. What
 * a friend got does show, as the same glow and the same meter over their
 * vehicle.
 *
 * Sparkles hang along the way a spring throws you, so you can see where it
 * goes before you get on it.
 *
 * With Reduce Motion on, nothing bobs, spins or twinkles. World layer
 * coordinates: metres, y down. Drawn in centimetres (see space.ts).
 */
import { Container } from 'pixi.js';
import type { LevelData } from '../../../../shared/level/types.ts';
import { noPixels, type LevelPixels, type PixelBox, type PixelSpring, type Power } from '../../../../shared/level/sections/pixels.ts';
import { heightToGo } from '../../../../shared/sim/arc.ts';
import type { ExploreEvent, ExploreRun } from '../../../../shared/sim/exploreRun.ts';
import { PixelPlanet, SPRING, powerFor } from '../../../../shared/sim/twists/pixelPlanet.ts';
import { LiveLayer } from '../living/live.ts';
import { CM, inSight, type View } from '../space.ts';
import type { MakePlaceView, PlaceView, SeenVehicle } from '../placeViews.ts';
import { COIN, SPARKLE, tracePixels, type PixelPicture } from './pixelArt.ts';
import { POWER_LOOKS, SpringArt, drawBox, drawPlatform, type BoxArt } from './pixelPieces.ts';

const SPARKLES = { each: 6, colour: 0x7df3ff, edge: 0x1fa8d8, dot: 8, backAfter: 4, reach: 1.3 } as const;
/** How a spring's plate goes: straight up, then back, trembling. Centimetres and seconds. */
const SPROING = { out: 62, seconds: 0.55 } as const;
/** A bumped box jumps, metres and seconds. */
const BUMP = { up: 0.35, seconds: 0.25 } as const;
const BIT_GRAVITY = 14;
const BURST = { count: 14, seconds: 0.7 } as const;
const SHOWER = { count: 26, seconds: 1.7 } as const;
const PRIZE = { rises: 1.5, seconds: 0.8 } as const;
/** The meter over whoever has a power: this many blocks, and how high over their middle. Centimetres. */
const METER = { blocks: 6, wide: 17, tall: 15, gap: 4, up: 195, row: 34 } as const;

const isPower = (what: string): what is Power => what in POWER_LOOKS;

/** A dot or a coin flying out of a box. Metres, y down. */
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  lasts: number;
  colour: number;
  picture?: PixelPicture;
}

interface Sparkle {
  x: number;
  y: number;
  /** Seconds until it's back. */
  gone: number;
}

interface BoxSeen {
  box: PixelBox;
  power: Power;
  art: BoxArt;
  /** Seconds since it was bumped. */
  bumped: number;
}

class PixelPlanetView implements PlaceView {
  readonly dressing = { under: new Container(), over: new Container() };
  readonly front = new Container();
  private readonly platforms: { from: number; to: number; art: Container }[];
  private readonly springs: { art: SpringArt; since: number }[];
  /** Made on the first frame: what's in some of them depends on what I'm driving. */
  private boxes: BoxSeen[] | null = null;
  private readonly boxArt = new Container();
  private sparkles: Sparkle[] | null = null;
  private readonly glows = new LiveLayer();
  private readonly dots = new LiveLayer();
  private readonly auras = new LiveLayer();
  private readonly pixels: LevelPixels;
  private bits: Bit[] = [];
  private prizes: { power: Power; x: number; y: number; age: number }[] = [];
  private clock = 0;

  constructor(
    level: LevelData,
    private readonly calm: boolean,
  ) {
    const pixels = (this.pixels = level.pixels ?? noPixels());
    this.platforms = pixels.platforms.map((p) => ({ from: p.from, to: p.to, art: drawPlatform(p) }));
    this.springs = pixels.springs.map((spring) => ({ art: new SpringArt(spring), since: SPROING.seconds }));
    for (const { root } of [this.glows, this.dots, this.auras]) root.scale.set(1 / CM);
    this.dressing.over.addChild(...this.platforms.map(({ art }) => art), ...this.springs.map(({ art }) => art.root), this.glows.root, this.boxArt);
    this.front.addChild(this.auras.root, this.dots.root);
  }

  update(run: ExploreRun, dt: number, view: View, vehicles: readonly SeenVehicle[]): void {
    if (!this.calm) this.clock += dt;
    this.glows.begin();
    this.dots.begin();
    this.auras.begin();
    for (const { from, to, art } of this.platforms) art.visible = inSight(view, from, to);
    for (const spring of this.springs) this.updateSpring(spring, dt, view);
    for (const box of (this.boxes ??= this.makeBoxes(run))) this.updateBox(box, run, dt, view);
    this.updateSparkles(run, dt, view, vehicles);
    this.updateBits(dt);
    this.updatePrizes(dt);
    this.showPowers(run);
  }

  show(event: ExploreEvent): void {
    if (event.type !== 'twist') return;
    const spring = this.springs.find(({ art }) => event.what === 'spring' && art.spring.id === event.id);
    if (spring) spring.since = 0;
    const seen = this.boxes?.find(({ box }) => box.id === event.id);
    if (!seen || !isPower(event.what)) return;
    seen.bumped = 0;
    this.prizes.push({ power: event.what, x: event.x, y: -event.y, age: 0 });
    this.burst(event.what, event.x, -event.y);
  }

  // ---------------------------------------------------------------- springs and boxes

  private updateSpring(spring: { art: SpringArt; since: number }, dt: number, view: View): void {
    const { art } = spring;
    spring.since += dt;
    art.root.visible = inSight(view, art.spring.from, art.spring.to);
    if (!art.root.visible) return;
    const left = Math.max(0, 1 - spring.since / SPROING.seconds);
    art.show(SPROING.out * left * Math.abs(Math.cos(spring.since * 16)), Math.floor(this.clock * 4) % 3);
  }

  private makeBoxes(run: ExploreRun): BoxSeen[] {
    const boxes = this.pixels.boxes.map((box) => {
      const power = powerFor(box, run.car.build);
      return { box, power, art: drawBox(power), bumped: BUMP.seconds };
    });
    this.boxArt.addChild(...boxes.map(({ art }) => art.root));
    return boxes;
  }

  private updateBox(seen: BoxSeen, run: ExploreRun, dt: number, view: View): void {
    const { box, power, art } = seen;
    seen.bumped += dt;
    art.root.visible = inSight(view, box.x);
    if (!art.root.visible) return;
    const used = run.twist instanceof PixelPlanet && run.twist.used.has(box.id);
    art.full.visible = !used;
    art.empty.visible = used;
    const jump = seen.bumped < BUMP.seconds ? Math.sin((seen.bumped / BUMP.seconds) * Math.PI) * BUMP.up : 0;
    // In steps, as it would in an old game.
    const bob = used ? 0 : Math.round(Math.sin(this.clock * 3 + box.x) * 2) * 0.05;
    art.root.position.set(box.x, -box.y - jump - bob);
    if (!used) this.glows.glow(box.x * CM, -(box.y + bob) * CM, 150, POWER_LOOKS[power].colour, 0.5 + 0.12 * Math.sin(this.clock * 3));
  }

  // ---------------------------------------------------------------- sparkles

  private updateSparkles(run: ExploreRun, dt: number, view: View, vehicles: readonly SeenVehicle[]): void {
    for (const sparkle of (this.sparkles ??= this.pixels.springs.flatMap((spring) => sparklesAlong(spring, this.pixels.boxes, run.tuning.gravity)))) {
      sparkle.gone = Math.max(0, sparkle.gone - dt);
      if (sparkle.gone > 0 || !inSight(view, sparkle.x)) continue;
      if (vehicles.some(({ pose }) => Math.hypot(pose.x - sparkle.x, pose.y - sparkle.y) < SPARKLES.reach)) this.takeSparkle(sparkle);
      else this.drawSparkle(sparkle);
    }
  }

  private drawSparkle({ x, y }: Sparkle): void {
    const turn = [1, 0.7, 0.3, 0.7][Math.floor(this.clock * 7 + x) % 4]!;
    tracePixels(this.glows.g, SPARKLE, x * CM, -y * CM, SPARKLES.dot, turn).fill(SPARKLES.edge);
    this.glows.g.rect(x * CM - 10 * turn, -y * CM - 10, 20 * turn, 20).fill(0xbff6ff);
  }

  private takeSparkle(sparkle: Sparkle): void {
    sparkle.gone = SPARKLES.backAfter;
    for (let i = 0; i < 4; i++) this.throwBit(sparkle.x, -sparkle.y, (i / 4 + 0.125) * Math.PI * 2, 2.5, 0.35, SPARKLES.colour);
  }

  // ---------------------------------------------------------------- what comes out of a box

  private burst(power: Power, x: number, y: number): void {
    const { colour } = POWER_LOOKS[power];
    for (let i = 0; i < BURST.count; i++) this.throwBit(x, y, (i / BURST.count) * Math.PI * 2, 4 + (i % 3) * 1.5, BURST.seconds, colour);
    if (power !== 'coins') return;
    for (let i = 0; i < SHOWER.count; i++) this.throwBit(x, y - 0.5, -Math.PI / 2 + ((i % 9) / 8 - 0.5) * 1.5, 5 + (i % 5) * 1.3, SHOWER.seconds, colour, COIN);
  }

  private throwBit(x: number, y: number, turn: number, speed: number, lasts: number, colour: number, picture?: PixelPicture): void {
    this.bits.push({ x, y, vx: Math.cos(turn) * speed, vy: Math.sin(turn) * speed, age: 0, lasts, colour, picture });
  }

  private updateBits(dt: number): void {
    this.bits = this.bits.filter((bit) => (bit.age += dt) < bit.lasts);
    for (const bit of this.bits) {
      bit.vy += BIT_GRAVITY * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      const alpha = Math.min(1, 3 * (1 - bit.age / bit.lasts));
      const { g } = this.dots;
      if (bit.picture) tracePixels(g, bit.picture, bit.x * CM, bit.y * CM, 6, Math.max(0.2, Math.abs(Math.cos(bit.age * 9 + bit.vx)))).fill({ color: bit.colour, alpha });
      else g.rect(bit.x * CM - 7, bit.y * CM - 7, 14, 14).fill({ color: bit.colour, alpha });
    }
  }

  /** What was in the box goes up out of it, so you see what you got. */
  private updatePrizes(dt: number): void {
    this.prizes = this.prizes.filter((prize) => (prize.age += dt) < PRIZE.seconds);
    for (const { power, x, y, age } of this.prizes) {
      const { picture, colour, dot } = POWER_LOOKS[power];
      const share = age / PRIZE.seconds;
      const up = y - 0.6 - PRIZE.rises * Math.sin((share * Math.PI) / 2);
      tracePixels(this.dots.g, picture, x * CM, up * CM, dot * 1.7).fill({ color: colour, alpha: Math.min(1, 3 * (1 - share)) });
    }
  }

  // ---------------------------------------------------------------- who has a power

  private showPowers(run: ExploreRun): void {
    if (!(run.twist instanceof PixelPlanet)) return;
    if (!run.wrecked) this.showPower(run.car.at(), run.twist.says());
    for (const friend of run.partners) if (friend.alive()) this.showPower(friend, friend.twist ?? []);
  }

  private showPower({ x, y }: { x: number; y: number }, [quick = 0, safe = 0]: readonly number[]): void {
    const [cx, cy] = [x * CM, -y * CM];
    if (safe > 0) this.starShield(cx, cy);
    if (quick > 0) this.auras.glow(cx, cy, 210, POWER_LOOKS.bolt.colour, 0.4);
    const rows = [['bolt', quick], ['star', safe]] as const;
    rows.filter(([, left]) => left > 0).forEach(([power, left], i) => this.meter(power, left, cx, cy - METER.up - i * METER.row));
  }

  /** Nothing can hurt you: a ring of dots in all the colours, going round you. */
  private starShield(cx: number, cy: number): void {
    const colours = [0xff5f8a, 0xffe45c, 0xb6f22e, 0x7df3ff] as const;
    this.auras.glow(cx, cy, 260, colours[Math.floor(this.clock * 8) % colours.length]!, 0.5);
    const { g } = this.auras;
    g.ellipse(cx, cy, 190, 136).fill({ color: 0xffffff, alpha: 0.12 }).stroke({ color: 0xffffff, width: 7, alpha: 0.8 });
    for (let i = 0; i < 16; i++) {
      const turn = (i / 16) * Math.PI * 2 + this.clock * 2.5;
      const [x, y] = [cx + Math.cos(turn) * 190, cy + Math.sin(turn) * 136];
      g.rect(x - 16, y - 16, 32, 32).fill(0x2a0f4a).rect(x - 11, y - 11, 22, 22).fill(colours[i % colours.length]!);
    }
  }

  /** The power's picture, and blocks that go out one by one. */
  private meter(power: Power, left: number, cx: number, cy: number): void {
    const { g } = this.auras;
    const { picture, colour } = POWER_LOOKS[power];
    const every = METER.wide + METER.gap;
    const start = cx - (METER.blocks * every) / 2 + 14;
    g.rect(start - 44, cy - 15, METER.blocks * every + 50, 30).fill({ color: 0x0a1030, alpha: 0.75 });
    tracePixels(g, picture, start - 23, cy, 3.6).fill(colour);
    const lit = Math.ceil(left * METER.blocks);
    for (let i = 0; i < METER.blocks; i++) g.rect(start + i * every, cy - METER.tall / 2, METER.wide, METER.tall).fill({ color: colour, alpha: i < lit ? 1 : 0.2 });
  }
}

/** Where sparkles hang on the way a spring throws you to the right, leaving room round its box. */
function sparklesAlong({ from, to, y, right, ahead }: PixelSpring, boxes: readonly PixelBox[], gravity: number): Sparkle[] {
  const box = boxes.find(({ id }) => id === ahead);
  const start = (from + to) / 2;
  const [endX, endY] = right;
  const rise = endY - y;
  const high = box ? box.y - y - 1 : Math.max(SPRING.leastM, rise + SPRING.overEdgeM, heightToGo(endX - start, rise, gravity, SPRING.mostAlong));
  const up = Math.sqrt(2 * gravity * high);
  const seconds = (up + Math.sqrt(Math.max(0, up * up - 2 * gravity * rise))) / gravity;
  return Array.from({ length: SPARKLES.each }, (_, i) => {
    const t = (seconds * (i + 1)) / (SPARKLES.each + 1);
    return { x: start + ((endX - start) * t) / seconds, y: y + 1 + up * t - (gravity * t * t) / 2, gone: 0 };
  }).filter((sparkle) => !box || Math.hypot(sparkle.x - box.x, sparkle.y - box.y) > 1.2);
}

export const pixelPlanetView: MakePlaceView | null = (level, calm) => new PixelPlanetView(level, calm);
