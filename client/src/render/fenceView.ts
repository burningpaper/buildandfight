/**
 * The energy fences that hold the road until their pack is beaten.
 *
 * Two dark posts with beams of light between them, fading upwards so it's
 * plain that nobody flies over. The robots power it, and the posts say so
 * without words: one red lamp for each robot of the pack still standing. Each
 * one beaten puts a lamp out, and the last one makes the whole thing flicker
 * and die.
 *
 * A car waiting at a shut fence with nobody in sight gets a red arrow on the
 * edge of the screen, pointing at the nearest robot that's left.
 *
 * With Reduce Motion on, the beams glow steadily and the fence simply fades.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres so circles
 * stay round (see DustView).
 */
import { Container, Graphics } from 'pixi.js';
import { sameStorey, type LevelTower } from '../../../shared/level/tower.ts';
import type { Fence } from '../../../shared/sim/fences.ts';
import type { Robot } from '../../../shared/sim/robots/index.ts';

const CM = 100;
const POST = 0x2b3354;
const POST_EDGE = 0x4b5788;
const BEAM = 0xff4b5c;
const BEAM_CORE = 0xffd0d5;
/** The glowing curtain between the posts: a wide faint one inside a narrower strong one. */
const CURTAIN = [
  { wider: 34, alpha: 0.12 },
  { wider: 14, alpha: 0.16 },
  { wider: 0, alpha: 0.3 },
];
const LAMP_OFF = 0x1c2238;
const SPARK = 0xffc928;
const POST_TALL_M = 3.4;
const POST_WIDE_M = 0.34;
/** The fence is this thick to look at, metres. */
const DEEP_M = 0.9;
const BEAMS = 7;
/** Above the posts the beams go on, fainter and fainter, this many more times. */
const FADING_BEAMS = 14;
const BEAM_EVERY_M = 0.46;
const DYING_S = 0.8;
const ARROW_WITHIN_M = 6;

interface View {
  left: number;
  width: number;
}

export class FenceView {
  /** Behind the cars. */
  readonly root = new Container();
  /** Over everything in the level: the arrow. */
  readonly front = new Container();
  private readonly drawing = new Graphics();
  private readonly arrow = new Graphics();
  private readonly dying = new Map<string, number>();
  private clock = 0;

  /** `tower`: in a level with floors, only the fence on your own floor points. */
  constructor(
    private readonly calm: boolean,
    private readonly tower?: LevelTower,
  ) {
    this.drawing.scale.set(1 / CM);
    this.arrow.scale.set(1 / CM);
    this.root.addChild(this.drawing);
    this.front.addChild(this.arrow);
  }

  /** The last of its pack is beaten. */
  opened(id: string): void {
    this.dying.set(id, DYING_S);
  }

  update(fences: readonly Fence[], robots: readonly Robot[], carX: number, dt: number, view: View, carY = 0): void {
    this.clock += dt;
    this.drawing.clear();
    this.arrow.clear();
    for (const fence of fences) {
      const left = (this.dying.get(fence.fight.id) ?? 0) - dt;
      if (left > 0) this.dying.set(fence.fight.id, left);
      else this.dying.delete(fence.fight.id);
      if (fence.fight.x < view.left - 2 || fence.fight.x > view.left + view.width + 2) continue;
      this.drawFence(fence, fence.open ? this.dyingGlow(left) : 1);
    }
    this.pointAtWhoIsLeft(fences.filter(({ fight }) => sameStorey(this.tower, fight.y, carY)), robots, carX, view);
  }

  /** An opened fence flickers as it dies; under Reduce Motion it fades. */
  private dyingGlow(left: number): number {
    if (left <= 0) return 0;
    const share = left / DYING_S;
    return this.calm ? share : share * (Math.sin(this.clock * 60) > -0.2 ? 1 : 0.15);
  }

  private drawFence(fence: Fence, glow: number): void {
    const g = this.drawing;
    const x = fence.fight.x * CM;
    const foot = -fence.fight.y * CM;
    const half = (DEEP_M / 2) * CM;
    if (glow > 0) this.drawBeams(x, foot, half, glow);
    for (const side of [-1, 1]) {
      const cx = x + side * half;
      const wide = POST_WIDE_M * CM;
      const tall = POST_TALL_M * CM;
      g.roundRect(cx - wide * 0.9, foot - 0.16 * CM, wide * 1.8, 0.26 * CM, 6).fill(POST);
      g.roundRect(cx - wide / 2, foot - tall, wide, tall, 8).fill(POST);
      g.roundRect(cx - wide / 2 + 5, foot - tall + 8, 6, tall - 26, 3).fill({ color: POST_EDGE, alpha: 0.9 });
      g.circle(cx, foot - tall, wide * 0.62).fill(glow > 0 ? BEAM : LAMP_OFF).stroke({ color: POST, width: 6 });
    }
    this.drawLamps(fence, x, foot);
  }

