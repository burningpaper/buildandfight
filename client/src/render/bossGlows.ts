/** Glows and sparks every boss has: its open core, health coming back, being stunned, and the shockwave it makes. */
import type { BossSpec, BossState } from '../../../shared/sim/boss/index.ts';
import type { Pen } from './bossLook.ts';
import { GLOW, HOT } from './bossMarks.ts';
import { CM } from './space.ts';

const STAR = 0xffd23f;
const MEND = 0x7dff9b;

/** A point of the boss, in centimetres, whichever way it faces. */
export const placeOn = (state: BossState) => (ahead: number, up: number) => ({ x: (state.x + state.facing * ahead) * CM, y: -(state.y + up) * CM });

/** Green sparks climbing up it: it's winning health back. `reach` is how far they are either side of its middle, metres. */
export function drawMending({ g, clock, calm }: Pen, state: BossState, reach: number, count: number): void {
  const at = placeOn(state);
  for (let i = 0; i < count; i++) {
    const t = calm ? (i + 0.5) / count : (clock * 0.7 + i / count) % 1;
    const spark = at(Math.sin(i * 2.4) * reach, 0.6 + 3.6 * t);
    const size = 0.26 * CM;
    const alpha = Math.sin(Math.PI * t) * 0.95;
    g.rect(spark.x - size, spark.y - size * 0.32, size * 2, size * 0.64).rect(spark.x - size * 0.32, spark.y - size, size * 0.64, size * 2).fill({ color: MEND, alpha });
  }
}

/** The open core shines, and flickers when it's about to close. */
export function drawOpenCore({ g, clock, calm }: Pen, core: { x: number; y: number }, openFor: number, radius: number): void {
  const closing = openFor < 1.5 && !calm ? 0.5 + 0.5 * Math.sin(clock * 22) : 1;
  const shine = calm ? radius + 0.05 : radius + 0.12 * Math.sin(clock * 5);
  g.circle(core.x * CM, -core.y * CM, shine * CM).stroke({ color: HOT, width: 0.12 * CM, alpha: 0.85 * closing });
}

export function drawWave({ g }: Pen, wave: NonNullable<BossState['wave']>, spec: BossSpec): void {
  const gone = Math.abs(wave.x - wave.from) / spec.stomp.length;
  const back = -wave.direction;
  for (let i = 0; i < 4; i++) {
    const x = (wave.x + back * i * 0.55) * CM;
    const height = (0.95 - i * 0.2) * (1 - gone * 0.5) * CM;
    g.ellipse(x, 0, 0.45 * CM, height).fill({ color: i === 0 ? HOT : GLOW, alpha: 0.85 - i * 0.2 });
  }
}

export function drawStars({ g, clock, calm }: Pen, state: BossState, middle: { ahead: number; up: number }): void {
  for (let i = 0; i < 4; i++) {
    const a = (calm ? 0 : clock * 3) + (i * Math.PI) / 2;
    const x = (state.x + state.facing * middle.ahead + Math.cos(a) * 1.3) * CM;
    const y = (-middle.up + Math.sin(a) * 0.35) * CM;
    g.star(x, y, 5, 0.28 * CM, 0.13 * CM).fill(STAR);
  }
}
