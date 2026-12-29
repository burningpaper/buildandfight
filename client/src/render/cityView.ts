/**
 * Skyscraper Site: the half-built tower itself (its girder floors and the
 * pillars between them), and everything on it that moves: lifts, girders on
 * cables, the crane's hooks and the wrecking balls. The look is the design's
 * "LevelCity" screen: orange girders with zigzags, yellow crane, red platform.
 *
 * Pictures say what to do, without a word. Boards with arrows show which way
 * a floor goes. A lift stands on rails with arrows up. And under every
 * wrecking ball, the floor is painted with warning stripes as far as the ball
 * can hit you, and its shadow slides over them.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres so circles
 * stay round (see DustView).
 */
import { Container, FillGradient, Graphics } from 'pixi.js';
import type { GroundPoint } from '../../../shared/level/features.ts';
import { storeyAt, type LevelTower } from '../../../shared/level/tower.ts';
import type { LevelChain, LevelData, LevelMover, LevelWreckingBall } from '../../../shared/level/types.ts';
import type { ExploreEvent, ExploreRun } from '../../../shared/sim/exploreRun.ts';
import { motionAt, type Mover } from '../../../shared/sim/movers.ts';
import { topAt } from '../../../shared/sim/pillars.ts';
import { ballReach } from '../../../shared/sim/wreckingBalls.ts';

const CM = 100;
/** Sizes in metres. */
const SLAB_M = 0.46;
const PILLAR = { wide: 0.4, every: 15.5, fromEdge: 1.2 } as const;
const BOARD = { every: 31, up: 4.6, half: 1.05, tall: 0.62 } as const;
/** The posts of the outer walls, and how thick a crane's arm is. */
const WALL_M = 0.7;
const BACKSTOP_M = 0.3;
const JIB_M = 0.9;

const GIRDER = { face: 0xe8833a, top: 0xffc492, bottom: 0xffb877, zigzag: 0x8d3f12, rivet: 0x5a2408 };
const RED = { face: 0xd8433f, top: 0xffa79a, bottom: 0xff9184, zigzag: 0x7d1719, rivet: 0x4e0c10 };
const CRANE = { face: 0xffc928, top: 0xfff0a8, bottom: 0xffe27a, zigzag: 0xb97a00, rivet: 0x7a4f00 };
type Paint = typeof GIRDER;
const POST = { face: 0xb85c20, light: 0xffab66, dark: 0x7d3a12 } as const;
const CABLE = 0x20263a;
const STRIPE = { light: 0xffc928, dark: 0x2a1d3f } as const;
const LAMP = 0xff4b5c;
const CONE = { face: 0xff7a1a, band: 0xffffff, foot: 0xd45a08 } as const;
const BOARD_LOOK = { face: 0xffc928, edge: 0x7a4f00, arrow: 0x2a1d3f } as const;

const DARK = new FillGradient({
  start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
  colorStops: [{ offset: 0, color: '#8b96ad' }, { offset: 0.4, color: '#454e63' }, { offset: 1, color: '#1d2231' }],
});

/** The motion marks behind a ball: how far back along its swing, seconds. */
const TRAIL_S = [0.09, 0.17, 0.25];
const BURST_S = 0.45;

interface View {
  left: number;
  width: number;
}

interface MoverArt {
  def: LevelMover;
  body: Container;
  cable: Graphics;
  /** The height its cable hangs from. */
  roof: number;
}

interface BallArt {
  ball: LevelWreckingBall;
  body: Container;
  floor: number;
}

export class CityView {
  /** Drawn behind the ground, and in front of the vehicles. */
  readonly behind = new Container();
  readonly front = new Container();
  /** One drawing for each floor, so the ones out of sight cost nothing. */
  private readonly floors: Container[];
  private readonly movers: MoverArt[];
  private readonly balls: BallArt[];
  private readonly shadows = new Graphics();
  private readonly trails = new Graphics();
  private readonly lamps = new Graphics();
  private readonly bursts: { x: number; y: number; age: number }[] = [];
  private readonly tower: LevelTower;
  private clock = 0;

