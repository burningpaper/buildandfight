/**
 * Draws a whole level from its data: earth, caves, grass and rock edges,
 * trees, checkpoint flags, chests, cracked rocks and the boss gate.
 *
 * World units are metres with y flipped (Pixi's y points down). Things that
 * change, like flags going up and rocks breaking, animate here, driven by
 * update(dt), so the screen just says what happened.
 */
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { GroundPoint } from '../../../shared/level/features.ts';
import type { LevelData, LevelRock } from '../../../shared/level/types.ts';
import { drawScenery } from './scenery.ts';
import { requireTexture, type TextureSet } from './textures.ts';
import { GREEN_HILLS_THEME, type LevelTheme } from './themes.ts';

/** How deep a sinking pit's dark sand is drawn, in metres: deep enough to hide a car that has sunk. */
const PIT_DEPTH_DRAWN = 1.6;

/** Sizes of the world art, in metres. */
const ART_HEIGHT_M = { tree: 4.2, checkpoint: 2.6, chest: 1.3, chestLight: 2.2, gate: 7.2 } as const;

interface Flag {
  sprite: Sprite;
  raisedFor: number;
  raised: boolean;
}

interface ChestGlow {
  light: Sprite;
  age: number;
}

interface Debris {
  sprite: Sprite;
  vx: number;
  vy: number;
  spin: number;
  life: number;
}

export class LevelView {
  readonly root = new Container();
  readonly behind = new Container();
  /** Drawn over the cars: the dark sand of the sinking pits, which a sinking car goes down into. */
  readonly front = new Graphics();
  private readonly flags: Flag[] = [];
  private readonly chests = new Map<string, Sprite>();
  private readonly rocks = new Map<string, Sprite[]>();
  private readonly debris: Debris[] = [];
  private readonly glows: ChestGlow[] = [];
  private clock = 0;

  constructor(
    private readonly level: LevelData,
    private readonly art: TextureSet,
    theme: LevelTheme = GREEN_HILLS_THEME,
    private readonly calm = false,
  ) {
    this.root.addChild(this.behind);
    for (const tree of level.trees) this.behind.addChild(this.standing('tree', tree.x, tree.y, ART_HEIGHT_M.tree * tree.scale));
    if (level.scenery?.length) this.behind.addChild(drawScenery(level.scenery));
    if (level.gate) this.behind.addChild(this.standing('boss-gate', level.gate.x, level.gate.y, ART_HEIGHT_M.gate));
    this.root.addChild(drawGround(level, theme));
    if (theme.ground.craters) this.root.addChild(drawCraterMarks(level, theme.ground.craters));
    drawPits(this.front, level);

    level.checkpoints.forEach((checkpoint, index) => {
      if (index === 0) return;
      const sprite = this.standing('checkpoint', checkpoint.x, checkpoint.y, ART_HEIGHT_M.checkpoint);
      sprite.alpha = 0.55;
      this.behind.addChild(sprite);
      this.flags[index] = { sprite, raisedFor: 0, raised: false };
    });
    for (const chest of level.chests) {
      const sprite = this.standing('chest-closed', chest.x, chest.y, ART_HEIGHT_M.chest);
      this.chests.set(chest.id, sprite);
      this.root.addChild(sprite);
    }
    for (const rock of level.rocks) this.addRock(rock);
  }

  /** A checkpoint was reached: its flag goes up with a little bounce. */
  raiseFlag(index: number): void {
    const flag = this.flags[index];
    if (!flag || flag.raised) return;
    flag.raised = true;
    flag.raisedFor = 0;
    flag.sprite.alpha = 1;
  }

  /**
   * Breaks a rock into pieces that tumble away and fade. Rocks smashed before
   * this drive began (`celebrate` false) simply aren't there.
   */
  smashRock(id: string, celebrate = true): void {
    const sprites = this.rocks.get(id);
    if (!sprites) return;
    this.rocks.delete(id);
    for (const sprite of sprites) {
      for (let i = 0; celebrate && i < 6; i++) {
        const piece = new Sprite(sprite.texture);
        piece.anchor.set(0.5);
        piece.width = sprite.width * 0.35;
        piece.height = sprite.height * 0.3;
        piece.position.set(sprite.x + (Math.random() - 0.5) * sprite.width, sprite.y - Math.random() * sprite.height);
        this.root.addChild(piece);
        this.debris.push({ sprite: piece, vx: (Math.random() - 0.3) * 5, vy: -3 - Math.random() * 4, spin: (Math.random() - 0.5) * 8, life: 1 });
      }
      sprite.destroy();
    }
  }

  /** Shuts it again, when it turned out not to open after all. */
  closeChest(id: string): void {
    const sprite = this.chests.get(id);
    if (!sprite) return;
    const closed = requireTexture(this.art, 'chest-closed');
    sprite.texture = closed;
    sprite.scale.set(ART_HEIGHT_M.chest / closed.height);
  }

