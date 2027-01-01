/**
 * Sugar Rush's own things on screen: rivers of melted chocolate, the jelly
 * you bounce across them on (sugarJelly.ts), puddles of toffee, and flying
 * doughnuts.
 *
 * Toffee is the one thing here to keep out of, so it's told three ways: it's
 * the only thing that's shiny orange, it drips over the icing, and a sign
 * before each puddle shows a hop over it.
 *
 * With Reduce Motion on, the chocolate stands still and the doughnuts hang
 * where they are.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres so round
 * things stay round (see space.ts).
 */
import { Container, Graphics } from 'pixi.js';
import type { GroundPoint } from '../../../../shared/level/features.ts';
import type { LevelData, LevelMarker } from '../../../../shared/level/types.ts';
import type { ExploreEvent, ExploreRun } from '../../../../shared/sim/exploreRun.ts';
import { DOUGHNUT, SugarRush } from '../../../../shared/sim/twists/sugarRush.ts';
import { CM, downwards, inSight, type View } from '../space.ts';
import type { MakePlaceView, PlaceView } from '../placeViews.ts';
import { JellyArt } from './sugarJelly.ts';

type River = NonNullable<LevelData['water']>[number];

const CHOCOLATE = downwards('#a25a30', '#6f381c', '#4a2110');
const CHOCOLATE_DEEP = '#4a2110';
const CREAM = '#ffcda0';
/** The chocolate darkens over this much, and is drawn past the bottom of any screen. */
const CHOCOLATE_FADE_M = 2.8;
const CHOCOLATE_DEPTH_M = 40;
const STREAK_EVERY_M = 1.65;
const STREAK_ROWS = 6;
const RIPPLE_EVERY_M = 3.2;

const TOFFEE = downwards('#ffd06a', '#f09a25', '#c76a12');
const TOFFEE_EDGE = '#8a430c';
/** How far its top stands over the road, and its thickness. */
const TOFFEE_UP_M = 0.1;
const TOFFEE_DEEP_M = 0.55;
const SIGN_BEFORE_M = 3.5;
const SIGN_UP_M = 2.5;

const SPRINKLES = ['#ffffff', '#ffd84d', '#5fd0ff', '#8fe06a', '#b48cff'] as const;
/** A friend's car this close over a block is on it: only a car's own device knows what it touches. */
const ON_IT_M = 1.7;

const CRUMB = { count: 14, seconds: 0.7, gravity: 12 } as const;
interface Crumb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  colour: string;
}

const centimetres = (root: Graphics): Graphics => {
  root.scale.set(1 / CM);
  return root;
};

class SugarRushView implements PlaceView {
  readonly behind = new Container();
  readonly dressing = { under: new Container(), over: new Container() };
  /** Jelly standing in the rivers, with the chocolate over its feet. */
  private readonly rivers = centimetres(new Graphics());
  /** Jelly set into the road. */
  private readonly patches = centimetres(new Graphics());
  private readonly crumbArt = centimetres(new Graphics());
  private readonly jellies: JellyArt[];
  private readonly doughnuts: { spot: LevelMarker; art: Graphics }[];
  private crumbs: Crumb[] = [];
  private clock = 0;

  constructor(
    private readonly level: LevelData,
    private readonly calm: boolean,
  ) {
    const { jellies = [], toffee = [], doughnuts = [] } = level.sweets ?? {};
    this.jellies = jellies.map((block) => new JellyArt(block, calm));
    this.doughnuts = doughnuts.map((spot, i) => ({ spot, art: drawDoughnut(i) }));
    this.behind.addChild(this.rivers);
    this.dressing.over.addChild(this.patches, ...toffee.flatMap((puddle) => [drawSign(puddle[0]!), drawPuddle(puddle)]), ...this.doughnuts.map(({ art }) => art), this.crumbArt);
  }

  update(run: ExploreRun, dt: number, view: View): void {
    if (!this.calm) this.clock += dt;
    this.rivers.clear();
    this.patches.clear();
    for (const jelly of this.jellies) this.updateJelly(jelly, run, dt, view);
    for (const river of this.level.water ?? []) if (inSight(view, river.from, river.to)) this.drawChocolate(river, view);
    this.updateDoughnuts(run, view);
    this.updateCrumbs(dt);
  }

  show(event: ExploreEvent): void {
    if (event.type === 'twist' && event.what === 'doughnut') this.crumble(event.x, event.y);
  }

  private updateJelly(jelly: JellyArt, run: ExploreRun, dt: number, view: View): void {
    const { block } = jelly;
    jelly.update(pressedAt(block, run), dt);
    if (!inSight(view, block.from, block.to)) return;
    const river = block.standing ? this.level.water?.find(({ from, to }) => block.from >= from && block.to <= to) : undefined;
    jelly.draw(river ? this.rivers : this.patches, this.clock, river?.y ?? null);
  }