  constructor(
    readonly level: LevelData,
    readonly calm: boolean,
  ) {
    if (!level.tower) throw new Error(`${level.id} has no tower to draw`);
    this.tower = level.tower;
    this.floors = this.tower.ways.map((_, floor) => this.drawFloor(floor));
    const [cables, below, above] = [new Container(), new Container(), new Container()];
    this.movers = (level.movers ?? []).map((def) => this.drawMover(def, cables, def.look === 'crane' ? below : above));
    this.behind.addChild(this.drawFrame(), cables, below, ...this.floors, above, this.shadows, this.lamps);
    this.balls = (level.wreckingBalls ?? []).map((ball) => this.drawBall(ball));
    this.front.addChild(this.trails, ...this.balls.map((art) => art.body));
    for (const layer of [this.behind, this.front]) layer.scale.set(1 / CM);
  }

  update(run: ExploreRun, dt: number, view: View): void {
    this.clock += dt;
    const { y } = run.car.pose();
    const here = storeyAt(this.tower, y);
    this.floors.forEach((floor, i) => (floor.visible = Math.abs(i - here) <= 1));
    for (const [i, art] of this.movers.entries()) this.placeMover(art, run.movers.movers[i]!, y, view);
    this.swingBalls(run.movers.time, y, view, dt);
    this.blink(y);
  }

  show(event: ExploreEvent): void {
    if (event.type === 'wreckingBallHit') this.bursts.push({ x: event.x, y: event.y, age: 0 });
  }

  destroy(): void {
    this.behind.destroy({ children: true });
    this.front.destroy({ children: true });
  }

  // ---------------------------------------------------------------- what stands still

  /** The outer posts, and the cranes. */
  private drawFrame(): Graphics {
    const g = new Graphics();
    const { storey, ways, cranes } = this.tower;
    for (const [[x, foot], [, head]] of this.level.walls) {
      // Not an outer wall: the plate you ride up against.
      if (x > this.level.bounds.left && x < this.level.bounds.right) {
        post(g, (x - BACKSTOP_M) * CM, -head * CM, BACKSTOP_M * CM, (head - foot) * CM);
        continue;
      }
      const out = x < 0 ? -1 : 1;
      const left = (out < 0 ? x - WALL_M : x) * CM;
      post(g, left, -(ways.length + 1) * storey * CM, WALL_M * CM, (ways.length + 1) * storey * CM);
    }
    for (const { x, y, height, left, right } of cranes) {
      const top = -(y + height) * CM;
      mast(g, x * CM, top, height * CM);
      truss(g, [(x - left) * CM, top], [(x + right) * CM, top], JIB_M * CM, CRANE);
      // Stays, from the peak out to the arm.
      const peak = top - 3 * CM;
      truss(g, [(x - 0.5) * CM, peak], [(x + 0.5) * CM, peak], 0.3 * CM, CRANE);
      for (const end of [x - left * 0.8, x + right * 0.75]) g.moveTo(x * CM, peak).lineTo(end * CM, top).stroke({ color: 0x4a5368, width: 9 });
      g.moveTo(x * CM, peak).lineTo(x * CM, top).stroke({ color: CRANE.zigzag, width: 26 });
      // The weight on the short end.
      g.roundRect((x - left) * CM, top + JIB_M * CM, 2.4 * CM, 1.5 * CM, 14).fill(0x4a5368);
      cab(g, (x + 0.9) * CM, top + JIB_M * CM);
    }
    return g;
  }

