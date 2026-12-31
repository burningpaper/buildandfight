/**
 * What the silly weapons fire, everybody's alike, and the splats, pops and
 * bangs it ends in. Drawn into the world container, in metres with y flipped.
 *
 * The run owns the shots; this draws whatever is in its list. A splat
 * outlives its shot, so this remembers those until they've faded. A glove and
 * a plunger are fixed to a vehicle by a spring or a rope, which has to start
 * from where that vehicle is now: that's what `tethers` are.
 *
 * Pictures come from a pool (spritePool.ts). Lines are redrawn each frame.
 */
import { Container, Graphics } from 'pixi.js';
import { BOOMBOX } from '../../../shared/sim/silly/boombox.ts';
import type { SillyId, SillyShot } from '../../../shared/sim/silly/index.ts';
import type { Tether } from './sillyGun.ts';
import { shotSize } from './shellView.ts';
import { circle, drawRope, drawSpring, type Point } from './sillyLines.ts';
import { SpritePool, type ShotArt } from './spritePool.ts';
import type { TextureSet } from './textures.ts';

/** How far the boom box's ring spreads, and how long it takes. */
const { reachM: RING_REACH_M = 7, seconds: RING_SECONDS = 0.5 }: { shells: number; reachM?: number; seconds?: number } = BOOMBOX;
export const MUSIC_COLOURS = [0xff6fae, 0xffd84d, 0x35c7b4] as const;
const GOO = { dark: 0x2c6b12, light: 0x7fd83a } as const;
const DUCK_LIGHT = 0xff4b5c;

/** How wide each is drawn, metres. Bigger than on the weapon, to be seen on a phone. */
const WIDTH = { banana: 0.8, pie: 0.85, snowball: 0.44, plunger: 0.8, bubble: 0.86, glove: 0.95, slime: 0.6, note: 0.36, duck: 0.72, kernel: 0.38 } as const;

/** How long what it leaves behind is seen, seconds. */
const ENDING_SECONDS: Record<SillyId, number> = {
  banana: 0.2, pie: 0.7, snowman: 0.35, plunger: 0.22, bubble: 0.28, punch: 0.18, slime: 0.45, boombox: 0.3, quack: 0.55, popcorn: 0.35,
};
const HIT_SECONDS = 0.25;
/** These go straight on through what they hit, so a hit has a mark of its own. */
const MARKS_HITS: ReadonlySet<SillyId> = new Set(['banana', 'punch']);
/** A glove or a plunger was fired from no further than this from the vehicle it's fixed to, metres. */
const TETHER_REACH_M = 6;

interface Ending extends Point {
  kind: SillyId | 'hit';
  age: number;
  size: number;
}

/** How far the ring has spread after this long, metres. */
export const ringAt = (age: number): number => RING_REACH_M * Math.min(1, age / RING_SECONDS);

/** The blinking light on a duck: quicker and quicker, but never more than three times a second. */
export const duckLit = (age: number): boolean => Math.sin(Math.min(age, 4.5) * (4 + 1.4 * age)) > 0;

/** The tether of this kind nearest to `from` (world, y up), if one is near enough to be the one. */
export function tetherFor(tethers: readonly Tether[], kind: SillyId, from: Point): Tether | null {
  let best: Tether | null = null;
  let nearest = TETHER_REACH_M;
  for (const tether of tethers) {
    const away = Math.hypot(tether.x - from.x, tether.y - from.y);
    if (tether.kind !== kind || away > nearest) continue;
    best = tether;
    nearest = away;
  }
  return best;
}

export class SillyView {
  readonly root = new Container();
  /** Under the pictures. */
  private readonly lines = new Graphics();
  /** Over them. */
  private readonly lights = new Graphics();
  private readonly pool: SpritePool;
  private readonly endings: Ending[] = [];
  /** A plunger has just stuck to something, so it isn't coming back by itself. */
  private stuck = false;
  private readonly draw: Record<SillyId, (shot: SillyShot, tethers: readonly Tether[]) => void> = {
    banana: (shot) => this.banana(shot),
    pie: (shot) => this.pie(shot),
    snowman: (shot) => this.snowball(shot),
    plunger: (shot, tethers) => this.plunger(shot, tethers),
    bubble: (shot) => this.bubble(shot),
    punch: (shot, tethers) => this.glove(shot, tethers),
    slime: (shot) => this.slime(shot),
    boombox: (shot) => this.music(shot.x, -shot.y, ringAt(shot.age), 1),
    quack: (shot) => this.duck(shot),
    popcorn: (shot) => this.kernel(shot),
  };

