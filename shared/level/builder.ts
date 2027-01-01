/**
 * Lays a level out left to right, one section at a time.
 *
 * A level used to be one long function with every hill, robot and flag at a
 * fixed x. That's fine for 200 m, but hopeless for 1,100: moving one hill
 * meant moving everything after it by hand. Now each section (a hill with a
 * chest, a booster gap, a cave...) starts wherever the road has got to,
 * adds its ground and the things on it, and leaves the road where it ends.
 *
 * The builder keeps three lines, because in a side-on level they aren't
 * always the same:
 *
 * - the road: the ground the wheels touch, made into physics chains;
 * - the skyline: the top of the solid earth that's drawn (over an arch or a
 *   cave the skyline runs over the top while the road dips underneath);
 * - strokes: the bright grass, sand or rock edge drawn along the ground.
 *
 * Most sections just call `road()`, which adds to all three. Sections with
 * layers (arches, caves) add to each one separately.
 *
 * All values are metres, x to the right, y up.
 */
import type { RobotPlacement } from '../sim/robots/index.ts';
import type { Surface } from '../sim/physicsWorld.ts';
import type { GroundPoint } from './features.ts';
import type { LevelId } from './levels.ts';
import { ledgeAt } from './sections/ledges.ts';
import type { LevelBridge, LevelCache, LevelChain, LevelChest, LevelData, LevelDrop, LevelFight, LevelGust, LevelIcicle, LevelLava, LevelLedge, LevelLog, LevelLoop, LevelMarbleRun, LevelMarker, LevelMeteor, LevelMover, LevelPillar, LevelRailway, LevelRock, LevelSignal, LevelSnowball, LevelStroke, LevelToy, LevelTunnel, LevelUpsideDown, LevelWater } from './types.ts';
import type { LevelFactory } from './sections/factory.ts';
import type { LevelPirates } from './sections/ships.ts';

type StrokeStyle = LevelStroke['style'];
type SceneryKind = NonNullable<LevelData['scenery']>[number]['kind'];

export interface RoadOptions {
  /** What the ground is made of; ordinary ground when left out. */
  surface?: Surface;
  /** How its edge is drawn; the level's usual style when left out. */
  style?: StrokeStyle;
}

/** How far below the lowest ground the level's floor (and the wreck line) sits. */
const FLOOR_BELOW = 30;

/** How far the clouds lie below the lowest ground of a level of islands. */
const CLOUDS_BELOW = 6;
/** An island's sides go straight down this far before its underside slopes in. */
const ISLAND_SIDE = 1;

const same = (a: GroundPoint | undefined, b: GroundPoint | undefined) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