  private drawFloor(floor: number): Container {
    const g = new Graphics();
    const { storey, ways, cones, span } = this.tower;
    const base = floor * storey;
    const mine = (y: number) => y >= base - 1 && y < base + storey - 1;
    const decks = this.level.chains.filter((chain) => !chain.id.startsWith('wall') && mine(chain.points.at(-1)![1]));
    this.drawPillars(g, base, floor === ways.length - 1);
    if (floor < ways.length - 1) this.drawLiftRails(g, ways[floor] === 1 ? span : 0, base);
    for (const ball of this.level.wreckingBalls ?? []) if (mine(ball.motion.pivot[1] - ball.motion.length)) hook(g, ball.motion.pivot, this.roofOver(ball.motion.pivot));
    for (const deck of decks) if (deck.oneWay) slab(g, deck, GIRDER);
    for (const ball of this.level.wreckingBalls ?? []) if (mine(ball.motion.pivot[1] - ball.motion.length)) this.paintStripes(g, ball);
    for (const [x, y] of cones) if (mine(y)) cone(g, x * CM, -y * CM);
    this.hangBoards(g, base, ways[floor]!);
    const root = new Container();
    root.addChild(g);
    return root;
  }

  /** Pillars, from this floor to the next, wherever there is floor to stand on both of them. */
  private drawPillars(g: Graphics, base: number, top: boolean): void {
    if (top) return;
    const { storey } = this.tower;
    const [first, last] = [this.level.bounds.left + 5, this.level.bounds.right - 3];
    for (let x = first; x < last; x += PILLAR.every) {
      const foot = this.deckAt(x, base);
      const head = this.deckAt(x, base + storey);
      if (foot === null || head === null) continue;
      post(g, (x - PILLAR.wide / 2) * CM, -head * CM, PILLAR.wide * CM, (head - foot) * CM);
    }
  }

  /** The highest deck of the floor at `base`, at `x`, if it goes on for a bit on both sides. */
  private deckAt(x: number, base: number): number | null {
    const heights = [x - PILLAR.fromEdge, x, x + PILLAR.fromEdge].map((at) => deckHeight(this.level.chains, at, base));
    return heights.includes(null) ? null : heights[1]!;
  }

  /** What a cable at (x, y) hangs from: a crane's arm, or the floor above. */
  private roofOver([x, y]: GroundPoint): number {
    const crane = this.tower.cranes.find((c) => x > c.x - c.left && x < c.x + c.right && y > c.y && y < c.y + c.height);
    return crane ? crane.y + crane.height : (storeyAt(this.tower, y) + 1) * this.tower.storey - SLAB_M;
  }

  private drawLiftRails(g: Graphics, x: number, base: number): void {
    const { storey } = this.tower;
    for (const side of [-1, 1]) g.rect((x + side * 3.6) * CM - 7, -(base + storey) * CM, 14, storey * CM).fill({ color: CABLE, alpha: 0.75 });
    for (let up = 2; up < storey - 1.5; up += 1.7) chevron(g, x * CM, -(base + up) * CM, 62, 'up', { color: CRANE.face, alpha: 0.5 });
  }

  /** Black and yellow, as far as the ball can hit you. */
  private paintStripes(g: Graphics, ball: LevelWreckingBall): void {
    const { pivot, length } = ball.motion;
    // Up at the ends of its swing it goes right over a car.
    const reach = Math.min(ballReach(ball), HITS_WITHIN_M);
    const y = -(pivot[1] - length - clearOfFloor(ball)) * CM;
    const [from, to] = [(pivot[0] - reach) * CM, (pivot[0] + reach) * CM];
    g.rect(from, y - 3, to - from, 17).fill(STRIPE.dark);
    for (let x = from; x < to - 20; x += 62) g.poly([x + 10, y - 3, x + 41, y - 3, x + 31, y + 14, x, y + 14]).fill(STRIPE.light);
  }

