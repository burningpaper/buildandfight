/**
 * The dark, and the lights in it: Spooky Manor, and anywhere else that is dark.
 *
 * The dark is one see-through picture over the whole screen, a quarter of a
 * metre to each of its dots. Every frame each light rubs out the dots near it,
 * and the graphics chip smooths the picture out as it stretches it. That's a
 * few thousand sums and one small picture a frame, however many lights there
 * are, with no blurs and no filters: it has to be nothing to an iPad.
 *
 * LightGrid is the sums alone, so a test can ask how dark a place would be.
 *
 * Metres, y up, as in the level.
 */
import { BufferImageSource, Container, Sprite, Texture } from 'pixi.js';
import { countPart, type Build } from '../../../shared/build.ts';
import type { VehiclePose } from '../../../shared/sim/vehicle.ts';
import { paint } from './living/paint.ts';
import type { Screen, SeenVehicle } from './placeViews.ts';

/** Never darker than this, however dark a level says it is: nobody should be lost, or scared. */
export const DARKEST = 0.78;
/** One dot of the picture, metres. */
const DOT_M = 0.25;
/** As many dots as the widest screen needs, and a few over. */
const COLUMNS = 168;
const ROWS = 84;
const MARGIN_M = 1;
/** Times this, one number from 0 to 255 fills a dot's red, green, blue and alpha at once. */
const ALL_FOUR = 0x01010101;
/** The colour of the dark: night, not black. */
const NIGHT = 0x0a0724;

export interface Light {
  x: number;
  y: number;
  /** Its light has faded to nothing this far away, metres. */
  reach: number;
  /** How much of the dark it takes away at its middle, 0 to 1. */
  strength: number;
  /** Shines one way only: this way (a step one metre long), and this much wider to either side with every metre. */
  beam?: { dx: number; dy: number; spread: number };
}

/** How far a vehicle's lights reach: the beam ahead, and the pool around it, metres. */
export interface LightReach {
  ahead: number;
  around: number;
}

const HEADLIGHTS: LightReach = { ahead: 15, around: 5.5 };
/** The Crystal lamp. */
const LAMP: LightReach = { ahead: 24, around: 9 };

export const lightReach = (build: Build): LightReach => (countPart(build, 'lamp') > 0 ? LAMP : HEADLIGHTS);

/** Where the headlights are, from the middle of a vehicle, metres. */
const NOSE = { ahead: 1.5, up: 0.1 } as const;
/** Metres to either side with every metre along. */
const BEAM_SPREAD = 0.36;
/** The beam dips a little, as headlights do. */
const BEAM_DIP = 0.03;
/** Going backwards this fast, it shines behind it too, or nobody could turn back for anything. */
const BACKING = { from: 1, full: 4, share: 0.7 } as const;

/** Where a vehicle's headlights are, and which way they point. */
export function headlightOf({ x, y, angle, roll = 1 }: VehiclePose): { x: number; y: number; angle: number } {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const up = NOSE.up * roll;
  return { x: x + cos * NOSE.ahead - sin * up, y: y + sin * NOSE.ahead + cos * up, angle: angle - BEAM_DIP * Math.sign(roll) };
}

export function vehicleLights({ pose, build }: SeenVehicle): Light[] {
  const { ahead, around } = lightReach(build);
  const lamp = headlightOf(pose);
  const beam = (angle: number, spread: number) => ({ dx: Math.cos(angle), dy: Math.sin(angle), spread });
  const lights: Light[] = [
    { x: pose.x, y: pose.y + 0.5, reach: around, strength: 0.95 },
    { x: lamp.x, y: lamp.y, reach: ahead, strength: 1, beam: beam(lamp.angle, BEAM_SPREAD) },
  ];
  const backing = Math.min(1, (-pose.vx - BACKING.from) / (BACKING.full - BACKING.from));
  if (backing > 0) lights.push({ x: pose.x - 1, y: pose.y, reach: ahead * BACKING.share, strength: 0.9 * backing, beam: beam(pose.angle + Math.PI + BEAM_DIP, BEAM_SPREAD * 1.3) });
  return lights;
}

/** 1 up to `from`, 0 from `to`, and smooth between. */
function fadeOut(value: number, from: number, to: number): number {
  const u = Math.max(0, Math.min(1, (to - value) / (to - from)));
  return u * u * (3 - 2 * u);
}

/** How much of the dark a light takes away at (dx, dy) from it, 0 to its strength. */
export function shineAt({ reach, strength, beam }: Light, dx: number, dy: number): number {
  const away = Math.sqrt(dx * dx + dy * dy);
  if (away >= reach) return 0;
  if (!beam) return strength * fadeOut(away, reach * 0.25, reach);
  const along = dx * beam.dx + dy * beam.dy;
  const aside = Math.abs(dy * beam.dx - dx * beam.dy);
  if (aside >= along * beam.spread) return 0;
  return strength * fadeOut(away, reach * 0.25, reach) * fadeOut(aside / along, beam.spread * 0.45, beam.spread);
}

/** How dark it is, dot by dot: 0 is full light. */
export class LightGrid {
  /** Row by row, from the top. */
  readonly dots = new Float32Array(COLUMNS * ROWS);
  left = 0;
  top = 0;
  dot = DOT_M;
  columns = 0;
  rows = 0;

