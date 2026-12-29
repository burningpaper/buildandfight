/**
 * Deep Sea's own things on screen, from the design's LevelSea artboard:
 * bubbles pouring out of each vent, streaks and bubbles along the currents,
 * jellyfish that glow and then zap, the sunken ship, seaweed and coral, and
 * the bubbles vehicles leave behind them.
 *
 * A jet that puffs dies away to nothing while it rests and stirs just before
 * it blows. A jellyfish's yellow ring closes in as it glows; when it has
 * closed, it zaps as far as the ring reached.
 *
 * With Reduce Motion on, everything stays where it is, but jets still fade in
 * and out and jellyfish still drift and glow, because those say when to go.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres so circles
 * stay round (see DustView).
 */
import { Container, Graphics, type GraphicsContext } from 'pixi.js';
import type { LevelCurrent, LevelData, LevelJelly, LevelJet, LevelPlant } from '../../../shared/level/types.ts';
import type { ExploreEvent, ExploreRun } from '../../../shared/sim/exploreRun.ts';
import { JELLY, JET, SPILL_M, jellyAt, jetStrength, type JellyState } from '../../../shared/sim/sea.ts';
import type { VehiclePose } from '../../../shared/sim/vehicle.ts';
import { hash } from './living/noise.ts';
import { JELLY_COLOURS, PX_PER_M, VENT_HEIGHT, coral, jellyBell, jellyTentacles, sunkenShip, vent, weed } from './seaArt.ts';

const CM = 100;
const { sin, cos, PI, max, min } = Math;
const TAU = PI * 2;
const BUBBLE = 0xdff8ff;
const GLOW = 0xfff3b0;
const ZAP = 0xffe95c;

/** Bubbles for every metre of a jet. */
const BUBBLES_PER_M = 11;
/** Jellyfish are drawn a little bigger than the artboard's. */
const JELLY_SIZE = 1.35;
/** How far seaweed leans in the swell, radians. */
const SWAY = 0.09;

/** Streaks along a current: how long, how far apart, metres. */
const DASH_M = 1.3;
const DASH_EVERY_M = 4.2;
const STREAK_EVERY_M = 1.5;

/** Bubbles behind a vehicle: how many a second at full speed or with the propeller turning, and at most how many there are at once. */
const TRAIL = { perSecond: 9, propellerPerSecond: 26, most: 40, life: 1.6, fullSpeed: 6 } as const;
/** The top part's blades are about this far above a vehicle's middle, metres. */
const BLADES_UP_M = 1.5;

/** The slice of world on screen, metres. */
interface View {
  left: number;
  width: number;
}

interface Bubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
}

interface JellyPicture {
  jelly: LevelJelly;
  root: Container;
  bell: Graphics;
  tentacles: Graphics;
}

/** A burst of sparks where a jellyfish zapped. */
interface Burst {
  x: number;
  y: number;
  age: number;
}
const BURST_SECONDS = 0.35;

export class SeaView {
  /** Behind the ground and the vehicles: everything that isn't dangerous. */
  readonly behind = new Container();
  /** In front of the vehicles: jellyfish, so nobody can miss one. */
  readonly front = new Container();
  private readonly water = new Graphics();
  private readonly trail = new Graphics();
  private readonly sparks = new Graphics();
  private readonly plants: { picture: Graphics; x: number }[] = [];
  private readonly jellies: JellyPicture[] = [];
  private readonly contexts: GraphicsContext[] = [];
  private readonly bubbles: Bubble[] = [];
  private readonly bursts: Burst[] = [];
  private clock = 0;
  private bubblesOwed = 0;

  constructor(
    readonly level: LevelData,
    readonly calm: boolean,
  ) {
    for (const g of [this.water, this.trail, this.sparks]) g.scale.set(1 / CM);
    const { sea } = level;
    if (sea) {
      this.addShip(level);
      this.addPlants(sea.plants);
      this.addVents(sea.jets);
    }
    this.behind.addChild(this.water, this.trail);
    this.front.addChild(this.sparks);
    for (const jelly of sea?.jellies ?? []) this.addJelly(jelly);
  }