  private hangBoards(g: Graphics, base: number, way: 1 | -1): void {
    for (let x = 16; x < this.tower.span; x += BOARD.every) {
      if (this.deckAt(x, base) === null) continue;
      const y = -(this.deckAt(x, base)! + BOARD.up) * CM;
      const [w, h] = [BOARD.half * CM, BOARD.tall * CM];
      const roof = base === (this.tower.ways.length - 1) * this.tower.storey ? null : -(base + this.tower.storey - SLAB_M) * CM;
      // Up on the roof there's nothing to hang it from.
      for (const side of [-0.6, 0.6]) g.moveTo(x * CM + side * w, roof ?? y + h + BOARD.up * CM).lineTo(x * CM + side * w, y).stroke({ color: CABLE, width: 6 });
      g.roundRect(x * CM - w, y - h, w * 2, h * 2, 16).fill(BOARD_LOOK.face).stroke({ color: BOARD_LOOK.edge, width: 7 });
      for (const at of [-0.5, 0, 0.5]) chevron(g, x * CM + at * w, y, 30, way === 1 ? 'right' : 'left', { color: BOARD_LOOK.arrow, alpha: 1 }, 15);
    }
  }

  // ---------------------------------------------------------------- what moves

  private drawMover(def: LevelMover, cables: Container, bodies: Container): MoverArt {
    const body = new Container();
    const g = new Graphics();
    const half = def.top.at(-1)![0];
    const deck: LevelChain = { id: def.id, points: [[-half, 0], [half, 0]] };
    if (def.look === 'lift') {
      slab(g, deck, CRANE);
      for (const side of [-1, 1]) g.roundRect(side * half * CM - 9, -0.55 * CM, 18, 0.55 * CM, 6).fill(CRANE.zigzag);
      chevron(g, 0, SLAB_M * CM * 0.55, 34, 'up', { color: 0x2a1d3f, alpha: 1 }, 13);
    } else {
      slab(g, deck, def.look === 'crane' ? CRANE : RED);
    }
    body.addChild(g);
    const cable = new Graphics();
    cables.addChild(cable);
    bodies.addChild(body);
    const from: GroundPoint = def.motion.kind === 'swing' ? def.motion.pivot : [motionAt(def.motion, 0).x, motionAt(def.motion, 0).y + 2];
    return { def, body, cable, roof: this.roofOver(from) };
  }

  private placeMover({ def, body, cable, roof }: MoverArt, mover: Mover, carY: number, view: View): void {
    const half = def.top.at(-1)![0];
    const seen = Math.abs(mover.y - carY) < 14 && mover.x + half > view.left - 1 && mover.x - half < view.left + view.width + 1;
    body.visible = seen;
    cable.visible = seen;
    if (!seen) return;
    body.position.set(mover.x * CM, -mover.y * CM);
    cable.clear();
    if (def.look === 'lift') return;
    const [x, y] = [mover.x * CM, -mover.y * CM];
    if (def.motion.kind === 'swing') {
      const [px, py] = [def.motion.pivot[0] * CM, -def.motion.pivot[1] * CM];
      cable.moveTo(px, -roof * CM).lineTo(px, py).stroke({ color: CABLE, width: 14 });
      this.sling(cable, px, py, x, y, half, 1);
      return;
    }
    // A hook that's on its way under a deck fades out, rather than sliding through it.
    const showing = def.look === 'crane' ? this.inTheOpen(mover, half) : 1;
    body.alpha = 1;
    if (showing <= 0) return;
    cable.roundRect(x - 44, -roof * CM, 88, 24, 8).fill({ color: CRANE.zigzag, alpha: showing });
    this.sling(cable, x, -roof * CM + 20, x, y, half, showing);
  }

  /** One cable down to a ring, and two from there to the ends of the platform. */
  private sling(g: Graphics, fromX: number, fromY: number, x: number, y: number, half: number, alpha: number): void {
    const ringAt = 1 - 340 / Math.max(400, Math.hypot(x - fromX, y - fromY));
    const [ringX, ringY] = [fromX + (x - fromX) * ringAt, fromY + (y - fromY) * ringAt];
    g.moveTo(fromX, fromY).lineTo(ringX, ringY).stroke({ color: CABLE, width: 8, alpha });
    for (const side of [-1, 1]) g.moveTo(ringX, ringY).lineTo(x + side * half * 0.86 * CM, y).stroke({ color: CABLE, width: 6, alpha });
    g.circle(ringX, ringY, 13).fill({ color: 0x8a94a9, alpha }).stroke({ color: CABLE, width: 5, alpha });
  }