export class LevelBuilder {
  /** The road so far, split into chains wherever the surface changes. */
  private readonly roadChains: { surface: Surface | null; points: GroundPoint[] }[] = [];
  private readonly extraChains: LevelChain[] = [];
  private skylinePoints: GroundPoint[] = [];
  /** The tops of the floating islands already finished (see `gap`). Empty for a level in one piece. */
  private readonly islandTops: GroundPoint[][] = [];
  private readonly gustList: LevelGust[] = [];
  private readonly loopList: LevelLoop[] = [];
  private readonly upsideDownList: LevelUpsideDown[] = [];
  /** Ships and what's on them: sections/ships.ts fills it in. */
  pirates: LevelPirates | null = null;
  /** Belts and presses: sections/factory.ts fills it in. */
  factory: LevelFactory | null = null;
  private readonly strokeList: LevelStroke[] = [];
  private readonly caveList: GroundPoint[][] = [];
  private readonly rockList: LevelRock[] = [];
  private readonly chestList: LevelChest[] = [];
  private readonly cacheList: LevelCache[] = [];
  private readonly ledgeList: LevelLedge[] = [];
  private readonly flagList: LevelMarker[] = [];
  private readonly robotList: RobotPlacement[] = [];
  private readonly fightList: LevelFight[] = [];
  private readonly treeList: LevelData['trees'] = [];
  private readonly sceneryList: NonNullable<LevelData['scenery']> = [];
  private readonly meteorList: LevelMeteor[] = [];
  private readonly snowballList: LevelSnowball[] = [];
  private readonly icicleList: LevelIcicle[] = [];
  private readonly pillarList: LevelPillar[] = [];
  private readonly lavaList: LevelLava[] = [];
  private readonly logList: LevelLog[] = [];
  private readonly bridgeList: LevelBridge[] = [];
  private readonly waterList: LevelWater[] = [];
  private readonly vineList: LevelMarker[] = [];
  private readonly toyList: LevelToy[] = [];
  private readonly marbleRunList: LevelMarbleRun[] = [];
  private readonly moverList: LevelMover[] = [];
  private readonly dropList: LevelDrop[] = [];
  private readonly signalList: LevelSignal[] = [];
  private readonly tunnelList: LevelTunnel[] = [];
  private readonly railwayList: LevelRailway[] = [];
  /** Steep segments that aren't vertical walls but are meant to be, like a bevelled step. */
  private readonly steep: [GroundPoint, GroundPoint][] = [];
  private gateAt: { x: number; y: number } | null = null;
  private closed = false;
  private readonly startX: number;
  /**
   * What ground is made of when a section doesn't say: ordinary ground,
   * unless the level sets it (Frozen Peak's is snow). Lets one level reuse
   * another's sections on its own ground.
   */
  baseSurface: Surface | null = null;

  /**
   * Starts the level with a wall at `x` (so nobody drives off the left end),
   * standing on ground at height `y`.
   */
  constructor(
    private readonly id: LevelId,
    x: number,
    y: number,
    /** How the ground's edge is drawn when a section doesn't say. A level may change it on the way: grass outside, floorboards in a house. */
    public edgeStyle: StrokeStyle,
    wallHeight = 12,
  ) {
    this.startX = x;
    const wall: GroundPoint[] = [[x, y + wallHeight], [x, y]];
    this.roadChains.push({ surface: null, points: wall });
    this.skylinePoints.push(...wall);
  }

  /** Where the road has got to: the last point the wheels can touch. */
  get end(): GroundPoint {
    const chain = this.roadChains[this.roadChains.length - 1]!;
    return chain.points[chain.points.length - 1]!;
  }

  get x(): number {
    return this.end[0];
  }

  get y(): number {
    return this.end[1];
  }

  /** Ordinary ground: the wheels touch it, the earth is drawn up to it, and its edge is stroked. */
  road(points: GroundPoint[], options: RoadOptions = {}): this {
    const from = this.end;
    const fresh = same(points[0], from) ? points.slice(1) : points;
    this.roadOnly(fresh, options.surface);
    this.skyline(fresh);
    this.stroke(options.style ?? this.edgeStyle, [from, ...fresh]);
    return this;
  }

  /** Ground the wheels touch but that isn't the top of the earth: a lower road, a cave floor. */
  roadOnly(points: GroundPoint[], surface?: Surface): this {
    const kind = surface ?? this.baseSurface;
    const last = this.roadChains[this.roadChains.length - 1]!;
    if (last.surface === kind) last.points.push(...points.filter((p, i) => !(i === 0 && same(p, last.points[last.points.length - 1]))));
    else this.roadChains.push({ surface: kind, points: [this.end, ...points] });
    return this;
  }

  /** The top of the solid earth, as drawn. */
  skyline(points: GroundPoint[]): this {
    for (const point of points) if (!same(point, this.skylinePoints[this.skylinePoints.length - 1])) this.skylinePoints.push(point);
    return this;
  }

  /** A drawn edge. Carries on the last stroke when it joins on in the same style. */
  stroke(style: StrokeStyle, points: GroundPoint[]): this {
    const last = this.strokeList[this.strokeList.length - 1];
    if (last && last.style === style && same(last.points[last.points.length - 1], points[0])) last.points.push(...points.slice(1));
    else this.strokeList.push({ style, points: [...points] });
    return this;
  }

