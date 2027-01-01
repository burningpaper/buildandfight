/**
 * Robot Factory's own things on screen: conveyor belts and the crates on them,
 * the big presses, and the scrap pits with a crane over each.
 *
 * With Reduce Motion on nothing hisses or swings. The belts and the presses
 * still move, because those are what you drive by.
 *
 * World layer coordinates: metres, y down.
 */
import { Container, Graphics } from 'pixi.js';
import type { LevelFactory, LevelPit } from '../../../../shared/level/sections/factory.ts';
import type { LevelChest, LevelData } from '../../../../shared/level/types.ts';
import type { ExploreEvent, ExploreRun } from '../../../../shared/sim/exploreRun.ts';
import { BELT, cratesOn, endsOf } from '../../../../shared/sim/twists/factory/belts.ts';
import { RobotFactory } from '../../../../shared/sim/twists/robotFactory.ts';
import { hash } from '../living/noise.ts';
import type { MakePlaceView, PlaceView } from '../placeViews.ts';
import { PX_PER_M as PX, downwards, inSight, type View } from '../space.ts';
import { BeltArt, drawCrate, legsArt } from './factory/beltArt.ts';
import { PressArt, stripes } from './factory/pressArt.ts';

const PIT_WALL = downwards('#20274a', '#141830');
/** Scrap is drawn from the top of the heap down to here, metres. */
const SCRAP_DEEP = 7;
const SCRAP_COLOURS = ['#56628c', '#8b98c0', '#a86f2c', '#4a7686', '#7a4a5c'] as const;
/** The striped floor the chest stands on: this far either side of it, metres. */
const PAD_HALF = 3.2;
/** A crane's magnet hangs this far over the scrap in its pit, on a cable this long, metres. */
const CRANE_UP = 7.4;
const CABLE = 12;
const SPLINTERS_S = 0.6;

interface Splinters {
  x: number;
  y: number;
  age: number;
}

class RobotFactoryView implements PlaceView {
  readonly behind = new Container();
  readonly front = new Container();
  readonly dressing = { under: new Container(), over: new Container() };
  private readonly belts: { ends: [number, number]; art: BeltArt }[];
  private readonly presses: PressArt[];
  private readonly cranes: { x: number; art: Graphics }[];
  private readonly crates = new Graphics();
  private readonly bits = new Graphics();
  private splinters: Splinters[] = [];
  private clock = 0;

  constructor(
    private readonly factory: LevelFactory,
    chests: readonly LevelChest[],
    private readonly calm: boolean,
  ) {
    this.belts = factory.belts.map((belt) => ({ ends: endsOf(belt), art: new BeltArt(belt) }));
    const overBelt = (x: number) => this.belts.some(({ ends: [left, right] }) => x > left && x < right);
    this.presses = factory.presses.map((press) => new PressArt(press, calm, overBelt(press.x)));
    this.cranes = factory.pits.map((pit) => ({ x: (pit.from + pit.to) / 2, art: craneArt(pit) }));
    for (const g of [this.crates, this.bits]) g.scale.set(1 / PX);
    for (const pit of factory.pits) {
      const over = factory.belts.filter(({ top, thick }) => thick && top[0]![0] > pit.from && top[0]![0] < pit.to);
      this.behind.addChild(legsArt(over, pit.y - SCRAP_DEEP), scrapArt(pit));
    }
    this.behind.addChild(...this.cranes.map(({ art }) => art));
    this.dressing.over.addChild(...this.belts.map(({ art }) => art.g), ...chests.map(chestPad), ...this.presses.map(({ back }) => back), this.crates);
    this.front.addChild(...this.presses.map(({ front }) => front), this.bits);
  }

  update(run: ExploreRun, dt: number, view: View): void {
    if (!this.calm) this.clock += dt;
    const { time } = run.movers;
    for (const { ends, art } of this.belts) {
      art.g.visible = inSight(view, ...ends);
      if (art.g.visible) art.draw(time);
    }
    for (const press of this.presses) {
      const seen = inSight(view, press.def.x, press.def.x, 4);
      press.back.visible = press.front.visible = seen;
      if (seen) press.draw(time);
    }
    for (const { x, art } of this.cranes) {
      art.visible = inSight(view, x, x, 6);
      art.rotation = 0.07 * Math.sin(this.clock * 0.8 + x);
    }
    this.drawCrates(run, time, view);
    this.drawSplinters(dt);
  }

