/**
 * Cloud Islands' own things on screen, from the design's LevelClouds
 * artboard: windmills turning in the breeze, white dashed streaks flowing
 * along each gust, a glow round each chest in the sky, and the sea of cloud,
 * drawn in front of the cars so a car that misses an island drops into it.
 *
 * A puffing gust's streaks fade away while it rests, leaving faint marks, and
 * swell just before it blows, so you can see your moment coming.
 *
 * With Reduce Motion on, the windmills and streaks stay still; streaks still
 * fade in and out, because they say whether the wind is blowing.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres so circles
 * stay round (see DustView).
 */
import { Container, Graphics } from 'pixi.js';
import type { LevelData, LevelGust } from '../../../shared/level/types.ts';
import { pathAt, type Gusts } from '../../../shared/sim/gusts.ts';

const CM = 100;
/** The artboard's pixels per metre. */
const PX_PER_M = 67;
const WHITE = 0xffffff;
const SAIL = '#f4f6fb';
const HUB = '#ffc928';
const GLOW = 0xfff3b0;
/** Solid, not see-through: overlapping see-through puffs show as rings. */
const FAR_CLOUD = 0xf6e4f5;

const DASH_M = 1.1;
const DASH_EVERY_M = 1.9;
const STREAK_SPEED = 9;
/** How far each streak runs above or below the gust's path, metres, and its head start. */
const STREAKS = [
  { offset: -1.3, start: 0.3 },
  { offset: -0.4, start: 1.2 },
  { offset: 0.7, start: 0 },
  { offset: 1.7, start: 0.8 },
] as const;
/** A resting gust's streaks never quite go: they show where the wind will be. */
const RESTING_ALPHA = 0.16;

const PUFF_EVERY_M = 2.6;
/** The windmill's sails turn this fast, radians a second. */
const SAIL_SPEED = 0.9;

/** The slice of world on screen, metres, y up. */
interface View {
  left: number;
  width: number;
  bottom: number;
}

/** The far cloud bank fills this much of the bottom of the screen, metres, however high you are. */
const FAR_BANK_M = 1.7;

export class CloudsView {
  /** Behind the cars: a far bank of cloud, windmills, streaks and chest glows. */
  readonly behind = new Container();
  /** In front of everything on the ground: the sea of cloud. */
  readonly front = new Graphics();
  private readonly farBank = new Graphics();
  private readonly streaks = new Graphics();
  private readonly glows = new Graphics();
  private readonly sails: Graphics[] = [];
  private clock = 0;

  constructor(
    private readonly level: LevelData,
    private readonly calm: boolean,
  ) {
    for (const g of [this.farBank, this.streaks, this.glows, this.front]) g.scale.set(1 / CM);
    this.behind.addChild(this.farBank);
    for (const item of level.scenery ?? []) if (item.kind === 'windmill') this.addWindmill(item.x, item.y, item.scale);
    this.behind.addChild(this.glows, this.streaks);
  }

  update(gusts: Gusts, isOpen: (chestId: string) => boolean, dt: number, view: View): void {
    this.clock += dt;
    if (!this.calm) for (const sail of this.sails) sail.rotation += SAIL_SPEED * dt;
    const { left } = view;
    const right = left + view.width;
    this.streaks.clear();
    for (const gust of gusts.gusts) this.drawGust(gust, gusts.strength(gust), left, right);
    this.drawGlows(isOpen);
    if (this.level.cloudSeaY !== undefined) this.drawPuffs(this.front, -this.level.cloudSeaY, left, right, WHITE);
    this.drawPuffs(this.farBank, -view.bottom - FAR_BANK_M, left, right, FAR_CLOUD);
  }

  /** The artboard's windmill: a tapering white tower and three sails round a yellow hub. */
  private addWindmill(x: number, y: number, scale: number): void {
    const mill = new Container();
    mill.position.set(x, -y);
    mill.scale.set(scale / PX_PER_M);
    const tower = new Graphics().poly([-8, 0, -4, -170, 4, -170, 8, 0]).fill(SAIL);
    const sails = new Graphics();
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + 0.35;
      const at = (px: number, py: number): [number, number] => [px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a)];
      sails.moveTo(0, 0);
      sails.quadraticCurveTo(...at(16, -40), ...at(4, -92));
      sails.quadraticCurveTo(...at(-10, -50), ...at(-4, 0));
      sails.closePath().fill(SAIL);
    }
    sails.circle(0, 0, 9).fill(HUB);
    sails.position.set(0, -170);
    // Each starts at its own angle, so a row of them doesn't turn as one.
    sails.rotation = x;
    this.sails.push(sails);
    mill.addChild(tower, sails);
    this.behind.addChild(mill);
  }

  private drawGust(gust: LevelGust, strength: number, left: number, right: number): void {
    const { path } = gust;
    const from = path[0]![0];
    const to = path[path.length - 1]![0];
    if (to < left || from > right) return;
    const g = this.streaks;
    const flow = this.calm ? 0 : this.clock * STREAK_SPEED;
    const alpha = RESTING_ALPHA + (0.8 - RESTING_ALPHA) * strength;
    for (const { offset, start } of STREAKS) {
      const first = from + ((flow + start) % DASH_EVERY_M) - DASH_EVERY_M;
      for (let x = first; x < to; x += DASH_EVERY_M) {
        const a = Math.max(from, x);
        const b = Math.min(to, x + DASH_M);
        if (b - a < 0.1) continue;
        const y = (px: number) => -(pathAt(gust, px).height + offset) * CM;
        g.moveTo(a * CM, y(a)).lineTo(((a + b) / 2) * CM, y((a + b) / 2)).lineTo(b * CM, y(b));
      }
    }
    g.stroke({ color: WHITE, width: 0.12 * CM, cap: 'round', join: 'round', alpha });
  }

  /** A soft pulsing light behind each chest in the sky that you haven't opened. */
  private drawGlows(isOpen: (chestId: string) => boolean): void {
    const g = this.glows.clear();
    const pulse = this.calm ? 0 : Math.sin(this.clock * 2.5) * 0.08;
    for (const chest of this.level.chests) {
      if (!chest.sky || isOpen(chest.id)) continue;
      const y = -(chest.y + 0.6) * CM;
      g.circle(chest.x * CM, y, (1.5 + pulse) * CM).fill({ color: GLOW, alpha: 0.25 });
      g.circle(chest.x * CM, y, (1.1 + pulse) * CM).fill({ color: GLOW, alpha: 0.35 });
    }
  }

  /** Fat round puffs along the top, and solid cloud below. Each puff's size comes from where it is, so they don't flicker. */
  private drawPuffs(g: Graphics, top: number, left: number, right: number, colour: number): void {
    g.clear();
    const drift = this.calm ? 0 : this.clock * 0.35;
    const first = Math.floor((left - 4 - drift) / PUFF_EVERY_M);
    const last = Math.ceil((right + 4 - drift) / PUFF_EVERY_M);
    for (let i = first; i <= last; i++) {
      const wobble = Math.abs(Math.sin(i * 12.9898));
      const x = (i * PUFF_EVERY_M + drift + wobble) * CM;
      g.circle(x, (top + 0.9 - wobble * 0.5) * CM, (1.5 + wobble * 0.8) * CM);
    }
    g.rect((left - 6) * CM, (top + 0.8) * CM, (right - left + 12) * CM, 30 * CM).fill(colour);
  }
}