  constructor(
    textures: TextureSet,
    private readonly calm: boolean,
  ) {
    this.pool = new SpritePool(textures);
    this.root.addChild(this.lines, this.pool.root, this.lights);
  }

  /** A shot's last moment. */
  ended(kind: SillyId, x: number, y: number, power?: number): void {
    const stuck = kind === 'plunger' && this.stuck;
    this.stuck = false;
    if (!stuck) this.endings.push({ kind, x, y, age: 0, size: shotSize(power) });
  }

  hit(kind: SillyId, x: number, y: number, power?: number): void {
    if (kind === 'plunger') this.stuck = true;
    if (MARKS_HITS.has(kind)) this.endings.push({ kind: 'hit', x, y, age: 0, size: shotSize(power) * (kind === 'punch' ? 1.5 : 0.9) });
  }

  update(shots: readonly SillyShot[], dt: number, tethers: readonly Tether[] = []): void {
    this.lines.clear();
    this.lights.clear();
    this.pool.start();
    for (const tether of tethers) tether.out = false;
    for (const shot of shots) this.draw[shot.kind](shot, tethers);
    for (let i = this.endings.length - 1; i >= 0; i--) {
      const ending = this.endings[i]!;
      ending.age += dt;
      const life = ending.age / (ending.kind === 'hit' ? HIT_SECONDS : ENDING_SECONDS[ending.kind]);
      if (life >= 1) this.endings.splice(i, 1);
      else this.drawEnding(ending, life, tethers);
    }
    this.pool.finish();
  }

  /** Turning at this many radians a second, or still with Reduce Motion on. */
  private spin(age: number, speed: number): number {
    return this.calm ? 0 : age * speed;
  }

  /** Coming back, it spins the other way. */
  private banana({ x, y, vx, vy, age, turned, power }: SillyShot): void {
    const width = WIDTH.banana * shotSize(power);
    const turn = this.spin(age, turned ? -16 : 16);
    if (!this.calm) for (const [back, alpha] of [[0.07, 0.15], [0.035, 0.32]] as const) this.pool.draw('banana', { x: x - vx * back, y: -(y - vy * back), width, turn: turn - back * 60, alpha });
    this.pool.draw('banana', { x, y: -y, width, turn });
  }

  private pie({ x, y, vx, age, power }: SillyShot): void {
    this.pool.draw('pie', { x, y: -y, width: WIDTH.pie * shotSize(power), turn: this.spin(age, vx < 0 ? -5 : 5) });
  }

  private snowball({ x, y, vx, vy, age, n, power }: SillyShot): void {
    const width = WIDTH.snowball * shotSize(power) * (n % 2 ? 0.85 : 1.1);
    if (!this.calm) for (const [back, size] of [[0.045, 0.6], [0.08, 0.35]] as const) this.pool.draw('snowball', { x: x - vx * back, y: -(y - vy * back), width: width * size, alpha: 0.7 });
    this.pool.draw('snowball', { x, y: -y, width, turn: this.spin(age, 7) });
  }

  private plunger({ x, y, vx, vy, fromX, fromY, power }: SillyShot, tethers: readonly Tether[]): void {
    const tether = tetherFor(tethers, 'plunger', { x: fromX, y: fromY });
    if (tether) tether.out = true;
    this.cupOnRope(tether ?? { x: fromX, y: fromY }, { x, y }, Math.atan2(-vy, vx), shotSize(power));
  }

  private cupOnRope(from: Point, { x, y }: Point, turn: number, size: number): void {
    const width = WIDTH.plunger * size;
    const stickEnd = { x: x - Math.cos(turn) * width * 0.7, y: -y - Math.sin(turn) * width * 0.7 };
    // Until its stick is clear of the tube there's no rope to see.
    const clear = (stickEnd.x - from.x) * Math.cos(turn) + (stickEnd.y + from.y) * Math.sin(turn);
    if (clear > 0) drawRope(this.lines, { x: from.x, y: -from.y }, stickEnd, Math.min(0.12, clear * 0.1));
    this.pool.draw('plunger', { x, y: -y, width, turn });
  }

