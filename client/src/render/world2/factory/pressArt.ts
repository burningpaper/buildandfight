/**
 * The big presses. Yellow and black means keep out: the head has the stripes,
 * and so does the floor it lands on. Before it comes down its lamps flash red,
 * steam hisses out at its sides, and its shadow grows on the floor.
 *
 * Artboard px, y down, from the middle of the floor under it.
 */
import { Container, Graphics } from 'pixi.js';
import type { LevelPress } from '../../../../../shared/level/sections/factory.ts';
import { PRESS, pressAt, pressHeight, type PressState } from '../../../../../shared/sim/twists/factory/presses.ts';
import { PX_PER_M as PX } from '../../space.ts';

const YELLOW = '#ffc928';
const BLACK = '#1b1d30';
const STEEL = '#7d88ad';
const DARK_STEEL = '#39436a';
const LAMP_RED = '#ff3b4b';
const STEAM = '#eef3ff';

const HALF = PRESS.half * PX;
const HEAD = PRESS.head * PX;
/** Its frame goes up past the top of any screen. */
const FRAME_TALL = 20 * PX;
/** The lamps hang on the frame at this height, where the eye is. */
const LAMPS_UP = 3.4 * PX;
const POST_X = HALF + 30;
const STRIPE = 34;
const FLASHES = 6;
/** Sparks where it lands: this long, seconds. */
const LANDED_S = 0.35;

/** Yellow with slanting black stripes, from (x, y), `wide` by `tall`. */
export function stripes(g: Graphics, x: number, y: number, wide: number, tall: number): void {
  g.rect(x, y, wide, tall).fill(YELLOW);
  const clip = (px: number) => Math.max(x, Math.min(x + wide, px));
  for (let at = x - tall; at < x + wide; at += STRIPE * 2) {
    g.poly([clip(at + tall), y, clip(at + tall + STRIPE), y, clip(at + STRIPE), y + tall, clip(at), y + tall]).fill(BLACK);
  }
}

export class PressArt {
  /** Its frame and lamps, behind the cars. */
  readonly back = new Container();
  /** Its head, in front of them. */
  readonly front = new Container();
  private readonly signs = new Graphics();
  private readonly head = new Graphics();
  private readonly air = new Graphics();

  /** `onBelt`: it lands on a belt, so its marks on the floor go under that. */
  constructor(
    readonly def: LevelPress,
    private readonly calm: boolean,
    onBelt: boolean,
  ) {
    this.back.addChild(frame(onBelt ? 44 : 0), this.signs);
    this.front.addChild(this.head, this.air);
    drawHead(this.head);
    for (const layer of [this.back, this.front]) {
      layer.scale.set(1 / PX);
      layer.position.set(def.x, -def.y);
    }
  }

  draw(time: number): void {
    const now = pressAt(this.def, time);
    this.head.y = -pressHeight(now) * PX;
    const warned = now.doing === 'warning' ? now.done : now.doing === 'falling' || now.doing === 'down' ? 1 : 0;
    this.drawSigns(time, now, warned);
    this.air.clear();
    if (now.doing === 'warning' && !this.calm) this.drawSteam(time, now.done);
    if (now.doing === 'down') this.drawLanding((now.done * PRESS.down) / LANDED_S);
  }

  private drawSigns(time: number, { doing }: PressState, warned: number): void {
    const g = this.signs.clear();
    if (warned > 0) g.ellipse(0, 4, HALF * (0.35 + 0.75 * warned), 15).fill({ color: '#05060f', alpha: 0.3 + 0.45 * warned });
    const lit = warned > 0 && (doing !== 'warning' || this.calm || (time * FLASHES) % 1 < 0.6);
    for (const x of [-POST_X, POST_X]) {
      if (lit) g.circle(x, -LAMPS_UP, 44).fill({ color: LAMP_RED, alpha: 0.35 });
      g.circle(x, -LAMPS_UP, 19).fill(lit ? LAMP_RED : '#4d2433').stroke({ color: BLACK, width: 5 });
      if (lit) g.circle(x - 5, -LAMPS_UP - 6, 6).fill({ color: '#ffffff', alpha: 0.8 });
    }
  }

  private drawSteam(time: number, done: number): void {
    for (let i = 0; i < 10; i++) {
      const u = (time * 1.6 + i / 10) % 1;
      const way = i % 2 ? 1 : -1;
      this.air.circle(way * (HALF + 8 + u * 95), this.head.y - 20 - u * 14 + (i % 3) * 8, 9 + u * 20).fill({ color: STEAM, alpha: 0.6 * (1 - u) * Math.min(1, done * 4) });
    }
  }

  /** Sparks along the floor as it thumps down. */
  private drawLanding(spent: number): void {
    if (spent >= 1) return;
    for (let i = 0; i < 12; i++) {
      const way = i % 2 ? 1 : -1;
      const out = HALF + (this.calm ? 30 : 110 * spent) * (0.5 + (i % 5) / 6);
      const up = (12 + (i % 4) * 16) * (this.calm ? 1 : spent);
      this.air.moveTo(way * out, -up - 4).lineTo(way * (out + 22), -up * 1.3 - 8);
    }
    this.air.stroke({ color: '#ffe9a0', width: 5, alpha: 1 - spent, cap: 'round' });
  }
}

/** Two posts, and stripes on the floor between them. */
function frame(marksDown: number): Graphics {
  const g = new Graphics();
  for (const x of [-POST_X, POST_X]) {
    g.rect(x - 11, -FRAME_TALL, 22, FRAME_TALL + 6).fill(DARK_STEEL);
    g.rect(x - 11, -FRAME_TALL, 6, FRAME_TALL + 6).fill('#56628c');
    g.rect(x - 20, -10, 40, 12).fill('#56628c');
  }
  stripes(g, -HALF, marksDown, HALF * 2, 20);
  return g;
}

/** The underside of the head is at y = 0. */
function drawHead(g: Graphics): void {
  g.rect(-26, -FRAME_TALL, 52, FRAME_TALL - HEAD + 10).fill(STEEL);
  g.rect(-26, -FRAME_TALL, 14, FRAME_TALL - HEAD + 10).fill('#b4bedb');
  g.roundRect(-HALF, -HEAD, HALF * 2, HEAD - 40, 12).fill('#5a668f').stroke({ color: BLACK, width: 5 });
  g.roundRect(-HALF + 10, -HEAD + 9, HALF * 2 - 20, 12, 6).fill({ color: '#ffffff', alpha: 0.28 });
  for (const x of [-HALF + 20, HALF - 20]) for (const y of [-HEAD + 34, -62]) g.circle(x, y, 7).fill('#c5cee2');
  g.rect(-HALF - 8, -46, HALF * 2 + 16, 46).fill(BLACK);
  stripes(g, -HALF - 4, -42, HALF * 2 + 8, 34);
}
