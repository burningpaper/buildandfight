/**
 * Lost Temple's own things on screen: the giant boulders, the passages they
 * roll along, the gates that drop behind you, the spike pits, and the golden
 * idol by the treasure.
 *
 * A boulder says it's coming before it moves: it shudders on its ledge and
 * dust trickles down. The camera pulls back while one is after you, and when
 * it's off the left of the screen a badge there points at it.
 *
 * None of the stonework is solid: it all stands behind the road, so nothing
 * can be caught on it.
 *
 * With Reduce Motion on, nothing shudders, sways or trails dust. The boulder
 * still rolls, because it's the game.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres (see space.ts).
 */
import { Container, Graphics } from 'pixi.js';
import type { LevelChase, LevelData, LevelSpikePit } from '../../../../shared/level/types.ts';
import { PIT_DEPTH_M } from '../../../../shared/level/sections/temple.ts';
import type { ExploreEvent, ExploreRun } from '../../../../shared/sim/exploreRun.ts';
import { topNear } from '../../../../shared/sim/movers.ts';
import { BOULDER, gateDown } from '../../../../shared/sim/twists/boulder.ts';
import { TempleTwist, type Boulder } from '../../../../shared/sim/twists/lostTemple.ts';
import type { MakePlaceView, PlaceView } from '../placeViews.ts';
import { CM, inSight, type View } from '../space.ts';
import { boulderArt, column, doorwayArt, doorwayEyes, gateFrame, gateSlab, idolArt, ledgeArt, pitArt, wallArt } from './templeStones.ts';

const WARNING = 0xff5a5a;
const ROCK = 0xaea783;
const ROCK_DARK = 0x3b3a2b;
const DUST = 0xd8d3ab;
const EYE = 0x78ffbe;
const FLAMES = [0xff6a1f, 0xffb02e, 0xfff2a8] as const;

const WALL_M = { wide: 6.5, tall: [8.4, 7.7, 9.1, 7], under: 6 } as const;
/** Every so often the wall has fallen down, and the jungle shows through. */
const GAP_EVERY = 5;
/** Lower than a boulder is high, or it would roll on through. */
const DOORWAY_M = 4.3;
const GATE_M = 5;
/** How much of a gate shows while it's up. */
const GATE_PEEP_M = 0.7;
/** The tips of the spikes, this far under the rim. */
const SPIKE_TIPS_M = 2.2;
const BRAZIER_CM = 120;
/** The camera shows this much behind you while a boulder is after you, and this close. */
const BEHIND_IN_VIEW_M = 13.5;
const CHASED_WITHIN_M = 24;
const BADGE_WITHIN_M = 40;
/** Dust under a rolling boulder, this often. */
const DUST_SECONDS = 0.07;
const CHIP_GRAVITY = 16;

/** Something that stands still, shown only while it's near the screen. */
interface Piece {
  from: number;
  to: number;
  art: Container;
}

interface BoulderView {
  boulder: Boulder;
  root: Container;
  turning: Container;
  gates: { x: number; slab: Graphics }[];
}

/** A chip of stone, or a puff of dust. */
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  colour: number;
  puff: boolean;
}

const coming = ({ now }: Boulder) => now.phase === 'rumbling' || now.phase === 'dropping' || now.phase === 'rolling';

class LostTempleView implements PlaceView {
  readonly behind = new Container();
  readonly front = new Graphics();
  readonly dressing = { under: new Container(), over: new Container() };
  private readonly pieces: Piece[] = [];
  private readonly fires: { x: number; y: number }[] = [];
  private readonly eyes: { x: number; y: number }[] = [];
  /** Fire and glowing eyes, drawn afresh every frame. */
  private readonly live = new Graphics();
  private readonly boulders: BoulderView[] = [];
  private readonly bits: Bit[] = [];
  private clock = 0;
  private dustIn = 0;

  constructor(level: LevelData, private readonly calm: boolean) {
    const { temple } = level;
    if (!temple) throw new Error(`${level.id} has no temple to draw`);
    this.front.scale.set(1 / CM);
    this.live.scale.set(1 / CM);
    for (const chase of temple.chases) this.buildPassage(chase);
    for (const pit of temple.pits) this.buildPit(pit, level);
    const prize = level.chests.find((chest) => chest.part === 'tracks');
    if (prize) this.place(this.behind, idolArt(), prize.x + 3.2, prize.y, 1);
    this.dressing.under.addChild(this.live);
  }

