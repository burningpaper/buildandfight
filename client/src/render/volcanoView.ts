/**
 * Dino Volcano's own things on screen, from the design's LevelVolcano
 * artboard: slopping lava, yellow going to red, with bright streaks and dark
 * crusts sliding along it, and dark stone pillars with wide mauve caps. Bubbles swell and pop
 * on the lava, and it spits.
 *
 * A pillar with orange cracks in it is one that crumbles, so you can tell
 * before you land. When somebody does, the cracks spread and glow and it
 * shudders; then it drops into the lava, and later pushes back up out of it.
 *
 * With Reduce Motion on, the streaks stay put and nothing shudders: the
 * cracks still brighten, because they say how long you've got.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres so round
 * things stay round (see DustView).
 */
import { Container, FillGradient, Graphics } from 'pixi.js';
import type { GroundPoint } from '../../../shared/level/features.ts';
import type { Lava, LavaPool } from '../../../shared/sim/lava.ts';
import { PILLAR, type Pillar, type Pillars } from '../../../shared/sim/pillars.ts';
import { SHADE_M, capMetres, destroyWithShapes, textured, type GroundPaint } from './ground/groundView.ts';
import { columnsAlong, roundEnds } from './ground/strips.ts';

const CM = 100;
const LAVA_COLOUR = '#ff6a1f';
const SKIN = '#ffd35a';
const STREAK = '#fff08c';
const CRUST = '#5a1414';
const CRACK = '#ff8a3d';
const CRACK_HOT = '#ffe08a';
const GLOW = '#ff6a1f';

/** How deep the lava is drawn: past the bottom of any screen. */
const LAVA_DEPTH_M = 40;
/** The lava goes from yellow to dark red over this much. */
const LAVA_FADE_M = 2.4;
/** How far its glow reaches up. */
const GLOW_M = 3.1;
const DEEP = '#c42a16';

const down = (...stops: string[]) =>
  new FillGradient({ start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, colorStops: stops.map((color, i) => ({ offset: i / (stops.length - 1), color })) });
const MOLTEN = down('#ffb12e', '#ff5a1f', DEEP);
const HAZE = down('rgba(255,110,30,0)', 'rgba(255,110,30,1)');

const STREAK_EVERY_M = 2.24;
const STREAK_ROWS = 7;
const BUBBLE_EVERY_M = 2.4;
const DROP_GRAVITY = 9;
const CAP_M = 0.32;
/** The cap sticks out this far past the stone on each side... */
const CAP_LIP_M = 0.12;
/** ...and the stone narrows by this much on each side, this far down. */
const WAIST = { in: 0.9, down: 9 } as const;
/** How far a pillar has to go to be out of sight under the lava, metres. */
const SUNK_M = 14;
const FALL_ACCEL = 26;

