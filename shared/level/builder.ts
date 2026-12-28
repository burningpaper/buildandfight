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
import type { LevelChain, LevelChest, LevelData, LevelIcicle, LevelMarker, LevelRock, LevelSnowball, LevelStroke } from './types.ts';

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

const same = (a: GroundPoint | undefined, b: GroundPoint | undefined) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

export class LevelBuilder {
  /** The road so far, split into chains wherever the surface changes. */
  private readonly roadChains: { surface: Surface | null; points: GroundPoint[] }[] = [];
  private readonly extraChains: LevelChain[] = [];
  private readonly skylinePoints: GroundPoint[] = [];
  private readonly strokeList: LevelStroke[] = [];
  private readonly caveList: GroundPoint[][] = [];
  private readonly rockList: LevelRock[] = [];
  private readonly chestList: LevelChest[] = [];
  private readonly flagList: LevelMarker[] = [];
  private readonly robotList: RobotPlacement[] = [];
  private readonly treeList: LevelData['trees'] = [];
  private readonly sceneryList: NonNullable<LevelData['scenery']> = [];
  private readonly snowballList: LevelSnowball[] = [];
  private readonly icicleList: LevelIcicle[] = [];
  /** Steep segments that aren't vertical walls but are meant to be, like a bevelled step. */
  private readonly steep: [GroundPoint, GroundPoint][] = [];
  private gateAt: { x: number; y: number } | null = null;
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
    private readonly defaultStyle: StrokeStyle,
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

  /** How the level's ground edge is drawn when a section doesn't say. */
  get edgeStyle(): StrokeStyle {
    return this.defaultStyle;
  }

  /** Ordinary ground: the wheels touch it, the earth is drawn up to it, and its edge is stroked. */
  road(points: GroundPoint[], options: RoadOptions = {}): this {
    const from = this.end;
    const fresh = same(points[0], from) ? points.slice(1) : points;
    this.roadOnly(fresh, options.surface);
    this.skyline(fresh);
    this.stroke(options.style ?? this.defaultStyle, [from, ...fresh]);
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
  solid(id: string, points: GroundPoint[]): this {
    const taken = this.extraChains.filter((chain) => chain.id === id || chain.id.startsWith(`${id}-`)).length;
    this.extraChains.push({ id: taken ? `${id}-${taken + 1}` : id, points, loop: true });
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

  /** `<kind>-<n>` with the first n nobody has taken, a hand-picked id included. */
  private freeName(kind: RobotPlacement['kind']): string {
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

  snowball(snowball: LevelSnowball): this {
    this.snowballList.push(snowball);
    return this;
  }

  icicle(icicle: LevelIcicle): this {
    this.icicleList.push(icicle);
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

  /** The height of the road at `x`, for standing robots and chests on it. */
  heightAt(x: number): number {
    const points = this.roadChains.flatMap((chain) => chain.points);
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!;
      const [bx, by] = points[i]!;
      if (x >= ax && x <= bx && bx > ax) return ay + ((x - ax) / (bx - ax)) * (by - ay);
    }
    throw new Error(`${this.id}: no road at x = ${x}`);
  }

  /** The boss gate, `beforeEnd` metres before a wall that ends the level. */
  finish(beforeEnd: number, wallHeight = 14): this {
    const [x, y] = this.end;
    this.gateAt = { x: x - beforeEnd, y };
    const top: GroundPoint = [x, y + wallHeight];
    this.roadOnly([top]);
    this.skyline([top]);
    return this;
  }

  build(): LevelData {
    if (!this.gateAt) throw new Error(`${this.id}: the level has no gate; call finish()`);
    const chains: LevelChain[] = [
      ...this.roadChains.map(({ surface, points }, i) => ({ id: `ground-${i + 1}`, points, ...(surface ? { surface } : {}) })),
      ...this.extraChains,
    ];
    const right = this.x;
    const lowest = Math.min(...chains.flatMap((chain) => chain.points.map(([, y]) => y)));
    const bottom = Math.min(-40, Math.floor(lowest - FLOOR_BELOW));
    return {
      id: this.id,
      chains,
      strokes: this.strokeList,
      earth: [[...this.skylinePoints, [right, bottom], [this.startX, bottom]]],
      caves: this.caveList,
      rocks: this.rockList,
      chests: this.chestList,
      checkpoints: this.flagList,
      robots: this.robotList,
      gate: this.gateAt,
      trees: this.treeList,
      ...(this.sceneryList.length ? { scenery: this.sceneryList } : {}),
      ...(this.snowballList.length || this.icicleList.length ? { hazards: { snowballs: this.snowballList, icicles: this.icicleList } } : {}),
      walls: this.wallsOf(chains),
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