  private drawBeams(x: number, foot: number, half: number, glow: number): void {
    const g = this.drawing;
    const tall = POST_TALL_M * CM;
    const pulse = this.calm ? 1 : 0.88 + 0.12 * Math.sin(this.clock * 5);
    for (const { wider, alpha } of CURTAIN) {
      g.roundRect(x - half - wider, foot - tall, (half + wider) * 2, tall, wider).fill({ color: BEAM, alpha: alpha * glow * pulse });
    }
    for (let i = 0; i < BEAMS + FADING_BEAMS; i++) {
      const above = Math.max(0, i - BEAMS + 1) / (FADING_BEAMS + 1);
      const strength = glow * (1 - above) * (above > 0 ? 0.55 : 1);
      const wobble = this.calm ? 0 : Math.sin(this.clock * 9 + i * 1.7) * 4;
      const y = foot - (0.28 + i * BEAM_EVERY_M) * CM;
      g.moveTo(x - half, y).quadraticCurveTo(x, y + wobble * 2, x + half, y).stroke({ color: BEAM, width: 22, alpha: 0.75 * strength, cap: 'round' });
      g.moveTo(x - half, y).quadraticCurveTo(x, y + wobble * 2, x + half, y).stroke({ color: BEAM_CORE, width: 6, alpha: 0.95 * strength, cap: 'round' });
    }
    if (this.calm) return;
    // A spark running up between the posts.
    const climb = (this.clock * 0.9) % 1;
    g.circle(x + Math.sin(this.clock * 23) * half * 0.7, foot - climb * POST_TALL_M * CM, 7).fill({ color: SPARK, alpha: glow * (1 - climb) });
  }

  /** One lamp for each robot of the pack, on a bar over the posts: lit while it stands. */
  private drawLamps(fence: Fence, x: number, foot: number): void {
    const g = this.drawing;
    const count = fence.fight.robots.length;
    const every = 0.36 * CM;
    const wide = count * every + 0.2 * CM;
    const y = foot - (POST_TALL_M + 0.62) * CM;
    g.roundRect(x - wide / 2, y - 0.25 * CM, wide, 0.5 * CM, 22).fill(POST).stroke({ color: POST_EDGE, width: 4 });
    for (let i = 0; i < count; i++) {
      const cx = x + (i - (count - 1) / 2) * every;
      const lit = !fence.open && i < fence.left;
      if (lit) g.circle(cx, y, 0.19 * CM).fill({ color: BEAM, alpha: 0.35 });
      g.circle(cx, y, 0.12 * CM).fill(lit ? BEAM : LAMP_OFF);
      if (lit) g.circle(cx - 3, y - 4, 4).fill(BEAM_CORE);
    }
  }

  private pointAtWhoIsLeft(fences: readonly Fence[], robots: readonly Robot[], carX: number, view: View): void {
    const fence = fences.find((f) => !f.open && f.fight.x > carX && f.fight.x - carX < ARROW_WITHIN_M);
    if (!fence) return;
    const pack = robots.filter((r) => fence.fight.robots.includes(r.id) && r.state !== 'destroyed');
    if (pack.length === 0 || pack.some((r) => r.x > view.left && r.x < view.left + view.width)) return;
    const nearest = pack.reduce((a, b) => (Math.abs(b.x - carX) < Math.abs(a.x - carX) ? b : a));
    const side = nearest.x < carX ? -1 : 1;
    const edge = side < 0 ? view.left + 0.9 : view.left + view.width - 0.9;
    const nudge = this.calm ? 0 : Math.sin(this.clock * 7) * 0.12;
    const cx = (edge + side * nudge) * CM;
    const cy = -(fence.fight.y + 2.6) * CM;
    const g = this.arrow;
    g.circle(cx, cy, 0.62 * CM).fill({ color: POST, alpha: 0.92 }).stroke({ color: BEAM, width: 9 });
    g.poly([cx + side * 36, cy, cx - side * 18, cy - 32, cx - side * 18, cy + 32]).fill(BEAM);
  }
}