/** A number from 0 to 1 that looks random, but is always the same for the same bubble. */
const scatter = (i: number, salt: number) => {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

interface View {
  left: number;
  width: number;
}

interface PillarArt {
  root: Container;
  cracks: Graphics;
}

export class VolcanoView {
  /** Behind the earth: the lava, then the pillars standing in it. */
  readonly behind = new Container();
  private readonly lava = new Graphics();
  private readonly stones = new Container();
  private readonly pillarArt = new Map<Pillar['id'], PillarArt>();
  /** Over the pillars: lava that has risen above a cap. */
  private readonly flood = new Graphics();
  private clock = 0;
  private view: View = { left: 0, width: 0 };

  constructor(
    private readonly calm: boolean,
    private readonly paint: GroundPaint,
  ) {
    this.lava.scale.set(1 / CM);
    this.flood.scale.set(1 / CM);
    this.behind.addChild(this.lava, this.stones, this.flood);
  }

  update(lava: Lava, pillars: Pillars, dt: number, view: View): void {
    if (!this.calm) this.clock += dt;
    this.view = view;
    this.lava.clear();
    this.flood.clear();
    const seen = (from: number, to: number) => to > view.left - 2 && from < view.left + view.width + 2;
    for (const pool of lava.pools) if (seen(pool.from, pool.to)) {
      this.drawLava(pool);
      this.drawBubbling(pool, seen);
    }
    for (const pillar of pillars.pillars) {
      const left = pillar.top[0]![0];
      const right = pillar.top.at(-1)![0];
      if (!seen(left, right)) {
        const art = this.pillarArt.get(pillar.id);
        if (art) art.root.visible = false;
        continue;
      }
      this.drawPillar(pillar);
      const pool = lava.pools.find((p) => left > p.from && right < p.to);
      if (pool) this.drawFlood(pillar, pool);
    }
  }

  /** Call before the ground's paint goes. */
  destroy(): void {
    for (const { root } of this.pillarArt.values()) destroyWithShapes(root);
    this.behind.destroy({ children: true });
  }

  /**
   * Bubbles and spurts, each at its own spot and in its own time. Where and
   * when come from the clock alone, so there's nothing to keep track of.
   */
  private drawBubbling(pool: LavaPool, seen: (from: number, to: number) => boolean): void {
    if (this.calm) return;
    const g = this.lava;
    for (let i = 0; pool.from + (i + 1) * BUBBLE_EVERY_M < pool.to; i++) {
      const x = pool.from + (i + 0.35 + 0.5 * scatter(i, 1)) * BUBBLE_EVERY_M;
      if (!seen(x, x)) continue;
      const cycle = 2.2 + 2.4 * scatter(i, 2);
      const t = ((this.clock + 9 * scatter(i, 3)) % cycle) / cycle;
      const size = 0.22 + 0.24 * scatter(i, 4);
      const at = (dx: number, up: number) => [(x + dx) * CM, (-pool.y - up) * CM] as const;
      if (t < 0.6) {
        const grown = t / 0.6;
        g.ellipse(...at(0, 0), size * grown * CM, size * 1.1 * grown * CM).fill(LAVA_COLOUR).stroke({ color: SKIN, width: 0.08 * CM });
        continue;
      }
      // Pop: drops fly up and fall back in. Every third one is a real spurt.
      const spurt = i % 3 === 0;
      const drops = spurt ? 7 : 3;
      const seconds = (t - 0.6) * cycle;
      for (let d = 0; d < drops; d++) {
        const up = (spurt ? 3.6 + 3 * scatter(i, d + 5) : 2) * seconds - 0.5 * DROP_GRAVITY * seconds * seconds;
        if (up < 0) continue;
        const dx = (d / (drops - 1) - 0.5) * (spurt ? 2.2 : 1.8) * seconds;
        g.circle(...at(dx, up), (spurt ? 0.15 : 0.09) * CM).fill(d % 2 ? SKIN : LAVA_COLOUR);
      }
    }
  }

  private drawLava(pool: LavaPool): void {
    const g = this.lava;
    const { left, right } = this.shown(pool);
    const top = (x: number) => -pool.y - this.swell(x);
    // A warm glow over it, so rising lava is seen before it's on you.
    const pulse = 0.75 + (this.calm ? 0 : 0.25 * Math.sin(this.clock * 1.7));
    g.rect(left * CM, (-pool.y - GLOW_M) * CM, (right - left) * CM, GLOW_M * CM).fill({ fill: HAZE, alpha: 0.42 * pulse });
    const surface: number[] = [];
    for (let x = left; x < right; x += 0.2) surface.push(x * CM, top(x) * CM);
    const deep = -pool.y + LAVA_FADE_M;
    g.poly([...surface, right * CM, top(right) * CM, right * CM, deep * CM, left * CM, deep * CM]).fill(MOLTEN);
    g.rect(left * CM, (deep - 0.01) * CM, (right - left) * CM, LAVA_DEPTH_M * CM).fill(DEEP);
    for (let row = 0; row < STREAK_ROWS; row++) this.drawStreaks(pool, left, right, row);
  }

  /** The part of a pool on screen, metres. */
  private shown({ from, to }: LavaPool): { left: number; right: number } {
    return { left: Math.max(from, this.view.left - 2), right: Math.min(to, this.view.left + this.view.width + 2) };
  }

  /** How far the lava's surface stands above its level here: a slow slop, too small to matter to the wheels. */
  private swell(x: number): number {
    return Math.sin(x * 1.67 + this.clock * 1.8) * 0.06 + Math.sin(x * 3.94 - this.clock * 1.2) * 0.03;
  }

  /** One row of bright streaks sliding along, with dark crusts between them. Lower rows are fainter and quicker. */
  private drawStreaks(pool: LavaPool, left: number, right: number, row: number): void {
    const g = this.lava;
    const down = -pool.y + 0.27 + row * 0.25;
    const slide = row * 0.94 + this.clock * (0.2 + row * 0.075);
    const first = Math.ceil((left - slide) / STREAK_EVERY_M);
    const wide = 0.93 + row * 0.02;
    for (let i = first; i * STREAK_EVERY_M + slide < right; i++) {
      const x = i * STREAK_EVERY_M + slide;
      // Whole streaks only: half of one would hang over the bank.
      if (x + wide < right) {
        const bend = Math.sin(this.clock + i) * 0.045;
        g.moveTo(x * CM, down * CM).lineTo((x + 0.36 + row * 0.07) * CM, (down + bend) * CM).lineTo((x + wide) * CM, down * CM);
      }
    }
    g.stroke({ color: STREAK, width: (0.09 - row * 0.006) * CM, alpha: 0.66 - row * 0.07, cap: 'round', join: 'round' });
    for (let i = first; i * STREAK_EVERY_M + slide < right; i++) {
      const x = i * STREAK_EVERY_M + slide + 1.5;
      if ((((i + row) % 4) + 4) % 4 === 0 && x > left + 0.5 && x < right - 0.5) g.ellipse(x * CM, (down + 0.12) * CM, 0.42 * CM, 0.1 * CM).fill({ color: CRUST, alpha: 0.5 });
    }
  }

  /** How far below its place a falling or growing pillar is, metres. */
  private sunk({ state, timer }: Pillar): number {
    if (state === 'gone') return Math.min(SUNK_M, 0.5 * FALL_ACCEL * timer * timer);
    if (state === 'growing') return SUNK_M * (1 - Math.min(1, timer / PILLAR.growSeconds)) ** 2;
    return 0;
  }

  private drawPillar(pillar: Pillar): void {
    let art = this.pillarArt.get(pillar.id);
    if (!art) this.pillarArt.set(pillar.id, (art = this.buildPillar(pillar)));
    const down = this.sunk(pillar);
    art.root.visible = down < SUNK_M;
    if (!art.root.visible) return;
    const shudder = pillar.state === 'cracking' && !this.calm ? Math.sin(this.clock * 60) * 0.04 : 0;
    art.root.position.set(shudder, down);
    if (pillar.crumbles) this.drawCracks(art.cracks.clear(), pillar);
  }

  /** Stone made of the level's own ground, narrowing below, with a cap that sticks out a little. */
  private buildPillar({ top }: Pillar): PillarArt {
    const { paint } = this;
    const [left, leftY] = top[0]!;
    const [right, rightY] = top.at(-1)!;
    const deep = Math.min(leftY, rightY) - PILLAR.height;
    const outline: GroundPoint[] = [
      ...top,
      [right - WAIST.in * 0.4, rightY - WAIST.down * 0.5], [right - WAIST.in, rightY - WAIST.down], [right - WAIST.in, deep],
      [left + WAIST.in, deep], [left + WAIST.in, leftY - WAIST.down], [left + WAIST.in * 0.4, leftY - WAIST.down * 0.5],
    ];
    const cap: GroundPoint[] = [[left - CAP_LIP_M, leftY], ...top, [right + CAP_LIP_M, rightY]];
    const most = capMetres(paint.look);
    const capColumns = cap.map(([x, y]) => ({ x, y, depth: most }));
    const root = new Container();
    const stone = new Graphics().poly(outline.flatMap(([x, y]) => [x, -y])).fill(paint.look.soil[2]);
    const cracks = new Graphics();
    cracks.scale.set(1 / CM);
    root.addChild(stone, paint.shadeStrip([columnsAlong(top, 0.5, SHADE_M, [outline], [])]), textured([outline], paint.detail), cracks, paint.capStrip([roundEnds(capColumns, true, true, most)]));
    this.stones.addChild(root);
    return { root, cracks };
  }

  /** The artboard's cracks: a forked line, twice over on a wide cap, growing and brightening as it gives way. */
  private drawCracks(g: Graphics, { top, state, timer }: Pillar): void {
    const at = (x: number, y: number): [number, number] => [x * CM, -y * CM];
    const share = state === 'cracking' ? Math.min(1, timer / PILLAR.crackSeconds) : state === 'gone' ? 1 : 0;
    const long = 1 + share * 1.2;
    const [left] = top[0]!;
    const [right, y] = top.at(-1)!;
    const lines: [number, number][][] = [[[0, 0], [0.45, -1.1], [0.15, -2.2]], [[1.1, -0.1], [0.8, -1]]];
    const trace = () => {
      for (const middle of [0.28, 0.68]) {
        const x0 = left + (right - left) * middle;
        for (const line of lines) {
          line.forEach(([dx, dy], i) => {
            const point = at(x0 + dx * long, y - CAP_M + dy * long);
            if (i === 0) g.moveTo(...point);
            else g.lineTo(...point);
          });
        }
      }
    };
    if (share > 0) {
      trace();
      g.stroke({ color: GLOW, width: 0.34 * CM, alpha: 0.35 * share, cap: 'round', join: 'round' });
    }
    trace();
    g.stroke({ color: share > 0.4 ? CRACK_HOT : CRACK, width: (0.08 + 0.05 * share) * CM, cap: 'round', join: 'round' });
  }

  /** Lava over a pillar it has covered. */
  private drawFlood(pillar: Pillar, pool: LavaPool): void {
    const lowest = Math.min(...pillar.top.map(([, y]) => y));
    if (pool.y <= lowest || this.sunk(pillar) > 0) return;
    const left = pillar.top[0]![0] - CAP_LIP_M * 2;
    const right = pillar.top.at(-1)![0] + CAP_LIP_M * 2;
    const box = [left * CM, -pool.y * CM, (right - left) * CM] as const;
    this.flood.rect(...box, LAVA_FADE_M * CM).fill(MOLTEN);
    this.flood.rect(box[0], box[1] + (LAVA_FADE_M - 0.01) * CM, box[2], LAVA_DEPTH_M * CM).fill(DEEP);
  }
}