  update(run: ExploreRun, dt: number, view: View): void {
    if (!this.calm) this.clock += dt;
    for (const { from, to, art } of this.pieces) art.visible = inSight(view, from, to);
    this.drawLive(view);
    this.front.clear();
    const twist = templeOf(run);
    if (this.boulders.length === 0) for (const boulder of twist.boulders) this.boulders.push(this.buildBoulder(boulder));
    this.dustIn -= dt;
    for (const each of this.boulders) this.showBoulder(each, twist.time, view);
    if (this.dustIn <= 0) this.dustIn = DUST_SECONDS;
    this.drawBits(dt);
  }

  behindInView(run: ExploreRun): number {
    const { x } = run.car.pose();
    const chased = templeOf(run).boulders.some((boulder) => coming(boulder) && boulder.now.x < x && boulder.now.x > x - CHASED_WITHIN_M);
    return chased ? BEHIND_IN_VIEW_M : 0;
  }

  show(event: ExploreEvent): void {
    if (event.type !== 'twist') return;
    const { what, x, y } = event;
    if (what === 'caught' || what === 'smashed') this.shatter(x, y);
    else if (what === 'gate') this.chips(x, y, 14, 7);
    else if (what === 'landed') this.puffs(x, y - BOULDER.radius, 10);
    else if (what === 'pit') this.puffs(x, y - BOULDER.radius, 8);
  }

  private place(layer: Container, art: Container, x: number, y: number, reach: number): void {
    art.scale.set(1 / CM);
    art.position.set(x, -y);
    layer.addChild(art);
    this.pieces.push({ from: x - reach, to: x + reach, art });
  }

  /** The wall behind, the ledge over the way in, the shelf across each dip, and the doorway out. */
  private buildPassage({ path, dips, end }: LevelChase): void {
    const [from, startY] = path[0]!;
    const [to, endY] = path.at(-1)!;
    const count = Math.ceil((to - from + 6) / WALL_M.wide);
    for (let i = 0; i < count; i++) {
      if (i % GAP_EVERY === GAP_EVERY - 1) continue;
      const x = from - 5 + i * WALL_M.wide;
      const foot = topNear(path, Math.max(from, Math.min(to, x + WALL_M.wide / 2))) - WALL_M.under;
      const art = wallArt(WALL_M.wide * CM, (WALL_M.tall[i % WALL_M.tall.length]! + WALL_M.under) * CM, i);
      this.place(this.behind, art, x, foot, WALL_M.wide);
    }
    this.place(this.dressing.under, ledgeArt(), from, startY + BOULDER.ledge + 0.2, 3);
    for (const dip of dips) this.buildShelf(dip, topNear(path, dip.from));
    if (end !== 'door') return;
    this.place(this.dressing.under, doorwayArt(DOORWAY_M * CM), to, endY, 5);
    for (const [x, y] of doorwayEyes(DOORWAY_M * CM)) this.eyes.push({ x: to * CM + x, y: -endY * CM + y });
  }

  /** What the boulder rolls along over a dip: a stone shelf on posts against the wall. */
  private buildShelf({ from, to }: { from: number; to: number }, y: number): void {
    const g = new Graphics();
    const wide = (to - from) * CM;
    for (let x = 300; x < wide; x += 520) g.rect(x - 14, 0, 28, 700).fill('#45432f');
    g.rect(0, 0, wide, 26).fill('#45432f').rect(0, 0, wide, 6).fill('#8d8765');
    g.scale.set(1 / CM);
    g.position.set(from, -y);
    this.behind.addChild(g);
    this.pieces.push({ from, to, art: g });
  }

