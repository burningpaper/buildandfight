/**
 * The big wheel that lifts you up a wall. It stands behind the ground, so its
 * lower half is hidden by the road, and its cabins come up out of it.
 *
 * A cabin hangs from the rim by its roof, and you stand on its floor, so the
 * whole rim is drawn one cabin's height over the circle the floors go round.
 */
import { Container, Graphics } from 'pixi.js';
import type { LevelBigWheel } from '../../../../../shared/level/sections/funfair.ts';
import type { Mover } from '../../../../../shared/sim/movers.ts';
import { CM } from '../../space.ts';
import { FAIR_COLOURS } from './confetti.ts';
import { centimetres } from './loopArt.ts';

const CABIN = { half: 2.25, roof: 3.5, top: 4.3 } as const;
const RIM = '#c3b0ff';
const LEGS = '#8f7ad8';
const LEGS_DARK = '#5a4a9c';
const CREAM = '#fff4e0';
const BULBS_ON_SPOKE = 6;
/** Arrows up the wall, lit one after another. */
const ARROWS = { every: 1.25, in: 0.95 } as const;

export class WheelArt {
  readonly behind = new Container();
  /** Over the ground: the arrows on the wall. */
  readonly arrows: Graphics;
  private readonly rim: Graphics;
  private readonly cabins: { mover: Mover; art: Graphics }[];

  constructor(readonly wheel: LevelBigWheel, movers: readonly Mover[]) {
    this.rim = centimetres(wheel.x, wheel.y + CABIN.top);
    this.arrows = centimetres(wheel.wall + ARROWS.in, wheel.road);
    const own = movers.filter(({ def }) => def.look === 'cabin' && def.id.startsWith(`${wheel.id}-`));
    this.cabins = own.map((mover, i) => ({ mover, art: drawCabin(FAIR_COLOURS[i % FAIR_COLOURS.length]!) }));
    this.behind.addChild(drawLegs(wheel), this.rim, ...this.cabins.map(({ art }) => art));
  }

  get span(): readonly [number, number] {
    const { x, radius } = this.wheel;
    return [x - radius - CABIN.half, x + radius + CABIN.half + 2];
  }

  show(seen: boolean): void {
    this.behind.visible = this.arrows.visible = seen;
  }

  update(clock: number): void {
    for (const { mover, art } of this.cabins) art.position.set(mover.x, -mover.y);
    this.drawRim(clock);
    this.drawArrows(clock);
  }

  private drawRim(clock: number): void {
    const g = this.rim.clear();
    const { x, y, radius } = this.wheel;
    const r = radius * CM;
    for (const ring of [r, r - 90]) g.circle(0, 0, ring).stroke({ color: RIM, width: 20 });
    this.cabins.forEach(({ mover }, i) => {
      // From where the cabin really is, so that the rim can't drift from it.
      const [ex, ey] = [(mover.x - x) * CM, -(mover.y - y) * CM];
      g.moveTo(0, 0).lineTo(ex, ey).stroke({ color: RIM, width: 13, alpha: 0.8 });
      for (let j = 1; j <= BULBS_ON_SPOKE; j++) {
        const lit = (Math.floor(clock * 6) + i + j) % 3 === 0;
        g.circle((ex * j) / (BULBS_ON_SPOKE + 1), (ey * j) / (BULBS_ON_SPOKE + 1), lit ? 17 : 11).fill(lit ? '#fff6c9' : FAIR_COLOURS[i % FAIR_COLOURS.length]!);
      }
      g.circle(ex, ey, 20).fill('#ffffff');
    });
    g.circle(0, 0, 78).fill('#ffd84d').circle(0, 0, 44).fill('#ff9d4d');
  }

  private drawArrows(clock: number): void {
    const g = this.arrows.clear();
    const count = Math.floor((this.wheel.bank - this.wheel.road) / ARROWS.every);
    for (let i = 0; i < count; i++) {
      const y = -(0.9 + i * ARROWS.every) * CM;
      g.moveTo(-34, y + 32).lineTo(0, y - 12).lineTo(34, y + 32);
      g.stroke({ color: '#ffd84d', width: 20, alpha: Math.floor(clock * 5) % count === i ? 1 : 0.5, cap: 'round', join: 'round' });
    }
  }
}

function drawLegs({ x, y, road }: LevelBigWheel): Graphics {
  const g = centimetres(x, y + CABIN.top);
  const down = (y + CABIN.top - road + 1) * CM;
  for (const [colour, width, shift] of [[LEGS_DARK, 56, 12], [LEGS, 42, 0]] as const) {
    for (const side of [-1, 1]) g.moveTo(shift, 0).lineTo(side * 340 + shift, down);
    g.stroke({ color: colour, width, cap: 'round' });
  }
  return g;
}

/** Seen from the front: a floor, a low wall behind you, two posts and a striped roof. Its origin is the middle of its floor. */
function drawCabin(colour: string): Graphics {
  const g = centimetres();
  const half = CABIN.half * CM;
  const roof = -CABIN.roof * CM;
  g.rect(-half + 14, roof, 2 * half - 28, CABIN.roof * CM).fill({ color: '#1b1440', alpha: 0.55 });
  g.rect(-half + 10, -95, 2 * half - 20, 95).fill(colour);
  g.rect(-half + 10, -95, 2 * half - 20, 16).fill({ color: '#ffffff', alpha: 0.45 });
  for (const side of [-1, 1]) g.rect(side * (half - 14) - 9, roof, 18, CABIN.roof * CM).fill('#ffffff');
  const stripes = 8;
  const wide = (2 * half + 30) / stripes;
  for (let i = 0; i < stripes; i++) {
    const left = -half - 15 + i * wide;
    const stripe = i % 2 ? CREAM : colour;
    g.poly([0, -CABIN.top * CM, left, roof, left + wide, roof]).fill(stripe);
    g.circle(left + wide / 2, roof, wide / 2).fill(stripe);
  }
  g.roundRect(-half, 0, 2 * half, 36, 12).fill('#ffd84d').rect(-half + 8, 22, 2 * half - 16, 10).fill({ color: '#a8651a', alpha: 0.55 });
  return g;
}