  /** A separate solid shape, such as an arch or a slab over a cave. A second "arch" becomes "arch-2". */
  solid(id: string, points: GroundPoint[], surface?: Surface): this {
    const taken = this.extraChains.filter((chain) => chain.id === id || chain.id.startsWith(`${id}-`)).length;
    this.extraChains.push({ id: taken ? `${id}-${taken + 1}` : id, points, loop: true, ...(surface ? { surface } : {}) });
    return this;
  }

  cave(points: GroundPoint[]): this {
    this.caveList.push(points);
    return this;
  }

  rock(rock: LevelRock): this {
    this.rockList.push(rock);
    return this;
  }

  chest(chest: LevelChest): this {
    this.chestList.push(chest);
    return this;
  }

  cache(cache: LevelCache): this {
    this.cacheList.push(cache);
    return this;
  }

  /** A cache on a ledge beside the road. The ledge's foot is on the road at `footX`, and you drive back up it. */
  cacheOnLedge(id: string, footX: number): this {
    const { ledge, cache } = ledgeAt(`${id}-ledge`, [footX, this.heightAt(footX)]);
    this.ledgeList.push(ledge);
    return this.cache({ id, x: cache[0], y: cache[1] });
  }

  /**
   * A blue cache, standing on the road at `x`. It's easy to get, so it goes
   * where driving on is all there is to do: a little after a fence, and never
   * in a fight, before a jump or on anything that moves.
   */
  ammoBox(id: string, x: number): this {
    return this.cache({ id, x, y: this.heightAt(x), ammo: true });
  }

  /** A flag at `x`, on the road unless given a height (a flag on an arch, say). */
  flag(id: string, x: number, y = this.heightAt(x)): this {
    this.flagList.push({ id, x, y });
    return this;
  }

  /** A robot standing at `x`, `lift` above the road. Named `<kind>-<n>` unless given an id. */
  robot(kind: RobotPlacement['kind'], x: number, lift = 0, id?: string): this {
    const name = id ?? this.freeName(kind);
    this.robotList.push({ id: name, kind, x, y: this.heightAt(x) + lift });
    return this;
  }

  /** Zipbugs in a row, 1.3 m apart: drive straight through them. */
  swarm(x: number, count = 3, lift = 0): this {
    for (let i = 0; i < count; i++) this.robot('zipbug', x + i * 1.3, lift);
    return this;
  }

  /** A robot that isn't there until the boss roars for it. */
  calledRobot(kind: RobotPlacement['kind'], x: number): this {
    this.robotList.push({ id: this.freeName(kind), kind, x, y: this.heightAt(x), called: true });
    return this;
  }

  /** `<kind>-<n>` with the first n nobody has taken, a hand-picked id included. */
  freeName(kind: RobotPlacement['kind']): string {
    const taken = new Set(this.robotList.map((r) => r.id));
    let n = this.robotList.filter((r) => r.kind === kind).length + 1;
    while (taken.has(`${kind}-${n}`)) n++;
    return `${kind}-${n}`;
  }

  /** A robot at an exact spot, for places the road doesn't reach, like a ramp's far side. */
  robotAt(robot: RobotPlacement): this {
    this.robotList.push(robot);
    return this;
  }

  /** A robot upside down on the ceiling over `x` (sections/ceilings.ts). */
  ceilingRobot(kind: RobotPlacement['kind'], x: number): this {
    return this.robotAt({ id: this.freeName(kind), kind, x, y: this.ceilingAt(x) - 0.1, ceiling: true });
  }

  snowball(snowball: LevelSnowball): this {
    this.snowballList.push(snowball);
    return this;
  }

  icicle(icicle: LevelIcicle): this {
    this.icicleList.push(icicle);
    return this;
  }

  /** A spot where meteors land. */
  meteor(x: number): this {
    this.meteorList.push({ id: `meteor-${this.meteorList.length + 1}`, x });
    return this;
  }

