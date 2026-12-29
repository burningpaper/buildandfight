/**
 * The sky behind a level: its sun, drifting clouds (if it has any), and rows
 * of scenery that slide past more slowly than the ground, for a sense of
 * depth. What's in it comes from the level's theme (themes.ts).
 */
import { Container, FillGradient, Graphics, Sprite } from 'pixi.js';
import { TEXTURE_SCALE, requireTexture, type TextureSet } from './textures.ts';
import { drawEarth } from './earth.ts';
import { Eruption } from './eruption.ts';
import { Pterosaurs } from './pterosaurs.ts';
import { Stars } from './stars.ts';
import type { BackdropRow, HillRow, LevelTheme, ShapeRow } from './themes.ts';

/** The design's artboards are this tall; their shapes scale with the screen. */
const ARTBOARD_HEIGHT = 834;

interface Row {
  style: BackdropRow;
  graphics: Graphics;
  eruptions: Eruption[];
  /** The row repeats every `period` pixels, so sliding it never shows a seam. */
  period: number;
}

export class Backdrop {
  readonly root = new Container();
  private readonly sky = new Graphics();
  private readonly sun: Sprite | Graphics;
  private readonly stars: Stars | null;
  private readonly clouds: Sprite[] = [];
  private readonly rows: Row[];
  private readonly pterosaurs: Pterosaurs | null;
  private lastTime: number | null = null;
  private width = 0;
  private height = 0;

  constructor(
    textures: TextureSet,
    private readonly theme: LevelTheme,
    private readonly calm = false,
    /** Called as a volcano's big eruption begins. */
    onEruption: () => void = () => {},
  ) {
    this.root.addChild(this.sky);
    this.stars = theme.stars ? new Stars(calm) : null;
    if (this.stars) this.root.addChild(this.stars.root);
    this.sun = theme.sun.kind === 'sprite' ? new Sprite(requireTexture(textures, 'sun')) : new Graphics();
    this.root.addChild(this.sun);
    for (let i = 0; theme.clouds && i < 4; i++) {
      const cloud = new Sprite(requireTexture(textures, 'cloud'));
      cloud.alpha = 0.95;
      this.clouds.push(cloud);
      this.root.addChild(cloud);
    }
    this.rows = theme.rows.map((style) => ({ style, graphics: new Graphics(), eruptions: [], period: 1 }));
    this.pterosaurs = theme.pterosaurs ? new Pterosaurs(calm) : null;
    this.rows.forEach((row, i) => {
      this.root.addChild(row.graphics);
      const vents = row.style.kind === 'shapes' ? (row.style.vents ?? []) : [];
      // Only the biggest is near enough to feel.
      const biggest = Math.max(...vents.map((v) => v.size));
      row.eruptions = vents.map((vent) => new Eruption(vent, calm, vent.size === biggest ? onEruption : undefined));
      for (const { root } of row.eruptions) this.root.addChild(root);
      if (i === 0 && this.pterosaurs) this.root.addChild(this.pterosaurs.root);
    });
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const unit = height / ARTBOARD_HEIGHT;
    const { sky, sun, sunAt } = this.theme;
    const gradient = new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local' });
    gradient.addColorStop(0, sky.top).addColorStop(1, sky.bottom);
    this.sky.clear().rect(0, 0, width, height).fill(gradient);
    if (this.sun instanceof Sprite) {
      this.sun.scale.set(unit / TEXTURE_SCALE);
      this.sun.position.set(width * sunAt.x, height * sunAt.y);
    } else if (sun.kind === 'disc') {
      this.sun.clear().circle(width * sunAt.x, height * sunAt.y, sun.radius * unit).fill(sun.colour);
    } else if (sun.kind === 'earth') {
      drawEarth(this.sun.clear());
      this.sun.scale.set(unit);
      this.sun.position.set(width * sunAt.x, height * sunAt.y);
    }
    this.stars?.resize(width, height, unit);
    for (const row of this.rows) {
      row.period = row.style.kind === 'hills' ? Math.round(width * 1.2) : Math.round(row.style.repeat * unit);
      if (row.style.kind === 'hills') drawHills(row.graphics, row.period, width, height, unit, row.style);
      else drawShapes(row.graphics, row.period, width, unit, row.style, this.calm);
      for (const { root } of row.eruptions) root.scale.set(unit);
    }
    this.pterosaurs?.root.scale.set(unit);
    this.clouds.forEach((cloud, i) => {
      cloud.scale.set((unit / TEXTURE_SCALE) * (i % 2 ? 0.7 : 1));
      cloud.y = height * (0.18 + 0.1 * (i % 3));
    });
  }