  /** How much of a platform is over the gap: 0 to 1. */
  private inTheOpen({ x, y }: Mover, half: number): number {
    const over = [-0.7, 0, 0.7].filter((at) => deckHeight(this.level.chains, x + at * half, y) !== null);
    return over.length === 0 ? 1 : over.length === 3 ? 0 : 0.5;
  }

  private drawBall(ball: LevelWreckingBall): BallArt {
    const r = ball.radius * CM;
    const g = new Graphics();
    g.roundRect(-16, -r - 26, 32, 40, 8).fill(0x4a5368);
    g.circle(0, 0, r).fill(DARK).stroke({ color: 0x20263a, width: 6 });
    g.ellipse(-r * 0.32, -r * 0.42, r * 0.3, r * 0.18).fill({ color: 0xffffff, alpha: 0.45 });
    g.arc(0, 0, r * 0.72, 0.5, 2.2).stroke({ color: 0x8a94a9, width: 7, alpha: 0.7, cap: 'round' });
    const body = new Container();
    body.addChild(g);
    return { ball, body, floor: ball.motion.pivot[1] - ball.motion.length - clearOfFloor(ball) };
  }

  private swingBalls(time: number, carY: number, view: View, dt: number): void {
    this.shadows.clear();
    this.trails.clear();
    for (const { ball, body, floor } of this.balls) {
      const at = motionAt(ball.motion, time);
      body.visible = Math.abs(floor - carY) < 14 && at.x > view.left - 4 && at.x < view.left + view.width + 4;
      if (!body.visible) continue;
      const [px, py] = ball.motion.pivot;
      body.position.set(at.x * CM, -at.y * CM);
      body.rotation = -Math.atan2(at.x - px, py - at.y);
      const g = this.trails;
      g.moveTo(px * CM, -py * CM).lineTo(at.x * CM, -at.y * CM).stroke({ color: CABLE, width: 11 });
      this.drawTrail(ball, time);
      const height = at.y - floor;
      const near = Math.max(0.25, 1 - height / 7);
      this.shadows.ellipse(at.x * CM, -floor * CM + 5, ball.radius * CM * (0.7 + near * 0.5), 11).fill({ color: 0x12081f, alpha: 0.6 * near });
    }
    this.drawBursts(dt);
  }

  /** White arcs behind it, thicker the faster it goes. None under Reduce Motion. */
  private drawTrail(ball: LevelWreckingBall, time: number): void {
    if (this.calm) return;
    const now = motionAt(ball.motion, time);
    TRAIL_S.forEach((back, i) => {
      const then = motionAt(ball.motion, time - back);
      const apart = Math.hypot(now.x - then.x, now.y - then.y);
      const strength = Math.min(1, apart / (back * 9)) * (0.5 - i * 0.13);
      if (strength < 0.08) return;
      const r = ball.radius * CM * (1.06 - i * 0.12);
      const going = Math.atan2(-(then.y - now.y), then.x - now.x);
      const [x, y] = [then.x * CM, -then.y * CM];
      this.trails.moveTo(x + Math.cos(going - 0.8) * r, y + Math.sin(going - 0.8) * r)
        .arc(x, y, r, going - 0.8, going + 0.8)
        .stroke({ color: 0xffffff, width: 9 - i * 2, alpha: strength, cap: 'round' });
    });
  }

