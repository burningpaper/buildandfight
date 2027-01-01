/**
 * A loop of the coaster track, in the design's pink.
 *
 * Nothing in the level can show which side of the track a car is on, so the
 * drawing does. The whole ring is behind the cars. The side you come down has
 * a near rail as well, in front of them: you go up on this side of the track
 * and come down through the middle of it, as on a real one, where the way out
 * lies beside the way in.
 *
 * Drawn in centimetres, y down, with the bottom of the loop at the origin.
 */
import { Container, Graphics, Text } from 'pixi.js';
import type { LevelLoop } from '../../../../../shared/level/types.ts';
import { CM } from '../../space.ts';
import { FAIR_COLOURS } from './confetti.ts';

const RAIL = '#ff6fae';
const RAIL_LIGHT = '#ffb8d8';
const BAND = '#7a2d5a';
const EDGE = '#a53f78';
const LEGS = '#8f7ad8';
const LEGS_DARK = '#5a4a9c';
/** From the rail you drive on to the outside of the track, metres. */
const THICK_M = 0.62;
const TIE_EVERY_M = 0.8;
const BULB_EVERY_M = 1.5;
/** The near rail starts at the top, and stops this far short of the bottom, radians. */
const NEAR_STOPS = 0.42;
/** The rail runs on along the road this far either side of the circle, metres. */
const LEAD_M = 7;
/** The sign stands this far before the circle. */
const SIGN_BEFORE_M = 3.6;
const ARROWS = { count: 6, every: 1.7, before: 2.2, down: 1.05 } as const;

export const centimetres = (x = 0, y = 0): Graphics => {
  const g = new Graphics();
  g.scale.set(1 / CM);
  g.position.set(x, -y);
  return g;
};

/** A point `out` metres from the middle of the loop, `round` radians from its bottom, the way a car driving right goes. */
const on = (radius: number, out: number, round: number): [number, number] => [Math.sin(round) * out * CM, (-radius + Math.cos(round) * out) * CM];

export class LoopArt {
  /** Under the ground's edge: the ring and its legs. */
  readonly under = new Container();
  /** Over the road, behind the cars. */
  readonly over = new Container();
  /** In front of them. */
  readonly near: Graphics;
  private readonly bulbs: Graphics;
  private readonly arrows: Graphics;

  constructor(readonly loop: LevelLoop, signed: boolean) {
    const { x, y, radius } = loop;
    this.bulbs = centimetres(x, y);
    this.arrows = centimetres(x, y);
    this.near = drawNear(loop);
    this.under.addChild(drawRing(loop), this.bulbs);
    this.over.addChild(drawLead(loop), this.arrows);
    if (signed) this.over.addChild(loopSign(x - radius - SIGN_BEFORE_M, y));
  }

  /** How far this reaches, metres. */
  get span(): readonly [number, number] {
    const { x, radius } = this.loop;
    return [x - radius - LEAD_M - 2, x + radius + LEAD_M];
  }

  show(seen: boolean): void {
    this.under.visible = this.over.visible = this.near.visible = seen;
  }

  /** `fast`: my car is fast enough to get round just now. */
  update(clock: number, fast: boolean): void {
    const { radius } = this.loop;
    const g = this.bulbs.clear();
    const count = Math.round((2 * Math.PI * radius) / BULB_EVERY_M);
    for (let i = 0; i < count; i++) {
      const [x, y] = on(radius, radius + THICK_M + 0.42, ((i + 0.5) / count) * 2 * Math.PI);
      if (y > -0.3 * CM) continue;
      const lit = (i + Math.floor(clock * 5)) % 3 !== 0;
      if (lit) g.circle(x, y, 30).fill({ color: '#ffd84d', alpha: 0.22 });
      g.circle(x, y, 14).fill(lit ? '#ffe89a' : '#a8813a');
    }
    this.drawArrows(clock, fast);
  }

  /** Arrows along the run-up that chase each other: gold, and green once you're fast enough. */
  private drawArrows(clock: number, fast: boolean): void {
    const g = this.arrows.clear();
    const { count, every, before, down } = ARROWS;
    for (let i = 0; i < count; i++) {
      const lit = Math.floor(clock * 7) % count === i;
      const x = (-this.loop.radius * 0.2 - before - (count - 1 - i) * every) * CM;
      const y = down * CM;
      g.moveTo(x - 32, y - 34).lineTo(x + 12, y).lineTo(x - 32, y + 34);
      g.stroke({ color: fast ? '#8fe86a' : '#ffd84d', width: 20, alpha: lit ? 1 : 0.5, cap: 'round', join: 'round' });
    }
  }
}

