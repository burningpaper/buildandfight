/**
 * Dino Volcano's own things on screen, from the design's LevelVolcano
 * artboard: bright orange lava with a yellow skin and yellow streaks sliding
 * along it, and dark stone pillars with wide mauve caps. Bubbles swell and pop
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
import { Container, Graphics } from 'pixi.js';
import type { Lava, LavaPool } from '../../../shared/sim/lava.ts';
import { PILLAR, type Pillar, type Pillars } from '../../../shared/sim/pillars.ts';

const CM = 100;
const LAVA_COLOUR = '#ff6a1f';
const SKIN = '#ffd35a';
const STONE = '#2b1728';
const CAP = '#6b3a4c';
const CRACK = '#ff8a3d';
const CRACK_HOT = '#ffe08a';
const GLOW = '#ff6a1f';

/** The yellow skin on top of the lava, metres (14 px on the artboard). */
const SKIN_M = 0.22;
/** How deep the lava is drawn: past the bottom of any screen. */
const LAVA_DEPTH_M = 40;
const STREAK_EVERY_M = 5.5;
const STREAK_SPEED = 0.7;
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

export class VolcanoView {
  /** Behind the earth: the lava, then the pillars standing in it. */
  readonly behind = new Container();
  private readonly lava = new Graphics();
  private readonly stones = new Graphics();
  /** Over the pillars: lava that has risen above a cap. */
  private readonly flood = new Graphics();
  private clock = 0;

  constructor(private readonly calm: boolean) {
    for (const g of [this.lava, this.stones, this.flood]) {
      g.scale.set(1 / CM);
      this.behind.addChild(g);
    }
  }

  update(lava: Lava, pillars: Pillars, dt: number, view: View): void {
    this.clock += dt;
    this.lava.clear();
    this.stones.clear();
    this.flood.clear();
    const seen = (from: number, to: number) => to > view.left - 2 && from < view.left + view.width + 2;
    for (const pool of lava.pools) if (seen(pool.from, pool.to)) {
      this.drawLava(pool);
      this.drawBubbling(pool, seen);
    }
    for (const pillar of pillars.pillars) {
      const left = pillar.top[0]![0];
      const right = pillar.top.at(-1)![0];
      if (!seen(left, right)) continue;
      this.drawPillar(pillar);
      const pool = lava.pools.find((p) => left > p.from && right < p.to);
      if (pool) this.drawFlood(pillar, pool);
    }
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
    const { from, to } = pool;
    const top = -pool.y;
    g.rect(from * CM, top * CM, (to - from) * CM, LAVA_DEPTH_M * CM).fill(LAVA_COLOUR);
    const drift = this.calm ? 0 : (this.clock * STREAK_SPEED) % (STREAK_EVERY_M * 3);
    for (let i = -3; i * STREAK_EVERY_M < to - from; i++) {
      const row = ((i % 3) + 3) % 3;
      const a = Math.max(from, from + i * STREAK_EVERY_M + drift);
      const b = Math.min(to, from + i * STREAK_EVERY_M + drift + 1.6 + row * 0.5);
      if (b - a > 0.3) g.roundRect(a * CM, (top + 0.7 + row * 0.75) * CM, (b - a) * CM, 0.14 * CM, 0.07 * CM).fill(SKIN);
    }
    g.rect(from * CM, top * CM, (to - from) * CM, SKIN_M * CM).fill(SKIN);
    // A warm haze over it, so rising lava is seen before it's on you.
    for (const [height, alpha] of [[1.6, 0.1], [0.8, 0.14]] as const) {
      g.rect(from * CM, (top - height) * CM, (to - from) * CM, height * CM).fill({ color: GLOW, alpha });
    }
  }

  /** How far below its place a falling or growing pillar is, metres. */
  private sunk({ state, timer }: Pillar): number {
    if (state === 'gone') return Math.min(SUNK_M, 0.5 * FALL_ACCEL * timer * timer);
    if (state === 'growing') return SUNK_M * (1 - Math.min(1, timer / PILLAR.growSeconds)) ** 2;
    return 0;
  }

  private drawPillar(pillar: Pillar): void {
    const down = this.sunk(pillar);
    if (down >= SUNK_M) return;
    const g = this.stones;
    const shudder = pillar.state === 'cracking' && !this.calm ? Math.sin(this.clock * 60) * 0.04 : 0;
    const at = (x: number, y: number): [number, number] => [(x + shudder) * CM, (-y + down) * CM];
    const top = pillar.top;
    const [left, leftY] = top[0]!;
    const [right, rightY] = top.at(-1)!;
    const deep = Math.min(leftY, rightY) - PILLAR.height;
    g.poly([
      ...top.flatMap(([x, y]) => at(x, y)),
      ...at(right - WAIST.in * 0.4, rightY - WAIST.down * 0.5), ...at(right - WAIST.in, rightY - WAIST.down), ...at(right - WAIST.in, deep),
      ...at(left + WAIST.in, deep), ...at(left + WAIST.in, leftY - WAIST.down), ...at(left + WAIST.in * 0.4, leftY - WAIST.down * 0.5),
    ]).fill(STONE);
    if (pillar.crumbles) this.drawCracks(pillar, at);
    // The cap hangs below the line the wheels touch, so nothing seems to float or sink.
    const cap = [[left - CAP_LIP_M, leftY] as const, ...top, [right + CAP_LIP_M, rightY] as const];
    g.poly(cap.flatMap(([x, y]) => at(x, y - CAP_M / 2)), false).stroke({ color: CAP, width: CAP_M * CM, join: 'round', cap: 'round' });
  }

  /** The artboard's cracks: a forked line, twice over on a wide cap, growing and brightening as it gives way. */
  private drawCracks({ top, state, timer }: Pillar, at: (x: number, y: number) => [number, number]): void {
    const g = this.stones;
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
    this.flood.rect(...box, LAVA_DEPTH_M * CM).fill(LAVA_COLOUR);
    this.flood.rect(...box, SKIN_M * CM).fill(SKIN);
  }
}