  /**
   * Opens a chest: the lid swaps to open and, when `celebrate` is set, light
   * pours out of it and fades. Chests that were open before the drive began
   * are simply drawn open.
   */
  openChest(id: string, celebrate: boolean): void {
    const sprite = this.chests.get(id);
    if (!sprite || sprite.texture === requireTexture(this.art, 'chest-open')) return;
    const open = requireTexture(this.art, 'chest-open');
    sprite.texture = open;
    sprite.scale.set(ART_HEIGHT_M.chest / open.height);
    if (!celebrate) return;
    const light = new Sprite(requireTexture(this.art, 'chest-light'));
    light.anchor.set(0.5, 1);
    light.scale.set(ART_HEIGHT_M.chestLight / light.texture.height);
    light.position.set(sprite.x, sprite.y - ART_HEIGHT_M.chest * 0.6);
    light.alpha = 0;
    this.root.addChildAt(light, this.root.getChildIndex(sprite));
    this.glows.push({ light, age: 0 });
  }

  /** Where a chest is, in world metres, for the found-a-part moment. */
  chestPosition(id: string): { x: number; y: number } | null {
    const chest = this.level.chests.find((c) => c.id === id);
    return chest ? { x: chest.x, y: chest.y } : null;
  }

  update(dt: number): void {
    this.clock += dt;
    if (!this.calm) this.bobSkyChests();
    for (let i = this.glows.length - 1; i >= 0; i--) {
      const glow = this.glows[i]!;
      glow.age += dt;
      // Up quickly, hold, then fade out over a few seconds.
      glow.light.alpha = glow.age < 0.4 ? glow.age / 0.4 : Math.max(0, 1 - (glow.age - 2.5) / 2);
      glow.light.scale.y = (ART_HEIGHT_M.chestLight / glow.light.texture.height) * (0.85 + 0.15 * Math.sin(glow.age * 4));
      if (glow.age > 4.5) {
        glow.light.destroy();
        this.glows.splice(i, 1);
      }
    }
    for (const flag of this.flags) {
      if (!flag?.raised || flag.raisedFor > 0.6) continue;
      flag.raisedFor += dt;
      const t = Math.min(1, flag.raisedFor / 0.6);
      flag.sprite.scale.y = flag.sprite.scale.x * (1 + Math.sin(t * Math.PI) * 0.25);
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const piece = this.debris[i]!;
      piece.vy += 12 * dt;
      piece.sprite.x += piece.vx * dt;
      piece.sprite.y += piece.vy * dt;
      piece.sprite.rotation += piece.spin * dt;
      piece.life -= dt;
      piece.sprite.alpha = Math.max(0, piece.life);
      if (piece.life <= 0) {
        piece.sprite.destroy();
        this.debris.splice(i, 1);
      }
    }
  }

  /** Chests in the sky float gently up and down. */
  private bobSkyChests(): void {
    for (const chest of this.level.chests) {
      if (chest.sky) this.chests.get(chest.id)!.y = -chest.y + Math.sin(this.clock * 1.8 + chest.x) * 0.15;
    }
  }

  /** A sprite whose bottom centre stands at (x, y), `height` metres tall. */
  private standing(name: string, x: number, y: number, height: number): Sprite {
    const texture: Texture = requireTexture(this.art, name);
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5, 1);
    sprite.scale.set(height / texture.height);
    sprite.position.set(x, -y);
    return sprite;
  }

  private addRock(rock: LevelRock): void {
    const texture = requireTexture(this.art, 'rock-cracked');
    const sprites = rock.parts.map((part) => {
      const xs = part.map(([x]) => x);
      const ys = part.map(([, y]) => y);
      const left = Math.min(...xs);
      const right = Math.max(...xs);
      const top = Math.max(...ys);
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5, 0);
      // Slightly bigger than the shape so the pile looks lumpy, not boxy.
      sprite.width = (right - left) * 1.1;
      sprite.height = (top - Math.min(...ys)) * 1.05;
      sprite.position.set((left + right) / 2, -top - 0.15);
      this.root.addChild(sprite);
      return sprite;
    });
    this.rocks.set(rock.id, sprites);
  }
}

function flip(points: readonly GroundPoint[]): number[] {
  return points.flatMap(([x, y]) => [x, -y]);
}

