/**
 * Conveyor belts: a dark band with rollers in it, and bright arrows running
 * along with its top. Green arrows go your way, towards the gate; orange ones
 * come back at you. A belt that switches has a lamp at each end, which blinks
 * just before it turns round.
 *
 * Artboard px, y down.
 */
import { Graphics } from 'pixi.js';
import type { LevelBelt } from '../../../../../shared/level/sections/factory.ts';
import { aboutToTurn, beltSpeed, beltTravel, type Crate } from '../../../../../shared/sim/twists/factory/belts.ts';
import { PX_PER_M as PX } from '../../space.ts';

const BAND = '#171b30';
const BAND_EDGE = '#6a779c';
const TREAD = '#4b5788';
const ROLLER = '#2b3458';
const ROLLER_LINE = '#56628a';
const ONWARDS = '#6dffb0';
const BACKWARDS = '#ff9d3a';
const LAMP = { on: '#ffd23a', off: '#4a4030', post: '#39436a' } as const;

/** How deep the band is, px, and how far apart its arrows, treads and rollers are. */
const DEEP = 40;
const ARROWS_EVERY = 104;
const TREADS_EVERY = 30;
const ROLLERS_EVERY = 62;
const ARROW = { long: 17, tall: 11, wide: 8 } as const;
/** Its lamps blink this many times a second. */
const BLINKS = 5;

/** A belt as one straight band: where its left end is, how long it is, and its slope. */
interface Band {
  x: number;
  y: number;
  long: number;
  angle: number;
}

function bandOf({ top, thick }: LevelBelt): Band {
  const [left, right] = [top[0]!, top[top.length - 1]!];
  // On the ground its ends are tucked into the floor: the straight part is between them.
  const [a, b] = thick ? [right, right] : [top[1]!, top[2]!];
  const angle = thick ? 0 : Math.atan2(b[1] - a[1], b[0] - a[0]);
  const y = a[1] + (left[0] - a[0]) * Math.tan(angle);
  return { x: left[0], y, long: (right[0] - left[0]) / Math.cos(angle), angle };
}

export class BeltArt {
  readonly g = new Graphics();
  private readonly long: number;

  constructor(private readonly belt: LevelBelt) {
    const { x, y, long, angle } = bandOf(belt);
    this.long = long * PX;
    this.g.scale.set(1 / PX);
    this.g.position.set(x, -y);
    this.g.rotation = -angle;
  }

  draw(time: number): void {
    const { g, long, belt } = this;
    const travel = beltTravel(belt, time) * PX;
    g.clear();
    g.roundRect(0, 0, long, DEEP, DEEP / 2).fill(BAND).stroke({ color: BAND_EDGE, width: 3 });
    this.drawRollers(travel);
    this.drawTreads(travel);
    this.drawArrows(travel, beltSpeed(belt, time));
    if (belt.switches) this.drawLamps(aboutToTurn(belt, time) && (time * BLINKS) % 1 < 0.5);
  }

  /** They turn on the spot. */
  private drawRollers(travel: number): void {
    const { g, long } = this;
    const turn = travel / 11;
    const count = Math.floor((long - DEEP) / ROLLERS_EVERY);
    const first = (long - count * ROLLERS_EVERY) / 2;
    const at = Array.from({ length: count + 1 }, (_, i) => first + i * ROLLERS_EVERY);
    for (const x of at) g.circle(x, DEEP / 2 + 3, 12);
    g.fill(ROLLER);
    for (const x of at) g.moveTo(x - Math.cos(turn) * 9, DEEP / 2 + 3 - Math.sin(turn) * 9).lineTo(x + Math.cos(turn) * 9, DEEP / 2 + 3 + Math.sin(turn) * 9);
    g.stroke({ color: ROLLER_LINE, width: 3 });
  }

  private drawTreads(travel: number): void {
    for (const x of this.along(travel, TREADS_EVERY, 18, 12)) this.g.rect(x, 2, 16, 6);
    this.g.fill(TREAD);
  }

  private drawArrows(travel: number, speed: number): void {
    const way = Math.sign(speed) || 1;
    const middle = DEEP / 2 + 3;
    for (const x of this.along(travel, ARROWS_EVERY, 34, 20)) {
      for (const back of [0, 15]) {
        const tip = x + way * (ARROW.long / 2 - back);
        this.g.moveTo(tip - way * ARROW.long, middle - ARROW.tall).lineTo(tip, middle).lineTo(tip - way * ARROW.long, middle + ARROW.tall);
      }
    }
    this.g.stroke({ color: speed < 0 ? BACKWARDS : ONWARDS, width: ARROW.wide, cap: 'round', join: 'round', alpha: 0.35 + 0.65 * Math.min(1, Math.abs(speed)) });
  }

  /** Marks that go along with the top, one every so many px, none nearer an end than `room`. */
  private along(travel: number, every: number, room: number, wide: number): number[] {
    const marks: number[] = [];
    for (let x = ((travel % every) + every) % every; x < this.long - room; x += every) if (x > room - wide / 2) marks.push(x);
    return marks;
  }

  private drawLamps(lit: boolean): void {
    for (const x of [26, this.long - 26]) {
      this.g.rect(x - 4, -58, 8, 60).fill(LAMP.post);
      if (lit) this.g.circle(x, -64, 30).fill({ color: LAMP.on, alpha: 0.35 });
      this.g.circle(x, -64, 13).fill(lit ? LAMP.on : LAMP.off).stroke({ color: BAND, width: 4 });
    }
  }
}

/** Legs under a belt over a pit, going down out of sight. Metres, y down. */
export function legsArt(belts: readonly LevelBelt[], bottom: number): Graphics {
  const g = new Graphics();
  for (const { top } of belts) {
    const [left, right, y] = [top[0]![0], top[top.length - 1]![0], top[top.length - 1]![1]];
    for (const x of [left + 1.2, (left + right) / 2, right - 1.2]) {
      g.rect(x - 0.12, -y + 0.5, 0.24, y - bottom).fill('#4a5580');
      g.rect(x - 0.12, -y + 0.5, 0.07, y - bottom).fill('#7f8cb8');
    }
  }
  return g;
}

/** A wooden crate standing on a belt. `half` and `tall` in metres. */
export function drawCrate(g: Graphics, { x, y }: Crate, half: number, tall: number): void {
  const [left, top, wide, high] = [(x - half) * PX, -(y + tall) * PX, half * 2 * PX, tall * PX];
  g.rect(left, top, wide, high).fill('#c98f4e').stroke({ color: '#7a4d22', width: 5, alignment: 1 });
  g.moveTo(left + 7, top + high - 7).lineTo(left + wide - 7, top + 7).stroke({ color: '#9a6a35', width: 8 });
  g.rect(left + 3, top + 3, wide - 6, 5).fill({ color: '#ffffff', alpha: 0.25 });
}