  update(run: ExploreRun, dt: number, view: View): void {
    if (!this.calm) this.clock += dt;
    const { sea } = this.level;
    if (!sea) return;
    const seen = (from: number, to: number) => to > view.left - 2 && from < view.left + view.width + 2;
    const time = run.movers.time;
    this.swayPlants(seen);
    this.water.clear();
    for (const chest of this.level.chests) if (!run.isChestOpen(chest.id) && seen(chest.x, chest.x)) this.drawChestGlow(chest);
    for (const current of sea.currents) if (seen(current.from, current.to)) this.drawCurrent(current, view);
    for (const jet of sea.jets) if (seen(jet.x - jet.width, jet.x + jet.width)) this.drawJet(jet, jetStrength(jet, time));
    this.sparks.clear();
    for (const picture of this.jellies) this.moveJelly(picture, jellyAt(picture.jelly, time), seen);
    this.drawBursts(dt);
    if (!run.wrecked) this.leaveBubbles(run.car.pose(), dt);
    this.drawTrail(dt);
  }

  /** Bursts and splashes, as things happen. */
  show(event: ExploreEvent): void {
    if (event.type === 'jellyZapped') this.bursts.push({ x: event.x, y: event.y, age: 0 });
  }

  destroy(): void {
    this.behind.destroy({ children: true });
    this.front.destroy({ children: true });
    for (const context of this.contexts) context.destroy();
  }

  // ------------------------------------------------ setting it out

  private keep(context: GraphicsContext): GraphicsContext {
    this.contexts.push(context);
    return context;
  }

  private place(context: GraphicsContext, x: number, y: number, scale: number): Graphics {
    const picture = new Graphics(context);
    picture.position.set(x, -y);
    picture.scale.set(scale / PX_PER_M);
    this.behind.addChild(picture);
    return picture;
  }

  private addShip({ sea, chests }: LevelData): void {
    const { x, y, length } = sea!.ship;
    if (length === 0) return;
    const chest = chests.find((c) => c.y === y);
    const road = min(...sea!.jets.filter((jet) => jet.stopToRide).map((jet) => jet.y));
    this.place(this.keep(sunkenShip(length * PX_PER_M, (y - road) * PX_PER_M, ((chest?.x ?? x) - x) * PX_PER_M)), x, y, 1);
  }

  private addPlants(plants: readonly LevelPlant[]): void {
    const drawings = new Map<string, GraphicsContext>();
    for (const { kind, x, y, scale, colour } of plants) {
      const name = `${kind} ${colour}`;
      const drawing = drawings.get(name) ?? this.keep(kind === 'weed' ? weed() : coral(colour));
      drawings.set(name, drawing);
      const picture = this.place(drawing, x, y, scale);
      this.plants.push({ picture, x });
      if (kind === 'coral') picture.label = 'coral';
    }
  }

  private addVents(jets: readonly LevelJet[]): void {
    const cone = this.keep(vent());
    for (const { x, y } of jets) this.place(cone, x, y, 1);
  }

  private addJelly(jelly: LevelJelly): void {
    const colour = JELLY_COLOURS[jelly.colour];
    const root = new Container();
    const tentacles = new Graphics(this.keep(jellyTentacles(colour)));
    const bell = new Graphics(this.keep(jellyBell(colour)));
    root.scale.set(JELLY_SIZE / PX_PER_M);
    root.addChild(tentacles, bell);
    this.front.addChild(root);
    this.jellies.push({ jelly, root, bell, tentacles });
  }

  // ------------------------------------------------ every frame

  /** Weed sways in the swell; coral is stone, and doesn't. */
  private swayPlants(seen: (from: number, to: number) => boolean): void {
    for (const { picture, x } of this.plants) {
      picture.visible = seen(x - 1, x + 1);
      if (picture.visible && picture.label !== 'coral') picture.skew.x = sin(this.clock * 1.1 + x) * SWAY;
    }
  }

  private drawChestGlow({ x, y }: { x: number; y: number }): void {
    const pulse = sin(this.clock * 2.5) * 0.06;
    this.water.circle(x * CM, -(y + 0.6) * CM, (1.35 + pulse) * CM).fill({ color: GLOW, alpha: 0.3 });
    this.water.circle(x * CM, -(y + 0.6) * CM, (1 + pulse) * CM).fill({ color: GLOW, alpha: 0.3 });
  }

