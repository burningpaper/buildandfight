/**
 * The ground of a whole level, drawn once from its data in the look of the
 * design's living backgrounds. From the back: solid earth, a band of soil
 * that starts light at the surface and darkens, the stones in it, caves, and
 * then the edges: a thick cap where it's soft, a line where it's rock or ice.
 *
 * World layer coordinates: metres, y down.
 */
import { Container, Graphics, Matrix, Mesh, MeshGeometry, type Texture } from 'pixi.js';
import type { GroundPoint } from '../../../../shared/level/features.ts';
import type { LevelData, LevelStroke } from '../../../../shared/level/types.ts';
import { PAINT_SCALE } from '../living/paint.ts';
import type { GroundLook, StrokeStyle } from '../themes.ts';
import { columnsAlong, roundEnds, stripOf, topRuns, type Column } from './strips.ts';
import { ABOVE_PX, PIECE_PX, PX_PER_M, SOIL_DEPTH_PX, capBelowPx, capTexture, soilDetail, soilShade } from './textures.ts';

/** Strips are cut into pieces no longer than this, to follow the underside of an island closely. */
const STEP_M = 1;

/** Everything the ground is painted with. The volcano's pillars are made of it too. */
export class GroundPaint {
  readonly shade: Texture;
  readonly detail: Texture;
  readonly cap: Texture;

  constructor(readonly look: GroundLook) {
    this.shade = soilShade(look);
    this.detail = soilDetail(look);
    this.cap = capTexture(look.cap);
  }

  destroy(): void {
    for (const texture of [this.shade, this.detail, this.cap]) texture.destroy(true);
  }

  /** The soil's colour, darkening downwards from each run. */
  shadeStrip(runs: readonly Column[][]): Mesh {
    return strip(runs, this.shade, 0, SOIL_DEPTH_PX);
  }

  /** The thick edge on top. */
  capStrip(runs: readonly Column[][]): Mesh {
    return strip(runs, this.cap, ABOVE_PX, capBelowPx(this.look.cap));
  }
}

export const SHADE_M = SOIL_DEPTH_PX / PX_PER_M;
export const capMetres = (look: GroundLook): number => capBelowPx(look.cap) / PX_PER_M;

export class GroundView {
  readonly root = new Container();
  readonly paint: GroundPaint;

  constructor(
    private readonly level: LevelData,
    private readonly look: GroundLook,
  ) {
    this.paint = new GroundPaint(look);
    const { earth, earthShade, caves } = level;
    const { detail } = this.paint;
    this.root.addChild(solid(earth, look.soil[2]));
    this.root.addChild(this.paint.shadeStrip(earth.flatMap(topRuns).map((run) => columnsAlong(run, STEP_M, SHADE_M, earth, caves))));
    this.root.addChild(textured(earth, detail));
    if (earthShade && look.shade) this.root.addChild(solid(earthShade, look.soil[2], look.shade));
    if (caves.length) this.root.addChild(solid(caves, look.cave), textured(caves, detail));
    const wearsCap = ({ style }: LevelStroke) => look.capped.includes(style);
    const soft = level.strokes.filter(wearsCap);
    this.root.addChild(this.drawLines(level.strokes.filter((stroke) => !wearsCap(stroke))));
    if (soft.length) this.root.addChild(this.paint.capStrip(this.capRuns(soft)));
    if (look.craters) this.root.addChild(drawCraterMarks(level, look.craters));
  }

  destroy(): void {
    destroyWithShapes(this.root);
    this.paint.destroy();
  }

  /** Where the cap goes, rounded off at each end that no other cap carries on from. */
  private capRuns(strokes: readonly LevelStroke[]): Column[][] {
    const { earth, caves } = this.level;
    const most = capMetres(this.look);
    const runs = strokes.flatMap(({ points }) => topRuns(points));
    const meets = (a: GroundPoint, b: GroundPoint) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05;
    return runs.map((run) => {
      const [first, last] = [run[0]!, run.at(-1)!];
      const alone = (end: GroundPoint) => !runs.some((other) => other !== run && (meets(other[0]!, end) || meets(other.at(-1)!, end)));
      return roundEnds(columnsAlong(run, STEP_M, most, earth, caves), alone(first), alone(last), most);
    });
  }