  // ---------------------------------------------------------------- chocolate

  private drawChocolate(river: River, view: View): void {
    const g = this.rivers;
    const left = Math.max(river.from, view.left - 2);
    const right = Math.min(river.to, view.left + view.width + 2);
    const top = -river.y;
    const surface: number[] = [];
    for (let x = left; x < right; x += 0.2) surface.push(x * CM, (top - this.swell(x)) * CM);
    g.poly([...surface, right * CM, (top - this.swell(right)) * CM, right * CM, (top + CHOCOLATE_FADE_M) * CM, left * CM, (top + CHOCOLATE_FADE_M) * CM]).fill(CHOCOLATE);
    g.rect(left * CM, (top + CHOCOLATE_FADE_M - 0.01) * CM, (right - left) * CM, CHOCOLATE_DEPTH_M * CM).fill(CHOCOLATE_DEEP);
    this.drawStreaks(left, right, top);
    if (!this.calm) this.drawRipples(river, top, view);
  }

  private swell(x: number): number {
    return Math.sin(x * 1.86 + this.clock * 2) * 0.09;
  }

  /** Streaks of cream sliding along, fainter further down. Whole ones only: half of one would hang over the bank. */
  private drawStreaks(left: number, right: number, top: number): void {
    const g = this.rivers;
    for (let row = 0; row < STREAK_ROWS; row++) {
      const down = top + 0.3 + row * 0.34;
      const slide = row * 0.6 + this.clock * 0.45;
      for (let i = Math.ceil((left - slide) / STREAK_EVERY_M); i * STREAK_EVERY_M + slide + 0.7 < right; i++) {
        const x = i * STREAK_EVERY_M + slide;
        g.moveTo(x * CM, down * CM).quadraticCurveTo((x + 0.35) * CM, (down - 0.1) * CM, (x + 0.7) * CM, down * CM);
      }
      g.stroke({ color: CREAM, width: 0.06 * CM, alpha: 0.5 - row * 0.07, cap: 'round' });
    }
  }

  /** Rings that spread and fade, each in its own time. */
  private drawRipples({ from, to }: River, top: number, view: View): void {
    for (let i = 0; from + (i + 1) * RIPPLE_EVERY_M < to; i++) {
      const x = from + (i + 0.5) * RIPPLE_EVERY_M;
      if (!inSight(view, x)) continue;
      const u = (this.clock * 0.5 + i * 0.27) % 1;
      this.rivers.ellipse(x * CM, (top + 0.75) * CM, (0.09 + u * 0.36) * CM, (0.05 + u * 0.12) * CM).stroke({ color: CREAM, width: 0.045 * CM, alpha: 0.7 * (1 - u) });
    }
  }

  // ---------------------------------------------------------------- doughnuts

  private updateDoughnuts(run: ExploreRun, view: View): void {
    const eaten = run.twist instanceof SugarRush ? run.twist.eaten : null;
    this.doughnuts.forEach(({ spot, art }, i) => {
      art.visible = !eaten?.has(spot.id) && inSight(view, spot.x);
      art.position.set(spot.x, -spot.y + Math.sin(this.clock * 2 + i) * 0.12);
    });
  }

  private crumble(x: number, y: number): void {
    for (let i = 0; i < CRUMB.count; i++) {
      const turn = (i / CRUMB.count) * Math.PI * 2;
      const speed = 3 + (i % 3) * 1.4;
      this.crumbs.push({ x, y: -y, vx: Math.cos(turn) * speed, vy: Math.sin(turn) * speed - 2, age: 0, colour: SPRINKLES[i % SPRINKLES.length]! });
    }
  }

  private updateCrumbs(dt: number): void {
    const g = this.crumbArt.clear();
    this.crumbs = this.crumbs.filter((crumb) => (crumb.age += dt) < CRUMB.seconds);
    for (const crumb of this.crumbs) {
      crumb.vy += CRUMB.gravity * dt;
      crumb.x += crumb.vx * dt;
      crumb.y += crumb.vy * dt;
      g.roundRect(crumb.x * CM, crumb.y * CM, 0.3 * CM, 0.12 * CM, 0.06 * CM).fill({ color: crumb.colour, alpha: 1 - crumb.age / CRUMB.seconds });
    }
  }
}

/** Where somebody is standing on this block, if anybody is. */
function pressedAt({ from, to, y }: JellyArt['block'], run: ExploreRun): number | null {
  const over = (x: number) => x > from - 1 && x < to + 1;
  const me = run.car.pose();
  if (!run.wrecked && over(me.x) && me.y > y && run.car.shareOn('jelly') > 0) return me.x;
  return run.partners.find((p) => p.alive() && over(p.x) && p.y > y && p.y - y < ON_IT_M)?.x ?? null;
}