  /** A star where it hit you. */
  private drawBursts(dt: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i]!;
      burst.age += dt;
      const u = burst.age / BURST_S;
      if (u >= 1) {
        this.bursts.splice(i, 1);
        continue;
      }
      const r = (this.calm ? 1.1 : 0.7 + u * 0.9) * CM;
      this.trails.star(burst.x * CM, -burst.y * CM, 9, r, r * 0.5).fill({ color: 0xfff2a8, alpha: 1 - u }).stroke({ color: 0xff9a1f, width: 8, alpha: 1 - u });
    }
  }

  /** Red lamps on the cranes, and one at each edge you could drive off. */
  private blink(carY: number): void {
    const g = this.lamps.clear();
    const bright = this.calm ? 0.9 : 0.55 + 0.45 * Math.sin(this.clock * 3.2);
    const lamp = (x: number, y: number, r: number) => {
      g.circle(x * CM, -y * CM, r * 2.4).fill({ color: LAMP, alpha: 0.22 * bright });
      g.circle(x * CM, -y * CM, r).fill({ color: LAMP, alpha: 0.45 + 0.55 * bright });
    };
    for (const { x, y, height, left, right } of this.tower.cranes) {
      if (Math.abs(y - carY) > 20) continue;
      for (const [at, up] of [[x, 3.3], [x - left, 0.3], [x + right, 0.3]] as const) lamp(at, y + height + up, 15);
    }
    for (const chain of this.level.chains) {
      if (!chain.oneWay || Math.abs(chain.points[0]![1] - carY) > 10) continue;
      for (const [i, end] of [chain.points[0]!, chain.points.at(-1)!].entries()) {
        if (this.level.walls.some(([[wall]]) => wall === end[0])) continue;
        lamp(end[0] + (i === 0 ? 0.12 : -0.12), end[1] - SLAB_M / 2, 8);
      }
    }
  }
}

/** A ball can only hit a car this close to its cable: past that it's too high up. */
const HITS_WITHIN_M = 6.5;
/** How far the middle of a ball is above the floor at its lowest. */
const clearOfFloor = (ball: LevelWreckingBall): number => ball.radius + 0.25;

/** The deck within a metre or so of the floor at `base`, at this x. The highest, where a ramp is over a floor. */
function deckHeight(chains: readonly LevelChain[], x: number, base: number): number | null {
  const heights = chains
    .filter((chain) => !chain.id.startsWith('wall') && x >= chain.points[0]![0] && x <= chain.points.at(-1)![0])
    .map((chain) => topAt(chain.points, x))
    .filter((y): y is number => y !== null && y > base - 1 && y < base + 4);
  return heights.length ? Math.max(...heights) : null;
}

// ------------------------------------------------------------------ girders, posts and other steel, in centimetres