  private buildPit({ from, to, y }: LevelSpikePit, level: LevelData): void {
    const rim = Math.max(y, heightJustOutside(level, from - 0.1));
    const far = heightJustOutside(level, to + 0.1);
    const floor = (PIT_DEPTH_M + rim - y + 0.3) * CM;
    const art = pitArt((to - from) * CM, 0, (rim - far) * CM, floor, (rim - y + SPIKE_TIPS_M) * CM);
    this.place(this.dressing.under, art, from, rim, to - from + 1);
    this.brazier(from - 1.1, heightJustOutside(level, from - 1.1));
    this.brazier(to + 1.6, heightJustOutside(level, to + 1.6));
  }

  /** A fire on a post either side of every pit, so you see one coming. */
  private brazier(x: number, y: number): void {
    const g = new Graphics();
    column(g, 0, 10, BRAZIER_CM, 30);
    this.place(this.dressing.under, g, x, y, 1);
    this.fires.push({ x: x * CM, y: -y * CM - BRAZIER_CM + 6 });
  }

  private buildBoulder(boulder: Boulder): BoulderView {
    const gates = boulder.chase.gates.map((x) => {
      const foot = topNear(boulder.chase.path, x);
      this.place(this.behind, gateFrame(GATE_M * CM), x, foot, 2);
      return { x, slab: this.hangSlab(x, foot) };
    });
    const { root, turning } = boulderArt();
    root.scale.set(1 / CM);
    this.dressing.under.addChild(root);
    return { boulder, root, turning, gates };
  }

  /** It slides down out of the lintel, so none of it shows above that. */
  private hangSlab(x: number, foot: number): Graphics {
    const hanger = new Container();
    const slab = gateSlab(GATE_M * CM);
    const opening = new Graphics().rect(-60, -GATE_M * CM, 120, GATE_M * CM + 20).fill(0xffffff);
    slab.mask = opening;
    hanger.addChild(slab, opening);
    this.place(this.dressing.under, hanger, x, foot, 2);
    return slab;
  }

  private showBoulder({ boulder, root, turning, gates }: BoulderView, time: number, view: View): void {
    const { chase, launch, now } = boulder;
    const r = BOULDER.radius;
    const near = inSight(view, now.x - r, now.x + r);
    root.visible = near && now.phase !== 'gone';
    const rumbling = now.phase === 'rumbling';
    root.position.set(now.x + (rumbling && !this.calm ? Math.sin(this.clock * 55) * 0.07 : 0), -now.y);
    turning.rotation = now.rolled / r;
    for (const { x, slab } of gates) {
      const down = gateDown(chase, launch, x, time);
      slab.visible = down !== null && inSight(view, x);
      slab.y = -(GATE_M - GATE_PEEP_M) * (1 - (down ?? 0)) * CM;
    }
    if (!coming(boulder)) return;
    if (near && this.dustIn <= 0 && !this.calm) this.trail(now.x, now.y - r, rumbling);
    const off = view.left - now.x - r;
    if (off > 0 && off < BADGE_WITHIN_M) this.drawBadge(view.left, -now.y, off);
  }

  /** Dust from under it: trickling off the ledge, or thrown up behind as it rolls. */
  private trail(x: number, y: number, rumbling: boolean): void {
    if (rumbling) this.add({ x: x + spread(4), y: y - 0.3, vx: spread(0.6), vy: -3, life: 0.9, size: 0.08, colour: DUST, puff: false });
    else this.add({ x: x - 0.6 + spread(1.6), y: y + 0.2, vx: -1.5 + spread(1), vy: 1.2, life: 0.7, size: 0.4, colour: DUST, puff: true });
  }

  private shatter(x: number, y: number): void {
    this.chips(x, y, 26, 10);
    this.puffs(x, y, 12);
  }