  private bubble({ x, y, age, n, power }: SillyShot): void {
    const wobble = this.calm ? 0 : 0.09 * Math.sin(age * 10 + n * 2);
    // Blown up as it leaves the horn.
    const grown = Math.min(1, 0.45 + age * 4);
    this.pool.draw('bubble', { x, y: -y, width: WIDTH.bubble * shotSize(power) * grown * (1 + wobble), stretch: (1 - wobble) / (1 + wobble) });
  }

  private glove({ x, y, fromX, fromY, vx, vy, power }: SillyShot, tethers: readonly Tether[]): void {
    const tether = tetherFor(tethers, 'punch', { x: fromX, y: fromY });
    if (tether) tether.out = true;
    this.gloveOnSpring(tether ?? { x: fromX, y: fromY }, { x, y }, { x: vx, y: vy }, shotSize(power));
  }

  private gloveOnSpring(from: Point, to: Point, way: Point, size: number): void {
    const apart = Math.hypot(to.x - from.x, to.y - from.y) > 0.3;
    const turn = apart ? Math.atan2(-(to.y - from.y), to.x - from.x) : Math.atan2(-way.y, way.x);
    const width = WIDTH.glove * size;
    drawSpring(this.lines, { x: from.x, y: -from.y }, { x: to.x - Math.cos(turn) * width * 0.4, y: -to.y - Math.sin(turn) * width * 0.4 });
    this.pool.draw('glove', { x: to.x, y: -to.y, width, turn });
  }

  /** Each blob trails a string of goo, so that a few of them look like one squirt. */
  private slime({ x, y, vx, vy, power }: SillyShot): void {
    const size = shotSize(power);
    const tail = 0.055;
    for (const [color, width] of [[GOO.dark, 0.26], [GOO.light, 0.14]] as const) {
      this.lines.moveTo(x - vx * tail, -(y - vy * tail)).lineTo(x, -y).stroke({ color, width: width * size, cap: 'round' });
    }
    this.pool.draw('slime', { x, y: -y, width: WIDTH.slime * size, turn: Math.atan2(-vy, vx) });
  }

  private kernel({ x, y, age, n, power }: SillyShot): void {
    this.pool.draw('kernel', { x, y: -y, width: WIDTH.kernel * shotSize(power) * (n % 2 ? 0.85 : 1.05), turn: n + this.spin(age, n % 2 ? 12 : -12) });
  }

  private duck({ x, y, vx, vy, age, turned, power }: SillyShot): void {
    const width = WIDTH.duck * shotSize(power);
    const flip = vx < 0;
    const waddling = turned && Math.abs(vx) > 0.1 && !this.calm;
    const lean = waddling ? 0.2 * Math.sin(age * 16) : turned || this.calm ? 0 : Math.max(-0.5, Math.min(0.5, -vy * 0.04)) * (flip ? -1 : 1);
    this.pool.draw('duck', { x, y: -y, width, flip, turn: lean });
    // The light is at (17, -59) in the picture, which is held at (0, -11) and is 90 wide.
    const unit = width / 90;
    const [ax, ay] = [17 * unit * (flip ? -1 : 1), -48 * unit];
    const light = { x: x + ax * Math.cos(lean) - ay * Math.sin(lean), y: -y + ax * Math.sin(lean) + ay * Math.cos(lean) };
    if (!this.calm && !duckLit(age)) return;
    circle(this.lights, light.x, light.y, 17 * unit).fill({ color: DUCK_LIGHT, alpha: 0.4 });
    circle(this.lights, light.x, light.y, 8 * unit).fill(0xff8a94);
  }