  /** A spot where the volcano's lava bombs land. */
  lavaBomb(x: number): this {
    this.meteorList.push({ id: `lava-bomb-${this.meteorList.length + 1}`, x, lavaBomb: true });
    return this;
  }

  tree(x: number, y: number, scale: number): this {
    this.treeList.push({ x, y, scale });
    return this;
  }

  scenery(kind: SceneryKind, x: number, y: number, scale: number): this {
    this.sceneryList.push({ kind, x, y, scale });
    return this;
  }

  /** Lets a steep, non-vertical segment through the slope rule, like a bevelled step's corner. */
  allowSteep(a: GroundPoint, b: GroundPoint): this {
    this.steep.push([a, b]);
    return this;
  }

  /**
   * Ends this floating island here and starts another, `width` metres on and
   * `rise` metres higher. A level with a gap in it is all islands, over a sea
   * of cloud.
   */
  gap(width: number, rise = 0): this {
    const next: GroundPoint = [this.x + width, this.y + rise];
    this.islandTops.push(this.skylinePoints);
    this.skylinePoints = [next];
    this.roadChains.push({ surface: this.baseSurface, points: [next] });
    return this;
  }

  /**
   * A valley with sheer sides and nothing to stand on at the bottom: the road
   * stops here and starts again `width` metres on and `rise` metres higher.
   * Unlike `gap`, the earth carries on underneath, `depth` metres down.
   */
  valley(width: number, rise: number, depth: number): this {
    const [x, y] = this.end;
    const far: GroundPoint = [x + width, y + rise];
    const floor = y - depth;
    this.roadOnly([[x, floor]]);
    this.skyline([[x, floor], [far[0], floor], far]);
    this.roadChains.push({ surface: this.baseSurface, points: [[far[0], floor], far] });
    return this;
  }

  pillar(pillar: LevelPillar): this {
    this.pillarList.push(pillar);
    return this;
  }

  lava(lava: LevelLava): this {
    this.lavaList.push(lava);
    return this;
  }

  /** A log waiting at `from`, that rolls to `to` once a car passes `trigger`. */
  log(log: Omit<LevelLog, 'id'>): this {
    this.logList.push({ id: `log-${this.logList.length + 1}`, ...log });
    return this;
  }

  bridge(bridge: LevelBridge): this {
    this.bridgeList.push(bridge);
    return this;
  }

  water(water: LevelWater): this {
    this.waterList.push(water);
    return this;
  }

  /** Vines hanging over the road at `x`. */
  vine(x: number): this {
    this.vineList.push({ id: `vine-${this.vineList.length + 1}`, x, y: this.heightAt(x) });
    return this;
  }

  /** What to draw where the road runs over a giant toy. The road is laid with `roadOnly`, on earth that stays at floor level. */
  toy(toy: LevelToy): this {
    this.toyList.push(toy);
    return this;
  }

  marbleRun(run: LevelMarbleRun): this {
    this.marbleRunList.push(run);
    return this;
  }

  /** A platform that moves. */
  mover(mover: LevelMover): this {
    this.moverList.push(mover);
    return this;
  }

  drop(drop: LevelDrop): this {
    this.dropList.push(drop);
    return this;
  }

  /** A signal arm over the railway line. */
  signal(signal: LevelSignal): this {
    this.signalList.push(signal);
    return this;
  }

  /** A low bridge over the line. */
  tunnel(tunnel: LevelTunnel): this {
    this.tunnelList.push(tunnel);
    return this;
  }

  railway(railway: LevelRailway): this {
    this.railwayList.push(railway);
    return this;
  }

  gust(gust: LevelGust): this {
    this.gustList.push(gust);
    return this;
  }

  /** A loop the loop, on road that's already flat there (sections/loops.ts lays both). */
  loop(loop: LevelLoop): this {
    this.loopList.push(loop);
    return this;
  }

  /** Somewhere gravity pads work (sections/ceilings.ts lays one, ceiling and all). */
  upsideDown(zone: LevelUpsideDown): this {
    this.upsideDownList.push(zone);
    return this;
  }