  private drawLines(strokes: readonly LevelStroke[]): Graphics {
    const g = new Graphics();
    for (const { points, style } of strokes) if (points.length > 1) drawLine(g, points, this.look.strokes[style]);
    return g;
  }
}

function flip(points: readonly GroundPoint[]): number[] {
  return points.flatMap(([x, y]) => [x, -y]);
}

function strip(runs: readonly Column[][], texture: Texture, abovePx: number, belowPx: number): Mesh {
  const shape = stripOf(runs, { period: PIECE_PX / PX_PER_M, above: abovePx / PX_PER_M, below: belowPx / PX_PER_M });
  return new Mesh({ geometry: new MeshGeometry(shape), texture });
}

/** Destroys these drawings, and the shapes of any strips and their buffers, which Pixi leaves behind. */
export function destroyWithShapes(root: Container): void {
  const shapes = root.children.filter((child) => child instanceof Mesh).map((mesh) => mesh.geometry);
  root.destroy({ children: true });
  for (const shape of shapes) shape.destroy(true);
}

function solid(shapes: readonly GroundPoint[][], color: string, alpha = 1): Graphics {
  const g = new Graphics();
  for (const shape of shapes) g.poly(flip(shape)).fill({ color, alpha });
  return g;
}

/** Stones, specks and layers over these shapes. */
export function textured(shapes: readonly GroundPoint[][], texture: Texture): Graphics {
  const g = new Graphics();
  const matrix = new Matrix().scale(1 / (PX_PER_M * PAINT_SCALE), 1 / (PX_PER_M * PAINT_SCALE));
  for (const shape of shapes) g.poly(flip(shape)).fill({ texture, matrix, textureSpace: 'global' });
  return g;
}

function drawLine(g: Graphics, points: readonly GroundPoint[], style: StrokeStyle): void {
  if (style.slab) {
    const under = [...points].reverse().map(([x, y]) => [x, y - style.slab!] as GroundPoint);
    g.poly(flip([...points, ...under])).fill(style.colour);
  }
  g.poly(flip(points), false).stroke({ color: style.colour, width: style.width, join: 'round', cap: 'round' });
  if (!style.light) return;
  const raised = points.map(([x, y]) => [x, y + 0.08] as GroundPoint);
  g.poly(flip(raised), false).stroke({ color: style.light, width: 0.08, join: 'round', cap: 'round' });
}

/** The road's height at x, between the two corners either side of it. */
function roadHeight(road: readonly (readonly [number, number])[], x: number): number {
  const next = road.findIndex(([px]) => px >= x);
  if (next <= 0) return road.at(next)![1];
  const [x0, y0] = road[next - 1]!;
  const [x1, y1] = road[next]!;
  return x1 === x0 ? y1 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
}

/** Sizes of the craters on the Moon artboard: half widths, metres. */
const CRATER_MARKS_M = [0.75, 1.1, 0.95, 0.65] as const;

/** Craters dotted over the moon's rock, as on its artboard: a bright rim, a hollow, and a darker middle. */
function drawCraterMarks(level: LevelData, colours: NonNullable<GroundLook['craters']>): Graphics {
  // In centimetres, so small ovals stay round.
  const marks = new Graphics();
  marks.scale.set(0.01);
  const road = level.chains.filter((c) => !c.loop).flatMap((c) => c.points);
  let i = 0;
  for (let x = level.bounds.left + 3; x < level.bounds.right - 3; x += 3.7 + ((i * 7) % 5) * 0.6, i++) {
    const half = CRATER_MARKS_M[i % CRATER_MARKS_M.length]!;
    // Below the lowest ground anywhere over it, so none pokes out of a slope.
    const under = [x - half, x, x + half].map((at) => roadHeight(road, at));
    const y = Math.min(...under) - 1.4 - ((i * 3) % 4) * 0.75;
    const r = half * 100;
    marks.ellipse(x * 100, -y * 100 - 4, r * 1.12, r * 0.36).fill(colours.rim);
    marks.ellipse(x * 100, -y * 100, r, r * 0.3).fill(colours.hollow);
    marks.ellipse(x * 100 + r * 0.1, -y * 100 + r * 0.05, r * 0.82, r * 0.21).fill(colours.middle);
  }
  return marks;
}