  /** Three rings of sound going out, with notes riding on them. */
  private music(x: number, y: number, reach: number, alpha: number): void {
    MUSIC_COLOURS.forEach((color, i) => {
      const r = reach - i * 0.55;
      if (r > 0.2) circle(this.lines, x, y, r).stroke({ color, width: 0.2 - i * 0.03, alpha: alpha * (0.95 - i * 0.2) });
    });
    if (reach < 0.8) return;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.35;
      const r = reach - 0.5 - (i % 3) * 0.35;
      this.pool.draw('note', { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, width: WIDTH.note * (1 + (i % 2) * 0.3), turn: 0.25 * Math.sin(i * 2), alpha, tint: MUSIC_COLOURS[i % 3]! });
    }
  }

  private drawEnding(ending: Ending, life: number, tethers: readonly Tether[]): void {
    const { kind, x, size } = ending;
    const y = -ending.y;
    const fade = 1 - life;
    // Reduce Motion: they show where they are, and only fade.
    const grow = this.calm ? 0.6 : 1 - fade ** 3;
    switch (kind) {
      case 'hit':
        this.burst('pow', x, y, 0.9 * size * (0.6 + 0.5 * grow), fade);
        break;
      case 'pie':
        this.pool.draw('cream', { x, y: y + 0.25 * life * (this.calm ? 0 : 1), width: 1.35 * size * (0.45 + 0.65 * grow), alpha: Math.min(1, fade * 2.5) });
        this.scatter(x, y, 9, 1.5 * size * grow, 0.13 * size, 0xfffaf0, fade);
        break;
      case 'snowman':
        circle(this.lines, x, y, size * (0.25 + 0.4 * grow)).fill({ color: 0xffffff, alpha: 0.75 * fade });
        this.scatter(x, y, 6, 0.75 * size * grow, 0.09 * size, 0xffffff, fade);
        break;
      case 'bubble':
        circle(this.lines, x, y, size * (0.42 + 0.2 * grow)).stroke({ color: 0xffffff, width: 0.06, alpha: fade });
        this.scatter(x, y, 8, size * (0.5 + 0.35 * grow), 0.05, 0xffffff, fade);
        break;
      case 'slime':
        this.splash(x, y, size, grow, fade);
        break;
      case 'boombox':
        this.music(x, y, RING_REACH_M, fade);
        break;
      case 'quack':
        this.boom(x, y, size, grow, fade);
        break;
      case 'popcorn':
        this.pool.draw('kernel', { x, y: y + (this.calm ? 0 : 1.6 * life * life - 0.7 * life), width: WIDTH.kernel * size, turn: x, alpha: fade });
        break;
      case 'plunger':
      case 'punch':
        this.pullBack(ending, kind, life, tethers);
        break;
      case 'banana':
        // Caught.
        break;
    }
  }

  /** In front of the lines, turned so that no two in a row look the same. */
  private burst(art: ShotArt, x: number, y: number, width: number, alpha: number): void {
    this.pool.draw(art, { x, y, width, alpha: Math.min(1, alpha * 2), turn: x * 3 });
  }

  /** Bits flying out from the middle. */
  private scatter(x: number, y: number, count: number, reach: number, size: number, color: number, alpha: number): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.4;
      const far = reach * (i % 2 ? 0.75 : 1);
      circle(this.lines, x + Math.cos(a) * far, y + Math.sin(a) * far, size * (i % 3 ? 0.7 : 1)).fill({ color, alpha });
    }
  }

  /** Blobs of goo thrown outwards, long and short by turns. */
  private splash(x: number, y: number, size: number, grow: number, alpha: number): void {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + x;
      const far = size * grow * (i % 2 ? 0.45 : 0.7);
      this.pool.draw('slime', { x: x + Math.cos(a) * far, y: y + Math.sin(a) * far, width: WIDTH.slime * size * (i % 2 ? 0.95 : 0.65), turn: a, alpha });
    }
  }

  /** BOOM: a star, a puff and a ring of yellow feathers. */
  private boom(x: number, y: number, size: number, grow: number, fade: number): void {
    circle(this.lines, x, y, 2 * size * grow).fill({ color: 0xffd23a, alpha: 0.3 * fade });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const far = 2 * size * grow;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const [fx, fy] = [x + cos * far, y + sin * far];
      this.lines.poly([fx - cos * 0.28, fy - sin * 0.28, fx - sin * 0.11, fy + cos * 0.11, fx + cos * 0.28, fy + sin * 0.28, fx + sin * 0.11, fy - cos * 0.11]).fill({ color: 0xffd23a, alpha: fade });
    }
    this.burst('boom', x, y, 2.9 * size * (0.4 + 0.6 * grow), fade);
  }

  /** The glove springs back into its box, and the plunger that stuck to nothing is reeled in. */
  private pullBack({ x, y, size }: Ending, kind: 'plunger' | 'punch', life: number, tethers: readonly Tether[]): void {
    const tether = tetherFor(tethers, kind, { x, y }) ?? tethers.find((t) => t.kind === kind);
    if (!tether) return;
    tether.out = true;
    const back = { x: x + (tether.x - x) * life, y: y + (tether.y - y) * life };
    const way = { x: x - tether.x, y: y - tether.y };
    if (kind === 'punch') this.gloveOnSpring(tether, back, way, size);
    else this.cupOnRope(tether, back, Math.atan2(-way.y, way.x), size);
  }
}