  /** Bubbles spreading as they rise. Weak, only the lowest few show; a jet that spills leans over at the top. */
  private drawJet(jet: LevelJet, strength: number): void {
    if (strength <= 0.01) return;
    const from = jet.y + VENT_HEIGHT / PX_PER_M;
    const height = jet.top - from;
    const count = Math.round(height * BUBBLES_PER_M);
    const reach = strength < 0.4 ? strength * 0.6 : 1;
    for (let i = 0; i < count; i++) {
      const up = (hash(i * 3.1 + jet.x) + (this.clock * JET.rise * (0.7 + 0.3 * hash(i))) / height) % 1;
      if (up > reach) continue;
      const y = from + up * height;
      const spread = 0.12 + min(1, up * 2.2) * jet.width * 0.36;
      const spill = (jet.spill ?? 0) * max(0, min(1, (y - (jet.top - SPILL_M - 1)) / SPILL_M));
      const x = jet.x + (hash(i * 7.7) - 0.5) * 2 * spread + sin(this.clock * 2 + i) * 0.12 + spill * hash(i * 5.3);
      const size = (0.1 + 0.24 * hash(i * 1.9) ** 2) * (0.7 + up * 0.5);
      const alpha = strength * min(1, up * 12) * min(1, (1 - up) * 6);
      this.drawBubble(this.water, x, y, size, alpha);
    }
  }

  private drawBubble(g: Graphics, x: number, y: number, size: number, alpha: number): void {
    if (alpha <= 0.02) return;
    g.circle(x * CM, -y * CM, size * CM).fill({ color: BUBBLE, alpha: alpha * 0.45 });
    g.circle((x - size * 0.32) * CM, -(y + size * 0.32) * CM, size * 0.28 * CM).fill({ color: 0xffffff, alpha: alpha * 0.9 });
  }

  /** Pale streaks sliding the way it pushes, each with a point on it so that's plain even standing still. */
  private drawCurrent({ from, to, low, high, push }: LevelCurrent, view: View): void {
    const g = this.water;
    const way = Math.sign(push);
    const flow = this.clock * push * 1.6;
    const left = max(from, view.left - 2);
    const right = min(to, view.left + view.width + 2);
    for (let y = low + 0.8, row = 0; y < high; y += STREAK_EVERY_M, row++) {
      const slide = flow * (0.85 + 0.3 * hash(row)) + row * 1.7;
      const first = Math.floor((left - slide) / DASH_EVERY_M);
      for (let i = first; ; i++) {
        const tail = i * DASH_EVERY_M + slide;
        if (tail > right) break;
        if (tail < from || tail + DASH_M > to) continue;
        const wave = (x: number) => -(y + sin(x * 0.5 + row) * 0.16) * CM;
        const tip = way > 0 ? tail + DASH_M : tail;
        const end = way > 0 ? tail : tail + DASH_M;
        g.moveTo(end * CM, wave(end)).lineTo(((tip + end) / 2) * CM, wave((tip + end) / 2)).lineTo(tip * CM, wave(tip));
        g.moveTo((tip - way * 0.28) * CM, wave(tip) - 20).lineTo(tip * CM, wave(tip)).lineTo((tip - way * 0.28) * CM, wave(tip) + 20);
      }
    }
    g.stroke({ color: 0xffffff, width: 0.09 * CM, alpha: 0.42, cap: 'round', join: 'round' });
  }

  private moveJelly({ root, bell, tentacles }: JellyPicture, state: JellyState, seen: (from: number, to: number) => boolean): void {
    const { x, y, phase, progress } = state;
    root.visible = seen(x - JELLY.reach, x + JELLY.reach);
    if (!root.visible) return;
    // Its middle is a little under the edge of its bell.
    root.position.set(x, -y - 0.15);
    const squeeze = sin(this.clock * 2.6 + x) * 0.07;
    bell.scale.set(1 + squeeze, 1 - squeeze);
    tentacles.skew.x = sin(this.clock * 1.7 + x) * 0.14;
    // Pale while it's safe, bright when it isn't.
    root.alpha = phase === 'calm' ? 0.82 : 1;
    if (phase === 'glowing') this.drawGlow(x, y, progress);
    if (phase === 'zapping') this.drawZap(x, y, progress);
  }