function drawGround(level: LevelData, theme: LevelTheme): Graphics {
  const g = new Graphics();
  const colours = theme.ground;
  for (const shape of level.earth) g.poly(flip(shape)).fill(colours.earth);
  if (colours.earthShade) for (const shape of level.earthShade ?? []) g.poly(flip(shape)).fill(colours.earthShade);
  for (const shape of level.caves) g.poly(flip(shape)).fill(colours.cave);
  for (const stroke of level.strokes) {
    if (stroke.points.length < 2) continue;
    const style = colours.strokes[stroke.style];
    if (style.slab) {
      const under = [...stroke.points].reverse().map(([x, y]) => [x, y - style.slab!] as GroundPoint);
      g.poly(flip([...stroke.points, ...under])).fill(style.colour);
    }
    g.poly(flip(stroke.points), false).stroke({ color: style.colour, width: style.width, join: 'round', cap: 'round' });
    if (!style.light) continue;
    g.poly(flip(stroke.points.map(([x, y]) => [x, y + 0.08] as GroundPoint)), false).stroke({
      color: style.light,
      width: 0.08,
      join: 'round',
      cap: 'round',
    });
  }
  if (!colours.craters) for (const shape of level.earth) drawPebbles(g, shape, level.caves, colours.pebble);
  return g;
}

/** The road's height at x, between the two corners either side of it. */
function roadHeight(road: readonly (readonly [number, number])[], x: number): number {
  const next = road.findIndex(([px]) => px >= x);
  if (next <= 0) return road.at(next)![1];
  const [x0, y0] = road[next - 1]!;
  const [x1, y1] = road[next]!;
  return x1 === x0 ? y1 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
}

/** Sizes of the little craters on the Moon artboard: half widths, metres. */
const CRATER_MARKS_M = [0.75, 1.05, 0.9, 0.7] as const;

/** Little round craters dotted over the moon's rock, as on its artboard: a flat oval with a darker one inside. */
function drawCraterMarks(level: LevelData, colours: { rim: string; hollow: string }): Graphics {
  // In centimetres, so small ovals stay round.
  const marks = new Graphics();
  marks.scale.set(0.01);
  const road = level.chains.filter((c) => !c.loop).flatMap((c) => c.points);
  let i = 0;
  for (let x = level.bounds.left + 3; x < level.bounds.right - 3; x += 3.7 + ((i * 7) % 5) * 0.6, i++) {
    const half = CRATER_MARKS_M[i % CRATER_MARKS_M.length]!;
    // Below the lowest ground anywhere over it, so none pokes out of a slope.
    const under = [x - half, x, x + half].map((at) => roadHeight(road, at));
    const y = Math.min(...under) - 1.3 - ((i * 3) % 4) * 0.75;
    marks.ellipse(x * 100, -y * 100, half * 100, half * 30).fill(colours.rim);
    marks.ellipse(x * 100, (-y + 0.045) * 100, half * 80, half * 20).fill(colours.hollow);
  }
  return marks;
}

/**
 * Each sinking pit as bands of darker and darker sand under its surface, like
 * the design's pit. It's drawn in front of the cars, so a car sinking into
 * the pit goes down into the sand rather than through the ground.
 */
function drawPits(g: Graphics, level: LevelData): void {
  const bands = ['#b06a24', '#8a4e17', '#5e330c'];
  const bandDepth = PIT_DEPTH_DRAWN / bands.length;
  for (const chain of level.chains) {
    if (chain.surface !== 'sinking') continue;
    const surface = chain.points;
    const left = surface[0]![0];
    const right = surface[surface.length - 1]![0];
    // Bands nest like the design's ovals: deepest in the middle, thinning to nothing at the pit's edges.
    const taper = (x: number) => Math.sqrt(Math.sin((Math.PI * (x - left)) / (right - left)));
    bands.forEach((colour, i) => {
      const upper = surface.map(([x, y]) => [x, y - i * bandDepth * taper(x)] as GroundPoint);
      const lower = [...surface].reverse().map(([x, y]) => [x, y - (i + 1) * bandDepth * taper(x)] as GroundPoint);
      g.poly(flip([...upper, ...lower])).fill(colour);
    });
    // The pit's lip: a sandy line along the surface, so it reads as sand a car rests on.
    g.poly(flip(surface), false).stroke({ color: '#d98f3a', width: 0.12, join: 'round', cap: 'round' });
  }
}

/** Pebbles at steady spacing, a little below the top of the earth. */
function drawPebbles(g: Graphics, outline: readonly GroundPoint[], caves: readonly GroundPoint[][], colour: string): void {
  for (let i = 0; i < outline.length - 1; i++) {
    const [ax, ay] = outline[i]!;
    const [bx, by] = outline[i + 1]!;
    if (Math.abs(bx - ax) < 0.5) continue;
    const length = Math.hypot(bx - ax, by - ay);
    for (let d = 2.5; d < length; d += 5.5) {
      const t = d / length;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      const below = 1 + ((x * 7.3) % 2.2);
      if (!inside(outline, x, y - below - 0.3)) continue;
      if (caves.some((cave) => inside(cave, x, y - below))) continue;
      g.roundRect(x - 0.35, -y + below, 0.7, 0.26, 0.13).fill(colour);
    }
  }
}

/** Even-odd point-in-polygon test. */
function inside(polygon: readonly GroundPoint[], x: number, y: number): boolean {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) result = !result;
  }
  return result;
}