  /** `cameraX` in metres; `pixelsPerMetre` from the camera. */
  update(cameraX: number, pixelsPerMetre: number, time: number): void {
    const px = cameraX * pixelsPerMetre;
    this.stars?.update(px, time);
    const dt = this.lastTime === null ? 0 : Math.max(0, Math.min(0.1, time - this.lastTime));
    this.lastTime = time;
    for (const { graphics, eruptions, period, style } of this.rows) {
      graphics.x = -((((px * style.parallax) % period) + period) % period);
      for (const eruption of eruptions) {
        eruption.root.x = graphics.x;
        eruption.update(dt, time);
      }
    }
    this.pterosaurs?.update(time, (this.width * ARTBOARD_HEIGHT) / Math.max(1, this.height));
    const span = this.width + 400;
    this.clouds.forEach((cloud, i) => {
      const x = i * (span / this.clouds.length) - px * 0.05 + time * 6;
      cloud.x = ((x % span) + span) % span - 200;
    });
  }

  get screenHeight(): number {
    return this.height;
  }
}

/**
 * A soft row of hills, drawn as a sum of sines that repeats exactly every
 * `period` pixels. Drawn a screen plus a period wide, then slid left.
 */
function drawHills(g: Graphics, period: number, width: number, height: number, unit: number, style: HillRow): void {
  const points: number[] = [];
  const span = period + width + 40;
  for (let x = 0; x <= span; x += 12) {
    const t = (x / period) * Math.PI * 2 + style.phase;
    const y = style.base - style.wobble * (Math.sin(t) * 0.7 + Math.sin(2 * t + 1.3) * 0.3);
    points.push(x, y * unit);
  }
  g.clear().poly([...points, span, height, 0, height]).fill(style.colour);
}

/** The artboard's shapes, repeated every `period` pixels across a screen and a period. */
function drawShapes(g: Graphics, period: number, width: number, unit: number, style: ShapeRow, calm: boolean): void {
  g.clear();
  for (let x = 0; x < period + width; x += period) {
    for (const shape of calm ? [...style.shapes, ...(style.calmShapes ?? [])] : style.shapes) {
      for (const polygon of straightPath(shape.path)) {
        g.poly(polygon.flatMap(([px, py]) => [x + px * unit, py * unit])).fill(shape.colour);
      }
    }
  }
}

/**
 * Reads an SVG path made only of straight lines (M, L, H, V and Z, absolute)
 * into polygons. Throws on anything else, so a curved path in a theme is
 * caught the first time it's drawn.
 */
export function straightPath(d: string): [number, number][][] {
  const polygons: [number, number][][] = [];
  let current: [number, number][] = [];
  let x = 0;
  let y = 0;
  for (const [, command, args] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const n = (args ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
    switch (command) {
      case 'M':
        if (current.length) polygons.push(current);
        [x, y] = [n[0]!, n[1]!];
        current = [[x, y]];
        for (let i = 2; i + 1 < n.length; i += 2) current.push([(x = n[i]!), (y = n[i + 1]!)]);
        break;
      case 'L':
        for (let i = 0; i + 1 < n.length; i += 2) current.push([(x = n[i]!), (y = n[i + 1]!)]);
        break;
      case 'H':
        for (const value of n) current.push([(x = value), y]);
        break;
      case 'V':
        for (const value of n) current.push([x, (y = value)]);
        break;
      case 'Z':
        if (current.length) polygons.push(current);
        current = [];
        break;
      default:
        throw new Error(`straightPath can't read "${command}" in ${d}`);
    }
  }
  if (current.length) polygons.push(current);
  return polygons;
}
