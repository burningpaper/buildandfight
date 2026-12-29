/**
 * Whispering Woods' own things on screen, from the design's LevelForest
 * artboard: the river with its bright ripples and the waterfall at each left
 * bank, log bridges hanging from ropes, the treehouse with its rope ladder,
 * red spotted mushrooms, and the hanging vines.
 *
 * With Reduce Motion on, nothing sways or flows. The bridges still dip,
 * because that's where the wheels are.
 *
 * World layer coordinates: metres, y down. Drawn in artboard px (67 to the
 * metre), so round things stay round.
 */
import { Container, FillGradient, Graphics } from 'pixi.js';
import type { LevelData, LevelWater } from '../../../shared/level/types.ts';
import type { Bridge } from '../../../shared/sim/bridges.ts';
import { VINE, type Vine } from '../../../shared/sim/vines.ts';
import { hash, wrap } from './living/noise.ts';

const PX = 67;
const ROPE = '#d9b27c';
const ROPE_SHADE = '#b98d56';
const LOG = '#9c6a3d';
const LOG_LIGHT = '#d29a63';
/** The logs of a bridge: each one's size, and how far apart they lie. Artboard px. */
const DECK_LOG = { long: 34, thick: 16, every: 38 } as const;
/** The rope to hold on to: this high at the banks, and in the middle. */
const RAIL = { ends: 82, middle: 70 } as const;
const WATER_DEPTH_PX = 460;
const RIPPLES = { rows: 8, every: 95 } as const;
const FALL_STREAKS = 26;
const TREEHOUSE_TRUNK = 76;
/** A cut vine drops and fades over this long, seconds. */
const VINE_FALL_S = 0.9;

const down = (...stops: string[]) =>
  new FillGradient({ start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, colorStops: stops.map((color, i) => ({ offset: i / (stops.length - 1), color })) });
const RIVER = down('#4fb9c4', '#1c5f7d', '#123f5a');
const SHADE = down('rgba(255,255,255,0.42)', 'rgba(255,255,255,0.05)', 'rgba(0,0,0,0.06)', 'rgba(0,0,0,0.48)');
const BARK = new FillGradient({
  start: { x: 0, y: 0 }, end: { x: 1, y: 0 },
  colorStops: [{ offset: 0, color: '#2f3b2c' }, { offset: 0.3, color: '#6b5a3c' }, { offset: 1, color: '#2a2f26' }],
});

interface View {
  left: number;
  width: number;
}

interface VineArt {
  root: Graphics;
  cutFor: number;
}

export class WoodsView {
  /** Behind the earth and the cars. */
  readonly behind = new Container();
  /** In front of the cars: the vines they push through. */
  readonly front = new Container();
  private readonly river = new Graphics();
  private readonly ropes = new Graphics();
  /** Things that sway where they stand, each about its own foot. */
  private readonly swaying: { thing: Container; by: number }[] = [];
  private readonly vines = new Map<string, VineArt>();
  private readonly glows: Graphics[] = [];
  private clock = 0;

  constructor(
    private readonly level: LevelData,
    private readonly calm: boolean,
  ) {
    for (const g of [this.river, this.ropes]) g.scale.set(1 / PX);
    for (const { kind, x, y, scale } of level.scenery ?? []) {
      if (kind === 'treehouse') this.addTreehouse(x, y, scale);
      else if (kind === 'mushroom') this.addMushroom(x, y, scale);
    }
    this.behind.addChild(this.river, this.ropes);
    for (const vine of level.vines ?? []) this.addVine(vine.id, vine.x, vine.y);
  }

