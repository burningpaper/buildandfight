/**
 * Lays out a half-built tower, floor by floor (Skyscraper Site).
 *
 * The LevelBuilder lays one road from left to right, which is no help here.
 * This one is given a floor at a time: where its deck is, what stands on it,
 * and what hangs over it. Heights are measured from the floor being built, so
 * a floor can be moved up or down without touching what's on it.
 *
 * Every deck but the ground floor's is one-way: it holds you up from above and
 * lets you through from below. So a lift can carry you up through it with no
 * hole to fall down afterwards, and nothing that swings can ever squash you
 * against the edge of a floor.
 *
 * Metres, x right, y up from the floor.
 */
import type { RobotKind } from '../../sim/robots/index.ts';
import type { GroundPoint } from '../features.ts';
import type { LevelTower } from '../tower.ts';
import { ledgeAt } from './ledges.ts';
import type { LevelCache, LevelChain, LevelChest, LevelData, LevelDrop, LevelFight, LevelLedge, LevelMarker, LevelMover, LevelWreckingBall } from '../types.ts';
import type { RobotPlacement } from '../../sim/robots/index.ts';

export const SITE = {
  /** From floor to floor. A helicopter gets 4 m up, 6 with a turbo rotor. */
  storey: 12,
  /** From the lifts on the left to the lifts on the right. */
  span: 124,
  /**
   * The outer walls stand this far outside the middle of the lifts: right up
   * against them. With room between, a car could roll off the far side of a
   * rising lift, and be left standing on its nose in the slot.
   */
  wallBeyond: 4.7,
  /** Half a lift's width: a car fits with a drill and a booster on. */
  liftHalf: 4.5,
  /** A lift takes this long from floor to floor, and waits this long at each. Just missed, it's back in 6.1 s. */
  liftTravel: 2.5,
  liftWait: 1.1,
  /** There and back again for a swinging girder, seconds. */
  swingPeriod: 6,
  /** The cables hang from this far above the floor: just under the next one. */
  hangFrom: 11,
  /** Half a crane's platform. They come every 10 m, so the slot between two is small enough to roll over. */
  hookHalf: 4.7,
  /** A platform is this much lower than the floor it meets, so wheels roll off it without a bump. */
  under: 0.06,
  /** The end of a deck slopes down this much over this length, so wheels roll on, too. */
  lip: { drop: 0.2, length: 1 },
  ballRadius: 1.2,
  /** The bottom of a ball's swing: its middle this far above the floor. */
  ballLow: 1.45,
  ballDegrees: 52,
  /** There and back again. Slow and heavy: from a standstill, there's time to get by behind it. */
  ballPeriod: 6.4,
  /** Falling this far past a deck's edge, you've dropped off... */
  dropBelow: 3.2,
  /** ...and it stops counting here, well above whoever is on the floor below. */
  dropLow: 5,
} as const;

/** A swinging girder: half its width, and how far it swings to either side. */
export interface Swing {
  half: number;
  degrees: number;
}
/** The first one, to learn on: wide, and in no hurry. */
export const EASY_SWING: Swing = { half: 5.5, degrees: 15 };
export const SWING: Swing = { half: 4.5, degrees: 19 };

/** The gap a swinging girder just fills, hung over `x`: from the bank it starts at to the one it ends at. */
export function gapUnder(x: number, { half, degrees }: Swing = SWING): [number, number] {
  const reach = (SITE.hangFrom + SITE.under) * Math.tan((degrees * Math.PI) / 180) + half - 0.2;
  return [x - reach, x + reach];
}

/** The outer walls. */
export const LEFT = -SITE.wallBeyond;
export const RIGHT = SITE.span + SITE.wallBeyond;

const STREET_DEEP = -30;
/** The street goes on this far beyond the walls, to look at. */
const STREET_BEYOND = 40;

export class SiteBuilder {
  private readonly chains: LevelChain[] = [];
  private readonly checkpoints: LevelMarker[] = [];
  private readonly robots: RobotPlacement[] = [];
  private readonly fights: LevelFight[] = [];
  private readonly movers: LevelMover[] = [];
  private readonly drops: LevelDrop[] = [];
  private readonly balls: LevelWreckingBall[] = [];
  private readonly chests: LevelChest[] = [];
  private readonly caches: LevelCache[] = [];
  private readonly ledges: LevelLedge[] = [];
  private readonly ways: (1 | -1)[] = [];
  private readonly stops: [GroundPoint, GroundPoint][] = [];
  private readonly tower: Pick<LevelTower, 'cones' | 'cranes'> = { cones: [], cranes: [] };
  /** The height of the floor being built. */
  private base = 0;