  /** Light filling the space it's going to zap, and a ring closing in to say when. */
  private drawGlow(x: number, y: number, progress: number): void {
    const g = this.sparks;
    const reach = JELLY.reach * CM;
    g.circle(x * CM, -y * CM, reach).fill({ color: ZAP, alpha: 0.1 + 0.22 * progress });
    g.circle(x * CM, -y * CM, reach * 0.55).fill({ color: 0xffffff, alpha: 0.12 + 0.25 * progress });
    g.circle(x * CM, -y * CM, reach * (1.7 - 0.7 * progress)).stroke({ color: ZAP, width: 6, alpha: 0.35 + 0.6 * progress });
  }

  private drawZap(x: number, y: number, progress: number): void {
    const g = this.sparks;
    const reach = JELLY.reach * CM;
    g.circle(x * CM, -y * CM, reach).fill({ color: ZAP, alpha: 0.42 * (1 - progress * 0.6) });
    // The bolts jump about while it zaps, and hold still for anyone who'd rather they did.
    const jump = this.calm ? 0 : Math.floor(progress * 4);
    for (let i = 0; i < 7; i++) {
      const turn = (i / 7) * TAU + jump * 0.9;
      for (const [k, off] of [[0.3, 0], [0.52, 0.22], [0.7, -0.2], [1, 0.05]] as const) {
        const px = x * CM + cos(turn + off) * reach * k;
        const py = -y * CM + sin(turn + off) * reach * k;
        if (k === 0.3) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
    }
    g.stroke({ color: 0xffffff, width: 9, join: 'round', cap: 'round' });
    g.circle(x * CM, -y * CM, reach).stroke({ color: ZAP, width: 8 });
  }

  /** A ring opening out from where it zapped. */
  private drawBursts(dt: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i]!;
      burst.age += dt;
      const t = burst.age / BURST_SECONDS;
      if (t >= 1) this.bursts.splice(i, 1);
      else if (!this.calm) this.sparks.circle(burst.x * CM, -burst.y * CM, JELLY.reach * (1 + t * 0.4) * CM).stroke({ color: ZAP, width: 10 * (1 - t), alpha: 1 - t });
    }
  }

  /** A few small bubbles behind a moving vehicle, and a stream of them under a turning propeller. */
  private leaveBubbles(pose: VehiclePose, dt: number): void {
    const speed = min(1, Math.hypot(pose.vx, pose.vy) / TRAIL.fullSpeed);
    const rate = (TRAIL.perSecond * speed + (pose.lifting ? TRAIL.propellerPerSecond : 0)) * (this.calm ? 0.25 : 1);
    this.bubblesOwed = min(3, this.bubblesOwed + rate * dt);
    while (this.bubblesOwed >= 1) {
      this.bubblesOwed -= 1;
      if (this.bubbles.length >= TRAIL.most) continue;
      this.bubbles.push(pose.lifting && Math.random() < 0.75 ? underBlades(pose) : behindVehicle(pose));
    }
  }

  private drawTrail(dt: number): void {
    this.trail.clear();
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const bubble = this.bubbles[i]!;
      bubble.age += dt;
      if (bubble.age > TRAIL.life) {
        this.bubbles.splice(i, 1);
        continue;
      }
      // Whatever sent it off soon wears out, and then it floats up like any bubble.
      const fade = max(0, 1 - 2.5 * dt);
      bubble.vx *= fade;
      bubble.vy = bubble.vy * fade + 1.3 * (1 - fade);
      bubble.x += bubble.vx * dt;
      bubble.y += bubble.vy * dt;
      this.drawBubble(this.trail, bubble.x, bubble.y, bubble.size, 1 - bubble.age / TRAIL.life);
    }
  }
}

const bubbleSize = () => 0.06 + Math.random() * 0.1;

function behindVehicle({ x, y, vx }: VehiclePose): Bubble {
  const back = vx < 0 ? 1 : -1;
  return { x: x + back * (1.2 + Math.random() * 0.4), y: y - 0.1 + Math.random() * 0.4, vx: back * Math.random(), vy: 0.4, size: bubbleSize(), age: 0 };
}

/** The blades push the water down, so that's where the bubbles go first. */
function underBlades({ x, y, angle, vx }: VehiclePose): Bubble {
  const along = (Math.random() - 0.5) * 2.4;
  return {
    x: x - sin(angle) * BLADES_UP_M + cos(angle) * along,
    y: y + cos(angle) * BLADES_UP_M + sin(angle) * along,
    vx: vx * 0.4 + along * 0.5,
    vy: -2.4 - Math.random(),
    size: bubbleSize(),
    age: 0,
  };
}