  update(bridges: readonly Bridge[], vines: readonly Vine[], dt: number, view: View): void {
    if (!this.calm) this.clock += dt;
    const seen = (from: number, to: number) => to > view.left - 2 && from < view.left + view.width + 2;
    this.river.clear();
    this.ropes.clear();
    for (const water of this.level.water ?? []) if (seen(water.from, water.to)) this.drawWater(water);
    for (const bridge of bridges) if (seen(bridge.deck[0]!.x, bridge.deck.at(-1)!.x)) this.drawBridge(bridge);
    for (const { thing, by } of this.swaying) thing.rotation = Math.sin(this.clock * 1.3 + thing.x) * by;
    for (const glow of this.glows) glow.alpha = 0.75 + 0.25 * Math.sin(this.clock * 2.2);
    for (const vine of vines) this.moveVine(vine, dt);
  }

  destroy(): void {
    this.behind.destroy({ children: true });
    this.front.destroy({ children: true });
  }

  // ---------------------------------------------------------------- the river

  private drawWater({ from, to, y }: LevelWater): void {
    const g = this.river;
    const [left, width, top] = [from * PX, (to - from) * PX, -y * PX];
    g.rect(left - 4, top, width + 8, WATER_DEPTH_PX).fill(RIVER);
    for (let row = 0; row < RIPPLES.rows; row++) {
      const long = 26 + row * 3;
      const count = Math.ceil(width / RIPPLES.every);
      const down = top + 12 + row * 17;
      for (let i = 0; i < count; i++) {
        const x = wrap(i * RIPPLES.every + row * 37 + this.clock * (22 + row * 5), 0, count * RIPPLES.every);
        if (x + long < width) g.moveTo(left + x, down).lineTo(left + x + long, down + Math.sin(this.clock * 2 + i + row) * 2);
      }
      g.stroke({ color: 0xe1fff5, width: 3, alpha: 0.55 - row * 0.05, cap: 'round' });
    }
    this.drawWaterfall(left, top, y);
  }

  /** It pours out of the left bank, halfway down, into a cloud of foam. */
  private drawWaterfall(left: number, top: number, y: number): void {
    const g = this.river;
    const drop = Math.min(96, this.bankAbove(left / PX, y) * PX - 20);
    for (let i = 0; i < FALL_STREAKS; i++) {
      const u = (this.clock * 0.9 + i / FALL_STREAKS) % 1;
      const x = left - 2 + hash(i) * 28;
      g.moveTo(x, top - drop + u * drop).lineTo(x + 1, top - drop + Math.min(1, u + 0.28) * drop);
    }
    g.stroke({ color: 0xe6ffff, width: 3.4, alpha: 0.7, cap: 'round' });
    for (let i = 0; i < 9; i++) {
      const puff = 9 + 5 * Math.sin(this.clock * 3 + i * 1.9);
      g.ellipse(left + 6 + i * 6.5, top + 2 + (i % 3) * 2, puff, puff * 0.55).fill({ color: 0xf0ffff, alpha: 0.45 });
    }
  }

  /** How far the bank at `x` stands over water at `y`, metres. */
  private bankAbove(x: number, y: number): number {
    const bridge = this.level.bridges?.find(({ from }) => Math.abs(from[0] - x) < 0.01);
    return bridge ? bridge.from[1] - y : 2.4;
  }

  // ---------------------------------------------------------------- bridges