  /** The next floor up, driven to the right or to the left. */
  floor(way: 1 | -1): this {
    this.base = this.ways.length * SITE.storey;
    this.ways.push(way);
    return this;
  }

  /** A stretch of deck, left to right. Its open ends get a lip. */
  deck(points: GroundPoint[]): this {
    const chain: LevelChain = { id: `deck-${this.chains.length + 1}`, points: points.map(([x, y]) => [x, y + this.base]) };
    this.chains.push(this.base > 0 || points[0]![1] > 0 || points.length > 2 ? { ...chain, oneWay: true } : chain);
    return this;
  }

  /** A flat stretch of deck, with a lip at any end that isn't against a wall. */
  bank(left: number, right: number): this {
    const { drop, length } = SITE.lip;
    const start: GroundPoint[] = left === LEFT ? [[left, 0]] : [[left, -drop], [left + length, 0]];
    const end: GroundPoint[] = right === RIGHT ? [[right, 0]] : [[right - length, 0], [right, -drop]];
    return this.deck([...start, ...end]);
  }

  /** The whole floor, wall to wall, but for these gaps, right to left or left to right. */
  decks(...gaps: [number, number][]): this {
    const edges = [LEFT, ...gaps.flat().sort((a, b) => a - b), RIGHT];
    for (let i = 0; i < edges.length; i += 2) this.bank(edges[i]!, edges[i + 1]!);
    return this;
  }

  flag(id: string, x: number, up = 0): this {
    this.checkpoints.push({ id, x, y: this.base + up });
    return this;
  }

  robot(kind: RobotKind, x: number): this {
    const n = this.robots.filter((r) => r.kind === kind).length + 1;
    const id = kind === 'snapjaw' ? 'snapjaw-gate' : `${kind}-${n}`;
    this.robots.push({ id, kind, x, y: this.base });
    return this;
  }

  /** Zipbugs in a row. */
  swarm(x: number, count = 3): this {
    for (let i = 0; i < count; i++) this.robot('zipbug', x + i * 1.3);
    return this;
  }

  /** An energy fence at `x`, held shut by this floor's robots since the last flag. */
  fight(id: string, x: number): this {
    const back = Math.max(...this.checkpoints.filter((flag) => flag.y === this.base && flag.x < x).map((flag) => flag.x));
    const robots = this.robots.filter((robot) => robot.y === this.base && robot.x > back && robot.x < x).map((robot) => robot.id);
    if (!Number.isFinite(back) || robots.length === 0) throw new Error(`skyscraper-site: ${id} has no flag or no robots before it`);
    this.fights.push({ id, x, y: this.base, robots, back });
    return this;
  }

  /** The lift up from here, at the end you're driving to. */
  lift(start = 0): this {
    const x = this.ways[this.ways.length - 1] === 1 ? SITE.span : 0;
    const { liftHalf, liftTravel: travel, liftWait: wait, storey } = SITE;
    return this.mover('lift', liftHalf, { kind: 'shuttle', stops: [[x, this.base], [x, this.base + storey]], travel, wait, start });
  }

  /**
   * A red girder on a cable, swinging over its gap (gapUnder). At either
   * end of its swing it's level with the deck, and nearly still.
   */
  swing(x: number, { up = 0, start = 0, size = SWING }: { up?: number; start?: number; size?: Swing } = {}): this {
    const { half, degrees } = size;
    const length = (SITE.hangFrom + SITE.under) / Math.cos((degrees * Math.PI) / 180);
    const pivot: GroundPoint = [x, this.base + up + SITE.hangFrom];
    return this.mover('girder', half, { kind: 'swing', pivot, length, degrees, period: SITE.swingPeriod, start });
  }

  /** A girder that goes back and forth, or up and down, between these places. */
  shuttle(half: number, from: GroundPoint, to: GroundPoint, travel: number, wait: number, start = 0): this {
    const at = ([x, y]: GroundPoint): GroundPoint => [x, y + this.base - SITE.under];
    return this.mover('girder', half, { kind: 'shuttle', stops: [at(from), at(to)], travel, wait, start });
  }