  private chips(x: number, y: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const turn = Math.random() * Math.PI * 2;
      const fast = speed * (0.4 + 0.6 * Math.random());
      this.add({ x: x + Math.cos(turn), y: y + Math.sin(turn), vx: Math.cos(turn) * fast, vy: Math.abs(Math.sin(turn)) * fast, life: 1, size: 0.18 + 0.35 * Math.random(), colour: i % 3 ? ROCK : ROCK_DARK, puff: false });
    }
  }

  private puffs(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) this.add({ x: x + spread(4), y: y + 0.3, vx: spread(5), vy: 1 + Math.random(), life: 0.9, size: 0.6, colour: DUST, puff: true });
  }

  private add(bit: Omit<Bit, 'age'>): void {
    this.bits.push({ ...bit, age: 0 });
  }

  private drawBits(dt: number): void {
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const bit = this.bits[i]!;
      bit.age += dt;
      if (bit.age >= bit.life) {
        this.bits.splice(i, 1);
        continue;
      }
      if (!bit.puff) bit.vy -= CHIP_GRAVITY * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      const left = 1 - bit.age / bit.life;
      const size = bit.size * (bit.puff ? 1.6 - 0.8 * left : 1) * CM;
      this.front.circle(bit.x * CM, -bit.y * CM, size).fill({ color: bit.colour, alpha: bit.puff ? left * 0.55 : Math.min(1, left * 2) });
    }
  }

  private drawLive(view: View): void {
    const g = this.live.clear();
    for (const { x, y } of this.fires) if (inSight(view, x / CM)) this.drawFire(g, x, y);
    const pulse = 0.65 + 0.35 * Math.sin(this.clock * 1.6);
    for (const { x, y } of this.eyes) if (inSight(view, x / CM)) g.circle(x, y, 34).fill({ color: EYE, alpha: 0.3 * pulse }).circle(x, y, 15).fill({ color: EYE, alpha: pulse });
  }

  private drawFire(g: Graphics, x: number, y: number): void {
    g.circle(x, y - 24, 62).fill({ color: FLAMES[0], alpha: 0.16 });
    FLAMES.forEach((color, i) => {
      const wide = 22 - i * 6;
      const tall = (66 - i * 18) * (1 + 0.14 * Math.sin(this.clock * 11 + i * 2 + x));
      const lean = Math.sin(this.clock * 7 + x + i) * 6;
      g.moveTo(x - wide, y).quadraticCurveTo(x - wide, y - tall * 0.5, x + lean, y - tall).quadraticCurveTo(x + wide, y - tall * 0.5, x + wide, y).closePath().fill(color);
    });
  }

  /** Off the left of the screen: a little boulder with an arrow, bigger as it gets closer. */
  private drawBadge(left: number, y: number, off: number): void {
    const near = 1 - off / BADGE_WITHIN_M;
    const r = (0.55 + 0.4 * near + (this.calm ? 0 : 0.06 * Math.sin(this.clock * 9))) * CM;
    const [edge, cy] = [left * CM, y * CM];
    const cx = edge + 80 + r;
    this.front.circle(cx, cy, r + 14).fill(WARNING).circle(cx, cy, r).fill(ROCK);
    this.front.circle(cx - r * 0.35, cy - r * 0.15, r * 0.14).circle(cx + r * 0.35, cy - r * 0.15, r * 0.14).fill(ROCK_DARK);
    this.front.moveTo(cx - r * 0.6, cy - r * 0.5).lineTo(cx - r * 0.15, cy - r * 0.35).moveTo(cx + r * 0.6, cy - r * 0.5).lineTo(cx + r * 0.15, cy - r * 0.35);
    this.front.moveTo(cx - r * 0.35, cy + r * 0.45).quadraticCurveTo(cx, cy + r * 0.15, cx + r * 0.35, cy + r * 0.45).stroke({ color: ROCK_DARK, width: r * 0.16, cap: 'round' });
    this.front.poly([edge + 18, cy, edge + 62, cy - 34, edge + 62, cy + 34]).fill(WARNING);
  }
}

const spread = (wide: number) => (Math.random() - 0.5) * wide;

function templeOf(run: ExploreRun): TempleTwist {
  if (!(run.twist instanceof TempleTwist)) throw new Error('Lost Temple is being driven without its boulders');
  return run.twist;
}

/** The height of the road at `x`. */
function heightJustOutside(level: LevelData, x: number): number {
  const chain = level.chains.find(({ points }) => points.length > 2 && points[0]![0] <= x && points.at(-1)![0] >= x);
  if (!chain) throw new Error(`No road at ${x.toFixed(1)} m`);
  return topNear(chain.points, x);
}

export const lostTempleView: MakePlaceView = (level, calm) => new LostTempleView(level, calm);