  /** Logs lying along the deck, wherever it is now, with a rope through them and another to hold on to. */
  private drawBridge({ deck }: Bridge): void {
    const g = this.ropes;
    const points = deck.map(({ x, y }) => [x * PX, -y * PX] as const);
    const [first, last] = [points[0]!, points.at(-1)!];
    const long = last[0] - first[0];
    const at = (x: number) => {
      const i = Math.max(1, points.findIndex(([px]) => px >= x));
      const [a, b] = [points[i - 1]!, points[i]!];
      const u = (x - a[0]) / (b[0] - a[0]);
      return { y: a[1] + (b[1] - a[1]) * u, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    };
    const rail = (x: number) => {
      const u = (x - first[0]) / long;
      return at(x).y - RAIL.ends + (RAIL.ends - RAIL.middle) * 4 * u * (1 - u);
    };
    const rope = (height: (x: number, y: number) => number, width: number) => {
      points.forEach(([x, y], i) => (i ? g.lineTo(x, height(x, y)) : g.moveTo(x, height(x, y))));
      g.stroke({ color: ROPE, width, cap: 'round', join: 'round' });
    };
    // Posts on each bank to tie it to.
    for (const [x, y] of [first, last]) {
      g.roundRect(x - 7, y - RAIL.ends - 10, 14, RAIL.ends + 24, 5).fill(LOG);
      g.roundRect(x - 7, y - RAIL.ends - 10, 5, RAIL.ends + 24, 3).fill({ color: LOG_LIGHT, alpha: 0.7 });
    }
    rope((_x, y) => y + 8, 6);
    const count = Math.round(long / DECK_LOG.every);
    for (let i = 0; i < count; i++) {
      const x = first[0] + ((i + 0.5) / count) * long;
      const { y, angle } = at(x);
      if (i % 2 === 0) g.moveTo(x, rail(x)).lineTo(x, y + 4).stroke({ color: ROPE, width: 3, cap: 'round' });
      drawDeckLog(g, x, y, angle);
    }
    rope((x) => rail(x), 5);
  }

  // ---------------------------------------------------------------- things that stand about

  private addMushroom(x: number, y: number, scale: number): void {
    const g = new Graphics();
    g.roundRect(-7, -36, 14, 44, 5).fill('#f6e9cf');
    const cap = () => g.moveTo(-34, -32).quadraticCurveTo(0, -86, 34, -32).closePath();
    cap().fill('#e23645');
    cap().fill(SHADE);
    g.circle(-10, -48, 5).circle(12, -42, 4).fill('#ffffff');
    this.stand(g, x, y, scale, 0.05);
  }

  /** On a big old trunk of its own, with a lamp in the window. */
  private addTreehouse(x: number, y: number, scale: number): void {
    const root = new Container();
    root.position.set(x, -y);
    root.scale.set(scale / PX);
    const trunk = new Graphics().rect(-TREEHOUSE_TRUNK / 2, -900, TREEHOUSE_TRUNK, 960).fill(BARK);
    for (let i = 0; i < 46; i++) {
      const at = (hash(i) - 0.5) * TREEHOUSE_TRUNK * 0.8;
      const from = -900 + hash(i + 70) * 880;
      trunk.moveTo(at, from).lineTo(at + (hash(i + 20) - 0.5) * 6, from + 26 + hash(i + 40) * 50);
      trunk.stroke(i % 2 ? { color: 0x000000, alpha: 0.24, width: 3 } : { color: 0xffe6aa, alpha: 0.12, width: 3 });
    }
    for (let i = 0; i < 18; i++) trunk.ellipse(-30 + hash(i + 5) * 24, -20 - hash(i + 9) * 200, 9, 5).fill(i % 2 ? '#5fae52' : '#3f8a47');
    // The artboard's house, moved so that it stands on (0, 0) with its floor 235 px up.
    const house = new Graphics();
    house.position.set(-600, -501);
    house.rect(540, 170, 130, 84).fill('#a86f41');
    for (const at of [186, 202, 218, 234]) house.moveTo(540, at).lineTo(670, at);
    house.stroke({ color: '#7d4f2c', width: 3 });
    house.rect(540, 170, 130, 84).fill(SHADE);
    house.poly([520, 176, 605, 108, 690, 176]).fill('#c94f3d');
    for (const [from, to, at] of [[581, 629, 130], [561, 649, 146], [541, 669, 162]] as const) house.moveTo(from, at).lineTo(to, at);
    house.stroke({ color: '#96372c', width: 4, cap: 'round' });
    house.roundRect(586, 204, 38, 50, 4).fill('#5b3820');
    house.roundRect(520, 250, 170, 16, 6).fill('#8a5a34');
    house.roundRect(520, 250, 170, 5, 3).fill('#c08a55');
    const lamp = new Graphics().circle(0, 0, 30).fill({ color: '#ffe27a', alpha: 0.45 }).circle(0, 0, 12).fill('#ffe9a0');
    lamp.position.set(-35, -296);
    this.glows.push(lamp);
    const ladder = new Graphics().moveTo(-5, 0).lineTo(-5, 168).moveTo(5, 0).lineTo(5, 168).stroke({ color: ROPE, width: 4, cap: 'round' });
    for (let rung = 24; rung < 168; rung += 26) ladder.moveTo(-8, rung).lineTo(8, rung);
    ladder.stroke({ color: ROPE_SHADE, width: 5, cap: 'round' });
    ladder.position.set(84, -239);
    this.swaying.push({ thing: ladder, by: 0.04 });
    root.addChild(trunk, house, lamp, ladder);
    this.behind.addChild(root);
  }

  private stand(g: Graphics, x: number, y: number, scale: number, by: number): void {
    g.position.set(x, -y);
    g.scale.set(scale / PX);
    this.swaying.push({ thing: g, by });
    this.behind.addChild(g);
  }

  // ---------------------------------------------------------------- vines

  /** Three strands of leaves from the treetops, with a ripe fruit among them. */
  private addVine(id: string, x: number, y: number): void {
    const root = new Graphics();
    const [top, bottom] = [-VINE.top * PX, -VINE.bottom * PX];
    for (const [strand, short] of [[-20, 50], [2, 0], [22, 84]] as const) {
      const end = bottom - short;
      root.moveTo(strand, top).bezierCurveTo(strand + 14, top * 0.7, strand - 14, top * 0.4, strand, end).stroke({ color: '#2f7a3c', width: 5, cap: 'round' });
      for (let i = 0, at = end; at > top; i++, at -= 21) {
        const side = i % 2 ? 1 : -1;
        root.ellipse(strand + side * 9 + 6 * Math.sin(at / 90), at, 11, 5.5).fill(i % 3 ? '#4fa844' : '#8fd05a');
      }
    }
    for (const [fx, fy] of [[-8, -150], [13, -166], [2, -132]] as const) root.circle(fx, fy, 11).fill('#ff5d8f').circle(fx - 3, fy - 4, 3.5).fill({ color: '#ffffff', alpha: 0.75 });
    root.position.set(x, -y);
    root.scale.set(1 / PX);
    // It hangs, so it swings from the top.
    root.pivot.set(0, top);
    root.y -= VINE.top;
    this.swaying.push({ thing: root, by: 0.02 });
    this.vines.set(id, { root, cutFor: 0 });
    this.front.addChild(root);
  }

  /** A cut vine falls out of the tree and fades; it's back when the level says so. */
  private moveVine({ id, y, cut }: Vine, dt: number): void {
    const art = this.vines.get(id)!;
    art.cutFor = cut ? art.cutFor + dt : 0;
    const fallen = Math.min(1, art.cutFor / VINE_FALL_S);
    art.root.visible = fallen < 1;
    art.root.alpha = 1 - fallen * fallen;
    art.root.y = -y - VINE.top + (this.calm ? 0 : fallen * fallen * 6);
  }
}

/** One log of a bridge, its top along the deck. */
function drawDeckLog(g: Graphics, x: number, y: number, angle: number): void {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const half = DECK_LOG.long / 2;
  const bar = (drop: number, reach: number, color: string, width: number) => {
    const [mx, my] = [x - s * drop, y + c * drop];
    g.moveTo(mx - c * reach, my - s * reach).lineTo(mx + c * reach, my + s * reach).stroke({ color, width, cap: 'round' });
  };
  bar(DECK_LOG.thick / 2, half - DECK_LOG.thick / 2, LOG, DECK_LOG.thick);
  bar(3.5, half - 6, LOG_LIGHT, 5);
}