  show(event: ExploreEvent): void {
    if (event.type === 'twist' && event.what === 'crateSmashed') this.splinters.push({ x: event.x, y: event.y, age: 0 });
  }

  destroy(): void {
    for (const layer of [this.behind, this.front, this.dressing.under, this.dressing.over]) layer.destroy({ children: true });
  }

  private drawCrates(run: ExploreRun, time: number, view: View): void {
    this.crates.clear();
    const belts = run.twist instanceof RobotFactory ? run.twist.belts : null;
    for (const belt of this.factory.belts) {
      if (!belt.cratesEvery || !inSight(view, ...endsOf(belt))) continue;
      for (const crate of cratesOn(belt, time)) if (!belts?.isSmashed(crate.id)) drawCrate(this.crates, crate, BELT.crateHalf, BELT.crateHeight);
    }
  }

  private drawSplinters(dt: number): void {
    this.bits.clear();
    this.splinters = this.splinters.filter((one) => (one.age += dt) < SPLINTERS_S);
    for (const { x, y, age } of this.splinters) {
      const u = age / SPLINTERS_S;
      for (let i = 0; i < 9; i++) {
        const turn = (i / 9) * 2 * Math.PI;
        const out = this.calm ? 34 : 20 + 90 * u;
        const [px, py] = [x * PX + Math.cos(turn) * out, -y * PX + Math.sin(turn) * out * 0.8 - 40 * u + 90 * u * u];
        this.bits.moveTo(px - 11, py - 4 + (i % 3) * 4).lineTo(px + 11, py + 4 - (i % 3) * 4);
      }
      this.bits.stroke({ color: '#c98f4e', width: 8, alpha: 1 - u, cap: 'round' });
    }
  }
}

/** The pit's dark back wall, and a heap of scrap along the bottom of it. */
function scrapArt({ from, to, y }: LevelPit): Graphics {
  const g = new Graphics({ scale: 1 / PX });
  const [left, wide, top] = [from * PX, (to - from) * PX, -y * PX];
  g.rect(left, top - 20, wide, SCRAP_DEEP * PX).fill(PIT_WALL);
  for (let i = 0; i < wide / 42; i++) {
    const [x, size] = [left + i * 42 + hash(i) * 30, 22 + hash(i + 9) * 26];
    const sits = top - 6 - hash(i + 3) * 26;
    const colour = SCRAP_COLOURS[i % SCRAP_COLOURS.length]!;
    if (i % 3 === 0) g.circle(x, sits, size * 0.8).fill(colour).circle(x, sits, size * 0.32).fill('#141830');
    else if (i % 3 === 1) g.roundRect(x - size, sits - size * 0.5, size * 1.8, size * 1.3, 6).fill(colour);
    else g.moveTo(x - size, sits + 12).lineTo(x + size, sits - 16).stroke({ color: colour, width: 13, cap: 'round' });
  }
  return g;
}

/** A red magnet on a cable, with a robot's head stuck to it. It swings about the top of the cable, out of sight. */
function craneArt({ from, to, y }: LevelPit): Graphics {
  const cable = CABLE * PX;
  const g = new Graphics({ scale: 1 / PX, alpha: 0.75 });
  g.position.set((from + to) / 2, -(y + CRANE_UP + CABLE));
  g.moveTo(0, 0).lineTo(0, cable).stroke({ color: '#8b96b4', width: 6 });
  g.poly([-34, cable, 34, cable, 24, cable + 28, -24, cable + 28]).fill('#c23a3a');
  for (const x of [-26, 10]) g.rect(x, cable + 26, 16, 20).fill('#aeb8ca');
  g.ellipse(0, cable + 62, 30, 22).fill('#8492b4');
  for (const x of [-10, 10]) g.circle(x, cable + 60, 6).fill('#2b3350');
  return g;
}

function chestPad({ x, y }: LevelChest): Graphics {
  const g = new Graphics({ scale: 1 / PX });
  g.position.set(x, -y);
  stripes(g, -PAD_HALF * PX, 0, PAD_HALF * 2 * PX, 24);
  return g;
}

export const robotFactoryView: MakePlaceView | null = (level: LevelData, calm) => {
  if (!level.factory) throw new Error(`${level.id} has no belts to draw`);
  return new RobotFactoryView(level.factory, level.chests, calm);
};