  /**
   * A crane's hooks, one after another, carrying platforms from `from` to `to`.
   * They slip out from under one deck and in under the next.
   */
  craneLine(from: number, to: number, speed: number, count: number): this {
    const y = this.base - SITE.under * 2;
    const length = Math.abs(to - from);
    for (let i = 0; i < count; i++) {
      this.mover('crane', SITE.hookHalf, { kind: 'loop', from: [from, y], to: [to, y], speed, start: (length * i) / count });
    }
    return this;
  }

  /** A plate hanging under the end of a high deck: roll up against it, and the girder lifts you up past it. */
  backstop(x: number, from: number, to: number): this {
    this.stops.push([[x, this.base + from], [x, this.base + to]]);
    return this;
  }

  /** A wrecking ball, lowest at `x`. */
  ball(x: number, { period = SITE.ballPeriod, start = 0, up = 0 }: { period?: number; start?: number; up?: number } = {}): this {
    const pivot: GroundPoint = [x, this.base + up + SITE.hangFrom];
    const motion = { kind: 'swing', pivot, length: SITE.hangFrom - SITE.ballLow, degrees: SITE.ballDegrees, period, start } as const;
    this.balls.push({ id: `ball-${this.balls.length + 1}`, radius: SITE.ballRadius, motion });
    return this;
  }

  /** Falling into this gap puts you back at the flag. Without it, you land on the floor below. */
  drop(left: number, right: number): this {
    // Wide, because a fall carries on the way you were going.
    this.drops.push({ id: `drop-${this.drops.length + 1}`, from: left - 9, to: right + 9, y: this.base - SITE.dropBelow, low: this.base - SITE.dropLow });
    return this;
  }

  chest(chest: Omit<LevelChest, 'y'>, up: number): this {
    this.chests.push({ ...chest, y: this.base + up });
    return this;
  }

  /** A cache on a ledge beside this floor's road. Its foot is at `footX`, and you drive back up it. */
  cacheOnLedge(id: string, footX: number): this {
    const { ledge, cache } = ledgeAt(`${id}-ledge`, [footX, this.base], this.ways[this.ways.length - 1]);
    this.ledges.push(ledge);
    this.caches.push({ id, x: cache[0], y: cache[1] });
    return this;
  }

  /** A blue cache, standing on this floor's deck: past a fence, or by the lift. */
  ammoBox(id: string, x: number): this {
    this.caches.push({ id, x, y: this.base, ammo: true });
    return this;
  }

  cones(...xs: number[]): this {
    this.tower.cones.push(...xs.map((x): GroundPoint => [x, this.base]));
    return this;
  }

  crane(x: number, height: number, left: number, right: number): this {
    this.tower.cranes.push({ x, y: this.base, height, left, right });
    return this;
  }

  private mover(look: LevelMover['look'], half: number, motion: LevelMover['motion']): this {
    this.movers.push({ id: `${look}-${this.movers.length + 1}`, look, top: [[-half, 0], [half, 0]], motion, storey: true });
    return this;
  }

  /** The gate at `gateX` on the top floor, and walls up both sides. */
  build(gateX: number): LevelData {
    const top = this.base + SITE.storey * 2;
    const [streetLeft, streetRight] = [LEFT - STREET_BEYOND, RIGHT + STREET_BEYOND];
    const walls = [LEFT, RIGHT].map((x): [GroundPoint, GroundPoint] => [[x, 0], [x, top]]);
    return {
      id: 'skyscraper-site',
      chains: [...this.chains, ...[...walls, ...this.stops].map((points, i) => ({ id: `wall-${i + 1}`, points }))],
      strokes: [{ style: 'rock', points: [[streetLeft, 0], [streetRight, 0]] }, ...this.ledges.map(({ points }) => ({ style: 'rock' as const, points }))],
      // The street it stands on.
      earth: [[[streetLeft, 0], [streetRight, 0], [streetRight, STREET_DEEP], [streetLeft, STREET_DEEP]]],
      caves: [],
      rocks: [],
      chests: this.chests,
      caches: this.caches,
      ledges: this.ledges,
      checkpoints: this.checkpoints,
      robots: this.robots,
      fights: this.fights,
      gate: { x: gateX, y: this.base },
      trees: [],
      movers: this.movers,
      drops: this.drops,
      wreckingBalls: this.balls,
      tower: { storey: SITE.storey, span: SITE.span, ways: this.ways, ...this.tower },
      walls: [...walls, ...this.stops],
      bounds: { left: LEFT, right: RIGHT, bottom: -40 },
    };
  }
}