/** A girder along the top of these points: two rails, with a zigzag and rivets between them. */
function slab(g: Graphics, { points }: LevelChain, paint: Paint): void {
  const top = points.map(([x, y]) => [x * CM, -y * CM] as const);
  const deep = SLAB_M * CM;
  g.poly([...top, ...[...top].reverse().map(([x, y]) => [x, y + deep] as const)].flatMap(([x, y]) => [x, y])).fill(paint.face);
  const [left, right] = [top[0]![0], top.at(-1)![0]];
  const heightAt = (x: number) => {
    const i = Math.max(1, top.findIndex(([px]) => px >= x));
    const [[ax, ay], [bx, by]] = [top[i - 1]!, top[i]!];
    return ay + ((by - ay) * (x - ax)) / (bx - ax);
  };
  const half = 36;
  const steps = Math.max(1, Math.round((right - left) / half));
  for (let i = 0; i <= steps; i++) {
    const x = left + ((right - left) * i) / steps;
    const y = heightAt(x) + (i % 2 ? deep - 9 : 9);
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.stroke({ color: paint.zigzag, width: 6, join: 'round' });
  const rail = (down: number, width: number, color: number) => {
    top.forEach(([x, y], i) => (i ? g.lineTo(x, y + down) : g.moveTo(x, y + down)));
    g.stroke({ color, width, join: 'round' });
  };
  rail(3.5, 7, paint.top);
  rail(deep - 3, 6, paint.bottom);
}

function post(g: Graphics, x: number, y: number, wide: number, tall: number): void {
  g.rect(x, y, wide, tall).fill(POST.face);
  g.rect(x, y, wide * 0.17, tall).fill(POST.light);
  g.rect(x + wide * 0.83, y, wide * 0.17, tall).fill(POST.dark);
  for (let at = y + 60; at < y + tall - 20; at += 120) for (const side of [0.35, 0.65]) g.circle(x + wide * side, at, 3.5).fill(GIRDER.rivet);
}

/** An open girder: two rails and a zigzag, and sky between them. */
function truss(g: Graphics, [ax, y]: readonly [number, number], [bx]: readonly [number, number], deep: number, paint: Paint): void {
  const steps = Math.max(1, Math.round((bx - ax) / deep));
  for (let i = 0; i <= steps; i++) {
    const [x, at] = [ax + ((bx - ax) * i) / steps, y + (i % 2 ? deep : 0)];
    if (i) g.lineTo(x, at);
    else g.moveTo(x, at);
  }
  g.stroke({ color: paint.zigzag, width: 11, join: 'round' });
  for (const down of [0, deep]) g.moveTo(ax, y + down).lineTo(bx, y + down).stroke({ color: paint.face, width: 17 });
  g.moveTo(ax, y - 4).lineTo(bx, y - 4).stroke({ color: paint.top, width: 5 });
}

function mast(g: Graphics, x: number, y: number, tall: number): void {
  const half = 55;
  for (let at = y, i = 0; at < y + tall; at += half * 2, i++) {
    const side = i % 2 ? half : -half;
    g.moveTo(x + side, at).lineTo(x - side, Math.min(y + tall, at + half * 2)).stroke({ color: CRANE.zigzag, width: 11 });
  }
  for (const side of [-half, half]) g.moveTo(x + side, y).lineTo(x + side, y + tall).stroke({ color: CRANE.face, width: 17 });
}

function cab(g: Graphics, x: number, y: number): void {
  g.roundRect(x, y, 190, 170, 18).fill(0xffd84d).stroke({ color: CRANE.zigzag, width: 8 });
  g.roundRect(x + 78, y + 22, 92, 88, 10).fill(0x9fd8ff);
  g.poly([x + 92, y + 98, x + 128, y + 34, x + 146, y + 34, x + 110, y + 98]).fill({ color: 0xffffff, alpha: 0.6 });
}

function cone(g: Graphics, x: number, y: number): void {
  g.roundRect(x - 34, y - 9, 68, 9, 4).fill(CONE.foot);
  g.poly([x - 24, y - 9, x - 6, y - 78, x + 6, y - 78, x + 24, y - 9]).fill(CONE.face);
  g.poly([x - 18, y - 32, x - 13, y - 52, x + 13, y - 52, x + 18, y - 32]).fill(CONE.band);
}

/** What a ball's cable is fixed to. */
function hook(g: Graphics, [x, y]: GroundPoint, roof: number): void {
  g.moveTo(x * CM, -roof * CM).lineTo(x * CM, -y * CM).stroke({ color: CABLE, width: 16 });
  g.roundRect(x * CM - 50, -roof * CM, 100, 26, 8).fill(CRANE.zigzag);
}

function chevron(g: Graphics, x: number, y: number, size: number, way: 'up' | 'left' | 'right', { color, alpha }: { color: number; alpha: number }, width = 20): void {
  const s = size / 2;
  if (way === 'up') g.moveTo(x - size, y + s).lineTo(x, y - s).lineTo(x + size, y + s);
  else {
    const to = way === 'right' ? 1 : -1;
    g.moveTo(x - (to * s) / 2, y - s).lineTo(x + (to * s) / 2, y).lineTo(x - (to * s) / 2, y + s);
  }
  g.stroke({ color, alpha, width, cap: 'round', join: 'round' });
}