function drawRing({ x, y, radius }: LevelLoop): Graphics {
  const g = centimetres(x, y);
  const middle = -radius * CM;
  const bars = (colour: string, width: number, shift: number) => {
    for (const side of [-1, 1]) {
      for (const [round, foot] of [[0.62, 1.05], [0.8, 0.72]] as const) {
        const [fromX, fromY] = on(radius, radius + THICK_M, side * Math.PI * round);
        g.moveTo(fromX + shift, fromY).lineTo(side * (radius + 0.9) * foot * CM + shift, 40);
      }
    }
    g.stroke({ color: colour, width, cap: 'round' });
  };
  bars(LEGS_DARK, 34, 8);
  bars(LEGS, 24, 0);
  g.circle(0, middle, (radius + THICK_M / 2) * CM).stroke({ color: BAND, width: THICK_M * CM });
  g.circle(0, middle, (radius + THICK_M) * CM).stroke({ color: EDGE, width: 12 });
  const ties = Math.round((2 * Math.PI * radius) / TIE_EVERY_M);
  for (let i = 0; i < ties; i++) {
    const round = (i / ties) * 2 * Math.PI;
    g.moveTo(...on(radius, radius + 0.1, round)).lineTo(...on(radius, radius + THICK_M - 0.1, round));
  }
  g.stroke({ color: RAIL_LIGHT, width: 9 });
  g.circle(0, middle, (radius + 0.07) * CM).stroke({ color: RAIL, width: 18 });
  return g;
}

/** The near rail down the left side, with short rungs reaching back to the far one. */
function drawNear({ x, y, radius }: LevelLoop): Graphics {
  const g = centimetres(x, y);
  const [from, to] = [Math.PI, 2 * Math.PI - NEAR_STOPS];
  const inner = radius - 0.34;
  const rungs = Math.round(((to - from) * radius) / TIE_EVERY_M);
  for (let i = 0; i <= rungs; i++) {
    const round = from + ((to - from) * i) / rungs;
    g.moveTo(...on(radius, inner, round)).lineTo(...on(radius, radius + 0.05, round));
  }
  g.stroke({ color: EDGE, width: 9 });
  const arc = (colour: string, width: number, out: number) => {
    for (let i = 0; i <= 40; i++) {
      const point = on(radius, out, from + ((to - from) * i) / 40);
      if (i) g.lineTo(...point);
      else g.moveTo(...point);
    }
    g.stroke({ color: colour, width, cap: 'round', join: 'round' });
  };
  arc(EDGE, 20, inner);
  arc(RAIL_LIGHT, 10, inner + 0.03);
  return g;
}

/** The track along the road, into the loop and out of it. */
function drawLead({ x, y, radius }: LevelLoop): Graphics {
  const g = centimetres(x, y);
  const reach = (radius * 0.45 + LEAD_M) * CM;
  for (let at = -reach; at <= reach; at += TIE_EVERY_M * CM) g.moveTo(at, 4).lineTo(at, 30);
  g.stroke({ color: RAIL_LIGHT, width: 9 });
  g.moveTo(-reach, 32).lineTo(reach, 32).stroke({ color: EDGE, width: 12, cap: 'round' });
  g.moveTo(-reach, 6).lineTo(reach, 6).stroke({ color: RAIL, width: 16, cap: 'round' });
  return g;
}

function loopSign(x: number, y: number): Container {
  const root = new Container();
  root.scale.set(1 / CM);
  root.position.set(x, -y);
  const g = new Graphics();
  g.roundRect(-9, -330, 18, 334, 6).fill('#ffffff');
  g.roundRect(-112, -412, 224, 106, 20).fill('#ffd84d').stroke({ color: '#e2372f', width: 12 });
  FAIR_COLOURS.forEach((colour, i) => g.circle(-84 + i * 42, -424, 9).fill(colour));
  const words = new Text({ text: 'LOOP!', resolution: 2, anchor: 0.5, style: { fontFamily: ['Lilita One', 'sans-serif'], fontSize: 66, fill: '#e2372f' } });
  words.position.set(0, -358);
  root.addChild(g, words);
  return root;
}
