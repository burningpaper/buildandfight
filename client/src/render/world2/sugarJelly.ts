/**
 * Sugar Rush's jelly. Its skin stands a little higher than the top the wheels
 * rest on, so whoever is on it has sunk in, and it springs back as they're
 * thrown off. Each block is one spring: it's pulled down while somebody is on
 * it, and wobbles by itself when they've gone.
 *
 * With Reduce Motion on it still dents and comes back, but nothing wobbles.
 *
 * Drawn in centimetres, y down (see space.ts).
 */
import type { FillGradient, Graphics } from 'pixi.js';
import type { LevelJellyBlock } from '../../../../shared/level/types.ts';
import { CM, downwards } from '../space.ts';

/** How far the skin stands over what the wheels rest on, metres. */
const SKIN_M = 0.35;
/** Half the width of a dent, near enough. */
const DENT_M = 1.5;
/** How far the rest of the skin is pushed up by a full dent. */
const BULGE_M = 0.14;
const CORNER_M = 0.7;
const STEP_M = 0.1;
/** It springs back no further past level than this, or it would push up through the wheels. */
const LEAST_DEPTH = -0.45;
/** A block standing in chocolate is drawn this far past its surface; one in the road is this deep. */
const INTO_RIVER_M = 1;
const IN_ROAD_M = 1.7;
/** The spring: how stiff, and how soon the wobble dies away. Under Reduce Motion it dies at once. */
const SPRING = { stiff: 220, damping: 5, calmDamping: 30, longestStep: 1 / 30 } as const;

interface Flavour {
  body: FillGradient;
  band: string;
  rim: string;
}

const FLAVOURS: Record<LevelJellyBlock['colour'], Flavour> = {
  green: { body: downwards('#8ff0a0', '#3fc873', '#1f9a58'), band: '#d3ffd6', rim: '#157a45' },
  pink: { body: downwards('#ff9ac6', '#f2539a', '#c22c74'), band: '#ffdcec', rim: '#9c1f5b' },
  yellow: { body: downwards('#ffe98a', '#ffc62e', '#e2960f'), band: '#fffbd6', rim: '#b0700a' },
  purple: { body: downwards('#cfa8ff', '#9a62f0', '#6c37c4'), band: '#efe0ff', rim: '#52269c' },
  blue: { body: downwards('#9be2ff', '#3fb0f2', '#1f7fca'), band: '#dcf6ff', rim: '#15609c' },
};

export class JellyArt {
  /** How dented it is: 1 with somebody on it, and a little under 0 as it springs back past level. */
  private depth = 0;
  private speed = 0;
  private dentX: number;

  constructor(
    readonly block: LevelJellyBlock,
    private readonly calm: boolean,
  ) {
    this.dentX = (block.from + block.to) / 2;
  }

  /** `pressedAt` is where somebody is standing on it, if anybody is. */
  update(pressedAt: number | null, dt: number): void {
    if (pressedAt !== null) this.dentX = pressedAt;
    const step = Math.min(dt, SPRING.longestStep);
    const damping = this.calm ? SPRING.calmDamping : SPRING.damping;
    this.speed += (SPRING.stiff * (Number(pressedAt !== null) - this.depth) - damping * this.speed) * step;
    this.depth = Math.max(LEAST_DEPTH, this.depth + this.speed * step);
  }

  /** `riverY` is the surface of the chocolate it stands in; null if it is set into the road. */
  draw(g: Graphics, clock: number, riverY: number | null): void {
    const { from, to, y, colour } = this.block;
    const { body, band, rim } = FLAVOURS[colour];
    const foot = riverY === null ? y - IN_ROAD_M : riverY - INTO_RIVER_M;
    const skin: [number, number][] = [];
    const steps = Math.ceil((to - from) / STEP_M);
    for (let i = 0; i <= steps; i++) {
      const x = from + ((to - from) * i) / steps;
      skin.push([x * CM, -this.skinAt(x, clock) * CM]);
    }
    const tall = y + SKIN_M - foot;
    const out = this.depth * BULGE_M;
    const round = riverY === null ? CORNER_M : 0;
    g.moveTo(...skin[0]!);
    for (const point of skin) g.lineTo(...point);
    g.quadraticCurveTo((to + out) * CM, (-y + tall / 2) * CM, to * CM, (-foot - round) * CM)
      .quadraticCurveTo(to * CM, -foot * CM, (to - round) * CM, -foot * CM)
      .lineTo((from + round) * CM, -foot * CM)
      .quadraticCurveTo(from * CM, -foot * CM, from * CM, (-foot - round) * CM)
      .quadraticCurveTo((from - out) * CM, (-y + tall / 2) * CM, ...skin[0]!)
      .fill({ fill: body, alpha: 0.94 })
      .stroke({ color: rim, width: 0.08 * CM, join: 'round' });
    this.drawShine(g, skin, band, foot);
  }

  /** The pale band along the top, two bars of light down one side, and bubbles set in it. */
  private drawShine(g: Graphics, skin: readonly [number, number][], band: string, foot: number): void {
    const { from, to, y } = this.block;
    skin.slice(5, -5).forEach(([x, top], i) => (i ? g.lineTo(x, top + 0.16 * CM) : g.moveTo(x, top + 0.16 * CM)));
    g.stroke({ color: band, width: 0.18 * CM, alpha: 0.85, cap: 'round', join: 'round' });
    const long = Math.min(1.5, (y - foot) * 0.6);
    g.roundRect((from + 0.45) * CM, (-y + 0.35) * CM, 0.24 * CM, long * CM, 0.12 * CM).fill({ color: '#ffffff', alpha: 0.5 });
    g.roundRect((from + 0.85) * CM, (-y + 0.35) * CM, 0.12 * CM, long * 0.55 * CM, 0.06 * CM).fill({ color: '#ffffff', alpha: 0.4 });
    for (let i = 0; i * 1.3 + 1.6 < to - from - 0.5; i++) {
      const x = from + 1.6 + i * 1.3;
      const down = 0.6 + ((i * 0.37) % 1) * (y - foot - 1);
      g.circle(x * CM, (-y + down) * CM, (0.09 + 0.04 * (i % 3)) * CM).fill({ color: '#ffffff', alpha: 0.35 });
    }
  }

  /** How high the skin is at x: round at the corners, hollow under whoever is on it, and quivering. */
  private skinAt(x: number, clock: number): number {
    const { from, to, y, standing } = this.block;
    const dent = Math.exp(-(((x - this.dentX) / DENT_M) ** 2));
    const edge = Math.min(x - from, to - x);
    const corner = standing && edge < CORNER_M ? CORNER_M - Math.sqrt(CORNER_M ** 2 - (CORNER_M - edge) ** 2) : 0;
    const quiver = Math.sin(x * 2.6 + clock * 2.4) * 0.03;
    return y + SKIN_M + quiver - corner * 0.6 - this.depth * (dent * (SKIN_M + BULGE_M) - BULGE_M);
  }
}
