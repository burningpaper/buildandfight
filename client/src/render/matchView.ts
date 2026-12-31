/**
 * How well a weapon suited the robot it hit: a big star and "POW!" when it's
 * strong against it, a small grey "tink" with a couple of chips when it's
 * weak. Different shapes, sizes and words, never the colour alone.
 *
 * Popcorn and quick taps land many hits a second, so each robot shows one
 * mark at a time, and there are never more than a few in all. The shapes are
 * one Graphics, and the words are a few Texts used over and over.
 */
import { Container, Graphics, Text } from 'pixi.js';
import type { Match } from '../../../shared/weaponStrengths.ts';

type Shown = Exclude<Match, null>;

interface Mark {
  id: string;
  match: Shown;
  x: number;
  y: number;
  age: number;
  words: Text;
}

/** Seconds on screen, and seconds before the same robot shows another. A tink is only worth saying now and then. */
const LIFE: Record<Shown, number> = { strong: 0.55, weak: 0.5 };
const REST: Record<Shown, number> = { strong: 1.1, weak: 1.6 };
const MOST_AT_ONCE = 4;
/** Seconds to grow to full size. */
const GROW = 0.12;
/** How far a mark floats up in its life, metres. */
const RISE: Record<Shown, number> = { strong: 0.35, weak: 0.2 };
/** A word is drawn this many pixels to the metre, then scaled down, so it's sharp. */
const PX_PER_M = 100;

const WORDS: Record<Shown, { text: string; size: number; fill: string }> = {
  strong: { text: 'POW!', size: 40, fill: '#141a33' },
  weak: { text: 'tink', size: 28, fill: '#eef1fa' },
};

function word(): Text {
  const text = new Text({ text: '', resolution: 2, anchor: 0.5, style: { fontFamily: ['Lilita One', 'sans-serif'], fontSize: WORDS.strong.size } });
  text.visible = false;
  return text;
}

export class MatchView {
  readonly root = new Container();
  private readonly shapes = new Graphics();
  private readonly spare: Text[] = [];
  private readonly marks: Mark[] = [];
  /** When each robot may show another. */
  private readonly restedAt = new Map<string, number>();
  private clock = 0;

  constructor(private readonly calm: boolean) {
    this.root.addChild(this.shapes);
  }

  /** How many are on screen. */
  get showing(): number {
    return this.marks.length;
  }

  /** A robot was hit here, metres, y up. */
  hit(id: string, match: Shown, x: number, y: number): void {
    if (this.marks.length >= MOST_AT_ONCE || this.clock < (this.restedAt.get(id) ?? 0)) return;
    this.restedAt.set(id, this.clock + REST[match]);
    const words = this.spare.pop() ?? this.root.addChild(word());
    const { text, size, fill } = WORDS[match];
    words.text = text;
    words.style.fontSize = size;
    words.style.fill = fill;
    this.marks.push({ id, match, x, y, age: 0, words });
  }

  update(dt: number): void {
    this.clock += dt;
    const g = this.shapes.clear();
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const mark = this.marks[i]!;
      mark.age += dt;
      if (mark.age < LIFE[mark.match]) {
        this.draw(g, mark);
        continue;
      }
      mark.words.visible = false;
      this.spare.push(mark.words);
      this.marks.splice(i, 1);
    }
  }

  private draw(g: Graphics, { match, x, y, age, words }: Mark): void {
    const life = age / LIFE[match];
    // Reduce Motion: it's simply there, and fades.
    const size = this.calm ? 1 : Math.min(1, 0.4 + (0.6 * age) / GROW);
    const alpha = Math.min(1, (1 - life) * 3);
    const up = -y - (this.calm ? 0 : RISE[match] * life);
    if (match === 'strong') drawStar(g, x, up, size, alpha);
    else drawTink(g, x, up, size, alpha);
    words.visible = true;
    words.alpha = alpha;
    words.position.set(x, up);
    words.rotation = match === 'strong' ? -0.12 : 0;
    words.scale.set(size / PX_PER_M);
  }
}

function drawStar(g: Graphics, x: number, y: number, size: number, alpha: number): void {
  g.star(x, y, 11, 0.86 * size, 0.58 * size, 0.1).fill({ color: 0xff7a1a, alpha });
  g.star(x, y, 11, 0.72 * size, 0.48 * size, 0.1).fill({ color: 0xffd84d, alpha });
}

/** A dull little plate, with a chip bouncing off either side. */
function drawTink(g: Graphics, x: number, y: number, size: number, alpha: number): void {
  g.roundRect(x - 0.33 * size, y - 0.18 * size, 0.66 * size, 0.36 * size, 0.12 * size).fill({ color: 0x5b6577, alpha: alpha * 0.9 });
  for (const side of [-1, 1]) {
    g.moveTo(x + side * 0.42 * size, y - 0.1 * size)
      .lineTo(x + side * 0.56 * size, y - 0.24 * size)
      .stroke({ color: 0xc3cad8, width: 0.06, alpha, cap: 'round' });
  }
}