  /** The height of the road at `x`, for standing robots and chests on it. */
  heightAt(x: number): number {
    for (const { points } of this.roadChains) {
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1]!;
        const [bx, by] = points[i]!;
        if (x >= ax && x <= bx && bx > ax) return ay + ((x - ax) / (bx - ax)) * (by - ay);
      }
    }
    throw new Error(`${this.id}: no road at x = ${x}`);
  }

  /** The underside of the ceiling over `x`. */
  ceilingAt(x: number): number {
    for (const { points } of this.extraChains.filter(({ id }) => id.startsWith('ceiling'))) {
      for (let i = 1; i < points.length; i++) {
        const [[ax, ay], [bx, by]] = [points[i - 1]!, points[i]!];
        // Its underside runs left to right; its top comes back the other way.
        if (x >= ax && x <= bx && bx > ax) return ay + ((x - ax) / (bx - ax)) * (by - ay);
      }
    }
    throw new Error(`${this.id}: no ceiling at x = ${x}`);
  }

  /** The boss gate, `beforeEnd` metres before a wall that ends the level. */
  finish(beforeEnd: number, wallHeight = 14): this {
    const [x, y] = this.end;
    this.gateAt = { x: x - beforeEnd, y };
    return this.endWall(wallHeight);
  }

  /** A wall that ends the level. By itself, with no gate, it closes an arena. */
  endWall(wallHeight: number): this {
    const [x, y] = this.end;
    this.closed = true;
    const top: GroundPoint = [x, y + wallHeight];
    this.roadOnly([top]);
    this.skyline([top]);
    return this;
  }

  /**
   * An energy fence across the road at `x`, held shut by every robot placed
   * between `from` and it. Call it after placing them, and the flag before them.
   */
  fight(id: string, from: number, x: number, y = this.y): this {
    const robots = this.robotList.filter((robot) => robot.x >= from && robot.x < x).map((robot) => robot.id);
    if (robots.length === 0) throw new Error(`${this.id}: nobody guards the fence ${id}`);
    const back = Math.max(...this.flagList.map((flag) => flag.x).filter((flagX) => flagX < from));
    if (!Number.isFinite(back)) throw new Error(`${this.id}: no flag before the fence ${id}`);
    this.fightList.push({ id, x, y, robots, back });
    return this;
  }

  build(): LevelData {
    if (!this.closed) throw new Error(`${this.id}: the level has no end; call finish() or endWall()`);
    const islands = this.islandTops.length ? [...this.islandTops, this.skylinePoints] : [];
    const undersides = islands.map(undersideOf);
    const chains: LevelChain[] = [
      ...this.roadChains.map(({ surface, points }, i) => ({ id: `ground-${i + 1}`, points, ...(surface ? { surface } : {}) })),
      ...this.extraChains,
      ...undersides.map((points, i) => ({ id: `underside-${i + 1}`, points })),
    ];
    const right = this.x;
    const lowest = Math.min(...chains.flatMap((chain) => chain.points.map(([, y]) => y)));
    const lowestTop = Math.min(...islands.flatMap((top) => top.map(([, y]) => y)));
    const bottom = Math.min(-40, Math.floor(lowest - FLOOR_BELOW));
    return {
      id: this.id,
      chains,
      strokes: this.strokeList,
      earth: islands.length
        ? islands.map((top, i) => [...top, ...undersides[i]!])
        : [[...this.skylinePoints, [right, bottom], [this.startX, bottom]]],
      ...(islands.length ? { earthShade: undersides.map(shadeOf) } : {}),
      caves: this.caveList,
      rocks: this.rockList,
      chests: this.chestList,
      caches: this.cacheList,
      ...(this.ledgeList.length ? { ledges: this.ledgeList } : {}),
      checkpoints: this.flagList,
      robots: this.robotList,
      ...(this.fightList.length ? { fights: this.fightList } : {}),
      gate: this.gateAt,
      trees: this.treeList,
      ...(this.sceneryList.length ? { scenery: this.sceneryList } : {}),
      ...(this.snowballList.length || this.icicleList.length || this.meteorList.length || this.logList.length
        ? { hazards: { snowballs: this.snowballList, icicles: this.icicleList, meteors: this.meteorList, logs: this.logList } }
        : {}),
      ...(this.pillarList.length ? { pillars: this.pillarList } : {}),
      ...(this.lavaList.length ? { lava: this.lavaList } : {}),
      ...(this.bridgeList.length ? { bridges: this.bridgeList } : {}),
      ...(this.waterList.length ? { water: this.waterList } : {}),
      ...(this.vineList.length ? { vines: this.vineList } : {}),
      ...(this.toyList.length ? { toys: this.toyList } : {}),
      ...(this.marbleRunList.length ? { marbleRuns: this.marbleRunList } : {}),
      ...(this.moverList.length ? { movers: this.moverList } : {}),
      ...(this.dropList.length ? { drops: this.dropList } : {}),
      ...(this.signalList.length ? { signals: this.signalList } : {}),
      ...(this.tunnelList.length ? { tunnels: this.tunnelList } : {}),
      ...(this.railwayList.length ? { railways: this.railwayList } : {}),
      ...(this.gustList.length ? { gusts: this.gustList } : {}),
      ...(this.loopList.length ? { loops: this.loopList } : {}),
      ...(this.upsideDownList.length ? { upsideDowns: this.upsideDownList } : {}),
      ...(this.pirates ? { pirates: this.pirates } : {}),
      ...(this.factory ? { factory: this.factory } : {}),
      ...(islands.length ? { cloudSeaY: lowestTop - CLOUDS_BELOW } : {}),
      walls: [...this.wallsOf(chains), ...undersides.flatMap(segmentsOf)],
      bounds: { left: this.startX, right, bottom },
    };
  }

  /** Vertical faces, plus the steep segments a section asked for. */
  private wallsOf(chains: LevelChain[]): [GroundPoint, GroundPoint][] {
    const walls: [GroundPoint, GroundPoint][] = [];
    for (const { points, loop } of chains) {
      const ring = loop ? [...points, points[0]!] : points;
      for (let i = 0; i < ring.length - 1; i++) {
        const a = ring[i]!;
        const b = ring[i + 1]!;
        const vertical = Math.abs(a[0] - b[0]) < 1e-6;
        if (vertical || this.steep.some(([sa, sb]) => same(sa, a) && same(sb, b))) walls.push([a, b]);
      }
    }
    return walls;
  }
}