  /** Covers the screen with the dark of each place, `darkAt(x)`. */
  start({ left, width, bottom, height }: Screen, darkAt: (x: number) => number): void {
    this.dot = Math.max(DOT_M, (width + 2 * MARGIN_M) / (COLUMNS - 1), (height + 2 * MARGIN_M) / (ROWS - 1));
    // On whole dots, so lights that stand still don't shimmer as the screen slides past them.
    this.left = Math.floor((left - MARGIN_M) / this.dot) * this.dot;
    this.top = Math.ceil((bottom + height + MARGIN_M) / this.dot) * this.dot;
    this.columns = Math.min(COLUMNS, Math.ceil((left + width + MARGIN_M - this.left) / this.dot));
    this.rows = Math.min(ROWS, Math.ceil((this.top - bottom + MARGIN_M) / this.dot));
    for (let column = 0; column < this.columns; column++) {
      const dark = Math.min(DARKEST, darkAt(this.left + (column + 0.5) * this.dot));
      for (let row = 0; row < this.rows; row++) this.dots[row * COLUMNS + column] = dark;
    }
  }

  shine(light: Light): void {
    const { x, y, reach } = light;
    const [c0, c1] = [this.columnAt(x - reach), this.columnAt(x + reach)];
    const [r0, r1] = [this.rowAt(y + reach), this.rowAt(y - reach)];
    for (let row = Math.max(0, r0); row <= Math.min(this.rows - 1, r1); row++) {
      const dy = this.top - (row + 0.5) * this.dot - y;
      for (let column = Math.max(0, c0); column <= Math.min(this.columns - 1, c1); column++) {
        const lit = shineAt(light, this.left + (column + 0.5) * this.dot - x, dy);
        if (lit > 0) this.dots[row * COLUMNS + column]! *= 1 - lit;
      }
    }
  }

  /** How dark it is at (x, y), 0 to 1. Off the screen, null. */
  at(x: number, y: number): number | null {
    const [column, row] = [this.columnAt(x), this.rowAt(y)];
    return column < 0 || row < 0 || column >= this.columns || row >= this.rows ? null : this.dots[row * COLUMNS + column]!;
  }

  private columnAt = (x: number) => Math.floor((x - this.left) / this.dot);
  private rowAt = (y: number) => Math.floor((this.top - y) / this.dot);
}

/** The dark on screen, with the beams of the headlights faintly showing in it. */
export class Darkness {
  readonly root = new Container();
  readonly grid = new LightGrid();
  /** White, as see-through as the place is light: the picture's tint makes it night. */
  private readonly pixels = new Uint32Array(COLUMNS * ROWS);
  private readonly source = new BufferImageSource({ resource: new Uint8Array(this.pixels.buffer), width: COLUMNS, height: ROWS, format: 'rgba8unorm', alphaMode: 'premultiplied-alpha', scaleMode: 'linear' });
  private readonly picture = new Sprite(new Texture({ source: this.source }));
  private readonly beamTexture = paintBeam();
  private readonly beams: Sprite[] = [];

  constructor() {
    this.picture.tint = NIGHT;
    this.root.addChild(this.picture);
  }

  /** `darkAt(x)` is how much of the light is gone there, 0 to 1. */
  update(screen: Screen, darkAt: (x: number) => number, vehicles: readonly SeenVehicle[], lights: readonly Light[]): void {
    const { grid, pixels, picture } = this;
    grid.start(screen, darkAt);
    for (const light of lights) grid.shine(light);
    for (const vehicle of vehicles) for (const light of vehicleLights(vehicle)) grid.shine(light);
    for (let i = 0; i < pixels.length; i++) pixels[i] = Math.round(grid.dots[i]! * 255) * ALL_FOUR;
    this.source.update();
    picture.position.set(grid.left, -grid.top);
    picture.scale.set(grid.dot);
    this.drawBeams(vehicles);
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.picture.texture.destroy(true);
    this.beamTexture.destroy(true);
  }

  private drawBeams(vehicles: readonly SeenVehicle[]): void {
    vehicles.forEach(({ pose, build }, i) => {
      const beam = this.beams[i] ?? this.addBeam();
      const { x, y, angle } = headlightOf(pose);
      const { ahead } = lightReach(build);
      beam.visible = true;
      beam.position.set(x, -y);
      beam.rotation = -angle;
      beam.scale.set((ahead * 0.8) / beam.texture.width, (2 * BEAM_SPREAD * 0.8 * ahead * 0.8) / beam.texture.height);
    });
    for (let i = vehicles.length; i < this.beams.length; i++) this.beams[i]!.visible = false;
  }

  private addBeam(): Sprite {
    const beam = new Sprite({ texture: this.beamTexture, tint: 0xfff3c4, alpha: 0.26 });
    beam.anchor.set(0, 0.5);
    this.beams.push(beam);
    this.root.addChild(beam);
    return beam;
  }
}

/** A beam from the left, fading as it goes and soft at its edges. */
function paintBeam(): Texture {
  return paint(256, 128, (g) => {
    for (let x = 0; x < 256; x++) {
      const half = 2 + (x / 256) * 62;
      const along = (1 - x / 256) ** 1.3;
      const across = g.createLinearGradient(0, 64 - half, 0, 64 + half);
      across.addColorStop(0, 'rgba(255,255,255,0)');
      across.addColorStop(0.3, `rgba(255,255,255,${along})`);
      across.addColorStop(0.7, `rgba(255,255,255,${along})`);
      across.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = across;
      g.fillRect(x, 64 - half, 1, half * 2);
    }
  }, { scale: 1 });
}