/** A pink doughnut, its middle at its own origin. */
function drawDoughnut(seed: number): Graphics {
  const g = centimetres(new Graphics());
  const r = DOUGHNUT.radiusM * CM;
  const ring = (size: number, colour: string, wide: number) => g.circle(0, 0, r * size).stroke({ color: colour, width: r * wide });
  g.circle(0, 0, r * 1.25).fill({ color: '#ffffff', alpha: 0.35 });
  ring(0.64, '#a8622a', 0.76);
  ring(0.64, '#e0a05a', 0.66);
  ring(0.64, '#ff6fae', 0.5);
  // Without moving there first, it would be joined to the middle by a line.
  g.moveTo(Math.cos(3.5) * r * 0.74, Math.sin(3.5) * r * 0.74).arc(0, 0, r * 0.74, 3.5, 4.7).stroke({ color: '#ffd0e4', width: r * 0.12, cap: 'round' });
  for (let i = 0; i < 12; i++) {
    const turn = (i / 12) * Math.PI * 2 + seed;
    const out = r * (i % 2 ? 0.52 : 0.76);
    const [x, y] = [Math.cos(turn) * out, Math.sin(turn) * out];
    const lie = turn * 2.3;
    g.moveTo(x, y).lineTo(x + Math.cos(lie) * r * 0.14, y + Math.sin(lie) * r * 0.14).stroke({ color: SPRINKLES[i % SPRINKLES.length]!, width: r * 0.08, cap: 'round' });
  }
  return g;
}

/** A glossy puddle lying on the road, dripping down over the icing. */
function drawPuddle(ground: readonly GroundPoint[]): Graphics {
  const g = centimetres(new Graphics());
  const [from, y] = ground[0]!;
  const to = ground.at(-1)![0];
  const at = (x: number, up: number) => [x * CM, (-y - up) * CM] as const;
  g.moveTo(...at(from - 0.3, 0)).quadraticCurveTo(...at(from, TOFFEE_UP_M), ...at(from + 0.5, TOFFEE_UP_M)).lineTo(...at(to - 0.5, TOFFEE_UP_M)).quadraticCurveTo(...at(to, TOFFEE_UP_M), ...at(to + 0.3, 0));
  // Back along the underside, one drip at a time.
  const drips = Math.round(to - from);
  for (let i = drips; i > 0; i--) {
    const x = from + ((to - from) * i) / drips;
    const long = TOFFEE_DEEP_M + [0.15, 0.6, 0.3, 0.8][i % 4]!;
    g.bezierCurveTo(...at(x - 0.1, -long), ...at(x - 0.75, -long), ...at(x - (to - from) / drips, -TOFFEE_DEEP_M * 0.5));
  }
  g.closePath().fill(TOFFEE).stroke({ color: TOFFEE_EDGE, width: 0.07 * CM, join: 'round' });
  g.moveTo(...at(from + 0.5, -0.08)).lineTo(...at(to - 1.6, -0.08)).stroke({ color: '#fff3cf', width: 0.1 * CM, alpha: 0.9, cap: 'round' });
  g.circle(...at(to - 1.1, -0.08), 0.06 * CM).fill({ color: '#fff3cf', alpha: 0.9 });
  return g;
}

/** A yellow sign: hop over the toffee. */
function drawSign([from, y]: GroundPoint): Graphics {
  const g = centimetres(new Graphics());
  const x = (from - SIGN_BEFORE_M) * CM;
  const board = (-y - SIGN_UP_M) * CM;
  g.moveTo(x, -y * CM).lineTo(x, board).stroke({ color: '#ffffff', width: 20 });
  for (let up = 10; up < SIGN_UP_M * CM - 60; up += 40) g.moveTo(x - 9, -y * CM - up).lineTo(x + 9, -y * CM - up - 16).stroke({ color: '#ff4f8b', width: 12 });
  g.circle(x, board, 78).fill('#ffd84d').stroke({ color: '#8a430c', width: 10 });
  g.ellipse(x, board + 34, 38, 13).fill('#f09a25').stroke({ color: '#8a430c', width: 5 });
  g.moveTo(x - 46, board + 18).quadraticCurveTo(x, board - 78, x + 42, board + 4).stroke({ color: '#3c1d12', width: 11, cap: 'round' });
  g.poly([x + 50, board + 24, x + 20, board + 2, x + 58, board - 12]).fill('#3c1d12');
  return g;
}

export const sugarRushView: MakePlaceView | null = (level, calm) => new SugarRushView(level, calm);