const segmentsOf = (points: GroundPoint[]): [GroundPoint, GroundPoint][] => points.slice(1).map((b, i) => [points[i]!, b]);

/**
 * The rocky underside of a floating island, from its right edge round to its
 * left: straight sides, then a lopsided point hanging below the middle.
 */
function undersideOf(top: GroundPoint[]): GroundPoint[] {
  // The level's end walls stand on the island's edges: skip up past them.
  const left = top[0]![0];
  const right = top[top.length - 1]![0];
  const edgeY = (x: number) => Math.min(...top.filter((p) => p[0] === x).map((p) => p[1]));
  const width = right - left;
  const base = Math.min(...top.map(([, y]) => y)) - ISLAND_SIDE;
  const depth = Math.max(4, Math.min(12, width * 0.16));
  const at = (share: number, down: number): GroundPoint => [left + width * share, base - depth * down];
  return [[right, edgeY(right)], [right, base], at(0.88, 0.45), at(0.68, 0.6), at(0.56, 1), at(0.4, 0.75), at(0.2, 0.5), [left, base], [left, edgeY(left)]];
}

/** The right-hand side of an underside, down to its point: the side the light misses. */
function shadeOf(underside: GroundPoint[]): GroundPoint[] {
  const [, corner, ...rest] = underside;
  const point = rest[2]!;
  const right = corner![0];
  return [corner!, ...rest.slice(0, 3), [point[0] + (right - point[0]) * 0.2, corner![1]]];
}
